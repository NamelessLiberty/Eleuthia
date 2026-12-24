"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { IconCheck, IconChevronDown, IconChevronRight, IconCopy, IconPlayerPlay, IconRefresh, IconSearch, IconX } from "@NamelessLiberty/hephaestus/icons"
import { Button, Input, Tooltip, TooltipContent, TooltipTrigger, cn } from "@NamelessLiberty/hephaestus"
import { collectReactComponents, safeSerialize, type HookKind, type InspectedComponent, type InspectedHook } from "../react-fiber-inspector"

export interface StatePanelAppState {
  session?: unknown
  authStatus?: string
  onRefreshSession?: () => void
  user?: { username?: string } | null
  onRefreshUser?: () => void
  wsConnected?: boolean
  onReconnectWs?: () => void
}

type StateSubTab = "hooks" | "app"
type HookFilter = "all" | "state" | "memo" | "effect" | "ref"

function hookBadgeClass(kind: HookKind): string {
  switch (kind) {
    case "useState":
    case "useReducer":
      return "border-sky-500/30 bg-sky-500/15 text-sky-400"
    case "useMemo":
    case "useCallback":
      return "border-violet-500/30 bg-violet-500/15 text-violet-400"
    case "useEffect":
    case "useLayoutEffect":
      return "border-amber-500/30 bg-amber-500/15 text-amber-400"
    case "useRef":
      return "border-emerald-500/30 bg-emerald-500/15 text-emerald-400"
    default:
      return "border-border bg-accent text-muted-foreground"
  }
}

function matchesHookFilter(hook: InspectedHook, filter: HookFilter): boolean {
  if (filter === "all") return true
  if (filter === "state") return hook.kind === "useState" || hook.kind === "useReducer"
  if (filter === "memo") return hook.kind === "useMemo" || hook.kind === "useCallback"
  if (filter === "effect") return hook.kind === "useEffect" || hook.kind === "useLayoutEffect"
  if (filter === "ref") return hook.kind === "useRef"
  return true
}

function HookRow({ hook, onTriggered }: { hook: InspectedHook; onTriggered: () => void }) {
  const [expanded, setExpanded] = useState(false)
  const [justTriggered, setJustTriggered] = useState(false)
  const isMultiline = hook.preview.includes("\n") || hook.preview.length > 80

  const handleTrigger = (e: React.MouseEvent) => {
    e.stopPropagation()
    hook.triggerEffect?.()
    setJustTriggered(true)
    setTimeout(() => setJustTriggered(false), 1200)
    onTriggered()
  }

  return (
    <div className="px-3 py-1.5 border-t border-border/40 font-mono text-[11px]">
      <div className="gap-2 flex items-start justify-between">
        <div onClick={() => isMultiline && setExpanded((v) => !v)} className={cn("min-w-0 gap-2 flex flex-1 items-start", isMultiline && "cursor-pointer")}>
          <span className="w-5 shrink-0 text-[10px] text-muted-foreground">#{hook.index}</span>
          <span className={cn("py-0.2 rounded px-1.5 font-semibold shrink-0 border text-[10px]", hookBadgeClass(hook.kind))}>{hook.kind}</span>
          {hook.varName && <span className="font-semibold text-emerald-300 shrink-0">{hook.varName}</span>}
          <span className={cn("min-w-0 flex-1 break-all text-foreground/90", !expanded && "line-clamp-2")}>{hook.preview}</span>
        </div>

        {hook.canTrigger && (
          <Button variant="ghost" size="xs" onClick={handleTrigger} aria-label={`Trigger ${hook.kind} #${hook.index}`}>
            {justTriggered ? (
              <>
                <IconCheck className="size-3 text-emerald-400" />
                <span className="text-emerald-400">Ran</span>
              </>
            ) : (
              <>
                <IconPlayerPlay className="size-3" />
                <span>Run</span>
              </>
            )}
          </Button>
        )}
      </div>

      {expanded && isMultiline && <pre className="mt-1.5 max-h-52 rounded p-2 leading-relaxed overflow-auto border border-border/60 bg-background/80 text-[10px] whitespace-pre-wrap text-foreground">{hook.preview}</pre>}
    </div>
  )
}

