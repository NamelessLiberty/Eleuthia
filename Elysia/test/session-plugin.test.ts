import { afterEach, describe, expect, test } from "bun:test"
import { Elysia } from "elysia"
import { createDiscovery } from "@namelessliberty/shared/discovery"
import { createEleuthiaAuth, InMemoryAuthStorageAdapter } from "@namelessliberty/shared/auth"
import { eleuthiaSession } from "@namelessliberty/shared/session"

const SECRET = "test-internal-service-secret-at-least-32-chars"
const ENC_KEY = "11".repeat(32)
const ISSUER = "https://eleuthia.nl.com"

type TestInst = {
    app: { stop: (closeActive?: boolean) => Promise<unknown> | void }
    url: string
    port: number
    discovery: ReturnType<typeof createDiscovery>
}

const active: TestInst[] = []

afterEach(async () => {
    while (active.length > 0) {
        const inst = active.pop()!
        try {
            await inst.app.stop(true)
        } catch {
            // ignore
        }
    }
})

async function pickFreePort(): Promise<number> {
    const s = Bun.serve({ port: 0, fetch: () => new Response("ok") })
    const port = s.port!
    s.stop(true)
    return port
}

describe("eleuthiaSession plugin (default auth: true)", () => {
    test("protects routes by default, opts out with { auth: false }, verifies JWT via JWKS, enforces scopes/roles/allowApiKey, and revokes instantly across peer apps", async () => {
        const ePort = await pickFreePort()
        const eUrl = `http://127.0.0.1:${ePort}`
        const mPort = await pickFreePort()
        const mUrl = `http://127.0.0.1:${mPort}`

        const eDiscovery = createDiscovery({
            app: { id: "eleuthia", name: "Eleuthia", url: eUrl },
            port: ePort,
            internalUrl: eUrl,
            secret: SECRET,
            redis: null,
            devPortRange: false,
            udpPort: false,
            mode: "testing",
            instanceId: `eleuthia-${ePort}`,
            heartbeatIntervalMs: 5_000,
        })

        const adapter = new InMemoryAuthStorageAdapter()
        const authProvider = createEleuthiaAuth({
            appId: "eleuthia",
            namespace: "eleuthia",
            issuer: ISSUER,
            baseDomain: "nl.com",
            encryptionKey: ENC_KEY,
            adapter,
            redis: null,
            discovery: eDiscovery,
            isProd: false,
        })

        const eSession = eleuthiaSession({
            appId: "eleuthia",
            namespace: "eleuthia",
            issuer: ISSUER,
            discovery: eDiscovery,
            redis: null,
            localProvider: authProvider.localProvider,
            revocationCache: authProvider.revocationCache,
            defaultAuth: true,
        })

        const eApp = new Elysia({ name: "eleuthia-test" })
            .use(eDiscovery.plugin)
            .use(eSession)
            .use(authProvider.plugin)
        eApp.listen({ hostname: "127.0.0.1", port: ePort })
        active.push({ app: eApp, url: eUrl, port: ePort, discovery: eDiscovery })

        const mDiscovery = createDiscovery({
            app: { id: "minerva", name: "Minerva", url: mUrl },
            port: mPort,
            internalUrl: mUrl,
            secret: SECRET,
            redis: null,
            seeds: [eUrl],
            devPortRange: false,
            udpPort: false,
            mode: "testing",
            instanceId: `minerva-${mPort}`,
            heartbeatIntervalMs: 5_000,
        })

        const mSession = eleuthiaSession({
            appId: "minerva",
            namespace: "eleuthia",
            issuer: ISSUER,
            discovery: mDiscovery,
            redis: null,
            defaultAuth: true,
        })

        const mApp = new Elysia({ name: "minerva-test" })
            .use(mDiscovery.plugin)
            .use(mSession)
            .get("/library", ({ user, session }) => ({
                userId: user?.id,
                kind: session.kind,
            }))
            .get("/landing", { auth: false }, ({ user }) => ({
                public: true,
                userId: user?.id ?? null,
            }))
            .post("/write", { scopes: ["minerva:write"] }, ({ user }) => ({
                wrote: true,
                by: user?.id,
            }))
            .delete("/nuke", { roles: ["admin"], allowApiKey: false }, () => ({ nuked: true }))
            .get("/internal-only", { auth: false, internalOnly: true }, () => ({ secret: 42 }))

        mApp.listen({ hostname: "127.0.0.1", port: mPort })
        active.push({ app: mApp, url: mUrl, port: mPort, discovery: mDiscovery })

        await Bun.sleep(100)
        expect(await mDiscovery.appClient.ensureAvailable("eleuthia", 3_000)).toBe(true)

        // 1. Default auth: true rejects anonymous requests
        expect((await fetch(`${mUrl}/library`)).status).toBe(401)
        expect((await fetch(`${eUrl}/auth/me`)).status).toBe(401)

        // 2. { auth: false } allows anonymous access
        const pubRes = await fetch(`${mUrl}/landing`)
        expect(pubRes.status).toBe(200)
        expect(await pubRes.json()).toEqual({ public: true, userId: null })

        // 3. Register user on Eleuthia (mobile client to get refreshToken in JSON too)
        const regRes = await fetch(`${eUrl}/auth/register`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                username: "alice",
                email: "alice@nl.com",
                password: "StrongPassword12!",
                clientType: "mobile",
                deviceName: "Pixel",
            }),
        })
        expect(regRes.status).toBe(201)
        const regData = (await regRes.json()) as {
            accessToken: string
            refreshToken: string
            user: { id: string }
        }
        expect(regData.accessToken.startsWith("eleuthia_tk-")).toBe(true)
        expect(regData.refreshToken.startsWith("eleuthia_rft-")).toBe(true)

        // 4. Refresh token must NEVER be accepted as a bearer token on resource APIs
        const rtAsBearer = await fetch(`${mUrl}/library`, {
            headers: { authorization: `Bearer ${regData.refreshToken}` },
        })
        expect(rtAsBearer.status).toBe(401)

        // 5. Access JWT verifies locally on Minerva via JWKS (Bearer AND cookie)
        const libRes = await fetch(`${mUrl}/library`, {
            headers: { authorization: `Bearer ${regData.accessToken}` },
        })
        expect(libRes.status).toBe(200)
        expect(await libRes.json()).toEqual({ userId: regData.user.id, kind: "session" })

        const cookieRes = await fetch(`${mUrl}/landing`, {
            headers: { cookie: `eleuthia_access=${regData.accessToken}` },
        })
        expect(cookieRes.status).toBe(200)
        expect(await cookieRes.json()).toEqual({ public: true, userId: regData.user.id })

        // 6. Scoped API key works on allowed app & scope, rejected elsewhere and on allowApiKey: false
        const keyRes = await fetch(`${eUrl}/api-keys`, {
            method: "POST",
            headers: {
                "content-type": "application/json",
                authorization: `Bearer ${regData.accessToken}`,
            },
            body: JSON.stringify({
                name: "Minerva Sync",
                scopes: ["minerva:write"],
                allowedApps: ["minerva"],
            }),
        })
        expect(keyRes.status).toBe(201)
        const keyData = (await keyRes.json()) as { secretKey: string; apiKey: { id: string } }
        expect(keyData.secretKey.startsWith("eleuthia_k-")).toBe(true)

        // API key allowed on minerva /write
        const writeOk = await fetch(`${mUrl}/write`, {
            method: "POST",
            headers: { "x-api-key": keyData.secretKey },
        })
        expect(writeOk.status).toBe(200)

        // API key blocked on Eleuthia /api-keys (interactive only)
        const keySelf = await fetch(`${eUrl}/api-keys`, {
            headers: { "x-api-key": keyData.secretKey },
        })
        expect([401, 403]).toContain(keySelf.status)

        // API key blocked on minerva /nuke (allowApiKey: false + roles)
        const nukeRes = await fetch(`${mUrl}/nuke`, {
            method: "DELETE",
            headers: { "x-api-key": keyData.secretKey },
        })
        expect(nukeRes.status).toBe(403)

        // API key deletion broadcasts revocation -> cache invalidated on Minerva
        await fetch(`${eUrl}/api-keys/${keyData.apiKey.id}`, {
            method: "DELETE",
            headers: { authorization: `Bearer ${regData.accessToken}` },
        })
        await Bun.sleep(50)
        const writeAfterRevoke = await fetch(`${mUrl}/write`, {
            method: "POST",
            headers: { "x-api-key": keyData.secretKey },
        })
        expect(writeAfterRevoke.status).toBe(401)

        // 7. internalOnly blocks external callers, allows discovery.appClient
        expect((await fetch(`${mUrl}/internal-only`)).status).toBe(403)
        const peerRes = await eDiscovery.appClient.fetch("minerva", "/internal-only")
        expect(peerRes.ok).toBe(true)
        expect(peerRes.data).toEqual({ secret: 42 })

        // 8. Instant session revocation via discovery P2P event on logout
        const logoutRes = await fetch(`${eUrl}/auth/logout`, {
            method: "POST",
            headers: { authorization: `Bearer ${regData.accessToken}` },
        })
        expect(logoutRes.status).toBe(200)
        await Bun.sleep(50)

        const libAfterLogout = await fetch(`${mUrl}/library`, {
            headers: { authorization: `Bearer ${regData.accessToken}` },
        })
        expect(libAfterLogout.status).toBe(401)
    })
})
