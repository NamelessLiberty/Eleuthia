import { db } from "../../libs/prisma/db.ts"
import type { ExternalLinkDto, UpdateProfileBody, UserProfileDto } from "./models.ts"

function normalizeExternalLinks(raw: unknown): ExternalLinkDto[] {
    if (!Array.isArray(raw)) return []
    return raw.filter(
        (item): item is ExternalLinkDto =>
            typeof item === "object" &&
            item !== null &&
            typeof (item as Record<string, unknown>).label === "string" &&
            typeof (item as Record<string, unknown>).url === "string",
    )
}

function cleanOptional(value: string | null | undefined): string | null | undefined {
    if (value === undefined) return undefined
    if (value === null) return null
    const trimmed = value.trim()
    return trimmed.length > 0 ? trimmed : null
}

function pickField(
    incoming: string | null | undefined,
    existing: string | null | undefined,
): string | null {
    const cleaned = cleanOptional(incoming)
    if (cleaned !== undefined) return cleaned
    return existing ?? null
}

export async function getUserProfile(userId: string): Promise<UserProfileDto | null> {
    const user = await db.orm.users.where({ id: userId }).first()
    if (!user) return null
    return {
        id: user.id,
        username: user.username,
        email: user.email ?? null,
        displayName: user.displayName ?? null,
        pronouns: user.pronouns ?? null,
        status: user.status ?? null,
        nameFont: user.nameFont ?? null,
        nameEffect: user.nameEffect ?? null,
        aboutMe: user.aboutMe ?? null,
        avatarUrl: user.avatarUrl ?? null,
        avatarFrame: user.avatarFrame ?? null,
        bannerUrl: user.bannerUrl ?? null,
        bannerFrame: user.bannerFrame ?? null,
        nameplate: user.nameplate ?? null,
        accentColor: user.accentColor ?? null,
        externalLinks: normalizeExternalLinks(user.externalLinks),
        birthday: user.birthday ?? null,
        country: user.country ?? null,
        region: user.region ?? null,
        timezone: user.timezone ?? null,
        website: user.website ?? null,
    }
}

export async function updateUserProfile(
    userId: string,
    body: UpdateProfileBody,
): Promise<UserProfileDto | null> {
    const existing = await db.orm.users.where({ id: userId }).first()
    if (!existing) return null

    const nextLinks =
        body.externalLinks !== undefined
            ? body.externalLinks.map((l) => ({ label: l.label.trim(), url: l.url.trim() }))
            : normalizeExternalLinks(existing.externalLinks)

    const updated = await db.orm.users.where({ id: userId }).updateFirst({
        displayName: pickField(body.displayName, existing.displayName),
        pronouns: pickField(body.pronouns, existing.pronouns),
        status: pickField(body.status, existing.status),
        nameFont: pickField(body.nameFont, existing.nameFont),
        nameEffect: pickField(body.nameEffect, existing.nameEffect),
        aboutMe: pickField(body.aboutMe, existing.aboutMe),
        avatarUrl: pickField(body.avatarUrl, existing.avatarUrl),
        avatarFrame: pickField(body.avatarFrame, existing.avatarFrame),
        bannerUrl: pickField(body.bannerUrl, existing.bannerUrl),
        bannerFrame: pickField(body.bannerFrame, existing.bannerFrame),
        nameplate: pickField(body.nameplate, existing.nameplate),
        accentColor: pickField(body.accentColor, existing.accentColor),
        externalLinks: nextLinks as never,
        birthday: pickField(body.birthday, existing.birthday),
        country: pickField(body.country, existing.country),
        region: pickField(body.region, existing.region),
        timezone: pickField(body.timezone, existing.timezone),
        website: pickField(body.website, existing.website),
        updatedAt: new Date(),
    })

    return updated ? getUserProfile(updated.id) : null
}
