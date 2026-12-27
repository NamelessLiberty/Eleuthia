import {
    generateHexId,
    type AuthStorageAdapter,
    type JwkEntry,
    type SigningAlgorithm,
    type SigningKeyRecord,
    type SigningKeyStatus,
    type StoredApiKeyRecord,
    type StoredPasskeyRecord,
    type StoredRoleRecord,
    type StoredSessionRecord,
    type StoredUserRecord,
    type StoredUserRoleRecord,
} from "@namelessliberty/shared/auth"
import type { db as DbInstance } from "../prisma/db.ts"

type DbType = typeof DbInstance

function toUserRecord(row: any): StoredUserRecord {
    return {
        id: row.id,
        username: row.username,
        email: row.email,
        emailVerified: Boolean(row.emailVerified),
        displayName: row.displayName ?? null,
        avatarUrl: row.avatarUrl ?? null,
        passwordHash: row.passwordHash,
        passwordChangedAt: row.passwordChangedAt ?? null,
        securityVersion: row.securityVersion,
        disabled: Boolean(row.disabled),
        publicKey: row.publicKey,
        privateKey: row.privateKey,
        keyVersion: row.keyVersion,
        totpSecretEnc: row.totpSecretEnc ?? null,
        totpEnabled: Boolean(row.totpEnabled),
        emailMfaEnabled: Boolean(row.emailMfaEnabled),
        backupCodeHashes: [...(row.backupCodeHashes ?? [])],
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    }
}

function toSessionRecord(row: any): StoredSessionRecord {
    return {
        id: row.id,
        userId: row.userId,
        familyId: row.familyId,
        refreshTokenHash: row.refreshTokenHash,
        clientType: row.clientType,
        deviceName: row.deviceName ?? null,
        userAgent: row.userAgent ?? null,
        ipAddress: row.ipAddress ?? null,
        authMethods: [...(row.authMethods ?? [])],
        lastAuthenticatedAt: row.lastAuthenticatedAt,
        lastActiveAt: row.lastActiveAt,
        expiresAt: row.expiresAt,
        revokedAt: row.revokedAt ?? null,
        createdAt: row.createdAt,
    }
}

function toPasskeyRecord(row: any): StoredPasskeyRecord {
    return {
        id: row.id,
        userId: row.userId,
        credentialId: row.credentialId,
        publicKey: row.publicKey,
        counter: row.counter,
        transports: [...(row.transports ?? [])],
        deviceType: row.deviceType ?? null,
        backedUp: Boolean(row.backedUp),
        aaguid: row.aaguid ?? null,
        name: row.name,
        lastUsedAt: row.lastUsedAt ?? null,
        createdAt: row.createdAt,
    }
}

function toApiKeyRecord(row: any): StoredApiKeyRecord {
    return {
        id: row.id,
        userId: row.userId,
        name: row.name,
        publicId: row.publicId,
        secretHash: row.secretHash,
        scopes: [...(row.scopes ?? [])],
        allowedApps: [...(row.allowedApps ?? [])],
        disabled: Boolean(row.disabled),
        expiresAt: row.expiresAt ?? null,
        lastUsedAt: row.lastUsedAt ?? null,
        lastUsedIp: row.lastUsedIp ?? null,
        createdAt: row.createdAt,
    }
}

function toSigningKeyRecord(row: any): SigningKeyRecord {
    return {
        id: row.id,
        kid: row.kid,
        alg: row.alg as SigningAlgorithm,
        publicJwk: row.publicJwk as JwkEntry,
        privateKeyEnc: row.privateKeyEnc,
        status: row.status as SigningKeyStatus,
        rotatedAt: row.rotatedAt ?? null,
        createdAt: row.createdAt,
    }
}

function toRoleRecord(row: any): StoredRoleRecord {
    return {
        id: row.id,
        appId: row.appId ?? null,
        name: row.name,
        description: row.description ?? null,
        permissions: [...(row.permissions ?? [])],
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    }
}

function toUserRoleRecord(row: any): StoredUserRoleRecord {
    return {
        id: row.id,
        userId: row.userId,
        roleId: row.roleId,
        appId: row.appId ?? null,
        createdAt: row.createdAt,
    }
}

