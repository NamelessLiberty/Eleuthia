import { Elysia, t } from "elysia"
import { HTTP_BAD_REQUEST } from "../../constants"
import { sessionPlugin } from "../../plugins/session"
import { totpDisableBodySchema, totpSetupResponseSchema, totpVerifyBodySchema } from "./model"
import { disableTotp, setupTotp, verifyAndEnableTotp } from "./service"

export const totpRoutes = new Elysia({ name: "eleuthia-totp-routes", prefix: "/auth/totp" })
  .use(sessionPlugin)
  .post(
    "/setup",
    {
      requireAuth: true,
      response: totpSetupResponseSchema,
      detail: { summary: "Generate a TOTP secret for setup", tags: ["MFA - TOTP"] },
    },
    async ({ session }) => {
      const user = session.requireUser()
      return setupTotp(user.id, user.username)
    }
  )
  .post(
    "/verify",
    {
      requireAuth: true,
      body: totpVerifyBodySchema,
      response: {
        200: t.Object({ ok: t.Boolean() }),
        400: t.Object({ error: t.String() }),
      },
      detail: { summary: "Verify and enable TOTP", tags: ["MFA - TOTP"] },
    },
    async ({ body, session, status }) => {
      const user = session.requireUser()
      const valid = await verifyAndEnableTotp(user.id, body.code)
      if (!valid) return status(HTTP_BAD_REQUEST, { error: "Invalid TOTP code" })
      return { ok: true }
    }
  )
  .post(
    "/disable",
    {
      requireAuth: true,
      body: totpDisableBodySchema,
      response: {
        200: t.Object({ ok: t.Boolean() }),
        400: t.Object({ error: t.String() }),
      },
      detail: { summary: "Disable TOTP", tags: ["MFA - TOTP"] },
    },
    async ({ body, session, status }) => {
      const user = session.requireUser()
      const disabled = await disableTotp(user.id, body.code, body.password)
      if (!disabled) return status(HTTP_BAD_REQUEST, { error: "Invalid password, TOTP code, or TOTP not enabled" })
      return { ok: true }
    }
  )
