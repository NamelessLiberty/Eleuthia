/**
 * Shared single-flight auth refresh + 401 retry wrapper for browser fetch calls.
 *
 * When an access token cookie expires while the refresh token cookie is still valid,
 * concurrent API calls that receive 401 share a single `POST <baseUrl>/auth/refresh`
 * request and then retry once with the refreshed session cookie.
 */

const REFRESH_TARGET_APP_HEADER = "x-target-app"
const REFRESH_TARGET_APP_ID = "eleuthia"
const REFRESH_FAILURE_COOLDOWN_MS = 1_500

export const SESSION_EXPIRED_EVENT = "eleuthia:session-expired"

const NON_REFRESHABLE_AUTH_PATH_RE =
  /\/auth\/(?:refresh|login|register|logout|check-availability)\/?$|\/auth\/(?:mfa|passkey)\/|\/auth\/quick-connect\/(?:init|poll)\/?$/i

const AUTH_SUCCESS_PATH_RE =
  /\/auth\/(?:login|register)\/?$|\/auth\/mfa\/(?:totp|backup|email\/verify|passkey\/verify)\/?$|\/auth\/passkey\/verify\/?$|\/auth\/quick-connect\/poll\/?$/i

const inFlightRefreshByUrl = new Map<string, Promise<boolean>>()
const refreshGenerationByUrl = new Map<string, number>()
const lastRefreshFailedByUrl = new Map<string, number>()

export interface AuthFetchOptions {
  /** Base URL for the API proxy (defaults to `"/elysia"`). */
  baseUrl?: string
  /** Underlying fetch implementation (defaults to `globalThis.fetch` resolved lazily). */
  fetcher?: typeof globalThis.fetch
  /** Set to `false` to disable automatic 401 refresh + retry. */
  autoRefresh?: boolean
}

function normalizeBaseUrl(baseUrl = "/elysia"): string {
  return baseUrl.replace(/\/+$/, "")
}

function resolveRefreshUrl(baseUrl = "/elysia"): string {
  const normalized = normalizeBaseUrl(baseUrl)
  if (normalized.startsWith("http://") || normalized.startsWith("https://")) {
    return `${normalized}/auth/refresh`
  }
  const path = normalized ? (normalized.startsWith("/") ? normalized : `/${normalized}`) : ""
  return `${path}/auth/refresh`
}

function resolveRefreshKey(refreshUrl: string): string {
  if (typeof window === "undefined") return refreshUrl
  try {
    return new URL(refreshUrl, window.location.origin).toString()
  } catch {
    return refreshUrl
  }
}

function getRequestUrlString(input: RequestInfo | URL): string {
  if (typeof input === "string") return input
  if (input instanceof URL) return input.toString()
  return input.url
}

function getRequestPathname(urlStr: string): string {
  try {
    const base = typeof window !== "undefined" ? window.location.origin : "http://localhost"
    return new URL(urlStr, base).pathname
  } catch {
    return urlStr.split("?")[0] ?? urlStr
  }
}

function shouldSkipAuthRefresh(urlStr: string): boolean {
  const pathname = getRequestPathname(urlStr)
  return NON_REFRESHABLE_AUTH_PATH_RE.test(pathname)
}

function isAuthSuccessEndpoint(urlStr: string): boolean {
  const pathname = getRequestPathname(urlStr)
  return AUTH_SUCCESS_PATH_RE.test(pathname)
}

function headersHaveExplicitAuth(headers?: HeadersInit): boolean {
  if (!headers) return false
  const h = headers instanceof Headers ? headers : new Headers(headers)
  return h.has("authorization") || h.has("x-api-key") || h.has("apikey")
}

function hasExplicitAuthHeader(input: RequestInfo | URL, init?: RequestInit): boolean {
  if (input instanceof Request && headersHaveExplicitAuth(input.headers)) return true
  if (init?.headers && headersHaveExplicitAuth(init.headers)) return true
  return false
}

function isInitBodyReplayable(init?: RequestInit): boolean {
  if (!init?.body) return true
  if (typeof ReadableStream !== "undefined" && init.body instanceof ReadableStream) {
    return false
  }
  return true
}

function releaseUnusedClone(clone: RequestInfo | URL, original: RequestInfo | URL): void {
  if (clone instanceof Request && clone !== original && clone.body && !clone.bodyUsed) {
    void clone.body.cancel().catch(() => {})
  }
}

/**
 * Clears any in-memory refresh cooldown / state (primarily useful for tests).
 */
export function resetAuthRefreshState(): void {
  inFlightRefreshByUrl.clear()
  refreshGenerationByUrl.clear()
  lastRefreshFailedByUrl.clear()
}

