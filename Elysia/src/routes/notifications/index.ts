import { Elysia, t } from "elysia"
import { getLogger } from "@logtape/logtape"
import { COOKIE_ACCESS_TOKEN, HTTP_NOT_FOUND, HTTP_UNAUTHORIZED } from "../../constants"
import { env } from "../../env/env"
import { sessionPlugin } from "../../plugins/session"
import type { SessionUser } from "../../plugins/session"
import { db } from "../../prisma/db"
import { cache } from "../../utils/cache"
import { generateHexId, generatePrefixedToken, timingSafeEqual } from "../../utils/crypto"
import { publishNotificationEvent, subscribeUserNotifications } from "../../utils/notification-pubsub"
import {
  actionBodySchema,
  listNotificationsQuerySchema,
  preferenceBodySchema,
  pushSubscribeBodySchema,
  pushUnsubscribeBodySchema,
  sendNotificationBodySchema,
} from "./model"
import {
  getAppPreference,
  listUserNotifications,
  sendOrUpsertNotification,
  triggerNotificationAction,
} from "./service"

const wsLogger = getLogger(["eleuthia", "notifications", "ws"])
const wsCleanups = new Map<string, () => void>()
const wsUsers = new Map<string, SessionUser>()
const WS_TICKET_PREFIX = "eleuthia:ws-ticket:"
const WS_TICKET_TTL_SECONDS = 30

