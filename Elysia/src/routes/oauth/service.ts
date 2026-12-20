import { createHash } from "node:crypto"
import {
  BASIC_PREFIX,
  CACHE_PREFIX_OAUTH_TOKEN,
  CLIENT_ID_BYTES,
  CLIENT_SECRET_BYTES,
  HEADER_AUTHORIZATION,
  MS_PER_SECOND,
  OAUTH_ACCESS_TTL_SECONDS,
  OAUTH_CODE_TTL_SECONDS,
  OAUTH_REFRESH_TTL_SECONDS,
  TOKEN_PREFIX_OAUTH_ACCESS,
  TOKEN_PREFIX_OAUTH_CODE,
  TOKEN_PREFIX_OAUTH_REFRESH,
} from "../../constants"
import { db } from "../../prisma/db"
import { cache } from "../../utils/cache"
import { generateHexId, generatePrefixedToken, sha256Hex, timingSafeEqual } from "../../utils/crypto"
import { signIdToken } from "../../utils/oidc"
import type { CreateOAuthClientBody, TokenBody, UpdateOAuthClientBody } from "./model"

function buildRedirectUrl(redirectUri: string, params: Record<string, string | undefined>): string {
  const url = new URL(redirectUri)
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined) url.searchParams.set(k, v)
  }
  return url.toString()
}

export async function validateAuthorizeRequest(
  clientId: string,
  redirectUri: string
): Promise<
  | { ok: false; error: string }
  | { ok: true; client: { id: string; clientId: string; name: string; redirectUris: readonly string[] } }
> {
  const client = await db.orm.oauth_clients.where({ clientId }).first()
  if (!client) {
    return { ok: false as const, error: "Unknown client_id" }
  }
  if (!client.redirectUris.includes(redirectUri)) {
    return { ok: false as const, error: "Invalid redirect_uri" }
  }
  return { ok: true as const, client }
}

export async function issueAuthorizationCode(params: {
  clientId: string
  userId: string
  redirectUri: string
  codeChallenge?: string
  codeChallengeMethod?: string
  nonce?: string
  state?: string
}) {
  const existingConsent = await db.orm.oauth_consents.where({ userId: params.userId, clientId: params.clientId }).first()
  if (existingConsent) {
    await db.orm.oauth_consents.where({ id: existingConsent.id }).updateFirst({
      updatedAt: new Date(),
    })
  } else {
    await db.orm.oauth_consents.create({
      id: generateHexId(),
      userId: params.userId,
      clientId: params.clientId,
    })
  }

  const code = generatePrefixedToken(TOKEN_PREFIX_OAUTH_CODE)
  const expiresAt = new Date(Date.now() + OAUTH_CODE_TTL_SECONDS * MS_PER_SECOND)
  await db.orm.oauth_authorization_codes.create({
    id: generateHexId(),
    codeHash: sha256Hex(code),
    clientId: params.clientId,
    userId: params.userId,
    redirectUri: params.redirectUri,
    codeChallenge: params.codeChallenge ?? null,
    codeChallengeMethod: params.codeChallengeMethod ?? null,
    nonce: params.nonce ?? null,
    expiresAt,
  })

  return {
    code,
    state: params.state,
    redirectTo: buildRedirectUrl(params.redirectUri, { code, state: params.state }),
  }
}

function extractClientCredentials(headers: Headers, body: TokenBody): { clientId: string | null; clientSecret: string | null } {
  const auth = headers.get(HEADER_AUTHORIZATION)
  if (auth && auth.startsWith(BASIC_PREFIX)) {
    const decoded = Buffer.from(auth.slice(BASIC_PREFIX.length).trim(), "base64").toString("utf8")
    const colonIdx = decoded.indexOf(":")
    if (colonIdx > 0) {
      return {
        clientId: decodeURIComponent(decoded.slice(0, colonIdx)),
        clientSecret: decodeURIComponent(decoded.slice(colonIdx + 1)),
      }
    }
  }
  return {
    clientId: body.client_id ?? null,
    clientSecret: body.client_secret ?? null,
  }
}

