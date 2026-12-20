"use client"

import * as React from "react"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Button,
  ColorSelector,
  Dropdown,
  DropdownCheckboxItem,
  DropdownContent,
  DropdownItem,
  DropdownSeparator,
  DropdownSub,
  DropdownSubContent,
  DropdownSubTrigger,
  DropdownTrigger,
  IconBookmark,
  IconCheck,
  IconEdit,
  IconFilter,
  IconFolder,
  IconLogin,
  IconPin,
  IconPinFilled,
  IconPlus,
  IconSelector,
  IconTrash,
  IconX,
  Input,
  LazyIcon,
  Popover,
  PopoverContent,
  PopoverTrigger,
  ScrollContainer,
  Spinner,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  cn,
  resolveColorValue,
  toast,
} from "@NamelessLiberty/hephaestus"
import { resolveBrowserUrl, useApps } from "./react"
import type { RegisteredAppInfo } from "./react"
import { createEleuthiaTreaty } from "./treaty"

export interface BookmarkItem {
  id: string
  userId: string
  title: string
  url: string
  icon: string | null
  color: string | null
  pinned: boolean
  appId: string | null
  group: string | null
  order: number
  createdAt: string
  updatedAt: string
}

export interface BookmarksPanelProps {
  apiBaseUrl: string
  isAuthenticated: boolean
  loginHref: string
  onNavigate?: () => void
}

const TOOLTIP_DELAY_MS = 150
const BOOKMARK_GRID_LIMIT = 4

let cachedBookmarks: BookmarkItem[] | null = null
let cachedGroups: string[] | null = null

function renderBookmarkVisual(
  icon: string | null | undefined,
  apps: RegisteredAppInfo[],
  className = "size-4",
  style?: React.CSSProperties
): React.ReactNode {
  if (icon?.startsWith("app:")) {
    const appId = icon.slice(4).toLowerCase()
    const matched = apps.find((a) => a.id.toLowerCase() === appId)
    if (matched) {
      return (
        <Avatar size="xs" className={cn(className, "rounded-(--radius-xs)")}>
          <AvatarImage src={resolveBrowserUrl(matched.logo) ?? "/logo.png"} alt={matched.name} />
          <AvatarFallback className="text-[9px] font-bold">{(matched.name[0] ?? "N").toUpperCase()}</AvatarFallback>
        </Avatar>
      )
    }
  }
  const iconName = icon && !icon.startsWith("app:") ? icon : "bookmark"
  return <LazyIcon name={iconName} className={className} style={style} />
}

function isBookmarkActive(bookmarkUrl: string): boolean {
  if (typeof window === "undefined" || !bookmarkUrl) return false
  if (window.location.href === bookmarkUrl) return true
  const path = `${window.location.pathname}${window.location.search}${window.location.hash}`
  return path === bookmarkUrl || window.location.pathname === bookmarkUrl
}

