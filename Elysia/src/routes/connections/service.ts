import { inAotBuild } from "elysia"
import {
    getConnectionAdapter,
    listConnectionAdapters,
    type ConnectionAdapter,
    type ConnectionCredentials,
    type ConnectionVisibility,
} from "@NamelessLiberty/connections"
import {
    decryptAtRest,
    encryptAtRest,
    EphemeralStore,
    generateHexId,
} from "@namelessliberty/shared/auth"
import { env } from "../../env.ts"
import { logger } from "../../libs/logger.ts"
import { db } from "../../libs/prisma/db.ts"
import { redis } from "../../libs/redis/index.ts"

const connLogger = logger.getChild("connections")

const APP_CONFIG_CONNECTIONS_ID = "connections"
const OAUTH_STATE_TTL_SECONDS = 600
const MS_PER_SECOND = 1000
const TOKEN_RANDOM_BYTES = 32
export const MANUAL_SYNC_COOLDOWN_MS = 5 * 60 * 1000
export const AUTO_SYNC_INTERVAL_MS = 30 * 24 * 60 * 60 * 1000
const TOKEN_REFRESH_BUFFER_MS = 60 * 1000

const oauthStateStore = new EphemeralStore(inAotBuild() ? null : redis, "eleuthia:conn-oauth:")

export interface StoredProviderConfig {
    enabled: boolean
    clientId?: string
    clientSecretEnc?: string
    apiUrl?: string
}

type ProviderConfigMap = Record<string, StoredProviderConfig>

interface ConnectionOAuthState {
    userId: string
    provider: string
    redirectUri: string
    callbackUrl: string
    label?: string
    apiUrl?: string
    codeVerifier?: string
}

function encryptionKey(): string {
    return env.ENCRYPTION_KEY ?? "0".repeat(64)
}

export async function loadProviderConfigMap(): Promise<ProviderConfigMap> {
    const row = await db.orm.config.where({ id: APP_CONFIG_CONNECTIONS_ID }).first()
    if (!row?.settings || typeof row.settings !== "object" || Array.isArray(row.settings)) {
        return {}
    }
    return row.settings as unknown as ProviderConfigMap
}

export async function saveProviderConfigMap(map: ProviderConfigMap): Promise<void> {
    const now = new Date()
    await db.orm.config.where({ id: APP_CONFIG_CONNECTIONS_ID }).upsert({
        create: { id: APP_CONFIG_CONNECTIONS_ID, settings: map as never, updatedAt: now },
        update: { settings: map as never, updatedAt: now },
    })
}

export async function updateProviderConfig(
    providerId: string,
    input: {
        enabled?: boolean
        clientId?: string
        clientSecret?: string
        apiUrl?: string | null
    },
) {
    const adapter = getConnectionAdapter(providerId)
    if (!adapter) return null

    const map = await loadProviderConfigMap()
    const existing = map[adapter.id] ?? { enabled: adapter.authType !== "oauth2" }
    const next: StoredProviderConfig = {
        ...existing,
        enabled: existing.enabled,
        clientId: input.clientId !== undefined ? input.clientId.trim() || undefined : existing.clientId,
        apiUrl:
            input.apiUrl === null
                ? undefined
                : input.apiUrl !== undefined
                  ? input.apiUrl.trim() || undefined
                  : existing.apiUrl,
    }
    if (input.clientSecret !== undefined && input.clientSecret.trim()) {
        next.clientSecretEnc = encryptAtRest(input.clientSecret.trim(), encryptionKey())
    }
    const hasBothCredentials = Boolean(next.clientId && next.clientSecretEnc)
    next.enabled =
        input.enabled ?? (existing.enabled || (adapter.authType === "oauth2" && hasBothCredentials))
    map[adapter.id] = next
    await saveProviderConfigMap(map)
    return next
}

export async function listProvidersWithConfig() {
    const map = await loadProviderConfigMap()
    return listConnectionAdapters().map((adapter) => {
        const cfg = map[adapter.id]
        const isOAuth = adapter.authType === "oauth2"
        const hasCredentials = Boolean(cfg?.clientId && cfg?.clientSecretEnc)
        const enabled = cfg?.enabled ?? !isOAuth
        return {
            id: adapter.id,
            name: adapter.name,
            category: adapter.category,
            description: adapter.description,
            authType: adapter.authType,
            defaultApiUrl: adapter.defaultApiUrl,
            apiUrl: cfg?.apiUrl ?? adapter.defaultApiUrl,
            supportsCustomApiUrl: adapter.supportsCustomApiUrl,
            enabled: isOAuth ? enabled && hasCredentials : enabled,
            configured: isOAuth ? hasCredentials : true,
            hasClientId: Boolean(cfg?.clientId),
            hasClientSecret: Boolean(cfg?.clientSecretEnc),
            clientId: cfg?.clientId ?? null,
            credentialFields: adapter.credentialFields ?? [],
            settingsSchema: adapter.settingsSchema,
        }
    })
}

