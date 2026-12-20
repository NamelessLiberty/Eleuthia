import { t } from "elysia"

export const totpVerifyBodySchema = t.Object({
  code: t.String({ minLength: 6, maxLength: 6 }),
})

export const totpDisableBodySchema = t.Object({
  code: t.String({ minLength: 6, maxLength: 6 }),
  password: t.String({ minLength: 1 }),
})

export const totpSetupResponseSchema = t.Object({
  secret: t.String(),
  otpauthUrl: t.String(),
})
