import { Elysia, t } from "elysia"
import { HTTP_CREATED, HTTP_NOT_FOUND } from "../../constants"
import { sessionPlugin } from "../../plugins/session"
import { setSessionCookies } from "../../utils/cookies"
import type { CookieStore } from "../../utils/cookies"
import { authTokenResponseSchema } from "../auth/model"
import { qcApproveBodySchema, qcStatusQuerySchema } from "./model"
import { approveQuickConnect, getQuickConnectStatus, initQuickConnect } from "./service"

export const qcRoutes = new Elysia({ name: "eleuthia-qc-routes", prefix: "/qc" })
  .use(sessionPlugin)
  .post(
    "/init",
    {
      response: {
        201: t.Object({
          code: t.String(),
          secret: t.String(),
          expiresAt: t.String(),
        }),
      },
      detail: { summary: "Initialize a Quick Connect session", tags: ["Quick Connect"] },
    },
    async ({ status }) => {
      const result = await initQuickConnect()
      return status(HTTP_CREATED, result)
    }
  )
  .get(
    "/status",
    {
      query: qcStatusQuerySchema,
      response: {
        200: t.Union([
          t.Object({ approved: t.Literal(false) }),
          t.Object({
            approved: t.Literal(true),
            auth: authTokenResponseSchema,
          }),
        ]),
        404: t.Object({ error: t.String() }),
      },
      detail: { summary: "Poll Quick Connect approval status", tags: ["Quick Connect"] },
    },
    async ({ query, request, cookie, status }) => {
      const result = await getQuickConnectStatus(query.secret, {
        userAgent: request.headers.get("user-agent"),
        ipAddress: request.headers.get("x-forwarded-for"),
      })
      if (!result) return status(HTTP_NOT_FOUND, { error: "Quick Connect session not found or expired" })
      if (!result.approved) return { approved: false as const }

      setSessionCookies(cookie as unknown as CookieStore, result.session)
      return {
        approved: true as const,
        auth: {
          accessToken: result.session.accessToken,
          refreshToken: result.session.refreshToken,
          expiresAt: result.session.expiresAt,
          user: result.session.user,
        },
      }
    }
  )
  .post(
    "/approve",
    {
      requireAuth: true,
      body: qcApproveBodySchema,
      response: {
        200: t.Object({ ok: t.Boolean() }),
        404: t.Object({ error: t.String() }),
      },
      detail: { summary: "Approve a Quick Connect code", tags: ["Quick Connect"] },
    },
    async ({ body, session, status }) => {
      const user = session.requireUser()
      const approved = await approveQuickConnect(user.id, body.code)
      if (!approved) return status(HTTP_NOT_FOUND, { error: "Quick Connect code not found or expired" })
      return { ok: true }
    }
  )
