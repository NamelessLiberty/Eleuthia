"use client"

import * as React from "react"
import { useEleuthia } from "@NamelessLiberty/eleuthia-lib/react"
import { AppSidebarProvider } from "@NamelessLiberty/hephaestus"
import { filterSidebarConfig, sidebarConfig } from "../config/sidebar"

export function EleuthiaSidebarShell({ children }: { children: React.ReactNode }) {
  const { roles } = useEleuthia()
  const visibleConfig = React.useMemo(() => filterSidebarConfig(sidebarConfig, roles), [roles])

  return <AppSidebarProvider initialConfig={visibleConfig}>{children}</AppSidebarProvider>
}
