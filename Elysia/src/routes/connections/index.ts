import { Elysia } from "elysia"
import { HTTP_BAD_REQUEST, HTTP_NOT_FOUND, HTTP_UNAUTHORIZED } from "../../constants"
import { sessionPlugin } from "../../plugins/session"
import { db } from "../../prisma/db"
import {
  connectionIdParamsSchema,
  createCredentialConnectionBodySchema,
  oauthCallbackQuerySchema,
  providerParamsSchema,
  serviceCredentialQuerySchema,
  startOAuthBodySchema,
  updateConnectionBodySchema,
  updateProviderConfigBodySchema,
} from "./model"
import {
  createCredentialConnection,
  getServiceConnectionCredential,
  handleConnectionOAuthCallback,
  listProvidersWithConfig,
  serializeConnection,
  startConnectionOAuth,
  syncConnectionProfile,
  updateProviderConfig,
} from "./service"

const HTTP_TOO_MANY_REQUESTS = 429

export const connectionRoutes = new Elysia({ name: "eleuthia-connection-routes", prefix: "/connections" })
  .use(sessionPlugin)
  .get(
    "/providers",
    {
      detail: { summary: "List all supported connection providers and configuration status", tags: ["Connections"] },
    },
    async () => ({
      providers: await listProvidersWithConfig(),
    })
  )
  .put(
    "/providers/:provider",
    {
      requireAuth: true,
      params: providerParamsSchema,
      body: updateProviderConfigBodySchema,
      detail: { summary: "Update provider OAuth credentials, enabled flag, or custom API URL", tags: ["Connections"] },
    },
    async ({ params, body, status }) => {
      const updated = await updateProviderConfig(params.provider, body)
      if (!updated) return status(HTTP_NOT_FOUND, { error: "Unknown connection provider" })
      return { success: true, providers: await listProvidersWithConfig() }
    }
  )
  .get(
    "/",
    {
      requireAuth: true,
      detail: { summary: "List current user's external connections", tags: ["Connections"] },
    },
    async ({ session }) => {
      const user = session.requireUser()
      const rows = await db.orm.connections.where({ userId: user.id }).all()
      return { connections: rows.map(serializeConnection) }
    }
  )
  .post(
    "/:provider/oauth/start",
    {
      requireAuth: true,
      params: providerParamsSchema,
      body: startOAuthBodySchema,
      detail: { summary: "Start OAuth2 linking flow for a connection provider", tags: ["Connections"] },
    },
    async ({ params, body, session, status }) => {
      const user = session.requireUser()
      const res = await startConnectionOAuth(user.id, params.provider, body)
      if (!res.ok) return status(HTTP_BAD_REQUEST, { error: res.error })
      return { authorizationUrl: res.authorizationUrl }
    }
  )
  .get(
    "/:provider/oauth/callback",
    {
      params: providerParamsSchema,
      query: oauthCallbackQuerySchema,
      detail: { summary: "Complete OAuth2 connection linking callback", tags: ["Connections"] },
    },
    async ({ params, query, redirect, status }) => {
      const code = query.code ?? query.token
      if (query.error || !code || !query.state) {
        return status(HTTP_BAD_REQUEST, { error: query.error ?? "Missing code or state" })
      }
      const res = await handleConnectionOAuthCallback(params.provider, code, query.state)
      if (!res.ok) return status(HTTP_BAD_REQUEST, { error: res.error })
      return redirect(res.redirectUri)
    }
  )
  .post(
    "/:provider",
    {
      requireAuth: true,
      params: providerParamsSchema,
      body: createCredentialConnectionBodySchema,
      detail: { summary: "Connect an API-key or credentials-based provider", tags: ["Connections"] },
    },
    async ({ params, body, session, status }) => {
      const user = session.requireUser()
      try {
        const res = await createCredentialConnection(user.id, params.provider, body)
        if (!res.ok) return status(HTTP_BAD_REQUEST, { error: res.error })
        return { success: true, connection: res.connection }
      } catch (err) {
        return status(HTTP_BAD_REQUEST, {
          error: err instanceof Error ? err.message : "Failed to verify connection credentials",
        })
      }
    }
  )
  .patch(
    "/:id",
    {
      requireAuth: true,
      params: connectionIdParamsSchema,
      body: updateConnectionBodySchema,
      detail: { summary: "Update connection label, default flag, API URL, privacy, or settings", tags: ["Connections"] },
    },
    async ({ params, body, session, status }) => {
      const user = session.requireUser()
      const row = await db.orm.connections.where({ id: params.id }).first()
      if (!row || row.userId !== user.id) {
        return status(HTTP_NOT_FOUND, { error: "Connection not found" })
      }

      if (body.isDefault) {
        const siblings = await db.orm.connections.where({ userId: user.id, provider: row.provider }).all()
        await Promise.all(
          siblings
            .filter((s) => s.id !== row.id && s.isDefault)
            .map((s) => db.orm.connections.where({ id: s.id }).updateFirst({ isDefault: false }))
        )
      }

      await db.orm.connections.where({ id: row.id }).updateFirst({
        label: body.label === undefined ? row.label : body.label,
        isDefault: body.isDefault ?? row.isDefault,
        apiUrl: body.apiUrl === undefined ? row.apiUrl : body.apiUrl,
        visibility: body.visibility ?? row.visibility,
        showOnProfile: body.showOnProfile ?? row.showOnProfile,
        syncProfile: body.syncProfile ?? row.syncProfile,
        settings: body.settings !== undefined ? (body.settings as never) : row.settings,
        updatedAt: new Date(),
      })

      const updated = await db.orm.connections.where({ id: row.id }).first()
      return { success: true, connection: serializeConnection(updated!) }
    }
  )
  .delete(
    "/:id",
    {
      requireAuth: true,
      params: connectionIdParamsSchema,
      detail: { summary: "Disconnect and delete a connection", tags: ["Connections"] },
    },
    async ({ params, session, status }) => {
      const user = session.requireUser()
      const row = await db.orm.connections.where({ id: params.id }).first()
      if (!row || row.userId !== user.id) {
        return status(HTTP_NOT_FOUND, { error: "Connection not found" })
      }
      await db.orm.connections.where({ id: row.id }).deleteFirst()
      return { success: true }
    }
  )
  .post(
    "/:id/sync",
    {
      requireAuth: true,
      params: connectionIdParamsSchema,
      detail: { summary: "Sync external profile for a connection (5-minute cooldown)", tags: ["Connections"] },
    },
    async ({ params, session, status }) => {
      const user = session.requireUser()
      try {
        const res = await syncConnectionProfile(user.id, params.id, true)
        if (!res.ok) {
          if (res.code === "COOLDOWN") {
            return status(HTTP_TOO_MANY_REQUESTS, { error: res.error, retryAfterSeconds: res.retryAfterSeconds })
          }
          return status(HTTP_NOT_FOUND, { error: res.error })
        }
        return { success: true, connection: res.connection }
      } catch (err) {
        return status(HTTP_BAD_REQUEST, { error: err instanceof Error ? err.message : "Sync failed" })
      }
    }
  )
  .get(
    "/:provider/credential",
    {
      params: providerParamsSchema,
      query: serviceCredentialQuerySchema,
      detail: { summary: "Internal service endpoint to retrieve auto-refreshed connection credentials", tags: ["Connections"] },
    },
    async ({ params, query, session, status }) => {
      if (!session.isService) {
        return status(HTTP_UNAUTHORIZED, { error: "Service secret required" })
      }
      const cred = await getServiceConnectionCredential(query.userId, params.provider, query.connectionId)
      if (!cred) return status(HTTP_NOT_FOUND, { error: "Connection not found" })
      return cred
    }
  )
