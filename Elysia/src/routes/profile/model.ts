import { t } from "elysia"
import type { UnwrapSchema } from "elysia"

export const externalLinkSchema = t.Object({
  label: t.String({ minLength: 1, maxLength: 64 }),
  url: t.String({ minLength: 1, maxLength: 512 }),
})

export const userProfileSchema = t.Object({
  id: t.String(),
  username: t.String(),
  email: t.Nullable(t.String()),
  displayName: t.Nullable(t.String()),
  pronouns: t.Nullable(t.String()),
  status: t.Nullable(t.String()),
  nameFont: t.Nullable(t.String()),
  nameEffect: t.Nullable(t.String()),
  aboutMe: t.Nullable(t.String()),
  avatarUrl: t.Nullable(t.String()),
  avatarFrame: t.Nullable(t.String()),
  bannerUrl: t.Nullable(t.String()),
  bannerFrame: t.Nullable(t.String()),
  nameplate: t.Nullable(t.String()),
  accentColor: t.Nullable(t.String()),
  externalLinks: t.Array(externalLinkSchema),
  birthday: t.Nullable(t.String()),
  country: t.Nullable(t.String()),
  region: t.Nullable(t.String()),
  timezone: t.Nullable(t.String()),
  website: t.Nullable(t.String()),
})

export type ExternalLinkDto = UnwrapSchema<typeof externalLinkSchema>
export type UserProfileDto = UnwrapSchema<typeof userProfileSchema>

export const updateProfileBodySchema = t.Object({
  displayName: t.Optional(t.Nullable(t.String({ maxLength: 64 }))),
  pronouns: t.Optional(t.Nullable(t.String({ maxLength: 40 }))),
  status: t.Optional(t.Nullable(t.String({ maxLength: 140 }))),
  nameFont: t.Optional(t.Nullable(t.String({ maxLength: 64 }))),
  nameEffect: t.Optional(t.Nullable(t.String({ maxLength: 64 }))),
  aboutMe: t.Optional(t.Nullable(t.String({ maxLength: 500 }))),
  avatarUrl: t.Optional(t.Nullable(t.String({ maxLength: 1024 }))),
  avatarFrame: t.Optional(t.Nullable(t.String({ maxLength: 128 }))),
  bannerUrl: t.Optional(t.Nullable(t.String({ maxLength: 1024 }))),
  bannerFrame: t.Optional(t.Nullable(t.String({ maxLength: 128 }))),
  nameplate: t.Optional(t.Nullable(t.String({ maxLength: 128 }))),
  accentColor: t.Optional(t.Nullable(t.String({ maxLength: 50 }))),
  externalLinks: t.Optional(t.Array(externalLinkSchema, { maxItems: 10 })),
  birthday: t.Optional(t.Nullable(t.String({ maxLength: 32 }))),
  country: t.Optional(t.Nullable(t.String({ maxLength: 80 }))),
  region: t.Optional(t.Nullable(t.String({ maxLength: 120 }))),
  timezone: t.Optional(t.Nullable(t.String({ maxLength: 80 }))),
  website: t.Optional(t.Nullable(t.String({ maxLength: 512 }))),
})

export type UpdateProfileBody = UnwrapSchema<typeof updateProfileBodySchema>

export const changePasswordBodySchema = t.Object({
  currentPassword: t.String({ minLength: 1 }),
  newPassword: t.String({ minLength: 12, maxLength: 256 }),
})

export type ChangePasswordBody = UnwrapSchema<typeof changePasswordBodySchema>