/**
 * Triggers a single-flight `POST <baseUrl>/auth/refresh` request.
 * Returns `true` if the session was refreshed, `false` otherwise.
 */
export function refreshAuthSession(options: Pick<AuthFetchOptions, "baseUrl" | "fetcher"> = {}): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false)

  const refreshUrl = resolveRefreshUrl(options.baseUrl)
  const refreshKey = resolveRefreshKey(refreshUrl)

  const existing = inFlightRefreshByUrl.get(refreshKey)
  if (existing) return existing

  const lastFailed = lastRefreshFailedByUrl.get(refreshKey)
  if (lastFailed && Date.now() - lastFailed < REFRESH_FAILURE_COOLDOWN_MS) {
    return Promise.resolve(false)
  }

  const baseFetch = options.fetcher ?? globalThis.fetch

  const pending = (async (): Promise<boolean> => {
    try {
      const res = await baseFetch(refreshUrl, {
        method: "POST",
        credentials: "include",
        headers: {
          "content-type": "application/json",
          [REFRESH_TARGET_APP_HEADER]: REFRESH_TARGET_APP_ID,
        },
        body: "{}",
      })
      if (res.ok) {
        refreshGenerationByUrl.set(refreshKey, (refreshGenerationByUrl.get(refreshKey) ?? 0) + 1)
        lastRefreshFailedByUrl.delete(refreshKey)
        return true
      }
      if (res.status === 401 || res.status === 403) {
        lastRefreshFailedByUrl.set(refreshKey, Date.now())
        window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT))
      }
      return false
    } catch {
      return false
    } finally {
      inFlightRefreshByUrl.delete(refreshKey)
    }
  })()

  inFlightRefreshByUrl.set(refreshKey, pending)
  return pending
}

/**
 * Creates a `fetch` function that transparently refreshes an expired access token
 * on 401 responses and retries the original request once.
 *
 * On the server (`typeof window === "undefined"`) or when `autoRefresh` is `false`,
 * it passes through directly to the underlying `fetch`.
 */
export function createAuthFetch(options: AuthFetchOptions = {}): typeof globalThis.fetch {
  const autoRefresh = options.autoRefresh ?? true
  const baseUrl = options.baseUrl ?? "/elysia"
  const refreshUrl = resolveRefreshUrl(baseUrl)

  const wrapped = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const baseFetch = options.fetcher ?? globalThis.fetch
    if (!autoRefresh || typeof window === "undefined") {
      return baseFetch(input, init)
    }

    const urlStr = getRequestUrlString(input)
    const refreshKey = resolveRefreshKey(refreshUrl)
    const skipRefresh =
      shouldSkipAuthRefresh(urlStr) ||
      hasExplicitAuthHeader(input, init) ||
      !isInitBodyReplayable(init) ||
      (input instanceof Request && input.bodyUsed)

    let retryInput: RequestInfo | URL = input
    let canRetry = !skipRefresh
    if (canRetry && input instanceof Request) {
      try {
        retryInput = input.clone()
      } catch {
        canRetry = false
      }
    }

    const generationBeforeRequest = refreshGenerationByUrl.get(refreshKey) ?? 0
    let res: Response
    try {
      res = await baseFetch(input, init)
    } catch (err) {
      if (canRetry) releaseUnusedClone(retryInput, input)
      throw err
    }

    if (res.ok && isAuthSuccessEndpoint(urlStr)) {
      lastRefreshFailedByUrl.delete(refreshKey)
      if (canRetry) releaseUnusedClone(retryInput, input)
      return res
    }

    if (res.status !== 401 || !canRetry) {
      if (canRetry) releaseUnusedClone(retryInput, input)
      return res
    }

    if ((refreshGenerationByUrl.get(refreshKey) ?? 0) > generationBeforeRequest) {
      void res.body?.cancel().catch(() => {})
      return baseFetch(retryInput, init)
    }

    const refreshed = await refreshAuthSession({ baseUrl, fetcher: baseFetch })
    if (!refreshed) {
      releaseUnusedClone(retryInput, input)
      return res
    }

    void res.body?.cancel().catch(() => {})
    return baseFetch(retryInput, init)
  }

  return wrapped as typeof globalThis.fetch
}

const defaultAuthFetch = createAuthFetch({ baseUrl: "/elysia" })

/**
 * Drop-in replacement for `fetch` against `/elysia/*` that automatically refreshes
 * expired access tokens once on 401 responses.
 */
export function fetchWithAuthRefresh(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  return defaultAuthFetch(input, init)
}
