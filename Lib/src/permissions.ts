export interface RoleInfo {
  id: string
  appId: string | null
  name: string
  description: string | null
  permissions: string[]
  createdAt: string
  updatedAt: string
}

export interface RoleInput {
  name: string
  description?: string | null
  permissions: string[]
}

export interface UserAccessInfo {
  appId: string | null
  roles: string[]
  permissions: string[]
  roleDetails: RoleInfo[]
}

/**
 * Checks whether a granted permission list satisfies a required permission.
 * Supports exact matches, global wildcard `"*"`, and namespace wildcards like `"posts.*"`.
 */
export function hasPermission(granted: readonly string[], required: string): boolean {
  if (granted.includes("*") || granted.includes(required)) return true
  for (const perm of granted) {
    if (perm.endsWith(".*") && required.startsWith(perm.slice(0, -1))) {
      return true
    }
  }
  return false
}

/**
 * Checks whether a user's role list contains a required role (case-insensitive).
 */
export function hasRole(userRoles: readonly string[], required: string): boolean {
  const target = required.trim().toLowerCase()
  return userRoles.some((role) => role.trim().toLowerCase() === target)
}
