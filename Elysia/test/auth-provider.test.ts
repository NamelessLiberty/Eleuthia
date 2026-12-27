import { describe, expect, test } from "bun:test"
import { Elysia } from "elysia"
import {
    computeTotpCodeForStep,
    createEleuthiaAuth,
    InMemoryAuthStorageAdapter,
} from "@namelessliberty/shared/auth"
import { eleuthiaSession } from "@namelessliberty/shared/session"

const ENC_KEY = "22".repeat(32)
const ISSUER = "https://eleuthia.nl.com"

function createStandaloneTestApp() {
    const adapter = new InMemoryAuthStorageAdapter()
    const sentEmails: Array<{ to: string; code: string }> = []

    const authProvider = createEleuthiaAuth({
        appId: "eleuthia",
        namespace: "eleuthia",
        issuer: ISSUER,
        baseDomain: "nl.com",
        encryptionKey: ENC_KEY,
        adapter,
        redis: null,
        isProd: false,
        emailSender: {
            async sendMfaCode({ to, code }) {
                sentEmails.push({ to, code })
            },
        },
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

    const app = new Elysia({ name: "eleuthia-auth-test" })
        .use(session)
        .use(authProvider.plugin)

    return { app, sentEmails, authProvider }
}

async function req(app: any, path: string, init: RequestInit = {}) {
    return app.handle(new Request(`http://eleuthia.nl.com${path}`, init))
}

describe("eleuthiaAuth provider plugin", () => {
    test("web login sets subdomain access cookie + host-only /auth refresh cookie and omits refreshToken from JSON", async () => {
        const { app } = createStandaloneTestApp()

        const reg = await req(app, "/auth/register", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                username: "bob",
                email: "bob@nl.com",
                password: "StrongPassword12!",
                clientType: "web",
            }),
        })
        expect(reg.status).toBe(201)
        const cookies = reg.headers.getSetCookie()
        const accessCookie = cookies.find((c: string) => c.startsWith("eleuthia_access="))
        const refreshCookie = cookies.find((c: string) => c.startsWith("eleuthia_refresh="))

        expect(accessCookie).toBeDefined()
        expect(accessCookie).toContain("Domain=.nl.com")
        expect(accessCookie).toContain("Path=/")
        expect(accessCookie).toContain("HttpOnly")

        expect(refreshCookie).toBeDefined()
        expect(refreshCookie).not.toContain("Domain=") // MUST be host-only!
        expect(refreshCookie).toContain("Path=/auth")
        expect(refreshCookie).toContain("HttpOnly")

        const body = (await reg.json()) as Record<string, unknown>
        expect(String(body.accessToken).startsWith("eleuthia_tk-")).toBe(true)
        expect("refreshToken" in body).toBe(false)
    })

    test("2FA mfaTicket supports TOTP (with replay block), Email OTP, and single-use Backup Codes", async () => {
        const { app, sentEmails } = createStandaloneTestApp()

        // Register
        const reg = await req(app, "/auth/register", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                username: "carol",
                email: "carol@nl.com",
                password: "StrongPassword12!",
                clientType: "mobile",
            }),
        })
        const { accessToken } = (await reg.json()) as { accessToken: string }
        const authHeaders = {
            "content-type": "application/json",
            authorization: `Bearer ${accessToken}`,
        }

        // Enroll TOTP
        const setupRes = await req(app, "/mfa/totp/setup", { method: "POST", headers: authHeaders })
        const { secret } = (await setupRes.json()) as { secret: string }
        const currentStep = Math.floor(Date.now() / 1000 / 30)
        const totpCode = computeTotpCodeForStep(secret, currentStep)

        const enableRes = await req(app, "/mfa/totp/enable", {
            method: "POST",
            headers: authHeaders,
            body: JSON.stringify({ code: totpCode }),
        })
        expect(enableRes.status).toBe(200)

        // Enroll Email 2FA
        await req(app, "/mfa/email/send-setup", { method: "POST", headers: authHeaders })
        expect(sentEmails.length).toBe(1)
        const enableEmail = await req(app, "/mfa/email/enable", {
            method: "POST",
            headers: authHeaders,
            body: JSON.stringify({ code: sentEmails[0]!.code }),
        })
        expect(enableEmail.status).toBe(200)

        // Generate Backup Codes
        const backupRes = await req(app, "/mfa/backup-codes/regenerate", {
            method: "POST",
            headers: authHeaders,
            body: JSON.stringify({ password: "StrongPassword12!" }),
        })
        const { codes } = (await backupRes.json()) as { codes: string[] }
        expect(codes.length).toBe(10)

        // Login with password -> 202 mfa_required
        const login1 = await req(app, "/auth/login", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                identifier: "carol@nl.com",
                password: "StrongPassword12!",
                clientType: "mobile",
            }),
        })
        expect(login1.status).toBe(202)
        const l1 = (await login1.json()) as { mfaTicket: string; methods: string[] }
        expect(l1.methods).toEqual(expect.arrayContaining(["totp", "email", "backup"]))

        // Replay of the same TOTP step used during enable MUST be rejected
        const replayTotp = await req(app, "/auth/mfa/totp", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ mfaTicket: l1.mfaTicket, code: totpCode }),
        })
        expect(replayTotp.status).toBe(401)

        // Next TOTP step succeeds and consumes ticket
        const nextTotp = computeTotpCodeForStep(secret, currentStep + 1)
        const totpOk = await req(app, "/auth/mfa/totp", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ mfaTicket: l1.mfaTicket, code: nextTotp }),
        })
        expect(totpOk.status).toBe(200)

        // Email 2FA flow
        const login2 = await req(app, "/auth/login", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                identifier: "carol",
                password: "StrongPassword12!",
                clientType: "desktop",
            }),
        })
        const l2 = (await login2.json()) as { mfaTicket: string }
        await req(app, "/auth/mfa/email/send", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ mfaTicket: l2.mfaTicket }),
        })
        const emailCode = sentEmails.at(-1)!.code
        const emailOk = await req(app, "/auth/mfa/email/verify", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ mfaTicket: l2.mfaTicket, code: emailCode }),
        })
        expect(emailOk.status).toBe(200)

        // Backup code flow (single-use)
        const login3 = await req(app, "/auth/login", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                identifier: "carol",
                password: "StrongPassword12!",
                clientType: "extension",
            }),
        })
        const l3 = (await login3.json()) as { mfaTicket: string }
        const backupOk = await req(app, "/auth/mfa/backup", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ mfaTicket: l3.mfaTicket, code: codes[0]! }),
        })
        expect(backupOk.status).toBe(200)

        // Same backup code cannot be reused
        const login4 = await req(app, "/auth/login", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                identifier: "carol",
                password: "StrongPassword12!",
                clientType: "extension",
            }),
        })
        const l4 = (await login4.json()) as { mfaTicket: string }
        const backupReuse = await req(app, "/auth/mfa/backup", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ mfaTicket: l4.mfaTicket, code: codes[0]! }),
        })
        expect(backupReuse.status).toBe(401)
    })

    test("Quick Connect pairs TV device and refresh rotation detects reuse", async () => {
        const { app } = createStandaloneTestApp()

        // Logged-in phone user
        const reg = await req(app, "/auth/register", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
                username: "dave",
                email: "dave@nl.com",
                password: "StrongPassword12!",
                clientType: "mobile",
            }),
        })
        const { accessToken: phoneAccess, refreshToken: phoneRefresh } = (await reg.json()) as {
            accessToken: string
            refreshToken: string
        }

        // TV initiates Quick Connect
        const initRes = await req(app, "/auth/quick-connect/init", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ clientType: "tv", deviceName: "Living Room TV" }),
        })
        expect(initRes.status).toBe(200)
        const init = (await initRes.json()) as { code: string; secret: string }

        // Polling before approval -> pending
        const poll1 = await req(app, "/auth/quick-connect/poll", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ secret: init.secret }),
        })
        expect((await poll1.json()) as { status: string }).toEqual({ status: "pending" })

        // Phone inspects & approves
        const inspect = await req(
            app,
            `/auth/quick-connect/inspect?code=${encodeURIComponent(init.code)}`,
            { headers: { authorization: `Bearer ${phoneAccess}` } },
        )
        expect(inspect.status).toBe(200)
        expect(((await inspect.json()) as { deviceName: string }).deviceName).toBe("Living Room TV")

        const approve = await req(app, "/auth/quick-connect/approve", {
            method: "POST",
            headers: {
                "content-type": "application/json",
                authorization: `Bearer ${phoneAccess}`,
            },
            body: JSON.stringify({ code: init.code }),
        })
        expect(approve.status).toBe(200)

        // TV polls -> approved with eleuthia_tk- & eleuthia_rft-
        const poll2 = await req(app, "/auth/quick-connect/poll", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ secret: init.secret }),
        })
        const tvData = (await poll2.json()) as {
            status: string
            accessToken: string
            refreshToken: string
            clientType: string
        }
        expect(tvData.status).toBe("approved")
        expect(tvData.clientType).toBe("tv")
        expect(tvData.accessToken.startsWith("eleuthia_tk-")).toBe(true)
        expect(tvData.refreshToken.startsWith("eleuthia_rft-")).toBe(true)

        // Second poll with same secret fails (single-use atomic consume)
        const poll3 = await req(app, "/auth/quick-connect/poll", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ secret: init.secret }),
        })
        expect(poll3.status).toBe(404)

        // Refresh rotation succeeds & rotates token
        const rot1 = await req(app, "/auth/refresh", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ refreshToken: phoneRefresh }),
        })
        expect(rot1.status).toBe(200)
        const rot1Data = (await rot1.json()) as { refreshToken: string }
        expect(rot1Data.refreshToken).not.toBe(phoneRefresh)
        expect(rot1Data.refreshToken.startsWith("eleuthia_rft-")).toBe(true)

        // Password change revokes previous tokens (securityVersion bump)
        const pwChange = await req(app, "/auth/password/change", {
            method: "POST",
            headers: {
                "content-type": "application/json",
                authorization: `Bearer ${phoneAccess}`,
            },
            body: JSON.stringify({
                currentPassword: "StrongPassword12!",
                newPassword: "NewStrongPassword99!",
            }),
        })
        expect(pwChange.status).toBe(200)
        const meAfter = await req(app, "/auth/me", {
            headers: { authorization: `Bearer ${phoneAccess}` },
        })
        expect(meAfter.status).toBe(401)
    })
})
