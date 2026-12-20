import { t } from "elysia"
import type { UnwrapSchema } from "elysia"

export const passkeyRegisterVerifyBodySchema = t.Object({
  challengeId: t.String({ minLength: 1 }),
  credentialId: t.String({ minLength: 1 }),
  publicKey: t.String({ minLength: 1 }),
  name: t.String({ minLength: 1, maxLength: 64 }),
  transports: t.Optional(t.Array(t.String())),
  deviceType: t.Optional(t.String()),
  backedUp: t.Optional(t.Boolean()),
})

export const passkeyLoginOptionsBodySchema = t.Object({
  username: t.Optional(t.String()),
})

export const passkeyLoginVerifyBodySchema = t.Object({
  challengeId: t.String({ minLength: 1 }),
  credentialId: t.String({ minLength: 1 }),
  counter: t.Optional(t.Number()),
})

export const passkeyItemSchema = t.Object({
  id: t.String(),
  credentialId: t.String(),
  name: t.String(),
  deviceType: t.Nullable(t.String()),
  backedUp: t.Boolean(),
  transports: t.Array(t.String()),
  createdAt: t.String(),
})

export type PasskeyRegisterVerifyBody = UnwrapSchema<typeof passkeyRegisterVerifyBodySchema>
export type PasskeyLoginVerifyBody = UnwrapSchema<typeof passkeyLoginVerifyBodySchema>
