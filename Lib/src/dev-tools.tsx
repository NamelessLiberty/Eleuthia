"use client"

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { IconActivity, IconAlertTriangle, IconBellRinging, IconCpu, IconDatabase, IconLayoutDashboard, IconMaximize, IconMinimize, IconNetwork, IconSend, IconSeo, IconTerminal2, IconTool, IconX } from "@NamelessLiberty/hephaestus/icons"
import { Tooltip, TooltipContent, TooltipTrigger, cn } from "@NamelessLiberty/hephaestus"
import { initDevInterceptors, useDevLogs } from "./dev/dev-interceptors"
import { usePageMetadata } from "./dev/use-page-metadata"
import { NetworkPanel } from "./dev/panels/network-panel"
import { TimingPanel } from "./dev/panels/timing-panel"
import { ApiCallerPanel } from "./dev/panels/api-caller-panel"
import { NotificationsPanel } from "./dev/panels/notifications-panel"
import { AlertsPanel } from "./dev/panels/alerts-panel"
import { ConsolePanel } from "./dev/panels/console-panel"
import { StatePanel, type StatePanelAppState } from "./dev/panels/state-panel"
import { StoragePanel } from "./dev/panels/storage-panel"
import { InspectorPanel } from "./dev/panels/inspector-panel"
import { SeoPanel } from "./dev/panels/seo-panel"

export type EleuthiaDevToolsAppState = StatePanelAppState

export interface EleuthiaDevToolsProps {
  appState?: EleuthiaDevToolsAppState
}

if (typeof window !== "undefined") {
  initDevInterceptors()
}

type DevToolTab = "network" | "timing" | "api" | "notifications" | "alerts" | "console" | "state" | "storage" | "inspector" | "seo"

interface WindowRect {
  x: number
  y: number
  width: number
  height: number
}

interface CirclePos {
  x: number
  y: number
}

const STORAGE_KEY_STATE = "eleuthia_devtools_layout_v1"
const MIN_WIDTH = 440
const MIN_HEIGHT = 360
const CIRCLE_SIZE = 44

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val))
}

function getDefaultCirclePos(): CirclePos {
  if (typeof window === "undefined") return { x: 24, y: 24 }
  return {
    x: Math.max(16, window.innerWidth - CIRCLE_SIZE - 20),
    y: Math.max(16, window.innerHeight - CIRCLE_SIZE - 20),
  }
}

function getDefaultWindowRect(): WindowRect {
  if (typeof window === "undefined") {
    return { x: 80, y: 80, width: 900, height: 560 }
  }
  const width = Math.min(920, Math.max(MIN_WIDTH, window.innerWidth - 48))
  const height = Math.min(600, Math.max(MIN_HEIGHT, window.innerHeight - 64))
  return {
    x: Math.max(16, Math.round((window.innerWidth - width) / 2)),
    y: Math.max(16, Math.round((window.innerHeight - height) / 2)),
    width,
    height,
  }
}

