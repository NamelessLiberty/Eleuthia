import { t } from "elysia"
import type { UnwrapSchema } from "elysia"
import { ErrorResponse, PasswordSchema } from "@namelessliberty/shared/auth"

export const AdminRoleSchema = t.Object({
    id: t.String({ minLength: 1, maxLength: 128 }),
    appId: t.Nullable(t.String({ maxLength: 64 })),
    name: t.String({ minLength: 1, maxLength: 64 }),
    description: t.Nullable(t.String({ maxLength: 500 })),
    permissions: t.Array(t.String({ minLength: 1, maxLength: 128 }), { maxItems: 256 }),
    createdAt: t.String({ minLength: 1, maxLength: 64 }),
    updatedAt: t.String({ minLength: 1, maxLength: 64 }),
})

export const AdminUserSchema = t.Object({
    id: t.String({ minLength: 1, maxLength: 128 }),
    username: t.String({ minLength: 1, maxLength: 64 }),
    email: t.Nullable(t.String({ maxLength: 254 })),
    displayName: t.Nullable(t.String({ maxLength: 120 })),
    avatarUrl: t.Nullable(t.String({ maxLength: 2048 })),
    disabled: t.Boolean(),
    emailVerified: t.Boolean(),
    totpEnabled: t.Boolean(),
    emailMfaEnabled: t.Boolean(),
    sessionCount: t.Integer({ minimum: 0 }),
    apiKeyCount: t.Integer({ minimum: 0 }),
    roles: t.Array(AdminRoleSchema, { maxItems: 100 }),
    createdAt: t.String({ minLength: 1, maxLength: 64 }),
    updatedAt: t.String({ minLength: 1, maxLength: 64 }),
})

export type AdminUserDto = UnwrapSchema<typeof AdminUserSchema>

export const AdminUserSessionSchema = t.Object({
    id: t.String({ minLength: 1, maxLength: 128 }),
    clientType: t.String({ minLength: 1, maxLength: 32 }),
    deviceName: t.Nullable(t.String({ maxLength: 120 })),
    userAgent: t.Nullable(t.String({ maxLength: 1024 })),
    ipAddress: t.Nullable(t.String({ maxLength: 128 })),
    lastActiveAt: t.String({ minLength: 1, maxLength: 64 }),
    expiresAt: t.String({ minLength: 1, maxLength: 64 }),
    revokedAt: t.Nullable(t.String({ maxLength: 64 })),
    createdAt: t.String({ minLength: 1, maxLength: 64 }),
})

export const AdminUserDetailSchema = t.Object({
    id: t.String({ minLength: 1, maxLength: 128 }),
    username: t.String({ minLength: 1, maxLength: 64 }),
    email: t.Nullable(t.String({ maxLength: 254 })),
    displayName: t.Nullable(t.String({ maxLength: 120 })),
    avatarUrl: t.Nullable(t.String({ maxLength: 2048 })),
    disabled: t.Boolean(),
    emailVerified: t.Boolean(),
    totpEnabled: t.Boolean(),
    emailMfaEnabled: t.Boolean(),
    sessionCount: t.Integer({ minimum: 0 }),
    apiKeyCount: t.Integer({ minimum: 0 }),
    roles: t.Array(AdminRoleSchema, { maxItems: 100 }),
    sessions: t.Array(AdminUserSessionSchema, { maxItems: 500 }),
    createdAt: t.String({ minLength: 1, maxLength: 64 }),
    updatedAt: t.String({ minLength: 1, maxLength: 64 }),
})

export const AdminUsersModel = {
    GetQuery: t.Object({
        search: t.Optional(t.String({ maxLength: 200 })),
        role: t.Optional(t.String({ maxLength: 128 })),
        page: t.Optional(t.Numeric({ minimum: 1, maximum: 10_000 })),
        limit: t.Optional(t.Numeric({ minimum: 1, maximum: 200 })),
    }),
    GetResponse: t.Object({
        users: t.Array(AdminUserSchema, { maxItems: 200 }),
        summary: t.Object({
            totalUsers: t.Integer({ minimum: 0 }),
            adminUsers: t.Integer({ minimum: 0 }),
            mfaUsers: t.Integer({ minimum: 0 }),
            activeSessions: t.Integer({ minimum: 0 }),
        }),
        pagination: t.Object({
            page: t.Integer({ minimum: 1 }),
            limit: t.Integer({ minimum: 1, maximum: 200 }),
            total: t.Integer({ minimum: 0 }),
            totalPages: t.Integer({ minimum: 1 }),
        }),
    }),
    ByUserIdParams: t.Object({
        userId: t.String({ minLength: 1, maxLength: 128 }),
    }),
    ByUserIdGetResponse: t.Object({
        user: AdminUserDetailSchema,
    }),
    PostBody: t.Object({
        username: t.String({ minLength: 3, maxLength: 64 }),
        email: t.String({ format: "email", maxLength: 254 }),
        password: PasswordSchema,
        displayName: t.Optional(t.Nullable(t.String({ maxLength: 120 }))),
        roleIds: t.Optional(t.Array(t.String({ minLength: 1, maxLength: 128 }), { maxItems: 50 })),
    }),
    PostResponse: t.Object({
        user: AdminUserSchema,
    }),
    ByUserIdPatchBody: t.Object({
        username: t.Optional(t.String({ minLength: 3, maxLength: 64 })),
        email: t.Optional(t.String({ format: "email", maxLength: 254 })),
        displayName: t.Optional(t.Nullable(t.String({ maxLength: 120 }))),
        disabled: t.Optional(t.Boolean()),
        password: t.Optional(t.Union([t.Literal(""), PasswordSchema])),
        roleIds: t.Optional(t.Array(t.String({ minLength: 1, maxLength: 128 }), { maxItems: 50 })),
    }),
    ByUserIdPatchResponse: t.Object({
        user: AdminUserSchema,
    }),
    ByUserIdSessionsRevokePostResponse: t.Object({
        ok: t.Boolean(),
        revokedCount: t.Integer({ minimum: 0 }),
    }),
    ByUserIdDeleteResponse: t.Object({
        ok: t.Boolean(),
    }),
}

export type CreateAdminUserBody = UnwrapSchema<typeof AdminUsersModel.PostBody>
export type UpdateAdminUserBody = UnwrapSchema<typeof AdminUsersModel.ByUserIdPatchBody>

export const adminUsersModels = {
    "Common.Error": ErrorResponse,
    "AdminUsers.Role": AdminRoleSchema,
    "AdminUsers.Item": AdminUserSchema,
    "AdminUsers.Detail": AdminUserDetailSchema,
    "AdminUsers.Get.Query": AdminUsersModel.GetQuery,
    "AdminUsers.Get.Response": AdminUsersModel.GetResponse,
    "AdminUsers.ByUserId.Params": AdminUsersModel.ByUserIdParams,
    "AdminUsers.ByUserIdGet.Response": AdminUsersModel.ByUserIdGetResponse,
    "AdminUsers.Post.Body": AdminUsersModel.PostBody,
    "AdminUsers.Post.Response": AdminUsersModel.PostResponse,
    "AdminUsers.ByUserIdPatch.Body": AdminUsersModel.ByUserIdPatchBody,
    "AdminUsers.ByUserIdPatch.Response": AdminUsersModel.ByUserIdPatchResponse,
    "AdminUsers.ByUserIdSessionsRevokePost.Response":
        AdminUsersModel.ByUserIdSessionsRevokePostResponse,
    "AdminUsers.ByUserIdDelete.Response": AdminUsersModel.ByUserIdDeleteResponse,
}
