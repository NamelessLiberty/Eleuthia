import {
  CACHE_PREFIX_USER_ROLES,
  PERMISSION_MANAGE_ROLES,
  USER_ROLES_CACHE_TTL_SECONDS,
} from "../../constants"
import type { Session } from "../../plugins/session"
import { db } from "../../prisma/db"
import { cache } from "../../utils/cache"
import { generateHexId } from "../../utils/crypto"
import {
  hasPermission,
  normalizeAppId,
  normalizeDescription,
  normalizePermissions,
  normalizeRoleName,
} from "./model"
import type {
  CreateRoleBody,
  EffectiveAccessDto,
  MemberWithRolesDto,
  RoleDto,
  SyncAppRolesBody,
  UpdateRoleBody,
} from "./model"

interface RoleRow {
  id: string
  appId: string | null
  name: string
  description: string | null
  permissions: readonly string[]
  createdAt: Date
  updatedAt: Date
}

function serializeRole(row: RoleRow): RoleDto {
  return {
    id: row.id,
    appId: row.appId ?? null,
    name: row.name,
    description: row.description ?? null,
    permissions: [...row.permissions],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

function sortRoles(roles: RoleDto[]): RoleDto[] {
  return [...roles].sort((a, b) => {
    if (a.appId === null && b.appId !== null) return -1
    if (a.appId !== null && b.appId === null) return 1
    const appCmp = (a.appId ?? "").localeCompare(b.appId ?? "")
    if (appCmp !== 0) return appCmp
    return a.name.localeCompare(b.name)
  })
}

export async function invalidateUserRolesCache(userId: string): Promise<void> {
  await cache.del(`${CACHE_PREFIX_USER_ROLES}${userId}`)
}

async function invalidateUsersForRole(roleId: string): Promise<void> {
  const assignments = await db.orm.user_roles.where({ roleId }).all()
  const uniqueUserIds = new Set(assignments.map((a) => a.userId))
  await Promise.all([...uniqueUserIds].map((userId) => invalidateUserRolesCache(userId)))
}

async function findRoleByScopeAndName(appId: string | null, name: string): Promise<RoleRow | null> {
  const candidates = await db.orm.roles.where({ name }).all()
  return candidates.find((r) => (r.appId ?? null) === appId) ?? null
}

export async function getRoleById(roleId: string): Promise<RoleDto | null> {
  const row = await db.orm.roles.where({ id: roleId }).first()
  return row ? serializeRole(row) : null
}

export async function getUserAssignedRoles(userId: string): Promise<RoleDto[]> {
  const cacheKey = `${CACHE_PREFIX_USER_ROLES}${userId}`
  const cached = await cache.get<RoleDto[]>(cacheKey)
  if (cached) return cached

  const assignments = await db.orm.user_roles.where({ userId }).all()
  const roleRows = await Promise.all(assignments.map((a) => db.orm.roles.where({ id: a.roleId }).first()))
  const roles = sortRoles(roleRows.filter((r): r is NonNullable<typeof r> => r !== null).map(serializeRole))

  await cache.set(cacheKey, roles, USER_ROLES_CACHE_TTL_SECONDS)
  return roles
}

export async function getUserAccess(userId: string, appIdRaw?: string | null): Promise<EffectiveAccessDto> {
  const appId = normalizeAppId(appIdRaw)
  const assigned = await getUserAssignedRoles(userId)

  const effectiveRoles = assigned.filter((role) => role.appId === null || (appId !== null && role.appId === appId))

  const roleNames: string[] = []
  const roleNameSet = new Set<string>()
  const permissions: string[] = []
  const permissionSet = new Set<string>()

  for (const role of effectiveRoles) {
    if (!roleNameSet.has(role.name)) {
      roleNameSet.add(role.name)
      roleNames.push(role.name)
    }
    for (const perm of role.permissions) {
      if (!permissionSet.has(perm)) {
        permissionSet.add(perm)
        permissions.push(perm)
      }
    }
  }

  return {
    appId,
    roles: roleNames,
    permissions,
    roleDetails: effectiveRoles,
  }
}

export async function canManageRoles(session: Session | undefined, appIdRaw?: string | null): Promise<boolean> {
  if (session?.isService) return true
  if (!session?.isAuthenticated || !session.user) return false
  const access = await getUserAccess(session.user.id, appIdRaw)
  return hasPermission(access.permissions, PERMISSION_MANAGE_ROLES)
}

export async function listRoles(options: { appId?: string; includeGlobal?: boolean } = {}): Promise<RoleDto[]> {
  const rows = await db.orm.roles.all()
  const serialized = sortRoles(rows.map(serializeRole))

  if (options.appId === undefined) {
    return serialized
  }

  const normalized = normalizeAppId(options.appId)
  if (normalized === null) {
    return serialized.filter((r) => r.appId === null)
  }

  const includeGlobal = options.includeGlobal !== false
  return serialized.filter((r) => r.appId === normalized || (includeGlobal && r.appId === null))
}

export async function createRole(
  body: CreateRoleBody
): Promise<{ ok: true; role: RoleDto } | { ok: false; code: "BAD_REQUEST" | "CONFLICT"; message: string }> {
  const appId = normalizeAppId(body.appId)
  const name = normalizeRoleName(body.name)
  if (!name) {
    return { ok: false, code: "BAD_REQUEST", message: "Role name cannot be empty" }
  }

  const existing = await findRoleByScopeAndName(appId, name)
  if (existing) {
    const scopeLabel = appId ? `app "${appId}"` : "global scope"
    return { ok: false, code: "CONFLICT", message: `Role "${name}" already exists in ${scopeLabel}` }
  }

  const now = new Date()
  const created = await db.orm.roles.create({
    id: generateHexId(),
    appId,
    name,
    description: normalizeDescription(body.description),
    permissions: normalizePermissions(body.permissions),
    createdAt: now,
    updatedAt: now,
  })

  return { ok: true, role: serializeRole(created) }
}

export async function updateRole(
  roleId: string,
  body: UpdateRoleBody
): Promise<{ ok: true; role: RoleDto } | { ok: false; code: "NOT_FOUND" | "BAD_REQUEST" | "CONFLICT"; message: string }> {
  const existing = await db.orm.roles.where({ id: roleId }).first()
  if (!existing) {
    return { ok: false, code: "NOT_FOUND", message: "Role not found" }
  }

  const nextName = body.name !== undefined ? normalizeRoleName(body.name) : existing.name
  if (!nextName) {
    return { ok: false, code: "BAD_REQUEST", message: "Role name cannot be empty" }
  }

  if (nextName !== existing.name) {
    const duplicate = await findRoleByScopeAndName(existing.appId ?? null, nextName)
    if (duplicate && duplicate.id !== existing.id) {
      return { ok: false, code: "CONFLICT", message: `Role "${nextName}" already exists in this scope` }
    }
  }

  const updated = await db.orm.roles.where({ id: roleId }).updateFirst({
    name: nextName,
    description: body.description !== undefined ? normalizeDescription(body.description) : existing.description,
    permissions: body.permissions !== undefined ? normalizePermissions(body.permissions) : [...existing.permissions],
    updatedAt: new Date(),
  })

  if (!updated) {
    return { ok: false, code: "NOT_FOUND", message: "Role not found" }
  }

  await invalidateUsersForRole(roleId)
  return { ok: true, role: serializeRole(updated) }
}

export async function deleteRole(roleId: string): Promise<boolean> {
  const existing = await db.orm.roles.where({ id: roleId }).first()
  if (!existing) return false

  const assignments = await db.orm.user_roles.where({ roleId }).all()
  const affectedUsers = new Set(assignments.map((a) => a.userId))

  for (const assignment of assignments) {
    await db.orm.user_roles.where({ id: assignment.id }).deleteFirst()
  }

  await db.orm.roles.where({ id: roleId }).deleteFirst()
  await Promise.all([...affectedUsers].map((userId) => invalidateUserRolesCache(userId)))
  return true
}

export async function syncAppRoles(
  appIdRaw: string,
  body: SyncAppRolesBody
): Promise<{ ok: true; appId: string; roles: RoleDto[] } | { ok: false; message: string }> {
  const appId = normalizeAppId(appIdRaw)
  if (!appId) {
    return { ok: false, message: "A specific appId is required to sync app roles" }
  }

  const synced: RoleDto[] = []
  const now = new Date()

  for (const def of body.roles) {
    const name = normalizeRoleName(def.name)
    if (!name) continue
    const permissions = normalizePermissions(def.permissions)
    const description = normalizeDescription(def.description)
    const existing = await findRoleByScopeAndName(appId, name)

    if (existing) {
      const updated = await db.orm.roles.where({ id: existing.id }).updateFirst({
        description,
        permissions,
        updatedAt: now,
      })
      if (updated) {
        await invalidateUsersForRole(updated.id)
        synced.push(serializeRole(updated))
      }
    } else {
      const created = await db.orm.roles.create({
        id: generateHexId(),
        appId,
        name,
        description,
        permissions,
        createdAt: now,
        updatedAt: now,
      })
      synced.push(serializeRole(created))
    }
  }

  return { ok: true, appId, roles: sortRoles(synced) }
}

export async function assignRoleToUser(
  userId: string,
  roleId: string
): Promise<
  | { ok: true; created: boolean; role: RoleDto; access: EffectiveAccessDto }
  | { ok: false; code: "NOT_FOUND"; message: string }
> {
  const [user, role] = await Promise.all([
    db.orm.users.where({ id: userId }).first(),
    db.orm.roles.where({ id: roleId }).first(),
  ])
  if (!user) return { ok: false, code: "NOT_FOUND", message: "User not found" }
  if (!role) return { ok: false, code: "NOT_FOUND", message: "Role not found" }

  const existing = await db.orm.user_roles.where({ userId, roleId }).first()
  let created = false
  if (!existing) {
    await db.orm.user_roles.create({
      id: generateHexId(),
      userId,
      roleId,
      appId: role.appId ?? null,
      createdAt: new Date(),
    })
    created = true
    await invalidateUserRolesCache(userId)
  }

  const access = await getUserAccess(userId, role.appId ?? null)
  return { ok: true, created, role: serializeRole(role), access }
}

export async function removeRoleFromUser(userId: string, roleId: string): Promise<boolean> {
  const existing = await db.orm.user_roles.where({ userId, roleId }).first()
  if (!existing) return false

  await db.orm.user_roles.where({ id: existing.id }).deleteFirst()
  await invalidateUserRolesCache(userId)
  return true
}

export async function listMembersWithRoles(appIdRaw?: string): Promise<MemberWithRolesDto[]> {
  const [users, roles, assignments] = await Promise.all([
    db.orm.users.all(),
    db.orm.roles.all(),
    db.orm.user_roles.all(),
  ])

  const roleMap = new Map<string, RoleDto>()
  for (const r of roles) {
    roleMap.set(r.id, serializeRole(r))
  }

  const filterAppId = appIdRaw !== undefined ? normalizeAppId(appIdRaw) : undefined
  const rolesByUser = new Map<string, RoleDto[]>()

  for (const assignment of assignments) {
    const role = roleMap.get(assignment.roleId)
    if (!role) continue
    if (filterAppId !== undefined) {
      if (filterAppId === null && role.appId !== null) continue
      if (filterAppId !== null && role.appId !== null && role.appId !== filterAppId) continue
    }
    const list = rolesByUser.get(assignment.userId) ?? []
    list.push(role)
    rolesByUser.set(assignment.userId, list)
  }

  return users
    .map((u) => ({
      id: u.id,
      username: u.username,
      email: u.email ?? null,
      displayName: u.displayName ?? null,
      avatarUrl: u.avatarUrl ?? null,
      roles: sortRoles(rolesByUser.get(u.id) ?? []),
    }))
    .sort((a, b) => a.username.localeCompare(b.username))
}