export function EleuthiaDevTools({ appState }: EleuthiaDevToolsProps = {}) {
  const [isOpen, setIsOpen] = useState(false)
  const [isMaximized, setIsMaximized] = useState(false)
  const [activeTab, setActiveTab] = useState<DevToolTab>("network")
  const [circlePos, setCirclePos] = useState<CirclePos>(getDefaultCirclePos)
  const [winRect, setWinRect] = useState<WindowRect>(getDefaultWindowRect)
  const [hydrated, setHydrated] = useState(false)

  const { network, console: consoleLogs, resourceTimings } = useDevLogs()
  const { metadata, diagnostics, warnCount, refresh } = usePageMetadata()

  useEffect(() => {
    initDevInterceptors()
  }, [])

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_STATE)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (parsed.circlePos) {
          setCirclePos({
            x: clamp(parsed.circlePos.x, 8, window.innerWidth - CIRCLE_SIZE - 8),
            y: clamp(parsed.circlePos.y, 8, window.innerHeight - CIRCLE_SIZE - 8),
          })
        }
        if (parsed.winRect) {
          const w = clamp(parsed.winRect.width, MIN_WIDTH, window.innerWidth - 16)
          const h = clamp(parsed.winRect.height, MIN_HEIGHT, window.innerHeight - 16)
          setWinRect({
            x: clamp(parsed.winRect.x, 8, window.innerWidth - w - 8),
            y: clamp(parsed.winRect.y, 8, window.innerHeight - h - 8),
            width: w,
            height: h,
          })
        }
        if (parsed.activeTab) {
          setActiveTab(parsed.activeTab)
        }
      }
    } catch {
      // ignore storage errors
    }
    setHydrated(true)
  }, [])

  useEffect(() => {
    if (!hydrated) return
    try {
      localStorage.setItem(STORAGE_KEY_STATE, JSON.stringify({ circlePos, winRect, activeTab }))
    } catch {
      // ignore
    }
  }, [hydrated, circlePos, winRect, activeTab])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "d") {
        e.preventDefault()
        setIsOpen((v) => !v)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  useEffect(() => {
    const onResize = () => {
      setCirclePos((prev) => ({
        x: clamp(prev.x, 8, window.innerWidth - CIRCLE_SIZE - 8),
        y: clamp(prev.y, 8, window.innerHeight - CIRCLE_SIZE - 8),
      }))
      setWinRect((prev) => {
        const width = clamp(prev.width, MIN_WIDTH, window.innerWidth - 16)
        const height = clamp(prev.height, MIN_HEIGHT, window.innerHeight - 16)
        return {
          width,
          height,
          x: clamp(prev.x, 8, window.innerWidth - width - 8),
          y: clamp(prev.y, 8, window.innerHeight - height - 8),
        }
      })
    }
    window.addEventListener("resize", onResize)
    return () => window.removeEventListener("resize", onResize)
  }, [])

  const circleDragRef = useRef<{
    startX: number
    startY: number
    origX: number
    origY: number
    moved: boolean
  } | null>(null)

  const onCirclePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0) return
      e.preventDefault()
      circleDragRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        origX: circlePos.x,
        origY: circlePos.y,
        moved: false,
      }

      const onMove = (ev: PointerEvent) => {
        const drag = circleDragRef.current
        if (!drag) return
        const dx = ev.clientX - drag.startX
        const dy = ev.clientY - drag.startY
        if (Math.hypot(dx, dy) >= 5) {
          drag.moved = true
        }
        if (drag.moved) {
          setCirclePos({
            x: clamp(drag.origX + dx, 8, window.innerWidth - CIRCLE_SIZE - 8),
            y: clamp(drag.origY + dy, 8, window.innerHeight - CIRCLE_SIZE - 8),
          })
        }
      }

      const onUp = () => {
        const drag = circleDragRef.current
        circleDragRef.current = null
        window.removeEventListener("pointermove", onMove)
        window.removeEventListener("pointerup", onUp)
        if (drag && !drag.moved) {
          setIsOpen(true)
        }
      }

      window.addEventListener("pointermove", onMove)
      window.addEventListener("pointerup", onUp)
    },
    [circlePos.x, circlePos.y]
  )

  const onTitlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0 || isMaximized) return
      if ((e.target as HTMLElement).closest("button")) return
      e.preventDefault()
      const startX = e.clientX
      const startY = e.clientY
      const origX = winRect.x
      const origY = winRect.y

      const onMove = (ev: PointerEvent) => {
        const dx = ev.clientX - startX
        const dy = ev.clientY - startY
        setWinRect((prev) => ({
          ...prev,
          x: clamp(origX + dx, 8, window.innerWidth - prev.width - 8),
          y: clamp(origY + dy, 8, window.innerHeight - prev.height - 8),
        }))
      }

      const onUp = () => {
        window.removeEventListener("pointermove", onMove)
        window.removeEventListener("pointerup", onUp)
      }

      window.addEventListener("pointermove", onMove)
      window.addEventListener("pointerup", onUp)
    },
    [isMaximized, winRect.x, winRect.y]
  )

  const onResizePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0 || isMaximized) return
      e.preventDefault()
      e.stopPropagation()
      const startX = e.clientX
      const startY = e.clientY
      const origW = winRect.width
      const origH = winRect.height

      const onMove = (ev: PointerEvent) => {
        const dx = ev.clientX - startX
        const dy = ev.clientY - startY
        setWinRect((prev) => ({
          ...prev,
          width: clamp(origW + dx, MIN_WIDTH, window.innerWidth - prev.x - 8),
          height: clamp(origH + dy, MIN_HEIGHT, window.innerHeight - prev.y - 8),
        }))
      }

      const onUp = () => {
        window.removeEventListener("pointermove", onMove)
        window.removeEventListener("pointerup", onUp)
      }

      window.addEventListener("pointermove", onMove)
      window.addEventListener("pointerup", onUp)
    },
    [isMaximized, winRect.width, winRect.height]
  )

  const errorCount = useMemo(() => consoleLogs.filter((l) => l.level === "error").length, [consoleLogs])
  const failedNetCount = useMemo(() => network.filter((n) => !n.pending && !n.ok).length, [network])
  const timingCount = useMemo(() => network.filter((n) => n.serverTiming.length > 0).length + resourceTimings.length, [network, resourceTimings])
  const totalErrors = errorCount + failedNetCount

  const tabs: Array<{
    id: DevToolTab
    label: string
    icon: React.ReactNode
    badge?: number
    badgeTone?: "rose" | "amber" | "zinc"
  }> = [
    {
      id: "network",
      label: "Network",
      icon: <IconNetwork className="size-3.5" />,
      badge: failedNetCount > 0 ? failedNetCount : network.length || undefined,
      badgeTone: failedNetCount > 0 ? "rose" : "zinc",
    },
    {
      id: "timing",
      label: "Timing",
      icon: <IconActivity className="size-3.5" />,
      badge: timingCount > 0 ? timingCount : undefined,
      badgeTone: "zinc",
    },
    {
      id: "api",
      label: "API",
      icon: <IconSend className="size-3.5" />,
    },
    {
      id: "notifications",
      label: "Notify",
      icon: <IconBellRinging className="size-3.5" />,
    },
    {
      id: "alerts",
      label: "Alerts",
      icon: <IconAlertTriangle className="size-3.5" />,
    },
    {
      id: "console",
      label: "Console",
      icon: <IconTerminal2 className="size-3.5" />,
      badge: errorCount > 0 ? errorCount : undefined,
      badgeTone: "rose",
    },
    {
      id: "state",
      label: "State",
      icon: <IconCpu className="size-3.5" />,
    },
    {
      id: "storage",
      label: "Storage",
      icon: <IconDatabase className="size-3.5" />,
    },
    {
      id: "inspector",
      label: "Inspector",
      icon: <IconLayoutDashboard className="size-3.5" />,
    },
    {
      id: "seo",
      label: "SEO",
      icon: <IconSeo className="size-3.5" />,
      badge: warnCount > 0 ? warnCount : undefined,
      badgeTone: "amber",
    },
  ]

  if (!hydrated) return null

  return (
    <div data-eleuthia-devtools="root">
      {!isOpen && (
        <Tooltip>
          <TooltipTrigger>
            <button
              type="button"
              onPointerDown={onCirclePointerDown}
              style={{ left: circlePos.x, top: circlePos.y }}
              className="size-11 border-zinc-700/80 bg-zinc-950/90 text-zinc-100 shadow-xl backdrop-blur-md hover:border-zinc-500 fixed z-50 flex cursor-grab items-center justify-center rounded-full border transition-transform hover:scale-105 active:scale-95 active:cursor-grabbing"
              aria-label="Open Eleuthia DevTools"
            >
              <IconTool className="size-5 text-zinc-200" />
              {totalErrors > 0 ? (
                <span className="-end-1 -top-1 min-w-4 bg-rose-500 px-1 font-bold shadow absolute flex items-center justify-center rounded-full text-[9px] text-white">{totalErrors > 99 ? "99+" : totalErrors}</span>
              ) : warnCount > 0 ? (
                <span className="-end-1 -top-1 min-w-4 bg-amber-500 px-1 font-bold shadow absolute flex items-center justify-center rounded-full text-[9px] text-black">{warnCount}</span>
              ) : (
                <span className="end-0.5 top-0.5 size-2.5 border-zinc-950 bg-emerald-500 absolute rounded-full border" />
              )}
            </button>
          </TooltipTrigger>
          <TooltipContent>Open Eleuthia DevTools (Ctrl+Shift+D) — Drag to move</TooltipContent>
        </Tooltip>
      )}

      {isOpen && (
        <div
          style={
            isMaximized
              ? {
                  left: 12,
                  top: 12,
                  width: "calc(100vw - 24px)",
                  height: "calc(100vh - 24px)",
                }
              : {
                  left: winRect.x,
                  top: winRect.y,
                  width: winRect.width,
                  height: winRect.height,
                }
          }
          className="rounded-xl border-zinc-800 shadow-2xl backdrop-blur-xl fixed z-50 flex flex-col overflow-hidden border bg-background/98"
        >
          <div onPointerDown={onTitlePointerDown} className={cn("gap-2 px-3 py-2 flex items-center justify-between border-b border-border/70 bg-accent/30 select-none", !isMaximized && "cursor-move")}>
            <div className="min-w-0 gap-2 flex items-center">
              <div className="size-6 border-zinc-700 bg-zinc-900 text-zinc-200 flex shrink-0 items-center justify-center rounded-md border">
                <IconTool className="size-3.5" />
              </div>
              <span className="text-xs font-semibold truncate font-mono text-foreground">Eleuthia DevTools</span>
              <span className="rounded border-zinc-700 bg-zinc-800/80 px-1.5 py-0.5 font-semibold text-zinc-300 border font-mono text-[9px] uppercase">DEV</span>
            </div>

            <div className="gap-1 flex items-center">
              <Tooltip>
                <TooltipTrigger>
                  <button
                    type="button"
                    onClick={() => setIsMaximized((v) => !v)}
                    aria-label={isMaximized ? "Restore window" : "Maximize window"}
                    className="p-1 rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  >
                    {isMaximized ? <IconMinimize className="size-3.5" /> : <IconMaximize className="size-3.5" />}
                  </button>
                </TooltipTrigger>
                <TooltipContent>{isMaximized ? "Restore window" : "Maximize window"}</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger>
                  <button type="button" onClick={() => setIsOpen(false)} aria-label="Close DevTools" className="p-1 rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
                    <IconX className="size-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>Close DevTools (Ctrl+Shift+D)</TooltipContent>
              </Tooltip>
            </div>
          </div>

          <div className="gap-1 px-2 py-1.5 flex items-center overflow-x-auto border-b border-border/70 bg-accent/15">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "gap-1.5 px-2.5 py-1 flex shrink-0 items-center rounded-md font-mono text-[11px] transition-colors",
                  activeTab === tab.id ? "font-semibold shadow-xs bg-background text-foreground" : "text-muted-foreground hover:bg-accent/50 hover:text-foreground"
                )}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span
                    className={cn("py-0.2 rounded px-1 font-bold text-[9px]", tab.badgeTone === "rose" ? "bg-rose-500/20 text-rose-400" : tab.badgeTone === "amber" ? "bg-amber-500/20 text-amber-400" : "bg-accent text-muted-foreground")}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-hidden">
            {activeTab === "network" && <NetworkPanel />}
            {activeTab === "timing" && <TimingPanel />}
            {activeTab === "api" && <ApiCallerPanel />}
            {activeTab === "notifications" && <NotificationsPanel />}
            {activeTab === "alerts" && <AlertsPanel />}
            {activeTab === "console" && <ConsolePanel />}
            {activeTab === "state" && <StatePanel appState={appState} />}
            {activeTab === "storage" && <StoragePanel />}
            {activeTab === "inspector" && <InspectorPanel />}
            {activeTab === "seo" && <SeoPanel metadata={metadata} diagnostics={diagnostics} warnCount={warnCount} refresh={refresh} />}
          </div>

          {!isMaximized && (
            <Tooltip>
              <TooltipTrigger className="end-0 bottom-0 absolute">
                <div onPointerDown={onResizePointerDown} aria-label="Drag to resize" className="size-4 cursor-nwse-resize">
                  <svg viewBox="0 0 12 12" className="p-0.5 size-full text-muted-foreground/60" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M10 4L4 10M10 8L8 10" />
                  </svg>
                </div>
              </TooltipTrigger>
              <TooltipContent>Drag to resize</TooltipContent>
            </Tooltip>
          )}
        </div>
      )}
    </div>
  )
}
