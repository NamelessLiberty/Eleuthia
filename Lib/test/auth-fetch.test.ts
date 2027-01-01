import { afterEach, beforeEach, describe, expect, it } from "bun:test"
import {
  SESSION_EXPIRED_EVENT,
  createAuthFetch,
  refreshAuthSession,
  resetAuthRefreshState,
} from "../src/auth-fetch"

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })
}

describe("auth-fetch", () => {
  const originalWindow = (globalThis as { window?: unknown }).window

  beforeEach(() => {
    resetAuthRefreshState()
    const target = new EventTarget()
    ;(globalThis as { window?: unknown }).window = {
      location: { origin: "https://borealis.example.com" },
      dispatchEvent: (event: Event) => target.dispatchEvent(event),
      addEventListener: target.addEventListener.bind(target),
      removeEventListener: target.removeEventListener.bind(target),
    }
  })

  afterEach(() => {
    resetAuthRefreshState()
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window
    } else {
      ;(globalThis as { window?: unknown }).window = originalWindow
    }
  })

  it("refreshes once and retries concurrent 401 requests (single-flight)", async () => {
    let tokenValid = false
    let refreshCalls = 0
    const calls: string[] = []

    const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url
      calls.push(`${init?.method ?? "GET"} ${url}`)

      if (url.endsWith("/auth/refresh")) {
        refreshCalls++
        expect(init?.credentials).toBe("include")
        const headers = new Headers(init?.headers)
        expect(headers.get("x-target-app")).toBe("eleuthia")
        await new Promise((r) => setTimeout(r, 20))
        tokenValid = true
        return jsonResponse({ ok: true }, 200)
      }

      if (!tokenValid) {
        return jsonResponse({ error: "Unauthorized" }, 401)
      }
      return jsonResponse({ ok: true, url }, 200)
    }) as typeof globalThis.fetch

    const authFetch = createAuthFetch({ baseUrl: "/elysia", fetcher: mockFetch })

    const [r1, r2, r3] = await Promise.all([
      authFetch("/elysia/auth/me"),
      authFetch("/elysia/borealis/search?q=test"),
      authFetch("/elysia/profile"),
    ])

    expect(r1.status).toBe(200)
    expect(r2.status).toBe(200)
    expect(r3.status).toBe(200)
    expect(refreshCalls).toBe(1)
  })

  it("retries staggered 401 without calling refresh again if refresh succeeded after request started", async () => {
    let refreshCalls = 0
    let resolveSlow401!: () => void
    const slow401Ready = new Promise<void>((r) => {
      resolveSlow401 = r
    })
    let requestBAttempt = 0

    const mockFetch = (async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url
      if (url.endsWith("/auth/refresh")) {
        refreshCalls++
        return jsonResponse({ ok: true }, 200)
      }
      if (url.endsWith("/slow")) {
        requestBAttempt++
        if (requestBAttempt === 1) {
          await slow401Ready
          return jsonResponse({ error: "Unauthorized" }, 401)
        }
        return jsonResponse({ ok: true }, 200)
      }
      return jsonResponse({ ok: true }, 200)
    }) as typeof globalThis.fetch

    const authFetch = createAuthFetch({ baseUrl: "/elysia", fetcher: mockFetch })

    const slowPromise = authFetch("/elysia/slow")
    const refreshed = await refreshAuthSession({ baseUrl: "/elysia", fetcher: mockFetch })
    expect(refreshed).toBe(true)
    resolveSlow401()

    const slowRes = await slowPromise
    expect(slowRes.status).toBe(200)
    expect(refreshCalls).toBe(1)
    expect(requestBAttempt).toBe(2)
  })

  it("does not refresh on login, logout, or refresh 401 responses", async () => {
    let refreshCalls = 0
    const mockFetch = (async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url
      if (url.endsWith("/auth/refresh")) {
        refreshCalls++
      }
      return jsonResponse({ error: "Unauthorized" }, 401)
    }) as typeof globalThis.fetch

    const authFetch = createAuthFetch({ baseUrl: "/elysia", fetcher: mockFetch })
    expect((await authFetch("/elysia/auth/login", { method: "POST", body: "{}" })).status).toBe(401)
    expect((await authFetch("/elysia/auth/logout", { method: "POST", body: "{}" })).status).toBe(401)
    expect((await authFetch("/elysia/auth/refresh", { method: "POST", body: "{}" })).status).toBe(401)
    expect((await authFetch("/elysia/auth/mfa/totp", { method: "POST", body: "{}" })).status).toBe(401)
    expect((await authFetch("/elysia/auth/passkey/verify", { method: "POST", body: "{}" })).status).toBe(401)
    expect((await authFetch("/elysia/auth/quick-connect/poll", { method: "POST", body: "{}" })).status).toBe(401)
    // Only the direct call to /elysia/auth/refresh itself should have hit /auth/refresh.
    expect(refreshCalls).toBe(1)
  })

  it("clones Request bodies so POST retries succeed cleanly", async () => {
    let tokenValid = false
    const seenBodies: string[] = []

    const mockFetch = (async (input: RequestInfo | URL) => {
      const req = input instanceof Request ? input : new Request(input)
      if (req.url.endsWith("/auth/refresh")) {
        tokenValid = true
        return jsonResponse({ ok: true }, 200)
      }
      seenBodies.push(await req.text())
      if (!tokenValid) {
        return jsonResponse({ error: "Unauthorized" }, 401)
      }
      return jsonResponse({ ok: true }, 200)
    }) as typeof globalThis.fetch

    const authFetch = createAuthFetch({ baseUrl: "https://borealis.example.com/elysia", fetcher: mockFetch })
    const request = new Request("https://borealis.example.com/elysia/borealis/favorites", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ targetType: "MEDIA", targetId: "123" }),
    })

    const res = await authFetch(request)
    expect(res.status).toBe(200)
    expect(seenBodies).toEqual([
      JSON.stringify({ targetType: "MEDIA", targetId: "123" }),
      JSON.stringify({ targetType: "MEDIA", targetId: "123" }),
    ])
  })

  it("returns original 401 and emits session-expired when refresh fails with 401", async () => {
    let expiredEvents = 0
    window.addEventListener(SESSION_EXPIRED_EVENT, () => {
      expiredEvents++
    })

    const mockFetch = (async () => jsonResponse({ error: "Unauthorized" }, 401)) as typeof globalThis.fetch
    const authFetch = createAuthFetch({ baseUrl: "/elysia", fetcher: mockFetch })

    const res = await authFetch("/elysia/borealis/search?q=test")
    expect(res.status).toBe(401)
    expect(expiredEvents).toBe(1)

    // Subsequent call within failure cooldown should not spam /auth/refresh
    let refreshCalls = 0
    const mockFetch2 = (async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url
      if (url.endsWith("/auth/refresh")) refreshCalls++
      return jsonResponse({ error: "Unauthorized" }, 401)
    }) as typeof globalThis.fetch
    const authFetch2 = createAuthFetch({ baseUrl: "/elysia", fetcher: mockFetch2 })
    expect((await authFetch2("/elysia/profile")).status).toBe(401)
    expect(refreshCalls).toBe(0)
  })

  it("skips refresh when explicit Authorization or API key header is present", async () => {
    let refreshCalls = 0
    const mockFetch = (async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url
      if (url.endsWith("/auth/refresh")) refreshCalls++
      return jsonResponse({ error: "Unauthorized" }, 401)
    }) as typeof globalThis.fetch

    const authFetch = createAuthFetch({ baseUrl: "/elysia", fetcher: mockFetch })
    expect(
      (await authFetch("/elysia/profile", { headers: { authorization: "Bearer some-token" } })).status,
    ).toBe(401)
    expect((await authFetch("/elysia/profile", { headers: { "x-api-key": "nl_key" } })).status).toBe(401)
    expect(refreshCalls).toBe(0)
  })
})
