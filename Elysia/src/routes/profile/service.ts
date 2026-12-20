import { PASSWORD_MIN_LENGTH, PASSWORD_MIN_NUMBERS } from "../../constants"
import { db } from "../../prisma/db"
import { hashPassword, verifyPassword } from "../../utils/crypto"
import type { ChangePasswordBody, ExternalLinkDto, UpdateProfileBody, UserProfileDto } from "./model"

function normalizeExternalLinks(raw: unknown): ExternalLinkDto[] {
  if (!Array.isArray(raw)) return []
  return raw.filter(
    (item): item is ExternalLinkDto =>
      typeof item === "object" &&
      item !== null &&
      typeof (item as Record<string, unknown>).label === "string" &&
      typeof (item as Record<string, unknown>).url === "string"
  )
}

function cleanOptional(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined
  if (value === null) return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function validatePassword(password: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${PASSWORD_MIN_LENGTH} characters`
  }
  const digitCount = (password.match(/\d/g) ?? []).length
  if (digitCount < PASSWORD_MIN_NUMBERS) {
    return `Password must contain at least ${PASSWORD_MIN_NUMBERS} numbers`
  }
  if (!/[A-Z]/.test(password)) return "Password must contain an uppercase letter"
  if (!/[a-z]/.test(password)) return "Password must contain a lowercase letter"
  if (!/[^A-Za-z0-9]/.test(password)) return "Password must contain a special character"
  return null
}

export async function getUserProfile(userId: string): Promise<UserProfileDto | null> {
  const user = await db.orm.users.where({ id: userId }).first()
  if (!user) return null
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    displayName: user.displayName,
    pronouns: user.pronouns,
    status: user.status,
    nameFont: user.nameFont,
    nameEffect: user.nameEffect,
    aboutMe: user.aboutMe,
    avatarUrl: user.avatarUrl,
    avatarFrame: user.avatarFrame,
    bannerUrl: user.bannerUrl,
    bannerFrame: user.bannerFrame,
    nameplate: user.nameplate,
    accentColor: user.accentColor,
    externalLinks: normalizeExternalLinks(user.externalLinks),
    birthday: user.birthday,
    country: user.country,
    region: user.region,
    timezone: user.timezone,
    website: user.website,
  }
}

export async function updateUserProfile(userId: string, body: UpdateProfileBody): Promise<UserProfileDto | null> {
  const existing = await db.orm.users.where({ id: userId }).first()
  if (!existing) return null

  const updated = await db.orm.users.where({ id: userId }).updateFirst({
    displayName: cleanOptional(body.displayName) !== undefined ? cleanOptional(body.displayName) : existing.displayName,
    pronouns: cleanOptional(body.pronouns) !== undefined ? cleanOptional(body.pronouns) : existing.pronouns,
    status: cleanOptional(body.status) !== undefined ? cleanOptional(body.status) : existing.status,
    nameFont: cleanOptional(body.nameFont) !== undefined ? cleanOptional(body.nameFont) : existing.nameFont,
    nameEffect: cleanOptional(body.nameEffect) !== undefined ? cleanOptional(body.nameEffect) : existing.nameEffect,
    aboutMe: cleanOptional(body.aboutMe) !== undefined ? cleanOptional(body.aboutMe) : existing.aboutMe,
    avatarUrl: cleanOptional(body.avatarUrl) !== undefined ? cleanOptional(body.avatarUrl) : existing.avatarUrl,
    avatarFrame: cleanOptional(body.avatarFrame) !== undefined ? cleanOptional(body.avatarFrame) : existing.avatarFrame,
    bannerUrl: cleanOptional(body.bannerUrl) !== undefined ? cleanOptional(body.bannerUrl) : existing.bannerUrl,
    bannerFrame: cleanOptional(body.bannerFrame) !== undefined ? cleanOptional(body.bannerFrame) : existing.bannerFrame,
    nameplate: cleanOptional(body.nameplate) !== undefined ? cleanOptional(body.nameplate) : existing.nameplate,
    accentColor: cleanOptional(body.accentColor) !== undefined ? cleanOptional(body.accentColor) : existing.accentColor,
    externalLinks:
      body.externalLinks !== undefined
        ? body.externalLinks.map((l) => ({ label: l.label.trim(), url: l.url.trim() }))
        : existing.externalLinks,
    birthday: cleanOptional(body.birthday) !== undefined ? cleanOptional(body.birthday) : existing.birthday,
    country: cleanOptional(body.country) !== undefined ? cleanOptional(body.country) : existing.country,
    region: cleanOptional(body.region) !== undefined ? cleanOptional(body.region) : existing.region,
    timezone: cleanOptional(body.timezone) !== undefined ? cleanOptional(body.timezone) : existing.timezone,
    website: cleanOptional(body.website) !== undefined ? cleanOptional(body.website) : existing.website,
    updatedAt: new Date(),
  })

  return updated ? getUserProfile(updated.id) : null
}

export async function changeUserPassword(
  userId: string,
  body: ChangePasswordBody
): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await db.orm.users.where({ id: userId }).first()
  if (!user) return { ok: false, error: "User not found" }

  const validCurrent = await verifyPassword(body.currentPassword, user.passwordHash)
  if (!validCurrent) return { ok: false, error: "Current password is incorrect" }

  const validationError = validatePassword(body.newPassword)
  if (validationError) return { ok: false, error: validationError }

  const nextHash = await hashPassword(body.newPassword)
  const now = new Date()
  await db.orm.users.where({ id: userId }).updateFirst({
    passwordHash: nextHash,
    passwordChangedAt: now,
    updatedAt: now,
  })
  return { ok: true }
}
