"use client"

import * as React from "react"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  IconKey,
  IconLink,
  IconLock,
  IconShield,
  IconUser,
} from "@NamelessLiberty/hephaestus"
import { EleuthiaApiKeysSettings } from "./settings-apikeys"
import { EleuthiaProfileSettings } from "./settings-profile"
import { EleuthiaSecuritySettings } from "./settings-security"
import type { AppSettingsTab } from "./settings-types"

function EleuthiaPrivacySettings() {
  return (
    <Card effect="frost">
      <CardHeader>
        <CardTitle>Privacy</CardTitle>
        <CardDescription>Control visibility and data privacy preferences.</CardDescription>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        Privacy settings will appear here.
      </CardContent>
    </Card>
  )
}

function EleuthiaConnectionsSettings() {
  return (
    <Card effect="frost">
      <CardHeader>
        <CardTitle>Connections</CardTitle>
        <CardDescription>Manage linked external accounts and OAuth connections.</CardDescription>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">
        Connections will appear here.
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
]

export default settingsTabs