export function buildDefaultSettings(adapter: ConnectionAdapter): Record<string, unknown> {
    const defaults: Record<string, unknown> = {}
    for (const field of adapter.settingsSchema) {
        defaults[field.key] = field.defaultValue
    }
    return defaults
}

export function serializeConnection(row: {
    id: string
    userId: string
    provider: string
    label: string | null
    isDefault: boolean
    apiUrl: string | null
    visibility: string
    showOnProfile: boolean
    syncProfile: boolean
    externalId: string | null
    externalUsername: string | null
    externalDisplayName: string | null
    externalAvatarUrl: string | null
    externalUrl: string | null
    metadata: unknown
    settings: unknown
    lastSyncedAt: Date | null
    createdAt: Date
    updatedAt: Date
}) {
    const visibility: ConnectionVisibility =
        row.visibility === "friends" || row.visibility === "public" ? row.visibility : "private"
    return {
        id: row.id,
        userId: row.userId,
        provider: row.provider,
        label: row.label,
        isDefault: row.isDefault,
        apiUrl: row.apiUrl,
        visibility,
        showOnProfile: row.showOnProfile,
        syncProfile: row.syncProfile,
        externalId: row.externalId,
        externalUsername: row.externalUsername,
        externalDisplayName: row.externalDisplayName,
        externalAvatarUrl: row.externalAvatarUrl,
        externalUrl: row.externalUrl,
        metadata: (row.metadata as Record<string, unknown> | null) ?? null,
        settings: (row.settings as Record<string, unknown> | null) ?? {},
        lastSyncedAt: row.lastSyncedAt ? row.lastSyncedAt.toISOString() : null,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
    }
}

function getOAuthCallbackUrl(providerId: string, origin?: string): string {
    const base = (origin || env.ELYSIA_URL || `http://localhost:${env.PORT}`).replace(/\/$/, "")
    return `${base}/connections/${encodeURIComponent(providerId)}/oauth/callback`
}

export async function startConnectionOAuth(
    userId: string,
    providerId: string,
    input: { redirectUri?: string; label?: string; apiUrl?: string },
): Promise<{ ok: true; authorizationUrl: string } | { ok: false; error: string }> {
    const adapter = getConnectionAdapter(providerId)
    if (!adapter || adapter.authType !== "oauth2" || !adapter.oauthConfig) {
        return { ok: false, error: "Unsupported OAuth connection provider" }
    }

    const map = await loadProviderConfigMap()
    const cfg = map[adapter.id]
    if (!cfg?.enabled || !cfg.clientId || !cfg.clientSecretEnc) {
        return { ok: false, error: `${adapter.name} OAuth is not configured` }
    }

    const stateBytes = new Uint8Array(TOKEN_RANDOM_BYTES)
    crypto.getRandomValues(stateBytes)
    const state = Buffer.from(stateBytes).toString("base64url")

    let codeVerifier: string | undefined
    let codeChallenge: string | undefined
    if (adapter.oauthConfig.usePkce) {
        if (adapter.id === "mal" && env.MAL_CODE_CHALLENGE) {
            codeVerifier = env.MAL_CODE_CHALLENGE
            codeChallenge = env.MAL_CODE_CHALLENGE
        } else {
            const verifierBytes = new Uint8Array(48)
            crypto.getRandomValues(verifierBytes)
            codeVerifier = Buffer.from(verifierBytes).toString("base64url")
            codeChallenge = codeVerifier
        }
    }

    let callbackOrigin: string | undefined
    if (input.redirectUri) {
        try {
            callbackOrigin = new URL(input.redirectUri).origin
        } catch {
            callbackOrigin = undefined
        }
    }
    const callbackUrl = getOAuthCallbackUrl(adapter.id, callbackOrigin)
    const resolvedApiUrl = input.apiUrl?.trim() || cfg.apiUrl || adapter.defaultApiUrl

    await oauthStateStore.setJson(
        state,
        {
            userId,
            provider: adapter.id,
            redirectUri: input.redirectUri ?? `${env.NEXT_URL}/`,
            callbackUrl,
            label: input.label,
            apiUrl: input.apiUrl,
            codeVerifier,
        } satisfies ConnectionOAuthState,
        OAUTH_STATE_TTL_SECONDS,
    )

    if (adapter.oauthConfig.buildAuthUrl) {
        return {
            ok: true,
            authorizationUrl: adapter.oauthConfig.buildAuthUrl({
                clientId: cfg.clientId,
                callbackUrl,
                state,
                codeChallenge,
                apiUrl: resolvedApiUrl,
            }),
        }
    }

    const authBase = (
        adapter.oauthConfig.authorizeUrlBase ??
        cfg.apiUrl ??
        adapter.defaultApiUrl
    ).replace(/\/$/, "")
    const authUrl = new URL(`${authBase}${adapter.oauthConfig.authorizationPath}`)
    authUrl.searchParams.set("client_id", cfg.clientId)
    authUrl.searchParams.set("redirect_uri", callbackUrl)
    authUrl.searchParams.set("response_type", "code")
    if (adapter.oauthConfig.scopes.length > 0) {
        authUrl.searchParams.set("scope", adapter.oauthConfig.scopes.join(" "))
    }
    authUrl.searchParams.set("state", state)
    if (codeChallenge) {
        authUrl.searchParams.set("code_challenge", codeChallenge)
        authUrl.searchParams.set("code_challenge_method", "plain")
    }

    return { ok: true, authorizationUrl: authUrl.toString() }
}

