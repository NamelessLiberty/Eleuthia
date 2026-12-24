import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"

const rootDir = resolve(import.meta.dir, "..")
const envFilePath = resolve(rootDir, ".env.eleuthia")
const configPath = resolve(rootDir, "eleuthia.json")

function loadDotEnv(filePath: string): Record<string, string> {
  if (!existsSync(filePath)) return {}
  const parsed: Record<string, string> = {}
  for (const rawLine of readFileSync(filePath, "utf-8").split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith("#")) continue
    const eqIdx = line.indexOf("=")
    if (eqIdx <= 0) continue
    const key = line.slice(0, eqIdx).trim()
    let val = line.slice(eqIdx + 1).trim()
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1)
    }
    parsed[key] = val
  }
  return parsed
}

const identifier = process.argv[2]?.trim()
if (!identifier) {
  console.error("Usage: bun run grant-admin <username-or-email>")
  process.exit(1)
}

const envVars = { ...loadDotEnv(envFilePath), ...Bun.env }
const secret = envVars.INTERNAL_SERVICE_SECRET
if (!secret) {
  console.error("Missing INTERNAL_SERVICE_SECRET in .env.eleuthia or environment")
  process.exit(1)
}

const config = JSON.parse(readFileSync(configPath, "utf-8")) as { elysia?: { port?: number } }
const baseUrl = (envVars.ELEUTHIA_URL || `http://localhost:${config.elysia?.port ?? 11005}`).replace(/\/$/, "")

const headers = {
  "x-service-secret": secret,
  "content-type": "application/json",
}

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: { ...headers, ...(init.headers as Record<string, string> | undefined) },
  })
  if (!res.ok) {
    const body = await res.text().catch(() => "")
    throw new Error(`${init.method ?? "GET"} ${path} failed (${res.status}): ${body}`)
  }
  return (await res.json()) as T
}

interface Role {
  id: string
  appId: string | null
  name: string
}

interface AdminUser {
  id: string
  username: string
  email: string | null
}

// 1. Get or create the shared global "admin" role
const { roles } = await api<{ roles: Role[] }>("/eleuthia/roles?appId=global")
let adminRole = roles.find((r) => r.appId === null && r.name.toLowerCase() === "admin")

if (!adminRole) {
  const created = await api<{ role: Role }>("/eleuthia/roles", {
    method: "POST",
    body: JSON.stringify({
      name: "admin",
      description: "Global administrator",
      permissions: ["*"],
    }),
  })
  adminRole = created.role
  console.log(`Created global "admin" role (${adminRole.id})`)
} else {
  console.log(`Found existing global "admin" role (${adminRole.id})`)
}

// 2. Find user by exact username or email (case-insensitive)
const { users } = await api<{ users: AdminUser[] }>(
  `/eleuthia/admin/users?search=${encodeURIComponent(identifier)}`
)
const needle = identifier.toLowerCase()
const user = users.find(
  (u) => u.username.toLowerCase() === needle || (u.email?.toLowerCase() ?? "") === needle
)

if (!user) {
  console.error(`User "${identifier}" not found`)
  process.exit(1)
}

// 3. Assign the admin role
const result = await api<{ created: boolean }>(`/eleuthia/roles/users/${encodeURIComponent(user.id)}`, {
  method: "POST",
  body: JSON.stringify({ roleId: adminRole.id }),
})

if (result.created) {
  console.log(`Granted global "admin" role to @${user.username} (${user.id})`)
} else {
  console.log(`@${user.username} already has the global "admin" role`)
}
console.log("Refresh Eleuthia in your browser to see /admin/users and /admin/roles.")
