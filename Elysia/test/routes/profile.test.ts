import { beforeEach, describe, expect, test } from "bun:test"
import {
  TEST_USERS,
  apiRequest,
  loadPublicImage,
  registerUserForTest,
  resetSimulatedEnv,
  setSimulateS3WriteError,
  simulatedS3Bucket,
} from "../helpers/simulated-env"

describe("Profile routes (/profile/*)", () => {
  beforeEach(async () => {
    await resetSimulatedEnv()
  })

  test("GET /profile/ and PATCH /profile/ read and update Iris's profile", async () => {
    expect((await apiRequest("/eleuthia/profile/")).status).toBe(401)

    const iris = await registerUserForTest(TEST_USERS.iris)

    const getRes = await apiRequest("/eleuthia/profile/", { token: iris.accessToken })
    expect(getRes.status).toBe(200)
    const getBody = (await getRes.json()) as { profile: { username: string; email: string; externalLinks: unknown[] } }
    expect(getBody.profile.username).toBe("Iris")
    expect(getBody.profile.email).toBe("iris@test.local")
    expect(getBody.profile.externalLinks).toEqual([])

    const patchRes = await apiRequest("/eleuthia/profile/", {
      method: "PATCH",
      token: iris.accessToken,
      body: {
        displayName: "  Iris Heart  ",
        pronouns: "she/her",
        status: "Online",
        aboutMe: "Testing Eleuthia",
        accentColor: "#ff66aa",
        country: "JP",
        timezone: "Asia/Tokyo",
        externalLinks: [{ label: "Site", url: "https://iris.test.local" }],
      },
    })
    expect(patchRes.status).toBe(200)
    const patched = (await patchRes.json()) as {
      profile: {
        displayName: string
        pronouns: string
        status: string
        aboutMe: string
        accentColor: string
        country: string
        timezone: string
        externalLinks: Array<{ label: string; url: string }>
      }
    }
    expect(patched.profile.displayName).toBe("Iris Heart")
    expect(patched.profile.pronouns).toBe("she/her")
    expect(patched.profile.externalLinks).toEqual([{ label: "Site", url: "https://iris.test.local" }])
  })

  test("POST /profile/assets and GET /profile/assets/:key work with Next/public images and clean up replaced assets", async () => {
    const iris = await registerUserForTest(TEST_USERS.iris)

    const logoFile = await loadPublicImage("logo.png", "image/png")
    const form1 = new FormData()
    form1.append("file", logoFile)
    form1.append("assetType", "avatar")

    const upload1Res = await apiRequest("/eleuthia/profile/assets", {
      method: "POST",
      token: iris.accessToken,
      body: form1,
    })
    expect(upload1Res.status).toBe(200)
    const { url: url1 } = (await upload1Res.json()) as { url: string }
    expect(url1.startsWith("/elysia/profile/assets/")).toBe(true)

    const key1 = decodeURIComponent(url1.replace("/elysia/profile/assets/", ""))
    expect(simulatedS3Bucket.has(key1)).toBe(true)

    // Fetch uploaded asset
    const assetGetRes = await apiRequest(`/eleuthia/profile/assets/${encodeURIComponent(key1)}`)
    expect(assetGetRes.status).toBe(200)
    expect(assetGetRes.headers.get("content-type")).toBe("image/png")
    const fetchedBytes = new Uint8Array(await assetGetRes.arrayBuffer())
    expect(fetchedBytes.byteLength).toBe(logoFile.size)

    // Non-existent asset returns 404
    expect((await apiRequest("/eleuthia/profile/assets/does-not-exist.png")).status).toBe(404)

    // Save url1 on Iris's profile
    await apiRequest("/eleuthia/profile/", {
      method: "PATCH",
      token: iris.accessToken,
      body: { avatarUrl: url1 },
    })

    // Upload a second image from Next/public (eleuthia-clean.png) for banner & replace avatar
    const bannerFile = await loadPublicImage("eleuthia-clean.png", "image/png")
    const form2 = new FormData()
    form2.append("file", bannerFile)
    form2.append("assetType", "banner")

    const upload2Res = await apiRequest("/eleuthia/profile/assets", {
      method: "POST",
      token: iris.accessToken,
      body: form2,
    })
    expect(upload2Res.status).toBe(200)
    const { url: url2 } = (await upload2Res.json()) as { url: string }

    // Replace avatarUrl -> old S3 object (key1) should be deleted
    await apiRequest("/eleuthia/profile/", {
      method: "PATCH",
      token: iris.accessToken,
      body: { avatarUrl: url2, bannerUrl: url2 },
    })
    // deleteAssetByUrl is fired with void, give microtask queue a tick
    await new Promise((r) => setTimeout(r, 10))
    expect(simulatedS3Bucket.has(key1)).toBe(false)

    // Simulated S3 failure returns 400
    setSimulateS3WriteError(true)
    const frameFile = await loadPublicImage("android-chrome-192x192.png", "image/png")
    const form3 = new FormData()
    form3.append("file", frameFile)
    form3.append("assetType", "avatarFrame")
    const failUpload = await apiRequest("/eleuthia/profile/assets", {
      method: "POST",
      token: iris.accessToken,
      body: form3,
    })
    expect(failUpload.status).toBe(400)
  })

  test("POST /profile/password validates current password, strength, and updates password", async () => {
    const yuuki = await registerUserForTest(TEST_USERS.yuuki)

    // Wrong current password
    const wrongCurrent = await apiRequest("/eleuthia/profile/password", {
      method: "POST",
      token: yuuki.accessToken,
      body: {
        currentPassword: "WrongPassword12!",
        newPassword: "NewYuukiPass56!word",
      },
    })
    expect(wrongCurrent.status).toBe(400)

    // Too short password fails schema validation (422)
    const tooShortNew = await apiRequest("/eleuthia/profile/password", {
      method: "POST",
      token: yuuki.accessToken,
      body: {
        currentPassword: TEST_USERS.yuuki.password,
        newPassword: "weak",
      },
    })
    expect(tooShortNew.status).toBe(422)

    // 12+ chars but missing numbers/upper/special fails strength check (400)
    const weakNew = await apiRequest("/eleuthia/profile/password", {
      method: "POST",
      token: yuuki.accessToken,
      body: {
        currentPassword: TEST_USERS.yuuki.password,
        newPassword: "onlylowercasechars",
      },
    })
    expect(weakNew.status).toBe(400)

    // Valid password change
    const okChange = await apiRequest("/eleuthia/profile/password", {
      method: "POST",
      token: yuuki.accessToken,
      body: {
        currentPassword: TEST_USERS.yuuki.password,
        newPassword: "NewYuukiPass56!word",
      },
    })
    expect(okChange.status).toBe(200)
    expect(await okChange.json()).toEqual({ ok: true })

    // Old password no longer logs in; new password logs in
    const oldLogin = await apiRequest("/eleuthia/auth/login", {
      method: "POST",
      body: { username: TEST_USERS.yuuki.username, password: TEST_USERS.yuuki.password },
    })
    expect(oldLogin.status).toBe(401)

    const newLogin = await apiRequest("/eleuthia/auth/login", {
      method: "POST",
      body: { username: TEST_USERS.yuuki.username, password: "NewYuukiPass56!word" },
    })
    expect(newLogin.status).toBe(200)
  })
})
