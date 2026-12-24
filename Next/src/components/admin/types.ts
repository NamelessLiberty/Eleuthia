import type { RoleInfo } from "@NamelessLiberty/eleuthia-lib/react"

export interface AdminUserRecord extends Record<string, unknown> {
  id: string
  username: string
  email: string | null
  displayName: string | null
  avatarUrl: string | null
  totpEnabled: boolean
  emailMfaEnabled: boolean
  sessionCount: number
  apiKeyCount: number
  roles: RoleInfo[]
  createdAt: string
  updatedAt: string
}

export interface AdminUsersSummary {
  totalUsers: number
  adminUsers: number
  mfaUsers: number
  activeSessions: number
}

export interface AdminRoleRecord extends Record<string, unknown>, RoleInfo {
  memberCount: number
}

export interface RoleMemberRecord {
  id: string
  username: string
  email: string | null
  displayName: string | null
  avatarUrl: string | null
  roles: RoleInfo[]
}

export const ADMIN_USERS_API = "/elysia/eleuthia/admin/users"
export const ROLES_API = "/elysia/eleuthia/roles"

export function groupRolesByScope(roles: readonly RoleInfo[]): Array<{ scope: string | null; label: string; roles: RoleInfo[] }> {
  const groups = new Map<string, { scope: string | null; label: string; roles: RoleInfo[] }>()
  for (const role of roles) {
    const key = role.appId ?? "__global__"
    const existing = groups.get(key)
    if (existing) {
      existing.roles.push(role)
    } else {
      groups.set(key, {
        scope: role.appId,
        label: role.appId ? role.appId : "Shared (Global)",
        roles: [role],
      })
    }
  }
  return [...groups.values()].sort((a, b) => {
    if (a.scope === null && b.scope !== null) return -1
    if (a.scope !== null && b.scope === null) return 1
    return a.label.localeCompare(b.label)
  })
}

export function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    }).format(new Date(iso))
  } catch {
    return iso.slice(0, 10)
  }
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "?"
  if (parts.length === 1) return (parts[0] ?? "?").slice(0, 2).toUpperCase()
  return `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`.toUpperCase()
}