function verifyPkce(codeChallenge: string, method: string | null, verifier: string): boolean {
  if (method === "S256") {
    const digest = createHash("sha256").update(verifier).digest("base64url")
    return timingSafeEqual(digest, codeChallenge)
  }
  return timingSafeEqual(verifier, codeChallenge)
}

async function issueOAuthTokensForUser(params: {
  clientId: string
  userId: string
  nonce?: string | null
}) {
  const accessToken = generatePrefixedToken(TOKEN_PREFIX_OAUTH_ACCESS)
  const refreshToken = generatePrefixedToken(TOKEN_PREFIX_OAUTH_REFRESH)
  const now = Date.now()
  const accessExpiresAt = new Date(now + OAUTH_ACCESS_TTL_SECONDS * MS_PER_SECOND)
  const refreshExpiresAt = new Date(now + OAUTH_REFRESH_TTL_SECONDS * MS_PER_SECOND)

  await db.orm.oauth_access_tokens.create({
    id: generateHexId(),
    tokenHash: sha256Hex(accessToken),
    clientId: params.clientId,
    userId: params.userId,
    expiresAt: accessExpiresAt,
  })

  await db.orm.oauth_refresh_tokens.create({
    id: generateHexId(),
    tokenHash: sha256Hex(refreshToken),
    clientId: params.clientId,
    userId: params.userId,
    expiresAt: refreshExpiresAt,
    revoked: false,
  })

  const user = await db.orm.users.where({ id: params.userId }).first()
  let idToken: string | undefined
  if (user) {
    idToken = signIdToken({
      sub: user.id,
      aud: params.clientId,
      nonce: params.nonce ?? undefined,
      preferred_username: user.username,
      email: user.email ?? undefined,
    })
  }

  return {
    access_token: accessToken,
    token_type: "Bearer",
    expires_in: OAUTH_ACCESS_TTL_SECONDS,
    refresh_token: refreshToken,
    ...(idToken ? { id_token: idToken } : {}),
  }
}

export async function exchangeOAuthToken(headers: Headers, body: TokenBody) {
  const { clientId, clientSecret } = extractClientCredentials(headers, body)
  if (!clientId) {
    return { ok: false as const, error: "invalid_client", errorDescription: "Missing client_id" }
  }

  const client = await db.orm.oauth_clients.where({ clientId }).first()
  if (!client) {
    return { ok: false as const, error: "invalid_client", errorDescription: "Unknown client" }
  }

  if (!client.isPublic) {
    if (!clientSecret || !client.clientSecret || !timingSafeEqual(sha256Hex(clientSecret), client.clientSecret)) {
      return { ok: false as const, error: "invalid_client", errorDescription: "Invalid client_secret" }
    }
  }

  if (body.grant_type === "authorization_code") {
    if (!body.code || !body.redirect_uri) {
      return { ok: false as const, error: "invalid_request", errorDescription: "Missing code or redirect_uri" }
    }
    const codeRow = await db.orm.oauth_authorization_codes.where({ codeHash: sha256Hex(body.code) }).first()
    if (!codeRow || codeRow.clientId !== client.clientId || codeRow.redirectUri !== body.redirect_uri || codeRow.expiresAt.getTime() <= Date.now()) {
      return { ok: false as const, error: "invalid_grant", errorDescription: "Invalid or expired authorization code" }
    }
    if (codeRow.codeChallenge) {
      if (!body.code_verifier || !verifyPkce(codeRow.codeChallenge, codeRow.codeChallengeMethod, body.code_verifier)) {
        return { ok: false as const, error: "invalid_grant", errorDescription: "Invalid PKCE code_verifier" }
      }
    }
    await db.orm.oauth_authorization_codes.where({ id: codeRow.id }).deleteFirst()
    const tokens = await issueOAuthTokensForUser({
      clientId: client.clientId,
      userId: codeRow.userId,
      nonce: codeRow.nonce,
    })
    return { ok: true as const, tokens }
  }

  if (!body.refresh_token) {
    return { ok: false as const, error: "invalid_request", errorDescription: "Missing refresh_token" }
  }
  const rtRow = await db.orm.oauth_refresh_tokens.where({ tokenHash: sha256Hex(body.refresh_token) }).first()
  if (!rtRow || rtRow.revoked || rtRow.clientId !== client.clientId || rtRow.expiresAt.getTime() <= Date.now()) {
    return { ok: false as const, error: "invalid_grant", errorDescription: "Invalid or expired refresh_token" }
  }
  await db.orm.oauth_refresh_tokens.where({ id: rtRow.id }).updateFirst({ revoked: true })
  const tokens = await issueOAuthTokensForUser({
    clientId: client.clientId,
    userId: rtRow.userId,
  })
  return { ok: true as const, tokens }
}

