"use client"

import * as React from "react"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  IconBell,
  IconKey,
  IconLink,
  IconLock,
  IconShield,
  IconUser,
} from "@NamelessLiberty/hephaestus"
import { EleuthiaAdminConnectionsSettings } from "./settings-admin"
import { EleuthiaAdminEmailSettings } from "./settings-email"
import { EleuthiaApiKeysSettings } from "./settings-apikeys"
import { EleuthiaConnectionsSettings } from "./settings-connections"
import { AppNotificationsSettings } from "./settings-notifications"
import { EleuthiaProfileSettings } from "./settings-profile"
import { EleuthiaAdminRolesSettings } from "./settings-roles"
import { EleuthiaSecuritySettings } from "./settings-security"
import type { AppSettingsTab } from "./settings-types"

function EleuthiaPrivacySettings() {
  return (
    <Card effect="frost">
      <CardHeader>
        <CardTitle>Privacy</CardTitle>
        <CardDescription>Control visibility and data privacy preferences.</CardDescription>
      </CardHeader>
      <CardContent className="text-muted-foreground">
        Privacy settings will appear here.
      </CardContent>
    </Card>
  )
}

export const settingsTabs: AppSettingsTab[] = [
  {
    id: "profile",
    label: "Profile",
    icon: <IconUser className="size-4" />,
    sections: [
      { id: "identity", label: "Identity" },
      { id: "name-styling", label: "Name styling" },
      { id: "images", label: "Images" },
      { id: "personal-links", label: "Personal & Links" },
    ],
    component: EleuthiaProfileSettings,
  },
  {
    id: "security",
    label: "Security",
    icon: <IconShield className="size-4" />,
    sections: [
      { id: "password", label: "Password" },
      { id: "passkeys", label: "Passkeys" },
      { id: "two-factor", label: "Two-Factor" },
      { id: "quick-connect", label: "Quick Connect" },
      { id: "sessions", label: "Sessions" },
    ],
    component: EleuthiaSecuritySettings,
  },
  {
    id: "privacy",
    label: "Privacy",
    icon: <IconLock className="size-4" />,
    component: EleuthiaPrivacySettings,
  },
  {
    id: "api-keys",
    label: "API Keys",
    icon: <IconKey className="size-4" />,
    component: EleuthiaApiKeysSettings,
  },
  {
    id: "connections",
    label: "Connections",
    icon: <IconLink className="size-4" />,
    component: EleuthiaConnectionsSettings,
  },
  {
    id: "notifications",
    label: "Notifications",
    icon: <IconBell className="size-4" />,
    component: () => <AppNotificationsSettings appId="eleuthia" appName="Eleuthia" />,
  },
  {
    id: "admin-eleuthia",
    label: "Admin Eleuthia",
    icon: <IconShield className="size-4" />,
    requiredRole: "admin",
    sections: [
      { id: "connection-providers", label: "Connection Providers" },
      { id: "emails", label: "Emails" },
      { id: "roles-permissions", label: "Roles & Permissions" },
    ],
    component: () => (
      <div className="flex flex-col gap-4">
        <div id="connection-providers" data-settings-section="connection-providers">
          <EleuthiaAdminConnectionsSettings />
        </div>
        <div id="emails" data-settings-section="emails">
          <EleuthiaAdminEmailSettings />
        </div>
        <EleuthiaAdminRolesSettings />
      </div>
    ),
  },
]

export default settingsTabs
