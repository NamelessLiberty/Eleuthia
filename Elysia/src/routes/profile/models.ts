import { t } from "elysia"
import type { UnwrapSchema } from "elysia"
import { ErrorResponse } from "@namelessliberty/shared/auth"

export const ExternalLinkSchema = t.Object({
    label: t.String({ minLength: 1, maxLength: 64 }),
    url: t.String({ minLength: 1, maxLength: 512 }),
})

export const UserProfileSchema = t.Object({
    id: t.String({ minLength: 1, maxLength: 128 }),
    username: t.String({ minLength: 1, maxLength: 64 }),
    email: t.Nullable(t.String({ maxLength: 254 })),
    displayName: t.Nullable(t.String({ maxLength: 64 })),
    pronouns: t.Nullable(t.String({ maxLength: 40 })),
    status: t.Nullable(t.String({ maxLength: 140 })),
    nameFont: t.Nullable(t.String({ maxLength: 64 })),
    nameEffect: t.Nullable(t.String({ maxLength: 64 })),
    aboutMe: t.Nullable(t.String({ maxLength: 500 })),
    avatarUrl: t.Nullable(t.String({ maxLength: 1024 })),
    avatarFrame: t.Nullable(t.String({ maxLength: 128 })),
    bannerUrl: t.Nullable(t.String({ maxLength: 1024 })),
    bannerFrame: t.Nullable(t.String({ maxLength: 128 })),
    nameplate: t.Nullable(t.String({ maxLength: 128 })),
    accentColor: t.Nullable(t.String({ maxLength: 50 })),
    externalLinks: t.Array(ExternalLinkSchema, { maxItems: 10 }),
    birthday: t.Nullable(t.String({ maxLength: 32 })),
    country: t.Nullable(t.String({ maxLength: 80 })),
    region: t.Nullable(t.String({ maxLength: 120 })),
    timezone: t.Nullable(t.String({ maxLength: 80 })),
    website: t.Nullable(t.String({ maxLength: 512 })),
})

export type ExternalLinkDto = UnwrapSchema<typeof ExternalLinkSchema>
export type UserProfileDto = UnwrapSchema<typeof UserProfileSchema>

export const ProfileModel = {
    GetResponse: t.Object({
        profile: UserProfileSchema,
    }),
    PatchBody: t.Object({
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
        externalLinks: t.Optional(t.Array(ExternalLinkSchema, { maxItems: 10 })),
        birthday: t.Optional(t.Nullable(t.String({ maxLength: 32 }))),
        country: t.Optional(t.Nullable(t.String({ maxLength: 80 }))),
        region: t.Optional(t.Nullable(t.String({ maxLength: 120 }))),
        timezone: t.Optional(t.Nullable(t.String({ maxLength: 80 }))),
        website: t.Optional(t.Nullable(t.String({ maxLength: 512 }))),
    }),
    PatchResponse: t.Object({
        profile: UserProfileSchema,
    }),
}

export type UpdateProfileBody = UnwrapSchema<typeof ProfileModel.PatchBody>

export const profileModels = {
    "Common.Error": ErrorResponse,
    "Profile.ExternalLink": ExternalLinkSchema,
    "Profile.Item": UserProfileSchema,
    "Profile.Get.Response": ProfileModel.GetResponse,
    "Profile.Patch.Body": ProfileModel.PatchBody,
    "Profile.Patch.Response": ProfileModel.PatchResponse,
}
