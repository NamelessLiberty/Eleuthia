import { Elysia, inAotBuild } from "elysia"
import { cors } from "@elysia/cors"
import { compress } from "@elysia/compress"
import { fromTypes, openapi } from "@elysia/openapi"
import { opentelemetry } from "@elysia/opentelemetry"
import { serverTiming } from "@elysia/server-timing"
import { BatchSpanProcessor } from "@opentelemetry/sdk-trace-node"
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-proto"
import { elysiaLogger } from "@logtape/elysia"
import { formatHttpLog, logger, shouldSkipHttpLog } from "./libs/logger.ts"
import { isAllowedOrigin } from "./libs/allowedOrigins.ts"
import { defaultsConfig } from "./libs/config/defaults.ts"
import { rateLimit } from "elysia-nazli"
import { redisStore } from "elysia-nazli/redis"
import { csrfPlugin } from "@namelessliberty/shared/csrf"
import { HEADER_TARGET_APP } from "@namelessliberty/shared/discovery"
import { healthcheckPlugin } from "@namelessliberty/shared/healthcheck"
import { securityHeadersPlugin } from "@namelessliberty/shared/security"
import { assets } from "./libs/assets.ts"
import { discovery } from "./libs/discovery.ts"
import { authProvider, oidcPlugin, sessionPlugin } from "./libs/auth/index.ts"
import { mongoDb } from "./libs/prisma/db.ts"
import { redis } from "./libs/redis/index.ts"
import { setGlobalAuthOverrides } from "@namelessliberty/shared/session"
import { bookmarkRoutes } from "./routes/bookmarks/index.ts"
import { connectionRoutes } from "./routes/connections/index.ts"
import { adminEmailRoutes } from "./routes/admin/email/index.ts"
import { adminUserRoutes } from "./routes/admin/users/index.ts"
import { notificationRoutes } from "./routes/notifications/index.ts"
import { profileRoutes } from "./routes/profile/index.ts"
import { internalUserRoutes } from "./routes/internal-users/index.ts"

const serverLogger = logger.getChild("Elysia")

setGlobalAuthOverrides({
    disableRoleChecks: true,
    disablePermissionChecks: true
})

export const app = new Elysia({ name: defaultsConfig.name, abortSignal: true, strictPath: false })
    .onStart(() => {
        serverLogger.info("Starting")
    })
    .onStop(() => {
        serverLogger.info("Stopped")
    })
    .use(
        opentelemetry({
            serviceName: defaultsConfig.name,
            spanProcessors: inAotBuild()
                ? []
                : [new BatchSpanProcessor(new OTLPTraceExporter())],
        }),
    )
    .use(
        elysiaLogger({
            category: [defaultsConfig.name, "http"],
            context: true,
            completionLevel: (_ctx, { status }) =>
                status >= 500 ? "error" : status >= 400 ? "warning" : "info",
            skip: shouldSkipHttpLog,
            format: formatHttpLog,
        }),
    )
    .use(
        cors({
            methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
            allowedHeaders: [
                "Content-Type",
                "Authorization",
                "x-api-key",
                "apikey",
                HEADER_TARGET_APP,
            ],
            exposeHeaders: [
                "x-ratelimit-limit",
                "x-ratelimit-remaining",
                "x-ratelimit-reset",
                "retry-after",
            ],
            origin: isAllowedOrigin,
            credentials: true,
        }),
    )
    .use(securityHeadersPlugin())
    .use(
        csrfPlugin({
            isAllowedOrigin,
            isTrustedRequest: discovery.isTrustedPeerRequest,
            ignorePaths: ["/oauth/token", "/oauth/revoke", "/oauth/introspect", "/oauth/device"],
        }),
    )
    .use(
        compress({
            encodings: ["deflate", "gzip"],
            options: {
                gzip: { level: 6 },
                deflate: { level: 6 },
            },
        }),
    )
    .use(discovery.plugin)
    .use(
        rateLimit({
            window: defaultsConfig.rateLimit.window,
            limit: defaultsConfig.rateLimit.limit,
            namespace: defaultsConfig.name,
            algorithm: "gcra",
            ban: "1m",
            store: inAotBuild() ? undefined : redisStore(redis),
            storeTimeout: "200ms",
            fallbackStore: true,
            skip: discovery.shouldSkipRateLimit,
            keyGenerator: discovery.rateLimitKeyGenerator,
        }),
    )
    .use(
        openapi({
            provider: "scalar",
            documentation: {
                servers: [{ url: "/elysia" }],
            },
            scalar: {
                darkMode: true,
            },
            references: fromTypes("src/index.ts"),
        }),
    )
    .use(serverTiming())
    .use(
        healthcheckPlugin({
            service: defaultsConfig.name,
            checks: inAotBuild()
                ? {}
                : {
                    redis: async () => (await redis.ping()) === "PONG",
                    db: async () => {
                        if (!mongoDb) return false
                        await mongoDb.command({ ping: 1 })
                        return true
                    },
                },
        }),
    )
    .use(sessionPlugin)
    .use(authProvider.plugin)
    .use(oidcPlugin)
    .use(bookmarkRoutes)
    .use(connectionRoutes)
    .use(adminEmailRoutes)
    .use(adminUserRoutes)
    .use(assets.plugin)
    .use(notificationRoutes)
    .use(profileRoutes)
    .use(internalUserRoutes)

export type App = typeof app
