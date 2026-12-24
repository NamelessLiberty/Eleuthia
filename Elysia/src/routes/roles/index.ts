import { Elysia, t } from "elysia"
import {
  HTTP_BAD_REQUEST,
  HTTP_CONFLICT,
  HTTP_CREATED,
  HTTP_FORBIDDEN,
  HTTP_NOT_FOUND,
  HTTP_UNAUTHORIZED,
} from "../../constants"
import { sessionPlugin } from "../../plugins/session"
import type { Session } from "../../plugins/session"
import {
  accessQuerySchema,
  assignRoleBodySchema,
  checkPermissionQuerySchema,
  createRoleBodySchema,
  effectiveAccessSchema,
  hasPermission,
  listRolesQuerySchema,
  memberWithRolesSchema,
  roleSchema,
  syncAppRolesBodySchema,
  updateRoleBodySchema,
} from "./model"
import {
  assignRoleToUser,
  canManageRoles,
  createRole,
  deleteRole,
  getRoleById,
  getUserAccess,
  listMembersWithRoles,
  listRoles,
  removeRoleFromUser,
  syncAppRoles,
  updateRole,
} from "./service"

function parseIncludeGlobal(raw: boolean | string | undefined): boolean {
  if (raw === undefined) return true
  if (typeof raw === "boolean") return raw
  return raw !== "false" && raw !== "0"
}

async function checkRoleManager(
  session: Session | undefined,
  appId: string | null | undefined
): Promise<null | { code: typeof HTTP_UNAUTHORIZED | typeof HTTP_FORBIDDEN; error: string }> {
  if (!session?.isService && (!session?.isAuthenticated || !session.user)) {
    return { code: HTTP_UNAUTHORIZED, error: "Unauthorized" }
  }
  const allowed = await canManageRoles(session, appId)
  if (!allowed) {
    return { code: HTTP_FORBIDDEN, error: "Forbidden: missing eleuthia.roles.manage permission" }
  }
  return null
}

