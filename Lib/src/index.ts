import { Elysia } from "elysia"

export { toSafeUser, type SafeUser, type SafeUserExternalLink } from "./safe-user"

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
}

export interface EleuthiaAuthPluginOptions {
  eleuthiaUrl: string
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
    verify(token: string | null, incomingServiceSecret?: string | null) {
      return requestJson<AuthVerifyResponse>("/eleuthia/auth/verify", {
        method: "POST",
        headers: buildVerifyHeaders(options.serviceSecret, incomingServiceSecret),
        body: JSON.stringify(token ? { token } : {}),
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
        }
        return {
          session: emptySession,
          user: null as SessionUser | null,
          isService: false,
        }
      }

      try {
        const verified = await client.verify(token, incomingServiceSecret)
        return {
          session: verified,
          user: verified.user,
          isService: verified.isService,
        }
      } catch {
        const failedSession: AuthVerifyResponse = {
          valid: false,
          authKind: null,
          user: null,
          sessionId: null,
          isService: false,
        }
        return {
          session: failedSession,
          user: null as SessionUser | null,
          isService: false,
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
    })
}
