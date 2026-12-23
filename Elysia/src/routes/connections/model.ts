import { t } from "elysia"

export const visibilitySchema = t.Union([
  t.Literal("private"),
  t.Literal("friends"),
  t.Literal("public"),
])

export const providerParamsSchema = t.Object({
  provider: t.String({ minLength: 1 }),
})

export const connectionIdParamsSchema = t.Object({
  id: t.String({ minLength: 1 }),
})

export const updateProviderConfigBodySchema = t.Object({
  enabled: t.Optional(t.Boolean()),
  clientId: t.Optional(t.String()),
  clientSecret: t.Optional(t.String()),
  apiUrl: t.Optional(t.Union([t.String(), t.Null()])),
})

export const startOAuthBodySchema = t.Object({
  redirectUri: t.Optional(t.String()),
  label: t.Optional(t.String()),
  apiUrl: t.Optional(t.String()),
})

export const createCredentialConnectionBodySchema = t.Object({
  label: t.Optional(t.String()),
  apiUrl: t.Optional(t.String()),
  isDefault: t.Optional(t.Boolean()),
  credentials: t.Record(t.String(), t.String()),
})

export const updateConnectionBodySchema = t.Object({
  label: t.Optional(t.Union([t.String(), t.Null()])),
  isDefault: t.Optional(t.Boolean()),
  apiUrl: t.Optional(t.Union([t.String(), t.Null()])),
  visibility: t.Optional(visibilitySchema),
  showOnProfile: t.Optional(t.Boolean()),
  syncProfile: t.Optional(t.Boolean()),
  settings: t.Optional(t.Record(t.String(), t.Unknown())),
})

export const oauthCallbackQuerySchema = t.Object({
  code: t.Optional(t.String()),
  token: t.Optional(t.String()),
  state: t.Optional(t.String()),
  error: t.Optional(t.String()),
})

export const serviceCredentialQuerySchema = t.Object({
  userId: t.String({ minLength: 1 }),
  connectionId: t.Optional(t.String()),
})
