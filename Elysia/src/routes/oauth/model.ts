import { t } from "elysia"
import type { UnwrapSchema } from "elysia"

export const authorizeQuerySchema = t.Object({
  client_id: t.String({ minLength: 1 }),
  redirect_uri: t.String({ minLength: 1 }),
  response_type: t.Literal("code"),
  state: t.Optional(t.String()),
  code_challenge: t.Optional(t.String()),
  code_challenge_method: t.Optional(t.Union([t.Literal("S256"), t.Literal("plain")])),
  nonce: t.Optional(t.String()),
})

export const authorizePostBodySchema = t.Object({
  client_id: t.String({ minLength: 1 }),
  redirect_uri: t.String({ minLength: 1 }),
  state: t.Optional(t.String()),
  code_challenge: t.Optional(t.String()),
  code_challenge_method: t.Optional(t.Union([t.Literal("S256"), t.Literal("plain")])),
  nonce: t.Optional(t.String()),
  approved: t.Boolean(),
})

export const tokenBodySchema = t.Object({
  grant_type: t.Union([t.Literal("authorization_code"), t.Literal("refresh_token")]),
  code: t.Optional(t.String()),
  redirect_uri: t.Optional(t.String()),
  client_id: t.Optional(t.String()),
  client_secret: t.Optional(t.String()),
  code_verifier: t.Optional(t.String()),
  refresh_token: t.Optional(t.String()),
})

export const revokeBodySchema = t.Object({
  token: t.String({ minLength: 1 }),
})

export const createOAuthClientBodySchema = t.Object({
  name: t.String({ minLength: 1, maxLength: 64 }),
  redirectUris: t.Array(t.String({ minLength: 1 }), { minItems: 1 }),
  grantTypes: t.Optional(t.Array(t.String())),
  isPublic: t.Optional(t.Boolean()),
})

export const updateOAuthClientBodySchema = t.Object({
  name: t.Optional(t.String({ minLength: 1, maxLength: 64 })),
  redirectUris: t.Optional(t.Array(t.String({ minLength: 1 }), { minItems: 1 })),
  grantTypes: t.Optional(t.Array(t.String())),
})

export type AuthorizeQuery = UnwrapSchema<typeof authorizeQuerySchema>
export type AuthorizePostBody = UnwrapSchema<typeof authorizePostBodySchema>
export type TokenBody = UnwrapSchema<typeof tokenBodySchema>
export type CreateOAuthClientBody = UnwrapSchema<typeof createOAuthClientBodySchema>
export type UpdateOAuthClientBody = UnwrapSchema<typeof updateOAuthClientBodySchema>
