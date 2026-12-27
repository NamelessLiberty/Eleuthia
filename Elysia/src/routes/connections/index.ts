import { Elysia } from "elysia"
import { authGuardPlugin } from "@namelessliberty/shared/auth"
import { sessionPlugin } from "../../libs/auth/index.ts"
import { db } from "../../libs/prisma/db.ts"
import { connectionsModels } from "./models.ts"
import {
    createCredentialConnection,
    getServiceConnectionCredential,
    handleConnectionOAuthCallback,
    listProvidersWithConfig,
    serializeConnection,
    startConnectionOAuth,
    syncConnectionProfile,
    updateProviderConfig,
} from "./service.ts"

export const connectionRoutes = new Elysia({
    name: "eleuthia-connection-routes",
    prefix: "/connections",
})
    .use(authGuardPlugin)
    .use(sessionPlugin)
    .model(connectionsModels)
    .get(
        "/providers",
        {
            auth: true,
            response: {
                200: "Connections.ProvidersGet.Response",
                401: "Common.Error",
            },
            detail: {
                summary: "List all supported connection providers and configuration status",
                tags: ["Connections"],
            },
        },
        async () => ({
            providers: await listProvidersWithConfig(),
        }),
    )
    .put(
        "/providers/:provider",
        {
            permissions: ["eleuthia.connections.manage"],
            params: "Connections.ProviderParams",
            body: "Connections.ProvidersByProviderPut.Body",
            response: {
                200: "Connections.ProvidersByProviderPut.Response",
                401: "Common.Error",
                403: "Common.Error",
                404: "Common.Error",
                422: "Common.Error",
            },
            detail: {
                summary: "Update provider OAuth credentials, enabled flag, or custom API URL",
                tags: ["Connections"],
            },
        },
        async ({ params, body, status }) => {
            const updated = await updateProviderConfig(params.provider, body)
            if (!updated) return status(404, { error: "Unknown connection provider" })
            return { success: true, providers: await listProvidersWithConfig() }
        },
    )
    .get(
        "/",
        {
            auth: true,
            response: {
                200: "Connections.Get.Response",
                401: "Common.Error",
            },
            detail: { summary: "List current user's external connections", tags: ["Connections"] },
        },
        async ({ user, status }) => {
            if (!user) return status(401, { error: "Unauthorized" })
            const rows = await db.orm.connections.where({ userId: user.id }).all()
            return { connections: rows.map(serializeConnection) }
        },
    )
    .post(
        "/:provider/oauth/start",
        {
            auth: true,
            params: "Connections.ProviderParams",
            body: "Connections.ByProviderOAuthStartPost.Body",
            response: {
                200: "Connections.ByProviderOAuthStartPost.Response",
                400: "Common.Error",
                401: "Common.Error",
                422: "Common.Error",
            },
            detail: {
                summary: "Start OAuth2 linking flow for a connection provider",
                tags: ["Connections"],
            },
        },
        async ({ params, body, user, status }) => {
            if (!user) return status(401, { error: "Unauthorized" })
            const res = await startConnectionOAuth(user.id, params.provider, body)
            if (!res.ok) return status(400, { error: res.error })
            return { authorizationUrl: res.authorizationUrl }
        },
    )
    .get(
        "/:provider/oauth/callback",
        {
            public: true,
            params: "Connections.ProviderParams",
            query: "Connections.ByProviderOAuthCallbackGet.Query",
            response: {
                400: "Common.Error",
                422: "Common.Error",
            },
            detail: {
                summary: "Complete OAuth2 connection linking callback",
                tags: ["Connections"],
            },
        },
        async ({ params, query, redirect, status }) => {
            const code = query.code ?? query.token
            if (query.error || !code || !query.state) {
                return status(400, { error: query.error ?? "Missing code or state" })
            }
            const res = await handleConnectionOAuthCallback(params.provider, code, query.state)
            if (!res.ok) return status(400, { error: res.error })
            return redirect(res.redirectUri)
        },
    )
    .post(
        "/:provider",
        {
            auth: true,
            params: "Connections.ProviderParams",
            body: "Connections.ByProviderPost.Body",
            response: {
                201: "Connections.ByProviderPost.Response",
                400: "Common.Error",
                401: "Common.Error",
                422: "Common.Error",
            },
            detail: {
                summary: "Connect an API-key or credentials-based provider",
                tags: ["Connections"],
            },
        },
        async ({ params, body, user, status }) => {
            if (!user) return status(401, { error: "Unauthorized" })
            try {
                const res = await createCredentialConnection(user.id, params.provider, body)
                if (!res.ok) return status(400, { error: res.error })
                return status(201, { success: true, connection: res.connection })
            } catch (err) {
                return status(400, {
                    error:
                        err instanceof Error
                            ? err.message
                            : "Failed to verify connection credentials",
                })
            }
        },
    )
    .patch(
        "/:id",
        {
            auth: true,
            params: "Connections.ById.Params",
            body: "Connections.ByIdPatch.Body",
            response: {
                200: "Connections.ByIdPatch.Response",
                401: "Common.Error",
                404: "Common.Error",
                422: "Common.Error",
            },
            detail: {
                summary: "Update connection label, default flag, API URL, privacy, or settings",
                tags: ["Connections"],
            },
        },
        async ({ params, body, user, status }) => {
            if (!user) return status(401, { error: "Unauthorized" })
            const row = await db.orm.connections.where({ id: params.id }).first()
            if (!row || row.userId !== user.id) {
                return status(404, { error: "Connection not found" })
            }

            if (body.isDefault) {
                const siblings = await db.orm.connections
                    .where({ userId: user.id, provider: row.provider })
                    .all()
                await Promise.all(
                    siblings
                        .filter((s) => s.id !== row.id && s.isDefault)
                        .map((s) =>
                            db.orm.connections
                                .where({ id: s.id })
                                .updateFirst({ isDefault: false }),
                        ),
                )
            }

            await db.orm.connections.where({ id: row.id }).updateFirst({
                label: body.label === undefined ? row.label : body.label,
                isDefault: body.isDefault ?? row.isDefault,
                apiUrl: body.apiUrl === undefined ? row.apiUrl : body.apiUrl,
                visibility: body.visibility ?? row.visibility,
                showOnProfile: body.showOnProfile ?? row.showOnProfile,
                syncProfile: body.syncProfile ?? row.syncProfile,
                settings: body.settings !== undefined ? (body.settings as never) : row.settings,
                updatedAt: new Date(),
            })

            const updated = await db.orm.connections.where({ id: row.id }).first()
            return { success: true, connection: serializeConnection(updated!) }
        },
    )
    .delete(
        "/:id",
        {
            auth: true,
            params: "Connections.ById.Params",
            response: {
                200: "Connections.ByIdDelete.Response",
                401: "Common.Error",
                404: "Common.Error",
                422: "Common.Error",
            },
            detail: { summary: "Disconnect and delete a connection", tags: ["Connections"] },
        },
        async ({ params, user, status }) => {
            if (!user) return status(401, { error: "Unauthorized" })
            const row = await db.orm.connections.where({ id: params.id }).first()
            if (!row || row.userId !== user.id) {
                return status(404, { error: "Connection not found" })
            }
            await db.orm.connections.where({ id: row.id }).deleteFirst()
            return { success: true }
        },
    )
    .post(
        "/:id/sync",
        {
            auth: true,
            params: "Connections.ById.Params",
            response: {
                200: "Connections.ByIdSyncPost.Response",
                400: "Common.Error",
                401: "Common.Error",
                404: "Common.Error",
                422: "Common.Error",
                429: "Connections.CooldownError",
            },
            detail: {
                summary: "Sync external profile for a connection (5-minute cooldown)",
                tags: ["Connections"],
            },
        },
        async ({ params, user, status }) => {
            if (!user) return status(401, { error: "Unauthorized" })
            try {
                const res = await syncConnectionProfile(user.id, params.id, true)
                if (!res.ok) {
                    if (res.code === "COOLDOWN") {
                        return status(429, {
                            error: res.error,
                            retryAfterSeconds: res.retryAfterSeconds,
                        })
                    }
                    return status(404, { error: res.error })
                }
                return { success: true, connection: res.connection }
            } catch (err) {
                return status(400, {
                    error: err instanceof Error ? err.message : "Sync failed",
                })
            }
        },
    )
    .get(
        "/:provider/credential",
        {
            public: true,
            internalOnly: true,
            params: "Connections.ProviderParams",
            query: "Connections.ByProviderCredentialGet.Query",
            response: {
                200: "Connections.ByProviderCredentialGet.Response",
                403: "Common.Error",
                404: "Common.Error",
                422: "Common.Error",
            },
            detail: {
                summary: "Internal service endpoint to retrieve auto-refreshed connection credentials",
                tags: ["Connections"],
            },
        },
        async ({ params, query, status }) => {
            const cred = await getServiceConnectionCredential(
                query.userId,
                params.provider,
                query.connectionId,
            )
            if (!cred) return status(404, { error: "Connection not found" })
            return cred
        },
    )
