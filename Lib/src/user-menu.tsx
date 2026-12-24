"use client"

import * as React from "react"
import {
  AppSidebarNavigationContext,
  Avatar,
  AvatarFallback,
  AvatarImage,
  Button,
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownSub,
  DropdownSubContent,
  DropdownSubTrigger,
  DropdownTrigger,
  Flag,
  HEPHAESTUS_THEMES,
  IconAdjustmentsHorizontal,
  IconBell,
  IconBookmark,
  IconCheck,
  IconLanguage,
  IconLayoutBottombar,
  IconLayoutNavbar,
  IconLayoutSidebar,
  IconLayoutSidebarRight,
  IconLogin,
  IconLogout,
  IconMoon,
  IconMoonStars,
  IconSettings,
  IconSun,
  IconUsers,
  LOCALE_GROUPS,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Spinner,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  cn,
  getLocaleFlagCode,
  normalizeLocaleCode,
  toast,
  useHephaestusI18n,
  useSidebar,
  useTheme,
} from "@NamelessLiberty/hephaestus"
import type { SidebarPosition } from "@NamelessLiberty/hephaestus"
import { useEleuthia } from "./eleuthia-provider"
import { useEleuthiaI18n } from "./i18n"
import { NotificationsPanel } from "./notifications-tab"
import { resolveBrowserUrl, useApps } from "./react"
import type { SafeUser } from "./safe-user"
import { SettingsSheet } from "./settings-sheet"
import { createEleuthiaTreaty } from "./treaty"

export type UserMenuUser = SafeUser

function getProfileNameStyle(user: SafeUser | null): React.CSSProperties | undefined {
  if (!user) return undefined
  const style: React.CSSProperties = {}
  if (user.nameFont === "mono") style.fontFamily = "monospace"
  else if (user.nameFont === "serif") style.fontFamily = "serif"
  else if (user.nameFont === "dancing") style.fontFamily = "cursive"

  if (user.nameEffect === "gradient") {
    style.backgroundImage = "linear-gradient(135deg, #2dd4bf 0%, #fde68a 50%, #fda4af 100%)"
    style.WebkitBackgroundClip = "text"
    style.backgroundClip = "text"
    style.WebkitTextFillColor = "transparent"
  } else if (user.nameEffect === "neon") {
    style.color = "#ffffff"
    style.textShadow = "0 0 4px #d946ef, 0 0 10px #d946ef"
  } else if (user.nameEffect === "prism") {
    style.backgroundImage = "linear-gradient(90deg, #a855f7, #3b82f6, #10b981, #f59e0b, #ef4444)"
    style.WebkitBackgroundClip = "text"
    style.backgroundClip = "text"
    style.WebkitTextFillColor = "transparent"
  } else if (user.nameEffect === "glitch") {
    style.color = "#ffffff"
    style.textShadow = "-1.5px 0 0 #06b6d4, 1.5px 0 0 #ef4444"
  } else if (user.accentColor) {
    style.color = user.accentColor
  }
  return style
}

export interface UserMenuProps {
  apiBaseUrl?: string
  loginHref?: string
  settingsHref?: string
  className?: string
}

const POSITIONS: readonly SidebarPosition[] = ["left", "right", "top", "bottom"]
const TOOLTIP_DELAY_MS = 150
const TAB_TRIGGER_CLASS =
  "size-8 p-0 hover:bg-surface-high hover:text-primary data-[state=active]:bg-primary-container data-[state=active]:text-primary"
const TOOLBAR_ICON_BTN_CLASS =
  "hover:text-primary"

const LazyBookmarksPanel = React.lazy(() => import("./bookmarks-panel").then((m) => ({ default: m.BookmarksPanel })))

function ThemeIcon({ theme }: { theme: string }) {
  if (theme === "light") return <IconSun className="size-3.5" />
  if (theme === "amoled") return <IconMoonStars className="size-3.5" />
  return <IconMoon className="size-3.5" />
}

function PositionIcon({ pos }: { pos: SidebarPosition }) {
  if (pos === "right") return <IconLayoutSidebarRight className="size-3.5" />
  if (pos === "top") return <IconLayoutNavbar className="size-3.5" />
  if (pos === "bottom") return <IconLayoutBottombar className="size-3.5" />
  return <IconLayoutSidebar className="size-3.5" />
}

