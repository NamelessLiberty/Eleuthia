import { t } from "elysia"

export const backupCodeVerifyBodySchema = t.Object({
  code: t.String({ minLength: 1 }),
})
