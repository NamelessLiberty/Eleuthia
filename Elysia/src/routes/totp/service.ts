import { env } from "../../env/env"
import { invalidateUserSessionsCache } from "../../plugins/session"
import { db } from "../../prisma/db"
import { decryptSecret, encryptSecret, generateTotpSecret, verifyPassword, verifyTotpCode } from "../../utils/crypto"

function resolveTotpDomain(): string {
  if (env.BASE_DOMAIN && env.BASE_DOMAIN !== "localhost") return env.BASE_DOMAIN
  try {
    return new URL(env.APP_URL).host
  } catch {
    return "localhost"
  }
}

export async function setupTotp(userId: string, username: string) {
  const user = await db.orm.users.where({ id: userId }).first()
  const secret = generateTotpSecret()
  const encrypted = encryptSecret(secret)
  await db.orm.users.where({ id: userId }).updateFirst({
    totpSecret: encrypted,
    totpEnabled: false,
    updatedAt: new Date(),
  })

  const issuerBase = env.BUN_ENV === "production" ? "Eleuthia" : "Eleuthia-dev"
  const issuerName = `${issuerBase} [${resolveTotpDomain()}]`
  const accountLabel = user?.email ? `${username} [${user.email}]` : username
  const otpauthUrl = `otpauth://totp/${encodeURIComponent(`${issuerName}:${accountLabel}`)}?secret=${secret}&issuer=${encodeURIComponent(issuerName)}`
  return { secret, otpauthUrl }
}

export async function verifyAndEnableTotp(userId: string, code: string): Promise<boolean> {
  const user = await db.orm.users.where({ id: userId }).first()
  if (!user || !user.totpSecret) return false

  const secret = decryptSecret(user.totpSecret)
  if (!verifyTotpCode(secret, code)) return false

  if (!user.totpEnabled) {
    await db.orm.users.where({ id: userId }).updateFirst({
      totpEnabled: true,
      updatedAt: new Date(),
    })
    await invalidateUserSessionsCache(userId)
  }
  return true
}

export async function disableTotp(userId: string, code: string, password: string): Promise<boolean> {
  const user = await db.orm.users.where({ id: userId }).first()
  if (!user || !user.totpSecret || !user.totpEnabled) return false

  if (!(await verifyPassword(password, user.passwordHash))) return false
  const secret = decryptSecret(user.totpSecret)
  if (!verifyTotpCode(secret, code)) return false

  await db.orm.users.where({ id: userId }).updateFirst({
    totpSecret: null,
    totpEnabled: false,
    updatedAt: new Date(),
  })
  await invalidateUserSessionsCache(userId)
  return true
}
