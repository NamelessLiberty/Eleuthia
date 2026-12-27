import {
    generateHexId,
    generateUserPqeKeys,
    hashPassword,
    validatePasswordStrength,
    type RoleDto,
} from "@namelessliberty/shared/auth"
import { authProvider } from "../../../libs/auth/index.ts"
import { db } from "../../../libs/prisma/db.ts"
import type {
    AdminUserDto,
    CreateAdminUserBody,
    UpdateAdminUserBody,
} from "./models.ts"

const DEFAULT_PAGE = 1
const DEFAULT_LIMIT = 50

interface RoleRow {
    id: string
    appId: string | null
    name: string
    description: string | null
    permissions: readonly string[]
    createdAt: Date
    updatedAt: Date
}

function serializeRole(row: RoleRow): RoleDto {
    return {
        id: row.id,
        appId: row.appId ?? null,
        name: row.name,
        description: row.description ?? null,
        permissions: [...row.permissions],
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
    }
}

function sortRoles(roles: RoleDto[]): RoleDto[] {
    return [...roles].sort((a, b) => {
        if (a.appId === null && b.appId !== null) return -1
        if (a.appId !== null && b.appId === null) return 1
        const appCmp = (a.appId ?? "").localeCompare(b.appId ?? "")
        if (appCmp !== 0) return appCmp
        return a.name.localeCompare(b.name)
    })
}

function cleanDisplayName(value: string | null | undefined): string | null {
    if (value === undefined || value === null) return null
    const trimmed = value.trim()
    return trimmed.length > 0 ? trimmed : null
}

async function replaceUserRoles(userId: string, roleIds: readonly string[]): Promise<void> {
    const uniqueIds = [...new Set(roleIds)]
    const allRoles = await db.orm.roles.all()
    const roleById = new Map(allRoles.map((r) => [r.id, r]))
    const validRoleIds = uniqueIds.filter((id) => roleById.has(id))
    const validSet = new Set(validRoleIds)

    const existingAssignments = await db.orm.user_roles.where({ userId }).all()
    const existingSet = new Set(existingAssignments.map((a) => a.roleId))

    for (const assignment of existingAssignments) {
        if (!validSet.has(assignment.roleId)) {
            await db.orm.user_roles.where({ id: assignment.id }).deleteFirst()
        }
    }

    for (const roleId of validRoleIds) {
        if (!existingSet.has(roleId)) {
            const role = roleById.get(roleId)!
            await db.orm.user_roles.create({
                id: generateHexId(),
                userId,
                roleId,
                appId: role.appId ?? null,
            })
        }
    }
}

async function buildAdminUserDto(userId: string): Promise<AdminUserDto | null> {
    const [user, assignments, allRoles, sessions, apiKeys] = await Promise.all([
        db.orm.users.where({ id: userId }).first(),
        db.orm.user_roles.where({ userId }).all(),
        db.orm.roles.all(),
        db.orm.sessions.where({ userId }).all(),
        db.orm.api_keys.where({ userId }).all(),
    ])
    if (!user) return null

    const roleMap = new Map(allRoles.map((r) => [r.id, serializeRole(r)]))
    const roles = sortRoles(
        assignments
            .map((a) => roleMap.get(a.roleId))
            .filter((r): r is RoleDto => r !== undefined),
    )

    const now = Date.now()
    const activeSessionCount = sessions.filter(
        (s) => !s.revokedAt && s.expiresAt.getTime() > now,
    ).length

    return {
        id: user.id,
        username: user.username,
        email: user.email ?? null,
        displayName: user.displayName ?? null,
        avatarUrl: user.avatarUrl ?? null,
        disabled: Boolean(user.disabled),
        emailVerified: Boolean(user.emailVerified),
        totpEnabled: Boolean(user.totpEnabled),
        emailMfaEnabled: Boolean(user.emailMfaEnabled),
        sessionCount: activeSessionCount,
        apiKeyCount: apiKeys.length,
        roles,
        createdAt: user.createdAt.toISOString(),
        updatedAt: user.updatedAt.toISOString(),
    }
}

