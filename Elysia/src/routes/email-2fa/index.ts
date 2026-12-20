import { Elysia, t } from "elysia"
import { HTTP_BAD_REQUEST } from "../../constants"
import { sessionPlugin } from "../../plugins/session"
import { email2faVerifyBodySchema } from "./model"
import { sendEmailMfaChallenge, setEmailMfaEnabled, verifyEmailMfaChallenge } from "./service"

export const email2faRoutes = new Elysia({ name: "eleuthia-email2fa-routes", prefix: "/auth/email-2fa" })
  .use(sessionPlugin)
  .post(
    "/send",
    {
      requireAuth: true,
      response: t.Object({ challengeId: t.String(), expiresAt: t.String() }),
      detail: { summary: "Send an email 2FA challenge code", tags: ["MFA - Email 2FA"] },
    },
    async ({ session }) => {
      const user = session.requireUser()
      const challenge = await sendEmailMfaChallenge(user.id)
      return {
        challengeId: challenge.challengeId,
        expiresAt: challenge.expiresAt,
      }
    }
  )
  .post(
    "/verify",
    {
      requireAuth: true,
      body: email2faVerifyBodySchema,
      response: {
        200: t.Object({ ok: t.Boolean() }),
        400: t.Object({ error: t.String() }),
      },
      detail: { summary: "Verify an email 2FA code", tags: ["MFA - Email 2FA"] },
    },
    async ({ body, session, status }) => {
      const user = session.requireUser()
      const valid = await verifyEmailMfaChallenge(user.id, body.code)
      if (!valid) return status(HTTP_BAD_REQUEST, { error: "Invalid or expired email 2FA code" })
      return { ok: true }
    }
  )
  .post(
    "/enable",
    {
      requireAuth: true,
      response: {
        200: t.Object({ ok: t.Boolean() }),
        400: t.Object({ error: t.String() }),
      },
      detail: { summary: "Enable email 2FA", tags: ["MFA - Email 2FA"] },
    },
    async ({ session, status }) => {
      const user = session.requireUser()
      const ok = await setEmailMfaEnabled(user.id, true)
      if (!ok) return status(HTTP_BAD_REQUEST, { error: "User must have a verified email address" })
      return { ok: true }
    }
  )
  .post(
    "/disable",
    {
      requireAuth: true,
      body: t.Object({ password: t.String({ minLength: 1 }) }),
      response: {
        200: t.Object({ ok: t.Boolean() }),
        400: t.Object({ error: t.String() }),
      },
      detail: { summary: "Disable email 2FA", tags: ["MFA - Email 2FA"] },
    },
    async ({ body, session, status }) => {
      const user = session.requireUser()
      const ok = await setEmailMfaEnabled(user.id, false, body.password)
      if (!ok) return status(HTTP_BAD_REQUEST, { error: "Invalid password" })
      return { ok: true }
    }
  )
