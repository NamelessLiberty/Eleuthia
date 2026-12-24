import { Elysia } from "elysia"
import { websocket } from "elysia/websocket"
import { compress } from "@elysia/compress"
import { fromTypes, openapi } from "@elysia/openapi"
import { serverTiming } from "@elysia/server-timing"
import {
  corsPlugin,
  DEFAULT_RATE_LIMIT_CONFIG,
  dynamicRateLimitPlugin,
  healthcheckPlugin,
  httpLogger,
  infoPlugin,
} from "@NamelessLiberty/elysia"
import appConfig from "../../eleuthia.json"
import { LOGIN_RATE_LIMIT, REGISTER_RATE_LIMIT } from "./constants"
import { env } from "./env/env"
import { cleanupCronPlugin } from "./plugins/cleanup-cron"
import { adminEmailRoutes } from "./routes/admin/email"
import { adminUserRoutes } from "./routes/admin/users"
import { apiKeyRoutes } from "./routes/apikeys"
import { appDiscoveryRoutes, startSelfAppHeartbeat } from "./routes/apps"
import { authRoutes } from "./routes/auth"
import { backupCodeRoutes } from "./routes/backup-codes"
import { bookmarkRoutes } from "./routes/bookmarks"
import { configManager, configRoutes } from "./routes/config"
import { connectionRoutes } from "./routes/connections"
import { email2faRoutes } from "./routes/email-2fa"
import { encryptionRoutes } from "./routes/encryption"
import { externalAuthRoutes } from "./routes/external"
import { notificationRoutes } from "./routes/notifications"
import { oauthRoutes } from "./routes/oauth"
import { passkeyRoutes } from "./routes/passkeys"
import { profileRoutes } from "./routes/profile"
import { qcRoutes } from "./routes/qc"
import { roleRoutes } from "./routes/roles"
import { sessionRoutes } from "./routes/sessions"
import { totpRoutes } from "./routes/totp"
import { wellKnownRoutes } from "./routes/well-known"

export const app = new Elysia({ name: "eleuthia-api" })
  .use(websocket())
  .use(corsPlugin())
  .use(httpLogger(["eleuthia", "http"]))
  .use(
    openapi({
      provider: "scalar",
      scalar: {
        darkMode: true,
      },
      documentation: {
        info: {
          title: "Eleuthia Elysia Api",
          version: appConfig.version,
          description: "Self hosted user management",
        },
      },
      references: fromTypes("src/index.ts"),
    })
  )
  .use(serverTiming())
  .use(compress())
  .use(
    dynamicRateLimitPlugin({
      secret: env.RATE_LIMIT_SECRET,
      internalSecret: env.INTERNAL_SERVICE_SECRET,
      getConfig: ({ path, method }) => {
        if (method === "POST" && path === "/eleuthia/auth/register") return REGISTER_RATE_LIMIT
        if (method === "POST" && path === "/eleuthia/auth/login") return LOGIN_RATE_LIMIT
        return configManager.getCached()?.settings.rateLimit ?? DEFAULT_RATE_LIMIT_CONFIG
      },
    })
  )
  .use(configRoutes)
  .use(cleanupCronPlugin)
  .use(healthcheckPlugin("eleuthia"))
  .use(
    infoPlugin({
      name: appConfig.name,
      description: appConfig.description,
      gradient: appConfig.gradient,
      logo: `${env.APP_URL}/logo.png`,
    })
  )
  .use(wellKnownRoutes)
  .group("/eleuthia", (group) =>
    group
      .use(adminEmailRoutes)
      .use(adminUserRoutes)
      .use(appDiscoveryRoutes)
      .use(authRoutes)
      .use(sessionRoutes)
      .use(apiKeyRoutes)
      .use(totpRoutes)
      .use(passkeyRoutes)
      .use(profileRoutes)
      .use(roleRoutes)
      .use(email2faRoutes)
      .use(backupCodeRoutes)
      .use(bookmarkRoutes)
      .use(qcRoutes)
      .use(externalAuthRoutes)
      .use(encryptionRoutes)
      .use(connectionRoutes)
      .use(notificationRoutes)
      .use(oauthRoutes)
  )

startSelfAppHeartbeat({
  id: "eleuthia",
  name: appConfig.name,
  description: appConfig.description,
  version: appConfig.version,
  gradient: appConfig.gradient,
  logo: `${env.APP_URL}/logo.png`,
  url: env.APP_URL,
  elysiaUrl: env.ELEUTHIA_URL,
})

export type App = typeof app