export async function handleConnectionOAuthCallback(
    providerId: string,
    code: string,
    state: string,
) {
    const adapter = getConnectionAdapter(providerId)
    if (!adapter || adapter.authType !== "oauth2" || !adapter.oauthConfig) {
        return { ok: false as const, error: "Provider not found" }
    }

    const saved = await oauthStateStore.getDelJson<ConnectionOAuthState>(state)
    if (!saved || saved.provider !== adapter.id) {
        return { ok: false as const, error: "Invalid or expired OAuth state" }
    }

    const map = await loadProviderConfigMap()
    const cfg = map[adapter.id]
    if (!cfg?.clientId || !cfg.clientSecretEnc) {
        return { ok: false as const, error: "Provider credentials missing" }
    }
    const clientSecret = decryptAtRest(cfg.clientSecretEnc, encryptionKey())
    const callbackUrl = saved.callbackUrl || getOAuthCallbackUrl(adapter.id)
    const resolvedApiUrl = saved.apiUrl || cfg.apiUrl || adapter.defaultApiUrl

    let credentials: ConnectionCredentials
    if (adapter.oauthConfig.exchangeCode) {
        const exchanged = await adapter.oauthConfig.exchangeCode({
            code,
            clientId: cfg.clientId,
            clientSecret,
            callbackUrl,
            codeVerifier: saved.codeVerifier,
            apiUrl: resolvedApiUrl,
        })
        credentials = {
            accessToken: exchanged.accessToken,
            refreshToken: exchanged.refreshToken,
            expiresAt: exchanged.expiresIn
                ? new Date(Date.now() + exchanged.expiresIn * MS_PER_SECOND).toISOString()
                : undefined,
            ...exchanged.extraCredentials,
        }
    } else {
        const tokenBase = (
            adapter.oauthConfig.tokenUrlBase ??
            cfg.apiUrl ??
            adapter.defaultApiUrl
        ).replace(/\/$/, "")
        const tokenUrl = `${tokenBase}${adapter.oauthConfig.tokenPath}`
        const payload: Record<string, string> = {
            grant_type: "authorization_code",
            code,
            client_id: cfg.clientId,
            client_secret: clientSecret,
            redirect_uri: callbackUrl,
        }
        if (saved.codeVerifier) {
            payload.code_verifier = saved.codeVerifier
        }

        const useJson = adapter.oauthConfig.tokenContentType === "json"
        const tokenRes = await fetch(tokenUrl, {
            method: "POST",
            headers: {
                "content-type": useJson
                    ? "application/json"
                    : "application/x-www-form-urlencoded",
                accept: "application/json",
            },
            body: useJson ? JSON.stringify(payload) : new URLSearchParams(payload),
        })
        if (!tokenRes.ok) {
            return { ok: false as const, error: `Token exchange failed (${tokenRes.status})` }
        }
        const tokenData = (await tokenRes.json()) as {
            access_token?: string
            refresh_token?: string
            expires_in?: number
        }
        if (!tokenData.access_token) {
            return { ok: false as const, error: "Missing access_token from provider" }
        }
        credentials = {
            accessToken: tokenData.access_token,
            refreshToken: tokenData.refresh_token,
            expiresAt: tokenData.expires_in
                ? new Date(Date.now() + tokenData.expires_in * MS_PER_SECOND).toISOString()
                : undefined,
        }
    }

    const profile = await adapter.fetchProfile(credentials, resolvedApiUrl, {
        clientId: cfg.clientId,
    })
    const existing = await db.orm.connections
        .where({ userId: saved.userId, provider: adapter.id })
        .all()

    const now = new Date()
    const row = await db.orm.connections.create({
        id: generateHexId(),
        userId: saved.userId,
        provider: adapter.id,
        label: saved.label?.trim() || profile.externalUsername,
        isDefault: existing.length === 0,
        apiUrl: saved.apiUrl || null,
        credentialsEnc: encryptAtRest(JSON.stringify(credentials), encryptionKey()),
        visibility: "private",
        showOnProfile: false,
        syncProfile: true,
        externalId: profile.externalId,
        externalUsername: profile.externalUsername,
        externalDisplayName: profile.externalDisplayName ?? null,
        externalAvatarUrl: profile.externalAvatarUrl ?? null,
        externalUrl: profile.externalUrl ?? null,
        metadata: (profile.metadata as never) ?? null,
        settings: buildDefaultSettings(adapter) as never,
        lastSyncedAt: now,
        updatedAt: now,
    })

    return { ok: true as const, connection: serializeConnection(row), redirectUri: saved.redirectUri }
}

