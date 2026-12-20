import { MS_PER_SECOND, QUICK_CONNECT_CODE_BYTES, QUICK_CONNECT_SECRET_BYTES, QUICK_CONNECT_TTL_SECONDS } from "../../constants"
import { db } from "../../prisma/db"
import { generateHexId } from "../../utils/crypto"
import { issueSessionForUser } from "../auth/service"

function randomHexUpper(byteCount: number): string {
  const bytes = new Uint8Array(byteCount)
  crypto.getRandomValues(bytes)
  return Buffer.from(bytes).toString("hex").toUpperCase()
}

export async function initQuickConnect() {
  const code = randomHexUpper(QUICK_CONNECT_CODE_BYTES)
  const secret = randomHexUpper(QUICK_CONNECT_SECRET_BYTES)
  const expiresAt = new Date(Date.now() + QUICK_CONNECT_TTL_SECONDS * MS_PER_SECOND)

  await db.orm.quick_connect.create({
    id: generateHexId(),
    code,
    secret,
    userId: null,
    approved: false,
    expiresAt,
  })

  return {
    code,
    secret,
    expiresAt: expiresAt.toISOString(),
  }
}

export async function getQuickConnectStatus(secret: string, meta: { userAgent: string | null; ipAddress: string | null }) {
  const row = await db.orm.quick_connect.where({ secret }).first()
  if (!row || row.expiresAt.getTime() <= Date.now()) {
    return null
  }

  if (!row.approved || !row.userId) {
    return { approved: false as const }
  }

  const user = await db.orm.users.where({ id: row.userId }).first()
  if (!user) return null

  await db.orm.quick_connect.where({ id: row.id }).deleteFirst()
  const issued = await issueSessionForUser(user, meta)
  return {
    approved: true as const,
    session: issued,
  }
}

export async function approveQuickConnect(userId: string, code: string): Promise<boolean> {
  const normalizedCode = code.replace(/[\s-]+/g, "").toUpperCase()
  const row = await db.orm.quick_connect.where({ code: normalizedCode }).first()
  if (!row || row.expiresAt.getTime() <= Date.now()) {
    return false
  }

  await db.orm.quick_connect.where({ id: row.id }).updateFirst({
    userId,
    approved: true,
  })
  return true
}
