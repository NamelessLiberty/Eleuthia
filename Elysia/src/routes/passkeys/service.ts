import { CACHE_PREFIX_PASSKEY_CHALLENGE, PASSKEY_CHALLENGE_TTL_SECONDS, TOKEN_RANDOM_BYTES } from "../../constants"
import { env } from "../../env/env"
import { db } from "../../prisma/db"
import { cache } from "../../utils/cache"
import { generateHexId, verifyPassword } from "../../utils/crypto"
import { issueSessionForUser } from "../auth/service"
import type { PasskeyLoginVerifyBody, PasskeyRegisterVerifyBody } from "./model"

interface PasskeyChallengeState {
  challenge: string
  userId: string | null
}

function generateChallenge(): string {
  const bytes = new Uint8Array(TOKEN_RANDOM_BYTES)
  crypto.getRandomValues(bytes)
  return Buffer.from(bytes).toString("base64url")
}

function getRpId(requestHost?: string | null): string {
  if (requestHost) {
    const hostOnly = requestHost.split(":")[0]?.trim()
    if (hostOnly) return hostOnly
  }
  try {
    return new URL(env.ELEUTHIA_URL).hostname
  } catch {
    return "localhost"
  }
}

export async function createPasskeyRegisterOptions(userId: string, username: string, requestHost?: string | null) {
  const existing = await db.orm.passkeys.where({ userId }).all()
  const challengeId = generateHexId()
  const challenge = generateChallenge()

  await cache.set(`${CACHE_PREFIX_PASSKEY_CHALLENGE}${challengeId}`, { challenge, userId }, PASSKEY_CHALLENGE_TTL_SECONDS)

  return {
    challengeId,
    options: {
      rp: { name: "Eleuthia", id: getRpId(requestHost) },
      user: {
        id: Buffer.from(userId, "utf8").toString("base64url"),
        name: username,
        displayName: username,
      },
      challenge,
      excludeCredentials: existing.map((p) => ({
        id: p.credentialId,
        type: "public-key",
        transports: p.transports,
      })),
    },
  }
}

export async function verifyPasskeyRegistration(userId: string, body: PasskeyRegisterVerifyBody) {
  const cacheKey = `${CACHE_PREFIX_PASSKEY_CHALLENGE}${body.challengeId}`
  const state = await cache.get<PasskeyChallengeState>(cacheKey)
  if (!state || state.userId !== userId) {
    return null
  }
  await cache.del(cacheKey)

  const created = await db.orm.passkeys.create({
    id: generateHexId(),
    userId,
    credentialId: body.credentialId,
    publicKey: body.publicKey,
    counter: 0,
    transports: body.transports ?? [],
    deviceType: body.deviceType ?? null,
    backedUp: body.backedUp ?? false,
    name: body.name,
  })

  return {
    id: created.id,
    credentialId: created.credentialId,
    name: created.name,
    deviceType: created.deviceType,
    backedUp: created.backedUp,
    transports: [...created.transports],
    createdAt: created.createdAt.toISOString(),
  }
}

export async function createPasskeyLoginOptions(username?: string, requestHost?: string | null) {
  const challengeId = generateHexId()
  const challenge = generateChallenge()
  let userId: string | null = null
  let allowCredentials: Array<{ id: string; type: string; transports: string[] }> = []

  if (username) {
    const user =
      (await db.orm.users.where({ username }).first()) ??
      (await db.orm.users.where({ email: username }).first())
    if (user) {
      userId = user.id
      const passkeys = await db.orm.passkeys.where({ userId: user.id }).all()
      allowCredentials = passkeys.map((p) => ({
        id: p.credentialId,
        type: "public-key",
        transports: [...p.transports],
      }))
    }
  }

  await cache.set(`${CACHE_PREFIX_PASSKEY_CHALLENGE}${challengeId}`, { challenge, userId }, PASSKEY_CHALLENGE_TTL_SECONDS)

  return {
    challengeId,
    options: {
      rpId: getRpId(requestHost),
      challenge,
      allowCredentials,
    },
  }
}

export async function verifyPasskeyLogin(body: PasskeyLoginVerifyBody, meta: { userAgent: string | null; ipAddress: string | null }) {
  const cacheKey = `${CACHE_PREFIX_PASSKEY_CHALLENGE}${body.challengeId}`
  const state = await cache.get<PasskeyChallengeState>(cacheKey)
  if (!state) return null
  await cache.del(cacheKey)

  const passkey = await db.orm.passkeys.where({ credentialId: body.credentialId }).first()
  if (!passkey) return null
  if (state.userId && passkey.userId !== state.userId) return null

  const user = await db.orm.users.where({ id: passkey.userId }).first()
  if (!user) return null

  if (typeof body.counter === "number" && body.counter > passkey.counter) {
    await db.orm.passkeys.where({ id: passkey.id }).updateFirst({
      counter: body.counter,
    })
  }

  return issueSessionForUser(user, meta)
}

export async function listUserPasskeys(userId: string) {
  const rows = await db.orm.passkeys.where({ userId }).all()
  return rows.map((row) => ({
    id: row.id,
    credentialId: row.credentialId,
    name: row.name,
    deviceType: row.deviceType,
    backedUp: row.backedUp,
    transports: [...row.transports],
    createdAt: row.createdAt.toISOString(),
  }))
}

export async function deleteUserPasskey(userId: string, passkeyId: string, password: string): Promise<"ok" | "bad_password" | "not_found"> {
  const user = await db.orm.users.where({ id: userId }).first()
  if (!user || !(await verifyPassword(password, user.passwordHash))) return "bad_password"
  const row = await db.orm.passkeys.where({ id: passkeyId }).first()
  if (!row || row.userId !== userId) return "not_found"
  await db.orm.passkeys.where({ id: passkeyId }).deleteFirst()
  return "ok"
}
