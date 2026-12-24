"use client"

import * as React from "react"
import {
  AppSidebarNavigationContext,
  Button,
  IconBell,
  IconExternalLink,
  IconSettings,
  Sheet,
  SheetContent,
  SheetTitle,
  Spinner,
  useScrollSpy,
  useSidebar,
} from "@NamelessLiberty/hephaestus"
import { useEleuthiaI18n } from "./i18n"
import type { AppSidebarConfig, AppSidebarSection } from "@NamelessLiberty/hephaestus"
import { resolveBrowserUrl, useApps, useEleuthia } from "./react"
import type { RegisteredAppInfo } from "./react"
import { AppNotificationsSettings } from "./settings-notifications"
import type { AppSettingsTab } from "./settings-types"

export interface SettingsSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const SHEET_SIZE_PERCENT = "50%"

function RemoteAppSettingsFallback({ app }: { app: RegisteredAppInfo }) {
  const url = resolveBrowserUrl(app.url)
  return (
    <div className="flex flex-col items-start gap-3 rounded-2xl border border-border bg-surface/50 p-4">
      <div className="text-sm font-medium">{app.name}</div>
      <p className="text-xs text-muted-foreground">
        {app.description ?? `Open ${app.name} to configure its settings.`}
      </p>
      {url ? (
        <Button type="button" variant="outline" size="s" onClick={() => window.location.assign(url)}>
          <IconExternalLink className="size-3.5" />
          <span>Open {app.name}</span>
        </Button>
      ) : null}
    </div>
  )
}

