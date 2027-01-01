import { Elysia } from "elysia"
import { hasPermission, hasRole } from "./permissions"
import type { RoleInfo, RoleInput, UserAccessInfo } from "./permissions"
import {
  ELEUTHIA_APP_ID,
  ELEUTHIA_TARGET_APP_HEADER,
  createEleuthiaTreaty,
  extractTreatyErrorMessage,
  type CreateEleuthiaTreatyOptions,
  type EleuthiaTreatyClient,
} from "./treaty"

export { toSafeUser, type SafeUser, type SafeUserExternalLink } from "./safe-user"
export { hasPermission, hasRole, type RoleInfo, type RoleInput, type UserAccessInfo } from "./permissions"
export {
  PASSWORD_MIN_LENGTH,
  PASSWORD_MIN_NUMBERS,
  PASSWORD_RULE_COUNT,
  evaluatePasswordStrength,
  type PasswordStrengthEvaluation,
  type PasswordStrengthRuleItem,
} from "./password-strength"
export {
  ELEUTHIA_APP_ID,
  ELEUTHIA_TARGET_APP_HEADER,
  createEleuthiaTreaty,
  extractTreatyErrorMessage,
  type CreateEleuthiaTreatyOptions,
  type EleuthiaTreatyClient,
}
export {
  SESSION_EXPIRED_EVENT,
  createAuthFetch,
  fetchWithAuthRefresh,
  refreshAuthSession,
  type AuthFetchOptions,
} from "./auth-fetch"

export type EleuthiaApp = Elysia

const HTTP_UNAUTHORIZED = 401
const HTTP_FORBIDDEN = 403
const BEARER_PREFIX = "Bearer "
const HEADER_AUTHORIZATION = "authorization"
const HEADER_API_KEY = "x-api-key"
const HEADER_API_KEY_ALT = "apikey"
const HEADER_SERVICE_SECRET = "x-service-secret"
const COOKIE_ACCESS_TOKEN = "eleuthia_tk"

export interface SessionUser {
  id: string
  username: string
  email: string | null
  emailVerified?: boolean
  displayName?: string | null
  avatarUrl?: string | null
  totpEnabled: boolean
  emailMfaEnabled: boolean
  securityVersion?: number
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
  fetchFn?: typeof globalThis.fetch
}

