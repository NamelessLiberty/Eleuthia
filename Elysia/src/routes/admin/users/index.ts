import { Elysia, t } from "elysia"
import {
  HTTP_BAD_REQUEST,
  HTTP_CONFLICT,
  HTTP_CREATED,
  HTTP_NOT_FOUND,
} from "../../../constants"
import { sessionPlugin } from "../../../plugins/session"
import {
  adminUserDetailSchema,
  adminUserSchema,
  createAdminUserBodySchema,
  listAdminUsersQuerySchema,
  listAdminUsersResponseSchema,
  updateAdminUserBodySchema,
} from "./model"
import {
  checkAdminRole,
  createAdminUser,
  deleteAdminUser,
  getAdminUserDetail,
  listAdminUsers,
  revokeAllUserSessions,
  updateAdminUser,
} from "./service"

export const adminUserRoutes = new Elysia({ name: "eleuthia-admin-user-routes", prefix: "/admin/users" })
  .use(sessionPlugin)
  .get(
    "/",
    {
      query: listAdminUsersQuerySchema,
      response: {
        200: listAdminUsersResponseSchema,
        401: t.Object({ error: t.String() }),
        403: t.Object({ error: t.String() }),
      },
      detail: { summary: "List all users with roles and session counts (admin only)", tags: ["Admin"] },
    },
    async ({ session, query, status }) => {
      const denied = await checkAdminRole(session)
      if (denied) return status(denied.code, { error: denied.error })
      return listAdminUsers(query)
    }
  )
  .get(
    "/:userId",
    {
      params: t.Object({ userId: t.String({ minLength: 1 }) }),
      response: {
        200: t.Object({ user: adminUserDetailSchema }),
        401: t.Object({ error: t.String() }),
        403: t.Object({ error: t.String() }),
        404: t.Object({ error: t.String() }),
      },
      detail: { summary: "Get detailed user record and sessions (admin only)", tags: ["Admin"] },
    },
    async ({ session, params, status }) => {
      const denied = await checkAdminRole(session)
      if (denied) return status(denied.code, { error: denied.error })
      const user = await getAdminUserDetail(params.userId)
      if (!user) return status(HTTP_NOT_FOUND, { error: "User not found" })
      return { user }
    }
  )
  .post(
    "/",
    {
      body: createAdminUserBodySchema,
      response: {
        201: t.Object({ user: adminUserSchema }),
        400: t.Object({ error: t.String() }),
        401: t.Object({ error: t.String() }),
        403: t.Object({ error: t.String() }),
        409: t.Object({ error: t.String() }),
      },
      detail: { summary: "Create a new user (admin only)", tags: ["Admin"] },
    },
    async ({ session, body, status }) => {
      const denied = await checkAdminRole(session)
      if (denied) return status(denied.code, { error: denied.error })
      const result = await createAdminUser(body)
      if (!result.ok) {
        return status(result.code === "CONFLICT" ? HTTP_CONFLICT : HTTP_BAD_REQUEST, { error: result.message })
      }
      return status(HTTP_CREATED, { user: result.user })
    }
  )
  .patch(
    "/:userId",
    {
      params: t.Object({ userId: t.String({ minLength: 1 }) }),
      body: updateAdminUserBodySchema,
      response: {
        200: t.Object({ user: adminUserSchema }),
        400: t.Object({ error: t.String() }),
        401: t.Object({ error: t.String() }),
        403: t.Object({ error: t.String() }),
        404: t.Object({ error: t.String() }),
        409: t.Object({ error: t.String() }),
      },
      detail: { summary: "Update user details, password, or assigned roles (admin only)", tags: ["Admin"] },
    },
    async ({ session, params, body, status }) => {
      const denied = await checkAdminRole(session)
      if (denied) return status(denied.code, { error: denied.error })
      const result = await updateAdminUser(params.userId, body)
      if (!result.ok) {
        const codeMap = {
          NOT_FOUND: HTTP_NOT_FOUND,
          BAD_REQUEST: HTTP_BAD_REQUEST,
          CONFLICT: HTTP_CONFLICT,
        } as const
        return status(codeMap[result.code], { error: result.message })
      }
      return { user: result.user }
    }
  )
  .post(
    "/:userId/sessions/revoke",
    {
      params: t.Object({ userId: t.String({ minLength: 1 }) }),
      response: {
        200: t.Object({ ok: t.Boolean(), revokedCount: t.Number() }),
        401: t.Object({ error: t.String() }),
        403: t.Object({ error: t.String() }),
        404: t.Object({ error: t.String() }),
      },
      detail: { summary: "Revoke all active sessions for a user (admin only)", tags: ["Admin"] },
    },
    async ({ session, params, status }) => {
      const denied = await checkAdminRole(session)
      if (denied) return status(denied.code, { error: denied.error })
      const user = await getAdminUserDetail(params.userId)
      if (!user) return status(HTTP_NOT_FOUND, { error: "User not found" })
      const revokedCount = await revokeAllUserSessions(params.userId)
      return { ok: true, revokedCount }
    }
  )
  .delete(
    "/:userId",
    {
      params: t.Object({ userId: t.String({ minLength: 1 }) }),
      response: {
        200: t.Object({ ok: t.Boolean() }),
        400: t.Object({ error: t.String() }),
        401: t.Object({ error: t.String() }),
        403: t.Object({ error: t.String() }),
        404: t.Object({ error: t.String() }),
      },
      detail: { summary: "Delete a user and cascade-remove their sessions and tokens (admin only)", tags: ["Admin"] },
    },
    async ({ session, params, status }) => {
      const denied = await checkAdminRole(session)
      if (denied) return status(denied.code, { error: denied.error })
      if (session.user?.id === params.userId) {
        return status(HTTP_BAD_REQUEST, { error: "You cannot delete your own account" })
      }
      const deleted = await deleteAdminUser(params.userId)
      if (!deleted) return status(HTTP_NOT_FOUND, { error: "User not found" })
      return { ok: true }
    }
  )
