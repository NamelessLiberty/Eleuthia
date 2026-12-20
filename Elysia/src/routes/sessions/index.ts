import { Elysia, t } from "elysia"
import { HTTP_NOT_FOUND } from "../../constants"
import { sessionPlugin } from "../../plugins/session"
import { sessionListResponseSchema } from "./model"
import { listUserSessions, revokeOtherUserSessions, revokeUserSession } from "./service"

export const sessionRoutes = new Elysia({ name: "eleuthia-session-routes", prefix: "/auth/sessions" })
  .use(sessionPlugin)
  .get(
    "/",
    {
      requireAuth: true,
      response: sessionListResponseSchema,
      detail: { summary: "List active sessions", tags: ["Sessions"] },
    },
    async ({ session }) => {
      const user = session.requireUser()
      const sessions = await listUserSessions(user.id, session.sessionId)
      return { sessions }
    }
  )
  .delete(
    "/:sessionId",
    {
      requireAuth: true,
      params: t.Object({ sessionId: t.String({ minLength: 1 }) }),
      response: {
        200: t.Object({ ok: t.Boolean() }),
        404: t.Object({ error: t.String() }),
      },
      detail: { summary: "Revoke a specific session", tags: ["Sessions"] },
    },
    async ({ params, session, status }) => {
      const user = session.requireUser()
      const revoked = await revokeUserSession(user.id, params.sessionId)
      if (!revoked) return status(HTTP_NOT_FOUND, { error: "Session not found" })
      return { ok: true }
    }
  )
  .post(
    "/revoke-others",
    {
      requireAuth: true,
      response: t.Object({ ok: t.Boolean(), revokedCount: t.Number() }),
      detail: { summary: "Revoke all other sessions", tags: ["Sessions"] },
    },
    async ({ session }) => {
      const user = session.requireUser()
      const revokedCount = await revokeOtherUserSessions(user.id, session.sessionId)
      return { ok: true, revokedCount }
    }
  )
