import { Elysia } from "elysia"
import { authGuardPlugin } from "@namelessliberty/shared/auth"
import { sessionPlugin } from "../../../libs/auth/index.ts"
import { adminEmailModels } from "./models.ts"
import { getPublicEmailConfig, saveEmailConfig, sendEmail } from "./service.ts"

export const adminEmailRoutes = new Elysia({
    name: "eleuthia-admin-email-routes",
    prefix: "/admin/email",
})
    .use(authGuardPlugin)
    .use(sessionPlugin)
    .model(adminEmailModels)
    .get(
        "/",
        {
            permissions: ["eleuthia.email.manage"],
            response: {
                200: "AdminEmail.Config",
                401: "Common.Error",
                403: "Common.Error",
            },
            detail: { summary: "Get email & SMTP settings", tags: ["Admin"] },
        },
        async () => getPublicEmailConfig(),
    )
    .put(
        "/",
        {
            permissions: ["eleuthia.email.manage"],
            body: "AdminEmail.Put.Body",
            response: {
                200: "AdminEmail.Config",
                401: "Common.Error",
                403: "Common.Error",
                422: "Common.Error",
            },
            detail: { summary: "Save encrypted email & SMTP settings", tags: ["Admin"] },
        },
        async ({ body }) => saveEmailConfig(body),
    )
    .post(
        "/test",
        {
            permissions: ["eleuthia.email.manage"],
            body: "AdminEmail.TestPost.Body",
            response: {
                200: "AdminEmail.TestPost.Response",
                400: "Common.Error",
                401: "Common.Error",
                403: "Common.Error",
                422: "Common.Error",
            },
            detail: { summary: "Send or log a test email", tags: ["Admin"] },
        },
        async ({ body, user, status }) => {
            const recipient = body.to?.trim() || user?.email || user?.username
            if (!recipient) {
                return status(400, { error: "Recipient email address is required" })
            }
            return sendEmail({
                to: recipient,
                subject: "Eleuthia Test Email",
                text: `This is a test email sent from Eleuthia Admin Email Settings at ${new Date().toISOString()}.`,
            })
        },
    )