export interface EleuthiaClientOptions {
  serviceSecret?: string
  fetchFn?: typeof globalThis.fetch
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

function buildAuthHeaders(
  token?: string | null,
  serviceSecret?: string,
  incomingServiceSecret?: string | null
): Record<string, string> {
  const headers: Record<string, string> = {}
  const secretToForward = incomingServiceSecret ?? serviceSecret
  if (secretToForward) {
    headers[HEADER_SERVICE_SECRET] = secretToForward
  }
  if (token) {
    headers[HEADER_AUTHORIZATION] = `${BEARER_PREFIX}${token}`
  }
  return headers
}

function unwrapOrThrow<T>(
  path: string,
  result: { data: T | null; error: { status?: unknown; value?: unknown } | null }
): T {
  if (result.error) {
    const message = extractTreatyErrorMessage(result.error, `Eleuthia request failed (${String(result.error.status ?? "error")}) for ${path}`)
    throw new Error(message)
  }
  return result.data as T
}

export interface EleuthiaClient {
  treaty: EleuthiaTreatyClient
  verify(token: string | null, incomingServiceSecret?: string | null, appId?: string): Promise<AuthVerifyResponse>
  getSession(token: string): Promise<AuthVerifyResponse>
  login(body: { identifier: string; password: string; clientType?: "web" | "extension" | "mobile" | "desktop" | "tv"; deviceName?: string }): Promise<unknown>
  register(body: { username: string; email: string; password: string; displayName?: string; clientType?: "web" | "extension" | "mobile" | "desktop" | "tv"; deviceName?: string }): Promise<unknown>
  refresh(refreshToken?: string): Promise<unknown>
  logout(token?: string): Promise<unknown>
  getMyAccess(token: string, appId?: string): Promise<UserAccessInfo>
  getUserAccess(userId: string, appId?: string): Promise<UserAccessInfo>
  checkPermission(userId: string, permission: string, appId?: string): Promise<{ allowed: boolean; appId: string | null; roles: string[]; permissions: string[] }>
  listRoles(appId?: string, includeGlobal?: boolean): Promise<{ roles: RoleInfo[] }>
  createRole(body: { appId?: string | null; name: string; description?: string | null; permissions: string[] }): Promise<{ role: RoleInfo }>
  updateRole(roleId: string, body: { name?: string; description?: string | null; permissions?: string[] }): Promise<{ role: RoleInfo }>
  deleteRole(roleId: string): Promise<{ ok: boolean }>
  syncAppRoles(appId: string, roles: RoleInput[]): Promise<{ appId: string; roles: RoleInfo[] }>
  assignRole(userId: string, roleId: string): Promise<{ ok: boolean; created: boolean; role: RoleInfo; access: UserAccessInfo }>
  removeRole(userId: string, roleId: string): Promise<{ ok: boolean }>
}

export function createEleuthiaClient(baseUrl: string, options: EleuthiaClientOptions = {}): EleuthiaClient {
  const baseHeaders: Record<string, string> = options.serviceSecret
    ? { [HEADER_SERVICE_SECRET]: options.serviceSecret }
    : {}
  const api = createEleuthiaTreaty(baseUrl, {
    headers: baseHeaders,
    fetcher: options.fetchFn,
  })

  return {
    treaty: api,
    async verify(token: string | null, incomingServiceSecret?: string | null, appId?: string): Promise<AuthVerifyResponse> {
      const headers = buildAuthHeaders(token, options.serviceSecret, incomingServiceSecret)
      const { data, error } = await api.auth.me.get({ headers })
      if (error || !data?.user) {
        return {
          valid: false,
          authKind: null,
          user: null,
          sessionId: null,
          isService: Boolean(incomingServiceSecret),
          roles: [],
          permissions: [],
        }
      }
      let roles = data.roles ?? []
      let permissions = data.permissions ?? []
      if (appId) {
        const accessRes = await api.roles.me.get({ query: { appId }, headers })
        if (!accessRes.error && accessRes.data) {
          roles = accessRes.data.roles
          permissions = accessRes.data.permissions
        }
      }
      return {
        valid: true,
        authKind: data.authKind,
        user: data.user,
        sessionId: data.sessionId,
        isService: data.authKind === "service",
        roles,
        permissions,
      }
    },
    async getSession(token: string): Promise<AuthVerifyResponse> {
      const data = unwrapOrThrow(
        "/auth/me",
        await api.auth.me.get({ headers: buildAuthHeaders(token, options.serviceSecret) })
      )
      return {
        valid: true,
        authKind: data.authKind,
        user: data.user,
        sessionId: data.sessionId,
        isService: data.authKind === "service",
        roles: data.roles,
        permissions: data.permissions,
      }
    },
    async login(body: { identifier: string; password: string; clientType?: "web" | "extension" | "mobile" | "desktop" | "tv"; deviceName?: string }) {
      return unwrapOrThrow("/auth/login", await api.auth.login.post(body))
    },
    async register(body: { username: string; email: string; password: string; displayName?: string; clientType?: "web" | "extension" | "mobile" | "desktop" | "tv"; deviceName?: string }) {
      return unwrapOrThrow("/auth/register", await api.auth.register.post(body))
    },
    async refresh(refreshToken?: string) {
      return unwrapOrThrow("/auth/refresh", await api.auth.refresh.post(refreshToken ? { refreshToken } : {}))
    },
    async logout(token?: string) {
      return unwrapOrThrow(
        "/auth/logout",
        await api.auth.logout.post({}, { headers: buildAuthHeaders(token, options.serviceSecret) })
      )
    },
    async getMyAccess(token: string, appId?: string): Promise<UserAccessInfo> {
      return unwrapOrThrow(
        "/roles/me",
        await api.roles.me.get({
          query: appId ? { appId } : {},
          headers: buildAuthHeaders(token, options.serviceSecret),
        })
      )
    },
    async getUserAccess(userId: string, appId?: string): Promise<UserAccessInfo> {
      return unwrapOrThrow(
        `/internal/auth/user-access/${encodeURIComponent(userId)}`,
        await api.internal.auth["user-access"]({ userId }).get({
          query: appId ? { appId } : {},
        })
      )
    },
    async checkPermission(userId: string, permission: string, appId?: string) {
      const access = await unwrapOrThrow(
        `/internal/auth/user-access/${encodeURIComponent(userId)}`,
        await api.internal.auth["user-access"]({ userId }).get({
          query: appId ? { appId } : {},
        })
      )
      return {
        allowed: hasPermission(access.permissions, permission),
        appId: access.appId,
        roles: access.roles,
        permissions: access.permissions,
      }
    },
    async listRoles(appId?: string, includeGlobal?: boolean): Promise<{ roles: RoleInfo[] }> {
      return unwrapOrThrow(
        "/roles",
        await api.roles.get({
          query: {
            ...(appId ? { appId } : {}),
            ...(includeGlobal !== undefined ? { includeGlobal: includeGlobal ? "true" : "false" } : {}),
          },
        })
      )
    },
    async createRole(body: { appId?: string | null; name: string; description?: string | null; permissions: string[] }): Promise<{ role: RoleInfo }> {
      return unwrapOrThrow("/roles", await api.roles.post(body))
    },
    async updateRole(roleId: string, body: { name?: string; description?: string | null; permissions?: string[] }): Promise<{ role: RoleInfo }> {
      return unwrapOrThrow(`/roles/${encodeURIComponent(roleId)}`, await api.roles({ id: roleId }).patch(body))
    },
    async deleteRole(roleId: string): Promise<{ ok: boolean }> {
      return unwrapOrThrow(`/roles/${encodeURIComponent(roleId)}`, await api.roles({ id: roleId }).delete())
    },
    async syncAppRoles(appId: string, roles: RoleInput[]): Promise<{ appId: string; roles: RoleInfo[] }> {
      return unwrapOrThrow(`/roles/apps/${encodeURIComponent(appId)}`, await api.roles.apps({ appId }).put({ roles }))
    },
    async assignRole(userId: string, roleId: string): Promise<{ ok: boolean; created: boolean; role: RoleInfo; access: UserAccessInfo }> {
      return unwrapOrThrow(`/roles/users/${encodeURIComponent(userId)}`, await api.roles.users({ userId }).post({ roleId }))
    },
    async removeRole(userId: string, roleId: string): Promise<{ ok: boolean }> {
      return unwrapOrThrow(
        `/roles/users/${encodeURIComponent(userId)}/${encodeURIComponent(roleId)}`,
        await api.roles.users({ userId })({ roleId }).delete()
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
          beforeHandle({ session, isService, status }: { session?: AuthVerifyResponse; isService?: boolean; status: (code: number, body: { error: string }) => unknown }) {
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
          beforeHandle({ isService, status }: { isService?: boolean; status: (code: number, body: { error: string }) => unknown }) {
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
          beforeHandle({ session, isService, roles, status }: { session?: AuthVerifyResponse; isService?: boolean; roles?: string[]; status: (code: number, body: { error: string }) => unknown }) {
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
          beforeHandle({ session, isService, permissions, status }: { session?: AuthVerifyResponse; isService?: boolean; permissions?: string[]; status: (code: number, body: { error: string }) => unknown }) {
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
