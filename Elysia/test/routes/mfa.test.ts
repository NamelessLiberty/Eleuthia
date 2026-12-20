import { beforeEach, describe, expect, test } from "bun:test"
import { createHmac } from "node:crypto"
import { generateHexId, sha256Hex } from "../../src/utils/crypto"
import { TEST_USERS, apiRequest, registerUserForTest, resetSimulatedEnv, simulatedStores } from "../helpers/simulated-env"

function computeTotp(secretBase32: string): string {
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
  const counter = Math.floor(Date.now() / 1000 / 30)
  const counterBuf = Buffer.alloc(8)
  counterBuf.writeUInt32BE(Math.floor(counter / 0x100000000), 0)
  counterBuf.writeUInt32BE(counter >>> 0, 4)
  const hmac = createHmac("sha1", Buffer.from(bytes)).update(counterBuf).digest()
  const offset = hmac[hmac.length - 1] & 0x0f
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff)
  return String(code % 1_000_000).padStart(6, "0")
}

describe("MFA routes: TOTP, Email 2FA, and Backup Codes", () => {
  beforeEach(async () => {
    await resetSimulatedEnv()
  })

  test("TOTP setup, verify, and disable scenarios", async () => {
    expect((await apiRequest("/eleuthia/auth/totp/setup", { method: "POST" })).status).toBe(401)

    const iris = await registerUserForTest(TEST_USERS.iris)

    // Verify before setup fails
    const verifyBeforeSetup = await apiRequest("/eleuthia/auth/totp/verify", {
      method: "POST",
      token: iris.accessToken,
      body: { code: "123456" },
    })
    expect(verifyBeforeSetup.status).toBe(400)

    // Disable before enabled fails
    const disableBeforeEnable = await apiRequest("/eleuthia/auth/totp/disable", {
      method: "POST",
      token: iris.accessToken,
      body: { code: "123456", password: TEST_USERS.iris.password },
    })
    expect(disableBeforeEnable.status).toBe(400)

    // Setup TOTP
    const setupRes = await apiRequest("/eleuthia/auth/totp/setup", {
      method: "POST",
      token: iris.accessToken,
    })
    expect(setupRes.status).toBe(200)
    const { secret, otpauthUrl } = (await setupRes.json()) as { secret: string; otpauthUrl: string }
    expect(secret.length).toBeGreaterThan(10)
    expect(otpauthUrl).toContain("otpauth://totp/")
    expect(otpauthUrl).toContain("Iris")

    // Wrong code fails
    const badVerify = await apiRequest("/eleuthia/auth/totp/verify", {
      method: "POST",
      token: iris.accessToken,
      body: { code: "000000" },
    })
    expect(badVerify.status).toBe(400)

    // Valid code enables TOTP
    const validVerify = await apiRequest("/eleuthia/auth/totp/verify", {
      method: "POST",
      token: iris.accessToken,
      body: { code: computeTotp(secret) },
    })
    expect(validVerify.status).toBe(200)
    expect(await validVerify.json()).toEqual({ ok: true })

    // Disable with wrong password fails
    const badPassDisable = await apiRequest("/eleuthia/auth/totp/disable", {
      method: "POST",
      token: iris.accessToken,
      body: { code: computeTotp(secret), password: "WrongPassword12!" },
    })
    expect(badPassDisable.status).toBe(400)

    // Disable with wrong code fails
    const badCodeDisable = await apiRequest("/eleuthia/auth/totp/disable", {
      method: "POST",
      token: iris.accessToken,
      body: { code: "000000", password: TEST_USERS.iris.password },
    })
    expect(badCodeDisable.status).toBe(400)

    // Disable with valid password + valid code succeeds
    const okDisable = await apiRequest("/eleuthia/auth/totp/disable", {
      method: "POST",
      token: iris.accessToken,
      body: { code: computeTotp(secret), password: TEST_USERS.iris.password },
    })
    expect(okDisable.status).toBe(200)
    expect(await okDisable.json()).toEqual({ ok: true })
  })

  test("Email 2FA send, verify, enable, and disable scenarios", async () => {
    expect((await apiRequest("/eleuthia/auth/email-2fa/send", { method: "POST" })).status).toBe(401)

    const yuuki = await registerUserForTest(TEST_USERS.yuuki)

    // Enable email 2FA
    const enableRes = await apiRequest("/eleuthia/auth/email-2fa/enable", {
      method: "POST",
      token: yuuki.accessToken,
    })
    expect(enableRes.status).toBe(200)
    expect(await enableRes.json()).toEqual({ ok: true })

    // Enable fails if user has no email
    await simulatedStores.users.where({ id: yuuki.user.id }).updateFirst({ email: null })
    const enableNoEmail = await apiRequest("/eleuthia/auth/email-2fa/enable", {
      method: "POST",
      token: yuuki.accessToken,
    })
    expect(enableNoEmail.status).toBe(400)
    await simulatedStores.users.where({ id: yuuki.user.id }).updateFirst({ email: TEST_USERS.yuuki.email })

    // Send email 2FA challenge
    const sendRes = await apiRequest("/eleuthia/auth/email-2fa/send", {
      method: "POST",
      token: yuuki.accessToken,
    })
    expect(sendRes.status).toBe(200)
    const sendBody = (await sendRes.json()) as { challengeId: string; expiresAt: string }
    expect(sendBody.challengeId).toBeString()

    // Inject a known challenge code so we can verify both invalid and valid codes
    const knownCode = "654321"
    await simulatedStores.email_mfa_challenges.create({
      id: generateHexId(),
      userId: yuuki.user.id,
      codeHash: sha256Hex(knownCode),
      expiresAt: new Date(Date.now() + 60_000),
    })

    // Wrong code fails
    const wrongVerify = await apiRequest("/eleuthia/auth/email-2fa/verify", {
      method: "POST",
      token: yuuki.accessToken,
      body: { code: "000000" },
    })
    expect(wrongVerify.status).toBe(400)

    // Valid code succeeds and consumes challenge
    const okVerify = await apiRequest("/eleuthia/auth/email-2fa/verify", {
      method: "POST",
      token: yuuki.accessToken,
      body: { code: knownCode },
    })
    expect(okVerify.status).toBe(200)
    expect(await okVerify.json()).toEqual({ ok: true })

    // Reusing consumed code fails
    const replayVerify = await apiRequest("/eleuthia/auth/email-2fa/verify", {
      method: "POST",
      token: yuuki.accessToken,
      body: { code: knownCode },
    })
    expect(replayVerify.status).toBe(400)

    // Expired challenge fails
    const expiredCode = "112233"
    await simulatedStores.email_mfa_challenges.create({
      id: generateHexId(),
      userId: yuuki.user.id,
      codeHash: sha256Hex(expiredCode),
      expiresAt: new Date(Date.now() - 5000),
    })
    const expiredVerify = await apiRequest("/eleuthia/auth/email-2fa/verify", {
      method: "POST",
      token: yuuki.accessToken,
      body: { code: expiredCode },
    })
    expect(expiredVerify.status).toBe(400)

    // Disable with wrong password fails
    const badDisable = await apiRequest("/eleuthia/auth/email-2fa/disable", {
      method: "POST",
      token: yuuki.accessToken,
      body: { password: "WrongPassword12!" },
    })
    expect(badDisable.status).toBe(400)

    // Disable with right password succeeds
    const okDisable = await apiRequest("/eleuthia/auth/email-2fa/disable", {
      method: "POST",
      token: yuuki.accessToken,
      body: { password: TEST_USERS.yuuki.password },
    })
    expect(okDisable.status).toBe(200)
    expect(await okDisable.json()).toEqual({ ok: true })
  })

  test("Backup codes count, regenerate, and verify/consume scenarios", async () => {
    expect((await apiRequest("/eleuthia/auth/backup-codes/")).status).toBe(401)

    const iris = await registerUserForTest(TEST_USERS.iris)

    const initialCount = await apiRequest("/eleuthia/auth/backup-codes/", { token: iris.accessToken })
    expect(initialCount.status).toBe(200)
    expect(await initialCount.json()).toEqual({ remainingCount: 0 })

    // Regenerate with wrong password fails
    const badRegen = await apiRequest("/eleuthia/auth/backup-codes/regenerate", {
      method: "POST",
      token: iris.accessToken,
      body: { password: "WrongPassword12!" },
    })
    expect(badRegen.status).toBe(400)

    // Regenerate with right password returns 10 codes
    const regenRes = await apiRequest("/eleuthia/auth/backup-codes/regenerate", {
      method: "POST",
      token: iris.accessToken,
      body: { password: TEST_USERS.iris.password },
    })
    expect(regenRes.status).toBe(200)
    const { codes } = (await regenRes.json()) as { codes: string[] }
    expect(codes.length).toBe(10)

    const countAfterRegen = await apiRequest("/eleuthia/auth/backup-codes/", { token: iris.accessToken })
    expect(await countAfterRegen.json()).toEqual({ remainingCount: 10 })

    // Verify invalid code fails
    const badVerify = await apiRequest("/eleuthia/auth/backup-codes/verify", {
      method: "POST",
      token: iris.accessToken,
      body: { code: "INVALID-CODE" },
    })
    expect(badVerify.status).toBe(400)

    // Verify valid code (case-insensitive) succeeds and decrements count
    const okVerify = await apiRequest("/eleuthia/auth/backup-codes/verify", {
      method: "POST",
      token: iris.accessToken,
      body: { code: codes[0].toLowerCase() },
    })
    expect(okVerify.status).toBe(200)
    expect(await okVerify.json()).toEqual({ ok: true })

    const countAfterUse = await apiRequest("/eleuthia/auth/backup-codes/", { token: iris.accessToken })
    expect(await countAfterUse.json()).toEqual({ remainingCount: 9 })

    // Reusing consumed code fails
    const reuseVerify = await apiRequest("/eleuthia/auth/backup-codes/verify", {
      method: "POST",
      token: iris.accessToken,
      body: { code: codes[0] },
    })
    expect(reuseVerify.status).toBe(400)
  })
})
