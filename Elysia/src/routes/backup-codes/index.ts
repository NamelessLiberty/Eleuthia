import { Elysia, t } from "elysia"
import { HTTP_BAD_REQUEST } from "../../constants"
import { sessionPlugin } from "../../plugins/session"
import { backupCodeVerifyBodySchema } from "./model"
import { getBackupCodeCount, regenerateBackupCodes, verifyAndConsumeBackupCode } from "./service"

export const backupCodeRoutes = new Elysia({ name: "eleuthia-backup-code-routes", prefix: "/auth/backup-codes" })
  .use(sessionPlugin)
  .get(
    "/",
    {
      requireAuth: true,
      response: t.Object({ remainingCount: t.Number() }),
      detail: { summary: "Get remaining backup code count", tags: ["MFA - Backup Codes"] },
    },
    async ({ session }) => {
      const user = session.requireUser()
      const remainingCount = await getBackupCodeCount(user.id)
      return { remainingCount }
    }
  )
  .post(
    "/regenerate",
    {
      requireAuth: true,
      body: t.Object({ password: t.String({ minLength: 1 }) }),
      response: {
        200: t.Object({ codes: t.Array(t.String()) }),
        400: t.Object({ error: t.String() }),
      },
      detail: { summary: "Regenerate backup codes", tags: ["MFA - Backup Codes"] },
    },
    async ({ body, session, status }) => {
      const user = session.requireUser()
      const codes = await regenerateBackupCodes(user.id, body.password)
      if (!codes) return status(HTTP_BAD_REQUEST, { error: "Invalid password" })
      return { codes }
    }
  )
  .post(
    "/verify",
    {
      requireAuth: true,
      body: backupCodeVerifyBodySchema,
      response: {
        200: t.Object({ ok: t.Boolean() }),
        400: t.Object({ error: t.String() }),
      },
      detail: { summary: "Verify and consume a backup code", tags: ["MFA - Backup Codes"] },
    },
    async ({ body, session, status }) => {
      const user = session.requireUser()
      const valid = await verifyAndConsumeBackupCode(user.id, body.code)
      if (!valid) return status(HTTP_BAD_REQUEST, { error: "Invalid backup code" })
      return { ok: true }
    }
  )
