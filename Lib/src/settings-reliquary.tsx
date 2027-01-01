"use client"

import * as React from "react"
import { IconBell, IconLock, IconSettings } from "@NamelessLiberty/hephaestus"
import { AppNotificationsSettings } from "./settings-notifications"
import type { AppSettingsTab } from "./settings-types"

const LazyGeneral = React.lazy(() =>
  import("./settings-reliquary-general").then((m) => ({ default: m.ReliquaryGeneralRemote })),
)
const LazyLocks = React.lazy(() =>
  import("./settings-reliquary-locks").then((m) => ({ default: m.ReliquaryLocksRemote })),
)
const LazyNotifications = React.lazy(() =>
  Promise.resolve({
    default: () => <AppNotificationsSettings appId="reliquary" appName="Reliquary" />,
  }),
)

export const reliquarySettingsTabs: AppSettingsTab[] = [
  {
    id: "general",
    label: "Editor & Defaults",
    icon: <IconSettings className="size-4" aria-hidden="true" />,
    component: LazyGeneral,
  },
  {
    id: "locks",
    label: "Active Locks",
    icon: <IconLock className="size-4" aria-hidden="true" />,
    component: LazyLocks,
  },
  {
    id: "notifications",
    label: "Notifications",
    icon: <IconBell className="size-4" aria-hidden="true" />,
    component: LazyNotifications,
  },
]

export default reliquarySettingsTabs
