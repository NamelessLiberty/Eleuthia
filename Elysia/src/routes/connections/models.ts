import { t } from "elysia"
import { ErrorResponse } from "@namelessliberty/shared/auth"

export const ConnectionVisibilitySchema = t.Union([
    t.Literal("private"),
    t.Literal("friends"),
    t.Literal("public"),
])

export const ConnectionProviderSchema = t.Object({
    id: t.String({ minLength: 1, maxLength: 64 }),
    name: t.String({ minLength: 1, maxLength: 120 }),
    category: t.String({ minLength: 1, maxLength: 64 }),
    description: t.String({ maxLength: 500 }),
    authType: t.String({ minLength: 1, maxLength: 32 }),
    defaultApiUrl: t.String({ maxLength: 2048 }),
    apiUrl: t.String({ maxLength: 2048 }),
    supportsCustomApiUrl: t.Boolean(),
    enabled: t.Boolean(),
    configured: t.Boolean(),
    hasClientId: t.Boolean(),
    hasClientSecret: t.Boolean(),
    clientId: t.Nullable(t.String({ maxLength: 512 })),
    credentialFields: t.Array(t.Unknown(), { maxItems: 32 }),
    settingsSchema: t.Array(t.Unknown(), { maxItems: 64 }),
})

export const ConnectionItemSchema = t.Object({
    id: t.String({ minLength: 1, maxLength: 128 }),
    userId: t.String({ minLength: 1, maxLength: 128 }),
    provider: t.String({ minLength: 1, maxLength: 64 }),
    label: t.Nullable(t.String({ maxLength: 120 })),
    isDefault: t.Boolean(),
    apiUrl: t.Nullable(t.String({ maxLength: 2048 })),
    visibility: ConnectionVisibilitySchema,
    showOnProfile: t.Boolean(),
    syncProfile: t.Boolean(),
    externalId: t.Nullable(t.String({ maxLength: 256 })),
    externalUsername: t.Nullable(t.String({ maxLength: 256 })),
    externalDisplayName: t.Nullable(t.String({ maxLength: 256 })),
    externalAvatarUrl: t.Nullable(t.String({ maxLength: 2048 })),
    externalUrl: t.Nullable(t.String({ maxLength: 2048 })),
    metadata: t.Nullable(t.Record(t.String(), t.Unknown())),
    settings: t.Record(t.String(), t.Unknown()),
    lastSyncedAt: t.Nullable(t.String({ maxLength: 64 })),
    createdAt: t.String({ minLength: 1, maxLength: 64 }),
    updatedAt: t.String({ minLength: 1, maxLength: 64 }),
})

