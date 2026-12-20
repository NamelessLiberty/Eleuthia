import { t } from "elysia"

export const sessionItemSchema = t.Object({
  id: t.String(),
  userAgent: t.Nullable(t.String()),
  lastIpAddress: t.Nullable(t.String()),
  lastActiveAt: t.String(),
  accessExpiresAt: t.String(),
  createdAt: t.String(),
  current: t.Boolean(),
})

export const sessionListResponseSchema = t.Object({
  sessions: t.Array(sessionItemSchema),
})
