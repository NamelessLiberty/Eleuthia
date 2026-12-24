import { mock } from "bun:test"
import { resolve } from "node:path"

// Ensure build/test env vars are set before any app module is imported.
Bun.env.ELYSIA_BUILD = "1"
Bun.env.ENCRYPTION_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
Bun.env.INTERNAL_SERVICE_SECRET = "test-internal-service-secret"
Bun.env.OIDC_ISSUER = "https://auth.example.com"
Bun.env.APP_URL = "http://localhost:3000"
Bun.env.ELEUTHIA_URL = "http://localhost:3001"
Bun.env.RATE_LIMIT_SECRET = "test-rate-limit-secret"
Bun.env.S3_ACCESS_KEY = "test-s3-key"
Bun.env.S3_SECRET_KEY = "test-s3-secret"
Bun.env.S3_REGION = "us-east-1"
Bun.env.S3_URL = "http://127.0.0.1:9000"

type Row = Record<string, unknown> & { id: string }

function matchesFilter(row: Row, filter: Record<string, unknown>): boolean {
  for (const [key, value] of Object.entries(filter)) {
    if (row[key] !== value) return false
  }
  return true
}

function cloneRow<T extends Row>(row: T): T {
  const copy: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(row)) {
    if (v instanceof Date) {
      copy[k] = new Date(v.getTime())
    } else if (Array.isArray(v)) {
      copy[k] = [...v]
    } else if (v && typeof v === "object") {
      copy[k] = { ...(v as Record<string, unknown>) }
    } else {
      copy[k] = v
    }
  }
  return copy as T
}

function createCollectionStore(collectionName: string) {
  const rows: Row[] = []

  function applyDefaults(data: Record<string, unknown>): Row {
    const now = new Date()
    const base: Record<string, unknown> = { ...data }
    if (base.createdAt === undefined && collectionName !== "config") {
      base.createdAt = now
    }
    if (
      base.updatedAt === undefined &&
      (collectionName === "config" ||
        collectionName === "users" ||
        collectionName === "oauth_clients" ||
        collectionName === "oauth_consents" ||
        collectionName === "bookmarks" ||
        collectionName === "roles")
    ) {
      base.updatedAt = now
    }
    if (base.lastActiveAt === undefined && collectionName === "sessions") {
      base.lastActiveAt = now
    }
    if (collectionName === "users") {
      const nullableUserFields = [
        "email",
        "passwordChangedAt",
        "totpSecret",
        "displayName",
        "pronouns",
        "status",
        "nameFont",
        "nameEffect",
        "aboutMe",
        "avatarUrl",
        "avatarFrame",
        "bannerUrl",
        "bannerFrame",
        "nameplate",
        "accentColor",
        "externalLinks",
        "birthday",
        "country",
        "region",
        "timezone",
        "website",
      ]
      for (const field of nullableUserFields) {
        if (base[field] === undefined) base[field] = null
      }
    }
    return cloneRow(base as Row)
  }

  return {
    _rows: rows,
    async all() {
      return rows.map((r) => cloneRow(r))
    },
    async create(data: Record<string, unknown>) {
      const row = applyDefaults(data)
      rows.push(row)
      return cloneRow(row)
    },
    where(filter: Record<string, unknown>) {
      return {
        async first() {
          const found = rows.find((r) => matchesFilter(r, filter))
          return found ? cloneRow(found) : null
        },
        async all() {
          return rows.filter((r) => matchesFilter(r, filter)).map((r) => cloneRow(r))
        },
        async updateFirst(data: Record<string, unknown>) {
          const idx = rows.findIndex((r) => matchesFilter(r, filter))
          if (idx === -1) return null
          const updated = cloneRow({ ...rows[idx], ...data } as Row)
          rows[idx] = updated
          return cloneRow(updated)
        },
        async deleteFirst() {
          const idx = rows.findIndex((r) => matchesFilter(r, filter))
          if (idx === -1) return null
          const [removed] = rows.splice(idx, 1)
          return removed ? cloneRow(removed) : null
        },
        async upsert(opts: { create: Record<string, unknown>; update: Record<string, unknown> }) {
          const idx = rows.findIndex((r) => matchesFilter(r, filter))
          if (idx === -1) {
            const created = applyDefaults(opts.create)
            rows.push(created)
            return cloneRow(created)
          }
          const updated = cloneRow({ ...rows[idx], ...opts.update } as Row)
          rows[idx] = updated
          return cloneRow(updated)
        },
      }
    },
  }
}

export const simulatedStores = {
  config: createCollectionStore("config"),
  users: createCollectionStore("users"),
  sessions: createCollectionStore("sessions"),
  api_keys: createCollectionStore("api_keys"),
  passkeys: createCollectionStore("passkeys"),
  oauth_accounts: createCollectionStore("oauth_accounts"),
  oauth_clients: createCollectionStore("oauth_clients"),
  oauth_authorization_codes: createCollectionStore("oauth_authorization_codes"),
  oauth_access_tokens: createCollectionStore("oauth_access_tokens"),
  oauth_refresh_tokens: createCollectionStore("oauth_refresh_tokens"),
  oauth_consents: createCollectionStore("oauth_consents"),
  quick_connect: createCollectionStore("quick_connect"),
  email_mfa_challenges: createCollectionStore("email_mfa_challenges"),
  bookmarks: createCollectionStore("bookmarks"),
  roles: createCollectionStore("roles"),
  user_roles: createCollectionStore("user_roles"),
}

