import { BACKUP_CODE_BYTES, BACKUP_CODE_COUNT, FOUR_PARTS } from "../../constants"
import { db } from "../../prisma/db"
import { sha256Hex, verifyPassword } from "../../utils/crypto"

function generateBackupCode(): string {
  const bytes = new Uint8Array(BACKUP_CODE_BYTES)
  crypto.getRandomValues(bytes)
  const hex = Buffer.from(bytes).toString("hex").toUpperCase()
  return `${hex.slice(0, FOUR_PARTS)}-${hex.slice(FOUR_PARTS)}`
}

export async function getBackupCodeCount(userId: string): Promise<number> {
  const user = await db.orm.users.where({ id: userId }).first()
  return user?.backupCodes.length ?? 0
}

export async function regenerateBackupCodes(userId: string, password: string): Promise<string[] | null> {
  const user = await db.orm.users.where({ id: userId }).first()
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return null
  }
  const plainCodes: string[] = []
  const hashedCodes: string[] = []
  for (let i = 0; i < BACKUP_CODE_COUNT; i++) {
    const code = generateBackupCode()
    plainCodes.push(code)
    hashedCodes.push(sha256Hex(code))
  }

  await db.orm.users.where({ id: userId }).updateFirst({
    backupCodes: hashedCodes,
    updatedAt: new Date(),
  })

  return plainCodes
}

export async function verifyAndConsumeBackupCode(userId: string, code: string): Promise<boolean> {
  const user = await db.orm.users.where({ id: userId }).first()
  if (!user || user.backupCodes.length === 0) return false

  const codeHash = sha256Hex(code.trim().toUpperCase())
  const matchIdx = user.backupCodes.indexOf(codeHash)
  if (matchIdx === -1) return false

  const remaining = user.backupCodes.filter((_, idx) => idx !== matchIdx)
  await db.orm.users.where({ id: userId }).updateFirst({
    backupCodes: remaining,
    updatedAt: new Date(),
  })
  return true
}
