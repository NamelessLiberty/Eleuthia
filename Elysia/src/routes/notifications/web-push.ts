import * as webpush from "web-push"
import { env } from "../../env.ts"
import { logger } from "../../libs/logger.ts"

const pushLogger = logger.getChild("web-push")
const HTTP_NOT_FOUND = 404
const HTTP_GONE = 410

let vapidConfigured = false

function ensureVapidConfigured(): boolean {
    if (vapidConfigured) return true
    if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) {
        return false
    }
    webpush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY)
    vapidConfigured = true
    return true
}

export interface WebPushTarget {
    id: string
    endpoint: string
    p256dh: string
    auth: string
}

export interface WebPushPayload {
    notificationId: string
    appId: string
    title: string
    body?: string
    icon?: string
    image?: string
    link?: string
    tag?: string
    renotify?: boolean
    encrypted?: boolean
    priority?: string
    actions?: Array<{ action: string; title: string }>
}

export async function dispatchWebPush(
    targets: WebPushTarget[],
    payload: WebPushPayload,
    onGone: (subscriptionId: string) => Promise<void>,
): Promise<void> {
    if (targets.length === 0) return
    if (!ensureVapidConfigured()) {
        pushLogger.warn("VAPID keys are not configured; skipping Web Push dispatch")
        return
    }

    const serialized = JSON.stringify(payload)
    await Promise.allSettled(
        targets.map(async (sub) => {
            try {
                await webpush.sendNotification(
                    {
                        endpoint: sub.endpoint,
                        keys: { p256dh: sub.p256dh, auth: sub.auth },
                    },
                    serialized,
                    { TTL: 86_400 },
                )
            } catch (err: unknown) {
                const statusCode =
                    typeof err === "object" && err !== null && "statusCode" in err
                        ? Number((err as { statusCode?: unknown }).statusCode)
                        : 0
                if (statusCode === HTTP_NOT_FOUND || statusCode === HTTP_GONE) {
                    await onGone(sub.id)
                    return
                }
                pushLogger.warn("Web Push delivery failed for subscription {id}: {err}", {
                    id: sub.id,
                    err,
                })
            }
        }),
    )
}