export function UserMenu({ apiBaseUrl = "/elysia", loginHref = "/login", settingsHref: _settingsHref = "/settings", className }: UserMenuProps = {}) {
  const api = React.useMemo(() => createEleuthiaTreaty(apiBaseUrl), [apiBaseUrl])
  const { apps } = useApps()
  const { user, isLoading, setUser, unreadCount } = useEleuthia()
  const [menuOpen, setMenuOpen] = React.useState(false)
  const [settingsOpen, setSettingsOpen] = React.useState(false)
  const [activeTab, setActiveTab] = React.useState("bookmarks")
  const { state, position, isMobile } = useSidebar()
  const appSidebar = React.useContext(AppSidebarNavigationContext)
  const { theme, setTheme } = useTheme()
  const { t: th, locale: activeLocaleRaw, setLocale } = useHephaestusI18n()
  const { t } = useEleuthiaI18n()
  const currentLocale = normalizeLocaleCode(activeLocaleRaw)
  const currentFlagCode = getLocaleFlagCode(currentLocale)

  const eleuthiaBaseUrl = React.useMemo(() => {
    const eleuthiaApp = apps.find((a) => a.id.toLowerCase() === "eleuthia")
    const resolved = resolveBrowserUrl(eleuthiaApp?.url)
    return resolved ? resolved.replace(/\/$/, "") : undefined
  }, [apps])

  const resolvedLoginHref = React.useMemo(() => {
    if (loginHref.startsWith("http") || !eleuthiaBaseUrl) return loginHref
    return `${eleuthiaBaseUrl}${loginHref.startsWith("/") ? "" : "/"}${loginHref}`
  }, [loginHref, eleuthiaBaseUrl])

  const handleLogout = async () => {
    try {
      await api.eleuthia.auth.logout.post()
      setUser(null)
      setMenuOpen(false)
      toast.success(t("userMenu.signedOut"))
      window.location.assign(resolvedLoginHref)
    } catch {
      toast.error(t("userMenu.signOutFailed"))
    }
  }

  const isHorizontal = position === "top" || position === "bottom"
  const isCollapsed = state === "collapsed" && !isMobile && !isHorizontal
  const popoverSide = position === "top" ? "bottom" : position === "bottom" ? "top" : position === "right" ? "left" : "right"

  if (isLoading) {
    return <div className={cn("h-12 w-full animate-pulse rounded-xl bg-surface/50", className)} />
  }

  if (!user) {
    return (
      <>
        <Button type="button" variant="outline" className={cn("w-full", isCollapsed && "px-0", className)} onClick={() => window.location.assign(resolvedLoginHref)}>
          <IconLogin className="size-4" />
          {!isCollapsed ? <span>{t("userMenu.signIn")}</span> : null}
        </Button>
        <SettingsSheet open={settingsOpen} onOpenChange={setSettingsOpen} />
      </>
    )
  }

  const displayName = user.displayName || user.username
  const initial = (displayName[0] ?? "U").toUpperCase()
  const nameStyle = getProfileNameStyle(user)
  const avatarSrc = resolveBrowserUrl(user.avatarUrl ?? undefined)
  const avatarFrameSrc = resolveBrowserUrl(user.avatarFrame ?? undefined)
  const nameplateSrc = resolveBrowserUrl(user.nameplate ?? undefined)
  const subtitle = user.status || (user.pronouns ? `@${user.username} · ${user.pronouns}` : `@${user.username}`)

  return (
    <>
      <Popover open={menuOpen} onOpenChange={setMenuOpen}>
        <PopoverTrigger
          variant="ghost"
          className={cn(
            "relative h-12 w-full min-w-0 cursor-pointer overflow-hidden rounded-xl border border-border bg-surface/80 p-0 hover:bg-surface focus-visible:ring-0",
            isCollapsed && "mx-auto size-10",
            className
          )}
        >
          {nameplateSrc ? (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-35"
              style={{ backgroundImage: `url(${nameplateSrc})` }}
            />
          ) : null}
          <div className={cn("relative z-10 flex h-full w-full items-center gap-2.5 px-2.5 text-start", isCollapsed && "justify-center px-0")}>
            <div className="relative shrink-0">
              <Avatar size="s">
                {avatarSrc ? <AvatarImage src={avatarSrc} alt={displayName} /> : null}
                <AvatarFallback className="text-xs font-bold">{initial}</AvatarFallback>
              </Avatar>
              {avatarFrameSrc ? (
                <img src={avatarFrameSrc} alt="" className="pointer-events-none absolute inset-0 size-full scale-[1.22] object-contain" />
              ) : null}
            </div>
            {!isCollapsed ? (
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-semibold leading-tight text-primary" style={nameStyle}>
                  {displayName}
                </span>
                <span className="truncate text-[11px] text-muted-foreground">{subtitle}</span>
              </div>
            ) : null}
          </div>
        </PopoverTrigger>

        <PopoverContent
          side={popoverSide}
          align="end"
          offset={8}
          style={{
            width: "min(540px, calc(100vw - 32px))",
            maxWidth: "calc(100vw - 32px)",
            height: "min(475px, calc(100vh - 32px))",
            maxHeight: "calc(100vh - 32px)",
          }}
          className="z-[70]! gap-2.5 overflow-hidden p-3"
        >
          <Tabs value={activeTab} onValueChange={setActiveTab} className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden">
            <div className="flex shrink-0 items-center justify-between gap-2 rounded-2xl border border-border bg-surface/50 px-3 py-2 shadow-xs">
              <div className="flex min-w-0 max-w-[220px] flex-1 items-center gap-2">
                <div className="relative shrink-0">
                  <Avatar size="s">
                    {avatarSrc ? <AvatarImage src={avatarSrc} alt={displayName} /> : null}
                    <AvatarFallback className="text-xs font-bold">{initial}</AvatarFallback>
                  </Avatar>
                  {avatarFrameSrc ? (
                    <img src={avatarFrameSrc} alt="" className="pointer-events-none absolute inset-0 size-full scale-[1.22] object-contain" />
                  ) : null}
                </div>
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-semibold leading-tight text-primary" style={nameStyle}>
                    {displayName}
                  </span>
                  <span className="truncate text-[11px] text-muted-foreground">{subtitle}</span>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <TabsList variant="pill" className="gap-1 bg-transparent p-0">
                  <Tooltip delayDuration={TOOLTIP_DELAY_MS}>
                    <TooltipTrigger>
                      <TabsTrigger value="bookmarks" className={TAB_TRIGGER_CLASS} aria-label={t("userMenu.bookmarks")}>
                        <IconBookmark className="size-4" />
                      </TabsTrigger>
                    </TooltipTrigger>
                    <TooltipContent>{t("userMenu.bookmarks")}</TooltipContent>
                  </Tooltip>

                  <Tooltip delayDuration={TOOLTIP_DELAY_MS}>
                    <TooltipTrigger>
                      <TabsTrigger value="notifications" className={TAB_TRIGGER_CLASS} aria-label={t("userMenu.notifications")}>
                        <IconBell className="size-4" />
                        {unreadCount > 0 ? (
                          <span className="absolute -end-0.5 -top-0.5 flex size-3.5 items-center justify-center rounded-full bg-primary text-[9px] font-bold text-primary-foreground">
                            {unreadCount > 9 ? "9+" : unreadCount}
                          </span>
                        ) : null}
                      </TabsTrigger>
                    </TooltipTrigger>
                    <TooltipContent>{t("userMenu.notifications")}</TooltipContent>
                  </Tooltip>

                  <Tooltip delayDuration={TOOLTIP_DELAY_MS}>
                    <TooltipTrigger>
                      <TabsTrigger value="friends" className={TAB_TRIGGER_CLASS} aria-label={t("userMenu.friends")}>
                        <IconUsers className="size-4" />
                      </TabsTrigger>
                    </TooltipTrigger>
                    <TooltipContent>{t("userMenu.friends")}</TooltipContent>
                  </Tooltip>
                </TabsList>

                <div className="mx-0.5 h-5 w-px shrink-0 bg-border/60" />

                <Dropdown>
                  <Tooltip delayDuration={TOOLTIP_DELAY_MS}>
                    <TooltipTrigger>
                      <DropdownTrigger variant="ghost" size="m" iconOnly className={TOOLBAR_ICON_BTN_CLASS} aria-label={t("userMenu.preferences")}>
                        <IconAdjustmentsHorizontal className="size-4" />
                      </DropdownTrigger>
                    </TooltipTrigger>
                    <TooltipContent>{t("userMenu.preferences")}</TooltipContent>
                  </Tooltip>

                  <DropdownContent side="bottom" align="end" offset={6} className="z-[80]! min-w-52">
                    <DropdownSub>
                      <DropdownSubTrigger className="justify-between text-xs">
                        <span className="flex items-center gap-2">
                          <ThemeIcon theme={theme ?? "amoled"} />
                          <span>{t("userMenu.theme")}</span>
                        </span>
                        <span className="me-1 text-[10px] uppercase text-muted-foreground">{theme ?? "amoled"}</span>
                      </DropdownSubTrigger>
                      <DropdownSubContent className="z-[90]! min-w-36">
                        {HEPHAESTUS_THEMES.map((tName: (typeof HEPHAESTUS_THEMES)[number]) => {
                          const isCurrent = theme === tName
                          return (
                            <DropdownItem
                              key={tName}
                              onClick={() => setTheme(tName)}
                              className={cn("justify-between text-xs", isCurrent && "font-semibold text-primary")}
                            >
                              <span className="flex items-center gap-2">
                                <ThemeIcon theme={tName} />
                                <span className="capitalize">{tName}</span>
                              </span>
                              {isCurrent ? <IconCheck className="size-3.5" /> : null}
                            </DropdownItem>
                          )
                        })}
                      </DropdownSubContent>
                    </DropdownSub>

                    <DropdownSub>
                      <DropdownSubTrigger className="justify-between text-xs">
                        <span className="flex items-center gap-2">
                          <IconLanguage className="size-3.5" />
                          <span>{th("languageSelector.language")}</span>
                        </span>
                        <span className="me-1 inline-flex items-center gap-1.5 text-[10px] uppercase text-muted-foreground">
                          <Flag code={currentFlagCode} type="rectangle" size="xs" decorative />
                          <span>{currentLocale}</span>
                        </span>
                      </DropdownSubTrigger>
                      <DropdownSubContent className="z-[90]! scrollbar scrollbar-thin max-h-72 min-w-48 overflow-y-auto">
                        {LOCALE_GROUPS.map((group) => {
                          const isGroupActive = group.variants.some((v) => v.code === currentLocale)

                          if (group.variants.length > 1) {
                            return (
                              <DropdownSub key={group.id}>
                                <DropdownSubTrigger
                                  className={cn(
                                    "justify-between text-xs",
                                    isGroupActive && "font-semibold text-primary"
                                  )}
                                >
                                  <span className="flex min-w-0 items-center gap-2">
                                    <Flag code={group.flagCode} type="rectangle" size="xs" decorative />
                                    <span className="truncate">{group.nativeLabel}</span>
                                  </span>
                                </DropdownSubTrigger>
                                <DropdownSubContent className="z-[95]! min-w-44">
                                  {group.variants.map((variant) => {
                                    const isCurrent = variant.code === currentLocale
                                    return (
                                      <DropdownItem
                                        key={variant.code}
                                        onClick={() => setLocale(variant.code)}
                                        className={cn(
                                          "justify-between text-xs",
                                          isCurrent && "font-semibold text-primary"
                                        )}
                                      >
                                        <span className="flex min-w-0 items-center gap-2">
                                          <Flag code={variant.flagCode} type="rectangle" size="xs" decorative />
                                          <span className="truncate">{variant.label}</span>
                                        </span>
                                        {isCurrent ? <IconCheck className="size-3.5" /> : null}
                                      </DropdownItem>
                                    )
                                  })}
                                </DropdownSubContent>
                              </DropdownSub>
                            )
                          }

                          const singleCode = group.defaultLocale
                          const isCurrent = currentLocale === singleCode
                          return (
                            <DropdownItem
                              key={group.id}
                              onClick={() => setLocale(singleCode)}
                              className={cn(
                                "justify-between text-xs",
                                isCurrent && "font-semibold text-primary"
                              )}
                            >
                              <span className="flex min-w-0 items-center gap-2">
                                <Flag code={group.flagCode} type="rectangle" size="xs" decorative />
                                <span className="truncate">{group.nativeLabel}</span>
                              </span>
                              {isCurrent ? <IconCheck className="size-3.5" /> : null}
                            </DropdownItem>
                          )
                        })}
                      </DropdownSubContent>
                    </DropdownSub>

                    {appSidebar ? (
                      <DropdownSub>
                        <DropdownSubTrigger className="justify-between text-xs">
                          <span className="flex items-center gap-2">
                            <PositionIcon pos={appSidebar.position} />
                            <span>{t("userMenu.sidebarPosition")}</span>
                          </span>
                          <span className="me-1 text-[10px] capitalize text-muted-foreground">{t(`userMenu.positions.${appSidebar.position}`)}</span>
                        </DropdownSubTrigger>
                        <DropdownSubContent className="z-[90]! min-w-36">
                          {POSITIONS.map((pos) => (
                            <DropdownItem
                              key={pos}
                              onClick={() => appSidebar.setPosition(pos)}
                              className={cn("justify-between text-xs", appSidebar.position === pos && "font-semibold text-primary")}
                            >
                              <span className="flex items-center gap-2">
                                <PositionIcon pos={pos} />
                                <span>{t(`userMenu.positions.${pos}`)}</span>
                              </span>
                              {appSidebar.position === pos ? <IconCheck className="size-3.5" /> : null}
                            </DropdownItem>
                          ))}
                        </DropdownSubContent>
                      </DropdownSub>
                    ) : null}
                  </DropdownContent>
                </Dropdown>

                <Tooltip delayDuration={TOOLTIP_DELAY_MS}>
                  <TooltipTrigger>
                    <Button
                      type="button"
                      variant="ghost"
                      size="m"
                      iconOnly
                      className={TOOLBAR_ICON_BTN_CLASS}
                      aria-label={t("userMenu.settings")}
                      onClick={() => {
                        setMenuOpen(false)
                        setSettingsOpen(true)
                      }}
                    >
                      <IconSettings className="size-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{t("userMenu.settings")}</TooltipContent>
                </Tooltip>

                <Tooltip delayDuration={TOOLTIP_DELAY_MS}>
                  <TooltipTrigger>
                    <Button
                      type="button"
                      variant="ghost"
                      size="m"
                      iconOnly
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                      aria-label={t("userMenu.signOut")}
                      onClick={() => void handleLogout()}
                    >
                      <IconLogout className="size-4" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{t("userMenu.signOut")}</TooltipContent>
                </Tooltip>
              </div>
            </div>

            <TabsContent value="bookmarks" className="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden">
              <React.Suspense
                fallback={
                  <div className="flex flex-1 items-center justify-center rounded-2xl border border-border bg-surface/50 p-6">
                    <Spinner />
                  </div>
                }
              >
                <LazyBookmarksPanel
                  apiBaseUrl={apiBaseUrl}
                  isAuthenticated={Boolean(user)}
                  loginHref={resolvedLoginHref}
                  onNavigate={() => setMenuOpen(false)}
                />
              </React.Suspense>
            </TabsContent>

            <TabsContent value="notifications" className="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden">
              <NotificationsPanel apiBaseUrl={apiBaseUrl} onNavigate={() => setMenuOpen(false)} />
            </TabsContent>

            <TabsContent value="friends" className="mt-0 flex min-h-0 flex-1 flex-col overflow-hidden">
              <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-2xl border border-border bg-surface/50 p-6 text-muted-foreground">
                <IconUsers className="size-6 opacity-60" />
                <p className="text-xs font-medium">{t("userMenu.noFriends")}</p>
              </div>
            </TabsContent>
          </Tabs>
        </PopoverContent>
      </Popover>
      <SettingsSheet open={settingsOpen} onOpenChange={setSettingsOpen} />
    </>
  )
}