export function createPrismaAuthAdapter(getDb: () => DbType): AuthStorageAdapter {
    return {
        // Users
        async findUserById(id) {
            const row = await getDb().orm.users.where({ id }).first()
            return row ? toUserRecord(row) : null
        },
        async findUserByUsername(username) {
            const row = await getDb().orm.users.where({ username }).first()
            return row ? toUserRecord(row) : null
        },
        async findUserByEmail(email) {
            const row = await getDb().orm.users.where({ email }).first()
            return row ? toUserRecord(row) : null
        },
        async createUser(data) {
            const row = await getDb().orm.users.create({
                id: data.id,
                username: data.username,
                email: data.email,
                emailVerified: data.emailVerified,
                displayName: data.displayName,
                avatarUrl: data.avatarUrl,
                passwordHash: data.passwordHash,
                passwordChangedAt: data.passwordChangedAt,
                securityVersion: data.securityVersion,
                disabled: data.disabled,
                publicKey: data.publicKey,
                privateKey: data.privateKey,
                keyVersion: data.keyVersion,
                totpSecretEnc: data.totpSecretEnc,
                totpEnabled: data.totpEnabled,
                emailMfaEnabled: data.emailMfaEnabled,
                backupCodeHashes: [...data.backupCodeHashes],
                updatedAt: new Date(),
            })
            return toUserRecord(row)
        },
        async updateUser(id, data) {
            const row = await getDb().orm.users.where({ id }).updateFirst({
                ...data,
                ...(data.backupCodeHashes ? { backupCodeHashes: [...data.backupCodeHashes] } : {}),
            } as any)
            return row ? toUserRecord(row) : null
        },

        // Sessions
        async createSession(data) {
            const row = await getDb().orm.sessions.create({
                id: data.id,
                userId: data.userId,
                familyId: data.familyId,
                refreshTokenHash: data.refreshTokenHash,
                clientType: data.clientType,
                deviceName: data.deviceName,
                userAgent: data.userAgent,
                ipAddress: data.ipAddress,
                authMethods: [...data.authMethods],
                lastAuthenticatedAt: data.lastAuthenticatedAt,
                lastActiveAt: data.lastActiveAt,
                expiresAt: data.expiresAt,
                revokedAt: data.revokedAt,
            })
            return toSessionRecord(row)
        },
        async findSessionById(id) {
            const row = await getDb().orm.sessions.where({ id }).first()
            return row ? toSessionRecord(row) : null
        },
        async findSessionByRefreshTokenHash(refreshTokenHash) {
            const row = await getDb().orm.sessions.where({ refreshTokenHash }).first()
            return row ? toSessionRecord(row) : null
        },
        async listUserSessions(userId) {
            const rows = await getDb().orm.sessions.where({ userId }).all()
            return rows.map(toSessionRecord).filter((s) => s.revokedAt === null)
        },
        async updateSession(id, data) {
            const row = await getDb().orm.sessions.where({ id }).updateFirst({
                ...data,
                ...(data.authMethods ? { authMethods: [...data.authMethods] } : {}),
            } as any)
            return row ? toSessionRecord(row) : null
        },
        async revokeSessionsByFamilyId(familyId, revokedAt) {
            const rows = await getDb().orm.sessions.where({ familyId }).all()
            const revokedIds: string[] = []
            for (const row of rows) {
                if (!row.revokedAt) {
                    await getDb().orm.sessions.where({ id: row.id }).updateFirst({ revokedAt })
                    revokedIds.push(row.id)
                }
            }
            return revokedIds
        },
        async revokeUserSessions(userId, revokedAt, exceptSessionId) {
            const rows = await getDb().orm.sessions.where({ userId }).all()
            const revokedIds: string[] = []
            for (const row of rows) {
                if (!row.revokedAt && row.id !== exceptSessionId) {
                    await getDb().orm.sessions.where({ id: row.id }).updateFirst({ revokedAt })
                    revokedIds.push(row.id)
                }
            }
            return revokedIds
        },

        // Passkeys
        async listUserPasskeys(userId) {
            const rows = await getDb().orm.passkeys.where({ userId }).all()
            return rows.map(toPasskeyRecord)
        },
        async findPasskeyByCredentialId(credentialId) {
            const row = await getDb().orm.passkeys.where({ credentialId }).first()
            return row ? toPasskeyRecord(row) : null
        },
        async findPasskeyById(id) {
            const row = await getDb().orm.passkeys.where({ id }).first()
            return row ? toPasskeyRecord(row) : null
        },
        async createPasskey(data) {
            const row = await getDb().orm.passkeys.create({
                id: data.id,
                userId: data.userId,
                credentialId: data.credentialId,
                publicKey: data.publicKey,
                counter: data.counter,
                transports: [...data.transports],
                deviceType: data.deviceType,
                backedUp: data.backedUp,
                aaguid: data.aaguid,
                name: data.name,
                lastUsedAt: data.lastUsedAt,
            })
            return toPasskeyRecord(row)
        },
        async updatePasskey(id, data) {
            const row = await getDb().orm.passkeys.where({ id }).updateFirst({
                ...data,
                ...(data.transports ? { transports: [...data.transports] } : {}),
            } as any)
            return row ? toPasskeyRecord(row) : null
        },
        async deletePasskey(id) {
            const deleted = await getDb().orm.passkeys.where({ id }).deleteFirst()
            return Boolean(deleted)
        },

        // API Keys
        async listUserApiKeys(userId) {
            const rows = await getDb().orm.api_keys.where({ userId }).all()
            return rows.map(toApiKeyRecord)
        },
        async findApiKeyByPublicId(publicId) {
            const row = await getDb().orm.api_keys.where({ publicId }).first()
            return row ? toApiKeyRecord(row) : null
        },
        async findApiKeyById(id) {
            const row = await getDb().orm.api_keys.where({ id }).first()
            return row ? toApiKeyRecord(row) : null
        },
        async createApiKey(data) {
            const row = await getDb().orm.api_keys.create({
                id: data.id,
                userId: data.userId,
                name: data.name,
                publicId: data.publicId,
                secretHash: data.secretHash,
                scopes: [...data.scopes],
                allowedApps: [...data.allowedApps],
                disabled: data.disabled,
                expiresAt: data.expiresAt,
                lastUsedAt: data.lastUsedAt,
                lastUsedIp: data.lastUsedIp,
            })
            return toApiKeyRecord(row)
        },
        async updateApiKey(id, data) {
            const row = await getDb().orm.api_keys.where({ id }).updateFirst({
                ...data,
                ...(data.scopes ? { scopes: [...data.scopes] } : {}),
                ...(data.allowedApps ? { allowedApps: [...data.allowedApps] } : {}),
            } as any)
            return row ? toApiKeyRecord(row) : null
        },
        async deleteApiKey(id) {
            const deleted = await getDb().orm.api_keys.where({ id }).deleteFirst()
            return Boolean(deleted)
        },

        // Signing Keys
        async listSigningKeys() {
            const rows = await getDb().orm.signing_keys.all()
            return rows.map(toSigningKeyRecord)
        },
        async saveSigningKey(record) {
            const row = await getDb().orm.signing_keys.create({
                id: record.id,
                kid: record.kid,
                alg: record.alg,
                publicJwk: record.publicJwk as any,
                privateKeyEnc: record.privateKeyEnc,
                status: record.status,
                rotatedAt: record.rotatedAt,
            })
            return toSigningKeyRecord(row)
        },
        async updateSigningKeyStatus(kid, status, rotatedAt) {
            await getDb().orm.signing_keys.where({ kid }).updateFirst({
                status,
                ...(rotatedAt !== undefined ? { rotatedAt } : {}),
            })
        },

        // Roles
        async listRoles(appId) {
            const rows = await getDb().orm.roles.all()
            const mapped = rows.map(toRoleRecord)
            if (appId === undefined) return mapped
            return mapped.filter((r) => r.appId === appId)
        },
        async findRoleById(id) {
            const row = await getDb().orm.roles.where({ id }).first()
            return row ? toRoleRecord(row) : null
        },
        async findRoleByScopeAndName(appId, name) {
            const rows = await getDb().orm.roles.where({ name }).all()
            const match = rows.find((r) => (r.appId ?? null) === appId)
            return match ? toRoleRecord(match) : null
        },
        async createRole(data) {
            const row = await getDb().orm.roles.create({
                id: data.id,
                appId: data.appId,
                name: data.name,
                description: data.description,
                permissions: [...data.permissions],
                updatedAt: new Date(),
            })
            return toRoleRecord(row)
        },
        async updateRole(id, data) {
            const row = await getDb().orm.roles.where({ id }).updateFirst({
                ...data,
                ...(data.permissions ? { permissions: [...data.permissions] } : {}),
            } as any)
            return row ? toRoleRecord(row) : null
        },
        async deleteRole(id) {
            const assignments = await getDb().orm.user_roles.where({ roleId: id }).all()
            for (const a of assignments) {
                await getDb().orm.user_roles.where({ id: a.id }).deleteFirst()
            }
            const deleted = await getDb().orm.roles.where({ id }).deleteFirst()
            return Boolean(deleted)
        },
        async listUserRoleAssignments(userId) {
            const rows = await getDb().orm.user_roles.where({ userId }).all()
            return rows.map(toUserRoleRecord)
        },
        async assignUserRole(userId, roleId, appId) {
            const existing = await getDb().orm.user_roles.where({ userId, roleId }).first()
            if (existing) return false
            await getDb().orm.user_roles.create({
                id: generateHexId(),
                userId,
                roleId,
                appId,
            })
            return true
        },
        async removeUserRole(userId, roleId) {
            const deleted = await getDb().orm.user_roles.where({ userId, roleId }).deleteFirst()
            return Boolean(deleted)
        },
    }
}
