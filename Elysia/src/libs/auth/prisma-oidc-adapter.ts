import { generateHexId, type RolesService } from "@namelessliberty/shared/auth"
import type {
    OAuthClientRecord,
    OAuthConsentRecord,
    OAuthRefreshTokenRecord,
    OidcStorageAdapter,
} from "@namelessliberty/shared/oidc"
import type { db as DbInstance } from "../prisma/db.ts"

type DbType = typeof DbInstance

function toClientRecord(row: any): OAuthClientRecord {
    return {
        id: row.id,
        clientId: row.clientId,
        clientSecretHash: row.clientSecretHash ?? null,
        name: row.name,
        description: row.description ?? null,
        logoUri: row.logoUri ?? null,
        redirectUris: [...(row.redirectUris ?? [])],
        postLogoutRedirectUris: [...(row.postLogoutRedirectUris ?? [])],
        grantTypes: [...(row.grantTypes ?? [])],
        allowedScopes: [...(row.allowedScopes ?? [])],
        isPublic: Boolean(row.isPublic),
        isFirstParty: Boolean(row.isFirstParty),
        ownerId: row.ownerId ?? null,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    }
}

function toConsentRecord(row: any): OAuthConsentRecord {
    return {
        id: row.id,
        userId: row.userId,
        clientId: row.clientId,
        scopes: [...(row.scopes ?? [])],
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
    }
}

function toRefreshTokenRecord(row: any): OAuthRefreshTokenRecord {
    return {
        id: row.id,
        familyId: row.familyId,
        tokenHash: row.tokenHash,
        clientId: row.clientId,
        userId: row.userId,
        scopes: [...(row.scopes ?? [])],
        sessionId: row.sessionId ?? null,
        expiresAt: row.expiresAt,
        revokedAt: row.revokedAt ?? null,
        replacedByHash: row.replacedByHash ?? null,
        createdAt: row.createdAt,
    }
}

export function createPrismaOidcAdapter(
    getDb: () => DbType,
    rolesService: RolesService,
): OidcStorageAdapter {
    return {
        async findClientByClientId(clientId) {
            const row = await getDb().orm.oauth_clients.where({ clientId }).first()
            return row ? toClientRecord(row) : null
        },
        async listClientsByOwner(ownerId) {
            const rows = await getDb().orm.oauth_clients.where({ ownerId }).all()
            return rows.map(toClientRecord)
        },
        async createClient(data) {
            const row = await getDb().orm.oauth_clients.create({
                id: data.id,
                clientId: data.clientId,
                clientSecretHash: data.clientSecretHash,
                name: data.name,
                description: data.description,
                logoUri: data.logoUri,
                redirectUris: [...data.redirectUris],
                postLogoutRedirectUris: [...data.postLogoutRedirectUris],
                grantTypes: [...data.grantTypes],
                allowedScopes: [...data.allowedScopes],
                isPublic: data.isPublic,
                isFirstParty: data.isFirstParty,
                ownerId: data.ownerId,
                updatedAt: new Date(),
            })
            return toClientRecord(row)
        },
        async updateClient(clientId, data) {
            const row = await getDb().orm.oauth_clients.where({ clientId }).updateFirst({
                ...data,
                ...(data.redirectUris ? { redirectUris: [...data.redirectUris] } : {}),
                ...(data.postLogoutRedirectUris
                    ? { postLogoutRedirectUris: [...data.postLogoutRedirectUris] }
                    : {}),
                ...(data.grantTypes ? { grantTypes: [...data.grantTypes] } : {}),
                ...(data.allowedScopes ? { allowedScopes: [...data.allowedScopes] } : {}),
            } as any)
            return row ? toClientRecord(row) : null
        },
        async deleteClient(clientId) {
            const deleted = await getDb().orm.oauth_clients.where({ clientId }).deleteFirst()
            return Boolean(deleted)
        },

        async findConsent(userId, clientId) {
            const row = await getDb().orm.oauth_consents.where({ userId, clientId }).first()
            return row ? toConsentRecord(row) : null
        },
        async upsertConsent(userId, clientId, scopes) {
            const existing = await getDb().orm.oauth_consents.where({ userId, clientId }).first()
            if (existing) {
                const merged = [...new Set([...(existing.scopes ?? []), ...scopes])]
                const updated = await getDb()
                    .orm.oauth_consents.where({ id: existing.id })
                    .updateFirst({ scopes: merged })
                return toConsentRecord(updated ?? existing)
            }
            const created = await getDb().orm.oauth_consents.create({
                id: generateHexId(),
                userId,
                clientId,
                scopes: [...new Set(scopes)],
                updatedAt: new Date(),
            })
            return toConsentRecord(created)
        },

        async createRefreshToken(data) {
            const row = await getDb().orm.oauth_refresh_tokens.create({
                id: data.id,
                familyId: data.familyId,
                tokenHash: data.tokenHash,
                clientId: data.clientId,
                userId: data.userId,
                scopes: [...data.scopes],
                sessionId: data.sessionId,
                expiresAt: data.expiresAt,
                revokedAt: data.revokedAt,
                replacedByHash: data.replacedByHash,
            })
            return toRefreshTokenRecord(row)
        },
        async findRefreshTokenByHash(tokenHash) {
            const row = await getDb().orm.oauth_refresh_tokens.where({ tokenHash }).first()
            return row ? toRefreshTokenRecord(row) : null
        },
        async revokeRefreshToken(id, revokedAt, replacedByHash) {
            await getDb().orm.oauth_refresh_tokens.where({ id }).updateFirst({
                revokedAt,
                ...(replacedByHash !== undefined ? { replacedByHash } : {}),
            })
        },
        async revokeRefreshTokenFamily(familyId, revokedAt) {
            const rows = await getDb().orm.oauth_refresh_tokens.where({ familyId }).all()
            for (const row of rows) {
                if (!row.revokedAt) {
                    await getDb().orm.oauth_refresh_tokens.where({ id: row.id }).updateFirst({
                        revokedAt,
                    })
                }
            }
        },

        async getUserClaims(userId, clientId) {
            const user = await getDb().orm.users.where({ id: userId }).first()
            if (!user || user.disabled) return null
            const access = await rolesService.getUserAccess(userId, clientId || null)
            return {
                sub: user.id,
                preferred_username: user.username,
                email: user.email,
                email_verified: Boolean(user.emailVerified),
                name: user.displayName ?? undefined,
                picture: user.avatarUrl ?? undefined,
                roles: access.roles,
                permissions: access.permissions,
                securityVersion: user.securityVersion,
            }
        },
    }
}
