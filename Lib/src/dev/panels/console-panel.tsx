"use client"

import React, { useMemo, useState } from "react"
import { IconAlertCircle, IconAlertTriangle, IconCheck, IconCopy, IconInfoCircle, IconSearch, IconTerminal, IconTrash, IconX } from "@NamelessLiberty/hephaestus/icons"
import { Button, Input, Tooltip, TooltipContent, TooltipTrigger, cn } from "@NamelessLiberty/hephaestus"
import { clearConsoleLogs, useDevLogs, type ConsoleLevel, type ConsoleLogEntry } from "../dev-interceptors"

type LevelFilter = "all" | ConsoleLevel

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  })
}

function LevelIcon({ level }: { level: ConsoleLevel }) {
  switch (level) {
    case "error":
      return <IconAlertCircle className="size-3.5 text-rose-400 shrink-0" />
    case "warn":
      return <IconAlertTriangle className="size-3.5 text-amber-400 shrink-0" />
    case "info":
      return <IconInfoCircle className="size-3.5 text-sky-400 shrink-0" />
    default:
      return <IconTerminal className="size-3.5 shrink-0 text-muted-foreground" />
  }
}

function ConsoleRow({ entry }: { entry: ConsoleLogEntry }) {
  const [expanded, setExpanded] = useState(false)
  const [copied, setCopied] = useState(false)
  const hasDetails = entry.args.length > 1 || Boolean(entry.stack)

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation()
    const payload = [entry.args.join(" "), entry.stack].filter(Boolean).join("\n")
    await navigator.clipboard.writeText(payload)
    setCopied(true)
    setTimeout(() => setCopied(false), 1200)
  }

  return (
    <div className={cn("px-3 py-2 border-b border-border/50 font-mono text-[11px]", entry.level === "error" && "bg-rose-500/5", entry.level === "warn" && "bg-amber-500/5")}>
      <div onClick={() => hasDetails && setExpanded((v) => !v)} className={cn("gap-2 flex items-start", hasDetails && "cursor-pointer")}>
        <div className="mt-0.5">
          <LevelIcon level={entry.level} />
        </div>
        <div className="min-w-0 flex-1 break-words whitespace-pre-wrap text-foreground">{entry.message || "(empty)"}</div>
        <span className="shrink-0 text-[10px] text-muted-foreground">{formatTime(entry.timestamp)}</span>
        <Tooltip delayDuration={200}>
          <TooltipTrigger className="shrink-0">
            <button type="button" onClick={handleCopy} aria-label="Copy log" className="rounded p-0.5 shrink-0 text-muted-foreground hover:bg-accent hover:text-foreground">
              {copied ? <IconCheck className="size-3 text-emerald-400" /> : <IconCopy className="size-3" />}
            </button>
          </TooltipTrigger>
          <TooltipContent>{copied ? "Copied" : "Copy log"}</TooltipContent>
        </Tooltip>
      </div>

      {expanded && (
        <div className="mt-2 space-y-1.5 ps-5">
          {entry.args.length > 1 && <pre className="rounded p-2 overflow-x-auto border border-border/60 bg-background/70 text-[10px] whitespace-pre-wrap text-muted-foreground">{entry.args.slice(1).join("\n")}</pre>}
          {entry.stack && <pre className="rounded border-rose-500/20 bg-rose-500/5 p-2 text-rose-300 overflow-x-auto border text-[10px] whitespace-pre-wrap">{entry.stack}</pre>}
        </div>
      )}
    </div>
  )
}

export function ConsolePanel() {
  const { console: logs } = useDevLogs()
  const [query, setQuery] = useState("")
  const [levelFilter, setLevelFilter] = useState<LevelFilter>("all")

  const counts = useMemo(() => {
    let error = 0
    let warn = 0
    for (const l of logs) {
      if (l.level === "error") error++
      else if (l.level === "warn") warn++
    }
    return { error, warn }
  }, [logs])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return logs.filter((entry) => {
      if (levelFilter !== "all" && entry.level !== levelFilter) return false
      if (!q) return true
      return entry.message.toLowerCase().includes(q) || entry.args.some((a) => a.toLowerCase().includes(q)) || (entry.stack?.toLowerCase().includes(q) ?? false)
    })
  }, [logs, query, levelFilter])

  return (
    <div className="min-h-0 flex h-full flex-col">
      <div className="gap-2 px-3 py-2 flex flex-wrap items-center border-b border-border/70">
        <div className="relative min-w-[160px] flex-1">
          <IconSearch className="start-2.5 size-3.5 pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input size="s" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter console logs..." className="ps-8 pe-7 font-mono" />
          {query && (
            <button type="button" onClick={() => setQuery("")} className="end-2 absolute top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
              <IconX className="size-3" />
            </button>
          )}
        </div>

        <div className="p-0.5 flex items-center rounded-md border border-border bg-accent/40 text-[11px]">
          {(["all", "error", "warn", "info", "log"] as const).map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setLevelFilter(lvl)}
              className={cn("gap-1 rounded px-2 py-0.5 flex items-center font-mono capitalize transition-colors", levelFilter === lvl ? "shadow-xs bg-background text-foreground" : "text-muted-foreground hover:text-foreground")}
            >
              <span>{lvl}</span>
              {lvl === "error" && counts.error > 0 && <span className="rounded bg-rose-500/20 px-1 text-rose-400 text-[9px]">{counts.error}</span>}
              {lvl === "warn" && counts.warn > 0 && <span className="rounded bg-amber-500/20 px-1 text-amber-400 text-[9px]">{counts.warn}</span>}
            </button>
          ))}
        </div>

        <Button variant="ghost" onClick={clearConsoleLogs}>
          <IconTrash className="size-3.5" />
          <span>Clear</span>
        </Button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {filtered.length === 0 ? (
          <div className="gap-1 p-6 flex h-full flex-col items-center justify-center text-center">
            <p className="text-xs font-mono text-muted-foreground">No console output matching filter.</p>
          </div>
        ) : (
          filtered.map((entry) => <ConsoleRow key={entry.id} entry={entry} />)
        )}
      </div>
    </div>
  )
}
