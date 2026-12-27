import { Elysia } from "elysia"
import { authGuardPlugin } from "@namelessliberty/shared/auth"
import { assets } from "../../libs/assets.ts"
import { sessionPlugin } from "../../libs/auth/index.ts"
import { profileModels } from "./models.ts"
import { getUserProfile, updateUserProfile } from "./service.ts"

export const profileRoutes = new Elysia({
    name: "eleuthia-profile-routes",
    prefix: "/profile",
})
    .use(authGuardPlugin)
    .use(sessionPlugin)
    .model(profileModels)
    .get(
        "/",
        {
            auth: true,
            response: {
                200: "Profile.Get.Response",
                401: "Common.Error",
                404: "Common.Error",
            },
            detail: { summary: "Get current user profile", tags: ["Profile"] },
        },
        async ({ user, status }) => {
            if (!user) return status(401, { error: "Unauthorized" })
            const profile = await getUserProfile(user.id)
            if (!profile) return status(404, { error: "User not found" })
            return { profile }
        },
    )
    .patch(
        "/",
        {
            auth: true,
            body: "Profile.Patch.Body",
            response: {
                200: "Profile.Patch.Response",
                401: "Common.Error",
                404: "Common.Error",
                422: "Common.Error",
            },
            detail: { summary: "Update current user profile", tags: ["Profile"] },
        },
        async ({ body, user, status }) => {
            if (!user) return status(401, { error: "Unauthorized" })
            const previous = await getUserProfile(user.id)
            const profile = await updateUserProfile(user.id, body)
            if (!profile) return status(404, { error: "User not found" })
            if (previous) {
                const assetFields = [
                    "avatarUrl",
                    "avatarFrame",
                    "bannerUrl",
                    "bannerFrame",
                    "nameplate",
                ] as const
                const deletions = assetFields
                    .filter(
                        (field) =>
                            body[field] !== undefined &&
                            previous[field] &&
                            previous[field] !== profile[field],
                    )
                    .map((field) => assets.deleteByUrl(previous[field]))
                await Promise.all(deletions)
            }
            return { profile }
        },
    )
