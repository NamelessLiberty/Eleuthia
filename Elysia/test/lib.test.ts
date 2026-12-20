import { expect, test } from "bun:test"
import { Elysia } from "elysia"
import { eleuthiaAuthPlugin } from "../../Lib/src/index"

Bun.env.ELYSIA_BUILD = "1"
Bun.env.ENCRYPTION_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
Bun.env.INTERNAL_SERVICE_SECRET = "test-internal-service-secret"
Bun.env.OIDC_ISSUER = "https://auth.example.com"

const { app: eleuthiaApp } = await import("../src/app")

test("eleuthiaAuthPlugin verifies against /auth/verify and enforces requireAuth & requireService", async () => {
  const downstream = new Elysia()
    .use(
      eleuthiaAuthPlugin({
        eleuthiaUrl: "http://eleuthia.local",
        serviceSecret: "test-internal-service-secret",
        allowServiceBypass: true,
        fetchFn: (input, init) => {
          const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url
          return eleuthiaApp.handle(new Request(url, init))
        },
      })
    )
    .get("/protected", { requireAuth: true }, ({ isService, user }) => ({
      ok: true,
      isService,
      user,
    }))
    .get("/internal-only", { requireService: true }, ({ isService }) => ({
      internal: isService,
    }))

  const unauthRes = await downstream.handle(new Request("http://localhost/protected"))
  expect(unauthRes.status).toBe(401)

  const forbiddenRes = await downstream.handle(new Request("http://localhost/internal-only"))
  expect(forbiddenRes.status).toBe(403)

  const bypassRes = await downstream.handle(
    new Request("http://localhost/protected", {
      headers: { "x-service-secret": "test-internal-service-secret" },
    })
  )
  expect(bypassRes.status).toBe(200)
  expect(await bypassRes.json()).toEqual({
    ok: true,
    isService: true,
    user: null,
  })

  const internalRes = await downstream.handle(
    new Request("http://localhost/internal-only", {
      headers: { "x-service-secret": "test-internal-service-secret" },
    })
  )
  expect(internalRes.status).toBe(200)
  expect(await internalRes.json()).toEqual({ internal: true })
})
