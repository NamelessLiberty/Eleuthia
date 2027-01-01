"use client"

import * as React from "react"
import { AlertBus, AlertBusProvider } from "@NamelessLiberty/hephaestus"
import { EleuthiaProvider, useEleuthia } from "./eleuthia-provider"
import type { AppSettingsLoader } from "./settings-types"
import { createEleuthiaTreaty } from "./treaty"

const LazyEleuthiaDevTools = React.lazy(() => import("./dev-tools").then((mod) => ({ default: mod.EleuthiaDevTools })))

function DevToolsGate({ isDev }: { isDev?: boolean }) {
  const { user, isLoading, refresh } = useEleuthia()
  if (!isDev) return null
  return (
    <React.Suspense fallback={null}>
      <LazyEleuthiaDevTools
        appState={{
          user,
          authStatus: isLoading ? "loading" : user ? "authenticated" : "unauthenticated",
          onRefreshSession: refresh,
          onRefreshUser: refresh,
        }}
      />
    </React.Suspense>
  )
}

export interface RegisteredAppInfo {
  id: string
  name: string
  description?: string
  version?: string
  gradient?: string
  logo?: string
  url: string
  lastSeenAt: string
}

export interface AppContextValue {
  apps: RegisteredAppInfo[]
  isLoading: boolean
  error: string | null
  refresh: () => Promise<void>
  settingsLoaders: Record<string, AppSettingsLoader>
}

export interface AppProviderProps {
  children: React.ReactNode
  apiBaseUrl?: string
  appId?: string
  cacheTtlMs?: number
  settingsLoaders?: Record<string, AppSettingsLoader>
  isDev?: boolean
}

const STORAGE_KEY = "eleuthia:apps:cache"
const DEFAULT_API_BASE = "/elysia"
const DEFAULT_CACHE_TTL_MS = 60_000

let memoryCache: { apps: RegisteredAppInfo[]; fetchedAt: number } | null = null

function readCachedApps(ttlMs: number): RegisteredAppInfo[] | null {
  const now = Date.now()
  if (memoryCache && now - memoryCache.fetchedAt < ttlMs) {
    return memoryCache.apps
  }
  if (typeof window === "undefined") return null
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { apps?: RegisteredAppInfo[]; fetchedAt?: number }
    if (Array.isArray(parsed.apps) && typeof parsed.fetchedAt === "number" && now - parsed.fetchedAt < ttlMs) {
      memoryCache = { apps: parsed.apps, fetchedAt: parsed.fetchedAt }
      return parsed.apps
    }
  } catch {
    // Ignore storage read errors
  }
  return null
}

function writeCachedApps(apps: RegisteredAppInfo[]): void {
  const entry = { apps, fetchedAt: Date.now() }
  memoryCache = entry
  if (typeof window === "undefined") return
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(entry))
  } catch {
    // Ignore storage write errors
  }
}

const AppContext = React.createContext<AppContextValue>({
  apps: [],
  isLoading: false,
  error: null,
  refresh: async () => {
    // Default no-op
  },
  settingsLoaders: {
    eleuthia: () => import("./settings"),
  },
})

