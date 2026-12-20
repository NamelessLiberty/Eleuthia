import { t } from "elysia"

export const email2faVerifyBodySchema = t.Object({
  code: t.String({ minLength: 6, maxLength: 6 }),
})
