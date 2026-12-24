import { Elysia, t } from "elysia"
import { sessionPlugin } from "../../../plugins/session"
import { checkAdminRole } from "../users/service"
import { emailConfigPublicSchema, testEmailBodySchema, testEmailResponseSchema, updateEmailConfigBodySchema } from "./model"
import { getPublicEmailConfig, saveEmailConfig, sendEmail } from "./service"

export const adminEmailRoutes = new Elysia({ name: "eleuthia-admin-email-routes", prefix: "/admin/email" })
  .use(sessionPlugin)
  .get(
    "/",
    {
      response: {
        200: emailConfigPublicSchema,
        401: t.Object({ error: t.String() }),
        403: t.Object({ error: t.String() }),
      },
      detail: { summary: "Get email & SMTP settings (admin only)", tags: ["Admin"] },
    },
    async ({ session, status }) => {
      const denied = await checkAdminRole(session)
      if (denied) return status(denied.code, { error: denied.error })
      return getPublicEmailConfig()
    }
  )
  .put(
    "/",
    {
      body: updateEmailConfigBodySchema,
      response: {
        200: emailConfigPublicSchema,
        401: t.Object({ error: t.String() }),
        403: t.Object({ error: t.String() }),
      },
      detail: { summary: "Save encrypted email & SMTP settings (admin only)", tags: ["Admin"] },
    },
    async ({ session, body, status }) => {
      const denied = await checkAdminRole(session)
      if (denied) return status(denied.code, { error: denied.error })
      return saveEmailConfig(body)
    }
  )
  .post(
    "/test",
    {
      body: testEmailBodySchema,
      response: {
        200: testEmailResponseSchema,
        401: t.Object({ error: t.String() }),
        403: t.Object({ error: t.String() }),
      },
      detail: { summary: "Send or log a test email (admin only)", tags: ["Admin"] },
    },
    async ({ session, body, status }) => {
      const denied = await checkAdminRole(session)
      if (denied) return status(denied.code, { error: denied.error })
      const user = session.requireUser()
      const recipient = body.to?.trim() || user.email || user.username
      return sendEmail({
        to: recipient,
        subject: "Eleuthia Test Email",
        text: `This is a test email sent from Eleuthia Admin Email Settings at ${new Date().toISOString()}.`,
      })
    }
  )
