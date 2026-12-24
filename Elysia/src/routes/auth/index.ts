import { Elysia, t } from "elysia"
import { COOKIE_ACCESS_TOKEN, COOKIE_REFRESH_TOKEN, HTTP_BAD_REQUEST, HTTP_CONFLICT, HTTP_CREATED, HTTP_FORBIDDEN, HTTP_UNAUTHORIZED } from "../../constants"
import { extractTokenFromHeaders, sessionPlugin } from "../../plugins/session"
import { clearSessionCookies, setSessionCookies } from "../../utils/cookies"
import type { CookieStore } from "../../utils/cookies"
import { authTokenResponseSchema, loginBodySchema, mfaMethodSchema, refreshBodySchema, registerBodySchema, sessionUserSchema, verifyBodySchema, verifyResponseSchema } from "./model"
import { checkAvailability, loginUser, logoutSession, refreshSession, registerUser, sendLoginEmailMfa, verifyRequestCredential } from "./service"

export const authRoutes = new Elysia({ name: "eleuthia-auth-routes", prefix: "/auth" })
  .use(sessionPlugin)
  .post(
    "/check-availability",
    {
      body: t.Object({
        username: t.Optional(t.String()),
        email: t.Optional(t.String()),
      }),
      response: {
        200: t.Object({
          usernameTaken: t.Boolean(),
          emailTaken: t.Boolean(),
        }),
      },
      detail: { summary: "Check if username or email is already registered", tags: ["Auth"] },
    },
    async ({ body }) => checkAvailability(body)
  )
  .post(
    "/register",
    {
      body: registerBodySchema,
      response: {
        201: authTokenResponseSchema,
        400: t.Object({ error: t.String() }),
        403: t.Object({ error: t.String() }),
        409: t.Object({ error: t.String() }),
      },
      detail: { summary: "Register a new user", tags: ["Auth"] },
    },
    async ({ body, request, cookie, status }) => {
      const result = await registerUser(body, {
        userAgent: request.headers.get("user-agent"),
        ipAddress: request.headers.get("x-forwarded-for"),
      })
      if (!result.ok) {
        const codeMap = {
          BAD_REQUEST: HTTP_BAD_REQUEST,
          FORBIDDEN: HTTP_FORBIDDEN,
          CONFLICT: HTTP_CONFLICT,
        } as const
        return status(codeMap[result.code], { error: result.message })
      }
      setSessionCookies(cookie as unknown as CookieStore, result.data)
      return status(HTTP_CREATED, {
        accessToken: result.data.accessToken,
        refreshToken: result.data.refreshToken,
        expiresAt: result.data.expiresAt,
        user: result.data.user,
      })
    }
  )
  .post(
    "/login",
    {
      body: loginBodySchema,
      response: {
        200: authTokenResponseSchema,
        401: t.Object({
          error: t.String(),
          mfaRequired: t.Optional(t.Boolean()),
          mfaMethods: t.Optional(t.Array(mfaMethodSchema)),
        }),
      },
      detail: { summary: "Login with username and password", tags: ["Auth"] },
    },
    async ({ body, request, cookie, status }) => {
      const result = await loginUser(body, {
        userAgent: request.headers.get("user-agent"),
        ipAddress: request.headers.get("x-forwarded-for"),
      })
      if (!result.ok) {
        return status(HTTP_UNAUTHORIZED, {
          error: result.message,
          mfaRequired: result.code === "MFA_REQUIRED",
          mfaMethods: result.mfaMethods,
        })
      }
      setSessionCookies(cookie as unknown as CookieStore, result.data)
      return {
        accessToken: result.data.accessToken,
        refreshToken: result.data.refreshToken,
        expiresAt: result.data.expiresAt,
        user: result.data.user,
      }
    }
  )
  .post(
    "/login/email-2fa",
    {
      body: t.Object({
        username: t.String({ minLength: 1 }),
        password: t.String({ minLength: 1 }),
      }),
      response: {
        200: t.Object({ challengeId: t.String(), expiresAt: t.String() }),
        401: t.Object({ error: t.String() }),
      },
      detail: { summary: "Send an email 2FA code during login", tags: ["Auth"] },
    },
    async ({ body, status }) => {
      const result = await sendLoginEmailMfa(body)
      if (!result.ok) {
        return status(HTTP_UNAUTHORIZED, { error: result.message })
      }
      return { challengeId: result.challengeId, expiresAt: result.expiresAt }
    }
  )
  .post(
    "/refresh",
    {
      body: refreshBodySchema,
      response: {
        200: authTokenResponseSchema,
        401: t.Object({ error: t.String() }),
      },
      detail: { summary: "Refresh access and refresh tokens", tags: ["Auth"] },
    },
    async ({ body, request, cookie, status }) => {
      const rawCookie = cookie[COOKIE_REFRESH_TOKEN]?.value
      const token = body.refreshToken ?? (typeof rawCookie === "string" ? rawCookie : undefined)
      if (!token) {
        return status(HTTP_UNAUTHORIZED, { error: "Missing refresh token" })
      }
      const result = await refreshSession(token, {
        userAgent: request.headers.get("user-agent"),
        ipAddress: request.headers.get("x-forwarded-for"),
      })
      if (!result.ok) {
        return status(HTTP_UNAUTHORIZED, { error: result.message })
      }
      setSessionCookies(cookie as unknown as CookieStore, result.data)
      return {
        accessToken: result.data.accessToken,
        refreshToken: result.data.refreshToken,
        expiresAt: result.data.expiresAt,
        user: result.data.user,
      }
    }
  )
  .post(
    "/logout",
    {
      response: t.Object({ ok: t.Boolean() }),
      detail: { summary: "Logout current session", tags: ["Auth"] },
    },
    async ({ session, cookie }) => {
      await logoutSession(session.token)
      clearSessionCookies(cookie as unknown as CookieStore)
      return { ok: true }
    }
  )
  .get(
    "/session",
    {
      response: t.Object({
        authenticated: t.Boolean(),
        isService: t.Boolean(),
        authKind: t.Nullable(t.Union([t.Literal("session"), t.Literal("apiKey"), t.Literal("oauth"), t.Literal("service")])),
        sessionId: t.Nullable(t.String()),
        user: t.Nullable(sessionUserSchema),
      }),
      detail: { summary: "Get current session state", tags: ["Auth"] },
    },
    async ({ session, request, cookie }) => {
      if (session.isAuthenticated) {
        return {
          authenticated: true,
          isService: session.isService,
          authKind: session.authKind,
          sessionId: session.sessionId,
          user: session.user,
        }
      }

      const rawRefresh = cookie[COOKIE_REFRESH_TOKEN]?.value
      const refreshToken = typeof rawRefresh === "string" ? rawRefresh : undefined
      if (refreshToken) {
        const refreshed = await refreshSession(refreshToken, {
          userAgent: request.headers.get("user-agent"),
          ipAddress: request.headers.get("x-forwarded-for"),
        })
        if (refreshed.ok) {
          setSessionCookies(cookie as unknown as CookieStore, refreshed.data)
          return {
            authenticated: true,
            isService: session.isService,
            authKind: "session" as const,
            sessionId: null,
            user: refreshed.data.user,
          }
        }
      }

      if (cookie[COOKIE_ACCESS_TOKEN]?.value || cookie[COOKIE_REFRESH_TOKEN]?.value) {
        clearSessionCookies(cookie as unknown as CookieStore)
      }

      return {
        authenticated: false,
        isService: session.isService,
        authKind: session.authKind,
        sessionId: null,
        user: null,
      }
    }
  )
  .post(
    "/verify",
    {
      body: t.Optional(verifyBodySchema),
      response: verifyResponseSchema,
      detail: { summary: "Verify token, API key, OAuth token, or service secret", tags: ["Auth"] },
    },
    async ({ body, request, cookie }) => {
      const rawCookie = cookie[COOKIE_ACCESS_TOKEN]?.value
      const cookieToken = typeof rawCookie === "string" ? rawCookie : undefined
      const token = body?.token ?? extractTokenFromHeaders(request.headers, cookieToken)
      return verifyRequestCredential(token, request.headers, body?.appId)
    }
  )