export function AppProvider({ children, apiBaseUrl = DEFAULT_API_BASE, appId, cacheTtlMs = DEFAULT_CACHE_TTL_MS, settingsLoaders, isDev = false }: AppProviderProps) {
  const base = apiBaseUrl.replace(/\/$/, "")
  const [apps, setApps] = React.useState<RegisteredAppInfo[]>([])
  const [runtimeIsDev, setRuntimeIsDev] = React.useState<boolean>(false)
  const [isLoading, setIsLoading] = React.useState<boolean>(true)
  const [error, setError] = React.useState<string | null>(null)

  const fetchApps = React.useCallback(
    async (force = false) => {
      if (!force) {
        const cached = readCachedApps(cacheTtlMs)
        if (cached) {
          setApps(cached)
          setIsLoading(false)
          if (!isDev) {
            void (createEleuthiaTreaty(base).apps as unknown as {
              get: () => Promise<{ data: { apps: RegisteredAppInfo[]; mode?: string; isDev?: boolean } | null }>
            })
              .get()
              .then(({ data }) => {
                if (data && "isDev" in data && Boolean((data as { isDev?: boolean }).isDev)) {
                  setRuntimeIsDev(true)
                }
              })
              .catch(() => {})
          }
          return
        }
      }

      setIsLoading(true)
      setError(null)
      try {
        const api = createEleuthiaTreaty(base)
        const appsEndpoint = api.apps as unknown as {
          get: () => Promise<{ data: { apps: RegisteredAppInfo[]; mode?: string; isDev?: boolean } | null; error: { status?: unknown } | null }>
        }
        const { data, error: treatyError } = await appsEndpoint.get()
        if (treatyError) {
          throw new Error(`Failed to fetch apps (${treatyError.status})`)
        }
        const list = Array.isArray(data?.apps) ? data.apps : []
        if (data && "isDev" in data) {
          setRuntimeIsDev(Boolean((data as { isDev?: boolean }).isDev))
        }
        writeCachedApps(list)
        setApps(list)
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to fetch apps")
      } finally {
        setIsLoading(false)
      }
    },
    [base, cacheTtlMs]
  )

  React.useEffect(() => {
    void fetchApps(false)
  }, [fetchApps])

  const refresh = React.useCallback(() => fetchApps(true), [fetchApps])

  const mergedLoaders = React.useMemo<Record<string, AppSettingsLoader>>(
    () => ({
      eleuthia: () => import("./settings"),
      akaromi: () => import("./settings-akaromi").then((m) => ({ settingsTabs: m.akaromiSettingsTabs, default: m.akaromiSettingsTabs })),
      borealis: () => import("./settings-borealis").then((m) => ({ settingsTabs: m.borealisSettingsTabs, default: m.borealisSettingsTabs })),
      kiroshi: () => import("./settings-kiroshi").then((m) => ({ settingsTabs: m.kiroshiSettingsTabs, default: m.kiroshiSettingsTabs })),
      reliquary: () => import("./settings-reliquary").then((m) => ({ settingsTabs: m.reliquarySettingsTabs, default: m.reliquarySettingsTabs })),
      ...settingsLoaders,
    }),
    [settingsLoaders]
  )

  const value = React.useMemo<AppContextValue>(
    () => ({
      apps,
      isLoading,
      error,
      refresh,
      settingsLoaders: mergedLoaders,
    }),
    [apps, isLoading, error, refresh, mergedLoaders]
  )

  return (
    <AppContext.Provider value={value}>
      <AlertBusProvider>
        <EleuthiaProvider apiBaseUrl={base} appId={appId}>
          {children}
          <AlertBus position="top-right" />
          <DevToolsGate isDev={isDev || runtimeIsDev} />
        </EleuthiaProvider>
      </AlertBusProvider>
    </AppContext.Provider>
  )
}

export function useApps(): AppContextValue {
  return React.useContext(AppContext)
}

export function resolveBrowserUrl(rawUrl?: string): string | undefined {
  if (!rawUrl) return undefined
  if (typeof window === "undefined") return rawUrl
  try {
    const parsed = new URL(rawUrl)
    if (!parsed.hostname.includes(".") && window.location.protocol === "http:") {
      parsed.protocol = window.location.protocol
      parsed.hostname = window.location.hostname
      return parsed.toString()
    }
    return rawUrl
  } catch {
    return rawUrl
  }
}

export { AppMenu, type AppMenuProps } from "./app-menu"
export { EleuthiaProvider, useEleuthia, useUser, type EleuthiaContextValue, type EleuthiaProviderProps } from "./eleuthia-provider"
export { toSafeUser, type SafeUser, type SafeUserExternalLink } from "./safe-user"
export { hasPermission, hasRole, type RoleInfo, type RoleInput, type UserAccessInfo } from "./permissions"
export { AppNotificationsSettings, type AppNotificationsSettingsProps } from "./settings-notifications"
export { deleteDevicePinRecord, getDevicePinRecord, saveDevicePinRecord, unlockWithDevicePin, unwrapPqePrivateKey, type DevicePinRecord } from "./pin-crypto"
export type { NotificationBlock, NotificationPreferenceRecord, NotificationPriority, NotificationRecord } from "./notifications-types"
export { SettingsSheet, type SettingsSheetProps } from "./settings-sheet"
export { eleuthiaI18n, useEleuthiaI18n } from "./i18n"
export type { AppSettingsLoader, AppSettingsModule, AppSettingsTab } from "./settings-types"
export { UserMenu, type UserMenuProps, type UserMenuUser } from "./user-menu"
export {
  ELEUTHIA_APP_ID,
  ELEUTHIA_TARGET_APP_HEADER,
  createEleuthiaTreaty,
  extractTreatyErrorMessage,
  type CreateEleuthiaTreatyOptions,
  type EleuthiaTreatyClient,
} from "./treaty"
export {
  SESSION_EXPIRED_EVENT,
  createAuthFetch,
  fetchWithAuthRefresh,
  refreshAuthSession,
  type AuthFetchOptions,
} from "./auth-fetch"
