import { decryptAtRest, encryptAtRest, generateHexId } from "@namelessliberty/shared/auth"
import { env } from "../../env.ts"
import { discovery } from "../../libs/discovery.ts"
import { logger } from "../../libs/logger.ts"
import { db } from "../../libs/prisma/db.ts"
import { publishNotificationEvent } from "./pubsub.ts"
import { dispatchWebPush } from "./web-push.ts"

const notifLogger = logger.getChild("notifications")
const DEFAULT_LIMIT = 50
const MAX_LIMIT = 100

export type NotificationPriority = "none" | "low" | "medium" | "high" | "ultra"

export interface SerializedNotification {
    id: string
    userId: string
    appId: string
    tag: string | null
    title: string
    body: string | null
    icon: string | null
    image: string | null
    link: string | null
    priority: NotificationPriority
    blocks: unknown[] | null
    actionState: Record<string, unknown> | null
    callbackAction: string | null
    callbackPath: string | null
    read: boolean
    readAt: string | null
    expiresAt: string | null
    createdAt: string
    updatedAt: string
}

function encryptionKey(): string {
    return env.ENCRYPTION_KEY ?? "0".repeat(64)
}

function tryDecryptField(val: string | null | undefined): string | null {
    if (!val) return null
    try {
        return decryptAtRest(val, encryptionKey())
    } catch {
        return val
    }
}

function maybeEncryptField(val: string | undefined): string | null {
    if (!val) return null
    return encryptAtRest(val, encryptionKey())
}

function normalizePriority(priority: string | undefined): NotificationPriority {
    if (
        priority === "low" ||
        priority === "medium" ||
        priority === "high" ||
        priority === "ultra"
    ) {
        return priority
    }
    return "none"
}

export function serializeNotification(row: {
    id: string
    userId: string
    appId: string
    tag: string | null
    title: string
    body: string | null
    icon: string | null
    image: string | null
    link: string | null
    priority: string
    blocks: unknown
    actionState: unknown
    callbackAction: string | null
    callbackPath: string | null
    read: boolean
    readAt: Date | null
    expiresAt: Date | null
    createdAt: Date
    updatedAt: Date
}): SerializedNotification {
    return {
        id: row.id,
        userId: row.userId,
        appId: row.appId,
        tag: row.tag,
        title: tryDecryptField(row.title) ?? row.title,
        body: tryDecryptField(row.body),
        icon: tryDecryptField(row.icon),
        image: tryDecryptField(row.image),
        link: tryDecryptField(row.link),
        priority: normalizePriority(row.priority),
        blocks: Array.isArray(row.blocks) ? (row.blocks as unknown[]) : null,
        actionState: (row.actionState as Record<string, unknown>) ?? null,
        callbackAction: row.callbackAction,
        callbackPath: row.callbackPath,
        read: row.read,
        readAt: row.readAt ? row.readAt.toISOString() : null,
        expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
    }
}

export async function listUserNotifications(
    userId: string,
    filters: { appId?: string; unreadOnly?: string; priority?: string; limit?: number },
): Promise<{ notifications: SerializedNotification[]; unreadCount: number }> {
    const allRows = await db.orm.notifications.where({ userId }).all()
    const nowMs = Date.now()
    const activeRows = allRows.filter((r) => !r.expiresAt || r.expiresAt.getTime() > nowMs)
    const unreadCount = activeRows.filter((r) => !r.read).length

    let filtered = activeRows
    if (filters.appId && filters.appId !== "all") {
        filtered = filtered.filter((r) => r.appId === filters.appId)
    }
    if (filters.unreadOnly === "true" || filters.unreadOnly === "1") {
        filtered = filtered.filter((r) => !r.read)
    }
    if (filters.priority) {
        filtered = filtered.filter((r) => r.priority === filters.priority)
    }

    filtered.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    const limit =
        typeof filters.limit === "number" && Number.isFinite(filters.limit) && filters.limit > 0
            ? Math.min(filters.limit, MAX_LIMIT)
            : DEFAULT_LIMIT

    return {
        notifications: filtered.slice(0, limit).map(serializeNotification),
        unreadCount,
    }
}

export async function getAppPreference(userId: string, appId: string) {
    const rows = await db.orm.notification_preferences.where({ userId, appId }).all()
    const existing = rows[0]
    if (existing) {
        return {
            appId,
            inAppEnabled: existing.inAppEnabled,
            toastEnabled: existing.toastEnabled,
            pushEnabled: existing.pushEnabled,
            mutedUntil: existing.mutedUntil ? existing.mutedUntil.toISOString() : null,
        }
    }
    return {
        appId,
        inAppEnabled: true,
        toastEnabled: true,
        pushEnabled: false,
        mutedUntil: null as string | null,
    }
}

