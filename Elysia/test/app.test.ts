import { expect, test } from "bun:test"

Bun.env.ELYSIA_BUILD = "1"
Bun.env.ENCRYPTION_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
Bun.env.INTERNAL_SERVICE_SECRET = "test-internal-service-secret"
Bun.env.OIDC_ISSUER = "https://auth.example.com"

const { app } = await import("../src/app")
const { validatePasswordStrength } = await import("../src/routes/auth/service")

test("GET /health returns ok", async () => {
  const response = await app.handle(new Request("http://localhost/health"))
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({
    ok: true,
    service: "eleuthia",
  })
})

test("GET /.well-known/openid-configuration returns ML-DSA-65 discovery metadata", async () => {
  const response = await app.handle(new Request("http://localhost/.well-known/openid-configuration"))
  expect(response.status).toBe(200)
  const body = (await response.json()) as {
    issuer: string
    id_token_signing_alg_values_supported: string[]
    jwks_uri: string
  }
  expect(body.issuer).toBe("https://auth.example.com")
  expect(body.id_token_signing_alg_values_supported).toEqual(["ML-DSA-65"])
  expect(body.jwks_uri).toBe("https://auth.example.com/.well-known/jwks.json")
})

test("GET /.well-known/jwks.json returns AKP ML-DSA-65 key", async () => {
  const response = await app.handle(new Request("http://localhost/.well-known/jwks.json"))
  expect(response.status).toBe(200)
  const body = (await response.json()) as { keys: Array<{ kty: string; alg: string; use: string }> }
  expect(body.keys.length).toBe(1)
  expect(body.keys[0].kty).toBe("AKP")
  expect(body.keys[0].alg).toBe("ML-DSA-65")
  expect(body.keys[0].use).toBe("sig")
})

test("POST /auth/verify rejects missing credentials and accepts valid x-service-secret", async () => {
  const unauthRes = await app.handle(
    new Request("http://localhost/auth/verify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    })
  )
  expect(unauthRes.status).toBe(200)
  expect(await unauthRes.json()).toEqual({
    valid: false,
    authKind: null,
    user: null,
    sessionId: null,
    isService: false,
  })

  const serviceRes = await app.handle(
    new Request("http://localhost/auth/verify", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-service-secret": "test-internal-service-secret",
      },
      body: JSON.stringify({}),
    })
  )
  expect(serviceRes.status).toBe(200)
  expect(await serviceRes.json()).toEqual({
    valid: true,
    authKind: "service",
    user: null,
    sessionId: null,
    isService: true,
  })
  expect(serviceRes.headers.get("x-ratelimit-limit")).toBeNull()
})

test("validatePasswordStrength enforces 12+ chars, 2+ numbers, 1 upper, 1 lower, 1 special", () => {
  expect(validatePasswordStrength("Short12!a")).not.toBeNull()
  expect(validatePasswordStrength("NoNumbersHere!A")).not.toBeNull()
  expect(validatePasswordStrength("Only1Number!Aaa")).not.toBeNull()
  expect(validatePasswordStrength("nouppercase12!a")).not.toBeNull()
  expect(validatePasswordStrength("NOLOWERCASE12!A")).not.toBeNull()
  expect(validatePasswordStrength("NoSpecialChar12A")).not.toBeNull()
  expect(validatePasswordStrength("ValidPass12!word")).toBeNull()
})

test("rate limits enforce 1/min on /auth/register and 5/min on /auth/login", async () => {
  app.listen(0)
  const port = app.server?.port
  expect(port).toBeDefined()
  try {
    const baseUrl = `http://127.0.0.1:${port}`
    const reg1 = await fetch(`${baseUrl}/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "testuser", email: "test@example.com", password: "onlylowercase12chars" }),
    })
    expect(reg1.headers.get("x-ratelimit-limit")).toBe("1")
    expect(reg1.status).toBe(400)

    const reg2 = await fetch(`${baseUrl}/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "testuser", email: "test@example.com", password: "onlylowercase12chars" }),
    })
    expect(reg2.status).toBe(429)

    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "testuser", password: "somepassword" }),
    })
    expect(loginRes.headers.get("x-ratelimit-limit")).toBe("5")
  } finally {
    await app.stop(true)
  }
})
