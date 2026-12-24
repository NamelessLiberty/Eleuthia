import { beforeEach, describe, expect, test } from "bun:test"
import {
  TEST_USERS,
  apiRequest,
  resetSimulatedEnv,
} from "../helpers/simulated-env"

async function registerTestUser(user: { username: string; email: string; password: string }) {
  const res = await apiRequest("/eleuthia/auth/register", {
    method: "POST",
    serviceSecret: true,
    body: user,
  })
  if (res.status !== 201) {
    throw new Error(`Failed to register ${user.username}: ${res.status} ${await res.text()}`)
  }
  return (await res.json()) as {
    accessToken: string
    user: { id: string; username: string; email: string | null }
  }
}

describe("Admin users API (/eleuthia/admin/users/*)", () => {
  beforeEach(async () => {
    await resetSimulatedEnv()
  })

  test("restricts all admin user endpoints to the global admin role", async () => {
    const iris = await registerTestUser(TEST_USERS.iris)
    const yuuki = await registerTestUser(TEST_USERS.yuuki)

    // Unauthenticated -> 401
    expect((await apiRequest("/eleuthia/admin/users")).status).toBe(401)

    // Regular user -> 403
    expect((await apiRequest("/eleuthia/admin/users", { token: yuuki.accessToken })).status).toBe(403)

    // App-scoped admin role is NOT sufficient for Eleuthia global admin endpoints
    const appAdminRes = await apiRequest("/eleuthia/roles", {
      method: "POST",
      serviceSecret: true,
      body: { appId: "amadeus", name: "admin", permissions: ["*"] },
    })
    const { role: appAdmin } = (await appAdminRes.json()) as { role: { id: string } }
    await apiRequest(`/eleuthia/roles/users/${yuuki.user.id}`, {
      method: "POST",
      serviceSecret: true,
      body: { roleId: appAdmin.id },
    })
    expect((await apiRequest("/eleuthia/admin/users", { token: yuuki.accessToken })).status).toBe(403)

    // Global admin role IS allowed
    const globalAdminRes = await apiRequest("/eleuthia/roles", {
      method: "POST",
      serviceSecret: true,
      body: { name: "admin", permissions: ["*"] },
    })
    const { role: globalAdmin } = (await globalAdminRes.json()) as { role: { id: string } }
    await apiRequest(`/eleuthia/roles/users/${iris.user.id}`, {
      method: "POST",
      serviceSecret: true,
      body: { roleId: globalAdmin.id },
    })

    const listRes = await apiRequest("/eleuthia/admin/users", { token: iris.accessToken })
    expect(listRes.status).toBe(200)
    const listBody = (await listRes.json()) as {
      users: Array<{ username: string; roles: Array<{ name: string; appId: string | null }> }>
      summary: { totalUsers: number; adminUsers: number; activeSessions: number }
    }
    expect(listBody.summary.totalUsers).toBe(2)
    expect(listBody.summary.adminUsers).toBe(1)
    expect(listBody.summary.activeSessions).toBe(2)
    expect(listBody.users.map((u) => u.username)).toEqual(["Iris", "Yuuki"])
  })

  test("creates, searches, updates, revokes sessions, and deletes users cleanly", async () => {
    const admin = await registerTestUser(TEST_USERS.iris)

    const { role: adminRole } = (await (
      await apiRequest("/eleuthia/roles", {
        method: "POST",
        serviceSecret: true,
        body: { name: "admin", permissions: ["*"] },
      })
    ).json()) as { role: { id: string } }

    const { role: editorRole } = (await (
      await apiRequest("/eleuthia/roles", {
        method: "POST",
        serviceSecret: true,
        body: { appId: "borealis", name: "editor", permissions: ["media.write"] },
      })
    ).json()) as { role: { id: string } }

    await apiRequest(`/eleuthia/roles/users/${admin.user.id}`, {
      method: "POST",
      serviceSecret: true,
      body: { roleId: adminRole.id },
    })

    // Create user with initial app role
    const createRes = await apiRequest("/eleuthia/admin/users", {
      method: "POST",
      token: admin.accessToken,
      body: {
        username: "Sora",
        email: "sora@test.local",
        displayName: "Sora Takahashi",
        password: "SoraPassword12!x",
        roleIds: [editorRole.id],
      },
    })
    expect(createRes.status).toBe(201)
    const { user: created } = (await createRes.json()) as {
      user: { id: string; username: string; displayName: string; roles: Array<{ id: string; name: string }> }
    }
    expect(created.username).toBe("Sora")
    expect(created.displayName).toBe("Sora Takahashi")
    expect(created.roles.map((r) => r.name)).toEqual(["editor"])

    // Duplicate username returns 409
    const dupRes = await apiRequest("/eleuthia/admin/users", {
      method: "POST",
      token: admin.accessToken,
      body: {
        username: "Sora",
        email: "sora2@test.local",
        password: "SoraPassword12!x",
      },
    })
    expect(dupRes.status).toBe(409)

    // Filter by search and role
    const searchRes = await apiRequest(`/eleuthia/admin/users?search=takahashi&role=${editorRole.id}`, {
      token: admin.accessToken,
    })
    const searchBody = (await searchRes.json()) as { users: Array<{ id: string }> }
    expect(searchBody.users.map((u) => u.id)).toEqual([created.id])

    // Update displayName and clear roles
    const patchRes = await apiRequest(`/eleuthia/admin/users/${created.id}`, {
      method: "PATCH",
      token: admin.accessToken,
      body: { displayName: "Sora T.", roleIds: [] },
    })
    expect(patchRes.status).toBe(200)
    const { user: patched } = (await patchRes.json()) as {
      user: { displayName: string; roles: Array<{ id: string }> }
    }
    expect(patched.displayName).toBe("Sora T.")
    expect(patched.roles).toEqual([])

    // Login as Sora, then revoke sessions as admin
    const loginRes = await apiRequest("/eleuthia/auth/login", {
      method: "POST",
      body: { username: "Sora", password: "SoraPassword12!x" },
    })
    const { accessToken: soraToken } = (await loginRes.json()) as { accessToken: string }

    const revokeRes = await apiRequest(`/eleuthia/admin/users/${created.id}/sessions/revoke`, {
      method: "POST",
      token: admin.accessToken,
    })
    expect(revokeRes.status).toBe(200)
    expect(((await revokeRes.json()) as { revokedCount: number }).revokedCount).toBe(1)

    const verifyAfterRevoke = (await (
      await apiRequest("/eleuthia/auth/verify", {
        method: "POST",
        body: { token: soraToken },
      })
    ).json()) as { valid: boolean }
    expect(verifyAfterRevoke.valid).toBe(false)

    // Cannot delete self
    const selfDelete = await apiRequest(`/eleuthia/admin/users/${admin.user.id}`, {
      method: "DELETE",
      token: admin.accessToken,
    })
    expect(selfDelete.status).toBe(400)

    // Delete Sora cascades cleanly
    const delRes = await apiRequest(`/eleuthia/admin/users/${created.id}`, {
      method: "DELETE",
      token: admin.accessToken,
    })
    expect(delRes.status).toBe(200)

    const detailAfterDelete = await apiRequest(`/eleuthia/admin/users/${created.id}`, {
      token: admin.accessToken,
    })
    expect(detailAfterDelete.status).toBe(404)
  })
})
