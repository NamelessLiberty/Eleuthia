import { Elysia } from "elysia"
import { authGuardPlugin } from "@namelessliberty/shared/auth"
import { sessionPlugin } from "../../../libs/auth/index.ts"
import { adminUsersModels } from "./models.ts"
import {
    createAdminUser,
    deleteAdminUser,
    getAdminUserDetail,
    listAdminUsers,
    revokeAllUserSessions,
    updateAdminUser,
} from "./service.ts"

export const adminUserRoutes = new Elysia({
    name: "eleuthia-admin-user-routes",
    prefix: "/admin/users",
})
    .use(authGuardPlugin)
    .use(sessionPlugin)
    .model(adminUsersModels)
    .get(
        "/",
        {
            permissions: ["eleuthia.users.read"],
            query: "AdminUsers.Get.Query",
            response: {
                200: "AdminUsers.Get.Response",
                401: "Common.Error",
                403: "Common.Error",
                422: "Common.Error",
            },
            detail: {
                summary: "List all users with roles and session counts",
                tags: ["Admin"],
            },
        },
        async ({ query }) => listAdminUsers(query),
    )
    .get(
        "/:userId",
        {
            permissions: ["eleuthia.users.read"],
            params: "AdminUsers.ByUserId.Params",
            response: {
                200: "AdminUsers.ByUserIdGet.Response",
                401: "Common.Error",
                403: "Common.Error",
                404: "Common.Error",
                422: "Common.Error",
            },
            detail: {
                summary: "Get detailed user record and sessions",
                tags: ["Admin"],
            },
        },
        async ({ params, status }) => {
            const user = await getAdminUserDetail(params.userId)
            if (!user) return status(404, { error: "User not found" })
            return { user }
        },
    )
    .post(
        "/",
        {
            permissions: ["eleuthia.users.manage"],
            body: "AdminUsers.Post.Body",
            response: {
                201: "AdminUsers.Post.Response",
                400: "Common.Error",
                401: "Common.Error",
                403: "Common.Error",
                409: "Common.Error",
                422: "Common.Error",
            },
            detail: { summary: "Create a new user", tags: ["Admin"] },
        },
        async ({ body, status }) => {
            const result = await createAdminUser(body)
            if (!result.ok) {
                return status(result.code === "CONFLICT" ? 409 : 400, {
                    error: result.message,
                })
            }
            return status(201, { user: result.user })
        },
    )
    .patch(
        "/:userId",
        {
            permissions: ["eleuthia.users.manage"],
            params: "AdminUsers.ByUserId.Params",
            body: "AdminUsers.ByUserIdPatch.Body",
            response: {
                200: "AdminUsers.ByUserIdPatch.Response",
                400: "Common.Error",
                401: "Common.Error",
                403: "Common.Error",
                404: "Common.Error",
                409: "Common.Error",
                422: "Common.Error",
            },
            detail: {
                summary: "Update user details, password, disabled status, or assigned roles",
                tags: ["Admin"],
            },
        },
        async ({ params, body, status }) => {
            const result = await updateAdminUser(params.userId, body)
            if (!result.ok) {
                const code =
                    result.code === "NOT_FOUND"
                        ? 404
                        : result.code === "CONFLICT"
                          ? 409
                          : 400
                return status(code, { error: result.message })
            }
            return { user: result.user }
        },
    )
    .post(
        "/:userId/sessions/revoke",
        {
            permissions: ["eleuthia.users.manage"],
            params: "AdminUsers.ByUserId.Params",
            response: {
                200: "AdminUsers.ByUserIdSessionsRevokePost.Response",
                401: "Common.Error",
                403: "Common.Error",
                404: "Common.Error",
                422: "Common.Error",
            },
            detail: { summary: "Revoke all active sessions for a user", tags: ["Admin"] },
        },
        async ({ params, status }) => {
            const user = await getAdminUserDetail(params.userId)
            if (!user) return status(404, { error: "User not found" })
            const revokedCount = await revokeAllUserSessions(params.userId)
            return { ok: true, revokedCount }
        },
    )
    .delete(
        "/:userId",
        {
            permissions: ["eleuthia.users.manage"],
            params: "AdminUsers.ByUserId.Params",
            response: {
                200: "AdminUsers.ByUserIdDelete.Response",
                400: "Common.Error",
                401: "Common.Error",
                403: "Common.Error",
                404: "Common.Error",
                422: "Common.Error",
            },
            detail: {
                summary: "Delete a user and cascade-remove their data",
                tags: ["Admin"],
            },
        },
        async ({ params, user, status }) => {
            if (user?.id === params.userId) {
                return status(400, { error: "You cannot delete your own account" })
            }
            const deleted = await deleteAdminUser(params.userId)
            if (!deleted) return status(404, { error: "User not found" })
            return { ok: true }
        },
    )
