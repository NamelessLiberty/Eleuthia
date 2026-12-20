import { t } from "elysia"

export const externalProviderParamsSchema = t.Object({
  provider: t.String({ minLength: 1 }),
})

export const externalCallbackQuerySchema = t.Object({
  code: t.String({ minLength: 1 }),
  state: t.String({ minLength: 1 }),
})

export const externalStartQuerySchema = t.Object({
  redirectUri: t.Optional(t.String()),
  mode: t.Optional(t.Union([t.Literal("redirect"), t.Literal("json")])),
})