export function SettingsSheet({ open, onOpenChange }: SettingsSheetProps) {
  const { apps, settingsLoaders } = useApps()
  const { hasRole } = useEleuthia()
  const { position } = useSidebar()
  const { t } = useEleuthiaI18n()
  const appSidebar = React.useContext(AppSidebarNavigationContext)

  const isTabVisible = React.useCallback(
    (tab: AppSettingsTab) => !tab.requiredRole || hasRole(tab.requiredRole),
    [hasRole]
  )

  const [loadedTabsByApp, setLoadedTabsByApp] = React.useState<Record<string, AppSettingsTab[]>>({})
  const [isLoadingTabs, setIsLoadingTabs] = React.useState(false)
  const [activeTabKey, setActiveTabKey] = React.useState<string>("")
  const [insetContainer, setInsetContainer] = React.useState<Element | null>(null)
  const scrollContainerRef = React.useRef<HTMLDivElement | null>(null)

  const previousConfigRef = React.useRef<AppSidebarConfig | null>(null)
  const wasOpenRef = React.useRef(false)
  const loadedKeysRef = React.useRef<Set<string>>(new Set())
  const latestSidebarConfigRef = React.useRef<AppSidebarConfig>(appSidebar?.sidebarConfig ?? [])
  const setSidebarConfigRef = React.useRef(appSidebar?.setSidebarConfig)

  if (!wasOpenRef.current && appSidebar) {
    latestSidebarConfigRef.current = appSidebar.sidebarConfig
  }
  setSidebarConfigRef.current = appSidebar?.setSidebarConfig

  React.useEffect(() => {
    if (typeof document !== "undefined") {
      setInsetContainer(document.querySelector('[data-slot="sidebar-inset"]'))
    }
  }, [open])

  // Lazy-load settings modules ONLY for registered/available apps when sheet opens
  React.useEffect(() => {
    if (!open) return
    let active = true
    const registeredIds = new Set(apps.map((a) => a.id.toLowerCase()))
    const pendingEntries = Object.entries(settingsLoaders).filter(
      ([appId]) => registeredIds.has(appId.toLowerCase()) && !loadedKeysRef.current.has(appId.toLowerCase())
    )

    if (pendingEntries.length === 0) return

    setIsLoadingTabs(true)
    Promise.all(
      pendingEntries.map(async ([appId, loader]) => {
        try {
          const mod = await loader()
          const tabs = mod.settingsTabs ?? mod.default ?? []
          return [appId.toLowerCase(), tabs] as const
        } catch {
          return [appId.toLowerCase(), [] as AppSettingsTab[]] as const
        }
      })
    )
      .then((results) => {
        if (!active) return
        setLoadedTabsByApp((prev) => {
          const next = { ...prev }
          for (const [id, tabs] of results) {
            if (tabs.length > 0) loadedKeysRef.current.add(id)
            next[id] = tabs
          }
          return next
        })
      })
      .finally(() => {
        if (active) setIsLoadingTabs(false)
      })

    return () => {
      active = false
    }
  }, [open, apps, settingsLoaders])

  const orderedApps = React.useMemo(() => {
    if (typeof window === "undefined") return apps
    const origin = window.location.origin
    const activeIdx = apps.findIndex((a) => {
      const resolved = resolveBrowserUrl(a.url) ?? a.url
      return resolved.startsWith(origin)
    })
    if (activeIdx <= 0) return apps
    const activeApp = apps[activeIdx]
    if (!activeApp) return apps
    return [activeApp, ...apps.slice(0, activeIdx), ...apps.slice(activeIdx + 1)]
  }, [apps])

  const [selectedAppKey, selectedTabId] = activeTabKey.split(":")
  const selectedApp = orderedApps.find((a) => a.id.toLowerCase() === selectedAppKey)
  const selectedTab = selectedAppKey
    ? loadedTabsByApp[selectedAppKey]?.find((t) => t.id === selectedTabId && isTabVisible(t))
    : undefined
  const ActiveComponent = selectedTab?.component

  const activeSectionIds = React.useMemo(
    () => selectedTab?.sections?.map((s) => s.id) ?? [],
    [selectedTab]
  )

  const { activeId: activeSectionId, scrollTo: scrollToSection } = useScrollSpy({
    containerRef: scrollContainerRef,
    sectionIds: activeSectionIds,
    attribute: "data-settings-section",
    enabled: open && activeSectionIds.length > 0,
  })

  const settingsSidebarConfig = React.useMemo<AppSidebarConfig>(() => {
    const sections: AppSidebarSection[] = []
    for (const app of orderedApps) {
      const appKey = app.id.toLowerCase()
      const tabs = (loadedTabsByApp[appKey] ?? []).filter(isTabVisible)
      const hasNotificationsTab = tabs.some((t) => t.id === "notifications")
      const baseItems =
        tabs.length > 0
          ? tabs.map((tab) => {
              const key = `${appKey}:${tab.id}`
              return {
                dataKey: key,
                label: tab.id === "general" ? t("settings.general") : tab.id === "notifications" ? t("settings.notifications") : tab.label,
                icon: tab.icon,
                preventRedirect: true,
                isActive: activeTabKey === key,
                onClick: () => setActiveTabKey(key),
                children: tab.sections?.map((section) => ({
                  dataKey: `${key}:${section.id}`,
                  label: section.label,
                  preventRedirect: true,
                  isActive: activeTabKey === key && activeSectionId === section.id,
                  onClick: () => {
                    if (activeTabKey !== key) {
                      setActiveTabKey(key)
                      requestAnimationFrame(() => scrollToSection(section.id))
                    } else {
                      scrollToSection(section.id)
                    }
                  },
                })),
              }
            })
          : [
              {
                dataKey: `${appKey}:general`,
                label: t("settings.general"),
                icon: <IconSettings className="size-4" />,
                preventRedirect: true,
                isActive: activeTabKey === `${appKey}:general`,
                onClick: () => setActiveTabKey(`${appKey}:general`),
              },
            ]

      const items = hasNotificationsTab
        ? baseItems
        : [
            ...baseItems,
            {
              dataKey: `${appKey}:notifications`,
              label: t("settings.notifications"),
              icon: <IconBell className="size-4" />,
              preventRedirect: true,
              isActive: activeTabKey === `${appKey}:notifications`,
              onClick: () => setActiveTabKey(`${appKey}:notifications`),
            },
          ]

      sections.push({
        dataKey: `settings-${appKey}`,
        section: app.name,
        leftIcon: {
          src: resolveBrowserUrl(app.logo) ?? "/logo.png",
          alt: app.name,
        },
        items,
      })
    }
    return sections
  }, [orderedApps, loadedTabsByApp, activeTabKey, activeSectionId, scrollToSection, isTabVisible, t])

  // Ensure an initial/visible active tab is selected when opened or when role access changes
  React.useEffect(() => {
    if (!open) return
    const allKeys = settingsSidebarConfig.flatMap((s) => s.items.map((item) => item.dataKey).filter(Boolean))
    if (activeTabKey && allKeys.includes(activeTabKey)) return
    const firstItem = settingsSidebarConfig[0]?.items[0]
    if (firstItem?.dataKey) {
      setActiveTabKey(firstItem.dataKey)
    }
  }, [open, activeTabKey, settingsSidebarConfig])

  // Swap sidebar config when opening/closing settings sheet without re-running on sidebarConfig identity changes
  React.useEffect(() => {
    const setConfig = setSidebarConfigRef.current
    if (!setConfig) return
    if (open && !wasOpenRef.current) {
      previousConfigRef.current = latestSidebarConfigRef.current
      wasOpenRef.current = true
      setConfig(settingsSidebarConfig)
      return
    }
    if (open && wasOpenRef.current) {
      setConfig(settingsSidebarConfig)
      return
    }
    if (!open && wasOpenRef.current) {
      wasOpenRef.current = false
      if (previousConfigRef.current !== null) {
        setConfig(previousConfigRef.current)
        previousConfigRef.current = null
      }
    }
  }, [open, settingsSidebarConfig])

  // Restore previous sidebar config only on true unmount
  React.useEffect(() => {
    return () => {
      if (wasOpenRef.current && setSidebarConfigRef.current && previousConfigRef.current !== null) {
        setSidebarConfigRef.current(previousConfigRef.current)
        wasOpenRef.current = false
        previousConfigRef.current = null
      }
    }
  }, [])

  const isHorizontal = position === "top" || position === "bottom"

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={position}
        size="full"
        variant="floating"
        effect="frost"
        container={insetContainer}
        style={{
          width: isHorizontal ? "calc(100% - 1rem)" : SHEET_SIZE_PERCENT,
          height: isHorizontal ? SHEET_SIZE_PERCENT : "calc(100% - 1rem)",
          maxHeight: isHorizontal ? SHEET_SIZE_PERCENT : "calc(100dvh - 1rem)",
        }}
        className="flex max-w-none! flex-col overflow-hidden"
      >
        <SheetTitle className="sr-only">
          {selectedApp ? `${selectedApp.name} Settings` : "Settings"}
        </SheetTitle>

        <div ref={scrollContainerRef} className="min-h-0 flex-1 overflow-y-auto p-5 pt-10">
          {isLoadingTabs ? (
            <div className="flex h-32 items-center justify-center">
              <Spinner />
            </div>
          ) : selectedApp && selectedTabId === "notifications" && !ActiveComponent ? (
            <AppNotificationsSettings appId={selectedApp.id.toLowerCase()} appName={selectedApp.name} />
          ) : ActiveComponent ? (
            <React.Suspense
              fallback={
                <div className="flex h-32 items-center justify-center">
                  <Spinner />
                </div>
              }
            >
              <ActiveComponent />
            </React.Suspense>
          ) : selectedApp ? (
            <RemoteAppSettingsFallback app={selectedApp} />
          ) : (
            <p className="text-sm text-muted-foreground">Select a settings tab from the sidebar.</p>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
