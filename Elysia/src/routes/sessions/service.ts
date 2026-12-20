import { CACHE_PREFIX_SESSION } from "../../constants"
import { db } from "../../prisma/db"
import { cache } from "../../utils/cache"

export async function listUserSessions(userId: string, currentSessionId: string | null) {
  const rows = await db.orm.sessions.where({ userId }).all()
  return rows.map((row) => ({
    id: row.id,
    userAgent: row.userAgent,
    lastIpAddress: row.lastIpAddress,
    lastActiveAt: row.lastActiveAt.toISOString(),
    accessExpiresAt: row.accessExpiresAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    current: row.id === currentSessionId,
  }))
}

export async function revokeUserSession(userId: string, sessionId: string): Promise<boolean> {
  const row = await db.orm.sessions.where({ id: sessionId }).first()
  if (!row || row.userId !== userId) return false
  await cache.del(`${CACHE_PREFIX_SESSION}${row.accessTokenHash}`)
  await db.orm.sessions.where({ id: sessionId }).deleteFirst()
  return true
}

export async function revokeOtherUserSessions(userId: string, currentSessionId: string | null): Promise<number> {
  const rows = await db.orm.sessions.where({ userId }).all()
  let revokedCount = 0
  for (const row of rows) {
    if (row.id === currentSessionId) continue
    await cache.del(`${CACHE_PREFIX_SESSION}${row.accessTokenHash}`)
    await db.orm.sessions.where({ id: row.id }).deleteFirst()
    revokedCount += 1
  }
  return revokedCount
}
