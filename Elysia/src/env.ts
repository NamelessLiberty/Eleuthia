import { inAotBuild } from "elysia"
import { createBaseEnv, envBool, envNumber, envString } from "@namelessliberty/shared/env"
import {
    parseDevPortRange,
    parseSeedsList,
    parseUdpPort,
} from "@namelessliberty/shared/discovery"
import { defaultsConfig } from "./libs/config/defaults.ts"

export const env = createBaseEnv({
    id: defaultsConfig.id,
    elysiaPort: defaultsConfig.elysia.port,
    nextPort: defaultsConfig.next.port,
    discoveryPortRangeParser: parseDevPortRange,
    seedsListParser: parseSeedsList,
    udpPortParser: parseUdpPort,
    oidcIssuerUsesSelfPort: true,
    skipValidation: inAotBuild(),
    extra: {
        ENCRYPTION_KEY: envString({
            required: true,
            minLength: 32,
            description:
                "64-char hex key or >=32-char secret (HKDF-SHA256 derived) for AES-256-GCM at-rest encryption",
        }),
        ACCESS_TOKEN_TTL_SECONDS: envNumber({ default: 900, int: true, min: 60 }),
        REFRESH_TOKEN_TTL_SECONDS: envNumber({ default: 2_592_000, int: true, min: 300 }),
        ALLOW_REGISTRATION: envBool({ default: true }),
        SMTP_HOST: envString({ optional: true }),
        SMTP_PORT: envNumber({ default: 587, int: true, min: 1, max: 65_535 }),
        SMTP_SECURE: envBool({ default: false }),
        SMTP_USER: envString({ default: "" }),
        SMTP_PASS: envString({ default: "" }),
        SMTP_FROM_EMAIL: envString({ default: "noreply@localhost" }),
        SMTP_FROM_NAME: envString({ default: "Eleuthia" }),
        VAPID_PUBLIC_KEY: envString({ optional: true }),
        VAPID_PRIVATE_KEY: envString({ optional: true }),
        VAPID_SUBJECT: envString({ default: "mailto:admin@localhost" }),
        MAL_CODE_CHALLENGE: envString({ optional: true }),
    },
})

export type Env = typeof env
