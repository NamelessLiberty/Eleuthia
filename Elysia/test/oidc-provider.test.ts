import { describe, expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { Elysia } from "elysia"
import { createEleuthiaAuth, InMemoryAuthStorageAdapter } from "@namelessliberty/shared/auth"
import { eleuthiaSession } from "@namelessliberty/shared/session"
import { eleuthiaOidc, InMemoryOidcStorageAdapter } from "@namelessliberty/shared/oidc"

const ENC_KEY = "33".repeat(32)
const ISSUER = "https://eleuthia.nl.com"

function createOidcTestStack() {
    const authAdapter = new InMemoryAuthStorageAdapter()
    const authProvider = createEleuthiaAuth({
        appId: "eleuthia",
        namespace: "eleuthia",
        issuer: ISSUER,
        baseDomain: "nl.com",
        encryptionKey: ENC_KEY,
        adapter: authAdapter,
        redis: null,
        isProd: false,
    })

    const oidcAdapter = new InMemoryOidcStorageAdapter(async (userId, clientId) => {
        const user = await authAdapter.findUserById(userId)
        if (!user) return null
        const access = await authProvider.services.roles.getUserAccess(userId, clientId)
        return {
            sub: user.id,
            preferred_username: user.username,
            email: user.email,
            email_verified: user.emailVerified,
            roles: access.roles,
            permissions: access.permissions,
            securityVersion: user.securityVersion,
        }
    })

    const session = eleuthiaSession({
        appId: "eleuthia",
        namespace: "eleuthia",
        issuer: ISSUER,
        redis: null,
        localProvider: authProvider.localProvider,
        revocationCache: authProvider.revocationCache,
        defaultAuth: true,
    })

    const oidc = eleuthiaOidc({
        issuer: ISSUER,
        namespace: "eleuthia",
        keyManager: authProvider.keyManager,
        adapter: oidcAdapter,
        redis: null,
        loginUrl: "https://eleuthia.nl.com/login",
        consentUrl: "https://eleuthia.nl.com/oauth",
        deviceVerificationUrl: "https://eleuthia.nl.com/activate",
    })

    const app = new Elysia({ name: "oidc-test" })
        .use(session)
        .use(authProvider.plugin)
        .use(oidc)

    return { app, oidcAdapter }
}

async function req(app: any, path: string, init: RequestInit = {}) {
    return app.handle(new Request(`https://eleuthia.nl.com${path}`, init))
}

describe("eleuthiaOidc provider plugin", () => {
    test("serves discovery metadata, shared JWKS, Auth Code + PKCE (S256) flow, unprefixed id_token, UserInfo, introspection, and RFC 8628 device flow", async () => {
        const { app } = createOidcTestStack()

        // 1. Discovery metadata & JWKS
        const discRes = await req(app, "/.well-known/openid-configuration")
        expect(discRes.status).toBe(200)
        const disc = (await discRes.json()) as Record<string, unknown>
        expect(disc.issuer).toBe(ISSUER)
        expect(disc.code_challenge_methods_supported).toEqual(["S256"])

        const jwksRes = await req(app, "/.well-known/jwks.json")
        expect(jwksRes.status).toBe(200)
        const jwks = (await jwksRes.json()) as { keys: Array<{ alg: string; kid: string }> }
        expect(jwks.keys.some((k) => k.alg === "ES256")).toBe(true)

        // 2. Register a user
        const reg = await req(app, "/auth/register", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                username: "eve",
                email: "eve@nl.com",
                password: "StrongPassword12!",
                clientType: "mobile",
            }),
        })
        const { accessToken: userToken } = (await reg.json()) as { accessToken: string }

        // 3. Register a public first-party client (browser extension / mobile)
        const clientRes = await req(app, "/oauth/clients", {
            method: "POST",
            headers: {
                "content-type": "application/json",
                authorization: `Bearer ${userToken}`,
            },
            body: JSON.stringify({
                name: "NL Browser Extension",
                redirectUris: ["https://ext.nl.com/callback"],
                isPublic: true,
                isFirstParty: true,
            }),
        })
        expect(clientRes.status).toBe(201)
        const { client } = (await clientRes.json()) as { client: { clientId: string } }

        // 4. PKCE S256 generation
        const codeVerifier = "super-secret-pkce-verifier-string-1234567890"
        const codeChallenge = createHash("sha256").update(codeVerifier).digest("base64url")

        // Reject `plain` PKCE
        const plainRes = await req(
            app,
            `/oauth/authorize?response_type=code&client_id=${client.clientId}&redirect_uri=${encodeURIComponent("https://ext.nl.com/callback")}&code_challenge=abc&code_challenge_method=plain`,
            { headers: { authorization: `Bearer ${userToken}` } },
        )
        expect(plainRes.status).toBe(302)
        expect(plainRes.headers.get("location")).toContain("error=invalid_request")

        // Valid S256 authorize auto-issues code for first-party client
        const authRes = await req(
            app,
            `/oauth/authorize?response_type=code&client_id=${client.clientId}&redirect_uri=${encodeURIComponent("https://ext.nl.com/callback")}&scope=openid%20profile%20email%20offline_access&state=xyz&nonce=n-99&code_challenge=${codeChallenge}&code_challenge_method=S256`,
            { headers: { authorization: `Bearer ${userToken}` } },
        )
        expect(authRes.status).toBe(302)
        const location = new URL(authRes.headers.get("location")!)
        const code = location.searchParams.get("code")!
        expect(location.searchParams.get("state")).toBe("xyz")
        expect(code).toBeTruthy()

        // 5. Exchange code for tokens with wrong verifier -> fails (and consumes code atomically)
        const badTok = await req(app, "/oauth/token", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                grant_type: "authorization_code",
                code,
                redirect_uri: "https://ext.nl.com/callback",
                client_id: client.clientId,
                code_verifier: "wrong-verifier",
            }),
        })
        expect(badTok.status).toBe(400)

        // Issue a fresh code and exchange properly
        const authRes2 = await req(
            app,
            `/oauth/authorize?response_type=code&client_id=${client.clientId}&redirect_uri=${encodeURIComponent("https://ext.nl.com/callback")}&scope=openid%20profile%20email%20offline_access&nonce=n-100&code_challenge=${codeChallenge}&code_challenge_method=S256`,
            { headers: { authorization: `Bearer ${userToken}` } },
        )
        const code2 = new URL(authRes2.headers.get("location")!).searchParams.get("code")!

        const tokRes = await req(app, "/oauth/token", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                grant_type: "authorization_code",
                code: code2,
                redirect_uri: "https://ext.nl.com/callback",
                client_id: client.clientId,
                code_verifier: codeVerifier,
            }),
        })
        expect(tokRes.status).toBe(200)
        const tokens = (await tokRes.json()) as {
            access_token: string
            refresh_token: string
            id_token: string
        }
        expect(tokens.access_token.startsWith("eleuthia_tk-")).toBe(true)
        expect(tokens.refresh_token.startsWith("eleuthia_rft-")).toBe(true)
        // Standard unprefixed id_token for external OIDC Relying Parties
        expect(tokens.id_token.startsWith("eyJ")).toBe(true)
        const idPayload = JSON.parse(
            Buffer.from(tokens.id_token.split(".")[1]!, "base64url").toString("utf8"),
        ) as Record<string, unknown>
        expect(idPayload.nonce).toBe("n-100")
        expect(idPayload.at_hash).toBeTruthy()
        expect(idPayload.preferred_username).toBe("eve")

        // 6. UserInfo returns scope-filtered claims
        const uiRes = await req(app, "/oauth/userinfo", {
            headers: { authorization: `Bearer ${tokens.access_token}` },
        })
        expect(uiRes.status).toBe(200)
        const ui = (await uiRes.json()) as Record<string, unknown>
        expect(ui.email).toBe("eve@nl.com")
        expect(ui.preferred_username).toBe("eve")

        // 7. Introspect active access token
        const introRes = await req(app, "/oauth/introspect", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                token: tokens.access_token,
                client_id: client.clientId,
            }),
        })
        expect(introRes.status).toBe(200)
        expect(((await introRes.json()) as { active: boolean }).active).toBe(true)

        // 8. Refresh token rotation
        const refRes = await req(app, "/oauth/token", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                grant_type: "refresh_token",
                refresh_token: tokens.refresh_token,
                client_id: client.clientId,
            }),
        })
        expect(refRes.status).toBe(200)
        const refData = (await refRes.json()) as { refresh_token: string }
        expect(refData.refresh_token).not.toBe(tokens.refresh_token)

        // 9. RFC 8628 Device Flow
        const devInit = await req(app, "/oauth/device", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ client_id: client.clientId, scope: "openid profile" }),
        })
        expect(devInit.status).toBe(200)
        const dev = (await devInit.json()) as { device_code: string; user_code: string }

        const devPending = await req(app, "/oauth/token", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                grant_type: "urn:ietf:params:oauth:grant-type:device_code",
                device_code: dev.device_code,
                client_id: client.clientId,
            }),
        })
        expect(devPending.status).toBe(400)
        expect(((await devPending.json()) as { error: string }).error).toBe("authorization_pending")

        const devApprove = await req(app, "/oauth/device/approve", {
            method: "POST",
            headers: {
                "content-type": "application/json",
                authorization: `Bearer ${userToken}`,
            },
            body: JSON.stringify({ userCode: dev.user_code, approve: true }),
        })
        expect(devApprove.status).toBe(200)

        const devOk = await req(app, "/oauth/token", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                grant_type: "urn:ietf:params:oauth:grant-type:device_code",
                device_code: dev.device_code,
                client_id: client.clientId,
            }),
        })
        expect(devOk.status).toBe(200)
        const devTokens = (await devOk.json()) as { access_token: string; id_token: string }
        expect(devTokens.access_token.startsWith("eleuthia_tk-")).toBe(true)
        expect(devTokens.id_token.startsWith("eyJ")).toBe(true)
    })
})
