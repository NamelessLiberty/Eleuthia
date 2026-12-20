import { Elysia, t } from "elysia"
import { HTTP_NOT_FOUND } from "../../constants"
import { sessionPlugin } from "../../plugins/session"
import {
  bookmarkSchema,
  createBookmarkBodySchema,
  listBookmarksQuerySchema,
  listBookmarksResponseSchema,
  putBookmarksBodySchema,
  updateBookmarkBodySchema,
} from "./model"
import {
  createBookmark,
  deleteBookmark,
  listBookmarks,
  putBookmarks,
  updateBookmark,
} from "./service"

export const bookmarkRoutes = new Elysia({ name: "eleuthia-bookmark-routes", prefix: "/bookmarks" })
  .use(sessionPlugin)
  .get(
    "/",
    {
      requireAuth: true,
      query: listBookmarksQuerySchema,
      response: listBookmarksResponseSchema,
      detail: { summary: "List user bookmarks", tags: ["Bookmarks"] },
    },
    async ({ query, session }) => {
      const user = session.requireUser()
      return listBookmarks(user.id, query)
    }
  )
  .post(
    "/",
    {
      requireAuth: true,
      body: createBookmarkBodySchema,
      response: { 200: t.Object({ success: t.Boolean(), bookmark: bookmarkSchema }) },
      detail: { summary: "Create a bookmark", tags: ["Bookmarks"] },
    },
    async ({ body, session }) => {
      const user = session.requireUser()
      const bookmark = await createBookmark(user.id, body)
      return { success: true, bookmark }
    }
  )
  .put(
    "/",
    {
      requireAuth: true,
      body: putBookmarksBodySchema,
      response: { 200: t.Object({ success: t.Boolean() }) },
      detail: { summary: "Reorder and batch-update bookmarks", tags: ["Bookmarks"] },
    },
    async ({ body, session }) => {
      const user = session.requireUser()
      return putBookmarks(user.id, body)
    }
  )
  .patch(
    "/:bookmarkId",
    {
      requireAuth: true,
      params: t.Object({ bookmarkId: t.String({ minLength: 1 }) }),
      body: updateBookmarkBodySchema,
      response: {
        200: t.Object({ success: t.Boolean(), bookmark: bookmarkSchema }),
        404: t.Object({ error: t.String() }),
      },
      detail: { summary: "Update a bookmark", tags: ["Bookmarks"] },
    },
    async ({ params, body, session, status }) => {
      const user = session.requireUser()
      const bookmark = await updateBookmark(user.id, params.bookmarkId, body)
      if (!bookmark) return status(HTTP_NOT_FOUND, { error: "Bookmark not found" })
      return { success: true, bookmark }
    }
  )
  .delete(
    "/:bookmarkId",
    {
      requireAuth: true,
      params: t.Object({ bookmarkId: t.String({ minLength: 1 }) }),
      response: {
        200: t.Object({ success: t.Boolean() }),
        404: t.Object({ error: t.String() }),
      },
      detail: { summary: "Delete a bookmark", tags: ["Bookmarks"] },
    },
    async ({ params, session, status }) => {
      const user = session.requireUser()
      const deleted = await deleteBookmark(user.id, params.bookmarkId)
      if (!deleted) return status(HTTP_NOT_FOUND, { error: "Bookmark not found" })
      return { success: true }
    }
  )
