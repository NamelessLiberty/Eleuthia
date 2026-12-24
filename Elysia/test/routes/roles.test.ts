import { beforeEach, describe, expect, test } from "bun:test"
import { Elysia } from "elysia"
import { eleuthiaAuthPlugin, hasPermission, hasRole } from "../../../Lib/src/index"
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
    refreshToken: string
    user: { id: string; username: string; email: string | null }
  }
}

describe("Role-based permissions (/eleuthia/roles/*)", () => {
  beforeEach(async () => {
    await resetSimulatedEnv()
  })

  test("shared global roles apply across apps while app-specific roles stay isolated", async () => {
    const iris = await registerTestUser(TEST_USERS.iris)

    // Create a shared global role
    const globalRes = await apiRequest("/eleuthia/roles", {
      method: "POST",
      serviceSecret: true,
      body: {
        name: "Member",
        description: "Base role across all apps",
        permissions: ["profile.read", "bookmarks.*"],
      },
    })
    expect(globalRes.status).toBe(201)
    const { role: memberRole } = (await globalRes.json()) as {
      role: { id: string; appId: string | null; name: string; permissions: string[] }
    }
    expect(memberRole.appId).toBeNull()
    expect(memberRole.name).toBe("member")

    // Create same-named app-specific roles for two different apps
    const amadeusRoleRes = await apiRequest("/eleuthia/roles", {
      method: "POST",
      serviceSecret: true,
      body: {
        appId: "Amadeus",
        name: "Editor",
        permissions: ["files.read", "files.write"],
      },
    })
    expect(amadeusRoleRes.status).toBe(201)
    const { role: amadeusEditor } = (await amadeusRoleRes.json()) as { role: { id: string; appId: string } }
    expect(amadeusEditor.appId).toBe("amadeus")

    const borealisRoleRes = await apiRequest("/eleuthia/roles", {
      method: "POST",
      serviceSecret: true,
      body: {
        appId: "borealis",
        name: "editor",
        permissions: ["streams.manage"],
      },
    })
    expect(borealisRoleRes.status).toBe(201)
    const { role: borealisEditor } = (await borealisRoleRes.json()) as { role: { id: string } }

    // Duplicate within same scope returns 409
    const dupRes = await apiRequest("/eleuthia/roles", {
      method: "POST",
      serviceSecret: true,
      body: { appId: "amadeus", name: "editor", permissions: [] },
    })
    expect(dupRes.status).toBe(409)

    // Assign global member + amadeus editor to Iris (not borealis editor)
    const assignGlobal = await apiRequest(`/eleuthia/roles/users/${iris.user.id}`, {
      method: "POST",
      serviceSecret: true,
      body: { roleId: memberRole.id },
    })
    expect(assignGlobal.status).toBe(200)

    const assignAmadeus = await apiRequest(`/eleuthia/roles/users/${iris.user.id}`, {
      method: "POST",
      serviceSecret: true,
      body: { roleId: amadeusEditor.id },
    })
    expect(assignAmadeus.status).toBe(200)

    // Idempotent duplicate assignment
    const assignDup = await apiRequest(`/eleuthia/roles/users/${iris.user.id}`, {
      method: "POST",
      serviceSecret: true,
      body: { roleId: amadeusEditor.id },
    })
    expect(assignDup.status).toBe(200)
    expect(((await assignDup.json()) as { created: boolean }).created).toBe(false)

    // Global access: only global role
    const globalAccessRes = await apiRequest("/eleuthia/roles/me", { token: iris.accessToken })
    expect(globalAccessRes.status).toBe(200)
    const globalAccess = (await globalAccessRes.json()) as { roles: string[]; permissions: string[] }
    expect(globalAccess.roles).toEqual(["member"])
    expect(globalAccess.permissions).toEqual(["profile.read", "bookmarks.*"])

    // Amadeus access: global + amadeus role
    const amadeusAccessRes = await apiRequest("/eleuthia/roles/me?appId=amadeus", { token: iris.accessToken })
    const amadeusAccess = (await amadeusAccessRes.json()) as { roles: string[]; permissions: string[] }
    expect(amadeusAccess.roles).toEqual(["member", "editor"])
    expect(amadeusAccess.permissions).toContain("files.write")
    expect(amadeusAccess.permissions).toContain("bookmarks.*")
    expect(amadeusAccess.permissions).not.toContain("streams.manage")

    // Borealis access: global only (does not receive amadeus editor permissions)
    const borealisAccessRes = await apiRequest("/eleuthia/roles/me?appId=borealis", { token: iris.accessToken })
    const borealisAccess = (await borealisAccessRes.json()) as { roles: string[]; permissions: string[] }
    expect(borealisAccess.roles).toEqual(["member"])
    expect(borealisAccess.permissions).not.toContain("files.write")
    expect(borealisAccess.permissions).not.toContain("streams.manage")

    // Check wildcard permission endpoint (self)
    const checkOk = await apiRequest(
      `/eleuthia/roles/users/${iris.user.id}/check?permission=bookmarks.create&appId=borealis`,
      { token: iris.accessToken }
    )
    expect(((await checkOk.json()) as { allowed: boolean }).allowed).toBe(true)

    // Non-self check allowed via service secret
    const checkSvc = await apiRequest(
      `/eleuthia/roles/users/${iris.user.id}/check?permission=files.write&appId=amadeus`,
      { serviceSecret: true }
    )
    expect(checkSvc.status).toBe(200)
    expect(((await checkSvc.json()) as { allowed: boolean }).allowed).toBe(true)

    const checkDenied = await apiRequest(
      `/eleuthia/roles/users/${iris.user.id}/check?permission=files.write&appId=borealis`,
      { token: iris.accessToken }
    )
    expect(((await checkDenied.json()) as { allowed: boolean }).allowed).toBe(false)

    // Listing roles scoped by appId
    const appOnlyRes = await apiRequest("/eleuthia/roles?appId=amadeus&includeGlobal=false", {
      token: iris.accessToken,
    })
    const appOnly = (await appOnlyRes.json()) as { roles: Array<{ appId: string | null; name: string }> }
    expect(appOnly.roles).toHaveLength(1)
    expect(appOnly.roles[0].appId).toBe("amadeus")

    const globalOnlyRes = await apiRequest("/eleuthia/roles?appId=global", { token: iris.accessToken })
    const globalOnly = (await globalOnlyRes.json()) as { roles: Array<{ appId: string | null }> }
    expect(globalOnly.roles).toHaveLength(1)
    expect(globalOnly.roles[0].appId).toBeNull()

    // Ensure borealisEditor is unused until explicitly assigned
    expect(borealisEditor.id).toBeString()
  })

  test("enforces role management permissions per scope and supports app role sync", async () => {
    const iris = await registerTestUser(TEST_USERS.iris)
    const yuuki = await registerTestUser(TEST_USERS.yuuki)

    // Unauthenticated rejected with 401
    const unauthRes = await apiRequest("/eleuthia/roles", {
      method: "POST",
      body: { name: "hacker", permissions: ["*"] },
    })
    expect(unauthRes.status).toBe(401)

    // Regular user rejected with 403
    const forbiddenRes = await apiRequest("/eleuthia/roles", {
      method: "POST",
      token: yuuki.accessToken,
      body: { name: "hacker", permissions: ["*"] },
    })
    expect(forbiddenRes.status).toBe(403)

    // App syncs its own roles via service secret
    const syncRes = await apiRequest("/eleuthia/roles/apps/akaromi", {
      method: "PUT",
      serviceSecret: true,
      body: {
        roles: [
          { name: "manager", description: "Manage Akaromi roles", permissions: ["eleuthia.roles.manage", "vault.read"] },
          { name: "viewer", permissions: ["vault.read"] },
        ],
      },
    })
    expect(syncRes.status).toBe(200)
    const { roles: syncedRoles } = (await syncRes.json()) as { roles: Array<{ id: string; name: string }> }
    const managerRole = syncedRoles.find((r) => r.name === "manager")!
    const viewerRole = syncedRoles.find((r) => r.name === "viewer")!

    // Assign Akaromi manager role to Iris
    await apiRequest(`/eleuthia/roles/users/${iris.user.id}`, {
      method: "POST",
      serviceSecret: true,
      body: { roleId: managerRole.id },
    })

    // Iris can manage Akaromi roles
    const createInAkaromi = await apiRequest("/eleuthia/roles", {
      method: "POST",
      token: iris.accessToken,
      body: { appId: "akaromi", name: "auditor", permissions: ["vault.audit"] },
    })
    expect(createInAkaromi.status).toBe(201)

    // Iris CANNOT manage global roles or another app's roles
    const createGlobal = await apiRequest("/eleuthia/roles", {
      method: "POST",
      token: iris.accessToken,
      body: { name: "superadmin", permissions: ["*"] },
    })
    expect(createGlobal.status).toBe(403)

    const createOtherApp = await apiRequest("/eleuthia/roles", {
      method: "POST",
      token: iris.accessToken,
      body: { appId: "amadeus", name: "admin", permissions: ["*"] },
    })
    expect(createOtherApp.status).toBe(403)

    // Assign viewer to Yuuki, then sync updated permissions and verify cache invalidation
    await apiRequest(`/eleuthia/roles/users/${yuuki.user.id}`, {
      method: "POST",
      serviceSecret: true,
      body: { roleId: viewerRole.id },
    })

    const beforeSync = await apiRequest("/eleuthia/roles/me?appId=akaromi", { token: yuuki.accessToken })
    expect(((await beforeSync.json()) as { permissions: string[] }).permissions).toEqual(["vault.read"])

    await apiRequest("/eleuthia/roles/apps/akaromi", {
      method: "PUT",
      serviceSecret: true,
      body: {
        roles: [{ name: "viewer", permissions: ["vault.read", "vault.export"] }],
      },
    })

    const afterSync = await apiRequest("/eleuthia/roles/me?appId=akaromi", { token: yuuki.accessToken })
    expect(((await afterSync.json()) as { permissions: string[] }).permissions).toEqual(["vault.read", "vault.export"])

    // Deleting a role removes it from assigned users immediately
    const delRes = await apiRequest(`/eleuthia/roles/${viewerRole.id}`, {
      method: "DELETE",
      token: iris.accessToken,
    })
    expect(delRes.status).toBe(200)

    const afterDelete = await apiRequest("/eleuthia/roles/me?appId=akaromi", { token: yuuki.accessToken })
    const afterDeleteBody = (await afterDelete.json()) as { roles: string[]; permissions: string[] }
    expect(afterDeleteBody.roles).toEqual([])
    expect(afterDeleteBody.permissions).toEqual([])
  })

  test("POST /auth/verify and eleuthiaAuthPlugin enforce requireRole & requirePermission", async () => {
    const iris = await registerTestUser(TEST_USERS.iris)
    const yuuki = await registerTestUser(TEST_USERS.yuuki)

    const { role: globalAdmin } = (await (
      await apiRequest("/eleuthia/roles", {
        method: "POST",
        serviceSecret: true,
        body: { name: "admin", permissions: ["*"] },
      })
    ).json()) as { role: { id: string } }

    const { role: appModerator } = (await (
      await apiRequest("/eleuthia/roles", {
        method: "POST",
        serviceSecret: true,
        body: { appId: "amadeus", name: "moderator", permissions: ["files.delete", "comments.*"] },
      })
    ).json()) as { role: { id: string } }

    await apiRequest(`/eleuthia/roles/users/${iris.user.id}`, {
      method: "POST",
      serviceSecret: true,
      body: { roleId: globalAdmin.id },
    })
    await apiRequest(`/eleuthia/roles/users/${yuuki.user.id}`, {
      method: "POST",
      serviceSecret: true,
      body: { roleId: appModerator.id },
    })

    // Verify returns roles & permissions scoped to appId
    const verifyYuuki = (await (
      await apiRequest("/eleuthia/auth/verify", {
        method: "POST",
        body: { token: yuuki.accessToken, appId: "amadeus" },
      })
    ).json()) as { roles: string[]; permissions: string[] }
    expect(verifyYuuki.roles).toEqual(["moderator"])
    expect(verifyYuuki.permissions).toEqual(["files.delete", "comments.*"])

    // Downstream app configured with appId="amadeus"
    const { app: eleuthiaApp } = await import("../helpers/simulated-env")
    const downstream = new Elysia()
      .use(
        eleuthiaAuthPlugin({
          eleuthiaUrl: "http://eleuthia.local",
          appId: "amadeus",
          serviceSecret: Bun.env.INTERNAL_SERVICE_SECRET,
          fetchFn: (input, init) => {
            const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url
            return eleuthiaApp.handle(new Request(url, init))
          },
        })
      )
      .get("/admin-only", { requireRole: "admin" }, () => ({ ok: true }))
      .get("/moderate", { requirePermission: "comments.hide" }, () => ({ ok: true }))
      .get("/delete-file", { requirePermission: "files.delete" }, () => ({ ok: true }))

    // Unauthenticated -> 401
    expect((await downstream.handle(new Request("http://localhost/admin-only"))).status).toBe(401)

    // Yuuki has amadeus moderator role -> allowed on /moderate & /delete-file, denied on /admin-only
    expect(
      (
        await downstream.handle(
          new Request("http://localhost/moderate", {
            headers: { authorization: `Bearer ${yuuki.accessToken}` },
          })
        )
      ).status
    ).toBe(200)
    expect(
      (
        await downstream.handle(
          new Request("http://localhost/delete-file", {
            headers: { authorization: `Bearer ${yuuki.accessToken}` },
          })
        )
      ).status
    ).toBe(200)
    expect(
      (
        await downstream.handle(
          new Request("http://localhost/admin-only", {
            headers: { authorization: `Bearer ${yuuki.accessToken}` },
          })
        )
      ).status
    ).toBe(403)

    // Iris has global admin role ("*") -> allowed everywhere
    expect(
      (
        await downstream.handle(
          new Request("http://localhost/admin-only", {
            headers: { authorization: `Bearer ${iris.accessToken}` },
          })
        )
      ).status
    ).toBe(200)
    expect(
      (
        await downstream.handle(
          new Request("http://localhost/moderate", {
            headers: { authorization: `Bearer ${iris.accessToken}` },
          })
        )
      ).status
    ).toBe(200)

    // Pure helpers
    expect(hasPermission(["posts.*"], "posts.write")).toBe(true)
    expect(hasPermission(["posts.*"], "users.write")).toBe(false)
    expect(hasPermission(["*"], "anything.here")).toBe(true)
    expect(hasRole(["Admin", "editor"], "admin")).toBe(true)
    expect(hasRole(["editor"], "admin")).toBe(false)
  })
})
