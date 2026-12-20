import { Elysia, t } from "elysia"
import {
  APP_DISCOVERY_TTL_SECONDS,
  APP_HEARTBEAT_INTERVAL_MS,
  CACHE_KEY_APP_IDS,
  CACHE_PREFIX_APP,
  HTTP_UNAUTHORIZED,
} from "../../constants"
import { sessionPlugin } from "../../plugins/session"
import { cache } from "../../utils/cache"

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

const registerAppBodySchema = t.Object({
  id: t.String({ minLength: 1 }),
  name: t.String({ minLength: 1 }),
  description: t.Optional(t.String()),
  version: t.Optional(t.String()),
  gradient: t.Optional(t.String()),
  logo: t.Optional(t.String()),
  url: t.String({ minLength: 1 }),
  elysiaUrl: t.Optional(t.String()),
})

export async function registerAppEntry(entry: Omit<RegisteredApp, "lastSeenAt">): Promise<RegisteredApp> {
  const record: RegisteredApp = {
    ...entry,
    lastSeenAt: new Date().toISOString(),
  }
  await cache.set(`${CACHE_PREFIX_APP}${record.id}`, record, APP_DISCOVERY_TTL_SECONDS)

  const existingIds = (await cache.get<string[]>(CACHE_KEY_APP_IDS)) ?? []
  if (!existingIds.includes(record.id)) {
    await cache.set(CACHE_KEY_APP_IDS, [...existingIds, record.id])
  }
  return record
}

let selfAppEntry: Omit<RegisteredApp, "lastSeenAt"> | null = null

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

  if (selfAppEntry && !activeIds.includes(selfAppEntry.id)) {
    const selfRecord = await registerAppEntry(selfAppEntry)
    active.push(selfRecord)
    activeIds.push(selfAppEntry.id)
  } else if (activeIds.length !== ids.length) {
    await cache.set(CACHE_KEY_APP_IDS, activeIds)
  }

  return active.sort((a, b) => a.name.localeCompare(b.name))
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
  .post(
    "/register",
    {
      body: registerAppBodySchema,
      detail: { summary: "Register or heartbeat a running NamelessLiberty app", tags: ["Apps"] },
    },
    async ({ body, session, status }) => {
      if (!session.isService) {
        return status(HTTP_UNAUTHORIZED, { error: "Service secret required" })
      }
      const record = await registerAppEntry(body)
      return { ok: true, app: record }
    }
  )
  .get(
    "/",
    {
      detail: { summary: "List all currently running apps", tags: ["Apps"] },
    },
    async () => {
      const apps = await listActiveApps()
      return { apps }
    }
  )