export async function listAdminUsers(query: {
    search?: string
    role?: string
    page?: number
    limit?: number
}) {
    const [users, roles, assignments, sessions, apiKeys] = await Promise.all([
        db.orm.users.all(),
        db.orm.roles.all(),
        db.orm.user_roles.all(),
        db.orm.sessions.all(),
        db.orm.api_keys.all(),
    ])

    const roleMap = new Map(roles.map((r) => [r.id, serializeRole(r)]))
    const rolesByUser = new Map<string, RoleDto[]>()
    for (const a of assignments) {
        const role = roleMap.get(a.roleId)
        if (!role) continue
        const list = rolesByUser.get(a.userId) ?? []
        list.push(role)
        rolesByUser.set(a.userId, list)
    }

    const now = Date.now()
    const sessionsByUser = new Map<string, number>()
    let activeSessions = 0
    for (const s of sessions) {
        if (!s.revokedAt && s.expiresAt.getTime() > now) {
            sessionsByUser.set(s.userId, (sessionsByUser.get(s.userId) ?? 0) + 1)
            activeSessions += 1
        }
    }

    const apiKeysByUser = new Map<string, number>()
    for (const k of apiKeys) {
        apiKeysByUser.set(k.userId, (apiKeysByUser.get(k.userId) ?? 0) + 1)
    }

    const allDtos: AdminUserDto[] = users
        .map((u) => ({
            id: u.id,
            username: u.username,
            email: u.email ?? null,
            displayName: u.displayName ?? null,
            avatarUrl: u.avatarUrl ?? null,
            disabled: Boolean(u.disabled),
            emailVerified: Boolean(u.emailVerified),
            totpEnabled: Boolean(u.totpEnabled),
            emailMfaEnabled: Boolean(u.emailMfaEnabled),
            sessionCount: sessionsByUser.get(u.id) ?? 0,
            apiKeyCount: apiKeysByUser.get(u.id) ?? 0,
            roles: sortRoles(rolesByUser.get(u.id) ?? []),
            createdAt: u.createdAt.toISOString(),
            updatedAt: u.updatedAt.toISOString(),
        }))
        .sort((a, b) => a.username.localeCompare(b.username))

    const adminUsers = allDtos.filter((u) =>
        u.roles.some((r) => r.appId === null && r.name.toLowerCase() === "admin"),
    ).length
    const mfaUsers = allDtos.filter((u) => u.totpEnabled || u.emailMfaEnabled).length

    const searchTerm = query.search?.trim().toLowerCase() ?? ""
    const roleFilter = query.role?.trim().toLowerCase() ?? ""

    const filtered = allDtos.filter((u) => {
        if (searchTerm) {
            const hay = [u.username, u.email ?? "", u.displayName ?? ""].join(" ").toLowerCase()
            if (!hay.includes(searchTerm)) return false
        }
        if (roleFilter && roleFilter !== "all") {
            if (roleFilter === "none") {
                if (u.roles.length > 0) return false
            } else {
                const matches = u.roles.some(
                    (r) =>
                        r.id.toLowerCase() === roleFilter ||
                        r.name.toLowerCase() === roleFilter ||
                        `${r.appId ?? "global"}:${r.name}`.toLowerCase() === roleFilter,
                )
                if (!matches) return false
            }
        }
        return true
    })

    const page = query.page ?? DEFAULT_PAGE
    const limit = query.limit ?? DEFAULT_LIMIT
    const total = filtered.length
    const totalPages = Math.max(1, Math.ceil(total / limit))
    const start = (page - 1) * limit
    const paged = filtered.slice(start, start + limit)

    return {
        users: paged,
        summary: {
            totalUsers: allDtos.length,
            adminUsers,
            mfaUsers,
            activeSessions,
        },
        pagination: {
            page,
            limit,
            total,
            totalPages,
        },
    }
}

