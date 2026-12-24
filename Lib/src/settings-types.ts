import type * as React from "react"

export interface AppSettingsSection {
  id: string
  label: string
}

export interface AppSettingsTab {
  id: string
  label: string
  icon?: React.ReactNode
  sections?: AppSettingsSection[]
  requiredRole?: string
  component: React.ComponentType
}

export interface AppSettingsModule {
  default?: AppSettingsTab[]
  settingsTabs?: AppSettingsTab[]
}

export type AppSettingsLoader = () => Promise<AppSettingsModule>
