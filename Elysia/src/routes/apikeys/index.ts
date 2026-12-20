import { Elysia, t } from "elysia"
import { HTTP_CREATED, HTTP_NOT_FOUND } from "../../constants"
import { sessionPlugin } from "../../plugins/session"
import { apiKeyItemSchema, createApiKeyBodySchema, createApiKeyResponseSchema, updateApiKeyBodySchema } from "./model"
import { createApiKey, deleteApiKey, listApiKeys, rotateApiKey, updateApiKey } from "./service"

export const apiKeyRoutes = new Elysia({ name: "eleuthia-apikey-routes", prefix: "/auth/apikeys" })
  .use(sessionPlugin)
  .get(
    "/",
    {
      requireAuth: true,
      response: t.Object({ apiKeys: t.Array(apiKeyItemSchema) }),
      detail: { summary: "List API keys", tags: ["API Keys"] },
    },
    async ({ session }) => {
      const user = session.requireUser()
      const apiKeys = await listApiKeys(user.id)
      return { apiKeys }
    }
  )
  .post(
    "/",
    {
      requireAuth: true,
      body: createApiKeyBodySchema,
      response: { 201: createApiKeyResponseSchema },
      detail: { summary: "Create an API key", tags: ["API Keys"] },
    },
    async ({ body, session, status }) => {
      const user = session.requireUser()
      const created = await createApiKey(user.id, body)
      return status(HTTP_CREATED, created)
    }
  )
  .patch(
    "/:keyId",
    {
      requireAuth: true,
      params: t.Object({ keyId: t.String({ minLength: 1 }) }),
      body: updateApiKeyBodySchema,
      response: {
        200: t.Object({ apiKey: apiKeyItemSchema }),
        404: t.Object({ error: t.String() }),
      },
      detail: { summary: "Update an API key", tags: ["API Keys"] },
    },
    async ({ params, body, session, status }) => {
      const user = session.requireUser()
      const updated = await updateApiKey(user.id, params.keyId, body)
      if (!updated) return status(HTTP_NOT_FOUND, { error: "API key not found" })
      return { apiKey: updated }
    }
  )
  .post(
    "/:keyId/rotate",
    {
      requireAuth: true,
      params: t.Object({ keyId: t.String({ minLength: 1 }) }),
      response: {
        200: createApiKeyResponseSchema,
        404: t.Object({ error: t.String() }),
      },
      detail: { summary: "Rotate an API key", tags: ["API Keys"] },
    },
    async ({ params, session, status }) => {
      const user = session.requireUser()
      const rotated = await rotateApiKey(user.id, params.keyId)
      if (!rotated) return status(HTTP_NOT_FOUND, { error: "API key not found" })
      return rotated
    }
  )
  .delete(
    "/:keyId",
    {
      requireAuth: true,
      params: t.Object({ keyId: t.String({ minLength: 1 }) }),
      response: {
        200: t.Object({ ok: t.Boolean() }),
        404: t.Object({ error: t.String() }),
      },
      detail: { summary: "Delete an API key", tags: ["API Keys"] },
    },
    async ({ params, session, status }) => {
      const user = session.requireUser()
      const deleted = await deleteApiKey(user.id, params.keyId)
      if (!deleted) return status(HTTP_NOT_FOUND, { error: "API key not found" })
      return { ok: true }
    }
  )
