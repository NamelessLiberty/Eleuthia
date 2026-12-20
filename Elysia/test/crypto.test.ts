import { expect, test } from "bun:test"

Bun.env.ELYSIA_BUILD = "1"
Bun.env.ENCRYPTION_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
Bun.env.INTERNAL_SERVICE_SECRET = "test-internal-service-secret"
Bun.env.OIDC_ISSUER = "https://auth.example.com"

const { decryptSecret, encryptSecret, generatePrefixedToken, generateTotpSecret, hashPassword, sha256Hex, timingSafeEqual, verifyPassword, verifyTotpCode } = await import("../src/utils/crypto")
const { getJwks, signIdToken, verifyIdToken } = await import("../src/utils/oidc")

test("crypto utilities: sha256Hex, prefixed tokens, timingSafeEqual, argon2id, aes-256-gcm, TOTP", async () => {
  expect(sha256Hex("hello")).toBe("2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824")

  const token = generatePrefixedToken("eleuthia_ses_")
  expect(token.startsWith("eleuthia_ses_")).toBe(true)

  expect(timingSafeEqual("abc123", "abc123")).toBe(true)
  expect(timingSafeEqual("abc123", "abc124")).toBe(false)
  expect(timingSafeEqual("abc", "abcd")).toBe(false)

  const pwHash = await hashPassword("super-secure-password")
  expect(await verifyPassword("super-secure-password", pwHash)).toBe(true)
  expect(await verifyPassword("wrong-password", pwHash)).toBe(false)

  const encrypted = encryptSecret("totp-secret-payload")
  expect(encrypted).not.toContain("totp-secret-payload")
  expect(decryptSecret(encrypted)).toBe("totp-secret-payload")

  const totpSecret = generateTotpSecret()
  expect(totpSecret.length).toBeGreaterThan(10)
  expect(verifyTotpCode(totpSecret, "invalid")).toBe(false)
})

test("OIDC ML-DSA-65 id_token signing, verification, and JWKS", () => {
  const jwks = getJwks()
  expect(jwks.keys[0].kty).toBe("AKP")
  expect(jwks.keys[0].alg).toBe("ML-DSA-65")

  const jwt = signIdToken({
    sub: "user_123",
    aud: "client_abc",
    nonce: "nonce_xyz",
    preferred_username: "alice",
  })

  const claims = verifyIdToken(jwt)
  expect(claims).not.toBeNull()
  expect(claims?.sub).toBe("user_123")
  expect(claims?.aud).toBe("client_abc")
  expect(claims?.iss).toBe("https://auth.example.com")
  expect(claims?.preferred_username).toBe("alice")

  const tampered = `${jwt.slice(0, -4)}AAAA`
  expect(verifyIdToken(tampered)).toBeNull()
})
