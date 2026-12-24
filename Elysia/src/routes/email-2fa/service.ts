import { randomInt } from "node:crypto"
import { EMAIL_MFA_CODE_LENGTH, EMAIL_MFA_MODULUS, EMAIL_MFA_TTL_SECONDS, MS_PER_SECOND } from "../../constants"
import { invalidateUserSessionsCache } from "../../plugins/session"
import { db } from "../../prisma/db"
import { generateHexId, sha256Hex, verifyPassword } from "../../utils/crypto"
import { sendEmail } from "../admin/email/service"

export async function sendEmailMfaChallenge(userId: string): Promise<{ challengeId: string; expiresAt: string; devCode: string }> {
  const code = String(randomInt(0, EMAIL_MFA_MODULUS)).padStart(EMAIL_MFA_CODE_LENGTH, "0")
  const expiresAt = new Date(Date.now() + EMAIL_MFA_TTL_SECONDS * MS_PER_SECOND)
  const challengeId = generateHexId()

  await db.orm.email_mfa_challenges.create({
    id: challengeId,
    userId,
    codeHash: sha256Hex(code),
    expiresAt,
  })

  const user = await db.orm.users.where({ id: userId }).first()
  if (user?.email) {
    await sendEmail({
      to: user.email,
      subject: "Your Eleuthia verification code",
      text: `Your Eleuthia sign-in verification code is: ${code}\n\nThis code expires in ${Math.round(EMAIL_MFA_TTL_SECONDS / 60)} minutes.`,
    })
  }

  return {
    challengeId,
    expiresAt: expiresAt.toISOString(),
    devCode: code,
  }
}

export async function verifyEmailMfaChallenge(userId: string, code: string): Promise<boolean> {
  const codeHash = sha256Hex(code.trim())
  const challenges = await db.orm.email_mfa_challenges.where({ userId }).all()
  const now = Date.now()
  const match = challenges.find((c) => c.codeHash === codeHash && c.expiresAt.getTime() > now)
  if (!match) return false

  await db.orm.email_mfa_challenges.where({ id: match.id }).deleteFirst()
  return true
}

export async function setEmailMfaEnabled(userId: string, enabled: boolean, password?: string): Promise<boolean> {
  const user = await db.orm.users.where({ id: userId }).first()
  if (!user) return false
  if (enabled && !user.email) return false
  if (!enabled) {
    if (!password || !(await verifyPassword(password, user.passwordHash))) return false
  }

  await db.orm.users.where({ id: userId }).updateFirst({
    emailMfaEnabled: enabled,
    updatedAt: new Date(),
  })
  await invalidateUserSessionsCache(userId)
  return true
}
