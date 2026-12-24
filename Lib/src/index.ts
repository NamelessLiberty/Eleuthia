import { Elysia } from "elysia"
import { hasPermission, hasRole } from "./permissions"
import type { RoleInfo, RoleInput, UserAccessInfo } from "./permissions"

export { toSafeUser, type SafeUser, type SafeUserExternalLink } from "./safe-user"
export { hasPermission, hasRole, type RoleInfo, type RoleInput, type UserAccessInfo } from "./permissions"

export type EleuthiaApp = Elysia

const HTTP_UNAUTHORIZED = 401
const HTTP_FORBIDDEN = 403
const BEARER_PREFIX = "Bearer "
const HEADER_AUTHORIZATION = "authorization"
const HEADER_API_KEY = "x-api-key"
const HEADER_API_KEY_ALT = "apikey"
const HEADER_SERVICE_SECRET = "x-service-secret"
const COOKIE_ACCESS_TOKEN = "eleuthia_session"

export interface SessionUser {
  id: string
  username: string
  email: string | null
  totpEnabled: boolean
  emailMfaEnabled: boolean
}

export type AuthKind = "session" | "apiKey" | "oauth" | "service" | null

export interface AuthVerifyResponse {
  valid: boolean
  authKind: AuthKind
  user: SessionUser | null
  sessionId: string | null
  isService: boolean
  roles?: string[]
  permissions?: string[]
}

export interface EleuthiaAuthPluginOptions {
  eleuthiaUrl: string
  appId?: string
  serviceSecret?: string
  allowServiceBypass?: boolean
  fetchFn?: (input: string | URL | Request, init?: RequestInit) => Promise<Response>
}

export interface EleuthiaClientOptions {
  serviceSecret?: string
  fetchFn?: (input: string | URL | Request, init?: RequestInit) => Promise<Response>
}

function extractCredential(headers: Headers, cookieToken?: string): string | null {
  const authHeader = headers.get(HEADER_AUTHORIZATION)
  if (authHeader && authHeader.startsWith(BEARER_PREFIX)) {
    return authHeader.slice(BEARER_PREFIX.length).trim()
  }
  const apiKey = headers.get(HEADER_API_KEY) ?? headers.get(HEADER_API_KEY_ALT)
  if (apiKey) return apiKey.trim()
  if (cookieToken) return cookieToken
  return null
}

function buildVerifyHeaders(serviceSecret?: string, incomingServiceSecret?: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
  }
  const secretToForward = incomingServiceSecret ?? serviceSecret
  if (secretToForward) {
    headers[HEADER_SERVICE_SECRET] = secretToForward
  }
  return headers
}

function buildQuery(params: Record<string, string | boolean | undefined>): string {
  const search = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined) search.set(k, String(v))
  }
  const qs = search.toString()
  return qs ? `?${qs}` : ""
}

