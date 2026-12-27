import { t } from "elysia"
import { ErrorResponse } from "@namelessliberty/shared/auth"

export const NotificationPrioritySchema = t.Union([
    t.Literal("none"),
    t.Literal("low"),
    t.Literal("medium"),
    t.Literal("high"),
    t.Literal("ultra"),
])

export const NotificationItemSchema = t.Object({
    id: t.String({ minLength: 1, maxLength: 128 }),
    userId: t.String({ minLength: 1, maxLength: 128 }),
    appId: t.String({ minLength: 1, maxLength: 64 }),
    tag: t.Nullable(t.String({ maxLength: 128 })),
    title: t.String({ maxLength: 500 }),
    body: t.Nullable(t.String({ maxLength: 4000 })),
    icon: t.Nullable(t.String({ maxLength: 2048 })),
    image: t.Nullable(t.String({ maxLength: 2048 })),
    link: t.Nullable(t.String({ maxLength: 2048 })),
    priority: NotificationPrioritySchema,
    blocks: t.Nullable(t.Array(t.Unknown(), { maxItems: 50 })),
    actionState: t.Nullable(t.Record(t.String(), t.Unknown())),
    callbackAction: t.Nullable(t.String({ maxLength: 128 })),
    callbackPath: t.Nullable(t.String({ maxLength: 512 })),
    read: t.Boolean(),
    readAt: t.Nullable(t.String({ maxLength: 64 })),
    expiresAt: t.Nullable(t.String({ maxLength: 64 })),
    createdAt: t.String({ minLength: 1, maxLength: 64 }),
    updatedAt: t.String({ minLength: 1, maxLength: 64 }),
})

export const NotificationPreferenceSchema = t.Object({
    appId: t.String({ minLength: 1, maxLength: 64 }),
    inAppEnabled: t.Boolean(),
    toastEnabled: t.Boolean(),
    pushEnabled: t.Boolean(),
    mutedUntil: t.Nullable(t.String({ maxLength: 64 })),
})

export const NotificationsModel = {
    WsTicketGetResponse: t.Object({
        ticket: t.String({ minLength: 1, maxLength: 256 }),
    }),
    GetQuery: t.Object({
        appId: t.Optional(t.String({ maxLength: 64 })),
        unreadOnly: t.Optional(t.String({ maxLength: 16 })),
        priority: t.Optional(NotificationPrioritySchema),
        limit: t.Optional(t.Numeric({ minimum: 1, maximum: 100 })),
    }),
    GetResponse: t.Object({
        notifications: t.Array(NotificationItemSchema, { maxItems: 100 }),
        unreadCount: t.Integer({ minimum: 0 }),
    }),
    SendPostBody: t.Object({
        userId: t.Optional(t.String({ minLength: 1, maxLength: 128 })),
        appId: t.String({ minLength: 1, maxLength: 64 }),
        tag: t.Optional(t.String({ maxLength: 128 })),
        title: t.String({ minLength: 1, maxLength: 500 }),
        body: t.Optional(t.String({ maxLength: 4000 })),
        icon: t.Optional(t.String({ maxLength: 2048 })),
        image: t.Optional(t.String({ maxLength: 2048 })),
        link: t.Optional(t.String({ maxLength: 2048 })),
        priority: t.Optional(NotificationPrioritySchema),
        blocks: t.Optional(t.Array(t.Unknown(), { maxItems: 50 })),
        callbackAction: t.Optional(t.String({ maxLength: 128 })),
        callbackPath: t.Optional(t.String({ maxLength: 512 })),
        expiresAt: t.Optional(t.String({ maxLength: 64 })),
    }),
    SendPostResponse: t.Object({
        success: t.Boolean(),
        notification: NotificationItemSchema,
    }),
    ByIdParams: t.Object({
        id: t.String({ minLength: 1, maxLength: 128 }),
    }),
    SuccessResponse: t.Object({
        success: t.Boolean(),
    }),
    ReadAllPostBody: t.Optional(
        t.Object({
            appId: t.Optional(t.String({ maxLength: 64 })),
        }),
    ),
    ReadAllPostResponse: t.Object({
        success: t.Boolean(),
        count: t.Integer({ minimum: 0 }),
    }),
    ByIdActionPostBody: t.Object({
        actionId: t.String({ minLength: 1, maxLength: 128 }),
        payload: t.Optional(t.Record(t.String(), t.Unknown())),
    }),
    ByIdActionPostResponse: t.Object({
        success: t.Boolean(),
        actionState: t.Record(t.String(), t.Unknown()),
    }),
    PushVapidPublicKeyGetResponse: t.Object({
        publicKey: t.Nullable(t.String({ maxLength: 512 })),
    }),
    PushSubscribePostBody: t.Object({
        appId: t.String({ minLength: 1, maxLength: 64 }),
        endpoint: t.String({ minLength: 1, maxLength: 2048 }),
        keys: t.Object({
            p256dh: t.String({ minLength: 1, maxLength: 512 }),
            auth: t.String({ minLength: 1, maxLength: 512 }),
        }),
    }),
    PushSubscribePostResponse: t.Object({
        success: t.Boolean(),
        id: t.String({ minLength: 1, maxLength: 128 }),
    }),
    PushSubscribeDeleteBody: t.Object({
        appId: t.String({ minLength: 1, maxLength: 64 }),
        endpoint: t.String({ minLength: 1, maxLength: 2048 }),
    }),
    PreferencesGetResponse: t.Object({
        preferences: t.Array(NotificationPreferenceSchema, { maxItems: 200 }),
    }),
    PreferencesByAppIdParams: t.Object({
        appId: t.String({ minLength: 1, maxLength: 64 }),
    }),
    PreferencesByAppIdPutBody: t.Object({
        inAppEnabled: t.Optional(t.Boolean()),
        toastEnabled: t.Optional(t.Boolean()),
        pushEnabled: t.Optional(t.Boolean()),
        mutedUntil: t.Optional(t.Nullable(t.String({ maxLength: 64 }))),
    }),
    PreferencesByAppIdPutResponse: t.Object({
        success: t.Boolean(),
        preference: NotificationPreferenceSchema,
    }),
}