export function BookmarksPanel({ apiBaseUrl, isAuthenticated, loginHref, onNavigate }: BookmarksPanelProps) {
  const api = React.useMemo(() => createEleuthiaTreaty(apiBaseUrl), [apiBaseUrl])
  const { apps } = useApps()

  const [bookmarks, setBookmarks] = React.useState<BookmarkItem[]>(() => cachedBookmarks ?? [])
  const [serverGroups, setServerGroups] = React.useState<string[]>(() => cachedGroups ?? [])
  const [loading, setLoading] = React.useState(isAuthenticated && cachedBookmarks === null)
  const [searchQuery, setSearchQuery] = React.useState("")
  const [filterAppIds, setFilterAppIds] = React.useState<string[]>([])
  const [filterGroups, setFilterGroups] = React.useState<string[]>([])

  const [formOpen, setFormOpen] = React.useState(false)
  const [editingBookmark, setEditingBookmark] = React.useState<BookmarkItem | null>(null)
  const [bmTitle, setBmTitle] = React.useState("")
  const [bmUrl, setBmUrl] = React.useState("")
  const [bmIcon, setBmIcon] = React.useState("bookmark")
  const [bmColor, setBmColor] = React.useState("")
  const [bmPinned, setBmPinned] = React.useState(false)
  const [bmAppId, setBmAppId] = React.useState("")
  const [bmGroup, setBmGroup] = React.useState("")
  const [bmCreatingGroup, setBmCreatingGroup] = React.useState(false)
  const [bmError, setBmError] = React.useState<string | null>(null)
  const [bmSubmitting, setBmSubmitting] = React.useState(false)
  const [bmDeleting, setBmDeleting] = React.useState(false)

  const fetchBookmarks = React.useCallback(
    async (force = false) => {
      if (!isAuthenticated) {
        cachedBookmarks = null
        cachedGroups = null
        setBookmarks([])
        setServerGroups([])
        setLoading(false)
        return
      }
      if (!force && cachedBookmarks !== null) {
        setBookmarks(cachedBookmarks)
        setServerGroups(cachedGroups ?? [])
        setLoading(false)
        return
      }
      setLoading(true)
      try {
        const { data, error } = await api.eleuthia.bookmarks.get({ query: {} })
        if (!error && data?.bookmarks) {
          cachedBookmarks = data.bookmarks
          cachedGroups = data.groups ?? []
          setBookmarks(data.bookmarks)
          setServerGroups(data.groups ?? [])
        }
      } catch {
        // Ignore transient errors
      } finally {
        setLoading(false)
      }
    },
    [api, isAuthenticated]
  )

  React.useEffect(() => {
    void fetchBookmarks(false)
  }, [fetchBookmarks])

  const existingGroups = React.useMemo(() => {
    const set = new Set<string>(serverGroups)
    for (const bm of bookmarks) {
      if (bm.group?.trim()) set.add(bm.group.trim())
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [bookmarks, serverGroups])

  const filteredBookmarks = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return bookmarks.filter((bm) => {
      if (q && !bm.title.toLowerCase().includes(q) && !bm.url.toLowerCase().includes(q)) return false
      if (filterAppIds.length > 0 && (!bm.appId || !filterAppIds.includes(bm.appId))) return false
      if (filterGroups.length > 0) {
        const grp = bm.group?.trim() ?? ""
        const matchesUngrouped = filterGroups.includes("ungrouped") && !grp
        const matchesGroup = grp.length > 0 && filterGroups.some((g) => g.toLowerCase() === grp.toLowerCase())
        if (!matchesUngrouped && !matchesGroup) return false
      }
      return true
    })
  }, [bookmarks, searchQuery, filterAppIds, filterGroups])

  const pinnedBookmarks = React.useMemo(() => filteredBookmarks.filter((b) => b.pinned), [filteredBookmarks])
  const otherBookmarks = React.useMemo(() => filteredBookmarks.filter((b) => !b.pinned), [filteredBookmarks])

  const openAddForm = () => {
    const currentOrigin = typeof window !== "undefined" ? window.location.origin : ""
    const currentApp = apps.find((a) => (resolveBrowserUrl(a.url) ?? a.url).startsWith(currentOrigin))
    setEditingBookmark(null)
    setBmTitle(typeof document !== "undefined" ? document.title : "")
    setBmUrl(typeof window !== "undefined" ? window.location.href : "/")
    setBmIcon(currentApp ? `app:${currentApp.id}` : "bookmark")
    setBmColor("")
    setBmPinned(false)
    setBmAppId(currentApp?.id ?? "")
    setBmGroup("")
    setBmCreatingGroup(false)
    setBmError(null)
    setFormOpen(true)
  }

  const openEditForm = (bm: BookmarkItem) => {
    setEditingBookmark(bm)
    setBmTitle(bm.title)
    setBmUrl(bm.url)
    setBmIcon(bm.icon ?? "bookmark")
    setBmColor(bm.color ?? "")
    setBmPinned(bm.pinned)
    setBmAppId(bm.appId ?? "")
    setBmGroup(bm.group ?? "")
    setBmCreatingGroup(false)
    setBmError(null)
    setFormOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!bmTitle.trim() || !bmUrl.trim()) {
      setBmError("Title and URL are required")
      return
    }
    setBmSubmitting(true)
    setBmError(null)
    try {
      const payload = {
        title: bmTitle.trim(),
        url: bmUrl.trim(),
        icon: bmIcon || "bookmark",
        color: bmColor || null,
        pinned: bmPinned,
        appId: bmAppId || null,
        group: bmGroup.trim() || null,
      }
      if (editingBookmark) {
        const { error } = await api.eleuthia.bookmarks({ bookmarkId: editingBookmark.id }).patch(payload)
        if (error) {
          setBmError("Failed to update bookmark")
          return
        }
        toast.success("Bookmark updated")
      } else {
        const { error } = await api.eleuthia.bookmarks.post(payload)
        if (error) {
          setBmError("Failed to create bookmark")
          return
        }
        toast.success("Bookmark created")
      }
      setFormOpen(false)
      await fetchBookmarks(true)
    } catch {
      setBmError("Failed to save bookmark")
    } finally {
      setBmSubmitting(false)
    }
  }

  const handleDelete = async (bookmarkId: string) => {
    setBmDeleting(true)
    try {
      const { error } = await api.eleuthia.bookmarks({ bookmarkId }).delete()
      if (!error) {
        toast.success("Bookmark deleted")
        setFormOpen(false)
        await fetchBookmarks(true)
      } else {
        toast.error("Failed to delete bookmark")
      }
    } catch {
      toast.error("Failed to delete bookmark")
    } finally {
      setBmDeleting(false)
    }
  }

  const handleTogglePin = async (bm: BookmarkItem) => {
    try {
      const { error } = await api.eleuthia.bookmarks({ bookmarkId: bm.id }).patch({ pinned: !bm.pinned })
      if (!error) {
        await fetchBookmarks(true)
      }
    } catch {
      toast.error("Failed to update pin")
    }
  }

  const handleCardClick = (bm: BookmarkItem) => {
    onNavigate?.()
    const resolved = resolveBrowserUrl(bm.url) ?? bm.url
    if (resolved.startsWith("http://") || resolved.startsWith("https://")) {
      window.location.assign(resolved)
    } else {
      window.location.assign(resolved.startsWith("/") ? resolved : `/${resolved}`)
    }
  }

  const renderCard = (bm: BookmarkItem) => {
    const active = isBookmarkActive(bm.url)
    const color = bm.color ? resolveColorValue(bm.color) : undefined
    const cardStyle: React.CSSProperties | undefined = color
      ? {
          backgroundColor: `color-mix(in oklch, ${color} 14%, transparent)`,
          borderColor: `color-mix(in oklch, ${color} 42%, transparent)`,
        }
      : undefined

    return (
      <div
        key={bm.id}
        style={cardStyle}
        className={cn(
          "group relative flex min-w-0 cursor-pointer flex-col gap-1.5 rounded-xl border p-2.5 transition-all hover:bg-(--surface)",
          !color && (active ? "border-(--color-primary-vibrant)/50 bg-(--color-primary-vibrant)/10" : "border-(--border)/70 bg-(--surface)/40")
        )}
        onClick={() => handleCardClick(bm)}
      >
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex size-5 shrink-0 items-center justify-center" style={color ? { color } : undefined}>
            {renderBookmarkVisual(bm.icon, apps, "size-4", color ? { color } : undefined)}
          </div>
          <span className="min-w-0 flex-1 truncate text-xs font-medium text-foreground" style={color ? { color } : undefined}>
            {bm.title}
          </span>
        </div>
        <div className="min-w-0 truncate text-[10px] text-muted-foreground" title={bm.url}>
          {bm.url}
        </div>
        <div className="absolute top-1.5 right-1.5 flex items-center gap-0.5 rounded-lg bg-background/85 p-0.5 opacity-0 backdrop-blur-xs transition-opacity group-hover:opacity-100">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              void handleTogglePin(bm)
            }}
            className="flex size-5 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-label={bm.pinned ? "Unpin bookmark" : "Pin bookmark"}
          >
            {bm.pinned ? <IconPinFilled className="size-3 text-(--color-primary-vibrant)" /> : <IconPin className="size-3" />}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              openEditForm(bm)
            }}
            className="flex size-5 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-label="Edit bookmark"
          >
            <IconEdit className="size-3" />
          </button>
        </div>
      </div>
    )
  }

  const extraAppIconItems = React.useMemo(
    () =>
      apps.map((app) => ({
        id: `app:${app.id}`,
        label: app.name,
        render: (cls?: string) => (
          <Avatar size="xs" className={cn(cls, "rounded-(--radius-xs)")}>
            <AvatarImage src={resolveBrowserUrl(app.logo) ?? "/logo.png"} alt={app.name} />
            <AvatarFallback className="text-[9px] font-bold">{(app.name[0] ?? "N").toUpperCase()}</AvatarFallback>
          </Avatar>
        ),
      })),
    [apps]
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden rounded-2xl border border-(--border) bg-(--surface)/50 p-3 shadow-xs">
      <div className="flex shrink-0 items-center justify-between gap-2 px-1">
        <div className="flex shrink-0 items-center gap-1.5">
          <IconBookmark className="size-3.5 text-muted-foreground" />
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            {formOpen ? (editingBookmark ? "Edit Bookmark" : "New Bookmark") : "Bookmarks"}
          </span>
        </div>

        {isAuthenticated && !formOpen && (bookmarks.length > 0 || searchQuery) ? (
          <div className="relative flex max-w-[180px] flex-1 items-center">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search..."
              className="h-7 w-full rounded-lg border border-(--border)/50 bg-background/60 px-2.5 pe-6 text-[11px] text-foreground placeholder:text-muted-foreground/60 focus:border-(--border) focus:bg-background focus:outline-hidden"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="end-1.5 absolute flex size-4 cursor-pointer items-center justify-center text-muted-foreground hover:text-foreground"
                aria-label="Clear search"
              >
                <IconX className="size-3" />
              </button>
            ) : null}
          </div>
        ) : null}

        {isAuthenticated ? (
          <div className="flex shrink-0 items-center gap-1">
            {!formOpen && (bookmarks.length > 0 || searchQuery) ? (
              <Dropdown>
                <Tooltip delayDuration={TOOLTIP_DELAY_MS}>
                  <TooltipTrigger>
                    <DropdownTrigger
                      variant="ghost"
                      size="xs"
                      iconOnly
                      className={cn(
                        "relative size-7 cursor-pointer rounded-lg border border-(--border)/50 bg-background/50 p-0 text-muted-foreground hover:bg-background hover:text-foreground",
                        (filterAppIds.length > 0 || filterGroups.length > 0) && "border-(--color-primary-vibrant)/40 text-(--color-primary-vibrant)"
                      )}
                      aria-label="Filter bookmarks"
                    >
                      <IconFilter className="size-3.5" />
                    </DropdownTrigger>
                  </TooltipTrigger>
                  <TooltipContent>Filter apps & groups</TooltipContent>
                </Tooltip>
                <DropdownContent side="bottom" align="end" offset={6} className="z-[80]! min-w-44 rounded-2xl p-1.5">
                  <DropdownSub>
                    <DropdownSubTrigger className="flex cursor-pointer items-center justify-between rounded-xl px-2.5 py-1.5 text-xs">
                      <span className="flex items-center gap-2">
                        <IconBookmark className="size-3.5" />
                        <span>Apps</span>
                      </span>
                      {filterAppIds.length > 0 ? <span className="mr-1 rounded-full bg-(--color-primary-vibrant)/15 px-1.5 text-[10px] font-bold text-(--color-primary-vibrant)">{filterAppIds.length}</span> : null}
                    </DropdownSubTrigger>
                    <DropdownSubContent className="z-[90]! max-h-64 min-w-44 overflow-y-auto rounded-2xl p-1.5">
                      {apps.map((app) => (
                        <DropdownCheckboxItem
                          key={app.id}
                          checked={filterAppIds.includes(app.id)}
                          onCheckedChange={() => setFilterAppIds((prev) => (prev.includes(app.id) ? prev.filter((id) => id !== app.id) : [...prev, app.id]))}
                          className="rounded-xl py-1.5 text-xs"
                        >
                          <span className="flex items-center gap-2">
                            <Avatar size="xs" className="size-3.5 rounded-(--radius-xs)">
                              <AvatarImage src={resolveBrowserUrl(app.logo) ?? "/logo.png"} alt={app.name} />
                              <AvatarFallback className="text-[8px] font-bold">{(app.name[0] ?? "N").toUpperCase()}</AvatarFallback>
                            </Avatar>
                            <span>{app.name}</span>
                          </span>
                        </DropdownCheckboxItem>
                      ))}
                    </DropdownSubContent>
                  </DropdownSub>

                  <DropdownSub>
                    <DropdownSubTrigger className="flex cursor-pointer items-center justify-between rounded-xl px-2.5 py-1.5 text-xs">
                      <span className="flex items-center gap-2">
                        <IconFolder className="size-3.5" />
                        <span>Groups</span>
                      </span>
                      {filterGroups.length > 0 ? <span className="mr-1 rounded-full bg-(--color-primary-vibrant)/15 px-1.5 text-[10px] font-bold text-(--color-primary-vibrant)">{filterGroups.length}</span> : null}
                    </DropdownSubTrigger>
                    <DropdownSubContent className="z-[90]! max-h-64 min-w-44 overflow-y-auto rounded-2xl p-1.5">
                      <DropdownCheckboxItem
                        checked={filterGroups.includes("ungrouped")}
                        onCheckedChange={() => setFilterGroups((prev) => (prev.includes("ungrouped") ? prev.filter((g) => g !== "ungrouped") : [...prev, "ungrouped"]))}
                        className="rounded-xl py-1.5 text-xs"
                      >
                        <span>Ungrouped</span>
                      </DropdownCheckboxItem>
                      {existingGroups.map((grp) => (
                        <DropdownCheckboxItem
                          key={grp}
                          checked={filterGroups.some((g) => g.toLowerCase() === grp.toLowerCase())}
                          onCheckedChange={() =>
                            setFilterGroups((prev) =>
                              prev.some((g) => g.toLowerCase() === grp.toLowerCase()) ? prev.filter((g) => g.toLowerCase() !== grp.toLowerCase()) : [...prev, grp]
                            )
                          }
                          className="rounded-xl py-1.5 text-xs"
                        >
                          <span className="flex items-center gap-2">
                            <IconFolder className="size-3.5 text-muted-foreground" />
                            <span>{grp}</span>
                          </span>
                        </DropdownCheckboxItem>
                      ))}
                    </DropdownSubContent>
                  </DropdownSub>

                  {(filterAppIds.length > 0 || filterGroups.length > 0) ? (
                    <>
                      <DropdownSeparator />
                      <DropdownItem
                        onClick={() => {
                          setFilterAppIds([])
                          setFilterGroups([])
                        }}
                        className="flex cursor-pointer items-center justify-center rounded-xl py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                      >
                        Clear filters
                      </DropdownItem>
                    </>
                  ) : null}
                </DropdownContent>
              </Dropdown>
            ) : null}

            <Tooltip delayDuration={TOOLTIP_DELAY_MS}>
              <TooltipTrigger>
                <button
                  type="button"
                  onClick={() => (formOpen ? setFormOpen(false) : openAddForm())}
                  className={cn(
                    "flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-(--border)/50 bg-background/50 text-muted-foreground transition-all hover:bg-background hover:text-foreground",
                    formOpen && "border-(--color-primary-vibrant)/50 text-(--color-primary-vibrant)"
                  )}
                  aria-label={formOpen ? "Cancel" : "Add bookmark"}
                >
                  {formOpen ? <IconX className="size-4" /> : <IconPlus className="size-4" />}
                </button>
              </TooltipTrigger>
              <TooltipContent>{formOpen ? "Cancel" : "Add bookmark"}</TooltipContent>
            </Tooltip>
          </div>
        ) : null}
      </div>

      {!isAuthenticated ? (
        <Button
          href={loginHref}
          variant="ghost"
          className="h-auto w-full cursor-pointer justify-center gap-2 rounded-2xl border border-dashed border-(--border)/70 py-4 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <IconLogin className="size-4 shrink-0" />
          <span>Sign in to use bookmarks</span>
        </Button>
      ) : formOpen ? (
        <div className="flex min-h-0 flex-1 flex-col rounded-xl border border-(--border) bg-(--surface)/50 p-3 shadow-2xs">
          <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col justify-between gap-2.5">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-(--border)/60 bg-background/50 px-3 py-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex size-7 shrink-0 items-center justify-center" style={{ color: resolveColorValue(bmColor || undefined) }}>
                    {renderBookmarkVisual(bmIcon, apps, "size-5", { color: resolveColorValue(bmColor || undefined) })}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-foreground">{bmTitle || "Bookmark title"}</div>
                    <div className="truncate text-[10px] text-muted-foreground">{bmUrl || "https://..."}</div>
                  </div>
                </div>
                <Tooltip delayDuration={TOOLTIP_DELAY_MS}>
                  <TooltipTrigger>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      iconOnly
                      onClick={() => setBmPinned(!bmPinned)}
                      aria-label="Pin to top"
                      className={cn(bmPinned && "text-(--color-primary-vibrant)")}
                    >
                      {bmPinned ? <IconPinFilled className="size-4" /> : <IconPin className="size-4 text-muted-foreground" />}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Pin to top</TooltipContent>
                </Tooltip>
              </div>

              {bmError ? <div className="rounded-lg border border-destructive/40 bg-(--color-negative-vibrant)/10 px-2.5 py-1 text-[11px] text-(--color-negative-vibrant)">{bmError}</div> : null}

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Input size="s" value={bmTitle} onChange={(e) => setBmTitle(e.target.value)} placeholder="Bookmark title" required />
                <Input size="s" value={bmUrl} onChange={(e) => setBmUrl(e.target.value)} placeholder="https://..." required />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Dropdown>
                  <DropdownTrigger variant="outline" size="s" className="h-8 w-full justify-between rounded-xl px-2.5 text-xs font-normal">
                    <span className="flex min-w-0 items-center gap-1.5">
                      {bmAppId && apps.find((a) => a.id === bmAppId) ? (
                        <>
                          <Avatar size="xs" className="size-3.5 rounded-(--radius-xs)">
                            <AvatarImage src={resolveBrowserUrl(apps.find((a) => a.id === bmAppId)?.logo) ?? "/logo.png"} alt={bmAppId} />
                            <AvatarFallback className="text-[8px] font-bold">{(bmAppId[0] ?? "N").toUpperCase()}</AvatarFallback>
                          </Avatar>
                          <span className="truncate">{apps.find((a) => a.id === bmAppId)?.name}</span>
                        </>
                      ) : (
                        <span className="truncate text-muted-foreground">No app</span>
                      )}
                    </span>
                  </DropdownTrigger>
                  <DropdownContent side="bottom" align="start" offset={4} className="z-[90]! min-w-44 rounded-2xl p-1.5">
                    <DropdownItem onClick={() => setBmAppId("")} className="flex cursor-pointer items-center justify-between rounded-xl px-2.5 py-1.5 text-xs">
                      <span className="text-muted-foreground">No app</span>
                      {!bmAppId ? <IconCheck className="size-3.5 text-(--color-primary-vibrant)" /> : null}
                    </DropdownItem>
                    <DropdownSeparator />
                    {apps.map((app) => (
                      <DropdownItem
                        key={app.id}
                        onClick={() => setBmAppId(app.id)}
                        className={cn("flex cursor-pointer items-center justify-between rounded-xl px-2.5 py-1.5 text-xs", bmAppId === app.id && "font-semibold text-(--color-primary-vibrant)")}
                      >
                        <span className="flex items-center gap-2">
                          <Avatar size="xs" className="size-3.5 rounded-(--radius-xs)">
                            <AvatarImage src={resolveBrowserUrl(app.logo) ?? "/logo.png"} alt={app.name} />
                            <AvatarFallback className="text-[8px] font-bold">{(app.name[0] ?? "N").toUpperCase()}</AvatarFallback>
                          </Avatar>
                          <span>{app.name}</span>
                        </span>
                        {bmAppId === app.id ? <IconCheck className="size-3.5" /> : null}
                      </DropdownItem>
                    ))}
                  </DropdownContent>
                </Dropdown>

                <Dropdown>
                  <DropdownTrigger variant="outline" size="s" className="h-8 w-full justify-between rounded-xl px-2.5 text-xs font-normal">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <IconFolder className="size-3.5 shrink-0 text-muted-foreground" />
                      <span className={cn("truncate", !bmGroup && !bmCreatingGroup && "text-muted-foreground")}>
                        {bmCreatingGroup ? bmGroup || "New group" : bmGroup || "Ungrouped"}
                      </span>
                    </span>
                  </DropdownTrigger>
                  <DropdownContent side="bottom" align="end" offset={4} className="z-[90]! min-w-44 rounded-2xl p-1.5">
                    <DropdownItem
                      onClick={() => {
                        setBmCreatingGroup(false)
                        setBmGroup("")
                      }}
                      className="flex cursor-pointer items-center justify-between rounded-xl px-2.5 py-1.5 text-xs"
                    >
                      <span className="text-muted-foreground">Ungrouped</span>
                      {!bmGroup && !bmCreatingGroup ? <IconCheck className="size-3.5 text-(--color-primary-vibrant)" /> : null}
                    </DropdownItem>
                    {existingGroups.length > 0 ? <DropdownSeparator /> : null}
                    {existingGroups.map((grp) => (
                      <DropdownItem
                        key={grp}
                        onClick={() => {
                          setBmCreatingGroup(false)
                          setBmGroup(grp)
                        }}
                        className={cn("flex cursor-pointer items-center justify-between rounded-xl px-2.5 py-1.5 text-xs", !bmCreatingGroup && bmGroup === grp && "font-semibold text-(--color-primary-vibrant)")}
                      >
                        <span className="flex items-center gap-2">
                          <IconFolder className="size-3.5 text-muted-foreground" />
                          <span>{grp}</span>
                        </span>
                        {!bmCreatingGroup && bmGroup === grp ? <IconCheck className="size-3.5" /> : null}
                      </DropdownItem>
                    ))}
                    <DropdownSeparator />
                    <DropdownItem
                      onClick={() => {
                        setBmCreatingGroup(true)
                        setBmGroup("")
                      }}
                      className="flex cursor-pointer items-center gap-2 rounded-xl px-2.5 py-1.5 text-xs font-medium text-(--color-primary-vibrant)"
                    >
                      <IconPlus className="size-3.5" />
                      <span>New group</span>
                    </DropdownItem>
                  </DropdownContent>
                </Dropdown>

                <Popover>
                  <PopoverTrigger variant="outline" size="s" className="h-8 w-full justify-start gap-2 rounded-xl px-2.5 text-xs font-normal">
                    <span className="flex size-4 shrink-0 items-center justify-center" style={{ color: resolveColorValue(bmColor || undefined) }}>
                      {renderBookmarkVisual(bmIcon, apps, "size-4", { color: resolveColorValue(bmColor || undefined) })}
                    </span>
                    <span className="truncate text-muted-foreground">Icon</span>
                  </PopoverTrigger>
                  <PopoverContent side="top" align="start" offset={6} className="z-[90]! w-72 rounded-2xl p-2.5 shadow-xl">
                    <IconSelector value={bmIcon} onValueChange={setBmIcon} placeholder="Search icons..." extraItems={extraAppIconItems} />
                  </PopoverContent>
                </Popover>

                <Popover>
                  <PopoverTrigger variant="outline" size="s" className="h-8 w-full justify-start gap-2 rounded-xl px-2.5 text-xs font-normal">
                    <span className="size-3.5 shrink-0 rounded-full border border-(--border)/60" style={{ backgroundColor: resolveColorValue(bmColor || undefined) }} />
                    <span className="truncate text-muted-foreground">Color</span>
                  </PopoverTrigger>
                  <PopoverContent side="top" align="end" offset={6} className="z-[90]! w-64 rounded-2xl p-2.5 shadow-xl">
                    <ColorSelector value={bmColor} onValueChange={setBmColor} allowCustom />
                  </PopoverContent>
                </Popover>
              </div>

              {bmCreatingGroup ? <Input size="s" value={bmGroup} onChange={(e) => setBmGroup(e.target.value)} placeholder="New group name..." autoFocus /> : null}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <div>
                {editingBookmark ? (
                  <Button
                    type="button"
                    size="xs"
                    variant="destructive"
                    disabled={bmDeleting || bmSubmitting}
                    onClick={() => void handleDelete(editingBookmark.id)}
                    startIcon={<IconTrash className="size-3.5" />}
                  >
                    Delete
                  </Button>
                ) : null}
              </div>
              <div className="flex items-center gap-1.5">
                <Button type="button" size="xs" variant="outline" disabled={bmSubmitting || bmDeleting} onClick={() => setFormOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="xs" disabled={bmSubmitting || bmDeleting} startIcon={<IconCheck className="size-3.5" />}>
                  {editingBookmark ? "Save" : "Add bookmark"}
                </Button>
              </div>
            </div>
          </form>
        </div>
      ) : loading ? (
        <div className="flex flex-1 items-center justify-center rounded-2xl border border-(--border) bg-(--surface)/50 p-6">
          <Spinner />
        </div>
      ) : bookmarks.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-(--border)/60 bg-background/40 py-6 text-center">
          <IconBookmark className="mb-1.5 size-7 text-muted-foreground/40" />
          <p className="text-xs font-medium text-muted-foreground/70">No saved bookmarks</p>
          <button
            type="button"
            onClick={openAddForm}
            className="mt-2.5 flex cursor-pointer items-center gap-1.5 rounded-xl border border-(--border)/60 bg-accent/40 px-3.5 py-1.5 text-xs font-medium text-foreground transition-all hover:bg-accent"
          >
            <IconPlus className="size-3.5" />
            <span>Add bookmark</span>
          </button>
        </div>
      ) : filteredBookmarks.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-(--border)/60 bg-background/40 py-5 text-center">
          <IconBookmark className="mb-1.5 size-6 text-muted-foreground/40" />
          <p className="text-xs font-medium text-muted-foreground/70">No matching bookmarks</p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery("")
              setFilterAppIds([])
              setFilterGroups([])
            }}
            className="mt-2 flex cursor-pointer items-center gap-1.5 rounded-xl border border-(--border)/60 bg-accent/40 px-3 py-1 text-xs font-medium text-foreground transition-all hover:bg-accent"
          >
            <IconX className="size-3.5" />
            <span>Clear filters</span>
          </button>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col rounded-xl bg-transparent p-1">
          <ScrollContainer limit={BOOKMARK_GRID_LIMIT} scrollbar={false} className="min-h-0 flex-1" contentClassName="gap-2.5">
            {pinnedBookmarks.length > 0 ? (
              <>
                <div>
                  <div className="mb-1 flex items-center gap-1 px-1">
                    <IconPinFilled className="size-3 text-(--color-primary-vibrant)" />
                    <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Pinned</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">{pinnedBookmarks.map(renderCard)}</div>
                </div>
                {otherBookmarks.length > 0 ? (
                  <div>
                    <div className="mb-1 flex items-center gap-1 px-1">
                      <IconBookmark className="size-3 text-muted-foreground" />
                      <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Bookmarks</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">{otherBookmarks.map(renderCard)}</div>
                  </div>
                ) : null}
              </>
            ) : (
              <div className="grid grid-cols-3 gap-2">{filteredBookmarks.map(renderCard)}</div>
            )}
          </ScrollContainer>
        </div>
      )}
    </div>
  )
}
