import { t } from "elysia"
import type { UnwrapSchema } from "elysia"

export const emailConfigPublicSchema = t.Object({
  sendEmails: t.Boolean(),
  logEmailContent: t.Boolean(),
  smtpHost: t.String(),
  smtpPort: t.Number(),
  smtpSecure: t.Boolean(),
  smtpUser: t.String(),
  hasSmtpPassword: t.Boolean(),
  fromEmail: t.String(),
  fromName: t.String(),
})

export const updateEmailConfigBodySchema = t.Object({
  sendEmails: t.Boolean(),
  logEmailContent: t.Boolean(),
  smtpHost: t.String(),
  smtpPort: t.Number({ minimum: 1, maximum: 65535 }),
  smtpSecure: t.Boolean(),
  smtpUser: t.String(),
  smtpPassword: t.Optional(t.String()),
  fromEmail: t.String(),
  fromName: t.String(),
})

export const testEmailBodySchema = t.Object({
  to: t.Optional(t.String()),
})

export const testEmailResponseSchema = t.Object({
  sent: t.Boolean(),
  logged: t.Boolean(),
  error: t.Optional(t.String()),
})

export type EmailConfigPublic = UnwrapSchema<typeof emailConfigPublicSchema>
export type UpdateEmailConfigBody = UnwrapSchema<typeof updateEmailConfigBodySchema>
