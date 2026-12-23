import { Elysia } from "elysia"
import { getLogger } from "@logtape/logtape"
import {
  APP_DISCOVERY_TTL_SECONDS,
  APP_HEARTBEAT_INTERVAL_MS,
  CACHE_KEY_APP_IDS,
  CACHE_PREFIX_APP,
} from "../../constants"
import { env } from "../../env/env"
import { sessionPlugin } from "../../plugins/session"
import { cache } from "../../utils/cache"
import { timingSafeEqual } from "../../utils/crypto"

const logger = getLogger(["eleuthia", "apps"])
const INSTANCE_TTL_SECONDS = 120
const INSTANCE_SET_PREFIX = "eleuthia:app:instances:"
const INSTANCE_KEY_PREFIX = "eleuthia:app:instance:"

export interface RegisteredApp {
  id: string
  name: string
  description?: string
  version?: string
  gradient?: string
  logo?: string
  url: string
  elysiaUrl?: string
  lastSeenAt: string
}

let selfAppEntry: Omit<RegisteredApp, "lastSeenAt"> | null = null

interface ConnectedAppWs {
  appId: string
  instanceId: string
  send: (msg: string) => void
}

const connectedAppSockets = new Map<string, ConnectedAppWs>()

export async function registerAppEntry(
  entry: Omit<RegisteredApp, "lastSeenAt">,
  instanceId?: string
): Promise<RegisteredApp> {
  const record: RegisteredApp = {
    ...entry,
    lastSeenAt: new Date().toISOString(),
  }
  const appId = record.id.toLowerCase()
  await cache.set(`${CACHE_PREFIX_APP}${appId}`, record, instanceId ? INSTANCE_TTL_SECONDS : APP_DISCOVERY_TTL_SECONDS)

  if (instanceId) {
    await cache.set(`${INSTANCE_KEY_PREFIX}${appId}:${instanceId}`, true, INSTANCE_TTL_SECONDS)
    await cache.sadd(`${INSTANCE_SET_PREFIX}${appId}`, instanceId)
  }

  const existingIds = (await cache.get<string[]>(CACHE_KEY_APP_IDS)) ?? []
  if (!existingIds.includes(appId)) {
    await cache.set(CACHE_KEY_APP_IDS, [...existingIds, appId])
  }
  return record
}

export async function refreshAppInstance(appIdRaw: string, instanceId: string): Promise<void> {
  const appId = appIdRaw.toLowerCase()
  await cache.set(`${INSTANCE_KEY_PREFIX}${appId}:${instanceId}`, true, INSTANCE_TTL_SECONDS)
  const app = await cache.get<RegisteredApp>(`${CACHE_PREFIX_APP}${appId}`)
  if (app) {
    app.lastSeenAt = new Date().toISOString()
    await cache.set(`${CACHE_PREFIX_APP}${appId}`, app, INSTANCE_TTL_SECONDS)
  }
}

export async function unregisterAppInstance(appIdRaw: string, instanceId: string): Promise<boolean> {
  const appId = appIdRaw.toLowerCase()
  await cache.del(`${INSTANCE_KEY_PREFIX}${appId}:${instanceId}`)
  await cache.srem(`${INSTANCE_SET_PREFIX}${appId}`, instanceId)

  const members = await cache.smembers(`${INSTANCE_SET_PREFIX}${appId}`)
  for (const member of members) {
    const alive = await cache.get<boolean>(`${INSTANCE_KEY_PREFIX}${appId}:${member}`)
    if (alive) {
      return false
    }
    await cache.srem(`${INSTANCE_SET_PREFIX}${appId}`, member)
  }

  if (selfAppEntry?.id.toLowerCase() === appId) {
    return false
  }

  await cache.del(`${CACHE_PREFIX_APP}${appId}`)
  const existingIds = (await cache.get<string[]>(CACHE_KEY_APP_IDS)) ?? []
  await cache.set(
    CACHE_KEY_APP_IDS,
    existingIds.filter((id) => id !== appId)
  )
  return true
}

