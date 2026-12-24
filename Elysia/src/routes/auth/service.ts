import {
  CACHE_PREFIX_SESSION,
  DEFAULT_REFRESH_TTL_SECONDS,
  DEFAULT_SESSION_TTL_SECONDS,
  MS_PER_SECOND,
  PASSWORD_MIN_LENGTH,
  PASSWORD_MIN_NUMBERS,
  TOKEN_PREFIX_REFRESH,
  TOKEN_PREFIX_SESSION,
} from "../../constants"
import { isValidServiceSecret, resolveCredential } from "../../plugins/session"
import type { SessionUser } from "../../plugins/session"
import { db } from "../../prisma/db"
import { cache } from "../../utils/cache"
import {
  decryptSecret,
  generateHexId,
  generatePqeKeysFromPassword,
  generatePrefixedToken,
  hashPassword,
  sha256Hex,
  verifyPassword,
  verifyTotpCode,
} from "../../utils/crypto"
import { configManager } from "../config"
import { sendEmailMfaChallenge, verifyEmailMfaChallenge } from "../email-2fa/service"

export type MfaMethod = "totp" | "email" | "backup" | "passkey"

async function getAvailableMfaMethods(user: {
  id: string
  totpEnabled: boolean
  totpSecret: string | null
  emailMfaEnabled: boolean
  backupCodes: string[]
}): Promise<MfaMethod[]> {
  const methods: MfaMethod[] = []
  if (user.totpEnabled && user.totpSecret) methods.push("totp")
  if (user.emailMfaEnabled) methods.push("email")
  const passkeys = await db.orm.passkeys.where({ userId: user.id }).all()
  if (passkeys.length > 0) methods.push("passkey")
  if (user.backupCodes.length > 0) methods.push("backup")
  return methods
}
import { sendOrUpsertNotification } from "../notifications/service"
import { getUserAccess } from "../roles/service"
import type { LoginBody, RegisterBody } from "./model"

export interface IssuedSessionResult {
  accessToken: string
  refreshToken: string
  accessTtlSeconds: number
  refreshTtlSeconds: number
  expiresAt: string
  user: SessionUser
}

function toSessionUser(user: {
  id: string
  username: string
  email: string | null
  totpEnabled: boolean
  emailMfaEnabled: boolean
}): SessionUser {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    totpEnabled: user.totpEnabled,
    emailMfaEnabled: user.emailMfaEnabled,
  }
}

export async function issueSessionForUser(
  user: {
    id: string
    username: string
    email: string | null
    totpEnabled: boolean
    emailMfaEnabled: boolean
  },
  meta: { userAgent: string | null; ipAddress: string | null }
): Promise<IssuedSessionResult> {
  const accessTtlSeconds = configManager.getCached()?.settings.sessionTtlSeconds ?? DEFAULT_SESSION_TTL_SECONDS
  const refreshTtlSeconds = DEFAULT_REFRESH_TTL_SECONDS
  const now = Date.now()
  const accessExpiresAt = new Date(now + accessTtlSeconds * MS_PER_SECOND)

  const accessToken = generatePrefixedToken(TOKEN_PREFIX_SESSION)
  const refreshToken = generatePrefixedToken(TOKEN_PREFIX_REFRESH)

  await db.orm.sessions.create({
    id: generateHexId(),
    userId: user.id,
    accessTokenHash: sha256Hex(accessToken),
    refreshTokenHash: sha256Hex(refreshToken),
    accessExpiresAt,
    refreshExpiresAt: null,
    userAgent: meta.userAgent,
    lastIpAddress: meta.ipAddress,
  })

  return {
    accessToken,
    refreshToken,
    accessTtlSeconds,
    refreshTtlSeconds,
    expiresAt: accessExpiresAt.toISOString(),
    user: toSessionUser(user),
  }
}