function ComponentHookCard({ comp, hookFilter, onRefresh }: { comp: InspectedComponent; hookFilter: HookFilter; onRefresh: () => void }) {
  const [open, setOpen] = useState(false)
  const [showProps, setShowProps] = useState(false)

  const visibleHooks = useMemo(() => comp.hooks.filter((h) => matchesHookFilter(h, hookFilter)), [comp.hooks, hookFilter])

  if (visibleHooks.length === 0) return null

  const stateCount = visibleHooks.filter((h) => h.kind === "useState" || h.kind === "useReducer").length
  const memoCount = visibleHooks.filter((h) => h.kind === "useMemo" || h.kind === "useCallback").length
  const effectCount = visibleHooks.filter((h) => h.kind === "useEffect" || h.kind === "useLayoutEffect").length

  return (
    <div className="rounded-lg border border-border/70 bg-accent/20">
      <div onClick={() => setOpen((v) => !v)} className="gap-2 px-3 py-2 flex cursor-pointer items-center justify-between hover:bg-accent/40">
        <div className="min-w-0 gap-2 flex items-center">
          {open ? <IconChevronDown className="size-3.5 shrink-0 text-muted-foreground" /> : <IconChevronRight className="size-3.5 shrink-0 text-muted-foreground" />}
          <span className="text-xs font-semibold truncate font-mono text-foreground">&lt;{comp.name} /&gt;</span>
        </div>

        <div className="gap-1 flex shrink-0 items-center font-mono text-[10px]">
          {stateCount > 0 && <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-sky-400">{stateCount} state</span>}
          {memoCount > 0 && <span className="rounded bg-violet-500/15 px-1.5 py-0.5 text-violet-400">{memoCount} memo</span>}
          {effectCount > 0 && <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-400">{effectCount} effect</span>}
        </div>
      </div>

      {open && (
        <div>
          {Object.keys(comp.propsPreview).length > 0 && (
            <div className="px-3 py-1 border-t border-border/40">
              <button type="button" onClick={() => setShowProps((v) => !v)} className="font-mono text-[10px] text-muted-foreground hover:text-foreground">
                {showProps ? "Hide props" : `Show props (${Object.keys(comp.propsPreview).length})`}
              </button>
              {showProps && <pre className="mt-1 max-h-40 rounded p-2 overflow-auto border border-border/60 bg-background/80 font-mono text-[10px] whitespace-pre-wrap">{safeSerialize(comp.propsPreview)}</pre>}
            </div>
          )}

          {visibleHooks.map((hook) => (
            <HookRow key={`${comp.id}-${hook.index}`} hook={hook} onTriggered={() => setTimeout(onRefresh, 60)} />
          ))}
        </div>
      )}
    </div>
  )
}

function JsonSection({ title, badge, data, defaultOpen = false, action }: { title: string; badge?: React.ReactNode; data: unknown; defaultOpen?: boolean; action?: React.ReactNode }) {
  const [open, setOpen] = useState(defaultOpen)
  const [copied, setCopied] = useState(false)

  const json = useMemo(() => {
    try {
      return JSON.stringify(data, null, 2)
    } catch {
      return String(data)
    }
  }, [data])

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation()
    await navigator.clipboard.writeText(json)
    setCopied(true)
    setTimeout(() => setCopied(false), 1200)
  }

  return (
    <div className="rounded-lg border border-border/70 bg-accent/20">
      <div onClick={() => setOpen((v) => !v)} className="gap-2 px-3 py-2 flex cursor-pointer items-center justify-between hover:bg-accent/40">
        <div className="min-w-0 gap-2 flex items-center">
          {open ? <IconChevronDown className="size-3.5 shrink-0 text-muted-foreground" /> : <IconChevronRight className="size-3.5 shrink-0 text-muted-foreground" />}
          <span className="text-xs font-semibold font-mono text-foreground">{title}</span>
          {badge}
        </div>
        <div className="gap-1 flex items-center">
          {action}
          <Tooltip delayDuration={200}>
            <TooltipTrigger>
              <button type="button" onClick={handleCopy} aria-label="Copy JSON" className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground">
                {copied ? <IconCheck className="size-3.5 text-emerald-400" /> : <IconCopy className="size-3.5" />}
              </button>
            </TooltipTrigger>
            <TooltipContent>{copied ? "Copied" : "Copy JSON"}</TooltipContent>
          </Tooltip>
        </div>
      </div>

      {open && <pre className="max-h-64 p-2.5 leading-relaxed overflow-auto border-t border-border/60 bg-background/70 font-mono text-[11px] whitespace-pre-wrap text-foreground">{json}</pre>}
    </div>
  )
}

export function StatePanel({ appState }: { appState?: StatePanelAppState }) {
  const [subTab, setSubTab] = useState<StateSubTab>("hooks")
  const [components, setComponents] = useState<InspectedComponent[]>([])
  const [query, setQuery] = useState("")
  const [hookFilter, setHookFilter] = useState<HookFilter>("all")

  const pathname = typeof window !== "undefined" ? window.location.pathname : ""
  const search = typeof window !== "undefined" ? window.location.search : ""
  const session = appState?.session ?? null
  const authStatus = appState?.authStatus ?? "unknown"
  const user = appState?.user ?? null
  const wsConnected = appState?.wsConnected ?? false

  const refreshTree = useCallback(() => {
    try {
      setComponents(collectReactComponents())
    } catch {
      setComponents([])
    }
  }, [])

  useEffect(() => {
    if (subTab === "hooks") {
      refreshTree()
    }
  }, [subTab, pathname, refreshTree])

  const filteredComponents = useMemo(() => {
    const q = query.trim().toLowerCase()
    return components.filter((c) => {
      const hasMatchingHook = c.hooks.some((h) => matchesHookFilter(h, hookFilter))
      if (!hasMatchingHook) return false
      if (!q) return true
      return c.name.toLowerCase().includes(q) || c.hooks.some((h) => h.preview.toLowerCase().includes(q) || (h.varName?.toLowerCase().includes(q) ?? false))
    })
  }, [components, query, hookFilter])

  const routeInfo = {
    pathname,
    searchParams: Object.fromEntries(new URLSearchParams(search).entries()),
    origin: typeof window !== "undefined" ? window.location.origin : "",
  }

  return (
    <div className="min-h-0 flex h-full flex-col">
      <div className="gap-2 px-3 py-2 flex items-center justify-between border-b border-border/70">
        <div className="p-0.5 flex items-center rounded-md border border-border bg-accent/40 text-[11px]">
          <button
            type="button"
            onClick={() => setSubTab("hooks")}
            className={cn("rounded px-2.5 py-0.5 font-mono transition-colors", subTab === "hooks" ? "font-semibold shadow-xs bg-background text-foreground" : "text-muted-foreground hover:text-foreground")}
          >
            React Hooks ({components.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("app")}
            className={cn("rounded px-2.5 py-0.5 font-mono transition-colors", subTab === "app" ? "font-semibold shadow-xs bg-background text-foreground" : "text-muted-foreground hover:text-foreground")}
          >
            App &amp; Auth
          </button>
        </div>

        {subTab === "hooks" && (
          <Button variant="ghost" onClick={refreshTree} aria-label="Refresh React fiber tree">
            <IconRefresh className="size-3.5" />
            <span>Refresh</span>
          </Button>
        )}
      </div>

      {subTab === "hooks" ? (
        <div className="min-h-0 flex flex-1 flex-col">
          <div className="gap-2 px-3 py-2 flex flex-wrap items-center border-b border-border/60">
            <div className="relative min-w-[150px] flex-1">
              <IconSearch className="start-2.5 size-3.5 pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input size="s" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter components or values..." className="ps-8 pe-7 font-mono" />
              {query && (
                <button type="button" onClick={() => setQuery("")} className="end-2 absolute top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  <IconX className="size-3" />
                </button>
              )}
            </div>

            <div className="p-0.5 flex items-center rounded-md border border-border bg-accent/40 text-[11px]">
              {(["all", "state", "memo", "effect", "ref"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setHookFilter(f)}
                  className={cn("rounded px-2 py-0.5 font-mono capitalize transition-colors", hookFilter === f ? "shadow-xs bg-background text-foreground" : "text-muted-foreground hover:text-foreground")}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="min-h-0 space-y-2 p-3 flex-1 overflow-y-auto">
            {filteredComponents.length === 0 ? (
              <div className="gap-1 p-6 text-xs flex h-full flex-col items-center justify-center text-center font-mono text-muted-foreground">
                <p>No matching React components with hooks found.</p>
                <p className="text-[11px] opacity-70">Click Refresh after interacting with the page.</p>
              </div>
            ) : (
              filteredComponents.map((comp) => <ComponentHookCard key={comp.id} comp={comp} hookFilter={hookFilter} onRefresh={refreshTree} />)
            )}
          </div>
        </div>
      ) : (
        <div className="min-h-0 space-y-3 p-3 flex-1 overflow-y-auto">
          <div className="gap-2 sm:grid-cols-3 grid grid-cols-2">
            <div className="px-3 py-2 rounded-lg border border-border/70 bg-accent/20">
              <div className="font-medium text-[10px] text-muted-foreground uppercase">Auth Status</div>
              <div className="mt-0.5 gap-1.5 text-xs font-semibold flex items-center font-mono">
                <span className={cn("size-2 rounded-full", authStatus === "authenticated" ? "bg-emerald-500" : authStatus === "loading" ? "bg-amber-500" : "bg-zinc-500")} />
                <span>{authStatus}</span>
              </div>
            </div>

            <div className="px-3 py-2 rounded-lg border border-border/70 bg-accent/20">
              <div className="font-medium text-[10px] text-muted-foreground uppercase">WebSocket</div>
              <div className="mt-0.5 gap-1 text-xs font-semibold flex items-center justify-between font-mono">
                <span className="gap-1.5 flex items-center">
                  <span className={cn("size-2 rounded-full", wsConnected ? "bg-emerald-500" : "bg-rose-500")} />
                  <span>{wsConnected ? "Connected" : "Disconnected"}</span>
                </span>
                {appState?.onReconnectWs && (
                  <Tooltip delayDuration={200}>
                    <TooltipTrigger>
                      <button type="button" onClick={() => appState.onReconnectWs?.()} aria-label="Reconnect WebSocket" className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground">
                        <IconRefresh className="size-3" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent>Reconnect WebSocket</TooltipContent>
                  </Tooltip>
                )}
              </div>
            </div>

            <div className="px-3 py-2 sm:col-span-1 col-span-2 rounded-lg border border-border/70 bg-accent/20">
              <div className="font-medium text-[10px] text-muted-foreground uppercase">User</div>
              <div className="mt-0.5 text-xs font-semibold truncate font-mono">{user?.username || (session as { user?: { username?: string } } | null)?.user?.username || "Guest"}</div>
            </div>
          </div>

          <JsonSection title="Route & Environment" data={routeInfo} defaultOpen={true} />

          <JsonSection
            title="Session"
            badge={<span className="rounded px-1.5 py-0.5 bg-accent font-mono text-[10px] text-muted-foreground">{authStatus}</span>}
            data={session}
            action={
              <Button
                variant="ghost"
                size="xs"
                onClick={(e) => {
                  e.stopPropagation()
                  appState?.onRefreshSession?.()
                }}
                aria-label="Refresh session"
              >
                <IconRefresh className="size-3" />
              </Button>
            }
          />

          <JsonSection
            title="User Context"
            data={user}
            action={
              <Button
                variant="ghost"
                size="xs"
                onClick={(e) => {
                  e.stopPropagation()
                  appState?.onRefreshUser?.()
                }}
                aria-label="Refresh user"
              >
                <IconRefresh className="size-3" />
              </Button>
            }
          />
        </div>
      )}
    </div>
  )
}
