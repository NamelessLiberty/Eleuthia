import { Elysia, t } from "elysia"
import { HTTP_BAD_REQUEST, HTTP_CREATED, HTTP_NOT_FOUND, HTTP_UNAUTHORIZED } from "../../constants"
import { sessionPlugin } from "../../plugins/session"
import { db } from "../../prisma/db"
import {
  authorizePostBodySchema,
  authorizeQuerySchema,
  createOAuthClientBodySchema,
  revokeBodySchema,
  tokenBodySchema,
  updateOAuthClientBodySchema,
} from "./model"
import {
  createOAuthClient,
  deleteOAuthClient,
  exchangeOAuthToken,
  issueAuthorizationCode,
  listOAuthClients,
  revokeOAuthToken,
  updateOAuthClient,
  validateAuthorizeRequest,
} from "./service"

export const oauthRoutes = new Elysia({ name: "eleuthia-oauth-routes", prefix: "/oauth" })
  .use(sessionPlugin)
  .get(
    "/authorize",
    {
      query: authorizeQuerySchema,
      detail: { summary: "OAuth 2.0 / OIDC authorization endpoint", tags: ["OAuth"] },
    },
    async ({ query, session, status }) => {
      const validation = await validateAuthorizeRequest(query.client_id, query.redirect_uri)
      if (!validation.ok) {
        return status(HTTP_BAD_REQUEST, { error: validation.error })
      }
      if (!session.isAuthenticated || !session.user) {
        return status(HTTP_UNAUTHORIZED, { error: "Authentication required" })
      }
      const consent = await db.orm.oauth_consents.where({ userId: session.user.id, clientId: validation.client.clientId }).first()
      if (!consent) {
        return {
          consentRequired: true,
          client: {
            clientId: validation.client.clientId,
            name: validation.client.name,
          },
        }
      }
      return issueAuthorizationCode({
        clientId: validation.client.clientId,
        userId: session.user.id,
        redirectUri: query.redirect_uri,
        codeChallenge: query.code_challenge,
        codeChallengeMethod: query.code_challenge_method,
        nonce: query.nonce,
        state: query.state,
      })
    }
  )
  .post(
    "/authorize",
    {
      requireAuth: true,
      body: authorizePostBodySchema,
      detail: { summary: "Approve or deny OAuth 2.0 authorization", tags: ["OAuth"] },
    },
    async ({ body, session, status }) => {
      const user = session.requireUser()
      const validation = await validateAuthorizeRequest(body.client_id, body.redirect_uri)
      if (!validation.ok) {
        return status(HTTP_BAD_REQUEST, { error: validation.error })
      }
      if (!body.approved) {
        const denyUrl = new URL(body.redirect_uri)
        denyUrl.searchParams.set("error", "access_denied")
        if (body.state) denyUrl.searchParams.set("state", body.state)
        return { approved: false, redirectTo: denyUrl.toString() }
      }
      const issued = await issueAuthorizationCode({
        clientId: validation.client.clientId,
        userId: user.id,
        redirectUri: body.redirect_uri,
        codeChallenge: body.code_challenge,
        codeChallengeMethod: body.code_challenge_method,
        nonce: body.nonce,
        state: body.state,
      })
      return { approved: true, ...issued }
    }
  )
  .post(
    "/token",
    {
      body: tokenBodySchema,
      detail: { summary: "OAuth 2.0 / OIDC token endpoint", tags: ["OAuth"] },
    },
    async ({ body, request, status }) => {
      const result = await exchangeOAuthToken(request.headers, body)
      if (!result.ok) {
        return status(HTTP_BAD_REQUEST, {
          error: result.error,
          error_description: result.errorDescription,
        })
      }
      return result.tokens
    }
  )
  .get(
    "/userinfo",
    {
      requireAuth: true,
      detail: { summary: "OIDC UserInfo endpoint", tags: ["OAuth"] },
    },
    ({ session }) => {
      const user = session.requireUser()
      return {
        sub: user.id,
        preferred_username: user.username,
        email: user.email,
      }
    }
  )
  .post(
    "/revoke",
    {
      body: revokeBodySchema,
      response: t.Object({ ok: t.Boolean() }),
      detail: { summary: "Revoke an OAuth access or refresh token", tags: ["OAuth"] },
    },
    async ({ body }) => {
      await revokeOAuthToken(body.token)
      return { ok: true }
    }
  )
  .get(
    "/clients",
    {
      requireAuth: true,
      detail: { summary: "List owned OAuth clients", tags: ["OAuth Clients"] },
    },
    async ({ session }) => {
      const user = session.requireUser()
      const clients = await listOAuthClients(user.id)
      return { clients }
    }
  )
  .post(
    "/clients",
    {
      requireAuth: true,
      body: createOAuthClientBodySchema,
      detail: { summary: "Create an OAuth client", tags: ["OAuth Clients"] },
    },
    async ({ body, session, status }) => {
      const user = session.requireUser()
      const created = await createOAuthClient(user.id, body)
      return status(HTTP_CREATED, created)
    }
  )
  .patch(
    "/clients/:clientId",
    {
      requireAuth: true,
      params: t.Object({ clientId: t.String({ minLength: 1 }) }),
      body: updateOAuthClientBodySchema,
      detail: { summary: "Update an OAuth client", tags: ["OAuth Clients"] },
    },
    async ({ params, body, session, status }) => {
      const user = session.requireUser()
      const updated = await updateOAuthClient(user.id, params.clientId, body)
      if (!updated) return status(HTTP_NOT_FOUND, { error: "OAuth client not found" })
      return { client: updated }
    }
  )
  .delete(
    "/clients/:clientId",
    {
      requireAuth: true,
      params: t.Object({ clientId: t.String({ minLength: 1 }) }),
      detail: { summary: "Delete an OAuth client", tags: ["OAuth Clients"] },
    },
    async ({ params, session, status }) => {
      const user = session.requireUser()
      const deleted = await deleteOAuthClient(user.id, params.clientId)
      if (!deleted) return status(HTTP_NOT_FOUND, { error: "OAuth client not found" })
      return { ok: true }
    }
  )
