import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { createHash } from "node:crypto"
import { verifyIdToken } from "../../src/utils/oidc"
import {
  TEST_USERS,
  apiRequest,
  configManager,
  registerUserForTest,
  resetSimulatedEnv,
  simulatedStores,
} from "../helpers/simulated-env"

const originalFetch = globalThis.fetch

describe("OAuth / OIDC (/oauth/*) and External OAuth (/auth/external/*) routes", () => {
  beforeEach(async () => {
    await resetSimulatedEnv()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  test("OAuth clients CRUD and cross-user isolation between Iris and Yuuki", async () => {
    expect((await apiRequest("/eleuthia/oauth/clients")).status).toBe(401)

    const iris = await registerUserForTest(TEST_USERS.iris)
    const yuuki = await registerUserForTest(TEST_USERS.yuuki)

    // Create confidential client
    const createConfRes = await apiRequest("/eleuthia/oauth/clients", {
      method: "POST",
      token: iris.accessToken,
      body: {
        name: "Iris App",
        redirectUris: ["http://localhost:4000/cb"],
      },
    })
    expect(createConfRes.status).toBe(201)
    const conf = (await createConfRes.json()) as {
      client: { clientId: string; name: string; isPublic: boolean }
      clientSecret: string | null
    }
    expect(conf.client.isPublic).toBe(false)
    expect(conf.clientSecret).toBeString()

    // Create public client
    const createPubRes = await apiRequest("/eleuthia/oauth/clients", {
      method: "POST",
      token: iris.accessToken,
      body: {
        name: "Iris SPA",
        redirectUris: ["http://localhost:3000/cb"],
        isPublic: true,
      },
    })
    expect(createPubRes.status).toBe(201)
    const pub = (await createPubRes.json()) as typeof conf
    expect(pub.client.isPublic).toBe(true)
    expect(pub.clientSecret).toBeNull()

    // List Iris's clients
    const listIris = await apiRequest("/eleuthia/oauth/clients", { token: iris.accessToken })
    expect(((await listIris.json()) as { clients: unknown[] }).clients.length).toBe(2)

    // Yuuki sees 0 clients
    const listYuuki = await apiRequest("/eleuthia/oauth/clients", { token: yuuki.accessToken })
    expect(((await listYuuki.json()) as { clients: unknown[] }).clients.length).toBe(0)

    // Update Iris's client
    const patchRes = await apiRequest(`/eleuthia/oauth/clients/${conf.client.clientId}`, {
      method: "PATCH",
      token: iris.accessToken,
      body: { name: "Iris App v2" },
    })
    expect(patchRes.status).toBe(200)
    expect(((await patchRes.json()) as { client: { name: string } }).client.name).toBe("Iris App v2")

    // Yuuki cannot update or delete Iris's client
    expect(
      (
        await apiRequest(`/eleuthia/oauth/clients/${conf.client.clientId}`, {
          method: "PATCH",
          token: yuuki.accessToken,
          body: { name: "Stolen" },
        })
      ).status
    ).toBe(404)
    expect((await apiRequest(`/eleuthia/oauth/clients/${conf.client.clientId}`, { method: "DELETE", token: yuuki.accessToken })).status).toBe(404)

    // Iris deletes her public client
    expect((await apiRequest(`/eleuthia/oauth/clients/${pub.client.clientId}`, { method: "DELETE", token: iris.accessToken })).status).toBe(200)
    expect((await apiRequest(`/eleuthia/oauth/clients/${pub.client.clientId}`, { method: "DELETE", token: iris.accessToken })).status).toBe(404)
  })

  test("OAuth authorize, token (confidential + PKCE + refresh), userinfo, and revoke full flow", async () => {
    const iris = await registerUserForTest(TEST_USERS.iris)
    const yuuki = await registerUserForTest(TEST_USERS.yuuki)

    const { client: confClient, clientSecret } = (await (
      await apiRequest("/eleuthia/oauth/clients", {
        method: "POST",
        token: iris.accessToken,
        body: { name: "Confidential App", redirectUris: ["https://app.example.com/callback"] },
      })
    ).json()) as { client: { clientId: string }; clientSecret: string }

    const { client: pubClient } = (await (
      await apiRequest("/eleuthia/oauth/clients", {
        method: "POST",
        token: iris.accessToken,
        body: { name: "Public PKCE App", redirectUris: ["https://spa.example.com/callback"], isPublic: true },
      })
    ).json()) as { client: { clientId: string } }

    // GET /oauth/authorize validation & auth checks
    expect(
      (await apiRequest("/eleuthia/oauth/authorize?client_id=unknown&redirect_uri=https://app.example.com/callback&response_type=code")).status
    ).toBe(400)
    expect(
      (await apiRequest(`/eleuthia/oauth/authorize?client_id=${confClient.clientId}&redirect_uri=https://evil.example.com&response_type=code`)).status
    ).toBe(400)
    expect(
      (
        await apiRequest(
          `/oauth/authorize?client_id=${confClient.clientId}&redirect_uri=https://app.example.com/callback&response_type=code`
        )
      ).status
    ).toBe(401)

    // First GET /oauth/authorize for Yuuki -> consentRequired
    const consentRes = await apiRequest(
      `/oauth/authorize?client_id=${confClient.clientId}&redirect_uri=https://app.example.com/callback&response_type=code`,
      { token: yuuki.accessToken }
    )
    expect(consentRes.status).toBe(200)
    expect(await consentRes.json()).toEqual({
      consentRequired: true,
      client: { clientId: confClient.clientId, name: "Confidential App" },
    })

    // POST /oauth/authorize deny
    const denyRes = await apiRequest("/eleuthia/oauth/authorize", {
      method: "POST",
      token: yuuki.accessToken,
      body: {
        client_id: confClient.clientId,
        redirect_uri: "https://app.example.com/callback",
        state: "st-deny",
        approved: false,
      },
    })
    expect(denyRes.status).toBe(200)
    const denyBody = (await denyRes.json()) as { approved: boolean; redirectTo: string }
    expect(denyBody.approved).toBe(false)
    expect(denyBody.redirectTo).toContain("error=access_denied")
    expect(denyBody.redirectTo).toContain("state=st-deny")

    // POST /oauth/authorize approve (creates consent & issues code)
    const approveRes = await apiRequest("/eleuthia/oauth/authorize", {
      method: "POST",
      token: yuuki.accessToken,
      body: {
        client_id: confClient.clientId,
        redirect_uri: "https://app.example.com/callback",
        state: "st-1",
        nonce: "nonce-123",
        approved: true,
      },
    })
    expect(approveRes.status).toBe(200)
    const approveBody = (await approveRes.json()) as { approved: boolean; code: string; redirectTo: string }
    expect(approveBody.approved).toBe(true)
    expect(approveBody.code.startsWith("eleuthia_oc_")).toBe(true)

    // Subsequent GET /oauth/authorize auto-issues code because consent exists
    const autoAuthRes = await apiRequest(
      `/oauth/authorize?client_id=${confClient.clientId}&redirect_uri=https://app.example.com/callback&response_type=code&state=st-2`,
      { token: yuuki.accessToken }
    )
    expect(autoAuthRes.status).toBe(200)
    const autoAuthBody = (await autoAuthRes.json()) as { code: string; state: string }
    expect(autoAuthBody.code.startsWith("eleuthia_oc_")).toBe(true)
    expect(autoAuthBody.state).toBe("st-2")

    // Token exchange with wrong client_secret -> 400
    const badSecretToken = await apiRequest("/eleuthia/oauth/token", {
      method: "POST",
      body: {
        grant_type: "authorization_code",
        code: approveBody.code,
        redirect_uri: "https://app.example.com/callback",
        client_id: confClient.clientId,
        client_secret: "wrong-secret",
      },
    })
    expect(badSecretToken.status).toBe(400)

    // Token exchange using client_secret_basic
    const basicCreds = Buffer.from(`${encodeURIComponent(confClient.clientId)}:${encodeURIComponent(clientSecret)}`).toString("base64")
    const tokenRes = await apiRequest("/eleuthia/oauth/token", {
      method: "POST",
      headers: { authorization: `Basic ${basicCreds}` },
      body: {
        grant_type: "authorization_code",
        code: approveBody.code,
        redirect_uri: "https://app.example.com/callback",
      },
    })
    expect(tokenRes.status).toBe(200)
    const tokens = (await tokenRes.json()) as {
      access_token: string
      token_type: string
      expires_in: number
      refresh_token: string
      id_token: string
    }
    expect(tokens.access_token.startsWith("eleuthia_oat_")).toBe(true)
    expect(tokens.refresh_token.startsWith("eleuthia_ort_")).toBe(true)
    expect(tokens.token_type).toBe("Bearer")

    // Verify ML-DSA-65 id_token
    const verifiedId = verifyIdToken(tokens.id_token)
    expect(verifiedId).not.toBeNull()
    expect(verifiedId?.sub).toBe(yuuki.user.id)
    expect(verifiedId?.nonce).toBe("nonce-123")
    expect(verifiedId?.email).toBe("yuuki@test.local")

    // Reusing authorization code fails
    const replayCode = await apiRequest("/eleuthia/oauth/token", {
      method: "POST",
      headers: { authorization: `Basic ${basicCreds}` },
      body: {
        grant_type: "authorization_code",
        code: approveBody.code,
        redirect_uri: "https://app.example.com/callback",
      },
    })
    expect(replayCode.status).toBe(400)

    // Call /oauth/userinfo with OAuth access token
    const userInfoRes = await apiRequest("/eleuthia/oauth/userinfo", { token: tokens.access_token })
    expect(userInfoRes.status).toBe(200)
    expect(await userInfoRes.json()).toEqual({
      sub: yuuki.user.id,
      preferred_username: "Yuuki",
      email: "yuuki@test.local",
    })

    // Refresh token rotation
    const refreshRes = await apiRequest("/eleuthia/oauth/token", {
      method: "POST",
      body: {
        grant_type: "refresh_token",
        refresh_token: tokens.refresh_token,
        client_id: confClient.clientId,
        client_secret: clientSecret,
      },
    })
    expect(refreshRes.status).toBe(200)
    const rotated = (await refreshRes.json()) as typeof tokens

    // Reusing old refresh token fails
    const replayRt = await apiRequest("/eleuthia/oauth/token", {
      method: "POST",
      body: {
        grant_type: "refresh_token",
        refresh_token: tokens.refresh_token,
        client_id: confClient.clientId,
        client_secret: clientSecret,
      },
    })
    expect(replayRt.status).toBe(400)

    // Revoke access token & refresh token
    expect((await apiRequest("/eleuthia/oauth/revoke", { method: "POST", body: { token: rotated.access_token } })).status).toBe(200)
    expect((await apiRequest("/eleuthia/oauth/userinfo", { token: rotated.access_token })).status).toBe(401)
    expect((await apiRequest("/eleuthia/oauth/revoke", { method: "POST", body: { token: rotated.refresh_token } })).status).toBe(200)
    expect(
      (
        await apiRequest("/eleuthia/oauth/token", {
          method: "POST",
          body: {
            grant_type: "refresh_token",
            refresh_token: rotated.refresh_token,
            client_id: confClient.clientId,
            client_secret: clientSecret,
          },
        })
      ).status
    ).toBe(400)

    // Public client + PKCE S256 flow
    const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
    const challenge = createHash("sha256").update(verifier).digest("base64url")

    const pkceAuth = await apiRequest("/eleuthia/oauth/authorize", {
      method: "POST",
      token: iris.accessToken,
      body: {
        client_id: pubClient.clientId,
        redirect_uri: "https://spa.example.com/callback",
        code_challenge: challenge,
        code_challenge_method: "S256",
        approved: true,
      },
    })
    const pkceCode = ((await pkceAuth.json()) as { code: string }).code

    // Wrong verifier -> 400
    const badPkce = await apiRequest("/eleuthia/oauth/token", {
      method: "POST",
      body: {
        grant_type: "authorization_code",
        code: pkceCode,
        redirect_uri: "https://spa.example.com/callback",
        client_id: pubClient.clientId,
        code_verifier: "wrong-verifier",
      },
    })
    expect(badPkce.status).toBe(400)

    // Valid verifier -> 200
    const okPkce = await apiRequest("/eleuthia/oauth/token", {
      method: "POST",
      body: {
        grant_type: "authorization_code",
        code: pkceCode,
        redirect_uri: "https://spa.example.com/callback",
        client_id: pubClient.clientId,
        code_verifier: verifier,
      },
    })
    expect(okPkce.status).toBe(200)
  })

  test("External OAuth providers, start URL, and callback scenarios", async () => {
    const cfg = await configManager.getConfig()
    await configManager.updateConfig({
      ...cfg.settings,
      externalOAuthProviders: [
        {
          id: "github",
          name: "GitHub",
          clientId: "gh-client-id",
          clientSecret: "gh-client-secret",
          authorizationUrl: "https://github.com/login/oauth/authorize",
          tokenUrl: "https://github.com/login/oauth/access_token",
          userInfoUrl: "https://api.github.com/user",
          scopes: ["read:user", "user:email"],
          enabled: true,
        },
        {
          id: "disabled-provider",
          name: "Disabled",
          clientId: "d-id",
          clientSecret: "d-sec",
          authorizationUrl: "https://disabled.example.com/auth",
          tokenUrl: "https://disabled.example.com/token",
          userInfoUrl: "https://disabled.example.com/user",
          scopes: ["openid"],
          enabled: false,
        },
      ],
    })

    // List enabled providers only
    const providersRes = await apiRequest("/eleuthia/auth/external/providers")
    expect(providersRes.status).toBe(200)
    expect(await providersRes.json()).toEqual({
      providers: [{ id: "github", name: "GitHub" }],
    })

    // Unknown or disabled provider -> 404
    expect((await apiRequest("/eleuthia/auth/external/disabled-provider")).status).toBe(404)
    expect((await apiRequest("/eleuthia/auth/external/unknown/callback?code=c&state=s")).status).toBe(404)

    // Start flow (mode=json)
    const startJsonRes = await apiRequest("/eleuthia/auth/external/github?mode=json&redirectUri=/dashboard")
    expect(startJsonRes.status).toBe(200)
    const { authorizationUrl } = (await startJsonRes.json()) as { authorizationUrl: string }
    const parsedAuthUrl = new URL(authorizationUrl)
    expect(parsedAuthUrl.origin).toBe("https://github.com")
    const state1 = parsedAuthUrl.searchParams.get("state")!
    expect(state1).toBeString()

    // Start flow (redirect mode)
    const startRedirectRes = await apiRequest("/eleuthia/auth/external/github")
    expect(startRedirectRes.status).toBe(302)
    expect(startRedirectRes.headers.get("location")).toContain("https://github.com/login/oauth/authorize")

    // Callback with invalid state -> 400
    const badStateRes = await apiRequest("/eleuthia/auth/external/github/callback?code=abc&state=invalid-state")
    expect(badStateRes.status).toBe(400)

    // Callback where token exchange fails -> 502
    globalThis.fetch = (async () => new Response("error", { status: 500 })) as unknown as typeof fetch
    const tokenFailRes = await apiRequest(`/eleuthia/auth/external/github/callback?code=abc&state=${encodeURIComponent(state1)}`)
    expect(tokenFailRes.status).toBe(502)

    // Callback creating a brand new external user (Yuuki via GitHub)
    const state2 = new URL(
      ((await (await apiRequest("/eleuthia/auth/external/github?mode=json&redirectUri=/home")).json()) as { authorizationUrl: string })
        .authorizationUrl
    ).searchParams.get("state")!

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url
      if (url.includes("access_token")) {
        return new Response(JSON.stringify({ access_token: "gh-access-1", refresh_token: "gh-refresh-1", expires_in: 3600 }), {
          status: 200,
          headers: { "content-type": "application/json" },
        })
      }
      return new Response(JSON.stringify({ id: "gh-999", login: "Yuuki", email: "yuuki@test.local" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    }) as unknown as typeof fetch

    const createCbRes = await apiRequest(`/eleuthia/auth/external/github/callback?code=code1&state=${encodeURIComponent(state2)}`)
    expect(createCbRes.status).toBe(200)
    const createCbBody = (await createCbRes.json()) as {
      auth: { accessToken: string; user: { username: string; email: string } }
      redirectUri: string
    }
    expect(createCbBody.redirectUri).toBe("/home")
    expect(createCbBody.auth.user.username).toBe("Yuuki")
    expect(createCbBody.auth.user.email).toBe("yuuki@test.local")

    // Callback linking to existing Iris user by email
    await registerUserForTest(TEST_USERS.iris)
    const state3 = new URL(
      ((await (await apiRequest("/eleuthia/auth/external/github?mode=json")).json()) as { authorizationUrl: string }).authorizationUrl
    ).searchParams.get("state")!

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url
      if (url.includes("access_token")) {
        return new Response(JSON.stringify({ access_token: "gh-access-2" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        })
      }
      return new Response(JSON.stringify({ id: "gh-iris-1", login: "IrisGH", email: "iris@test.local" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    }) as unknown as typeof fetch

    const linkCbRes = await apiRequest(`/eleuthia/auth/external/github/callback?code=code2&state=${encodeURIComponent(state3)}`)
    expect(linkCbRes.status).toBe(200)
    const linkCbBody = (await linkCbRes.json()) as typeof createCbBody
    expect(linkCbBody.auth.user.username).toBe("Iris")
    expect((await simulatedStores.oauth_accounts.all()).length).toBe(2)

    // Repeat login using existing oauth_accounts link updates tokens
    const state4 = new URL(
      ((await (await apiRequest("/eleuthia/auth/external/github?mode=json")).json()) as { authorizationUrl: string }).authorizationUrl
    ).searchParams.get("state")!
    const repeatCbRes = await apiRequest(`/eleuthia/auth/external/github/callback?code=code3&state=${encodeURIComponent(state4)}`)
    expect(repeatCbRes.status).toBe(200)
    expect((await simulatedStores.oauth_accounts.all()).length).toBe(2)
  })
})
