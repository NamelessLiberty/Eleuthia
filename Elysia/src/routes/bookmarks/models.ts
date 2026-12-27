import { t } from "elysia"
import type { UnwrapSchema } from "elysia"
import { ErrorResponse } from "@namelessliberty/shared/auth"

export const BookmarkSchema = t.Object({
    id: t.String({ minLength: 1, maxLength: 128 }),
    userId: t.String({ minLength: 1, maxLength: 128 }),
    title: t.String({ minLength: 1, maxLength: 120 }),
    url: t.String({ minLength: 1, maxLength: 2048 }),
    icon: t.Nullable(t.String({ maxLength: 100 })),
    color: t.Nullable(t.String({ maxLength: 50 })),
    pinned: t.Boolean(),
    appId: t.Nullable(t.String({ maxLength: 64 })),
    group: t.Nullable(t.String({ maxLength: 64 })),
    order: t.Integer({ minimum: 0 }),
    createdAt: t.String({ minLength: 1, maxLength: 64 }),
    updatedAt: t.String({ minLength: 1, maxLength: 64 }),
})

export type BookmarkDto = UnwrapSchema<typeof BookmarkSchema>

export const BookmarksModel = {
    GetQuery: t.Object({
        page: t.Optional(t.Numeric({ minimum: 1, maximum: 10_000 })),
        limit: t.Optional(t.Numeric({ minimum: 1, maximum: 100 })),
        group: t.Optional(t.String({ maxLength: 64 })),
        pinned: t.Optional(t.BooleanString()),
    }),
    GetResponse: t.Object({
        success: t.Boolean(),
        bookmarks: t.Array(BookmarkSchema, { maxItems: 100 }),
        groups: t.Array(t.String({ maxLength: 64 }), { maxItems: 500 }),
        pagination: t.Object({
            page: t.Integer({ minimum: 1 }),
            limit: t.Integer({ minimum: 1, maximum: 100 }),
            total: t.Integer({ minimum: 0 }),
            totalPages: t.Integer({ minimum: 1 }),
            hasMore: t.Boolean(),
        }),
    }),
    PostBody: t.Object({
        title: t.String({ minLength: 1, maxLength: 120 }),
        url: t.String({ minLength: 1, maxLength: 2048 }),
        icon: t.Optional(t.Nullable(t.String({ maxLength: 100 }))),
        color: t.Optional(t.Nullable(t.String({ maxLength: 50 }))),
        pinned: t.Optional(t.Boolean()),
        appId: t.Optional(t.Nullable(t.String({ maxLength: 64 }))),
        group: t.Optional(t.Nullable(t.String({ maxLength: 64 }))),
    }),
    PostResponse: t.Object({
        success: t.Boolean(),
        bookmark: BookmarkSchema,
    }),
    PutBody: t.Object({
        bookmarks: t.Array(
            t.Object({
                id: t.String({ minLength: 1, maxLength: 128 }),
                title: t.String({ minLength: 1, maxLength: 120 }),
                url: t.String({ minLength: 1, maxLength: 2048 }),
                icon: t.Optional(t.Nullable(t.String({ maxLength: 100 }))),
                color: t.Optional(t.Nullable(t.String({ maxLength: 50 }))),
                pinned: t.Optional(t.Boolean()),
                appId: t.Optional(t.Nullable(t.String({ maxLength: 64 }))),
                group: t.Optional(t.Nullable(t.String({ maxLength: 64 }))),
                order: t.Optional(t.Integer({ minimum: 0, maximum: 100_000 })),
            }),
            { maxItems: 500 },
        ),
    }),
    PutResponse: t.Object({
        success: t.Boolean(),
    }),
    ByBookmarkIdParams: t.Object({
        bookmarkId: t.String({ minLength: 1, maxLength: 128 }),
    }),
    ByBookmarkIdPatchBody: t.Object({
        title: t.Optional(t.String({ minLength: 1, maxLength: 120 })),
        url: t.Optional(t.String({ minLength: 1, maxLength: 2048 })),
        icon: t.Optional(t.Nullable(t.String({ maxLength: 100 }))),
        color: t.Optional(t.Nullable(t.String({ maxLength: 50 }))),
        pinned: t.Optional(t.Boolean()),
        appId: t.Optional(t.Nullable(t.String({ maxLength: 64 }))),
        group: t.Optional(t.Nullable(t.String({ maxLength: 64 }))),
        order: t.Optional(t.Integer({ minimum: 0, maximum: 100_000 })),
    }),
    ByBookmarkIdPatchResponse: t.Object({
        success: t.Boolean(),
        bookmark: BookmarkSchema,
    }),
    ByBookmarkIdDeleteResponse: t.Object({
        success: t.Boolean(),
    }),
}

export type CreateBookmarkBody = UnwrapSchema<typeof BookmarksModel.PostBody>
export type UpdateBookmarkBody = UnwrapSchema<typeof BookmarksModel.ByBookmarkIdPatchBody>
export type PutBookmarksBody = UnwrapSchema<typeof BookmarksModel.PutBody>

export const bookmarksModels = {
    "Common.Error": ErrorResponse,
    "Bookmarks.Item": BookmarkSchema,
    "Bookmarks.Get.Query": BookmarksModel.GetQuery,
    "Bookmarks.Get.Response": BookmarksModel.GetResponse,
    "Bookmarks.Post.Body": BookmarksModel.PostBody,
    "Bookmarks.Post.Response": BookmarksModel.PostResponse,
    "Bookmarks.Put.Body": BookmarksModel.PutBody,
    "Bookmarks.Put.Response": BookmarksModel.PutResponse,
    "Bookmarks.ByBookmarkId.Params": BookmarksModel.ByBookmarkIdParams,
    "Bookmarks.ByBookmarkIdPatch.Body": BookmarksModel.ByBookmarkIdPatchBody,
    "Bookmarks.ByBookmarkIdPatch.Response": BookmarksModel.ByBookmarkIdPatchResponse,
    "Bookmarks.ByBookmarkIdDelete.Response": BookmarksModel.ByBookmarkIdDeleteResponse,
}
