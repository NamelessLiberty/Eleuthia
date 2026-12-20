import { beforeEach, describe, expect, test } from "bun:test"
import { TEST_USERS, apiRequest, registerUserForTest, resetSimulatedEnv, simulatedStores } from "../helpers/simulated-env"

describe("Bookmarks (/bookmarks/*) and Quick Connect (/qc/*) routes", () => {
  beforeEach(async () => {
    await resetSimulatedEnv()
  })

  test("Bookmarks CRUD, filtering, pagination, batch reorder, and cross-user isolation", async () => {
    expect((await apiRequest("/eleuthia/bookmarks/")).status).toBe(401)

    const iris = await registerUserForTest(TEST_USERS.iris)
    const yuuki = await registerUserForTest(TEST_USERS.yuuki)

    // Create bookmarks for Iris
    const b1Res = await apiRequest("/eleuthia/bookmarks/", {
      method: "POST",
      token: iris.accessToken,
      body: { title: "Iris Docs", url: "https://docs.iris.local", group: "Dev", pinned: false },
    })
    expect(b1Res.status).toBe(200)
    const b1 = ((await b1Res.json()) as { bookmark: { id: string; order: number; icon: string } }).bookmark
    expect(b1.order).toBe(0)
    expect(b1.icon).toBe("bookmark")

    const b2Res = await apiRequest("/eleuthia/bookmarks/", {
      method: "POST",
      token: iris.accessToken,
      body: { title: "Iris Mail", url: "https://mail.iris.local", group: "Work", pinned: true, icon: "mail", color: "#ff00aa" },
    })
    const b2 = ((await b2Res.json()) as { bookmark: { id: string; order: number } }).bookmark
    expect(b2.order).toBe(1)

    const b3Res = await apiRequest("/eleuthia/bookmarks/", {
      method: "POST",
      token: iris.accessToken,
      body: { title: "Iris Git", url: "https://git.iris.local", group: "Dev", pinned: false },
    })
    const b3 = ((await b3Res.json()) as { bookmark: { id: string } }).bookmark

    // Create bookmark for Yuuki
    const yRes = await apiRequest("/eleuthia/bookmarks/", {
      method: "POST",
      token: yuuki.accessToken,
      body: { title: "Yuuki Notes", url: "https://notes.yuuki.local", group: "Personal", pinned: true },
    })
    const yBm = ((await yRes.json()) as { bookmark: { id: string; title: string } }).bookmark

    // List all for Iris: pinned first, then order; groups sorted
    const listAll = await apiRequest("/eleuthia/bookmarks/", { token: iris.accessToken })
    expect(listAll.status).toBe(200)
    const allBody = (await listAll.json()) as {
      success: boolean
      bookmarks: Array<{ id: string; title: string }>
      groups: string[]
      pagination: { total: number; totalPages: number; hasMore: boolean }
    }
    expect(allBody.bookmarks.map((b) => b.title)).toEqual(["Iris Mail", "Iris Docs", "Iris Git"])
    expect(allBody.groups).toEqual(["Dev", "Work"])
    expect(allBody.pagination.total).toBe(3)

    // Filter by group=Dev & pagination
    const listDev = await apiRequest("/eleuthia/bookmarks/?group=Dev&page=1&limit=1", { token: iris.accessToken })
    const devBody = (await listDev.json()) as typeof allBody
    expect(devBody.bookmarks.length).toBe(1)
    expect(devBody.pagination.total).toBe(2)
    expect(devBody.pagination.totalPages).toBe(2)
    expect(devBody.pagination.hasMore).toBe(true)

    // Filter by pinned=true
    const listPinned = await apiRequest("/eleuthia/bookmarks/?pinned=true", { token: iris.accessToken })
    const pinnedBody = (await listPinned.json()) as typeof allBody
    expect(pinnedBody.bookmarks.map((b) => b.title)).toEqual(["Iris Mail"])

    // Batch PUT reorder (also attempts to include Yuuki's bookmark, which should be ignored)
    const putRes = await apiRequest("/eleuthia/bookmarks/", {
      method: "PUT",
      token: iris.accessToken,
      body: {
        bookmarks: [
          { id: b3.id, title: "Iris Git Reordered", url: "https://git.iris.local", pinned: false, order: 0 },
          { id: b1.id, title: "Iris Docs", url: "https://docs.iris.local", pinned: false, order: 1 },
          { id: yBm.id, title: "Hacked Yuuki", url: "https://evil.local", pinned: false, order: 2 },
        ],
      },
    })
    expect(putRes.status).toBe(200)
    expect(await putRes.json()).toEqual({ success: true })

    // Verify Yuuki's bookmark was untouched
    const yuukiList = await apiRequest("/eleuthia/bookmarks/", { token: yuuki.accessToken })
    expect(((await yuukiList.json()) as typeof allBody).bookmarks[0].title).toBe("Yuuki Notes")

    // PATCH Iris's bookmark
    const patchRes = await apiRequest(`/eleuthia/bookmarks/${b1.id}`, {
      method: "PATCH",
      token: iris.accessToken,
      body: { title: "Iris Docs Updated", pinned: true },
    })
    expect(patchRes.status).toBe(200)
    expect(((await patchRes.json()) as { bookmark: { title: string; pinned: boolean } }).bookmark.title).toBe("Iris Docs Updated")

    // Iris cannot PATCH or DELETE Yuuki's bookmark
    expect(
      (
        await apiRequest(`/eleuthia/bookmarks/${yBm.id}`, {
          method: "PATCH",
          token: iris.accessToken,
          body: { title: "Nope" },
        })
      ).status
    ).toBe(404)
    expect((await apiRequest(`/eleuthia/bookmarks/${yBm.id}`, { method: "DELETE", token: iris.accessToken })).status).toBe(404)

    // DELETE Iris's bookmark
    const delRes = await apiRequest(`/eleuthia/bookmarks/${b2.id}`, {
      method: "DELETE",
      token: iris.accessToken,
    })
    expect(delRes.status).toBe(200)
    expect(await delRes.json()).toEqual({ success: true })
    expect((await apiRequest(`/eleuthia/bookmarks/${b2.id}`, { method: "DELETE", token: iris.accessToken })).status).toBe(404)
  })

  test("Quick Connect init, status polling, approval, and expiration scenarios", async () => {
    const iris = await registerUserForTest(TEST_USERS.iris)

    // Unauthenticated approve -> 401
    expect((await apiRequest("/eleuthia/qc/approve", { method: "POST", body: { code: "ABCD1234" } })).status).toBe(401)

    // Init quick connect
    const initRes = await apiRequest("/eleuthia/qc/init", { method: "POST" })
    expect(initRes.status).toBe(201)
    const qc = (await initRes.json()) as { code: string; secret: string; expiresAt: string }
    expect(qc.code.length).toBe(8)
    expect(qc.secret.length).toBe(48)

    // Poll before approval -> { approved: false }
    const pendingRes = await apiRequest(`/eleuthia/qc/status?secret=${qc.secret}`)
    expect(pendingRes.status).toBe(200)
    expect(await pendingRes.json()).toEqual({ approved: false })

    // Unknown secret -> 404
    expect((await apiRequest("/eleuthia/qc/status?secret=unknown-secret")).status).toBe(404)

    // Unknown code approve -> 404
    expect(
      (
        await apiRequest("/eleuthia/qc/approve", {
          method: "POST",
          token: iris.accessToken,
          body: { code: "00000000" },
        })
      ).status
    ).toBe(404)

    // Approve with formatted code (lowercase + dash)
    const formattedCode = `${qc.code.slice(0, 4).toLowerCase()}-${qc.code.slice(4).toLowerCase()}`
    const approveRes = await apiRequest("/eleuthia/qc/approve", {
      method: "POST",
      token: iris.accessToken,
      body: { code: formattedCode },
    })
    expect(approveRes.status).toBe(200)
    expect(await approveRes.json()).toEqual({ ok: true })

    // Poll after approval -> returns session for Iris and consumes QC record
    const approvedRes = await apiRequest(`/eleuthia/qc/status?secret=${qc.secret}`)
    expect(approvedRes.status).toBe(200)
    const approvedBody = (await approvedRes.json()) as {
      approved: true
      auth: { accessToken: string; user: { username: string } }
    }
    expect(approvedBody.approved).toBe(true)
    expect(approvedBody.auth.accessToken.startsWith("eleuthia_ses_")).toBe(true)
    expect(approvedBody.auth.user.username).toBe("Iris")

    // Subsequent poll -> 404 (consumed)
    expect((await apiRequest(`/eleuthia/qc/status?secret=${qc.secret}`)).status).toBe(404)

    // Expired QC session -> 404 on approve and status
    const init2 = (await (await apiRequest("/eleuthia/qc/init", { method: "POST" })).json()) as typeof qc
    await simulatedStores.quick_connect.where({ secret: init2.secret }).updateFirst({
      expiresAt: new Date(Date.now() - 5000),
    })
    expect((await apiRequest(`/eleuthia/qc/status?secret=${init2.secret}`)).status).toBe(404)
    expect(
      (
        await apiRequest("/eleuthia/qc/approve", {
          method: "POST",
          token: iris.accessToken,
          body: { code: init2.code },
        })
      ).status
    ).toBe(404)
  })
})
