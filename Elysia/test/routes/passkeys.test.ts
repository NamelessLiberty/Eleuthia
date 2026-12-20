import { beforeEach, describe, expect, test } from "bun:test"
import { TEST_USERS, apiRequest, registerUserForTest, resetSimulatedEnv } from "../helpers/simulated-env"

describe("Passkeys routes (/auth/passkeys/*)", () => {
  beforeEach(async () => {
    await resetSimulatedEnv()
  })

  test("Passkey registration, listing, login, and deletion scenarios", async () => {
    expect((await apiRequest("/eleuthia/auth/passkeys/")).status).toBe(401)
    expect((await apiRequest("/eleuthia/auth/passkeys/register/options", { method: "POST" })).status).toBe(401)

    const iris = await registerUserForTest(TEST_USERS.iris)
    const yuuki = await registerUserForTest(TEST_USERS.yuuki)

    // Register options for Iris
    const regOptsRes = await apiRequest("/eleuthia/auth/passkeys/register/options", {
      method: "POST",
      headers: { "x-forwarded-host": "auth.example.com:443" },
      token: iris.accessToken,
    })
    expect(regOptsRes.status).toBe(200)
    const regOpts = (await regOptsRes.json()) as {
      challengeId: string
      options: { rp: { id: string }; user: { name: string }; challenge: string; excludeCredentials: unknown[] }
    }
    expect(regOpts.options.rp.id).toBe("auth.example.com")
    expect(regOpts.options.user.name).toBe("Iris")
    expect(regOpts.options.excludeCredentials).toEqual([])

    // Yuuki cannot use Iris's registration challenge
    const crossVerify = await apiRequest("/eleuthia/auth/passkeys/register/verify", {
      method: "POST",
      token: yuuki.accessToken,
      body: {
        challengeId: regOpts.challengeId,
        credentialId: "cred-iris-1",
        publicKey: "pk-iris-1",
        name: "Cross User Key",
      },
    })
    expect(crossVerify.status).toBe(400)

    // Note: crossVerify did not delete Iris's challenge because state.userId !== yuuki.user.id!
    // Iris verifies her own passkey registration
    const regVerifyRes = await apiRequest("/eleuthia/auth/passkeys/register/verify", {
      method: "POST",
      token: iris.accessToken,
      body: {
        challengeId: regOpts.challengeId,
        credentialId: "cred-iris-1",
        publicKey: "pk-iris-1",
        name: "Iris YubiKey",
        transports: ["usb", "nfc"],
        deviceType: "cross-platform",
        backedUp: false,
      },
    })
    expect(regVerifyRes.status).toBe(201)
    const regVerifyBody = (await regVerifyRes.json()) as {
      passkey: { id: string; credentialId: string; name: string; transports: string[] }
    }
    expect(regVerifyBody.passkey.credentialId).toBe("cred-iris-1")
    expect(regVerifyBody.passkey.name).toBe("Iris YubiKey")

    // Reusing challengeId fails
    const replayReg = await apiRequest("/eleuthia/auth/passkeys/register/verify", {
      method: "POST",
      token: iris.accessToken,
      body: {
        challengeId: regOpts.challengeId,
        credentialId: "cred-iris-2",
        publicKey: "pk-iris-2",
        name: "Replay Key",
      },
    })
    expect(replayReg.status).toBe(400)

    // List Iris's passkeys
    const listRes = await apiRequest("/eleuthia/auth/passkeys/", { token: iris.accessToken })
    expect(listRes.status).toBe(200)
    const listBody = (await listRes.json()) as { passkeys: Array<{ id: string; credentialId: string }> }
    expect(listBody.passkeys.length).toBe(1)

    // Second register/options includes excludeCredentials
    const regOpts2Res = await apiRequest("/eleuthia/auth/passkeys/register/options", {
      method: "POST",
      token: iris.accessToken,
    })
    const regOpts2 = (await regOpts2Res.json()) as typeof regOpts
    expect(regOpts2.options.excludeCredentials.length).toBe(1)

    // Login options with Iris's email
    const loginOptsRes = await apiRequest("/eleuthia/auth/passkeys/login/options", {
      method: "POST",
      body: { username: TEST_USERS.iris.email },
    })
    expect(loginOptsRes.status).toBe(200)
    const loginOpts = (await loginOptsRes.json()) as {
      challengeId: string
      options: { allowCredentials: Array<{ id: string }> }
    }
    expect(loginOpts.options.allowCredentials.length).toBe(1)
    expect(loginOpts.options.allowCredentials[0].id).toBe("cred-iris-1")

    // Verify passkey login
    const loginVerifyRes = await apiRequest("/eleuthia/auth/passkeys/login/verify", {
      method: "POST",
      body: {
        challengeId: loginOpts.challengeId,
        credentialId: "cred-iris-1",
        counter: 5,
      },
    })
    expect(loginVerifyRes.status).toBe(200)
    const loginBody = (await loginVerifyRes.json()) as { accessToken: string; user: { username: string } }
    expect(loginBody.accessToken.startsWith("eleuthia_ses_")).toBe(true)
    expect(loginBody.user.username).toBe("Iris")

    // Login options without username (discoverable credential)
    const discoverableOptsRes = await apiRequest("/eleuthia/auth/passkeys/login/options", {
      method: "POST",
      body: {},
    })
    const discoverableOpts = (await discoverableOptsRes.json()) as typeof loginOpts
    expect(discoverableOpts.options.allowCredentials).toEqual([])

    // Invalid credentialId fails login
    const badCredLogin = await apiRequest("/eleuthia/auth/passkeys/login/verify", {
      method: "POST",
      body: {
        challengeId: discoverableOpts.challengeId,
        credentialId: "nonexistent-cred",
      },
    })
    expect(badCredLogin.status).toBe(401)

    // Delete passkey: wrong password -> 400
    const badPassDel = await apiRequest(`/eleuthia/auth/passkeys/${regVerifyBody.passkey.id}`, {
      method: "DELETE",
      token: iris.accessToken,
      body: { password: "WrongPassword12!" },
    })
    expect(badPassDel.status).toBe(400)

    // Yuuki cannot delete Iris's passkey -> 404
    const crossDel = await apiRequest(`/eleuthia/auth/passkeys/${regVerifyBody.passkey.id}`, {
      method: "DELETE",
      token: yuuki.accessToken,
      body: { password: TEST_USERS.yuuki.password },
    })
    expect(crossDel.status).toBe(404)

    // Iris deletes her passkey -> 200
    const okDel = await apiRequest(`/eleuthia/auth/passkeys/${regVerifyBody.passkey.id}`, {
      method: "DELETE",
      token: iris.accessToken,
      body: { password: TEST_USERS.iris.password },
    })
    expect(okDel.status).toBe(200)
    expect(await okDel.json()).toEqual({ ok: true })
  })
})
