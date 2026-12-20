import { beforeEach, describe, expect, test } from "bun:test"
import { sha256Hex } from "../../src/utils/crypto"
import { TEST_USERS, apiRequest, registerUserForTest, resetSimulatedEnv, simulatedStores } from "../helpers/simulated-env"

describe("Sessions (/auth/sessions/*) and API Keys (/auth/apikeys/*) routes", () => {
  beforeEach(async () => {
    await resetSimulatedEnv()
  })

  test("Sessions CRUD and cross-user isolation between Iris and Yuuki", async () => {
    const unauth = await apiRequest("/eleuthia/auth/sessions/")
    expect(unauth.status).toBe(401)

    const iris1 = await registerUserForTest(TEST_USERS.iris)
    const iris2Res = await apiRequest("/eleuthia/auth/login", {
      method: "POST",
      headers: { "user-agent": "Iris-Browser-2" },
      body: { username: TEST_USERS.iris.username, password: TEST_USERS.iris.password },
    })
    const iris2 = (await iris2Res.json()) as { accessToken: string }
    const iris3Res = await apiRequest("/eleuthia/auth/login", {
      method: "POST",
      headers: { "user-agent": "Iris-Browser-3" },
      body: { username: TEST_USERS.iris.username, password: TEST_USERS.iris.password },
    })
    const iris3 = (await iris3Res.json()) as { accessToken: string }

    const yuuki = await registerUserForTest(TEST_USERS.yuuki)

    const listRes = await apiRequest("/eleuthia/auth/sessions/", { token: iris1.accessToken })
    expect(listRes.status).toBe(200)
    const listBody = (await listRes.json()) as {
      sessions: Array<{ id: string; userAgent: string | null; current: boolean }>
    }
    expect(listBody.sessions.length).toBe(3)
    expect(listBody.sessions.filter((s) => s.current).length).toBe(1)

    const yuukiListRes = await apiRequest("/eleuthia/auth/sessions/", { token: yuuki.accessToken })
    const yuukiSessions = ((await yuukiListRes.json()) as typeof listBody).sessions
    expect(yuukiSessions.length).toBe(1)

    // Iris cannot delete Yuuki's session
    const crossDelete = await apiRequest(`/eleuthia/auth/sessions/${yuukiSessions[0].id}`, {
      method: "DELETE",
      token: iris1.accessToken,
    })
    expect(crossDelete.status).toBe(404)

    // Iris deletes her second session
    const targetToDelete = listBody.sessions.find((s) => s.userAgent === "Iris-Browser-2")!
    const delRes = await apiRequest(`/eleuthia/auth/sessions/${targetToDelete.id}`, {
      method: "DELETE",
      token: iris1.accessToken,
    })
    expect(delRes.status).toBe(200)
    expect(await delRes.json()).toEqual({ ok: true })

    // Deleted session no longer works
    const checkDeleted = await apiRequest("/eleuthia/auth/sessions/", { token: iris2.accessToken })
    expect(checkDeleted.status).toBe(401)

    // Deleting non-existent session returns 404
    const missingDel = await apiRequest("/eleuthia/auth/sessions/nonexistent-id", {
      method: "DELETE",
      token: iris1.accessToken,
    })
    expect(missingDel.status).toBe(404)

    // Revoke others keeps iris1 active, revokes iris3, leaves Yuuki untouched
    const revokeOthersRes = await apiRequest("/eleuthia/auth/sessions/revoke-others", {
      method: "POST",
      token: iris1.accessToken,
    })
    expect(revokeOthersRes.status).toBe(200)
    expect(await revokeOthersRes.json()).toEqual({ ok: true, revokedCount: 1 })

    expect((await apiRequest("/eleuthia/auth/sessions/", { token: iris1.accessToken })).status).toBe(200)
    expect((await apiRequest("/eleuthia/auth/sessions/", { token: iris3.accessToken })).status).toBe(401)
    expect((await apiRequest("/eleuthia/auth/sessions/", { token: yuuki.accessToken })).status).toBe(200)
  })

  test("API keys CRUD, expiration, authentication, and cross-user isolation", async () => {
    expect((await apiRequest("/eleuthia/auth/apikeys/")).status).toBe(401)

    const iris = await registerUserForTest(TEST_USERS.iris)
    const yuuki = await registerUserForTest(TEST_USERS.yuuki)

    // Create permanent key for Iris
    const createRes1 = await apiRequest("/eleuthia/auth/apikeys/", {
      method: "POST",
      token: iris.accessToken,
      body: { name: "Iris CI Key" },
    })
    expect(createRes1.status).toBe(201)
    const key1 = (await createRes1.json()) as {
      apiKey: { id: string; name: string; prefix: string; expiresAt: string | null }
      key: string
    }
    expect(key1.key.startsWith("eleuthia_key_")).toBe(true)
    expect(key1.apiKey.name).toBe("Iris CI Key")
    expect(key1.apiKey.expiresAt).toBeNull()

    // Create expiring key for Iris
    const createRes2 = await apiRequest("/eleuthia/auth/apikeys/", {
      method: "POST",
      token: iris.accessToken,
      body: { name: "Iris Temp Key", expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString() },
    })
    expect(createRes2.status).toBe(201)
    const key2 = (await createRes2.json()) as typeof key1
    expect(key2.apiKey.expiresAt).not.toBeNull()

    // Create key for Yuuki
    const yuukiKeyRes = await apiRequest("/eleuthia/auth/apikeys/", {
      method: "POST",
      token: yuuki.accessToken,
      body: { name: "Yuuki Key" },
    })
    const yuukiKey = (await yuukiKeyRes.json()) as typeof key1

    // List Iris's keys (only 2)
    const listRes = await apiRequest("/eleuthia/auth/apikeys/", { token: iris.accessToken })
    expect(listRes.status).toBe(200)
    const listBody = (await listRes.json()) as { apiKeys: Array<{ id: string; name: string }> }
    expect(listBody.apiKeys.length).toBe(2)

    // Authenticate with Iris's API key
    const authWithKey = await apiRequest("/eleuthia/profile/", {
      headers: { "x-api-key": key1.key },
    })
    expect(authWithKey.status).toBe(200)
    expect(((await authWithKey.json()) as { profile: { username: string } }).profile.username).toBe("Iris")

    // Update Iris's key
    const patchRes = await apiRequest(`/eleuthia/auth/apikeys/${key1.apiKey.id}`, {
      method: "PATCH",
      token: iris.accessToken,
      body: { name: "Iris Renamed Key" },
    })
    expect(patchRes.status).toBe(200)
    expect(((await patchRes.json()) as { apiKey: { name: string } }).apiKey.name).toBe("Iris Renamed Key")

    // Iris cannot update or delete Yuuki's key
    expect(
      (
        await apiRequest(`/eleuthia/auth/apikeys/${yuukiKey.apiKey.id}`, {
          method: "PATCH",
          token: iris.accessToken,
          body: { name: "Hacked" },
        })
      ).status
    ).toBe(404)
    expect(
      (
        await apiRequest(`/eleuthia/auth/apikeys/${yuukiKey.apiKey.id}`, {
          method: "DELETE",
          token: iris.accessToken,
        })
      ).status
    ).toBe(404)

    // Expire key2 in DB and verify it is rejected
    await simulatedStores.api_keys.where({ hash: sha256Hex(key2.key) }).updateFirst({
      expiresAt: new Date(Date.now() - 5000),
    })
    expect((await apiRequest("/eleuthia/profile/", { headers: { "x-api-key": key2.key } })).status).toBe(401)

    // Disable Iris's key1 and verify it is rejected, then re-enable
    const disableRes = await apiRequest(`/eleuthia/auth/apikeys/${key1.apiKey.id}`, {
      method: "PATCH",
      token: iris.accessToken,
      body: { disabled: true },
    })
    expect(disableRes.status).toBe(200)
    expect(((await disableRes.json()) as { apiKey: { disabled: boolean } }).apiKey.disabled).toBe(true)
    expect((await apiRequest("/eleuthia/profile/", { headers: { "x-api-key": key1.key } })).status).toBe(401)

    const enableRes = await apiRequest(`/eleuthia/auth/apikeys/${key1.apiKey.id}`, {
      method: "PATCH",
      token: iris.accessToken,
      body: { disabled: false },
    })
    expect(enableRes.status).toBe(200)
    expect((await apiRequest("/eleuthia/profile/", { headers: { "x-api-key": key1.key } })).status).toBe(200)

    // Rotate key1: old key stops working, new key works
    const rotateRes = await apiRequest(`/eleuthia/auth/apikeys/${key1.apiKey.id}/rotate`, {
      method: "POST",
      token: iris.accessToken,
    })
    expect(rotateRes.status).toBe(200)
    const rotated = (await rotateRes.json()) as { apiKey: { id: string }; key: string }
    expect(rotated.key).not.toBe(key1.key)
    expect((await apiRequest("/eleuthia/profile/", { headers: { "x-api-key": key1.key } })).status).toBe(401)
    expect((await apiRequest("/eleuthia/profile/", { headers: { "x-api-key": rotated.key } })).status).toBe(200)

    // Delete Iris's key1
    const delRes = await apiRequest(`/eleuthia/auth/apikeys/${key1.apiKey.id}`, {
      method: "DELETE",
      token: iris.accessToken,
    })
    expect(delRes.status).toBe(200)
    expect(await delRes.json()).toEqual({ ok: true })
    expect((await apiRequest("/eleuthia/auth/apikeys/missing", { method: "DELETE", token: iris.accessToken })).status).toBe(404)
  })
})
