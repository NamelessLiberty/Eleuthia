import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { createInterface } from "node:readline/promises"
import { stdin as input, stdout as output } from "node:process"
import { buildSignedPeerHeaders } from "../../packages/shared/src/discovery/auth.ts"

const rootDir = resolve(import.meta.dir, "..")
const envFilePath = resolve(rootDir, "Elysia", ".env")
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

function printUsage(): void {
  console.log(
    [
      "Usage:",
      "  bun run grant-role                                  Interactive mode",
      "  bun run grant-role --list                           List active apps and their roles",
      "  bun run grant-role <username-or-email>              Pick a role interactively for the user",
      "  bun run grant-role <username-or-email> <role-spec>  Grant a specific role directly",
      "",
      "Role spec formats:",
      "  <appId>:<roleName>   e.g. eleuthia:admin, minerva:editor, global:admin",
      "  <roleName>           e.g. admin (must be unique among active apps + global)",
      "  <roleId>             exact role ID",
    ].join("\n"),
  )
}

const args = process.argv.slice(2)
if (args.includes("-h") || args.includes("--help")) {
  printUsage()
  process.exit(0)
}

const listOnly = args.includes("--list") || args.includes("-l")
const positional = args.filter((a) => !a.startsWith("-"))

const envVars = { ...loadDotEnv(envFilePath), ...Bun.env }
const rawSecret = envVars.INTERNAL_SERVICE_SECRET
if (!rawSecret) {
  console.error("Missing INTERNAL_SERVICE_SECRET in Elysia/.env or environment")
  process.exit(1)
}
const secret: string = rawSecret

const config = JSON.parse(readFileSync(configPath, "utf-8")) as { elysia?: { port?: number } }
const baseUrl = (envVars.ELYSIA_URL || `http://localhost:${config.elysia?.port ?? 11000}`).replace(/\/$/, "")

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? "GET").toUpperCase()
  const peerHeaders = buildSignedPeerHeaders({
    method,
    pathAndQuery: path,
    sourceApp: "eleuthia-cli",
    sourceInstance: "grant-role-script",
    mode: "direct",
    hop: 0,
    secret,
  })
  const headers: Record<string, string> = {
    ...peerHeaders,
    ...(init.body ? { "content-type": "application/json" } : {}),
    ...(init.headers as Record<string, string> | undefined),
  }

  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    method,
    headers,
  })
  if (!res.ok) {
    const body = await res.text().catch(() => "")
    throw new Error(`${method} ${path} failed (${res.status}): ${body}`)
  }
  return (await res.json()) as T
}

interface PublicApp {
  id: string
  name: string
}

interface Role {
  id: string
  appId: string | null
  name: string
  description: string | null
  permissions: string[]
}

interface AdminUser {
  id: string
  username: string
  email: string | null
  roles: Role[]
}

function formatScope(appId: string | null, appNames: Map<string, string>): string {
  if (!appId) return "global"
  const name = appNames.get(appId.toLowerCase())
  return name && name.toLowerCase() !== appId.toLowerCase() ? `${appId} (${name})` : appId
}

function formatRoleLabel(role: Role): string {
  return `${role.appId ?? "global"}:${role.name}`
}

async function fetchActiveAppsAndRoles() {
  const [{ apps }, { roles }] = await Promise.all([
    api<{ apps: PublicApp[] }>("/apps"),
    api<{ roles: Role[] }>("/roles"),
  ])

  const activeAppIds = new Set(apps.map((a) => a.id.toLowerCase()))
  const appNames = new Map(apps.map((a) => [a.id.toLowerCase(), a.name]))

  const availableRoles = roles.filter(
    (r) => r.appId === null || activeAppIds.has(r.appId.toLowerCase()),
  )

  return { apps, appNames, availableRoles }
}

function printAvailableRoles(
  apps: PublicApp[],
  appNames: Map<string, string>,
  roles: Role[],
): void {
  if (apps.length === 0) {
    console.log("Active apps: none")
  } else {
    console.log(`Active apps (${apps.length}): ${apps.map((a) => a.id).join(", ")}`)
  }
  console.log("")

  if (roles.length === 0) {
    console.log("No roles available for global or currently active apps.")
    return
  }

  roles.forEach((role, idx) => {
    const scope = formatScope(role.appId, appNames)
    const desc = role.description ? ` — ${role.description}` : ""
    const perms = role.permissions.length > 0 ? ` [${role.permissions.join(", ")}]` : ""
    console.log(`  ${String(idx + 1).padStart(2, " ")}. [${scope}] ${role.name}${desc}${perms}`)
  })
}