export async function getAdminUserDetail(userId: string) {
    const [dto, sessions] = await Promise.all([
        buildAdminUserDto(userId),
        db.orm.sessions.where({ userId }).all(),
    ])
    if (!dto) return null

    return {
        ...dto,
        sessions: sessions
            .sort((a, b) => b.lastActiveAt.getTime() - a.lastActiveAt.getTime())
            .map((s) => ({
                id: s.id,
                clientType: s.clientType,
                deviceName: s.deviceName ?? null,
                userAgent: s.userAgent ?? null,
                ipAddress: s.ipAddress ?? null,
                lastActiveAt: s.lastActiveAt.toISOString(),
                expiresAt: s.expiresAt.toISOString(),
                revokedAt: s.revokedAt ? s.revokedAt.toISOString() : null,
                createdAt: s.createdAt.toISOString(),
            })),
    }
}

export async function createAdminUser(
    body: CreateAdminUserBody,
): Promise<
    | { ok: true; user: AdminUserDto }
    | { ok: false; code: "BAD_REQUEST" | "CONFLICT"; message: string }
> {
    const username = body.username.trim()
    const email = body.email.trim().toLowerCase()

    const passwordError = validatePasswordStrength(body.password)
    if (passwordError) {
        return { ok: false, code: "BAD_REQUEST", message: passwordError }
    }

    const [existingUsername, existingEmail] = await Promise.all([
        db.orm.users.where({ username }).first(),
        db.orm.users.where({ email }).first(),
    ])
    if (existingUsername) {
        return { ok: false, code: "CONFLICT", message: "Username already taken" }
    }
    if (existingEmail) {
        return { ok: false, code: "CONFLICT", message: "Email already in use" }
    }

    const passwordHash = await hashPassword(body.password)
    const pqeKeys = generateUserPqeKeys(body.password)
    const now = new Date()
    const created = await db.orm.users.create({
        id: generateHexId(),
        username,
        email,
        emailVerified: false,
        displayName: cleanDisplayName(body.displayName),
        avatarUrl: null,
        passwordHash,
        passwordChangedAt: now,
        securityVersion: 1,
        disabled: false,
        publicKey: pqeKeys.publicKey,
        privateKey: pqeKeys.privateKey,
        keyVersion: pqeKeys.keyVersion,
        totpSecretEnc: null,
        totpEnabled: false,
        emailMfaEnabled: false,
        backupCodeHashes: [],
        updatedAt: now,
    })

    if (body.roleIds && body.roleIds.length > 0) {
        await replaceUserRoles(created.id, body.roleIds)
    }

    const dto = await buildAdminUserDto(created.id)
    return { ok: true, user: dto! }
}

export async function updateAdminUser(
    userId: string,
    body: UpdateAdminUserBody,
): Promise<
    | { ok: true; user: AdminUserDto }
    | { ok: false; code: "NOT_FOUND" | "BAD_REQUEST" | "CONFLICT"; message: string }
> {
    const existing = await db.orm.users.where({ id: userId }).first()
    if (!existing) {
        return { ok: false, code: "NOT_FOUND", message: "User not found" }
    }

    const nextUsername = body.username !== undefined ? body.username.trim() : existing.username
    const nextEmail =
        body.email !== undefined ? body.email.trim().toLowerCase() : existing.email

    if (nextUsername !== existing.username) {
        const dup = await db.orm.users.where({ username: nextUsername }).first()
        if (dup && dup.id !== existing.id) {
            return { ok: false, code: "CONFLICT", message: "Username already taken" }
        }
    }
    if (nextEmail !== existing.email) {
        const dup = await db.orm.users.where({ email: nextEmail }).first()
        if (dup && dup.id !== existing.id) {
            return { ok: false, code: "CONFLICT", message: "Email already in use" }
        }
    }

    let nextPasswordHash = existing.passwordHash
    let nextPasswordChangedAt = existing.passwordChangedAt
    let nextSecurityVersion = existing.securityVersion
    const shouldResetPassword = typeof body.password === "string" && body.password.length > 0
    if (shouldResetPassword) {
        const passwordError = validatePasswordStrength(body.password!)
        if (passwordError) {
            return { ok: false, code: "BAD_REQUEST", message: passwordError }
        }
        nextPasswordHash = await hashPassword(body.password!)
        nextPasswordChangedAt = new Date()
        nextSecurityVersion += 1
    }

    const nextDisabled = body.disabled !== undefined ? body.disabled : existing.disabled
    if (nextDisabled && !existing.disabled) {
        nextSecurityVersion += 1
    }

    await db.orm.users.where({ id: userId }).updateFirst({
        username: nextUsername,
        email: nextEmail,
        displayName:
            body.displayName !== undefined
                ? cleanDisplayName(body.displayName)
                : existing.displayName,
        disabled: nextDisabled,
        passwordHash: nextPasswordHash,
        passwordChangedAt: nextPasswordChangedAt,
        securityVersion: nextSecurityVersion,
        updatedAt: new Date(),
    })

    if (shouldResetPassword || (nextDisabled && !existing.disabled)) {
        await revokeAllUserSessions(userId)
        await authProvider.services.auth.emitRevoked({
            type: "user",
            userId,
            securityVersion: nextSecurityVersion,
        })
    }

    if (body.roleIds !== undefined) {
        await replaceUserRoles(userId, body.roleIds)
    }

    const dto = await buildAdminUserDto(userId)
    return { ok: true, user: dto! }
}

