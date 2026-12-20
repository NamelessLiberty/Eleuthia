import { Elysia, t } from "elysia"
import { HTTP_BAD_REQUEST, HTTP_CREATED, HTTP_NOT_FOUND, HTTP_UNAUTHORIZED } from "../../constants"
import { sessionPlugin } from "../../plugins/session"
import { setSessionCookies } from "../../utils/cookies"
import type { CookieStore } from "../../utils/cookies"
import { authTokenResponseSchema } from "../auth/model"
import {
  passkeyItemSchema,
  passkeyLoginOptionsBodySchema,
  passkeyLoginVerifyBodySchema,
  passkeyRegisterVerifyBodySchema,
} from "./model"
import {
  createPasskeyLoginOptions,
  createPasskeyRegisterOptions,
  deleteUserPasskey,
  listUserPasskeys,
  verifyPasskeyLogin,
  verifyPasskeyRegistration,
} from "./service"

export const passkeyRoutes = new Elysia({ name: "eleuthia-passkey-routes", prefix: "/auth/passkeys" })
  .use(sessionPlugin)
  .post(
    "/register/options",
    {
      requireAuth: true,
      detail: { summary: "Get passkey registration options", tags: ["Passkeys"] },
    },
    async ({ session, request }) => {
      const user = session.requireUser()
      const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host")
      return createPasskeyRegisterOptions(user.id, user.username, host)
    }
  )
  .post(
    "/register/verify",
    {
      requireAuth: true,
      body: passkeyRegisterVerifyBodySchema,
      response: {
        201: t.Object({ passkey: passkeyItemSchema }),
        400: t.Object({ error: t.String() }),
      },
      detail: { summary: "Verify and store a new passkey", tags: ["Passkeys"] },
    },
    async ({ body, session, status }) => {
      const user = session.requireUser()
      const passkey = await verifyPasskeyRegistration(user.id, body)
      if (!passkey) return status(HTTP_BAD_REQUEST, { error: "Invalid or expired passkey challenge" })
      return status(HTTP_CREATED, { passkey })
    }
  )
  .post(
    "/login/options",
    {
      body: t.Optional(passkeyLoginOptionsBodySchema),
      detail: { summary: "Get passkey login options", tags: ["Passkeys"] },
    },
    async ({ body, request }) => {
      const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host")
      return createPasskeyLoginOptions(body?.username, host)
    }
  )
  .post(
    "/login/verify",
    {
      body: passkeyLoginVerifyBodySchema,
      response: {
        200: authTokenResponseSchema,
        401: t.Object({ error: t.String() }),
      },
      detail: { summary: "Verify passkey login and issue session", tags: ["Passkeys"] },
    },
    async ({ body, request, cookie, status }) => {
      const issued = await verifyPasskeyLogin(body, {
        userAgent: request.headers.get("user-agent"),
        ipAddress: request.headers.get("x-forwarded-for"),
      })
      if (!issued) return status(HTTP_UNAUTHORIZED, { error: "Invalid passkey assertion" })
      setSessionCookies(cookie as unknown as CookieStore, issued)
      return {
        accessToken: issued.accessToken,
        refreshToken: issued.refreshToken,
        expiresAt: issued.expiresAt,
        user: issued.user,
      }
    }
  )
  .get(
    "/",
    {
      requireAuth: true,
      response: t.Object({ passkeys: t.Array(passkeyItemSchema) }),
      detail: { summary: "List registered passkeys", tags: ["Passkeys"] },
    },
    async ({ session }) => {
      const user = session.requireUser()
      const passkeys = await listUserPasskeys(user.id)
      return { passkeys }
    }
  )
  .delete(
    "/:id",
    {
      requireAuth: true,
      params: t.Object({ id: t.String({ minLength: 1 }) }),
      body: t.Object({ password: t.String({ minLength: 1 }) }),
      response: {
        200: t.Object({ ok: t.Boolean() }),
        400: t.Object({ error: t.String() }),
        404: t.Object({ error: t.String() }),
      },
      detail: { summary: "Delete a passkey", tags: ["Passkeys"] },
    },
    async ({ params, body, session, status }) => {
      const user = session.requireUser()
      const result = await deleteUserPasskey(user.id, params.id, body.password)
      if (result === "bad_password") return status(HTTP_BAD_REQUEST, { error: "Invalid password" })
      if (result === "not_found") return status(HTTP_NOT_FOUND, { error: "Passkey not found" })
      return { ok: true }
    }
  )
