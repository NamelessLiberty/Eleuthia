import { beforeEach, describe, expect, test } from "bun:test"
import { CACHE_KEY_APP_IDS, CACHE_PREFIX_APP } from "../../src/constants"
import { apiRequest, cache, resetSimulatedEnv } from "../helpers/simulated-env"

describe("Core, Config, Apps & Well-Known routes", () => {
  beforeEach(async () => {
    await resetSimulatedEnv()
  })

  test("GET /health returns service health", async () => {
    const res = await apiRequest("/health")
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, service: "eleuthia" })
  })

  test("GET /info returns application metadata", async () => {
    const res = await apiRequest("/info")
    expect(res.status).toBe(200)
    const body = (await res.json()) as { name: string; description: string; gradient: string; logo: string }
    expect(body.name).toBe("Eleuthia")
    expect(typeof body.description).toBe("string")
    expect(typeof body.gradient).toBe("string")
    expect(body.logo).toContain("/logo.png")
  })

  test("GET /config requires service secret, returns defaults, and POST /config updates runtime config", async () => {
    const unauthGetRes = await apiRequest("/config")
    expect(unauthGetRes.status).toBe(401)

    const getRes = await apiRequest("/config", { serviceSecret: true })
    expect(getRes.status).toBe(200)
    const initial = (await getRes.json()) as {
      id: string
      settings: {
        allowRegistration: boolean
        requireEmailVerification: boolean
        sessionTtlSeconds: number
        externalOAuthProviders: unknown[]
        rateLimit: { limit: number; windowMs: number }
      }
      updatedAt: string
    }
    expect(initial.id).toBe("eleuthia")
    expect(initial.settings.allowRegistration).toBe(true)
    expect(initial.settings.requireEmailVerification).toBe(false)
    expect(initial.settings.sessionTtlSeconds).toBe(3600)
    expect(initial.settings.externalOAuthProviders).toEqual([])

    const updateRes = await apiRequest("/config", {
      method: "POST",
      serviceSecret: true,
      body: {
        settings: {
          ...initial.settings,
          allowRegistration: false,
          sessionTtlSeconds: 7200,
        },
      },
    })
    expect(updateRes.status).toBe(200)
    const updated = (await updateRes.json()) as typeof initial
    expect(updated.settings.allowRegistration).toBe(false)
    expect(updated.settings.sessionTtlSeconds).toBe(7200)

    const getAfter = await apiRequest("/config", { serviceSecret: true })
    expect(getAfter.status).toBe(200)
    const fetchedAfter = (await getAfter.json()) as typeof initial
    expect(fetchedAfter.settings.allowRegistration).toBe(false)
    expect(fetchedAfter.settings.sessionTtlSeconds).toBe(7200)

    const invalidRes = await apiRequest("/config", {
      method: "POST",
      serviceSecret: true,
      body: {
        settings: {
          ...initial.settings,
          sessionTtlSeconds: 10,
        },
      },
    })
    expect(invalidRes.status).toBe(422)
  })

  test("POST /apps/register requires service secret and registers apps", async () => {
    const unauthRes = await apiRequest("/eleuthia/apps/register", {
      method: "POST",
      body: { id: "iris-app", name: "Iris App", url: "http://localhost:4000" },
    })
    expect(unauthRes.status).toBe(401)

    const badSecretRes = await apiRequest("/eleuthia/apps/register", {
      method: "POST",
      headers: { "x-service-secret": "wrong-secret" },
      body: { id: "iris-app", name: "Iris App", url: "http://localhost:4000" },
    })
    expect(badSecretRes.status).toBe(401)

    const regRes = await apiRequest("/eleuthia/apps/register", {
      method: "POST",
      serviceSecret: true,
      body: {
        id: "alpha-app",
        name: "Alpha App",
        description: "First app",
        version: "1.0.0",
        url: "http://localhost:4001",
      },
    })
    expect(regRes.status).toBe(200)
    const regBody = (await regRes.json()) as { ok: boolean; app: { id: string; name: string; lastSeenAt: string } }
    expect(regBody.ok).toBe(true)
    expect(regBody.app.id).toBe("alpha-app")
    expect(regBody.app.lastSeenAt).toBeString()

    // Register a second app and add a stale ID to cache to verify cleanup of expired apps
    await apiRequest("/eleuthia/apps/register", {
      method: "POST",
      serviceSecret: true,
      body: { id: "zeta-app", name: "Zeta App", url: "http://localhost:4002" },
    })
    const ids = (await cache.get<string[]>(CACHE_KEY_APP_IDS)) ?? []
    await cache.set(CACHE_KEY_APP_IDS, [...ids, "expired-app"])
    await cache.del(`${CACHE_PREFIX_APP}expired-app`)

    const listRes = await apiRequest("/eleuthia/apps/")
    expect(listRes.status).toBe(200)
    const listBody = (await listRes.json()) as { apps: Array<{ id: string; name: string }> }
    const names = listBody.apps.map((a) => a.name)
    expect(names).toContain("Alpha App")
    expect(names).toContain("Eleuthia")
    expect(names).toContain("Zeta App")
    expect(listBody.apps.some((a) => a.id === "expired-app")).toBe(false)
    // Sorted alphabetically by name
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)))
  })

  test("Well-known OIDC & OAuth metadata and JWKS endpoints return expected payloads", async () => {
    const oidcRes = await apiRequest("/.well-known/openid-configuration")
    expect(oidcRes.status).toBe(200)
    const oidc = (await oidcRes.json()) as Record<string, unknown>
    expect(oidc.issuer).toBe("https://auth.example.com")
    expect(oidc.authorization_endpoint).toBe("https://auth.example.com/oauth/authorize")
    expect(oidc.token_endpoint).toBe("https://auth.example.com/oauth/token")
    expect(oidc.userinfo_endpoint).toBe("https://auth.example.com/oauth/userinfo")
    expect(oidc.revocation_endpoint).toBe("https://auth.example.com/oauth/revoke")
    expect(oidc.jwks_uri).toBe("https://auth.example.com/.well-known/jwks.json")

    const oauthRes = await apiRequest("/.well-known/oauth-authorization-server")
    expect(oauthRes.status).toBe(200)
    expect(await oauthRes.json()).toEqual(oidc)

    const jwksRes = await apiRequest("/.well-known/jwks.json")
    expect(jwksRes.status).toBe(200)
    const jwks = (await jwksRes.json()) as { keys: Array<{ kty: string; alg: string; use: string; kid: string }> }
    expect(jwks.keys.length).toBe(1)
    expect(jwks.keys[0].kty).toBe("AKP")
    expect(jwks.keys[0].alg).toBe("ML-DSA-65")
    expect(jwks.keys[0].use).toBe("sig")
  })
})