export const notificationsModels = {
    "Common.Error": ErrorResponse,
    "Notifications.Priority": NotificationPrioritySchema,
    "Notifications.Item": NotificationItemSchema,
    "Notifications.Preference": NotificationPreferenceSchema,
    "Notifications.WsTicketGet.Response": NotificationsModel.WsTicketGetResponse,
    "Notifications.Get.Query": NotificationsModel.GetQuery,
    "Notifications.Get.Response": NotificationsModel.GetResponse,
    "Notifications.SendPost.Body": NotificationsModel.SendPostBody,
    "Notifications.SendPost.Response": NotificationsModel.SendPostResponse,
    "Notifications.ById.Params": NotificationsModel.ByIdParams,
    "Notifications.Success": NotificationsModel.SuccessResponse,
    "Notifications.ReadAllPost.Body": NotificationsModel.ReadAllPostBody,
    "Notifications.ReadAllPost.Response": NotificationsModel.ReadAllPostResponse,
    "Notifications.ByIdActionPost.Body": NotificationsModel.ByIdActionPostBody,
    "Notifications.ByIdActionPost.Response": NotificationsModel.ByIdActionPostResponse,
    "Notifications.PushVapidPublicKeyGet.Response":
        NotificationsModel.PushVapidPublicKeyGetResponse,
    "Notifications.PushSubscribePost.Body": NotificationsModel.PushSubscribePostBody,
    "Notifications.PushSubscribePost.Response": NotificationsModel.PushSubscribePostResponse,
    "Notifications.PushSubscribeDelete.Body": NotificationsModel.PushSubscribeDeleteBody,
    "Notifications.PreferencesGet.Response": NotificationsModel.PreferencesGetResponse,
    "Notifications.PreferencesByAppId.Params": NotificationsModel.PreferencesByAppIdParams,
    "Notifications.PreferencesByAppIdPut.Body": NotificationsModel.PreferencesByAppIdPutBody,
    "Notifications.PreferencesByAppIdPut.Response": NotificationsModel.PreferencesByAppIdPutResponse,
}
