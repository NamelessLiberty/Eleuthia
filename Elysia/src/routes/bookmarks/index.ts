import { Elysia } from "elysia"
import { authGuardPlugin } from "@namelessliberty/shared/auth"
import { sessionPlugin } from "../../libs/auth/index.ts"
import { bookmarksModels } from "./models.ts"
import {
    createBookmark,
    deleteBookmark,
    listBookmarks,
    putBookmarks,
    updateBookmark,
} from "./service.ts"

export const bookmarkRoutes = new Elysia({
    name: "eleuthia-bookmark-routes",
    prefix: "/bookmarks",
})
    .use(authGuardPlugin)
    .use(sessionPlugin)
    .model(bookmarksModels)
    .get(
        "/",
        {
            auth: true,
            query: "Bookmarks.Get.Query",
            response: {
                200: "Bookmarks.Get.Response",
                401: "Common.Error",
                422: "Common.Error",
            },
            detail: { summary: "List user bookmarks", tags: ["Bookmarks"] },
        },
        async ({ query, user, status }) => {
            if (!user) return status(401, { error: "Unauthorized" })
            return listBookmarks(user.id, query)
        },
    )
    .post(
        "/",
        {
            auth: true,
            body: "Bookmarks.Post.Body",
            response: {
                201: "Bookmarks.Post.Response",
                401: "Common.Error",
                422: "Common.Error",
            },
            detail: { summary: "Create a bookmark", tags: ["Bookmarks"] },
        },
        async ({ body, user, status }) => {
            if (!user) return status(401, { error: "Unauthorized" })
            const bookmark = await createBookmark(user.id, body)
            return status(201, { success: true, bookmark })
        },
    )
    .put(
        "/",
        {
            auth: true,
            body: "Bookmarks.Put.Body",
            response: {
                200: "Bookmarks.Put.Response",
                401: "Common.Error",
                422: "Common.Error",
            },
            detail: { summary: "Reorder and batch-update bookmarks", tags: ["Bookmarks"] },
        },
        async ({ body, user, status }) => {
            if (!user) return status(401, { error: "Unauthorized" })
            return putBookmarks(user.id, body)
        },
    )
    .patch(
        "/:bookmarkId",
        {
            auth: true,
            params: "Bookmarks.ByBookmarkId.Params",
            body: "Bookmarks.ByBookmarkIdPatch.Body",
            response: {
                200: "Bookmarks.ByBookmarkIdPatch.Response",
                401: "Common.Error",
                404: "Common.Error",
                422: "Common.Error",
            },
            detail: { summary: "Update a bookmark", tags: ["Bookmarks"] },
        },
        async ({ params, body, user, status }) => {
            if (!user) return status(401, { error: "Unauthorized" })
            const bookmark = await updateBookmark(user.id, params.bookmarkId, body)
            if (!bookmark) return status(404, { error: "Bookmark not found" })
            return { success: true, bookmark }
        },
    )
    .delete(
        "/:bookmarkId",
        {
            auth: true,
            params: "Bookmarks.ByBookmarkId.Params",
            response: {
                200: "Bookmarks.ByBookmarkIdDelete.Response",
                401: "Common.Error",
                404: "Common.Error",
                422: "Common.Error",
            },
            detail: { summary: "Delete a bookmark", tags: ["Bookmarks"] },
        },
        async ({ params, user, status }) => {
            if (!user) return status(401, { error: "Unauthorized" })
            const deleted = await deleteBookmark(user.id, params.bookmarkId)
            if (!deleted) return status(404, { error: "Bookmark not found" })
            return { success: true }
        },
    )
