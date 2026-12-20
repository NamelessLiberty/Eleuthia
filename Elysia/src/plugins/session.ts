import { Elysia } from "elysia"
import {
  BEARER_PREFIX,
  CACHE_PREFIX_API_KEY,
  CACHE_PREFIX_OAUTH_TOKEN,
  CACHE_PREFIX_SESSION,
  COOKIE_ACCESS_TOKEN,
  COOKIE_REFRESH_TOKEN,
  DEFAULT_REFRESH_TTL_SECONDS,
  DEFAULT_SESSION_TTL_SECONDS,
  HEADER_API_KEY,
  HEADER_API_KEY_ALT,
  HEADER_AUTHORIZATION,
  HEADER_SERVICE_SECRET,
  HTTP_UNAUTHORIZED,
  MS_PER_SECOND,
  SESSION_CACHE_TTL_SECONDS,
  TOKEN_PREFIX_API_KEY,
  TOKEN_PREFIX_OAUTH_ACCESS,
  TOKEN_PREFIX_REFRESH,
  TOKEN_PREFIX_SESSION,
} from "../constants"
import { env } from "../env/env"
import { db } from "../prisma/db"
import { cache } from "../utils/cache"
import { setSessionCookies } from "../utils/cookies"
import type { CookieStore } from "../utils/cookies"
import { generateHexId, generatePrefixedToken, sha256Hex, timingSafeEqual } from "../utils/crypto"

export interface SessionUser {
  id: string
  username: string
  email: string | null
  totpEnabled: boolean
  emailMfaEnabled: boolean
}

export type AuthKind = "session" | "apiKey" | "oauth" | "service" | null

export interface ResolvedCredential {
  valid: boolean
  authKind: AuthKind
  user: SessionUser | null
  sessionId: string | null
}

export class Session {
  readonly isAuthenticated: boolean
  readonly isService: boolean
  readonly user: SessionUser | null
  readonly token: string | null
  readonly sessionId: string | null
  readonly authKind: AuthKind

  constructor(params: {
    isAuthenticated: boolean
    isService: boolean
    user: SessionUser | null
    token: string | null
    sessionId: string | null
    authKind: AuthKind
  }) {
    this.isAuthenticated = params.isAuthenticated
    this.isService = params.isService
    this.user = params.user
    this.token = params.token
    this.sessionId = params.sessionId
    this.authKind = params.authKind
  }

  requireUser(): SessionUser {
    if (!this.user) {
      throw new Error("Unauthorized")
    }
    return this.user
  }
}

function toSessionUser(user: {
  id: string
  username: string
  email: string | null
  totpEnabled: boolean
  emailMfaEnabled: boolean
}): SessionUser {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    totpEnabled: user.totpEnabled,
    emailMfaEnabled: user.emailMfaEnabled,
  }
}

async function resolveSessionToken(token: string): Promise<ResolvedCredential | null> {
  const tokenHash = sha256Hex(token)
  const cacheKey = `${CACHE_PREFIX_SESSION}${tokenHash}`
  const cached = await cache.get<ResolvedCredential>(cacheKey)
  if (cached) return cached

  const sessionRow = await db.orm.sessions.where({ accessTokenHash: tokenHash }).first()
  if (!sessionRow) {
    return null
  }

  const now = Date.now()
  if (sessionRow.accessExpiresAt.getTime() <= now) {
    if (sessionRow.refreshExpiresAt && sessionRow.refreshExpiresAt.getTime() <= now) {
      await db.orm.sessions.where({ id: sessionRow.id }).deleteFirst()
    }
    await cache.del(cacheKey)
    return null
  }

  const user = await db.orm.users.where({ id: sessionRow.userId }).first()
  if (!user) {
    await db.orm.sessions.where({ id: sessionRow.id }).deleteFirst()
    await cache.del(cacheKey)
    return null
  }

  const resolved: ResolvedCredential = {
    valid: true,
    authKind: "session",
    user: toSessionUser(user),
    sessionId: sessionRow.id,
  }

  const remainingSeconds = Math.max(1, Math.floor((sessionRow.accessExpiresAt.getTime() - now) / MS_PER_SECOND))
  await cache.set(cacheKey, resolved, Math.min(SESSION_CACHE_TTL_SECONDS, remainingSeconds))
  return resolved
}

