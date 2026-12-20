import { beforeEach, describe, expect, test } from "bun:test"
import { COOKIE_ACCESS_TOKEN, COOKIE_REFRESH_TOKEN } from "../../src/constants"
import { generateHexId, generateTotpSecret, sha256Hex } from "../../src/utils/crypto"
import {
  TEST_USERS,
  apiRequest,
  configManager,
  registerUserForTest,
  resetSimulatedEnv,
  simulatedStores,
} from "../helpers/simulated-env"

function buildHotpCode(secretBase32: string): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
  let bits = 0
  let value = 0
  const bytes: number[] = []
  for (const ch of secretBase32.toUpperCase().replace(/=+$/, "")) {
    const idx = alphabet.indexOf(ch)
    if (idx === -1) continue
    value = (value << 5) | idx
    bits += 5
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff)
      bits -= 8
    }
  }
  const key = Buffer.from(bytes)
  const counter = Math.floor(Date.now() / 1000 / 30)
  const counterBuf = Buffer.alloc(8)
  counterBuf.writeUInt32BE(Math.floor(counter / 0x100000000), 0)
  counterBuf.writeUInt32BE(counter >>> 0, 4)
  const { createHmac } = require("node:crypto") as typeof import("node:crypto")
  const hmac = createHmac("sha1", key).update(counterBuf).digest()
  const offset = hmac[hmac.length - 1] & 0x0f
  const codeInt =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff)
  return String(codeInt % 1_000_000).padStart(6, "0")
}