export function createEleuthiaClient(baseUrl: string, options: EleuthiaClientOptions = {}) {
  const normalizedBase = baseUrl.replace(/\/$/, "")
  const fetcher = options.fetchFn ?? globalThis.fetch

  async function requestJson<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers)
    if (!headers.has("content-type")) {
      headers.set("content-type", "application/json")
    }
    if (options.serviceSecret && !headers.has(HEADER_SERVICE_SECRET)) {
      headers.set(HEADER_SERVICE_SECRET, options.serviceSecret)
    }

    const res = await fetcher(`${normalizedBase}${path}`, {
      ...init,
      headers,
    })

    if (!res.ok) {
      throw new Error(`Eleuthia request failed (${res.status}) for ${path}`)
    }
    return (await res.json()) as T
  }

  return {
    verify(token: string | null, incomingServiceSecret?: string | null, appId?: string) {
      const payload: { token?: string; appId?: string } = {}
      if (token) payload.token = token
      if (appId) payload.appId = appId
      return requestJson<AuthVerifyResponse>("/eleuthia/auth/verify", {
        method: "POST",
        headers: buildVerifyHeaders(options.serviceSecret, incomingServiceSecret),
        body: JSON.stringify(payload),
      })
    },
    getSession(token: string) {
      return requestJson<AuthVerifyResponse>("/eleuthia/auth/session", {
        method: "GET",
        headers: {
          [HEADER_AUTHORIZATION]: `${BEARER_PREFIX}${token}`,
        },
      })
    },
    login(body: { username: string; password: string; mfaCode?: string }) {
      return requestJson<{ accessToken: string; refreshToken: string; expiresAt: string; user: SessionUser }>("/eleuthia/auth/login", {
        method: "POST",
        body: JSON.stringify(body),
      })
    },
    register(body: { username: string; email: string; password: string }) {
      return requestJson<{ accessToken: string; refreshToken: string; expiresAt: string; user: SessionUser }>("/eleuthia/auth/register", {
        method: "POST",
        body: JSON.stringify(body),
      })
    },
    refresh(refreshToken: string) {
      return requestJson<{ accessToken: string; refreshToken: string; expiresAt: string; user: SessionUser }>("/eleuthia/auth/refresh", {
        method: "POST",
        body: JSON.stringify({ refreshToken }),
      })
    },
    logout(token: string) {
      return requestJson<{ ok: boolean }>("/eleuthia/auth/logout", {
        method: "POST",
        headers: {
          [HEADER_AUTHORIZATION]: `${BEARER_PREFIX}${token}`,
        },
      })
    },
    getMyAccess(token: string, appId?: string) {
      return requestJson<UserAccessInfo>(`/eleuthia/roles/me${buildQuery({ appId })}`, {
        method: "GET",
        headers: {
          [HEADER_AUTHORIZATION]: `${BEARER_PREFIX}${token}`,
        },
      })
    },
    getUserAccess(userId: string, appId?: string) {
      return requestJson<UserAccessInfo>(`/eleuthia/roles/users/${encodeURIComponent(userId)}${buildQuery({ appId })}`, {
        method: "GET",
      })
    },
    checkPermission(userId: string, permission: string, appId?: string) {
      return requestJson<{ allowed: boolean; appId: string | null; roles: string[]; permissions: string[] }>(
        `/eleuthia/roles/users/${encodeURIComponent(userId)}/check${buildQuery({ permission, appId })}`,
        { method: "GET" }
      )
    },
    listRoles(appId?: string, includeGlobal?: boolean) {
      return requestJson<{ roles: RoleInfo[] }>(`/eleuthia/roles${buildQuery({ appId, includeGlobal })}`, {
        method: "GET",
      })
    },
    createRole(body: { appId?: string | null; name: string; description?: string | null; permissions: string[] }) {
      return requestJson<{ role: RoleInfo }>("/eleuthia/roles", {
        method: "POST",
        body: JSON.stringify(body),
      })
    },
    updateRole(roleId: string, body: { name?: string; description?: string | null; permissions?: string[] }) {
      return requestJson<{ role: RoleInfo }>(`/eleuthia/roles/${encodeURIComponent(roleId)}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      })
    },
    deleteRole(roleId: string) {
      return requestJson<{ ok: boolean }>(`/eleuthia/roles/${encodeURIComponent(roleId)}`, {
        method: "DELETE",
      })
    },
    syncAppRoles(appId: string, roles: RoleInput[]) {
      return requestJson<{ appId: string; roles: RoleInfo[] }>(`/eleuthia/roles/apps/${encodeURIComponent(appId)}`, {
        method: "PUT",
        body: JSON.stringify({ roles }),
      })
    },
    assignRole(userId: string, roleId: string) {
      return requestJson<{ ok: boolean; created: boolean; role: RoleInfo; access: UserAccessInfo }>(
        `/eleuthia/roles/users/${encodeURIComponent(userId)}`,
        {
          method: "POST",
          body: JSON.stringify({ roleId }),
        }
      )
    },
    removeRole(userId: string, roleId: string) {
      return requestJson<{ ok: boolean }>(
        `/eleuthia/roles/users/${encodeURIComponent(userId)}/${encodeURIComponent(roleId)}`,
        {
          method: "DELETE",
        }
      )
    },
  }
}

export function eleuthiaAuthPlugin(options: EleuthiaAuthPluginOptions) {
  const client = createEleuthiaClient(options.eleuthiaUrl, {
    serviceSecret: options.serviceSecret,
    fetchFn: options.fetchFn,
  })
  const allowServiceBypass = options.allowServiceBypass ?? true

  return new Elysia({ name: "eleuthia-auth-plugin" })
    .derive("global", async ({ request, cookie }) => {
      const rawCookie = cookie[COOKIE_ACCESS_TOKEN]?.value
      const cookieToken = typeof rawCookie === "string" ? rawCookie : undefined
      const token = extractCredential(request.headers, cookieToken)
      const incomingServiceSecret = request.headers.get(HEADER_SERVICE_SECRET)

      if (!token && !incomingServiceSecret) {
        const emptySession: AuthVerifyResponse = {
          valid: false,
          authKind: null,
          user: null,
          sessionId: null,
          isService: false,
          roles: [],
          permissions: [],
        }
        return {
          session: emptySession,
          user: null as SessionUser | null,
          isService: false,
          roles: [] as string[],
          permissions: [] as string[],
        }
      }

      try {
        const verified = await client.verify(token, incomingServiceSecret, options.appId)
        const effectiveIsService = Boolean(incomingServiceSecret) && verified.isService
        const roles = verified.roles ?? []
        const permissions = verified.permissions ?? []
        return {
          session: { ...verified, isService: effectiveIsService },
          user: verified.user,
          isService: effectiveIsService,
          roles,
          permissions,
        }
      } catch {
        const failedSession: AuthVerifyResponse = {
          valid: false,
          authKind: null,
          user: null,
          sessionId: null,
          isService: false,
          roles: [],
          permissions: [],
        }
        return {
          session: failedSession,
          user: null as SessionUser | null,
          isService: false,
          roles: [] as string[],
          permissions: [] as string[],
        }
      }
    })
    .macro({
      requireAuth(enabled: boolean) {
        if (!enabled) return
        return {
          beforeHandle({
            session,
            isService,
            status,
          }: {
            session?: AuthVerifyResponse
            isService?: boolean
            status: (code: number, body: { error: string }) => unknown
          }) {
            if (allowServiceBypass && isService) return
            if (!session?.valid || !session.user) {
              return status(HTTP_UNAUTHORIZED, { error: "Unauthorized" })
            }
          },
        }
      },
      requireService(enabled: boolean) {
        if (!enabled) return
        return {
          beforeHandle({
            isService,
            status,
          }: {
            isService?: boolean
            status: (code: number, body: { error: string }) => unknown
          }) {
            if (!isService) {
              return status(HTTP_FORBIDDEN, { error: "Forbidden: internal service access required" })
            }
          },
        }
      },
      requireRole(required: string | string[]) {
        const requiredRoles = Array.isArray(required) ? required : [required]
        if (requiredRoles.length === 0) return
        return {
          beforeHandle({
            session,
            isService,
            roles,
            status,
          }: {
            session?: AuthVerifyResponse
            isService?: boolean
            roles?: string[]
            status: (code: number, body: { error: string }) => unknown
          }) {
            if (allowServiceBypass && isService) return
            if (!session?.valid || !session.user) {
              return status(HTTP_UNAUTHORIZED, { error: "Unauthorized" })
            }
            const userRoles = roles ?? session.roles ?? []
            if (!requiredRoles.some((r) => hasRole(userRoles, r))) {
              return status(HTTP_FORBIDDEN, { error: `Forbidden: requires role ${requiredRoles.join(" or ")}` })
            }
          },
        }
      },
      requirePermission(required: string | string[]) {
        const requiredPermissions = Array.isArray(required) ? required : [required]
        if (requiredPermissions.length === 0) return
        return {
          beforeHandle({
            session,
            isService,
            permissions,
            status,
          }: {
            session?: AuthVerifyResponse
            isService?: boolean
            permissions?: string[]
            status: (code: number, body: { error: string }) => unknown
          }) {
            if (allowServiceBypass && isService) return
            if (!session?.valid || !session.user) {
              return status(HTTP_UNAUTHORIZED, { error: "Unauthorized" })
            }
            const userPermissions = permissions ?? session.permissions ?? []
            if (!requiredPermissions.some((p) => hasPermission(userPermissions, p))) {
              return status(HTTP_FORBIDDEN, {
                error: `Forbidden: requires permission ${requiredPermissions.join(" or ")}`,
              })
            }
          },
        }
      },
    })
}