export const ConnectionsModel = {
    ProvidersGetResponse: t.Object({
        providers: t.Array(ConnectionProviderSchema, { maxItems: 100 }),
    }),
    ProviderParams: t.Object({
        provider: t.String({ minLength: 1, maxLength: 64 }),
    }),
    ProvidersByProviderPutBody: t.Object({
        enabled: t.Optional(t.Boolean()),
        clientId: t.Optional(t.String({ maxLength: 512 })),
        clientSecret: t.Optional(t.String({ maxLength: 1024 })),
        apiUrl: t.Optional(t.Nullable(t.String({ maxLength: 2048 }))),
    }),
    ProvidersByProviderPutResponse: t.Object({
        success: t.Boolean(),
        providers: t.Array(ConnectionProviderSchema, { maxItems: 100 }),
    }),
    GetResponse: t.Object({
        connections: t.Array(ConnectionItemSchema, { maxItems: 200 }),
    }),
    ByProviderOAuthStartPostBody: t.Object({
        redirectUri: t.Optional(t.String({ maxLength: 2048 })),
        label: t.Optional(t.String({ maxLength: 120 })),
        apiUrl: t.Optional(t.String({ maxLength: 2048 })),
    }),
    ByProviderOAuthStartPostResponse: t.Object({
        authorizationUrl: t.String({ minLength: 1, maxLength: 4096 }),
    }),
    ByProviderOAuthCallbackGetQuery: t.Object({
        code: t.Optional(t.String({ maxLength: 2048 })),
        token: t.Optional(t.String({ maxLength: 2048 })),
        state: t.Optional(t.String({ maxLength: 512 })),
        error: t.Optional(t.String({ maxLength: 512 })),
    }),
    ByProviderPostBody: t.Object({
        label: t.Optional(t.String({ maxLength: 120 })),
        apiUrl: t.Optional(t.String({ maxLength: 2048 })),
        isDefault: t.Optional(t.Boolean()),
        credentials: t.Record(t.String({ maxLength: 128 }), t.String({ maxLength: 4096 })),
    }),
    ByProviderPostResponse: t.Object({
        success: t.Boolean(),
        connection: ConnectionItemSchema,
    }),
    ByIdParams: t.Object({
        id: t.String({ minLength: 1, maxLength: 128 }),
    }),
    ByIdPatchBody: t.Object({
        label: t.Optional(t.Nullable(t.String({ maxLength: 120 }))),
        isDefault: t.Optional(t.Boolean()),
        apiUrl: t.Optional(t.Nullable(t.String({ maxLength: 2048 }))),
        visibility: t.Optional(ConnectionVisibilitySchema),
        showOnProfile: t.Optional(t.Boolean()),
        syncProfile: t.Optional(t.Boolean()),
        settings: t.Optional(t.Record(t.String(), t.Unknown())),
    }),
    ByIdPatchResponse: t.Object({
        success: t.Boolean(),
        connection: ConnectionItemSchema,
    }),
    ByIdDeleteResponse: t.Object({
        success: t.Boolean(),
    }),
    ByIdSyncPostResponse: t.Object({
        success: t.Boolean(),
        connection: ConnectionItemSchema,
    }),
    CooldownErrorResponse: t.Object({
        error: t.String({ minLength: 1, maxLength: 500 }),
        retryAfterSeconds: t.Integer({ minimum: 0 }),
    }),
    ByProviderCredentialGetQuery: t.Object({
        userId: t.String({ minLength: 1, maxLength: 128 }),
        connectionId: t.Optional(t.String({ minLength: 1, maxLength: 128 })),
    }),
    ByProviderCredentialGetResponse: t.Object({
        connectionId: t.String({ minLength: 1, maxLength: 128 }),
        provider: t.String({ minLength: 1, maxLength: 64 }),
        label: t.Nullable(t.String({ maxLength: 120 })),
        apiUrl: t.String({ maxLength: 2048 }),
        credentials: t.Record(t.String(), t.Unknown()),
        settings: t.Record(t.String(), t.Unknown()),
    }),
}

export const connectionsModels = {
    "Common.Error": ErrorResponse,
    "Connections.Provider": ConnectionProviderSchema,
    "Connections.Item": ConnectionItemSchema,
    "Connections.ProvidersGet.Response": ConnectionsModel.ProvidersGetResponse,
    "Connections.ProviderParams": ConnectionsModel.ProviderParams,
    "Connections.ProvidersByProviderPut.Body": ConnectionsModel.ProvidersByProviderPutBody,
    "Connections.ProvidersByProviderPut.Response": ConnectionsModel.ProvidersByProviderPutResponse,
    "Connections.Get.Response": ConnectionsModel.GetResponse,
    "Connections.ByProviderOAuthStartPost.Body": ConnectionsModel.ByProviderOAuthStartPostBody,
    "Connections.ByProviderOAuthStartPost.Response": ConnectionsModel.ByProviderOAuthStartPostResponse,
    "Connections.ByProviderOAuthCallbackGet.Query": ConnectionsModel.ByProviderOAuthCallbackGetQuery,
    "Connections.ByProviderPost.Body": ConnectionsModel.ByProviderPostBody,
    "Connections.ByProviderPost.Response": ConnectionsModel.ByProviderPostResponse,
    "Connections.ById.Params": ConnectionsModel.ByIdParams,
    "Connections.ByIdPatch.Body": ConnectionsModel.ByIdPatchBody,
    "Connections.ByIdPatch.Response": ConnectionsModel.ByIdPatchResponse,
    "Connections.ByIdDelete.Response": ConnectionsModel.ByIdDeleteResponse,
    "Connections.ByIdSyncPost.Response": ConnectionsModel.ByIdSyncPostResponse,
    "Connections.CooldownError": ConnectionsModel.CooldownErrorResponse,
    "Connections.ByProviderCredentialGet.Query": ConnectionsModel.ByProviderCredentialGetQuery,
    "Connections.ByProviderCredentialGet.Response": ConnectionsModel.ByProviderCredentialGetResponse,
}
