import { Elysia, inAotBuild } from "elysia"
import { websocket } from "elysia/websocket"
import {
    authGuardPlugin,
    EphemeralStore,
    generateHexId,
    generatePrefixedToken,
} from "@namelessliberty/shared/auth"
import type { SessionUser } from "@namelessliberty/shared/session"
import { env } from "../../env.ts"
import { sessionPlugin } from "../../libs/auth/index.ts"
import { logger } from "../../libs/logger.ts"
import { db } from "../../libs/prisma/db.ts"
import { redis } from "../../libs/redis/index.ts"
import { notificationsModels } from "./models.ts"
import {
    initNotificationPubSub,
    publishNotificationEvent,
    subscribeUserNotifications,
} from "./pubsub.ts"
import {
    getAppPreference,
    listUserNotifications,
    sendOrUpsertNotification,
    triggerNotificationAction,
} from "./service.ts"

const wsLogger = logger.getChild("notifications").getChild("ws")
const wsCleanups = new Map<string, () => void>()
const wsUsers = new Map<string, SessionUser>()
const wsTicketStore = new EphemeralStore(inAotBuild() ? null : redis, "eleuthia:ws-ticket:")
const WS_TICKET_TTL_SECONDS = 30

initNotificationPubSub(env.REDIS_URL)

async function attachUserStream(
    ws: { id: string; send: (data: string) => unknown },
    user: SessionUser,
): Promise<void> {
    wsUsers.set(ws.id, user)
    wsLogger.info("WebSocket authenticated for user {userId}", { userId: user.id })

    const initial = await listUserNotifications(user.id, {})
    ws.send(
        JSON.stringify({
            type: "sync",
            userId: user.id,
            notifications: initial.notifications,
            unreadCount: initial.unreadCount,
        }),
    )

    const prevCleanup = wsCleanups.get(ws.id)
    if (prevCleanup) prevCleanup()
    const unsubscribe = await subscribeUserNotifications(user.id, (event) => {
        try {
            ws.send(JSON.stringify(event))
        } catch (err) {
            wsLogger.warn("WebSocket send failed for user {userId}: {err}", {
                userId: user.id,
                err,
            })
        }
    })
    wsCleanups.set(ws.id, unsubscribe)
}

