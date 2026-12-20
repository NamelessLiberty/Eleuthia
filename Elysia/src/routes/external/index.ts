import { Elysia, t } from "elysia"
import { HTTP_BAD_GATEWAY, HTTP_BAD_REQUEST, HTTP_NOT_FOUND } from "../../constants"
import { setSessionCookies } from "../../utils/cookies"
import type { CookieStore } from "../../utils/cookies"
import { authTokenResponseSchema } from "../auth/model"
import { externalCallbackQuerySchema, externalProviderParamsSchema, externalStartQuerySchema } from "./model"
import { createExternalAuthUrl, findEnabledProvider, getEnabledExternalProviders, handleExternalCallback } from "./service"

export const externalAuthRoutes = new Elysia({ name: "eleuthia-external-auth-routes", prefix: "/auth/external" })
  .get(
    "/providers",
    {
      response: t.Object({
        providers: t.Array(t.Object({ id: t.String(), name: t.String() })),
      }),
      detail: { summary: "List enabled external OAuth providers", tags: ["External OAuth"] },
    },
    () => ({
      providers: getEnabledExternalProviders().map((p) => ({ id: p.id, name: p.name })),
    })
  )
  .get(
    "/:provider",
    {
      params: externalProviderParamsSchema,
      query: externalStartQuerySchema,
      detail: { summary: "Start external OAuth login flow", tags: ["External OAuth"] },
    },
    async ({ params, query, redirect, status }) => {
      const provider = findEnabledProvider(params.provider)
      if (!provider) return status(HTTP_NOT_FOUND, { error: "External provider not found" })
      const authUrl = await createExternalAuthUrl(provider, query.redirectUri)
      if (query.mode === "json") {
        return { authorizationUrl: authUrl }
      }
      return redirect(authUrl)
    }
  )
  .get(
    "/:provider/callback",
    {
      params: externalProviderParamsSchema,
      query: externalCallbackQuerySchema,
      response: {
        200: t.Object({ auth: authTokenResponseSchema, redirectUri: t.String() }),
        400: t.Object({ error: t.String() }),
        404: t.Object({ error: t.String() }),
        502: t.Object({ error: t.String() }),
      },
      detail: { summary: "Handle external OAuth provider callback", tags: ["External OAuth"] },
    },
    async ({ params, query, request, cookie, status }) => {
      const provider = findEnabledProvider(params.provider)
      if (!provider) return status(HTTP_NOT_FOUND, { error: "External provider not found" })

      const result = await handleExternalCallback(provider, query.code, query.state, {
        userAgent: request.headers.get("user-agent"),
        ipAddress: request.headers.get("x-forwarded-for"),
      })

      if (!result.ok) {
        const code = result.error.includes("state") ? HTTP_BAD_REQUEST : HTTP_BAD_GATEWAY
        return status(code, { error: result.error })
      }

      setSessionCookies(cookie as unknown as CookieStore, result.session)
      return {
        auth: {
          accessToken: result.session.accessToken,
          refreshToken: result.session.refreshToken,
          expiresAt: result.session.expiresAt,
          user: result.session.user,
        },
        redirectUri: result.redirectUri,
      }
    }
  )
