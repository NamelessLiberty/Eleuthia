import { t } from "elysia"

export const qcApproveBodySchema = t.Object({
  code: t.String({ minLength: 1 }),
})

export const qcStatusQuerySchema = t.Object({
  secret: t.String({ minLength: 1 }),
})