export async function listActiveApps(): Promise<RegisteredApp[]> {
  const ids = (await cache.get<string[]>(CACHE_KEY_APP_IDS)) ?? []
  const active: RegisteredApp[] = []
  const activeIds: string[] = []

  for (const id of ids) {
    const entry = await cache.get<RegisteredApp>(`${CACHE_PREFIX_APP}${id}`)
    if (entry) {
      active.push(entry)
      activeIds.push(id)
    }
  }

  if (selfAppEntry && !activeIds.includes(selfAppEntry.id.toLowerCase())) {
    const selfRecord = await registerAppEntry(selfAppEntry)
    active.push(selfRecord)
    activeIds.push(selfAppEntry.id.toLowerCase())
  } else if (activeIds.length !== ids.length) {
    await cache.set(CACHE_KEY_APP_IDS, activeIds)
  }

  return active.sort((a, b) => a.name.localeCompare(b.name))
}

async function broadcastAppsUpdate(): Promise<void> {
  if (connectedAppSockets.size === 0) return
  const apps = await listActiveApps()
  const payload = JSON.stringify({ type: "apps", apps })
  for (const client of connectedAppSockets.values()) {
    try {
      client.send(payload)
    } catch {
      // Ignore closed socket
    }
  }
}

export function startSelfAppHeartbeat(selfApp: Omit<RegisteredApp, "lastSeenAt">): void {
  selfAppEntry = selfApp
  if (Bun.env.ELYSIA_BUILD === "1") return

  const beat = () => {
    void registerAppEntry(selfApp).catch(() => {
      // Ignore transient cache errors during startup
    })
  }
  beat()
  setInterval(beat, APP_HEARTBEAT_INTERVAL_MS)
}

export const appDiscoveryRoutes = new Elysia({ name: "eleuthia-app-discovery", prefix: "/apps" })
  .use(sessionPlugin)
  .ws("/ws", {
    detail: { summary: "WebSocket channel for cluster-safe app discovery", tags: ["Apps"] },
    open(ws) {
      const secret = ws.data.headers?.["x-service-secret"] ?? ws.data.request?.headers.get("x-service-secret") ?? ""
      if (secret && !timingSafeEqual(secret, env.INTERNAL_SERVICE_SECRET)) {
        ws.close(1008, "Unauthorized")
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

      if (msg.type === "register" && typeof msg.instanceId === "string" && typeof msg.app === "object" && msg.app !== null) {
        const headerSecret = ws.data.headers?.["x-service-secret"] ?? ws.data.request?.headers.get("x-service-secret") ?? ""
        const msgSecret = typeof msg.secret === "string" ? msg.secret : ""
        const secret = headerSecret || msgSecret
        if (!secret || !timingSafeEqual(secret, env.INTERNAL_SERVICE_SECRET)) {
          ws.close(1008, "Unauthorized")
          return
        }
        const app = msg.app as Omit<RegisteredApp, "lastSeenAt">
        if (!app.id || !app.name || !app.url) return
        const appId = app.id.toLowerCase()
        await registerAppEntry(app, msg.instanceId)
        connectedAppSockets.set(ws.id, {
          appId,
          instanceId: msg.instanceId,
          send: (payload) => ws.send(payload),
        })
        logger.info("App instance registered via WS: {appId} ({instanceId})", { appId, instanceId: msg.instanceId })
        await broadcastAppsUpdate()
        return
      }

      if (msg.type === "ping") {
        const existing = connectedAppSockets.get(ws.id)
        if (existing) {
          await refreshAppInstance(existing.appId, existing.instanceId)
        }
        ws.send(JSON.stringify({ type: "pong" }))
      }
    },
    async close(ws) {
      const existing = connectedAppSockets.get(ws.id)
      if (!existing) return
      connectedAppSockets.delete(ws.id)
      const wentOffline = await unregisterAppInstance(existing.appId, existing.instanceId)
      logger.info("App instance disconnected: {appId} ({instanceId}, offline={wentOffline})", {
        appId: existing.appId,
        instanceId: existing.instanceId,
        wentOffline,
      })
      if (wentOffline) {
        await broadcastAppsUpdate()
      }
    },
  })
  .get(
    "/",
    {
      detail: { summary: "List all currently running apps", tags: ["Apps"] },
    },
    async () => {
      const apps = await listActiveApps()
      return { apps, isDev: env.BUN_ENV === "development" }
    }
  )
