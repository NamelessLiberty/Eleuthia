import { BASE_CONFIG_DEFAULTS, baseConfigProperties, createConfigPlugin } from "@NamelessLiberty/elysia"
import { t } from "elysia"
import { DEFAULT_SESSION_TTL_SECONDS, SECONDS_PER_MINUTE } from "../constants"
import { db } from "../prisma/db"

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue }

export const externalOAuthProviderSchema = t.Object({
  id: t.String({ minLength: 1 }),
  name: t.String({ minLength: 1 }),
  clientId: t.String({ minLength: 1 }),
  clientSecret: t.String({ minLength: 1 }),
  authorizationUrl: t.String({ minLength: 1 }),
  tokenUrl: t.String({ minLength: 1 }),
  userInfoUrl: t.String({ minLength: 1 }),
  scopes: t.Array(t.String()),
  enabled: t.Boolean(),
})

export const configSchema = t.Object({
  ...baseConfigProperties,
  allowRegistration: t.Boolean(),
  requireEmailVerification: t.Boolean(),
  sessionTtlSeconds: t.Number({ minimum: SECONDS_PER_MINUTE }),
  externalOAuthProviders: t.Array(externalOAuthProviderSchema),
})

export const configManager = createConfigPlugin({
  appId: "eleuthia",
  schema: configSchema,
  defaults: {
    ...BASE_CONFIG_DEFAULTS,
    allowRegistration: true,
    requireEmailVerification: false,
    sessionTtlSeconds: DEFAULT_SESSION_TTL_SECONDS,
    externalOAuthProviders: [],
  },
  store: {
    findById: (id) => db.orm.config.where({ id }).first(),
    upsert: (id, settings) => {
      const jsonSettings = settings as unknown as JsonValue
      return db.orm.config.where({ id }).upsert({
        create: { id, settings: jsonSettings },
        update: { settings: jsonSettings, updatedAt: new Date() },
      })
    },
  },
})

export const configRoutes = configManager.plugin
