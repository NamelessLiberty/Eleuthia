import { CACHE_PREFIX_EXTERNAL_STATE, EXTERNAL_OAUTH_STATE_TTL_SECONDS, MS_PER_SECOND, SHORT_ID_SUFFIX_LENGTH, TOKEN_RANDOM_BYTES } from "../../constants"
import { env } from "../../env/env"
import { db } from "../../prisma/db"
import { cache } from "../../utils/cache"
import { encryptSecret, generateHexId, hashPassword } from "../../utils/crypto"
import { issueSessionForUser } from "../auth/service"
import { configManager } from "../config"

export interface ExternalProviderConfig {
  id: string
  name: string
  clientId: string
  clientSecret: string
  authorizationUrl: string
  tokenUrl: string
  userInfoUrl: string
  scopes: string[]
  enabled: boolean
}

interface ExternalOAuthState {
  provider: string
  redirectUri: string
}

export function getEnabledExternalProviders(): ExternalProviderConfig[] {
  const configured = configManager.getCached()?.settings.externalOAuthProviders ?? []
  return configured.filter((p) => p.enabled)
}

export function findEnabledProvider(providerId: string): ExternalProviderConfig | null {
  return getEnabledExternalProviders().find((p) => p.id === providerId) ?? null
}

function getCallbackUrl(providerId: string): string {
  const base = env.ELEUTHIA_URL.replace(/\/$/, "")
  return `${base}/auth/external/${encodeURIComponent(providerId)}/callback`
}

export async function createExternalAuthUrl(provider: ExternalProviderConfig, redirectUri?: string): Promise<string> {
  const stateBytes = new Uint8Array(TOKEN_RANDOM_BYTES)
  crypto.getRandomValues(stateBytes)
  const state = Buffer.from(stateBytes).toString("base64url")

  await cache.set(
    `${CACHE_PREFIX_EXTERNAL_STATE}${state}`,
    {
      provider: provider.id,
      redirectUri: redirectUri ?? "/",
    } satisfies ExternalOAuthState,
    EXTERNAL_OAUTH_STATE_TTL_SECONDS
  )

  const url = new URL(provider.authorizationUrl)
  url.searchParams.set("client_id", provider.clientId)
  url.searchParams.set("redirect_uri", getCallbackUrl(provider.id))
  url.searchParams.set("response_type", "code")
  url.searchParams.set("scope", provider.scopes.join(" "))
  url.searchParams.set("state", state)
  return url.toString()
}

export async function handleExternalCallback(
  provider: ExternalProviderConfig,
  code: string,
  state: string,
  meta: { userAgent: string | null; ipAddress: string | null }
) {
  const cacheKey = `${CACHE_PREFIX_EXTERNAL_STATE}${state}`
  const savedState = await cache.get<ExternalOAuthState>(cacheKey)
  if (!savedState || savedState.provider !== provider.id) {
    return { ok: false as const, error: "Invalid or expired OAuth state" }
  }
  await cache.del(cacheKey)

  const tokenRes = await fetch(provider.tokenUrl, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      accept: "application/json",
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      client_id: provider.clientId,
      client_secret: provider.clientSecret,
      redirect_uri: getCallbackUrl(provider.id),
    }),
  })

  if (!tokenRes.ok) {
    return { ok: false as const, error: "Failed to exchange OAuth code" }
  }

  const tokenData = (await tokenRes.json()) as {
    access_token?: string
    refresh_token?: string
    expires_in?: number
  }
  if (!tokenData.access_token) {
    return { ok: false as const, error: "Missing access token from provider" }
  }

  const userInfoRes = await fetch(provider.userInfoUrl, {
    headers: {
      authorization: `Bearer ${tokenData.access_token}`,
      accept: "application/json",
    },
  })
  if (!userInfoRes.ok) {
    return { ok: false as const, error: "Failed to fetch external user profile" }
  }

  const profile = (await userInfoRes.json()) as {
    id?: string | number
    sub?: string
    email?: string
    username?: string
    name?: string
    login?: string
  }

  const providerAccountId = String(profile.sub ?? profile.id ?? "")
  if (!providerAccountId) {
    return { ok: false as const, error: "Provider did not return an account ID" }
  }

  const encryptedAccess = encryptSecret(tokenData.access_token)
  const encryptedRefresh = tokenData.refresh_token ? encryptSecret(tokenData.refresh_token) : null
  const expiresAt = typeof tokenData.expires_in === "number" ? new Date(Date.now() + tokenData.expires_in * MS_PER_SECOND) : null

  const existingLink = await db.orm.oauth_accounts.where({ provider: provider.id, providerAccountId }).first()
  let user = existingLink ? await db.orm.users.where({ id: existingLink.userId }).first() : null

  if (!user) {
    const email = profile.email ?? null
    if (email) {
      user = await db.orm.users.where({ email }).first()
    }
    if (!user) {
      const baseUsername = (profile.username ?? profile.login ?? profile.name ?? `${provider.id}_${providerAccountId}`).replace(/[^a-zA-Z0-9_-]/g, "_")
      const existingUsername = await db.orm.users.where({ username: baseUsername }).first()
      const finalUsername = existingUsername ? `${baseUsername}_${generateHexId().slice(0, SHORT_ID_SUFFIX_LENGTH)}` : baseUsername
      const randomPasswordHash = await hashPassword(generateHexId())
      user = await db.orm.users.create({
        id: generateHexId(),
        username: finalUsername,
        email,
        passwordHash: randomPasswordHash,
        passwordChangedAt: null,
        totpSecret: null,
        totpEnabled: false,
        emailMfaEnabled: false,
        backupCodes: [],
      })
    }
  }

  if (existingLink) {
    await db.orm.oauth_accounts.where({ id: existingLink.id }).updateFirst({
      accessToken: encryptedAccess,
      refreshToken: encryptedRefresh,
      expiresAt,
    })
  } else {
    await db.orm.oauth_accounts.create({
      id: generateHexId(),
      userId: user.id,
      provider: provider.id,
      providerAccountId,
      accessToken: encryptedAccess,
      refreshToken: encryptedRefresh,
      expiresAt,
    })
  }

  const session = await issueSessionForUser(user, meta)
  return { ok: true as const, session, redirectUri: savedState.redirectUri }
}
