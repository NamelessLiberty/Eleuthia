import { generateHexId } from "@namelessliberty/shared/auth"
import { db } from "../../libs/prisma/db.ts"
import type {
    BookmarkDto,
    CreateBookmarkBody,
    PutBookmarksBody,
    UpdateBookmarkBody,
} from "./models.ts"

const DEFAULT_BOOKMARK_LIMIT = 50
const MAX_BOOKMARK_LIMIT = 100

interface BookmarkRow {
    id: string
    userId: string
    title: string
    url: string
    icon: string | null
    color: string | null
    pinned: boolean
    appId: string | null
    group: string | null
    order: number
    createdAt: Date
    updatedAt: Date
}

function formatBookmark(row: BookmarkRow): BookmarkDto {
    return {
        id: row.id,
        userId: row.userId,
        title: row.title,
        url: row.url,
        icon: row.icon ?? null,
        color: row.color ?? null,
        pinned: row.pinned,
        appId: row.appId ?? null,
        group: row.group ?? null,
        order: row.order,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
    }
}

export async function listBookmarks(
    userId: string,
    query?: {
        page?: number
        limit?: number
        group?: string
        pinned?: boolean
    },
) {
    const page = Math.max(1, query?.page ?? 1)
    const limit = Math.max(1, Math.min(MAX_BOOKMARK_LIMIT, query?.limit ?? DEFAULT_BOOKMARK_LIMIT))

    const allRows = await db.orm.bookmarks.where({ userId }).all()
    const filtered = allRows.filter((row) => {
        if (query?.group !== undefined && (row.group ?? "").trim() !== query.group.trim()) {
            return false
        }
        if (query?.pinned !== undefined && row.pinned !== query.pinned) return false
        return true
    })

    filtered.sort((a, b) => {
        if (a.pinned !== b.pinned) return b.pinned ? 1 : -1
        if (a.order !== b.order) return a.order - b.order
        return b.createdAt.getTime() - a.createdAt.getTime()
    })

    const total = filtered.length
    const totalPages = Math.max(1, Math.ceil(total / limit))
    const start = (page - 1) * limit
    const pageRows = filtered.slice(start, start + limit)

    const groups = Array.from(
        new Set(
            allRows
                .map((r) => r.group?.trim())
                .filter((g): g is string => Boolean(g && g.length > 0)),
        ),
    ).sort((a, b) => a.localeCompare(b))

    return {
        success: true,
        bookmarks: pageRows.map(formatBookmark),
        groups,
        pagination: {
            page,
            limit,
            total,
            totalPages,
            hasMore: page < totalPages,
        },
    }
}

export async function createBookmark(userId: string, body: CreateBookmarkBody): Promise<BookmarkDto> {
    const existing = await db.orm.bookmarks.where({ userId }).all()
    const maxOrder = existing.reduce((max, row) => Math.max(max, row.order), -1)

    const created = await db.orm.bookmarks.create({
        id: generateHexId(),
        userId,
        title: body.title.trim(),
        url: body.url.trim(),
        icon: body.icon?.trim() || "bookmark",
        color: body.color?.trim() || null,
        pinned: Boolean(body.pinned),
        appId: body.appId?.trim() || null,
        group: body.group?.trim() || null,
        order: maxOrder + 1,
        updatedAt: new Date(),
    })

    return formatBookmark(created)
}

export async function putBookmarks(
    userId: string,
    body: PutBookmarksBody,
): Promise<{ success: boolean }> {
    const now = new Date()
    for (let index = 0; index < body.bookmarks.length; index++) {
        const bm = body.bookmarks[index]
        if (!bm) continue
        const existing = await db.orm.bookmarks.where({ id: bm.id }).first()
        if (!existing || existing.userId !== userId) continue
        await db.orm.bookmarks.where({ id: bm.id }).updateFirst({
            order: bm.order ?? index,
            pinned: Boolean(bm.pinned),
            title: bm.title.trim(),
            url: bm.url.trim(),
            icon: bm.icon?.trim() || null,
            color: bm.color?.trim() || null,
            appId: bm.appId?.trim() || null,
            group: bm.group?.trim() || null,
            updatedAt: now,
        })
    }
    return { success: true }
}

export async function updateBookmark(
    userId: string,
    bookmarkId: string,
    body: UpdateBookmarkBody,
): Promise<BookmarkDto | null> {
    const existing = await db.orm.bookmarks.where({ id: bookmarkId }).first()
    if (!existing || existing.userId !== userId) return null

    const updated = await db.orm.bookmarks.where({ id: bookmarkId }).updateFirst({
        title: body.title !== undefined ? body.title.trim() : existing.title,
        url: body.url !== undefined ? body.url.trim() : existing.url,
        icon: body.icon !== undefined ? body.icon?.trim() || null : existing.icon,
        color: body.color !== undefined ? body.color?.trim() || null : existing.color,
        pinned: body.pinned !== undefined ? body.pinned : existing.pinned,
        appId: body.appId !== undefined ? body.appId?.trim() || null : existing.appId,
        group: body.group !== undefined ? body.group?.trim() || null : existing.group,
        order: body.order !== undefined ? body.order : existing.order,
        updatedAt: new Date(),
    })

    return updated ? formatBookmark(updated) : null
}

export async function deleteBookmark(userId: string, bookmarkId: string): Promise<boolean> {
    const existing = await db.orm.bookmarks.where({ id: bookmarkId }).first()
    if (!existing || existing.userId !== userId) return false
    await db.orm.bookmarks.where({ id: bookmarkId }).deleteFirst()
    return true
}
