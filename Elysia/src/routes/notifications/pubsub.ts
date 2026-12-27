import { RedisClient } from "bun"
import { inAotBuild } from "elysia"
import { logger } from "../../libs/logger.ts"

const pubsubLogger = logger.getChild("notifications").getChild("pubsub")
const CHANNEL_PREFIX = "eleuthia:notifications:user:"

export interface NotificationStreamEvent {
    type: "created" | "updated" | "read" | "read_all" | "deleted" | "action_state"
    userId: string
    notification?: Record<string, unknown>
    notificationId?: string
    appId?: string
    actionState?: Record<string, unknown>
}

type Listener = (event: NotificationStreamEvent) => void

const localListeners = new Map<string, Set<Listener>>()
let publisherClient: RedisClient | null = null
let subscriberClient: RedisClient | null = null
const subscribedChannels = new Set<string>()

export function initNotificationPubSub(redisUrl?: string): void {
    if (!redisUrl || inAotBuild() || publisherClient) return
    try {
        publisherClient = new RedisClient(redisUrl)
        subscriberClient = new RedisClient(redisUrl)
    } catch (err) {
        pubsubLogger.warn(
            "Failed to initialize notification Redis PubSub; falling back to local listeners: {err}",
            { err },
        )
        publisherClient = null
        subscriberClient = null
    }
}

function dispatchLocal(userId: string, event: NotificationStreamEvent): void {
    const listeners = localListeners.get(userId)
    if (!listeners) return
    for (const listener of listeners) {
        try {
            listener(event)
        } catch {
            // Ignore individual client write errors
        }
    }
}

export async function publishNotificationEvent(event: NotificationStreamEvent): Promise<void> {
    if (publisherClient) {
        try {
            await publisherClient.publish(
                `${CHANNEL_PREFIX}${event.userId}`,
                JSON.stringify(event),
            )
            return
        } catch (err) {
            pubsubLogger.warn("Redis publish failed; dispatching locally: {err}", { err })
        }
    }
    dispatchLocal(event.userId, event)
}

export async function subscribeUserNotifications(
    userId: string,
    listener: Listener,
): Promise<() => void> {
    let set = localListeners.get(userId)
    if (!set) {
        set = new Set()
        localListeners.set(userId, set)
    }
    set.add(listener)

    const channel = `${CHANNEL_PREFIX}${userId}`
    if (subscriberClient && !subscribedChannels.has(channel)) {
        subscribedChannels.add(channel)
        try {
            await subscriberClient.subscribe(channel, (message: string) => {
                try {
                    const parsed = JSON.parse(message) as NotificationStreamEvent
                    dispatchLocal(userId, parsed)
                } catch {
                    // Ignore malformed event
                }
            })
        } catch (err) {
            subscribedChannels.delete(channel)
            pubsubLogger.warn("Redis subscribe failed for {channel}: {err}", { channel, err })
        }
    }

    return () => {
        const current = localListeners.get(userId)
        if (!current) return
        current.delete(listener)
        if (current.size === 0) {
            localListeners.delete(userId)
            if (subscriberClient && subscribedChannels.has(channel)) {
                subscribedChannels.delete(channel)
                void subscriberClient.unsubscribe(channel).catch(() => {})
            }
        }
    }
}