export async function createCredentialConnection(
    userId: string,
    providerId: string,
    input: {
        label?: string
        apiUrl?: string
        isDefault?: boolean
        credentials: ConnectionCredentials
    },
) {
    const adapter = getConnectionAdapter(providerId)
    if (!adapter || adapter.authType === "oauth2") {
        return { ok: false as const, error: "Provider requires OAuth2 or does not exist" }
    }

    const map = await loadProviderConfigMap()
    const cfg = map[adapter.id]
    const resolvedApiUrl = input.apiUrl?.trim() || cfg?.apiUrl || adapter.defaultApiUrl
    const activeCredentials = adapter.prepareCredentials
        ? await adapter.prepareCredentials(input.credentials, resolvedApiUrl)
        : input.credentials
    const profile = await adapter.fetchProfile(activeCredentials, resolvedApiUrl, {
        clientId: cfg?.clientId,
    })

    const existing = await db.orm.connections.where({ userId, provider: adapter.id }).all()
    const makeDefault = input.isDefault ?? existing.length === 0
    if (makeDefault && existing.length > 0) {
        await Promise.all(
            existing
                .filter((c) => c.isDefault)
                .map((c) => db.orm.connections.where({ id: c.id }).updateFirst({ isDefault: false })),
        )
    }

    const now = new Date()
    const row = await db.orm.connections.create({
        id: generateHexId(),
        userId,
        provider: adapter.id,
        label: input.label?.trim() || profile.externalUsername,
        isDefault: makeDefault,
        apiUrl: input.apiUrl?.trim() || null,
        credentialsEnc: encryptAtRest(JSON.stringify(activeCredentials), encryptionKey()),
        visibility: "private",
        showOnProfile: false,
        syncProfile: true,
        externalId: profile.externalId,
        externalUsername: profile.externalUsername,
        externalDisplayName: profile.externalDisplayName ?? null,
        externalAvatarUrl: profile.externalAvatarUrl ?? null,
        externalUrl: profile.externalUrl ?? null,
        metadata: (profile.metadata as never) ?? null,
        settings: buildDefaultSettings(adapter) as never,
        lastSyncedAt: now,
        updatedAt: now,
    })

    return { ok: true as const, connection: serializeConnection(row) }
}

