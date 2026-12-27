import {
    buildRbacModelSchemas,
    type PermissionDefinition,
    type RoleDefinition,
} from "@namelessliberty/shared/session"
import { PERMISSION_MANAGE_ROLES } from "@namelessliberty/shared/auth"
import { defaultsConfig } from "./config/defaults.ts"

export const ELEUTHIA_PERMISSIONS: PermissionDefinition[] = [
    {
        id: PERMISSION_MANAGE_ROLES,
        description: "List, create, update, delete, sync, and assign roles and permissions",
    },
    {
        id: "eleuthia.users.read",
        description: "Read user account records",
    },
    {
        id: "eleuthia.users.manage",
        description: "Create, update, disable, and delete user accounts",
    },
    {
        id: "eleuthia.oauth.manage",
        description: "Manage OAuth/OIDC client registrations",
    },
    {
        id: "eleuthia.email.manage",
        description: "Read, update, and test encrypted email & SMTP settings",
    },
    {
        id: "eleuthia.connections.manage",
        description: "Configure external connection provider OAuth credentials and settings",
    },
]

export const ELEUTHIA_ROLES: RoleDefinition[] = [
    {
        id: "user",
        description: "Standard authenticated user",
        permissions: [],
    },
    {
        id: "admin",
        description: "Full administrative access",
        permissions: ["*"],
    },
]

export const eleuthiaRbacModels = buildRbacModelSchemas({
    prefix: defaultsConfig.name,
    permissions: ELEUTHIA_PERMISSIONS,
    roles: ELEUTHIA_ROLES,
})
