"use client"

import * as React from "react"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  IconApps,
  IconCheck,
  IconPencil,
  IconX,
  Popover,
  PopoverContent,
  PopoverTrigger,
  ScrollContainer,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  cn,
  toast,
  useSidebar,
} from "@NamelessLiberty/hephaestus"
import { resolveBrowserUrl, useApps } from "./react"
import type { RegisteredAppInfo } from "./react"

const STORAGE_KEY_APP_ORDER = "eleuthia_app_order"
const TOOLTIP_DELAY_MS = 150
const APP_MENU_VISIBLE_LIMIT = 5

export interface AppMenuProps {
  currentAppId?: string
  className?: string
}

function getInitial(name?: string): string {
  return (name?.[0] ?? "N").toUpperCase()
}

function getGradientTextStyle(gradient?: string): React.CSSProperties | undefined {
  if (!gradient) return undefined
  return {
    backgroundImage: gradient,
    WebkitBackgroundClip: "text",
    backgroundClip: "text",
    WebkitTextFillColor: "transparent",
    color: "transparent",
  }
}

export function AppMenu({ currentAppId, className }: AppMenuProps = {}) {
  const { apps } = useApps()
  const { state, position, isMobile } = useSidebar()
  const [open, setOpen] = React.useState(false)
  const [isEditing, setIsEditing] = React.useState(false)
  const [appOrder, setAppOrder] = React.useState<string[]>([])
  const [draggedIdx, setDraggedIdx] = React.useState<number | null>(null)
  const [dragOverIdx, setDragOverIdx] = React.useState<number | null>(null)
  const initialOrderRef = React.useRef<string[]>([])

  React.useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_APP_ORDER)
      if (saved) setAppOrder(JSON.parse(saved) as string[])
    } catch {
      // Ignore storage errors
    }
  }, [])

  const activeApp = React.useMemo<RegisteredAppInfo | undefined>(() => {
    if (currentAppId) {
      const byId = apps.find((a) => a.id.toLowerCase() === currentAppId.toLowerCase())
      if (byId) return byId
    }
    if (typeof window !== "undefined") {
      const byOrigin = apps.find((a) => a.url.startsWith(window.location.origin))
      if (byOrigin) return byOrigin
    }
    return apps[0]
  }, [apps, currentAppId])

  const sortedApps = React.useMemo(() => {
    if (appOrder.length === 0) return apps
    return [...apps].sort((a, b) => {
      const idxA = appOrder.indexOf(a.id)
      const idxB = appOrder.indexOf(b.id)
      if (idxA !== -1 && idxB !== -1) return idxA - idxB
      if (idxA !== -1) return -1
      if (idxB !== -1) return 1
      return a.name.localeCompare(b.name)
    })
  }, [apps, appOrder])

  const startEditing = () => {
    initialOrderRef.current = [...appOrder]
    setIsEditing(true)
  }

  const cancelEditing = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setAppOrder(initialOrderRef.current)
    setDraggedIdx(null)
    setDragOverIdx(null)
    setIsEditing(false)
  }

  const finishEditing = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    try {
      localStorage.setItem(STORAGE_KEY_APP_ORDER, JSON.stringify(appOrder))
    } catch {
      // Ignore storage errors
    }
    setDraggedIdx(null)
    setDragOverIdx(null)
    setIsEditing(false)
    toast.success("App order saved")
  }

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isEditing) {
      setAppOrder(initialOrderRef.current)
      setDraggedIdx(null)
      setDragOverIdx(null)
      setIsEditing(false)
    }
    setOpen(nextOpen)
  }

  const handleDrop = (e: React.DragEvent, targetIdx: number) => {
    if (!isEditing) return
    e.preventDefault()
    e.stopPropagation()
    if (draggedIdx !== null && draggedIdx !== targetIdx) {
      const next = [...sortedApps]
      const [moved] = next.splice(draggedIdx, 1)
      if (moved) {
        next.splice(targetIdx, 0, moved)
        setAppOrder(next.map((a) => a.id))
      }
    }
    setDraggedIdx(null)
    setDragOverIdx(null)
  }

  const isHorizontal = position === "top" || position === "bottom"
  const isCollapsed = state === "collapsed" && !isMobile && !isHorizontal
  const popoverSide = position === "top" ? "bottom" : position === "bottom" ? "top" : position === "right" ? "left" : "right"
  const displayName = activeApp?.name ?? currentAppId ?? "Apps"

  const activeAppLogo = resolveBrowserUrl(activeApp?.logo) ?? "/logo.png"

  const triggerCard = isCollapsed ? (
    <div className={cn("flex size-10 items-center justify-center overflow-hidden rounded-xl border border-(--border) bg-(--surface)/80 select-none", className)}>
      <Avatar size="s" className="size-7 rounded-(--radius-sm)">
        <AvatarImage src={activeAppLogo} alt={displayName} />
        <AvatarFallback className="text-[10px] font-bold">{getInitial(displayName)}</AvatarFallback>
      </Avatar>
    </div>
  ) : (
    <div className={cn("flex h-12 w-full min-w-0 items-center gap-2.5 overflow-hidden rounded-xl border border-(--border) bg-(--surface)/80 px-2.5 text-start select-none", className)}>
      <Avatar size="s" className="size-8 shrink-0 rounded-(--radius-sm)">
        <AvatarImage src={activeAppLogo} alt={displayName} />
        <AvatarFallback className="text-xs font-bold">{getInitial(displayName)}</AvatarFallback>
      </Avatar>
      <div className="flex min-w-0 flex-1 flex-col justify-center">
        <span
          suppressHydrationWarning
          className="inline-block w-fit max-w-full truncate text-[15px] font-bold leading-tight tracking-tight"
          style={getGradientTextStyle(activeApp?.gradient)}
        >
          {displayName}
        </span>
        {activeApp?.description ? <span className="mt-0.5 truncate text-[11px] font-medium leading-none text-muted-foreground">{activeApp.description}</span> : null}
      </div>
    </div>
  )

  const trigger = (
    <PopoverTrigger
      variant="ghost"
      aria-label={displayName}
      className={cn("group min-w-0 cursor-pointer border-0 bg-transparent p-0 hover:bg-transparent focus-visible:ring-0", isCollapsed ? "mx-auto flex size-10 items-center justify-center rounded-xl" : "h-12 w-full rounded-xl")}
    >
      {triggerCard}
    </PopoverTrigger>
  )

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      {isCollapsed ? (
        <Tooltip delayDuration={TOOLTIP_DELAY_MS}>
          <TooltipTrigger>{trigger}</TooltipTrigger>
          <TooltipContent side={popoverSide} className="flex flex-col gap-0.5">
            <span className="font-semibold">{displayName}</span>
            {activeApp?.description ? <span className="text-[11px] text-muted-foreground">{activeApp.description}</span> : null}
          </TooltipContent>
        </Tooltip>
      ) : (
        trigger
      )}

      <PopoverContent side={popoverSide} align="start" offset={10} className="z-[70]! w-72 overflow-hidden rounded-2xl border border-(--border) p-2 shadow-xl">
        <div className="flex items-center justify-between gap-2 px-2 pt-1 pb-2">
          <div className="flex items-center gap-1.5">
            <IconApps className="size-3.5 text-muted-foreground" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{isEditing ? "Reorganize Menu" : "Applications"}</span>
          </div>
          {isEditing ? (
            <div className="flex items-center gap-1">
              <button type="button" onClick={cancelEditing} className="flex cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground">
                <IconX className="size-3" />
                <span>Cancel</span>
              </button>
              <button type="button" onClick={finishEditing} className="flex cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold text-(--color-primary-vibrant) hover:bg-(--color-primary-vibrant)/10">
                <IconCheck className="size-3.5" />
                <span>Done</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                startEditing()
              }}
              className="flex cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <IconPencil className="size-3" />
              <span>Edit</span>
            </button>
          )}
        </div>

        {sortedApps.length === 0 ? (
          <p className="px-2 py-3 text-center text-xs text-muted-foreground">No running apps discovered</p>
        ) : (
          <ScrollContainer limit={APP_MENU_VISIBLE_LIMIT} contentClassName="gap-1">
            {sortedApps.map((app, index) => {
              const isActive = activeApp?.id === app.id
              const isDragging = draggedIdx === index
              const isDragOver = dragOverIdx === index && draggedIdx !== null && draggedIdx !== index
              return (
                <div
                  key={app.id}
                  draggable={isEditing}
                  onDragStart={(e) => {
                    if (!isEditing) return
                    e.dataTransfer.setData("text/plain", String(index))
                    e.dataTransfer.effectAllowed = "move"
                    setDraggedIdx(index)
                  }}
                  onDragOver={(e) => {
                    if (!isEditing || draggedIdx === null) return
                    e.preventDefault()
                    if (dragOverIdx !== index) setDragOverIdx(index)
                  }}
                  onDrop={(e) => handleDrop(e, index)}
                  onDragEnd={() => {
                    setDraggedIdx(null)
                    setDragOverIdx(null)
                  }}
                  className={cn(
                    "rounded-xl transition-all duration-150 select-none",
                    isEditing && "cursor-grab hover:bg-(--surface)/60 active:cursor-grabbing",
                    isDragging && "scale-95 opacity-35",
                    isDragOver && "ring-2 ring-(--color-primary-vibrant) ring-dashed bg-(--color-primary-vibrant)/10"
                  )}
                >
                  <a
                    draggable={false}
                    href={isEditing ? "#" : (resolveBrowserUrl(app.url) ?? app.url)}
                    onClick={(e) => {
                      if (isEditing) e.preventDefault()
                      else setOpen(false)
                    }}
                    className={cn("flex items-center gap-2.5 rounded-xl border px-2.5 py-2 text-start", isEditing && "pointer-events-none", isActive ? "border-(--border) bg-(--surface)/90" : "border-transparent hover:bg-(--surface)/50")}
                  >
                    <Avatar size="s" className="size-8 shrink-0 rounded-(--radius-sm)">
                      <AvatarImage src={resolveBrowserUrl(app.logo) ?? "/logo.png"} alt={app.name} />
                      <AvatarFallback className="text-xs font-bold">{getInitial(app.name)}</AvatarFallback>
                    </Avatar>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span
                        className="inline-block w-fit max-w-full truncate text-sm font-semibold leading-tight text-foreground"
                        style={getGradientTextStyle(app.gradient)}
                      >
                        {app.name}
                      </span>
                      {app.description ? <span className="mt-0.5 truncate text-[11px] leading-tight text-muted-foreground">{app.description}</span> : null}
                    </div>
                  </a>
                </div>
              )
            })}
          </ScrollContainer>
        )}
      </PopoverContent>
    </Popover>
  )
}
