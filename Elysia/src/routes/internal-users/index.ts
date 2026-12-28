import { Elysia, t } from "elysia"
import { authGuardPlugin } from "@namelessliberty/shared/auth"
import { db } from "../../libs/prisma/db.ts"

const PublicPeerUserSchema = t.Object({
    id: t.String(),
    username: t.String(),
    displayName: t.Nullable(t.String()),
    avatarUrl: t.Nullable(t.String()),
})

/**
 * Internal peer-only user lookup endpoints for NamelessLiberty apps (e.g. Akaromi).
 * Enforces exact username/email match to prevent user enumeration.
 */
export const internalUserRoutes = new Elysia({
    name: "eleuthia-internal-user-routes",
    prefix: "/internal/users",
})
    .use(authGuardPlugin)
    .post(
        "/lookup",
        {
            public: true,
            internalOnly: true,
            body: t.Object({
                identifier: t.String({ minLength: 1, maxLength: 254 }),
            }),
            response: {
                200: t.Object({
                    user: t.Nullable(PublicPeerUserSchema),
                }),
                403: t.Object({ error: t.String() }),
            },
            detail: { hide: true },
        },
        async ({ body }) => {
            const raw = body.identifier.trim()
            if (!raw) return { user: null }

            const byUsername = await db.orm.users.where({ username: raw }).first()
            let found = byUsername
            if (!found) {
                found = await db.orm.users.where({ email: raw.toLowerCase() }).first()
            }
            if (!found) {
                const all = await db.orm.users.all()
                const lower = raw.toLowerCase()
                found =
                    all.find(
                        (u) =>
                            u.username.toLowerCase() === lower ||
                            u.email.toLowerCase() === lower,
                    ) ?? null
            }

            if (!found || found.disabled) {
                return { user: null }
            }

            return {
                user: {
                    id: found.id,
                    username: found.username,
                    displayName: found.displayName ?? null,
                    avatarUrl: found.avatarUrl ?? null,
                },
            }
        },
    )
    .post(
        "/batch",
        {
            public: true,
            internalOnly: true,
            body: t.Object({
                userIds: t.Array(t.String({ minLength: 1, maxLength: 128 }), {
                    maxItems: 100,
                }),
            }),
            response: {
                200: t.Object({
                    users: t.Array(PublicPeerUserSchema),
                }),
                403: t.Object({ error: t.String() }),
            },
            detail: { hide: true },
        },
        async ({ body }) => {
            const uniqueIds = Array.from(new Set(body.userIds.map((id) => id.trim()).filter(Boolean)))
            if (uniqueIds.length === 0) return { users: [] }

            const rows = await Promise.all(
                uniqueIds.map((id) => db.orm.users.where({ id }).first()),
            )
            return {
                users: rows
                    .filter((u): u is NonNullable<typeof u> => Boolean(u))
                    .map((u) => ({
                        id: u.id,
                        username: u.username,
                        displayName: u.displayName ?? null,
                        avatarUrl: u.avatarUrl ?? null,
                    })),
            }
        },
    )