export const notificationRoutes = new Elysia({ name: "eleuthia-notification-routes", prefix: "/notifications" })
  .use(sessionPlugin)
  .get(
    "/ws-ticket",
    {
      requireAuth: true,
      detail: { summary: "Issue a short-lived single-use ticket for notification WebSocket auth", tags: ["Notifications"] },
    },
    async ({ session }) => {
      const user = session.requireUser()
      const ticket = generatePrefixedToken("wst_", 24)
      await cache.set(`${WS_TICKET_PREFIX}${ticket}`, user, WS_TICKET_TTL_SECONDS)
      return { ticket }
    }
  )
  .ws("/ws", {
    detail: { summary: "WebSocket channel for all notification operations", tags: ["Notifications"] },
    beforeHandle({ session, status }) {
      if (!session?.isAuthenticated || !session.user) {
        return status(HTTP_UNAUTHORIZED, { error: "Unauthorized" })
      }
    },
    async message(ws, raw) {
      let msg: Record<string, unknown>
      if (typeof raw === "string") {
        try {
          msg = JSON.parse(raw) as Record<string, unknown>
        } catch {
          return
        }
      } else if (typeof raw === "object" && raw !== null) {
        msg = raw as Record<string, unknown>
      } else {
        return
      }

      const type = msg.type
      if (type === "auth" && typeof msg.ticket === "string") {
        const key = `${WS_TICKET_PREFIX}${msg.ticket}`
        const ticketUser = await cache.get<SessionUser>(key)
        if (!ticketUser) {
          wsLogger.warn("WebSocket rejected: invalid or expired ticket")
          ws.close(1008, "Unauthorized")
          return
        }
        await cache.del(key)
        wsUsers.set(ws.id, ticketUser)
        wsLogger.info("WebSocket authenticated for user {userId}", { userId: ticketUser.id })

        const initial = await listUserNotifications(ticketUser.id, {})
        ws.send(
          JSON.stringify({
            type: "sync",
            userId: ticketUser.id,
            notifications: initial.notifications,
            unreadCount: initial.unreadCount,
          })
        )

        const prevCleanup = wsCleanups.get(ws.id)
        if (prevCleanup) prevCleanup()
        const unsubscribe = await subscribeUserNotifications(ticketUser.id, (event) => {
          try {
            ws.send(JSON.stringify(event))
          } catch (err) {
            wsLogger.warn("WebSocket send failed for user {userId}: {err}", { userId: ticketUser.id, err })
          }
        })
        wsCleanups.set(ws.id, unsubscribe)
        return
      }

      const user = wsUsers.get(ws.id)
      if (!user) {
        ws.close(1008, "Unauthorized")
        return
      }

      if (type === "ping") {
        ws.send(JSON.stringify({ type: "pong" }))
        return
      }

      if (type === "sync") {
        const snapshot = await listUserNotifications(user.id, {})
        ws.send(
          JSON.stringify({
            type: "sync",
            userId: user.id,
            notifications: snapshot.notifications,
            unreadCount: snapshot.unreadCount,
          })
        )
        return
      }

      if (type === "read" && typeof msg.notificationId === "string") {
        const row = await db.orm.notifications.where({ id: msg.notificationId }).first()
        if (!row || row.userId !== user.id) return
        await db.orm.notifications.where({ id: msg.notificationId }).updateFirst({
          read: true,
          readAt: row.readAt ?? new Date(),
          updatedAt: new Date(),
        })
        await publishNotificationEvent({
          type: "read",
          userId: user.id,
          notificationId: msg.notificationId,
        })
        return
      }

      if (type === "read_all") {
        const appId = typeof msg.appId === "string" ? msg.appId : undefined
        const now = new Date()
        const rows = await db.orm.notifications.where({ userId: user.id }).all()
        const targets = rows.filter((r) => !r.read && (!appId || appId === "all" || r.appId === appId))
        await Promise.all(
          targets.map((r) =>
            db.orm.notifications.where({ id: r.id }).updateFirst({
              read: true,
              readAt: now,
              updatedAt: now,
            })
          )
        )
        await publishNotificationEvent({
          type: "read_all",
          userId: user.id,
          appId,
        })
        return
      }

      if (type === "delete" && typeof msg.notificationId === "string") {
        const row = await db.orm.notifications.where({ id: msg.notificationId }).first()
        if (!row || row.userId !== user.id) return
        await db.orm.notifications.where({ id: msg.notificationId }).deleteFirst()
        await publishNotificationEvent({
          type: "deleted",
          userId: user.id,
          notificationId: msg.notificationId,
        })
        return
      }

      if (type === "action" && typeof msg.notificationId === "string" && typeof msg.actionId === "string") {
        const payload =
          typeof msg.payload === "object" && msg.payload !== null ? (msg.payload as Record<string, unknown>) : {}
        await triggerNotificationAction(user.id, msg.notificationId, msg.actionId, payload)
      }
    },
    close(ws) {
      wsUsers.delete(ws.id)
      const cleanup = wsCleanups.get(ws.id)
      if (cleanup) {
        cleanup()
        wsCleanups.delete(ws.id)
      }
    },
  })
  .get(
    "/",
    {
      requireAuth: true,
      query: listNotificationsQuerySchema,
      detail: { summary: "List notifications across all apps", tags: ["Notifications"] },
    },
    async ({ query, session }) => {
      const user = session.requireUser()
      return listUserNotifications(user.id, query)
    }
  )
  .post(
    "/send",
    {
      body: sendNotificationBodySchema,
      detail: { summary: "Send or tag-upsert a notification", tags: ["Notifications"] },
    },
    async ({ body, headers, session, set }) => {
      const providedSecret = headers["x-service-secret"] ?? ""
      const isService = Boolean(providedSecret && timingSafeEqual(providedSecret, env.INTERNAL_SERVICE_SECRET))

      let targetUserId = body.userId
      if (!isService) {
        if (!session.user) {
          set.status = HTTP_UNAUTHORIZED
          return { error: "Unauthorized" }
        }
        targetUserId = session.user.id
      }

      if (!targetUserId) {
        set.status = 400
        return { error: "userId is required" }
      }

      const notification = await sendOrUpsertNotification({
        ...body,
        userId: targetUserId,
      })
      return { success: true, notification }
    }
  )
  .patch(
    "/:id/read",
    {
      requireAuth: true,
      params: t.Object({ id: t.String({ minLength: 1 }) }),
      detail: { summary: "Mark a notification as read", tags: ["Notifications"] },
    },
    async ({ params, session, set }) => {
      const user = session.requireUser()
      const row = await db.orm.notifications.where({ id: params.id }).first()
      if (!row || row.userId !== user.id) {
        set.status = HTTP_NOT_FOUND
        return { error: "Notification not found" }
      }

      await db.orm.notifications.where({ id: params.id }).updateFirst({
        read: true,
        readAt: row.readAt ?? new Date(),
        updatedAt: new Date(),
      })

      await publishNotificationEvent({
        type: "read",
        userId: user.id,
        notificationId: params.id,
      })

      return { success: true }
    }
  )
  .post(
    "/read-all",
    {
      requireAuth: true,
      body: t.Optional(t.Object({ appId: t.Optional(t.String()) })),
      detail: { summary: "Mark all notifications as read", tags: ["Notifications"] },
    },
    async ({ body, session }) => {
      const user = session.requireUser()
      const now = new Date()
      const rows = await db.orm.notifications.where({ userId: user.id }).all()
      const targets = rows.filter((r) => !r.read && (!body?.appId || body.appId === "all" || r.appId === body.appId))

      await Promise.all(
        targets.map((r) =>
          db.orm.notifications.where({ id: r.id }).updateFirst({
            read: true,
            readAt: now,
            updatedAt: now,
          })
        )
      )

      await publishNotificationEvent({
        type: "read_all",
        userId: user.id,
        appId: body?.appId,
      })

      return { success: true, count: targets.length }
    }
  )
  .delete(
    "/:id",
    {
      requireAuth: true,
      params: t.Object({ id: t.String({ minLength: 1 }) }),
      detail: { summary: "Delete a notification", tags: ["Notifications"] },
    },
    async ({ params, session, set }) => {
      const user = session.requireUser()
      const row = await db.orm.notifications.where({ id: params.id }).first()
      if (!row || row.userId !== user.id) {
        set.status = HTTP_NOT_FOUND
        return { error: "Notification not found" }
      }

      await db.orm.notifications.where({ id: params.id }).deleteFirst()
      await publishNotificationEvent({
        type: "deleted",
        userId: user.id,
        notificationId: params.id,
      })

      return { success: true }
    }
  )
  .post(
    "/:id/action",
    {
      requireAuth: true,
      params: t.Object({ id: t.String({ minLength: 1 }) }),
      body: actionBodySchema,
      detail: { summary: "Submit an interactive notification action", tags: ["Notifications"] },
    },
    async ({ params, body, session, set }) => {
      const user = session.requireUser()
      const result = await triggerNotificationAction(user.id, params.id, body.actionId, body.payload ?? {})
      if (!result.found) {
        set.status = HTTP_NOT_FOUND
        return { error: "Notification not found" }
      }
      return { success: true, actionState: result.actionState }
    }
  )
  .get(
    "/push/vapid-public-key",
    {
      detail: { summary: "Get VAPID public key for Web Push subscription", tags: ["Notifications"] },
    },
    () => ({
      publicKey: env.VAPID_PUBLIC_KEY || null,
    })
  )
  .post(
    "/push/subscribe",
    {
      requireAuth: true,
      body: pushSubscribeBodySchema,
      detail: { summary: "Register an app-scoped Web Push subscription", tags: ["Notifications"] },
    },
    async ({ body, headers, session }) => {
      const user = session.requireUser()
      const now = new Date()
      const existing = await db.orm.push_subscriptions.where({ endpoint: body.endpoint }).first()

      if (existing) {
        await db.orm.push_subscriptions.where({ id: existing.id }).updateFirst({
          userId: user.id,
          appId: body.appId,
          p256dh: body.keys.p256dh,
          auth: body.keys.auth,
          userAgent: headers["user-agent"] ?? existing.userAgent,
          updatedAt: now,
        })
        return { success: true, id: existing.id }
      }

      const id = generateHexId()
      await db.orm.push_subscriptions.create({
        id,
        userId: user.id,
        appId: body.appId,
        endpoint: body.endpoint,
        p256dh: body.keys.p256dh,
        auth: body.keys.auth,
        userAgent: headers["user-agent"] ?? null,
        createdAt: now,
        updatedAt: now,
      })
      return { success: true, id }
    }
  )
  .delete(
    "/push/subscribe",
    {
      requireAuth: true,
      body: pushUnsubscribeBodySchema,
      detail: { summary: "Unregister an app-scoped Web Push subscription", tags: ["Notifications"] },
    },
    async ({ body, session }) => {
      const user = session.requireUser()
      const existing = await db.orm.push_subscriptions.where({ endpoint: body.endpoint }).first()
      if (existing && existing.userId === user.id && existing.appId === body.appId) {
        await db.orm.push_subscriptions.where({ id: existing.id }).deleteFirst()
      }
      return { success: true }
    }
  )
  .get(
    "/preferences",
    {
      requireAuth: true,
      detail: { summary: "List notification preferences per app", tags: ["Notifications"] },
    },
    async ({ session }) => {
      const user = session.requireUser()
      const rows = await db.orm.notification_preferences.where({ userId: user.id }).all()
      return {
        preferences: rows.map((r) => ({
          appId: r.appId,
          inAppEnabled: r.inAppEnabled,
          toastEnabled: r.toastEnabled,
          pushEnabled: r.pushEnabled,
          mutedUntil: r.mutedUntil ? r.mutedUntil.toISOString() : null,
        })),
      }
    }
  )
  .put(
    "/preferences/:appId",
    {
      requireAuth: true,
      params: t.Object({ appId: t.String({ minLength: 1 }) }),
      body: preferenceBodySchema,
      detail: { summary: "Update notification preferences for an app", tags: ["Notifications"] },
    },
    async ({ params, body, session }) => {
      const user = session.requireUser()
      const rows = await db.orm.notification_preferences.where({ userId: user.id, appId: params.appId }).all()
      const existing = rows[0]
      const now = new Date()

      if (existing) {
        await db.orm.notification_preferences.where({ id: existing.id }).updateFirst({
          inAppEnabled: body.inAppEnabled ?? existing.inAppEnabled,
          toastEnabled: body.toastEnabled ?? existing.toastEnabled,
          pushEnabled: body.pushEnabled ?? existing.pushEnabled,
          mutedUntil: body.mutedUntil === undefined ? existing.mutedUntil : body.mutedUntil ? new Date(body.mutedUntil) : null,
          updatedAt: now,
        })
      } else {
        await db.orm.notification_preferences.create({
          id: generateHexId(),
          userId: user.id,
          appId: params.appId,
          inAppEnabled: body.inAppEnabled ?? true,
          toastEnabled: body.toastEnabled ?? true,
          pushEnabled: body.pushEnabled ?? false,
          mutedUntil: body.mutedUntil ? new Date(body.mutedUntil) : null,
          updatedAt: now,
        })
      }

      return { success: true, preference: await getAppPreference(user.id, params.appId) }
    }
  )