export const notificationRoutes = new Elysia({
    name: "eleuthia-notification-routes",
    prefix: "/notifications",
})
    .use(websocket())
    .use(authGuardPlugin)
    .use(sessionPlugin)
    .model(notificationsModels)
    .get(
        "/ws-ticket",
        {
            auth: true,
            response: {
                200: "Notifications.WsTicketGet.Response",
                401: "Common.Error",
            },
            detail: {
                summary: "Issue a short-lived single-use ticket for notification WebSocket auth",
                tags: ["Notifications"],
            },
        },
        async ({ user, status }) => {
            if (!user) return status(401, { error: "Unauthorized" })
            const ticket = generatePrefixedToken("wst_", 24)
            await wsTicketStore.setJson(ticket, user, WS_TICKET_TTL_SECONDS)
            return { ticket }
        },
    )
    .ws("/ws", {
        public: true,
        detail: {
            summary: "WebSocket channel for real-time notification operations",
            tags: ["Notifications"],
        },
        async open(ws) {
            if (ws.user) {
                await attachUserStream(ws, ws.user)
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
                const ticketUser = await wsTicketStore.getDelJson<SessionUser>(msg.ticket)
                if (!ticketUser) {
                    wsLogger.warn("WebSocket rejected: invalid or expired ticket")
                    ws.close(1008, "Unauthorized")
                    return
                }
                await attachUserStream(ws, ticketUser)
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
                    }),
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
                const targets = rows.filter(
                    (r) => !r.read && (!appId || appId === "all" || r.appId === appId),
                )
                await Promise.all(
                    targets.map((r) =>
                        db.orm.notifications.where({ id: r.id }).updateFirst({
                            read: true,
                            readAt: now,
                            updatedAt: now,
                        }),
                    ),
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

            if (
                type === "action" &&
                typeof msg.notificationId === "string" &&
                typeof msg.actionId === "string"
            ) {
                const payload =
                    typeof msg.payload === "object" && msg.payload !== null
                        ? (msg.payload as Record<string, unknown>)
                        : {}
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
            auth: true,
            query: "Notifications.Get.Query",
            response: {
                200: "Notifications.Get.Response",
                401: "Common.Error",
                422: "Common.Error",
            },
            detail: { summary: "List notifications across all apps", tags: ["Notifications"] },
        },
        async ({ query, user, status }) => {
            if (!user) return status(401, { error: "Unauthorized" })
            return listUserNotifications(user.id, query)
        },
    )
    .post(
        "/send",
        {
            auth: true,
            body: "Notifications.SendPost.Body",
            response: {
                201: "Notifications.SendPost.Response",
                400: "Common.Error",
                401: "Common.Error",
                422: "Common.Error",
            },
            detail: { summary: "Send or tag-upsert a notification", tags: ["Notifications"] },
        },
        async ({ body, user, isService, status }) => {
            const targetUserId = isService ? body.userId : user?.id
            if (!isService && !user) {
                return status(401, { error: "Unauthorized" })
            }
            if (!targetUserId) {
                return status(400, { error: "userId is required" })
            }

            const notification = await sendOrUpsertNotification({
                ...body,
                userId: targetUserId,
            })
            return status(201, { success: true, notification })
        },
    )
    .patch(
        "/:id/read",
        {
            auth: true,
            params: "Notifications.ById.Params",
            response: {
                200: "Notifications.Success",
                401: "Common.Error",
                404: "Common.Error",
                422: "Common.Error",
            },
            detail: { summary: "Mark a notification as read", tags: ["Notifications"] },
        },
        async ({ params, user, status }) => {
            if (!user) return status(401, { error: "Unauthorized" })
            const row = await db.orm.notifications.where({ id: params.id }).first()
            if (!row || row.userId !== user.id) {
                return status(404, { error: "Notification not found" })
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
        },
    )
    .post(
        "/read-all",
        {
            auth: true,
            body: "Notifications.ReadAllPost.Body",
            response: {
                200: "Notifications.ReadAllPost.Response",
                401: "Common.Error",
                422: "Common.Error",
            },
            detail: { summary: "Mark all notifications as read", tags: ["Notifications"] },
        },
        async ({ body, user, status }) => {
            if (!user) return status(401, { error: "Unauthorized" })
            const now = new Date()
            const rows = await db.orm.notifications.where({ userId: user.id }).all()
            const targets = rows.filter(
                (r) => !r.read && (!body?.appId || body.appId === "all" || r.appId === body.appId),
            )

            await Promise.all(
                targets.map((r) =>
                    db.orm.notifications.where({ id: r.id }).updateFirst({
                        read: true,
                        readAt: now,
                        updatedAt: now,
                    }),
                ),
            )

            await publishNotificationEvent({
                type: "read_all",
                userId: user.id,
                appId: body?.appId,
            })

            return { success: true, count: targets.length }
        },
    )
    .delete(
        "/:id",
        {
            auth: true,
            params: "Notifications.ById.Params",
            response: {
                200: "Notifications.Success",
                401: "Common.Error",
                404: "Common.Error",
                422: "Common.Error",
            },
            detail: { summary: "Delete a notification", tags: ["Notifications"] },
        },
        async ({ params, user, status }) => {
            if (!user) return status(401, { error: "Unauthorized" })
            const row = await db.orm.notifications.where({ id: params.id }).first()
            if (!row || row.userId !== user.id) {
                return status(404, { error: "Notification not found" })
            }

            await db.orm.notifications.where({ id: params.id }).deleteFirst()
            await publishNotificationEvent({
                type: "deleted",
                userId: user.id,
                notificationId: params.id,
            })

            return { success: true }
        },
    )
    .post(
        "/:id/action",
        {
            auth: true,
            params: "Notifications.ById.Params",
            body: "Notifications.ByIdActionPost.Body",
            response: {
                200: "Notifications.ByIdActionPost.Response",
                401: "Common.Error",
                404: "Common.Error",
                422: "Common.Error",
            },
            detail: { summary: "Submit an interactive notification action", tags: ["Notifications"] },
        },
        async ({ params, body, user, status }) => {
            if (!user) return status(401, { error: "Unauthorized" })
            const result = await triggerNotificationAction(
                user.id,
                params.id,
                body.actionId,
                body.payload ?? {},
            )
            if (!result.found || !result.actionState) {
                return status(404, { error: "Notification not found" })
            }
            return { success: true, actionState: result.actionState }
        },
    )
    .get(
        "/push/vapid-public-key",
        {
            public: true,
            response: {
                200: "Notifications.PushVapidPublicKeyGet.Response",
            },
            detail: {
                summary: "Get VAPID public key for Web Push subscription",
                tags: ["Notifications"],
            },
        },
        () => ({
            publicKey: env.VAPID_PUBLIC_KEY || null,
        }),
    )
    .post(
        "/push/subscribe",
        {
            auth: true,
            body: "Notifications.PushSubscribePost.Body",
            response: {
                200: "Notifications.PushSubscribePost.Response",
                401: "Common.Error",
                422: "Common.Error",
            },
            detail: {
                summary: "Register an app-scoped Web Push subscription",
                tags: ["Notifications"],
            },
        },
        async ({ body, headers, user, status }) => {
            if (!user) return status(401, { error: "Unauthorized" })
            const now = new Date()
            const existing = await db.orm.push_subscriptions
                .where({ endpoint: body.endpoint })
                .first()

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
                updatedAt: now,
            })
            return { success: true, id }
        },
    )
    .delete(
        "/push/subscribe",
        {
            auth: true,
            body: "Notifications.PushSubscribeDelete.Body",
            response: {
                200: "Notifications.Success",
                401: "Common.Error",
                422: "Common.Error",
            },
            detail: {
                summary: "Unregister an app-scoped Web Push subscription",
                tags: ["Notifications"],
            },
        },
        async ({ body, user, status }) => {
            if (!user) return status(401, { error: "Unauthorized" })
            const existing = await db.orm.push_subscriptions
                .where({ endpoint: body.endpoint })
                .first()
            if (existing && existing.userId === user.id && existing.appId === body.appId) {
                await db.orm.push_subscriptions.where({ id: existing.id }).deleteFirst()
            }
            return { success: true }
        },
    )
    .get(
        "/preferences",
        {
            auth: true,
            response: {
                200: "Notifications.PreferencesGet.Response",
                401: "Common.Error",
            },
            detail: { summary: "List notification preferences per app", tags: ["Notifications"] },
        },
        async ({ user, status }) => {
            if (!user) return status(401, { error: "Unauthorized" })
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
        },
    )
    .put(
        "/preferences/:appId",
        {
            auth: true,
            params: "Notifications.PreferencesByAppId.Params",
            body: "Notifications.PreferencesByAppIdPut.Body",
            response: {
                200: "Notifications.PreferencesByAppIdPut.Response",
                401: "Common.Error",
                422: "Common.Error",
            },
            detail: { summary: "Update notification preferences for an app", tags: ["Notifications"] },
        },
        async ({ params, body, user, status }) => {
            if (!user) return status(401, { error: "Unauthorized" })
            const rows = await db.orm.notification_preferences
                .where({ userId: user.id, appId: params.appId })
                .all()
            const existing = rows[0]
            const now = new Date()

            if (existing) {
                await db.orm.notification_preferences.where({ id: existing.id }).updateFirst({
                    inAppEnabled: body.inAppEnabled ?? existing.inAppEnabled,
                    toastEnabled: body.toastEnabled ?? existing.toastEnabled,
                    pushEnabled: body.pushEnabled ?? existing.pushEnabled,
                    mutedUntil:
                        body.mutedUntil === undefined
                            ? existing.mutedUntil
                            : body.mutedUntil
                              ? new Date(body.mutedUntil)
                              : null,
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

            return {
                success: true,
                preference: await getAppPreference(user.id, params.appId),
            }
        },
    )