async function resolveFreshCredentials(
    row: { id: string; provider: string; apiUrl: string | null; credentialsEnc: string },
    adapter: ConnectionAdapter,
): Promise<{ credentials: ConnectionCredentials; apiUrl: string; clientId?: string }> {
    const map = await loadProviderConfigMap()
    const cfg = map[adapter.id]
    const apiUrl = row.apiUrl || cfg?.apiUrl || adapter.defaultApiUrl
    let credentials = JSON.parse(
        decryptAtRest(row.credentialsEnc, encryptionKey()),
    ) as ConnectionCredentials

    if (
        adapter.authType === "oauth2" &&
        adapter.refreshToken &&
        credentials.refreshToken &&
        credentials.expiresAt &&
        new Date(credentials.expiresAt).getTime() - TOKEN_REFRESH_BUFFER_MS <= Date.now() &&
        cfg?.clientId &&
        cfg.clientSecretEnc
    ) {
        const clientSecret = decryptAtRest(cfg.clientSecretEnc, encryptionKey())
        const refreshed = await adapter.refreshToken({
            refreshToken: credentials.refreshToken,
            clientId: cfg.clientId,
            clientSecret,
            apiUrl,
        })
        credentials = {
            ...credentials,
            accessToken: refreshed.accessToken,
            refreshToken: refreshed.refreshToken ?? credentials.refreshToken,
            expiresAt: refreshed.expiresIn
                ? new Date(Date.now() + refreshed.expiresIn * MS_PER_SECOND).toISOString()
                : credentials.expiresAt,
        }
        await db.orm.connections.where({ id: row.id }).updateFirst({
            credentialsEnc: encryptAtRest(JSON.stringify(credentials), encryptionKey()),
            updatedAt: new Date(),
        })
    }

    return { credentials, apiUrl, clientId: cfg?.clientId }
}

export async function syncConnectionProfile(
    userId: string,
    connectionId: string,
    enforceCooldown = true,
) {
    const row = await db.orm.connections.where({ id: connectionId }).first()
    if (!row || row.userId !== userId) {
        return { ok: false as const, code: "NOT_FOUND" as const, error: "Connection not found" }
    }

    if (enforceCooldown && row.lastSyncedAt) {
        const elapsed = Date.now() - row.lastSyncedAt.getTime()
        if (elapsed < MANUAL_SYNC_COOLDOWN_MS) {
            const retryAfterSeconds = Math.ceil((MANUAL_SYNC_COOLDOWN_MS - elapsed) / MS_PER_SECOND)
            return {
                ok: false as const,
                code: "COOLDOWN" as const,
                retryAfterSeconds,
                error: `Please wait ${retryAfterSeconds}s before syncing again`,
            }
        }
    }

    const adapter = getConnectionAdapter(row.provider)
    if (!adapter) {
        return {
            ok: false as const,
            code: "NOT_FOUND" as const,
            error: "Unknown connection provider",
        }
    }

    const { credentials, apiUrl, clientId } = await resolveFreshCredentials(row, adapter)
    const profile = await adapter.fetchProfile(credentials, apiUrl, { clientId })
    const now = new Date()

    await db.orm.connections.where({ id: row.id }).updateFirst({
        externalId: profile.externalId,
        externalUsername: profile.externalUsername,
        externalDisplayName: profile.externalDisplayName ?? null,
        externalAvatarUrl: profile.externalAvatarUrl ?? null,
        externalUrl: profile.externalUrl ?? null,
        metadata: (profile.metadata as never) ?? null,
        lastSyncedAt: now,
        updatedAt: now,
    })

    const updated = await db.orm.connections.where({ id: row.id }).first()
    return { ok: true as const, connection: serializeConnection(updated!) }
}

export async function getServiceConnectionCredential(
    userId: string,
    providerId: string,
    connectionId?: string,
) {
    const rows = await db.orm.connections
        .where({ userId, provider: providerId.toLowerCase() })
        .all()
    const target = connectionId
        ? rows.find((r) => r.id === connectionId)
        : (rows.find((r) => r.isDefault) ?? rows[0])
    if (!target) return null

    const adapter = getConnectionAdapter(target.provider)
    if (!adapter) return null

    const { credentials, apiUrl } = await resolveFreshCredentials(target, adapter)
    return {
        connectionId: target.id,
        provider: target.provider,
        label: target.label,
        apiUrl,
        credentials: credentials as Record<string, unknown>,
        settings: (target.settings as Record<string, unknown> | null) ?? {},
    }
}

export async function runMonthlyConnectionSync(): Promise<number> {
    if (inAotBuild()) return 0
    const rows = await db.orm.connections.all()
    const cutoff = Date.now() - AUTO_SYNC_INTERVAL_MS
    let synced = 0
    for (const row of rows) {
        if (!row.syncProfile) continue
        if (row.lastSyncedAt && row.lastSyncedAt.getTime() > cutoff) continue
        try {
            const res = await syncConnectionProfile(row.userId, row.id, false)
            if (res.ok) synced++
        } catch (err) {
            connLogger.warn("Monthly connection sync failed for {id} ({provider}): {err}", {
                id: row.id,
                provider: row.provider,
                err,
            })
        }
    }
    return synced
}
