import { t } from "elysia"
import type { UnwrapSchema } from "elysia"
import { ErrorResponse } from "@namelessliberty/shared/auth"

export const EmailConfigPublicSchema = t.Object({
    sendEmails: t.Boolean(),
    logEmailContent: t.Boolean(),
    smtpHost: t.String({ maxLength: 255 }),
    smtpPort: t.Integer({ minimum: 1, maximum: 65_535 }),
    smtpSecure: t.Boolean(),
    smtpUser: t.String({ maxLength: 255 }),
    hasSmtpPassword: t.Boolean(),
    fromEmail: t.String({ maxLength: 254 }),
    fromName: t.String({ maxLength: 120 }),
})

export const AdminEmailModel = {
    GetResponse: EmailConfigPublicSchema,
    PutBody: t.Object({
        sendEmails: t.Boolean(),
        logEmailContent: t.Boolean(),
        smtpHost: t.String({ maxLength: 255 }),
        smtpPort: t.Integer({ minimum: 1, maximum: 65_535 }),
        smtpSecure: t.Boolean(),
        smtpUser: t.String({ maxLength: 255 }),
        smtpPassword: t.Optional(t.String({ maxLength: 512 })),
        fromEmail: t.String({ maxLength: 254 }),
        fromName: t.String({ maxLength: 120 }),
    }),
    PutResponse: EmailConfigPublicSchema,
    TestPostBody: t.Object({
        to: t.Optional(t.String({ format: "email", maxLength: 254 })),
    }),
    TestPostResponse: t.Object({
        sent: t.Boolean(),
        logged: t.Boolean(),
        error: t.Optional(t.String({ maxLength: 500 })),
    }),
}

export type EmailConfigPublic = UnwrapSchema<typeof EmailConfigPublicSchema>
export type UpdateEmailConfigBody = UnwrapSchema<typeof AdminEmailModel.PutBody>

export const adminEmailModels = {
    "Common.Error": ErrorResponse,
    "AdminEmail.Config": EmailConfigPublicSchema,
    "AdminEmail.Put.Body": AdminEmailModel.PutBody,
    "AdminEmail.TestPost.Body": AdminEmailModel.TestPostBody,
    "AdminEmail.TestPost.Response": AdminEmailModel.TestPostResponse,
}