describe("Auth routes (/auth/*)", () => {
  beforeEach(async () => {
    await resetSimulatedEnv()
  })

  test("POST /auth/register registers Iris and Yuuki, validates strength, duplicates, and registration flag", async () => {
    // Weak password rejected
    const weakRes = await apiRequest("/eleuthia/auth/register", {
      method: "POST",
      body: { username: "Iris", email: "iris@test.local", password: "weakpassword" },
    })
    expect(weakRes.status).toBe(400)

    // Register Iris
    const irisRes = await apiRequest("/eleuthia/auth/register", {
      method: "POST",
      body: TEST_USERS.iris,
    })
    expect(irisRes.status).toBe(201)
    const irisBody = (await irisRes.json()) as {
      accessToken: string
      refreshToken: string
      expiresAt: string
      user: { id: string; username: string; email: string }
    }
    expect(irisBody.accessToken.startsWith("eleuthia_ses_")).toBe(true)
    expect(irisBody.refreshToken.startsWith("eleuthia_rt_")).toBe(true)
    expect(irisBody.user.username).toBe("Iris")
    expect(irisBody.user.email).toBe("iris@test.local")

    // Duplicate username
    const dupUserRes = await apiRequest("/eleuthia/auth/register", {
      method: "POST",
      body: { username: "Iris", email: "other@test.local", password: TEST_USERS.iris.password },
    })
    expect(dupUserRes.status).toBe(409)

    // Duplicate email
    const dupEmailRes = await apiRequest("/eleuthia/auth/register", {
      method: "POST",
      body: { username: "IrisTwo", email: "iris@test.local", password: TEST_USERS.iris.password },
    })
    expect(dupEmailRes.status).toBe(409)

    // Disable registration
    const cfg = await configManager.getConfig()
    await configManager.updateConfig({ ...cfg.settings, allowRegistration: false })

    const disabledRes = await apiRequest("/eleuthia/auth/register", {
      method: "POST",
      body: TEST_USERS.yuuki,
    })
    expect(disabledRes.status).toBe(403)

    // Re-enable registration and register Yuuki
    await configManager.updateConfig({ ...cfg.settings, allowRegistration: true })
    const yuuki = await registerUserForTest(TEST_USERS.yuuki)
    expect(yuuki.user.username).toBe("Yuuki")
    expect(yuuki.user.email).toBe("yuuki@test.local")
  })

  test("POST /auth/login supports username, email, invalid creds, and MFA (TOTP & backup codes)", async () => {
    const iris = await registerUserForTest(TEST_USERS.iris)
    await registerUserForTest(TEST_USERS.yuuki)

    // Login by username
    const byUsername = await apiRequest("/eleuthia/auth/login", {
      method: "POST",
      body: { username: TEST_USERS.iris.username, password: TEST_USERS.iris.password },
    })
    expect(byUsername.status).toBe(200)

    // Login by email
    const byEmail = await apiRequest("/eleuthia/auth/login", {
      method: "POST",
      body: { username: TEST_USERS.yuuki.email, password: TEST_USERS.yuuki.password },
    })
    expect(byEmail.status).toBe(200)

    // Invalid password
    const badPass = await apiRequest("/eleuthia/auth/login", {
      method: "POST",
      body: { username: TEST_USERS.iris.username, password: "WrongPassword12!" },
    })
    expect(badPass.status).toBe(401)
    expect(await badPass.json()).toEqual({ error: "Invalid credentials", mfaRequired: false })

    // Unknown user
    const unknownUser = await apiRequest("/eleuthia/auth/login", {
      method: "POST",
      body: { username: "nobody", password: TEST_USERS.iris.password },
    })
    expect(unknownUser.status).toBe(401)

    // Enable TOTP + generate backup codes for Iris
    const setupRes = await apiRequest("/eleuthia/auth/totp/setup", {
      method: "POST",
      token: iris.accessToken,
    })
    const { secret } = (await setupRes.json()) as { secret: string }
    const totpCode = buildHotpCode(secret)
    await apiRequest("/eleuthia/auth/totp/verify", {
      method: "POST",
      token: iris.accessToken,
      body: { code: totpCode },
    })

    const backupRes = await apiRequest("/eleuthia/auth/backup-codes/regenerate", {
      method: "POST",
      token: iris.accessToken,
      body: { password: TEST_USERS.iris.password },
    })
    const { codes: backupCodes } = (await backupRes.json()) as { codes: string[] }

    // Login without MFA code -> mfaRequired: true
    const mfaReqRes = await apiRequest("/eleuthia/auth/login", {
      method: "POST",
      body: { username: TEST_USERS.iris.username, password: TEST_USERS.iris.password },
    })
    expect(mfaReqRes.status).toBe(401)
    expect(await mfaReqRes.json()).toEqual({ error: "MFA code required", mfaRequired: true })

    // Login with wrong MFA code
    const badMfaRes = await apiRequest("/eleuthia/auth/login", {
      method: "POST",
      body: { username: TEST_USERS.iris.username, password: TEST_USERS.iris.password, mfaCode: "000000" },
    })
    expect(badMfaRes.status).toBe(401)
    expect(await badMfaRes.json()).toEqual({ error: "Invalid MFA code", mfaRequired: false })

    // Login with valid TOTP code
    const validTotpLogin = await apiRequest("/eleuthia/auth/login", {
      method: "POST",
      body: {
        username: TEST_USERS.iris.username,
        password: TEST_USERS.iris.password,
        mfaCode: buildHotpCode(secret),
      },
    })
    expect(validTotpLogin.status).toBe(200)

    // Login with backup code (consumes it)
    const validBackupLogin = await apiRequest("/eleuthia/auth/login", {
      method: "POST",
      body: {
        username: TEST_USERS.iris.username,
        password: TEST_USERS.iris.password,
        mfaCode: backupCodes[0],
      },
    })
    expect(validBackupLogin.status).toBe(200)

    // Reusing consumed backup code fails
    const reusedBackupLogin = await apiRequest("/eleuthia/auth/login", {
      method: "POST",
      body: {
        username: TEST_USERS.iris.username,
        password: TEST_USERS.iris.password,
        mfaCode: backupCodes[0],
      },
    })
    expect(reusedBackupLogin.status).toBe(401)
  })

  test("POST /auth/refresh rotates tokens via body or cookie and rejects invalid/expired tokens", async () => {
    const iris = await registerUserForTest(TEST_USERS.iris)

    // Missing token
    const missingRes = await apiRequest("/eleuthia/auth/refresh", { method: "POST", body: {} })
    expect(missingRes.status).toBe(401)

    // Invalid token
    const invalidRes = await apiRequest("/eleuthia/auth/refresh", {
      method: "POST",
      body: { refreshToken: "eleuthia_rt_nonexistent" },
    })
    expect(invalidRes.status).toBe(401)

    // Refresh via body
    const bodyRefreshRes = await apiRequest("/eleuthia/auth/refresh", {
      method: "POST",
      body: { refreshToken: iris.refreshToken },
    })
    expect(bodyRefreshRes.status).toBe(200)
    const rotated1 = (await bodyRefreshRes.json()) as { accessToken: string; refreshToken: string }
    expect(rotated1.accessToken).not.toBe(iris.accessToken)
    expect(rotated1.refreshToken).not.toBe(iris.refreshToken)

    // Old refresh token is now invalid
    const reuseOldRes = await apiRequest("/eleuthia/auth/refresh", {
      method: "POST",
      body: { refreshToken: iris.refreshToken },
    })
    expect(reuseOldRes.status).toBe(401)

    // Refresh via cookie
    const cookieRefreshRes = await apiRequest("/eleuthia/auth/refresh", {
      method: "POST",
      cookie: `${COOKIE_REFRESH_TOKEN}=${rotated1.refreshToken}`,
      body: {},
    })
    expect(cookieRefreshRes.status).toBe(200)
    const rotated2 = (await cookieRefreshRes.json()) as { refreshToken: string }

    // Expired refreshExpiresAt
    await simulatedStores.sessions.where({ refreshTokenHash: sha256Hex(rotated2.refreshToken) }).updateFirst({
      refreshExpiresAt: new Date(Date.now() - 10_000),
    })
    const expiredRes = await apiRequest("/eleuthia/auth/refresh", {
      method: "POST",
      body: { refreshToken: rotated2.refreshToken },
    })
    expect(expiredRes.status).toBe(401)
  })

  test("POST /auth/logout, GET /auth/session, and POST /auth/verify handle all auth kinds", async () => {
    // Unauthenticated session
    const unauthSession = await apiRequest("/eleuthia/auth/session")
    expect(unauthSession.status).toBe(200)
    expect(await unauthSession.json()).toEqual({
      authenticated: false,
      isService: false,
      authKind: null,
      sessionId: null,
      user: null,
    })

    const iris = await registerUserForTest(TEST_USERS.iris)

    // Session via Bearer
    const bearerSession = await apiRequest("/eleuthia/auth/session", { token: iris.accessToken })
    expect(bearerSession.status).toBe(200)
    const bearerBody = (await bearerSession.json()) as { authenticated: boolean; authKind: string; user: { username: string } }
    expect(bearerBody.authenticated).toBe(true)
    expect(bearerBody.authKind).toBe("session")
    expect(bearerBody.user.username).toBe("Iris")

    // Session via access cookie
    const cookieSession = await apiRequest("/eleuthia/auth/session", {
      cookie: `${COOKIE_ACCESS_TOKEN}=${iris.accessToken}`,
    })
    expect(cookieSession.status).toBe(200)
    expect(((await cookieSession.json()) as { authenticated: boolean }).authenticated).toBe(true)

    // Session auto-refresh via refresh cookie when access cookie is invalid
    const autoRefreshSession = await apiRequest("/eleuthia/auth/session", {
      cookie: `${COOKIE_ACCESS_TOKEN}=invalid; ${COOKIE_REFRESH_TOKEN}=${iris.refreshToken}`,
    })
    expect(autoRefreshSession.status).toBe(200)
    const autoRefreshBody = (await autoRefreshSession.json()) as { authenticated: boolean; authKind: string }
    expect(autoRefreshBody.authenticated).toBe(true)
    expect(autoRefreshBody.authKind).toBe("session")

    // Invalid cookies should return authenticated: false
    const badCookieSession = await apiRequest("/eleuthia/auth/session", {
      cookie: `${COOKIE_ACCESS_TOKEN}=bad; ${COOKIE_REFRESH_TOKEN}=bad_rt`,
    })
    expect(badCookieSession.status).toBe(200)
    expect(((await badCookieSession.json()) as { authenticated: boolean }).authenticated).toBe(false)

    // Create an API key and OAuth access token for Iris to test /auth/verify
    const keyRes = await apiRequest("/eleuthia/auth/apikeys/", {
      method: "POST",
      serviceSecret: true,
      headers: { "x-api-key": "" },
      body: { name: "should-fail-unauth" },
    })
    expect(keyRes.status).toBe(401)

    const loginIris = await apiRequest("/eleuthia/auth/login", {
      method: "POST",
      body: { username: TEST_USERS.iris.username, password: TEST_USERS.iris.password },
    })
    const irisSession2 = (await loginIris.json()) as { accessToken: string }

    const createKeyRes = await apiRequest("/eleuthia/auth/apikeys/", {
      method: "POST",
      token: irisSession2.accessToken,
      body: { name: "Iris Verify Key" },
    })
    const { key: rawKey } = (await createKeyRes.json()) as { key: string }

    const verifyApiKey = await apiRequest("/eleuthia/auth/verify", {
      method: "POST",
      headers: { "x-api-key": rawKey },
      body: {},
    })
    expect(verifyApiKey.status).toBe(200)
    expect(((await verifyApiKey.json()) as { valid: boolean; authKind: string }).authKind).toBe("apiKey")

    const verifyAltHeader = await apiRequest("/eleuthia/auth/verify", {
      method: "POST",
      headers: { apikey: rawKey },
      body: {},
    })
    expect(verifyAltHeader.status).toBe(200)
    expect(((await verifyAltHeader.json()) as { valid: boolean; authKind: string }).authKind).toBe("apiKey")

    // Verify OAuth token
    const rawOAuthToken = `eleuthia_oat_${generateHexId()}`
    await simulatedStores.oauth_access_tokens.create({
      id: generateHexId(),
      tokenHash: sha256Hex(rawOAuthToken),
      clientId: "test-client",
      userId: iris.user.id,
      expiresAt: new Date(Date.now() + 60_000),
    })

    const verifyOAuth = await apiRequest("/eleuthia/auth/verify", {
      method: "POST",
      body: { token: rawOAuthToken },
    })
    expect(verifyOAuth.status).toBe(200)
    expect(((await verifyOAuth.json()) as { valid: boolean; authKind: string }).authKind).toBe("oauth")

    // Verify service secret
    const verifyService = await apiRequest("/eleuthia/auth/verify", {
      method: "POST",
      serviceSecret: true,
      body: {},
    })
    expect(verifyService.status).toBe(200)
    expect(((await verifyService.json()) as { isService: boolean; authKind: string }).isService).toBe(true)

    // Logout
    const logoutRes = await apiRequest("/eleuthia/auth/logout", {
      method: "POST",
      token: irisSession2.accessToken,
    })
    expect(logoutRes.status).toBe(200)
    expect(await logoutRes.json()).toEqual({ ok: true })

    // Token is now invalid
    const afterLogoutVerify = await apiRequest("/eleuthia/auth/verify", {
      method: "POST",
      body: { token: irisSession2.accessToken },
    })
    expect(((await afterLogoutVerify.json()) as { valid: boolean }).valid).toBe(false)
  })
})