async function resolveApiKey(token: string): Promise<ResolvedCredential | null> {
  const keyHash = sha256Hex(token)
  const cacheKey = `${CACHE_PREFIX_API_KEY}${keyHash}`
  const cached = await cache.get<ResolvedCredential>(cacheKey)
  if (cached) return cached

  const apiKeyRow = await db.orm.api_keys.where({ hash: keyHash }).first()
  if (!apiKeyRow || apiKeyRow.disabled) return null
  if (apiKeyRow.expiresAt && apiKeyRow.expiresAt.getTime() <= Date.now()) {
    return null
  }

  const user = await db.orm.users.where({ id: apiKeyRow.userId }).first()
  if (!user) return null

  await db.orm.api_keys.where({ id: apiKeyRow.id }).updateFirst({
    lastUsedAt: new Date(),
  })

  const resolved: ResolvedCredential = {
    valid: true,
    authKind: "apiKey",
    user: toSessionUser(user),
    sessionId: null,
  }

  await cache.set(cacheKey, resolved, SESSION_CACHE_TTL_SECONDS)
  return resolved
}

async function resolveOAuthToken(token: string): Promise<ResolvedCredential | null> {
  const tokenHash = sha256Hex(token)
  const cacheKey = `${CACHE_PREFIX_OAUTH_TOKEN}${tokenHash}`
  const cached = await cache.get<ResolvedCredential>(cacheKey)
  if (cached) return cached

  const oauthToken = await db.orm.oauth_access_tokens.where({ tokenHash }).first()
  if (!oauthToken || oauthToken.expiresAt.getTime() <= Date.now()) {
    return null
  }

  const user = await db.orm.users.where({ id: oauthToken.userId }).first()
  if (!user) return null

  const resolved: ResolvedCredential = {
    valid: true,
    authKind: "oauth",
    user: toSessionUser(user),
    sessionId: null,
  }

  await cache.set(cacheKey, resolved, SESSION_CACHE_TTL_SECONDS)
  return resolved
}

export async function resolveCredential(token: string | null | undefined): Promise<ResolvedCredential> {
  if (!token) {
    return { valid: false, authKind: null, user: null, sessionId: null }
  }

  if (token.startsWith(TOKEN_PREFIX_SESSION)) {
    const resolved = await resolveSessionToken(token)
    if (resolved) return resolved
  } else if (token.startsWith(TOKEN_PREFIX_API_KEY)) {
    const resolved = await resolveApiKey(token)
    if (resolved) return resolved
  } else if (token.startsWith(TOKEN_PREFIX_OAUTH_ACCESS)) {
    const resolved = await resolveOAuthToken(token)
    if (resolved) return resolved
  }

  return { valid: false, authKind: null, user: null, sessionId: null }
}

export function extractTokenFromHeaders(headers: Headers, cookieToken?: string): string | null {
  const authHeader = headers.get(HEADER_AUTHORIZATION)
  if (authHeader && authHeader.startsWith(BEARER_PREFIX)) {
    return authHeader.slice(BEARER_PREFIX.length).trim()
  }
  const apiKey = headers.get(HEADER_API_KEY) ?? headers.get(HEADER_API_KEY_ALT)
  if (apiKey) return apiKey.trim()
  if (cookieToken) return cookieToken
  return null
}

export function isValidServiceSecret(headers: Headers): boolean {
  const provided = headers.get(HEADER_SERVICE_SECRET)
  if (!provided) return false
  return timingSafeEqual(provided, env.INTERNAL_SERVICE_SECRET)
}