function resolveRoleSpec(spec: string, roles: Role[]): { role?: Role; matches?: Role[] } {
  const trimmed = spec.trim()
  const lower = trimmed.toLowerCase()

  const byId = roles.find((r) => r.id === trimmed)
  if (byId) return { role: byId }

  const colonIdx = lower.indexOf(":")
  if (colonIdx > 0) {
    const scopePart = lower.slice(0, colonIdx).trim()
    const namePart = lower.slice(colonIdx + 1).trim()
    const exact = roles.find(
      (r) =>
        (scopePart === "global" ? r.appId === null : r.appId?.toLowerCase() === scopePart) &&
        r.name.toLowerCase() === namePart,
    )
    return exact ? { role: exact } : {}
  }

  const byName = roles.filter((r) => r.name.toLowerCase() === lower)
  if (byName.length === 1) return { role: byName[0] }
  if (byName.length > 1) return { matches: byName }
  return {}
}

async function findUser(identifier: string): Promise<AdminUser> {
  const { users } = await api<{ users: AdminUser[] }>(
    `/admin/users?search=${encodeURIComponent(identifier)}`,
  )
  const needle = identifier.trim().toLowerCase()
  const user = users.find(
    (u) => u.username.toLowerCase() === needle || (u.email?.toLowerCase() ?? "") === needle,
  )
  if (!user) {
    console.error(`User "${identifier}" not found`)
    process.exit(1)
  }
  return user
}

async function promptForRole(roles: Role[]): Promise<Role> {
  const rl = createInterface({ input, output })
  try {
    while (true) {
      const answer = (await rl.question("\nSelect role (number, <app>:<name>, or name): ")).trim()
      if (!answer) continue

      const num = Number(answer)
      if (Number.isInteger(num) && num >= 1 && num <= roles.length) {
        return roles[num - 1]!
      }

      const resolved = resolveRoleSpec(answer, roles)
      if (resolved.role) return resolved.role
      if (resolved.matches) {
        console.log(
          `Ambiguous role "${answer}". Specify one of: ${resolved.matches.map(formatRoleLabel).join(", ")}`,
        )
        continue
      }
      console.log(`Role "${answer}" not found among active apps.`)
    }
  } finally {
    rl.close()
  }
}

async function promptForIdentifier(): Promise<string> {
  const rl = createInterface({ input, output })
  try {
    while (true) {
      const answer = (await rl.question("Username or email: ")).trim()
      if (answer) return answer
    }
  } finally {
    rl.close()
  }
}

const { apps, appNames, availableRoles } = await fetchActiveAppsAndRoles()

if (listOnly) {
  printAvailableRoles(apps, appNames, availableRoles)
  process.exit(0)
}

if (availableRoles.length === 0) {
  console.error("No roles found for global or currently active apps.")
  process.exit(1)
}

const identifier = positional[0]?.trim() || (await promptForIdentifier())
const user = await findUser(identifier)

let targetRole: Role | undefined
const roleSpec = positional[1]?.trim()

if (roleSpec) {
  const resolved = resolveRoleSpec(roleSpec, availableRoles)
  if (resolved.role) {
    targetRole = resolved.role
  } else if (resolved.matches) {
    console.error(
      `Role "${roleSpec}" matches multiple active scopes: ${resolved.matches.map(formatRoleLabel).join(", ")}`,
    )
    process.exit(1)
  } else {
    console.error(`Role "${roleSpec}" not found among global or currently active apps.`)
    console.error("Available roles:")
    printAvailableRoles(apps, appNames, availableRoles)
    process.exit(1)
  }
} else {
  console.log(`\nTarget user: @${user.username}${user.email ? ` (${user.email})` : ""}`)
  if (user.roles.length > 0) {
    console.log(`Current roles: ${user.roles.map(formatRoleLabel).join(", ")}`)
  }
  console.log("")
  printAvailableRoles(apps, appNames, availableRoles)
  targetRole = await promptForRole(availableRoles)
}

const result = await api<{ created: boolean }>(
  `/roles/users/${encodeURIComponent(user.id)}`,
  {
    method: "POST",
    body: JSON.stringify({ roleId: targetRole.id }),
  },
)

const label = formatRoleLabel(targetRole)
if (result.created) {
  console.log(`Granted "${label}" role to @${user.username} (${user.id})`)
} else {
  console.log(`@${user.username} already has the "${label}" role`)
}