export async function revokeAllUserSessions(userId: string): Promise<number> {
    const rows = await db.orm.sessions.where({ userId }).all()
    const revokedAt = new Date()
    let count = 0
    for (const row of rows) {
        if (!row.revokedAt) {
            await db.orm.sessions.where({ id: row.id }).updateFirst({ revokedAt })
            await authProvider.services.auth.emitRevoked({ type: "session", sid: row.id })
            count += 1
        }
    }
    return count
}

export async function deleteAdminUser(userId: string): Promise<boolean> {
    const existing = await db.orm.users.where({ id: userId }).first()
    if (!existing) return false

    await revokeAllUserSessions(userId)

    const [
        sessions,
        apiKeys,
        passkeys,
        roleRows,
        oauthConsents,
        oauthRefresh,
        bookmarks,
        connections,
        notifications,
        pushSubs,
        notifPrefs,
    ] = await Promise.all([
        db.orm.sessions.where({ userId }).all(),
        db.orm.api_keys.where({ userId }).all(),
        db.orm.passkeys.where({ userId }).all(),
        db.orm.user_roles.where({ userId }).all(),
        db.orm.oauth_consents.where({ userId }).all(),
        db.orm.oauth_refresh_tokens.where({ userId }).all(),
        db.orm.bookmarks.where({ userId }).all(),
        db.orm.connections.where({ userId }).all(),
        db.orm.notifications.where({ userId }).all(),
        db.orm.push_subscriptions.where({ userId }).all(),
        db.orm.notification_preferences.where({ userId }).all(),
    ])

    await Promise.all([
        ...sessions.map((r) => db.orm.sessions.where({ id: r.id }).deleteFirst()),
        ...apiKeys.map((r) => authProvider.services.apiKeys.deleteKey(userId, r.id)),
        ...passkeys.map((r) => db.orm.passkeys.where({ id: r.id }).deleteFirst()),
        ...roleRows.map((r) => db.orm.user_roles.where({ id: r.id }).deleteFirst()),
        ...oauthConsents.map((r) => db.orm.oauth_consents.where({ id: r.id }).deleteFirst()),
        ...oauthRefresh.map((r) => db.orm.oauth_refresh_tokens.where({ id: r.id }).deleteFirst()),
        ...bookmarks.map((r) => db.orm.bookmarks.where({ id: r.id }).deleteFirst()),
        ...connections.map((r) => db.orm.connections.where({ id: r.id }).deleteFirst()),
        ...notifications.map((r) => db.orm.notifications.where({ id: r.id }).deleteFirst()),
        ...pushSubs.map((r) => db.orm.push_subscriptions.where({ id: r.id }).deleteFirst()),
        ...notifPrefs.map((r) => db.orm.notification_preferences.where({ id: r.id }).deleteFirst()),
    ])

    await authProvider.services.auth.emitRevoked({
        type: "user",
        userId,
        securityVersion: existing.securityVersion + 1,
    })

    await db.orm.users.where({ id: userId }).deleteFirst()
    return true
}