async function tryRefreshFromCookie(
  refreshToken: string,
  meta: { userAgent: string | null; ipAddress: string | null },
  cookieStore: CookieStore
): Promise<{ resolved: ResolvedCredential; accessToken: string } | null> {
  const refreshHash = sha256Hex(refreshToken)
  const existing = await db.orm.sessions.where({ refreshTokenHash: refreshHash }).first()
  if (!existing) return null
  if (existing.refreshExpiresAt && existing.refreshExpiresAt.getTime() <= Date.now()) {
    await cache.del(`${CACHE_PREFIX_SESSION}${existing.accessTokenHash}`)
    await db.orm.sessions.where({ id: existing.id }).deleteFirst()
    return null
  }
  const user = await db.orm.users.where({ id: existing.userId }).first()
  if (!user) return null

  await cache.del(`${CACHE_PREFIX_SESSION}${existing.accessTokenHash}`)
  await db.orm.sessions.where({ id: existing.id }).deleteFirst()

  const accessTtlSeconds = DEFAULT_SESSION_TTL_SECONDS
  const refreshTtlSeconds = DEFAULT_REFRESH_TTL_SECONDS
  const now = Date.now()
  const accessExpiresAt = new Date(now + accessTtlSeconds * MS_PER_SECOND)
  const newAccessToken = generatePrefixedToken(TOKEN_PREFIX_SESSION)
  const newRefreshToken = generatePrefixedToken(TOKEN_PREFIX_REFRESH)
  const newSessionId = generateHexId()

  await db.orm.sessions.create({
    id: newSessionId,
    userId: user.id,
    accessTokenHash: sha256Hex(newAccessToken),
    refreshTokenHash: sha256Hex(newRefreshToken),
    accessExpiresAt,
    refreshExpiresAt: new Date(now + refreshTtlSeconds * MS_PER_SECOND),
    userAgent: meta.userAgent,
    lastIpAddress: meta.ipAddress,
  })

  const sessionUser = toSessionUser(user)
  const resolved: ResolvedCredential = {
    valid: true,
    authKind: "session",
    user: sessionUser,
    sessionId: newSessionId,
  }
  await cache.set(
    `${CACHE_PREFIX_SESSION}${sha256Hex(newAccessToken)}`,
    resolved,
    Math.min(SESSION_CACHE_TTL_SECONDS, accessTtlSeconds)
  )

  setSessionCookies(cookieStore, {
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
    accessTtlSeconds,
    refreshTtlSeconds,
  })

  return { resolved, accessToken: newAccessToken }
}

export async function invalidateUserSessionsCache(userId: string): Promise<void> {
  const rows = await db.orm.sessions.where({ userId }).all()
  await Promise.all(rows.map((row) => cache.del(`${CACHE_PREFIX_SESSION}${row.accessTokenHash}`)))
}

export const sessionPlugin = new Elysia({ name: "eleuthia-session" })
  .derive("plugin", async ({ request, cookie }) => {
    const isService = isValidServiceSecret(request.headers)
    const rawCookie = cookie[COOKIE_ACCESS_TOKEN]?.value
    const cookieToken = typeof rawCookie === "string" ? rawCookie : undefined
    let token = extractTokenFromHeaders(request.headers, cookieToken)
    let resolved = await resolveCredential(token)

    if (!resolved.valid) {
      const rawRefresh = cookie[COOKIE_REFRESH_TOKEN]?.value
      const refreshToken = typeof rawRefresh === "string" ? rawRefresh : undefined
      if (refreshToken) {
        const refreshed = await tryRefreshFromCookie(
          refreshToken,
          {
            userAgent: request.headers.get("user-agent"),
            ipAddress: request.headers.get("x-forwarded-for"),
          },
          cookie as unknown as CookieStore
        )
        if (refreshed) {
          resolved = refreshed.resolved
          token = refreshed.accessToken
        }
      }
    }

    const session = new Session({
      isAuthenticated: resolved.valid,
      isService,
      user: resolved.user,
      token,
      sessionId: resolved.sessionId,
      authKind: resolved.valid ? resolved.authKind : isService ? "service" : null,
    })

    return { session }
  })
  .macro({
    skipSession(enabled: boolean) {
      if (!enabled) return
      return {}
    },
    requireAuth(enabled: boolean) {
      if (!enabled) return
      return {
        beforeHandle({ session, status }: { session?: Session; status: (code: number, body: { error: string }) => unknown }) {
          if (!session?.isAuthenticated || !session.user) {
            return status(HTTP_UNAUTHORIZED, { error: "Unauthorized" })
          }
        },
      }
    },
  })
