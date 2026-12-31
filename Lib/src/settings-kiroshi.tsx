"use client"

import * as React from "react"
import { IconAdjustments, IconBell, IconSettings } from "@NamelessLiberty/hephaestus"
import { AppNotificationsSettings } from "./settings-notifications"
import type { AppSettingsTab } from "./settings-types"

const LazyGeneral = React.lazy(() => import("./settings-kiroshi-general").then((m) => ({ default: m.KiroshiGeneralRemote })))
const LazyDefaults = React.lazy(() => import("./settings-kiroshi-defaults").then((m) => ({ default: m.KiroshiDefaultsRemote })))
const LazyNotifications = React.lazy(() =>
  Promise.resolve({
    default: () => <AppNotificationsSettings appId="kiroshi" appName="Kiroshi" />,
  }),
)

export const kiroshiSettingsTabs: AppSettingsTab[] = [
  {
    id: "general",
    label: "General",
    icon: <IconSettings className="size-4" aria-hidden="true" />,
    component: LazyGeneral,
  },
  {
    id: "defaults",
    label: "Search Defaults",
    icon: <IconAdjustments className="size-4" aria-hidden="true" />,
    component: LazyDefaults,
  },
  {
    id: "notifications",
    label: "Notifications",
    icon: <IconBell className="size-4" aria-hidden="true" />,
    component: LazyNotifications,
  },
]

export default kiroshiSettingsTabs
