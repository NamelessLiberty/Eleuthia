import { API_KEY_PREFIX_LENGTH, CACHE_PREFIX_API_KEY, TOKEN_PREFIX_API_KEY } from "../../constants"
import { db } from "../../prisma/db"
import { cache } from "../../utils/cache"
import { generateHexId, generatePrefixedToken, sha256Hex } from "../../utils/crypto"
import type { CreateApiKeyBody, UpdateApiKeyBody } from "./model"

function formatApiKey(row: {
  id: string
  name: string
  prefix: string
  disabled: boolean | null
  expiresAt: Date | null
  lastUsedAt: Date | null
  createdAt: Date
}) {
  return {
    id: row.id,
    name: row.name,
    prefix: row.prefix,
    disabled: Boolean(row.disabled),
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    lastUsedAt: row.lastUsedAt ? row.lastUsedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  }
}

export async function listApiKeys(userId: string) {
  const rows = await db.orm.api_keys.where({ userId }).all()
  return rows.map(formatApiKey)
}

export async function createApiKey(userId: string, body: CreateApiKeyBody) {
  const rawKey = generatePrefixedToken(TOKEN_PREFIX_API_KEY)
  const prefix = rawKey.slice(0, API_KEY_PREFIX_LENGTH)
  const hash = sha256Hex(rawKey)
  const expiresAt = body.expiresAt ? new Date(body.expiresAt) : null

  const created = await db.orm.api_keys.create({
    id: generateHexId(),
    userId,
    name: body.name,
    prefix,
    hash,
    disabled: false,
    expiresAt,
    lastUsedAt: null,
  })

  return {
    apiKey: formatApiKey(created),
    key: rawKey,
  }
}

export async function updateApiKey(userId: string, keyId: string, body: UpdateApiKeyBody) {
  const existing = await db.orm.api_keys.where({ id: keyId }).first()
  if (!existing || existing.userId !== userId) return null

  const updated = await db.orm.api_keys.where({ id: keyId }).updateFirst({
    name: body.name ?? existing.name,
    disabled: body.disabled !== undefined ? body.disabled : Boolean(existing.disabled),
  })
  if (!updated) return null

  await cache.del(`${CACHE_PREFIX_API_KEY}${existing.hash}`)
  return formatApiKey(updated)
}

export async function rotateApiKey(userId: string, keyId: string) {
  const existing = await db.orm.api_keys.where({ id: keyId }).first()
  if (!existing || existing.userId !== userId) return null

  const rawKey = generatePrefixedToken(TOKEN_PREFIX_API_KEY)
  const prefix = rawKey.slice(0, API_KEY_PREFIX_LENGTH)
  const hash = sha256Hex(rawKey)

  const updated = await db.orm.api_keys.where({ id: keyId }).updateFirst({
    prefix,
    hash,
  })
  if (!updated) return null

  await cache.del(`${CACHE_PREFIX_API_KEY}${existing.hash}`)
  return {
    apiKey: formatApiKey(updated),
    key: rawKey,
  }
}

export async function deleteApiKey(userId: string, keyId: string): Promise<boolean> {
  const existing = await db.orm.api_keys.where({ id: keyId }).first()
  if (!existing || existing.userId !== userId) return false

  await cache.del(`${CACHE_PREFIX_API_KEY}${existing.hash}`)
  await db.orm.api_keys.where({ id: keyId }).deleteFirst()
  return true
}
