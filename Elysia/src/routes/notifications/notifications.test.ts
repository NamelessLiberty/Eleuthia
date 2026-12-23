import { describe, expect, it } from "bun:test"
import { Elysia } from "elysia"
import { notificationsActionsPlugin } from "@NamelessLiberty/elysia"
import { generatePqeKeysFromPassword } from "../../utils/crypto"
import { serializeNotification } from "./service"

describe("notifications", () => {
  it("normalizes and serializes notification priorities (none, low, medium, high, ultra)", () => {
    const now = new Date("2026-12-23T12:00:00.000Z")
    for (const priority of ["none", "low", "medium", "high", "ultra"] as const) {
      const serialized = serializeNotification({
        id: "n1",
        userId: "u1",
        appId: "akaromi",
        tag: "vault-sync",
        title: "Vault synced",
        body: "All secrets updated",
        icon: null,
        image: null,
        link: "/vault",
        priority,
        blocks: null,
        actionState: null,
        callbackAction: null,
        callbackPath: null,
        read: false,
        readAt: null,
        expiresAt: null,
        createdAt: now,
        updatedAt: now,
      })
      expect(serialized.priority).toBe(priority)
      expect(serialized.title).toBe("Vault synced")
      expect(serialized.tag).toBe("vault-sync")
    }
  })

  it("dispatches notificationsActionsPlugin callbacks fire-and-forget with secret verification", async () => {
    let calledWith: Record<string, unknown> | null = null
    const app = new Elysia().use(
      notificationsActionsPlugin({
        appId: "akaromi",
        internalSecret: "test-secret",
        actions: {
          approve_login: (ctx) => {
            calledWith = { notificationId: ctx.notificationId, userId: ctx.userId, payload: ctx.payload }
          },
        },
      })
    )

    const unauthorized = await app.handle(
      new Request("http://localhost/akaromi/notifications/action", {
        method: "POST",
        headers: { "content-type": "application/json", "x-service-secret": "wrong" },
        body: JSON.stringify({ notificationId: "n1", userId: "u1", actionId: "approve_login" }),
      })
    )
    expect(unauthorized.status).toBe(401)

    const accepted = await app.handle(
      new Request("http://localhost/akaromi/notifications/action", {
        method: "POST",
        headers: { "content-type": "application/json", "x-service-secret": "test-secret" },
        body: JSON.stringify({
          notificationId: "n1",
          userId: "u1",
          actionId: "approve_login",
          payload: { confirmed: true },
        }),
      })
    )
    expect(accepted.status).toBe(202)
    await new Promise((r) => setTimeout(r, 10))
    expect(calledWith as Record<string, unknown> | null).toEqual({
      notificationId: "n1",
      userId: "u1",
      payload: { confirmed: true },
    })
  })

  it("generates ML-KEM-768 PQE keypair wrapped with password and salt", () => {
    const res = generatePqeKeysFromPassword("SuperSecurePass12!")
    expect(res.pqePublicKey.length).toBeGreaterThan(100)
    expect(res.pqeKeyVersion).toBe(1)
    const wrapped = JSON.parse(res.pqeEncryptedPrivateKey) as {
      version: number
      salt: string
      iv: string
      wrapped: string
    }
    expect(wrapped.version).toBe(1)
    expect(wrapped.salt.length).toBeGreaterThan(10)
    expect(wrapped.iv.length).toBeGreaterThan(10)
    expect(wrapped.wrapped.length).toBeGreaterThan(100)
  })
})