export const roleRoutes = new Elysia({ name: "eleuthia-role-routes", prefix: "/roles" })
  .use(sessionPlugin)
  .get(
    "/me",
    {
      requireAuth: true,
      query: accessQuerySchema,
      response: effectiveAccessSchema,
      detail: { summary: "Get current user's effective roles and permissions", tags: ["Roles"] },
    },
    async ({ session, query }) => {
      const user = session.requireUser()
      return getUserAccess(user.id, query.appId)
    }
  )
  .get(
    "/members",
    {
      query: accessQuerySchema,
      response: {
        200: t.Object({ members: t.Array(memberWithRolesSchema) }),
        401: t.Object({ error: t.String() }),
        403: t.Object({ error: t.String() }),
      },
      detail: { summary: "List users with their assigned roles", tags: ["Roles"] },
    },
    async ({ session, query, status }) => {
      const denied = await checkRoleManager(session, query.appId)
      if (denied) return status(denied.code, { error: denied.error })
      const members = await listMembersWithRoles(query.appId)
      return { members }
    }
  )
  .get(
    "/",
    {
      query: listRolesQuerySchema,
      response: {
        200: t.Object({ roles: t.Array(roleSchema) }),
        401: t.Object({ error: t.String() }),
      },
      detail: { summary: "List global (shared) and app-specific roles", tags: ["Roles"] },
    },
    async ({ session, query, status }) => {
      if (!session?.isService && (!session?.isAuthenticated || !session.user)) {
        return status(HTTP_UNAUTHORIZED, { error: "Unauthorized" })
      }
      const roles = await listRoles({
        appId: query.appId,
        includeGlobal: parseIncludeGlobal(query.includeGlobal),
      })
      return { roles }
    }
  )
  .post(
    "/",
    {
      body: createRoleBodySchema,
      response: {
        201: t.Object({ role: roleSchema }),
        400: t.Object({ error: t.String() }),
        401: t.Object({ error: t.String() }),
        403: t.Object({ error: t.String() }),
        409: t.Object({ error: t.String() }),
      },
      detail: { summary: "Create a global or app-specific role", tags: ["Roles"] },
    },
    async ({ session, body, status }) => {
      const denied = await checkRoleManager(session, body.appId)
      if (denied) return status(denied.code, { error: denied.error })
      const result = await createRole(body)
      if (!result.ok) {
        return status(result.code === "CONFLICT" ? HTTP_CONFLICT : HTTP_BAD_REQUEST, { error: result.message })
      }
      return status(HTTP_CREATED, { role: result.role })
    }
  )
  .put(
    "/apps/:appId",
    {
      params: t.Object({ appId: t.String({ minLength: 1 }) }),
      body: syncAppRolesBodySchema,
      response: {
        200: t.Object({ appId: t.String(), roles: t.Array(roleSchema) }),
        400: t.Object({ error: t.String() }),
        401: t.Object({ error: t.String() }),
        403: t.Object({ error: t.String() }),
      },
      detail: { summary: "Idempotently register or update an app's own roles", tags: ["Roles"] },
    },
    async ({ session, params, body, status }) => {
      const denied = await checkRoleManager(session, params.appId)
      if (denied) return status(denied.code, { error: denied.error })
      const result = await syncAppRoles(params.appId, body)
      if (!result.ok) {
        return status(HTTP_BAD_REQUEST, { error: result.message })
      }
      return { appId: result.appId, roles: result.roles }
    }
  )
  .patch(
    "/:roleId",
    {
      params: t.Object({ roleId: t.String({ minLength: 1 }) }),
      body: updateRoleBodySchema,
      response: {
        200: t.Object({ role: roleSchema }),
        400: t.Object({ error: t.String() }),
        401: t.Object({ error: t.String() }),
        403: t.Object({ error: t.String() }),
        404: t.Object({ error: t.String() }),
        409: t.Object({ error: t.String() }),
      },
      detail: { summary: "Update a role's name, description, or permissions", tags: ["Roles"] },
    },
    async ({ session, params, body, status }) => {
      if (!session?.isService && (!session?.isAuthenticated || !session.user)) {
        return status(HTTP_UNAUTHORIZED, { error: "Unauthorized" })
      }
      const existing = await getRoleById(params.roleId)
      if (!existing) {
        return status(HTTP_NOT_FOUND, { error: "Role not found" })
      }
      const denied = await checkRoleManager(session, existing.appId)
      if (denied) return status(denied.code, { error: denied.error })

      const result = await updateRole(params.roleId, body)
      if (!result.ok) {
        const codeMap = {
          NOT_FOUND: HTTP_NOT_FOUND,
          BAD_REQUEST: HTTP_BAD_REQUEST,
          CONFLICT: HTTP_CONFLICT,
        } as const
        return status(codeMap[result.code], { error: result.message })
      }
      return { role: result.role }
    }
  )
  .delete(
    "/:roleId",
    {
      params: t.Object({ roleId: t.String({ minLength: 1 }) }),
      response: {
        200: t.Object({ ok: t.Boolean() }),
        401: t.Object({ error: t.String() }),
        403: t.Object({ error: t.String() }),
        404: t.Object({ error: t.String() }),
      },
      detail: { summary: "Delete a role and revoke it from all users", tags: ["Roles"] },
    },
    async ({ session, params, status }) => {
      if (!session?.isService && (!session?.isAuthenticated || !session.user)) {
        return status(HTTP_UNAUTHORIZED, { error: "Unauthorized" })
      }
      const existing = await getRoleById(params.roleId)
      if (!existing) {
        return status(HTTP_NOT_FOUND, { error: "Role not found" })
      }
      const denied = await checkRoleManager(session, existing.appId)
      if (denied) return status(denied.code, { error: denied.error })

      const deleted = await deleteRole(params.roleId)
      if (!deleted) return status(HTTP_NOT_FOUND, { error: "Role not found" })
      return { ok: true }
    }
  )
  .get(
    "/users/:userId",
    {
      params: t.Object({ userId: t.String({ minLength: 1 }) }),
      query: accessQuerySchema,
      response: {
        200: effectiveAccessSchema,
        401: t.Object({ error: t.String() }),
        403: t.Object({ error: t.String() }),
      },
      detail: { summary: "Get effective roles and permissions for a user", tags: ["Roles"] },
    },
    async ({ session, params, query, status }) => {
      const isSelf = session?.isAuthenticated && session.user?.id === params.userId
      if (!isSelf) {
        const denied = await checkRoleManager(session, query.appId)
        if (denied) return status(denied.code, { error: denied.error })
      }
      return getUserAccess(params.userId, query.appId)
    }
  )
  .get(
    "/users/:userId/check",
    {
      params: t.Object({ userId: t.String({ minLength: 1 }) }),
      query: checkPermissionQuerySchema,
      response: {
        200: t.Object({
          allowed: t.Boolean(),
          appId: t.Nullable(t.String()),
          roles: t.Array(t.String()),
          permissions: t.Array(t.String()),
        }),
        401: t.Object({ error: t.String() }),
        403: t.Object({ error: t.String() }),
      },
      detail: { summary: "Check whether a user has a permission globally or for an app", tags: ["Roles"] },
    },
    async ({ session, params, query, status }) => {
      const isSelf = session?.isAuthenticated && session.user?.id === params.userId
      if (!isSelf) {
        const denied = await checkRoleManager(session, query.appId)
        if (denied) return status(denied.code, { error: denied.error })
      }
      const access = await getUserAccess(params.userId, query.appId)
      return {
        allowed: hasPermission(access.permissions, query.permission),
        appId: access.appId,
        roles: access.roles,
        permissions: access.permissions,
      }
    }
  )
  .post(
    "/users/:userId",
    {
      params: t.Object({ userId: t.String({ minLength: 1 }) }),
      body: assignRoleBodySchema,
      response: {
        200: t.Object({
          ok: t.Boolean(),
          created: t.Boolean(),
          role: roleSchema,
          access: effectiveAccessSchema,
        }),
        401: t.Object({ error: t.String() }),
        403: t.Object({ error: t.String() }),
        404: t.Object({ error: t.String() }),
      },
      detail: { summary: "Assign a global or app-specific role to a user", tags: ["Roles"] },
    },
    async ({ session, params, body, status }) => {
      if (!session?.isService && (!session?.isAuthenticated || !session.user)) {
        return status(HTTP_UNAUTHORIZED, { error: "Unauthorized" })
      }
      const role = await getRoleById(body.roleId)
      if (!role) {
        return status(HTTP_NOT_FOUND, { error: "Role not found" })
      }
      const denied = await checkRoleManager(session, role.appId)
      if (denied) return status(denied.code, { error: denied.error })

      const result = await assignRoleToUser(params.userId, body.roleId)
      if (!result.ok) {
        return status(HTTP_NOT_FOUND, { error: result.message })
      }
      return {
        ok: true,
        created: result.created,
        role: result.role,
        access: result.access,
      }
    }
  )
  .delete(
    "/users/:userId/:roleId",
    {
      params: t.Object({
        userId: t.String({ minLength: 1 }),
        roleId: t.String({ minLength: 1 }),
      }),
      response: {
        200: t.Object({ ok: t.Boolean() }),
        401: t.Object({ error: t.String() }),
        403: t.Object({ error: t.String() }),
        404: t.Object({ error: t.String() }),
      },
      detail: { summary: "Remove a role from a user", tags: ["Roles"] },
    },
    async ({ session, params, status }) => {
      if (!session?.isService && (!session?.isAuthenticated || !session.user)) {
        return status(HTTP_UNAUTHORIZED, { error: "Unauthorized" })
      }
      const role = await getRoleById(params.roleId)
      if (!role) {
        return status(HTTP_NOT_FOUND, { error: "Role not found" })
      }
      const denied = await checkRoleManager(session, role.appId)
      if (denied) return status(denied.code, { error: denied.error })

      const removed = await removeRoleFromUser(params.userId, params.roleId)
      if (!removed) {
        return status(HTTP_NOT_FOUND, { error: "Role assignment not found" })
      }
      return { ok: true }
    }
  )
