import { inAotBuild } from "elysia"
import {
    createEleuthiaAuth,
    InMemoryAuthStorageAdapter,
    type EleuthiaAuthProvider,
} from "@namelessliberty/shared/auth"
import { eleuthiaSession } from "@namelessliberty/shared/session"
import { eleuthiaOidc } from "@namelessliberty/shared/oidc"
import { env } from "../../env.ts"
import { defaultsConfig } from "../config/defaults.ts"
import { discovery } from "../discovery.ts"
import { logger } from "../logger.ts"
import { db } from "../prisma/db.ts"
import { ELEUTHIA_PERMISSIONS, ELEUTHIA_ROLES } from "../rbac.ts"
import { redis } from "../redis/index.ts"
import { createPrismaAuthAdapter } from "./prisma-auth-adapter.ts"
import { createPrismaOidcAdapter } from "./prisma-oidc-adapter.ts"

const aot = inAotBuild()

const authAdapter = aot
    ? new InMemoryAuthStorageAdapter()
    : createPrismaAuthAdapter(() => db)

export const authProvider: EleuthiaAuthProvider = createEleuthiaAuth({
    appId: defaultsConfig.id,
    namespace: "eleuthia",
    issuer: env.OIDC_ISSUER ?? "http://localhost:11000",
    baseDomain: env.BASE_DOMAIN ?? "localhost",
    encryptionKey: env.ENCRYPTION_KEY ?? "0".repeat(64),
    rpName: defaultsConfig.name,
    quickConnectQrBaseUrl: `${env.NEXT_URL ?? "http://localhost:10000"}/quick-connect`,
    adapter: authAdapter,
    redis: aot ? null : redis,
    discovery,
    permissions: ELEUTHIA_PERMISSIONS,
    roles: ELEUTHIA_ROLES,
    isProd: env.NODE_ENV === "production",
    accessTtlSeconds: env.ACCESS_TOKEN_TTL_SECONDS ?? 900,
    refreshTtlSeconds: env.REFRESH_TOKEN_TTL_SECONDS ?? 2_592_000,
    // Keep cookie host-only (no Domain) while allowing Next proxy paths like `/elysia/auth/refresh`.
    refreshCookiePath: "/",
    allowRegistration: env.ALLOW_REGISTRATION ?? true,
    smtp: env.SMTP_HOST
        ? {
              host: env.SMTP_HOST,
              port: env.SMTP_PORT,
              secure: env.SMTP_SECURE,
              user: env.SMTP_USER,
              password: env.SMTP_PASS,
              fromEmail: env.SMTP_FROM_EMAIL,
              fromName: env.SMTP_FROM_NAME,
          }
        : undefined,
    logger: logger.getChild("auth"),
})

export const sessionPlugin = eleuthiaSession({
    appId: defaultsConfig.id,
    namespace: "eleuthia",
    issuer: env.OIDC_ISSUER ?? "http://localhost:11000",
    discovery,
    redis: aot ? null : redis,
    localProvider: authProvider.localProvider,
    revocationCache: authProvider.revocationCache,
    defaultAuth: true,
})

export const oidcPlugin = eleuthiaOidc({
    issuer: env.OIDC_ISSUER ?? "http://localhost:11000",
    namespace: "eleuthia",
    keyManager: authProvider.keyManager,
    adapter: createPrismaOidcAdapter(() => db, authProvider.services.roles),
    redis: aot ? null : redis,
    loginUrl: `${env.NEXT_URL ?? "http://localhost:10000"}/login`,
    consentUrl: `${env.NEXT_URL ?? "http://localhost:10000"}/oauth`,
    deviceVerificationUrl: `${env.NEXT_URL ?? "http://localhost:10000"}/activate`,
    accessTtlSeconds: env.ACCESS_TOKEN_TTL_SECONDS ?? 900,
    refreshTtlSeconds: env.REFRESH_TOKEN_TTL_SECONDS ?? 2_592_000,
})
