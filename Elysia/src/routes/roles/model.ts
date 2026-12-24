import { t } from "elysia"
import type { UnwrapSchema } from "elysia"

export const roleSchema = t.Object({
  id: t.String(),
  appId: t.Nullable(t.String()),
  name: t.String(),
  description: t.Nullable(t.String()),
  permissions: t.Array(t.String()),
  createdAt: t.String(),
  updatedAt: t.String(),
})

export type RoleDto = UnwrapSchema<typeof roleSchema>

export const effectiveAccessSchema = t.Object({
  appId: t.Nullable(t.String()),
  roles: t.Array(t.String()),
  permissions: t.Array(t.String()),
  roleDetails: t.Array(roleSchema),
})

export type EffectiveAccessDto = UnwrapSchema<typeof effectiveAccessSchema>

export const listRolesQuerySchema = t.Object({
  appId: t.Optional(t.String()),
  includeGlobal: t.Optional(t.Union([t.Boolean(), t.String()])),
})

export const accessQuerySchema = t.Object({
  appId: t.Optional(t.String()),
})

export const checkPermissionQuerySchema = t.Object({
  permission: t.String({ minLength: 1 }),
  appId: t.Optional(t.String()),
})

export const createRoleBodySchema = t.Object({
  appId: t.Optional(t.Nullable(t.String({ maxLength: 64 }))),
  name: t.String({ minLength: 1, maxLength: 64 }),
  description: t.Optional(t.Nullable(t.String({ maxLength: 240 }))),
  permissions: t.Array(t.String({ minLength: 1, maxLength: 120 })),
})

export type CreateRoleBody = UnwrapSchema<typeof createRoleBodySchema>

export const updateRoleBodySchema = t.Object({
  name: t.Optional(t.String({ minLength: 1, maxLength: 64 })),
  description: t.Optional(t.Nullable(t.String({ maxLength: 240 }))),
  permissions: t.Optional(t.Array(t.String({ minLength: 1, maxLength: 120 }))),
})

export type UpdateRoleBody = UnwrapSchema<typeof updateRoleBodySchema>

export const syncAppRolesBodySchema = t.Object({
  roles: t.Array(
    t.Object({
      name: t.String({ minLength: 1, maxLength: 64 }),
      description: t.Optional(t.Nullable(t.String({ maxLength: 240 }))),
      permissions: t.Array(t.String({ minLength: 1, maxLength: 120 })),
    })
  ),
})

export type SyncAppRolesBody = UnwrapSchema<typeof syncAppRolesBodySchema>

export const assignRoleBodySchema = t.Object({
  roleId: t.String({ minLength: 1 }),
})

export type AssignRoleBody = UnwrapSchema<typeof assignRoleBodySchema>

export const memberWithRolesSchema = t.Object({
  id: t.String(),
  username: t.String(),
  email: t.Nullable(t.String()),
  displayName: t.Nullable(t.String()),
  avatarUrl: t.Nullable(t.String()),
  roles: t.Array(roleSchema),
})

export type MemberWithRolesDto = UnwrapSchema<typeof memberWithRolesSchema>

export function normalizeAppId(raw?: string | null): string | null {
  if (raw === undefined || raw === null) return null
  const normalized = raw.trim().toLowerCase()
  if (!normalized || normalized === "global" || normalized === "*") return null
  return normalized
}

export function normalizeRoleName(raw: string): string {
  return raw.trim().toLowerCase()
}

export function normalizeDescription(raw?: string | null): string | null {
  if (raw === undefined || raw === null) return null
  const trimmed = raw.trim()
  return trimmed.length > 0 ? trimmed : null
}

export function normalizePermissions(permissions: readonly string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []
  for (const raw of permissions) {
    const trimmed = raw.trim()
    if (!trimmed || seen.has(trimmed)) continue
    seen.add(trimmed)
    result.push(trimmed)
  }
  return result
}

export function hasPermission(granted: readonly string[], required: string): boolean {
  if (granted.includes("*") || granted.includes(required)) return true
  for (const perm of granted) {
    if (perm.endsWith(".*") && required.startsWith(perm.slice(0, -1))) {
      return true
    }
  }
  return false
}
