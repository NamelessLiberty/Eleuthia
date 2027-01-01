"use client"

import * as React from "react"
import { IconActivity, IconBell, IconDatabase, IconSettings } from "@NamelessLiberty/hephaestus"
import { AppNotificationsSettings } from "./settings-notifications"
import type { AppSettingsTab } from "./settings-types"

const LazyGeneral = React.lazy(() =>
  import("./settings-borealis-general").then((m) => ({ default: m.BorealisGeneralRemote })),
)
const LazyProviders = React.lazy(() =>
  import("./settings-borealis-providers").then((m) => ({ default: m.BorealisProvidersRemote })),
)
const LazyWorkers = React.lazy(() =>
  import("./settings-borealis-workers").then((m) => ({ default: m.BorealisWorkersRemote })),
)
const LazyNotifications = React.lazy(() =>
  Promise.resolve({
    default: () => <AppNotificationsSettings appId="borealis" appName="Borealis" />,
  }),
)

export const borealisSettingsTabs: AppSettingsTab[] = [
  {
    id: "general",
    label: "General",
    icon: <IconSettings className="size-4" aria-hidden="true" />,
    component: LazyGeneral,
  },
  {
    id: "providers",
    label: "Data Sources",
    icon: <IconDatabase className="size-4" aria-hidden="true" />,
    requiredRole: "admin",
    component: LazyProviders,
  },
  {
    id: "workers",
    label: "Sync & Queues",
    icon: <IconActivity className="size-4" aria-hidden="true" />,
    requiredRole: "admin",
    component: LazyWorkers,
  },
  {
    id: "notifications",
    label: "Notifications",
    icon: <IconBell className="size-4" aria-hidden="true" />,
    component: LazyNotifications,
  },
]

export default borealisSettingsTabs