export function validatePasswordStrength(password: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${PASSWORD_MIN_LENGTH} characters long`
  }
  const digitCount = (password.match(/\d/g) ?? []).length
  if (digitCount < PASSWORD_MIN_NUMBERS) {
    return `Password must contain at least ${PASSWORD_MIN_NUMBERS} numbers`
  }
  if (!/[A-Z]/.test(password)) {
    return "Password must contain at least 1 uppercase letter"
  }
  if (!/[a-z]/.test(password)) {
    return "Password must contain at least 1 lowercase letter"
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return "Password must contain at least 1 special character"
  }
  return null
}

export async function checkAvailability(body: {
  username?: string
  email?: string
}): Promise<{ usernameTaken: boolean; emailTaken: boolean }> {
  const username = body.username?.trim()
  const email = body.email?.trim()
  const [existingByUsername, existingByEmail] = await Promise.all([
    username ? db.orm.users.where({ username }).first() : Promise.resolve(null),
    email ? db.orm.users.where({ email }).first() : Promise.resolve(null),
  ])
  return {
    usernameTaken: Boolean(existingByUsername),
    emailTaken: Boolean(existingByEmail),
  }
}

export async function registerUser(
  body: RegisterBody,
  meta: { userAgent: string | null; ipAddress: string | null }
): Promise<{ ok: true; data: IssuedSessionResult } | { ok: false; code: "BAD_REQUEST" | "FORBIDDEN" | "CONFLICT"; message: string }> {
  const passwordError = validatePasswordStrength(body.password)
  if (passwordError) {
    return { ok: false, code: "BAD_REQUEST", message: passwordError }
  }

  const allowRegistration = configManager.getCached()?.settings.allowRegistration ?? true
  if (!allowRegistration) {
    return { ok: false, code: "FORBIDDEN", message: "Registration is disabled" }
  }

  const existingByUsername = await db.orm.users.where({ username: body.username }).first()
  if (existingByUsername) {
    return { ok: false, code: "CONFLICT", message: "Username already taken" }
  }

  const existingByEmail = await db.orm.users.where({ email: body.email }).first()
  if (existingByEmail) {
    return { ok: false, code: "CONFLICT", message: "Email already in use" }
  }

  const passwordHash = await hashPassword(body.password)
  const pqeKeys = generatePqeKeysFromPassword(body.password)
  const created = await db.orm.users.create({
    id: generateHexId(),
    username: body.username,
    email: body.email,
    passwordHash,
    passwordChangedAt: new Date(),
    totpSecret: null,
    totpEnabled: false,
    emailMfaEnabled: false,
    backupCodes: [],
    pqePublicKey: pqeKeys.pqePublicKey,
    pqeEncryptedPrivateKey: pqeKeys.pqeEncryptedPrivateKey,
    pqeKeyVersion: pqeKeys.pqeKeyVersion,
  })

  const issued = await issueSessionForUser(created, meta)
  return { ok: true, data: issued }
}

export async function loginUser(
  body: LoginBody,
  meta: { userAgent: string | null; ipAddress: string | null }
): Promise<
  | { ok: true; data: IssuedSessionResult }
  | { ok: false; code: "UNAUTHORIZED" | "MFA_REQUIRED"; message: string; mfaMethods?: MfaMethod[] }
> {
  const user =
    (await db.orm.users.where({ username: body.username }).first()) ??
    (await db.orm.users.where({ email: body.username }).first())
  if (!user) {
    return { ok: false, code: "UNAUTHORIZED", message: "Invalid credentials" }
  }

  const validPassword = await verifyPassword(body.password, user.passwordHash)
  if (!validPassword) {
    return { ok: false, code: "UNAUTHORIZED", message: "Invalid credentials" }
  }

  const availableMethods = await getAvailableMfaMethods(user)
  if (availableMethods.length > 0) {
    if (!body.mfaCode) {
      return { ok: false, code: "MFA_REQUIRED", message: "MFA code required", mfaMethods: availableMethods }
    }

    let mfaValid = false
    const tryTotp = (!body.mfaMethod || body.mfaMethod === "totp") && user.totpEnabled && Boolean(user.totpSecret)
    const tryEmail = (!body.mfaMethod || body.mfaMethod === "email") && user.emailMfaEnabled
    const tryBackup = (!body.mfaMethod || body.mfaMethod === "backup") && user.backupCodes.length > 0

    if (tryTotp && user.totpSecret) {
      const secret = decryptSecret(user.totpSecret)
      mfaValid = verifyTotpCode(secret, body.mfaCode)
    }

    if (!mfaValid && tryEmail) {
      mfaValid = await verifyEmailMfaChallenge(user.id, body.mfaCode)
    }

    if (!mfaValid && tryBackup) {
      const codeHash = sha256Hex(body.mfaCode.trim().toUpperCase())
      const matchIdx = user.backupCodes.indexOf(codeHash)
      if (matchIdx !== -1) {
        mfaValid = true
        const remaining = user.backupCodes.filter((_, idx) => idx !== matchIdx)
        await db.orm.users.where({ id: user.id }).updateFirst({
          backupCodes: remaining,
          updatedAt: new Date(),
        })
      }
    }

    if (!mfaValid) {
      return { ok: false, code: "UNAUTHORIZED", message: "Invalid MFA code", mfaMethods: availableMethods }
    }
  }

  if (!user.pqePublicKey || !user.pqeEncryptedPrivateKey) {
    const pqeKeys = generatePqeKeysFromPassword(body.password)
    await db.orm.users.where({ id: user.id }).updateFirst({
      pqePublicKey: pqeKeys.pqePublicKey,
      pqeEncryptedPrivateKey: pqeKeys.pqeEncryptedPrivateKey,
      pqeKeyVersion: pqeKeys.pqeKeyVersion,
      updatedAt: new Date(),
    })
    void sendOrUpsertNotification({
      userId: user.id,
      appId: "eleuthia",
      priority: "low",
      title: "Encryption keys created",
    }).catch(() => {})
  }

  const issued = await issueSessionForUser(user, meta)
  return { ok: true, data: issued }
}

export async function sendLoginEmailMfa(body: {
  username: string
  password: string
}): Promise<{ ok: true; challengeId: string; expiresAt: string } | { ok: false; message: string }> {
  const user =
    (await db.orm.users.where({ username: body.username }).first()) ??
    (await db.orm.users.where({ email: body.username }).first())
  if (!user || !(await verifyPassword(body.password, user.passwordHash))) {
    return { ok: false, message: "Invalid credentials" }
  }
  if (!user.emailMfaEnabled) {
    return { ok: false, message: "Email 2FA is not enabled for this account" }
  }
  const challenge = await sendEmailMfaChallenge(user.id)
  return { ok: true, challengeId: challenge.challengeId, expiresAt: challenge.expiresAt }
}

export async function refreshSession(
  refreshToken: string,
  meta: { userAgent: string | null; ipAddress: string | null }
): Promise<{ ok: true; data: IssuedSessionResult } | { ok: false; message: string }> {
  const refreshHash = sha256Hex(refreshToken)
  const existing = await db.orm.sessions.where({ refreshTokenHash: refreshHash }).first()
  if (!existing) {
    return { ok: false, message: "Invalid or expired refresh token" }
  }
  if (existing.refreshExpiresAt && existing.refreshExpiresAt.getTime() <= Date.now()) {
    await cache.del(`${CACHE_PREFIX_SESSION}${existing.accessTokenHash}`)
    await db.orm.sessions.where({ id: existing.id }).deleteFirst()
    return { ok: false, message: "Invalid or expired refresh token" }
  }

  const user = await db.orm.users.where({ id: existing.userId }).first()
  if (!user) {
    return { ok: false, message: "User not found" }
  }

  await cache.del(`${CACHE_PREFIX_SESSION}${existing.accessTokenHash}`)
  await db.orm.sessions.where({ id: existing.id }).deleteFirst()

  if (!user.pqePublicKey || !user.pqeEncryptedPrivateKey) {
    const pqeKeys = generatePqeKeysFromPassword(body.password)
    await db.orm.users.where({ id: user.id }).updateFirst({
      pqePublicKey: pqeKeys.pqePublicKey,
      pqeEncryptedPrivateKey: pqeKeys.pqeEncryptedPrivateKey,
      pqeKeyVersion: pqeKeys.pqeKeyVersion,
      updatedAt: new Date(),
    })
    void sendOrUpsertNotification({
      userId: user.id,
      appId: "eleuthia",
      priority: "low",
      title: "Encryption keys created",
    }).catch(() => {})
  }

  const issued = await issueSessionForUser(user, meta)
  return { ok: true, data: issued }
}

export async function logoutSession(accessToken: string | null): Promise<void> {
  if (!accessToken) return
  const tokenHash = sha256Hex(accessToken)
  await cache.del(`${CACHE_PREFIX_SESSION}${tokenHash}`)
  await db.orm.sessions.where({ accessTokenHash: tokenHash }).deleteFirst()
}

export async function verifyRequestCredential(
  token: string | null | undefined,
  headers: Headers,
  appId?: string | null
) {
  const isService = isValidServiceSecret(headers)
  const resolved = await resolveCredential(token)
  const access = resolved.valid && resolved.user ? await getUserAccess(resolved.user.id, appId) : null
  return {
    valid: resolved.valid || isService,
    authKind: resolved.valid ? resolved.authKind : isService ? ("service" as const) : null,
    user: resolved.user,
    sessionId: resolved.sessionId,
    isService,
    roles: access?.roles ?? [],
    permissions: access?.permissions ?? [],
  }
}
