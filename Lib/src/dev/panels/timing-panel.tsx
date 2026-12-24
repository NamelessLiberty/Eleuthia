"use client"

import React, { useMemo, useState } from "react"
import { IconActivity, IconClock, IconTrash } from "@NamelessLiberty/hephaestus/icons"
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, cn } from "@NamelessLiberty/hephaestus"
import { clearNetworkLogs, clearResourceTimings, useDevLogs } from "../dev-interceptors"
import type { ServerTimingMetric } from "../types"

interface TimingItem {
  id: string
  source: "fetch" | "resource"
  method?: string
  path: string
  status?: number | null
  totalDurationMs: number | null
  timestamp: number
  metrics: ServerTimingMetric[]
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  })
}

export function TimingPanel() {
  const { network, resourceTimings } = useDevLogs()
  const [sourceFilter, setSourceFilter] = useState<"all" | "fetch" | "resource">("all")

  const items = useMemo<TimingItem[]>(() => {
    const fetchItems: TimingItem[] = network
      .filter((n) => !n.pending)
      .map((n) => ({
        id: `fetch-${n.id}`,
        source: "fetch",
        method: n.method,
        path: n.path,
        status: n.status,
        totalDurationMs: n.durationMs,
        timestamp: n.timestamp,
        metrics:
          n.serverTiming.length > 0
            ? n.serverTiming
            : n.durationMs !== null
              ? [{ name: "total", durationMs: n.durationMs, description: "Client round-trip" }]
              : [],
      }))

    const resItems: TimingItem[] = resourceTimings.map((r) => ({
      id: `res-${r.id}`,
      source: "resource",
      path: r.path,
      totalDurationMs: r.durationMs,
      timestamp: r.timestamp,
      metrics: r.serverTiming,
    }))

    return [...fetchItems, ...resItems]
      .filter((item) => sourceFilter === "all" || item.source === sourceFilter)
      .sort((a, b) => b.timestamp - a.timestamp)
  }, [network, resourceTimings, sourceFilter])

  const handleClear = () => {
    clearResourceTimings()
    if (sourceFilter === "fetch") {
      clearNetworkLogs()
    }
  }

  return (
    <div className="min-h-0 flex h-full flex-col">
      <div className="gap-2 px-3 py-2 flex flex-wrap items-center justify-between border-b border-border/70">
        <div className="gap-2 flex items-center">
          <div className="p-0.5 flex items-center rounded-md border border-border bg-accent/40 text-[11px]">
            {(["all", "fetch", "resource"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSourceFilter(s)}
                className={cn("rounded px-2 py-0.5 font-mono capitalize transition-colors", sourceFilter === s ? "shadow-xs bg-background text-foreground" : "text-muted-foreground hover:text-foreground")}
              >
                {s}
              </button>
            ))}
          </div>
          <Badge>{items.length} entries</Badge>
        </div>

        <Button variant="ghost" onClick={handleClear}>
          <IconTrash className="size-3.5" />
          <span>Clear</span>
        </Button>
      </div>

      <div className="min-h-0 space-y-2.5 p-3 flex-1 overflow-y-auto">
        {items.length === 0 ? (
          <div className="gap-1.5 p-6 flex h-full flex-col items-center justify-center text-center">
            <IconClock className="size-6 text-muted-foreground/60" />
            <p className="text-xs font-mono text-muted-foreground">No Elysia Server-Timing metrics captured yet.</p>
            <p className="text-[11px] text-muted-foreground/70">Requests returning a Server-Timing header or PerformanceResourceTiming serverTiming entries will appear here.</p>
          </div>
        ) : (
          items.map((item) => {
            const maxMetricMs = Math.max(1, ...item.metrics.map((m) => m.durationMs ?? 0), item.totalDurationMs ?? 0)
            return (
              <Card key={item.id}>
                <CardHeader className="py-2.5">
                  <div className="gap-2 flex items-center justify-between">
                    <div className="min-w-0 gap-2 flex items-center">
                      <IconActivity className="size-3.5 text-violet-400 shrink-0" />
                      {item.method && <span className="font-bold text-sky-400 font-mono text-[10px]">{item.method}</span>}
                      <CardTitle className="text-xs truncate font-mono">{item.path}</CardTitle>
                    </div>
                    <div className="gap-2 flex shrink-0 items-center font-mono text-[10px]">
                      <Badge>{item.source}</Badge>
                      {item.totalDurationMs !== null && <span className="text-muted-foreground">{item.totalDurationMs} ms</span>}
                      <span className="text-muted-foreground/70">{formatTime(item.timestamp)}</span>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-1.5">
                  {item.metrics.map((metric, idx) => {
                    const pct = metric.durationMs !== null ? Math.min(100, Math.max(2, (metric.durationMs / maxMetricMs) * 100)) : 0
                    return (
                      <div key={`${metric.name}-${idx}`} className="space-y-1 font-mono text-[11px]">
                        <div className="gap-2 flex items-center justify-between">
                          <span className="truncate text-foreground">
                            {metric.name}
                            {metric.description ? <span className="ms-1.5 text-muted-foreground">({metric.description})</span> : null}
                          </span>
                          <span className="text-violet-400 shrink-0">{metric.durationMs !== null ? `${metric.durationMs.toFixed(2)} ms` : "—"}</span>
                        </div>
                        {metric.durationMs !== null && (
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-accent">
                            <div className="bg-violet-500 h-full rounded-full" style={{ width: `${pct}%` }} />
                          </div>
                        )}
                      </div>
                    )
                  })}
                </CardContent>
              </Card>
            )
          })
        )}
      </div>
    </div>
  )
}
