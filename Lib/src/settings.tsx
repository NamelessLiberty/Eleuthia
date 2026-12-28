"use client"

import * as React from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle, IconBell, IconKey, IconLink, IconLock, IconShield, IconUser } from "@NamelessLiberty/hephaestus"
import type { AppSettingsTab } from "./settings-types"

const LazyEleuthiaProfileSettings = React.lazy(() =>
  import("./settings-profile").then((m) => ({ default: m.EleuthiaProfileSettings })),
)
const LazyEleuthiaSecuritySettings = React.lazy(() =>
  import("./settings-security").then((m) => ({ default: m.EleuthiaSecuritySettings })),
)
const LazyEleuthiaApiKeysSettings = React.lazy(() =>
  import("./settings-apikeys").then((m) => ({ default: m.EleuthiaApiKeysSettings })),
)
const LazyEleuthiaConnectionsSettings = React.lazy(() =>
  import("./settings-connections").then((m) => ({ default: m.EleuthiaConnectionsSettings })),
)
const LazyEleuthiaNotificationsSettings = React.lazy(() =>
  import("./settings-notifications").then((m) => ({
    default: function EleuthiaNotificationsTab() {
      return <m.AppNotificationsSettings appId="eleuthia" appName="Eleuthia" />
    },
  })),
)
const LazyEleuthiaAdminConnectionsSettings = React.lazy(() =>
  import("./settings-admin").then((m) => ({ default: m.EleuthiaAdminConnectionsSettings })),
)
const LazyEleuthiaAdminEmailSettings = React.lazy(() =>
  import("./settings-email").then((m) => ({ default: m.EleuthiaAdminEmailSettings })),
)
const LazyEleuthiaAdminRolesSettings = React.lazy(() =>
  import("./settings-roles").then((m) => ({ default: m.EleuthiaAdminRolesSettings })),
)

function EleuthiaPrivacySettings() {
  return (
    <Card effect="frost">
      <CardHeader>
        <CardTitle>Privacy</CardTitle>
        <CardDescription>Control visibility and data privacy preferences.</CardDescription>
      </CardHeader>
      <CardContent className="text-muted-foreground">Privacy settings will appear here.</CardContent>
    </Card>
  )
}

function EleuthiaAdminSettings() {
  return (
    <div className="gap-4 flex flex-col">
      <div id="connection-providers" data-settings-section="connection-providers">
        <LazyEleuthiaAdminConnectionsSettings />
      </div>
      <div id="emails" data-settings-section="emails">
        <LazyEleuthiaAdminEmailSettings />
      </div>
      <LazyEleuthiaAdminRolesSettings />
    </div>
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
    component: LazyEleuthiaProfileSettings,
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
    component: LazyEleuthiaSecuritySettings,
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
    component: LazyEleuthiaApiKeysSettings,
  },
  {
    id: "connections",
    label: "Connections",
    icon: <IconLink className="size-4" />,
    component: LazyEleuthiaConnectionsSettings,
  },
  {
    id: "notifications",
    label: "Notifications",
    icon: <IconBell className="size-4" />,
    component: LazyEleuthiaNotificationsSettings,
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
    component: EleuthiaAdminSettings,
  },
]

export default settingsTabs