// Mock the Mongo ORM module so no live MongoDB connection is ever attempted.
mock.module("../../src/prisma/db", () => ({
  contract: {},
  db: {
    orm: simulatedStores,
  },
}))

// Simulated in-memory S3 bucket for /profile/assets routes.
export const simulatedS3Bucket = new Map<string, { data: Uint8Array; type: string }>()
export let simulateS3WriteError = false
export function setSimulateS3WriteError(enabled: boolean): void {
  simulateS3WriteError = enabled
}

const { S3Client } = await import("bun")

S3Client.prototype.write = async function (
  key: string,
  data: Blob | ArrayBuffer | ArrayBufferView | string,
  options?: { type?: string }
) {
  if (simulateS3WriteError) {
    throw new Error("Simulated S3 write failure")
  }
  let bytes: Uint8Array
  if (data instanceof Blob) {
    bytes = new Uint8Array(await data.arrayBuffer())
  } else if (typeof data === "string") {
    bytes = new TextEncoder().encode(data)
  } else if (data instanceof ArrayBuffer) {
    bytes = new Uint8Array(data)
  } else {
    bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
  }
  simulatedS3Bucket.set(key, {
    data: bytes,
    type: options?.type || (data instanceof Blob ? data.type : "") || "application/octet-stream",
  })
  return bytes.byteLength
} as unknown as typeof S3Client.prototype.write

S3Client.prototype.delete = async function (key: string) {
  simulatedS3Bucket.delete(key)
} as unknown as typeof S3Client.prototype.delete

S3Client.prototype.file = function (key: string) {
  return {
    async exists() {
      return simulatedS3Bucket.has(key)
    },
    async stat() {
      const entry = simulatedS3Bucket.get(key)
      if (!entry) throw new Error("Not found")
      return {
        size: entry.data.byteLength,
        type: entry.type,
        etag: "simulated-etag",
        lastModified: new Date(),
      }
    },
    stream() {
      const entry = simulatedS3Bucket.get(key)
      return new ReadableStream({
        start(controller) {
          if (entry) controller.enqueue(entry.data)
          controller.close()
        },
      })
    },
  } as unknown as ReturnType<typeof S3Client.prototype.file>
}

export const { app } = await import("../../src/app")
export const { cache } = await import("../../src/utils/cache")
export const { configManager } = await import("../../src/routes/config")

export const TEST_USERS = {
  iris: {
    username: "Iris",
    email: "iris@test.local",
    password: "IrisPass12!word",
  },
  yuuki: {
    username: "Yuuki",
    email: "yuuki@test.local",
    password: "YuukiPass34!word",
  },
} as const

export const NEXT_PUBLIC_DIR = resolve(import.meta.dir, "../../../Next/public")

export async function loadPublicImage(filename: string, mimeType = "image/png"): Promise<File> {
  const filePath = resolve(NEXT_PUBLIC_DIR, filename)
  const buf = await Bun.file(filePath).arrayBuffer()
  return new File([buf], filename, { type: mimeType })
}

export async function resetSimulatedEnv(): Promise<void> {
  for (const store of Object.values(simulatedStores)) {
    store._rows.length = 0
  }
  simulatedS3Bucket.clear()
  simulateS3WriteError = false
  cache.clearMemory()
  await configManager.refresh()
}

let requestIpCounter = 1

export async function apiRequest(
  path: string,
  options: {
    method?: string
    body?: unknown
    headers?: Record<string, string>
    token?: string
    cookie?: string
    serviceSecret?: boolean
  } = {}
): Promise<Response> {
  const headers = new Headers(options.headers)
  if (!headers.has("x-forwarded-for")) {
    const idx = requestIpCounter++
    headers.set("x-forwarded-for", `10.${Math.floor(idx / 65025) % 256}.${Math.floor(idx / 255) % 256}.${(idx % 254) + 1}`)
  }
  if (options.token) {
    headers.set("authorization", `Bearer ${options.token}`)
  }
  if (options.cookie) {
    headers.set("cookie", options.cookie)
  }
  if (options.serviceSecret ?? (path === "/auth/register" || path === "/auth/login")) {
    headers.set("x-service-secret", Bun.env.INTERNAL_SERVICE_SECRET!)
  }

  let bodyInit: BodyInit | undefined
  if (options.body instanceof FormData) {
    bodyInit = options.body
  } else if (options.body !== undefined) {
    if (!headers.has("content-type")) {
      headers.set("content-type", "application/json")
    }
    bodyInit = typeof options.body === "string" ? options.body : JSON.stringify(options.body)
  }

  return app.handle(
    new Request(`http://localhost${path}`, {
      method: options.method ?? "GET",
      headers,
      body: bodyInit,
    })
  )
}

export interface RegisteredUserSession {
  accessToken: string
  refreshToken: string
  expiresAt: string
  user: {
    id: string
    username: string
    email: string | null
    totpEnabled: boolean
    emailMfaEnabled: boolean
  }
  cookies: string[]
}

export async function registerUserForTest(user: {
  username: string
  email: string
  password: string
}): Promise<RegisteredUserSession> {
  const res = await apiRequest("/auth/register", {
    method: "POST",
    body: user,
  })
  if (res.status !== 201) {
    throw new Error(`Failed to register ${user.username}: ${res.status} ${await res.text()}`)
  }
  const data = (await res.json()) as Omit<RegisteredUserSession, "cookies">
  const cookies = res.headers.getSetCookie ? res.headers.getSetCookie() : []
  return { ...data, cookies }
}
