import { t } from "elysia"

export const prioritySchema = t.Union([
  t.Literal("none"),
  t.Literal("low"),
  t.Literal("medium"),
  t.Literal("high"),
  t.Literal("ultra"),
])

export const notificationSchema = t.Object({
  id: t.String(),
  userId: t.String(),
  appId: t.String(),
  tag: t.Nullable(t.String()),
  title: t.String(),
  body: t.Nullable(t.String()),
  icon: t.Nullable(t.String()),
  image: t.Nullable(t.String()),
  link: t.Nullable(t.String()),
  priority: prioritySchema,
  blocks: t.Nullable(t.Array(t.Unknown())),
  actionState: t.Nullable(t.Record(t.String(), t.Unknown())),
  callbackAction: t.Nullable(t.String()),
  callbackPath: t.Nullable(t.String()),
  read: t.Boolean(),
  readAt: t.Nullable(t.String()),
  expiresAt: t.Nullable(t.String()),
  createdAt: t.String(),
  updatedAt: t.String(),
})

export const listNotificationsQuerySchema = t.Object({
  appId: t.Optional(t.String()),
  unreadOnly: t.Optional(t.String()),
  priority: t.Optional(prioritySchema),
  limit: t.Optional(t.String()),
})

export const sendNotificationBodySchema = t.Object({
  userId: t.Optional(t.String({ minLength: 1 })),
  appId: t.String({ minLength: 1 }),
  tag: t.Optional(t.String()),
  title: t.String({ minLength: 1 }),
  body: t.Optional(t.String()),
  icon: t.Optional(t.String()),
  image: t.Optional(t.String()),
  link: t.Optional(t.String()),
  priority: t.Optional(prioritySchema),
  blocks: t.Optional(t.Array(t.Unknown())),
  callbackAction: t.Optional(t.String()),
  callbackPath: t.Optional(t.String()),
  expiresAt: t.Optional(t.String()),
})

export const actionBodySchema = t.Object({
  actionId: t.String({ minLength: 1 }),
  payload: t.Optional(t.Record(t.String(), t.Unknown())),
})

export const pushSubscribeBodySchema = t.Object({
  appId: t.String({ minLength: 1 }),
  endpoint: t.String({ minLength: 1 }),
  keys: t.Object({
    p256dh: t.String({ minLength: 1 }),
    auth: t.String({ minLength: 1 }),
  }),
})

export const pushUnsubscribeBodySchema = t.Object({
  appId: t.String({ minLength: 1 }),
  endpoint: t.String({ minLength: 1 }),
})

export const preferenceBodySchema = t.Object({
  inAppEnabled: t.Optional(t.Boolean()),
  toastEnabled: t.Optional(t.Boolean()),
  pushEnabled: t.Optional(t.Boolean()),
  mutedUntil: t.Optional(t.Union([t.String(), t.Null()])),
})
