import { describe, expect, it } from "bun:test"
import { getConnectionAdapter, listConnectionAdapters } from "@NamelessLiberty/connections"
import { decryptPqeSecret, encryptPqeSecret } from "../../utils/crypto"
import { buildDefaultSettings, serializeConnection } from "./service"

describe("connections", () => {
  it("registers all 12 external connection adapters", () => {
    const ids = listConnectionAdapters().map((a) => a.id)
    expect(ids).toEqual([
      "anilist",
      "mal",
      "trakt",
      "simkl",
      "hikka",
      "mangabaka",
      "bangumi",
      "mangaupdates",
      "discord",
      "lastfm",
      "sonarr",
      "radarr",
    ])
  })

  it("encrypts and decrypts secrets with hybrid ML-KEM-768 PQE envelope", () => {
    const prevKey = Bun.env.ENCRYPTION_KEY
    Bun.env.ENCRYPTION_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
    try {
      const secret = JSON.stringify({ accessToken: "tok_123", refreshToken: "ref_456" })
      const encrypted = encryptPqeSecret(secret)
      expect(encrypted.startsWith("pqe1.")).toBe(true)
      expect(encrypted).not.toContain("tok_123")
      expect(decryptPqeSecret(encrypted)).toBe(secret)
    } finally {
      Bun.env.ENCRYPTION_KEY = prevKey
    }
  })

  it("builds default settings and serializes connection records safely", () => {
    const anilist = getConnectionAdapter("anilist")!
    const defaults = buildDefaultSettings(anilist)
    expect(defaults).toEqual({ autoUpdateList: true, syncScore: true })

    const now = new Date("2026-12-23T12:00:00.000Z")
    const serialized = serializeConnection({
      id: "c1",
      userId: "u1",
      provider: "bangumi",
      label: "Main",
      isDefault: true,
      apiUrl: "https://mirror.bgm.example",
      visibility: "friends",
      showOnProfile: true,
      syncProfile: true,
      externalId: "99",
      externalUsername: "iris",
      externalDisplayName: "Iris",
      externalAvatarUrl: null,
      externalUrl: "https://bgm.tv/user/iris",
      metadata: null,
      settings: defaults,
      lastSyncedAt: now,
      createdAt: now,
      updatedAt: now,
    })

    expect(serialized.provider).toBe("bangumi")
    expect(serialized.apiUrl).toBe("https://mirror.bgm.example")
    expect(serialized.visibility).toBe("friends")
    expect("credentialsEnc" in serialized).toBe(false)
  })
})
