import { t } from "elysia"
import type { UnwrapSchema } from "elysia"
import { PASSWORD_MIN_LENGTH, USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH } from "../../../constants"
import { roleSchema } from "../../roles/model"

export const adminUserSchema = t.Object({
  id: t.String(),
  username: t.String(),
  email: t.Nullable(t.String()),
  displayName: t.Nullable(t.String()),
  avatarUrl: t.Nullable(t.String()),
  totpEnabled: t.Boolean(),
  emailMfaEnabled: t.Boolean(),
  sessionCount: t.Number(),
  apiKeyCount: t.Number(),
  roles: t.Array(roleSchema),
  createdAt: t.String(),
  updatedAt: t.String(),
})

export type AdminUserDto = UnwrapSchema<typeof adminUserSchema>

export const adminUserDetailSchema = t.Object({
  id: t.String(),
  username: t.String(),
  email: t.Nullable(t.String()),
  displayName: t.Nullable(t.String()),
  avatarUrl: t.Nullable(t.String()),
  totpEnabled: t.Boolean(),
  emailMfaEnabled: t.Boolean(),
  sessionCount: t.Number(),
  apiKeyCount: t.Number(),
  roles: t.Array(roleSchema),
  sessions: t.Array(
    t.Object({
      id: t.String(),
      userAgent: t.Nullable(t.String()),
      lastIpAddress: t.Nullable(t.String()),
      lastActiveAt: t.String(),
      accessExpiresAt: t.String(),
      createdAt: t.String(),
    })
  ),
  createdAt: t.String(),
  updatedAt: t.String(),
})

export const listAdminUsersQuerySchema = t.Object({
  search: t.Optional(t.String()),
  role: t.Optional(t.String()),
  page: t.Optional(t.Numeric({ minimum: 1 })),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 200 })),
})

export const listAdminUsersResponseSchema = t.Object({
  users: t.Array(adminUserSchema),
  summary: t.Object({
    totalUsers: t.Number(),
    adminUsers: t.Number(),
    mfaUsers: t.Number(),
    activeSessions: t.Number(),
  }),
  pagination: t.Object({
    page: t.Number(),
    limit: t.Number(),
    total: t.Number(),
    totalPages: t.Number(),
  }),
})

export const createAdminUserBodySchema = t.Object({
  username: t.String({ minLength: USERNAME_MIN_LENGTH, maxLength: USERNAME_MAX_LENGTH }),
  email: t.String({ format: "email" }),
  password: t.String({ minLength: PASSWORD_MIN_LENGTH }),
  displayName: t.Optional(t.Nullable(t.String({ maxLength: 120 }))),
  roleIds: t.Optional(t.Array(t.String({ minLength: 1 }))),
})

export type CreateAdminUserBody = UnwrapSchema<typeof createAdminUserBodySchema>

export const updateAdminUserBodySchema = t.Object({
  username: t.Optional(t.String({ minLength: USERNAME_MIN_LENGTH, maxLength: USERNAME_MAX_LENGTH })),
  email: t.Optional(t.Nullable(t.String({ format: "email" }))),
  displayName: t.Optional(t.Nullable(t.String({ maxLength: 120 }))),
  password: t.Optional(t.String({ minLength: 1 })),
  roleIds: t.Optional(t.Array(t.String({ minLength: 1 }))),
})

export type UpdateAdminUserBody = UnwrapSchema<typeof updateAdminUserBodySchema>