export async function revokeOAuthToken(token: string): Promise<void> {
  const tokenHash = sha256Hex(token)
  if (token.startsWith(TOKEN_PREFIX_OAUTH_ACCESS)) {
    await cache.del(`${CACHE_PREFIX_OAUTH_TOKEN}${tokenHash}`)
    await db.orm.oauth_access_tokens.where({ tokenHash }).deleteFirst()
    return
  }
  if (token.startsWith(TOKEN_PREFIX_OAUTH_REFRESH)) {
    await db.orm.oauth_refresh_tokens.where({ tokenHash }).updateFirst({ revoked: true })
  }
}

export async function listOAuthClients(ownerId: string) {
  const rows = await db.orm.oauth_clients.where({ ownerId }).all()
  return rows.map((c) => ({
    id: c.id,
    clientId: c.clientId,
    name: c.name,
    redirectUris: c.redirectUris,
    grantTypes: c.grantTypes,
    isPublic: c.isPublic,
    createdAt: c.createdAt.toISOString(),
  }))
}

export async function createOAuthClient(ownerId: string, body: CreateOAuthClientBody) {
  const clientId = Buffer.from(crypto.getRandomValues(new Uint8Array(CLIENT_ID_BYTES))).toString("hex")
  const isPublic = body.isPublic ?? false
  const rawSecret = isPublic ? null : Buffer.from(crypto.getRandomValues(new Uint8Array(CLIENT_SECRET_BYTES))).toString("base64url")
  const created = await db.orm.oauth_clients.create({
    id: generateHexId(),
    clientId,
    clientSecret: rawSecret ? sha256Hex(rawSecret) : null,
    name: body.name,
    redirectUris: body.redirectUris,
    grantTypes: body.grantTypes ?? ["authorization_code", "refresh_token"],
    isPublic,
    ownerId,
  })
  return {
    client: {
      id: created.id,
      clientId: created.clientId,
      name: created.name,
      redirectUris: created.redirectUris,
      grantTypes: created.grantTypes,
      isPublic: created.isPublic,
      createdAt: created.createdAt.toISOString(),
    },
    clientSecret: rawSecret,
  }
}

export async function updateOAuthClient(ownerId: string, clientId: string, body: UpdateOAuthClientBody) {
  const existing = await db.orm.oauth_clients.where({ clientId }).first()
  if (!existing || existing.ownerId !== ownerId) return null
  const updated = await db.orm.oauth_clients.where({ id: existing.id }).updateFirst({
    name: body.name ?? existing.name,
    redirectUris: body.redirectUris ?? [...existing.redirectUris],
    grantTypes: body.grantTypes ?? [...existing.grantTypes],
    updatedAt: new Date(),
  })
  if (!updated) return null
  return {
    id: updated.id,
    clientId: updated.clientId,
    name: updated.name,
    redirectUris: updated.redirectUris,
    grantTypes: updated.grantTypes,
    isPublic: updated.isPublic,
    createdAt: updated.createdAt.toISOString(),
  }
}

export async function deleteOAuthClient(ownerId: string, clientId: string): Promise<boolean> {
  const existing = await db.orm.oauth_clients.where({ clientId }).first()
  if (!existing || existing.ownerId !== ownerId) return false
  await db.orm.oauth_clients.where({ id: existing.id }).deleteFirst()
  return true
}
