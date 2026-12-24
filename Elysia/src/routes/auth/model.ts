import { t } from "elysia"
import type { UnwrapSchema } from "elysia"
import { PASSWORD_MIN_LENGTH, USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH } from "../../constants"

export const registerBodySchema = t.Object({
  username: t.String({ minLength: USERNAME_MIN_LENGTH, maxLength: USERNAME_MAX_LENGTH }),
  email: t.String({ format: "email" }),
  password: t.String({ minLength: PASSWORD_MIN_LENGTH }),
})

export const mfaMethodSchema = t.Union([t.Literal("totp"), t.Literal("email"), t.Literal("backup"), t.Literal("passkey")])

export const loginBodySchema = t.Object({
  username: t.String({ minLength: 1 }),
  password: t.String({ minLength: 1 }),
  mfaCode: t.Optional(t.String({ minLength: 1 })),
  mfaMethod: t.Optional(mfaMethodSchema),
})

export const refreshBodySchema = t.Object({
  refreshToken: t.Optional(t.String({ minLength: 1 })),
})

export const verifyBodySchema = t.Object({
  token: t.Optional(t.String()),
  appId: t.Optional(t.String()),
})

export const sessionUserSchema = t.Object({
  id: t.String(),
  username: t.String(),
  email: t.Nullable(t.String()),
  totpEnabled: t.Boolean(),
  emailMfaEnabled: t.Boolean(),
})

export const authTokenResponseSchema = t.Object({
  accessToken: t.String(),
  refreshToken: t.String(),
  expiresAt: t.String(),
  user: sessionUserSchema,
})

export const verifyResponseSchema = t.Object({
  valid: t.Boolean(),
  authKind: t.Nullable(t.Union([t.Literal("session"), t.Literal("apiKey"), t.Literal("oauth"), t.Literal("service")])),
  user: t.Nullable(sessionUserSchema),
  sessionId: t.Nullable(t.String()),
  isService: t.Boolean(),
  roles: t.Array(t.String()),
  permissions: t.Array(t.String()),
})

export type RegisterBody = UnwrapSchema<typeof registerBodySchema>
export type LoginBody = UnwrapSchema<typeof loginBodySchema>
export type RefreshBody = UnwrapSchema<typeof refreshBodySchema>
export type VerifyBody = UnwrapSchema<typeof verifyBodySchema>
