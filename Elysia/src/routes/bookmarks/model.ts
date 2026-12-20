import { t } from "elysia"
import type { UnwrapSchema } from "elysia"

export const bookmarkSchema = t.Object({
  id: t.String(),
  userId: t.String(),
  title: t.String(),
  url: t.String(),
  icon: t.Nullable(t.String()),
  color: t.Nullable(t.String()),
  pinned: t.Boolean(),
  appId: t.Nullable(t.String()),
  group: t.Nullable(t.String()),
  order: t.Number(),
  createdAt: t.String(),
  updatedAt: t.String(),
})

export type BookmarkDto = UnwrapSchema<typeof bookmarkSchema>

export const listBookmarksQuerySchema = t.Object({
  page: t.Optional(t.Numeric({ minimum: 1 })),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 100 })),
  group: t.Optional(t.String()),
  pinned: t.Optional(t.Boolean()),
})

export const listBookmarksResponseSchema = t.Object({
  success: t.Boolean(),
  bookmarks: t.Array(bookmarkSchema),
  groups: t.Array(t.String()),
  pagination: t.Object({
    page: t.Number(),
    limit: t.Number(),
    total: t.Number(),
    totalPages: t.Number(),
    hasMore: t.Boolean(),
  }),
})

export const createBookmarkBodySchema = t.Object({
  title: t.String({ minLength: 1, maxLength: 120 }),
  url: t.String({ minLength: 1, maxLength: 2048 }),
  icon: t.Optional(t.Nullable(t.String({ maxLength: 100 }))),
  color: t.Optional(t.Nullable(t.String({ maxLength: 50 }))),
  pinned: t.Optional(t.Boolean()),
  appId: t.Optional(t.Nullable(t.String({ maxLength: 64 }))),
  group: t.Optional(t.Nullable(t.String({ maxLength: 64 }))),
})

export type CreateBookmarkBody = UnwrapSchema<typeof createBookmarkBodySchema>

export const updateBookmarkBodySchema = t.Object({
  title: t.Optional(t.String({ minLength: 1, maxLength: 120 })),
  url: t.Optional(t.String({ minLength: 1, maxLength: 2048 })),
  icon: t.Optional(t.Nullable(t.String({ maxLength: 100 }))),
  color: t.Optional(t.Nullable(t.String({ maxLength: 50 }))),
  pinned: t.Optional(t.Boolean()),
  appId: t.Optional(t.Nullable(t.String({ maxLength: 64 }))),
  group: t.Optional(t.Nullable(t.String({ maxLength: 64 }))),
  order: t.Optional(t.Number()),
})

export type UpdateBookmarkBody = UnwrapSchema<typeof updateBookmarkBodySchema>

export const putBookmarksBodySchema = t.Object({
  bookmarks: t.Array(
    t.Object({
      id: t.String({ minLength: 1 }),
      title: t.String({ minLength: 1, maxLength: 120 }),
      url: t.String({ minLength: 1, maxLength: 2048 }),
      icon: t.Optional(t.Nullable(t.String({ maxLength: 100 }))),
      color: t.Optional(t.Nullable(t.String({ maxLength: 50 }))),
      pinned: t.Optional(t.Boolean()),
      appId: t.Optional(t.Nullable(t.String({ maxLength: 64 }))),
      group: t.Optional(t.Nullable(t.String({ maxLength: 64 }))),
      order: t.Optional(t.Number()),
    })
  ),
})

export type PutBookmarksBody = UnwrapSchema<typeof putBookmarksBodySchema>