export async function sendOrUpsertNotification(input: {
    userId: string
    appId: string
    tag?: string
    title: string
    body?: string
    icon?: string
    image?: string
    link?: string
    priority?: NotificationPriority
    blocks?: unknown[]
    callbackAction?: string
    callbackPath?: string
    expiresAt?: string
}): Promise<SerializedNotification> {
    const now = new Date()
    const priority = normalizePriority(input.priority)
    const storedTitle = encryptAtRest(input.title, encryptionKey())
    const storedBody = maybeEncryptField(input.body)
    const storedIcon = maybeEncryptField(input.icon)
    const storedImage = maybeEncryptField(input.image)
    const storedLink = maybeEncryptField(input.link)
    const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null

    let existingId: string | null = null
    if (input.tag) {
        const byApp = await db.orm.notifications
            .where({ userId: input.userId, appId: input.appId })
            .all()
        const match = byApp.find((n) => n.tag === input.tag)
        if (match) existingId = match.id
    }

    let savedRow
    let eventType: "created" | "updated" = "created"

    if (existingId) {
        eventType = "updated"
        await db.orm.notifications.where({ id: existingId }).updateFirst({
            title: storedTitle,
            body: storedBody,
            icon: storedIcon,
            image: storedImage,
            link: storedLink,
            priority,
            blocks: (input.blocks as never) ?? null,
            callbackAction: input.callbackAction ?? null,
            callbackPath: input.callbackPath ?? null,
            read: false,
            readAt: null,
            expiresAt,
            updatedAt: now,
        })
        const reloaded = await db.orm.notifications.where({ id: existingId }).first()
        savedRow = reloaded!
    } else {
        savedRow = await db.orm.notifications.create({
            id: generateHexId(),
            userId: input.userId,
            appId: input.appId,
            tag: input.tag ?? null,
            title: storedTitle,
            body: storedBody,
            icon: storedIcon,
            image: storedImage,
            link: storedLink,
            priority,
            blocks: (input.blocks as never) ?? null,
            actionState: null,
            callbackAction: input.callbackAction ?? null,
            callbackPath: input.callbackPath ?? null,
            read: false,
            readAt: null,
            expiresAt,
            updatedAt: now,
        })
    }

    const serialized = serializeNotification(savedRow)
    const pref = await getAppPreference(input.userId, input.appId)
    const isMuted = pref.mutedUntil ? new Date(pref.mutedUntil).getTime() > Date.now() : false

    if (pref.inAppEnabled && !isMuted) {
        await publishNotificationEvent({
            type: eventType,
            userId: input.userId,
            notification: serialized as unknown as Record<string, unknown>,
        })
    }

    if (pref.pushEnabled && !isMuted) {
        const subs = await db.orm.push_subscriptions
            .where({ userId: input.userId, appId: input.appId })
            .all()

        if (subs.length > 0) {
            const pushActions = Array.isArray(input.blocks)
                ? input.blocks
                      .filter(
                          (
                              b,
                          ): b is {
                              type: string
                              label?: string
                              confirmLabel?: string
                              confirmActionId?: string
                              actionId?: string
                          } => typeof b === "object" && b !== null && "type" in b,
                      )
                      .flatMap((b) => {
                          if (b.type === "actionConfirm" && b.confirmActionId) {
                              return [{ action: b.confirmActionId, title: b.confirmLabel ?? "Confirm" }]
                          }
                          if (b.type === "actionButton" && b.actionId && b.label) {
                              return [{ action: b.actionId, title: b.label }]
                          }
                          return []
                      })
                      .slice(0, 2)
                : []

            void dispatchWebPush(
                subs,
                {
                    notificationId: serialized.id,
                    appId: input.appId,
                    title: input.title,
                    body: input.body,
                    icon: input.icon,
                    image: input.image,
                    link: input.link,
                    tag: input.tag,
                    renotify: eventType === "created",
                    priority,
                    actions: pushActions,
                },
                async (subId) => {
                    await db.orm.push_subscriptions.where({ id: subId }).deleteFirst()
                },
            )
        }
    }

    return serialized
}

export async function triggerNotificationAction(
    userId: string,
    notificationId: string,
    actionId: string,
    payload: Record<string, unknown>,
): Promise<{ found: boolean; actionState?: Record<string, unknown> }> {
    const row = await db.orm.notifications.where({ id: notificationId }).first()
    if (!row || row.userId !== userId) {
        return { found: false }
    }

    const actionState: Record<string, unknown> = {
        actionId,
        payload,
        actedAt: new Date().toISOString(),
        status: "submitted",
    }

    await db.orm.notifications.where({ id: notificationId }).updateFirst({
        actionState: actionState as never,
        read: true,
        readAt: row.readAt ?? new Date(),
        updatedAt: new Date(),
    })

    await publishNotificationEvent({
        type: "action_state",
        userId,
        notificationId,
        actionState,
    })

    if (row.callbackAction || row.callbackPath) {
        const path = row.callbackPath ?? "/notifications/action"
        const normalizedPath = path.startsWith("/") ? path : `/${path}`
        void discovery.appClient
            .fetch(row.appId, normalizedPath, {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({
                    notificationId: row.id,
                    userId,
                    actionId,
                    tag: row.tag,
                    payload,
                }),
            })
            .catch((err) => {
                notifLogger.warn(
                    "Fire-and-forget notification callback to {appId}{path} failed: {err}",
                    { appId: row.appId, path: normalizedPath, err },
                )
            })
    }

    return { found: true, actionState }
}
