import { t } from "elysia"
import type { UnwrapSchema } from "elysia"

export const createApiKeyBodySchema = t.Object({
  name: t.String({ minLength: 1, maxLength: 64 }),
  expiresAt: t.Optional(t.String()),
})

export const updateApiKeyBodySchema = t.Object({
  name: t.Optional(t.String({ minLength: 1, maxLength: 64 })),
  disabled: t.Optional(t.Boolean()),
})

export const apiKeyItemSchema = t.Object({
  id: t.String(),
  name: t.String(),
  prefix: t.String(),
  disabled: t.Boolean(),
  expiresAt: t.Nullable(t.String()),
  lastUsedAt: t.Nullable(t.String()),
  createdAt: t.String(),
})

export const createApiKeyResponseSchema = t.Object({
  apiKey: apiKeyItemSchema,
  key: t.String(),
})

export type CreateApiKeyBody = UnwrapSchema<typeof createApiKeyBodySchema>
export type UpdateApiKeyBody = UnwrapSchema<typeof updateApiKeyBodySchema>
