"use client"

import React, { useMemo, useState } from "react"
import { IconCheck, IconCopy, IconPlayerPlay, IconSearch, IconTrash, IconX } from "@NamelessLiberty/hephaestus/icons"
import { Button, Input, cn } from "@NamelessLiberty/hephaestus"
import { buildCurlCommand, clearNetworkLogs, replayNetworkRequest, useDevLogs, type NetworkLogEntry } from "../dev-interceptors"

type StatusFilter = "all" | "ok" | "error"
type DetailTab = "response" | "request" | "headers" | "timing"

function formatTime(ts: number): string {
  const d = new Date(ts)
  return d.toLocaleTimeString([], {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  })
}

function StatusBadge({ entry }: { entry: NetworkLogEntry }) {
  if (entry.pending) {
    return <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-400 font-mono text-[10px]">...</span>
  }
  const status = entry.status ?? 0
  const color =
    status >= 200 && status < 300 ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/25" : status >= 400 || status === 0 ? "bg-rose-500/15 text-rose-400 border-rose-500/25" : "bg-amber-500/15 text-amber-400 border-amber-500/25"

  return <span className={cn("rounded px-1.5 py-0.5 font-semibold border font-mono text-[10px]", color)}>{status === 0 ? "ERR" : status}</span>
}

function MethodBadge({ method }: { method: string }) {
  const color = method === "GET" ? "text-sky-400" : method === "POST" ? "text-emerald-400" : method === "PUT" || method === "PATCH" ? "text-amber-400" : method === "DELETE" ? "text-rose-400" : "text-zinc-400"

  return <span className={cn("w-11 font-bold shrink-0 font-mono text-[10px]", color)}>{method}</span>
}

export function NetworkPanel() {
  const { network } = useDevLogs()
  const [query, setQuery] = useState("")
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all")
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detailTab, setDetailTab] = useState<DetailTab>("response")
  const [copiedCurl, setCopiedCurl] = useState(false)
  const [replaying, setReplaying] = useState(false)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return network.filter((entry) => {
      if (statusFilter === "ok" && (!entry.ok || entry.pending)) return false
      if (statusFilter === "error" && (entry.ok || entry.pending)) return false
      if (!q) return true
      return entry.path.toLowerCase().includes(q) || entry.method.toLowerCase().includes(q) || String(entry.status ?? "").includes(q)
    })
  }, [network, query, statusFilter])

  const selected = useMemo(() => filtered.find((e) => e.id === selectedId) ?? filtered[0] ?? null, [filtered, selectedId])

  const handleCopyCurl = async () => {
    if (!selected) return
    await navigator.clipboard.writeText(buildCurlCommand(selected))
    setCopiedCurl(true)
    setTimeout(() => setCopiedCurl(false), 1500)
  }

  const handleReplay = async () => {
    if (!selected || replaying) return
    setReplaying(true)
    try {
      await replayNetworkRequest(selected)
    } catch {
      // Captured by interceptor
    } finally {
      setReplaying(false)
    }
  }

  return (
    <div className="min-h-0 flex h-full flex-col">
      <div className="gap-2 px-3 py-2 flex flex-wrap items-center border-b border-border/70">
        <div className="relative min-w-[160px] flex-1">
          <IconSearch className="start-2.5 size-3.5 pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input size="s" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter /elysia/* routes..." className="ps-8 pe-7 font-mono" />
          {query && (
            <button type="button" onClick={() => setQuery("")} className="end-2 absolute top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
              <IconX className="size-3" />
            </button>
          )}
        </div>

        <div className="p-0.5 flex items-center rounded-md border border-border bg-accent/40 text-[11px]">
          {(["all", "ok", "error"] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setStatusFilter(f)}
              className={cn("rounded px-2 py-0.5 font-mono capitalize transition-colors", statusFilter === f ? "shadow-xs bg-background text-foreground" : "text-muted-foreground hover:text-foreground")}
            >
              {f}
            </button>
          ))}
        </div>

        <Button variant="ghost" onClick={clearNetworkLogs} aria-label="Clear network logs">
          <IconTrash className="size-3.5" />
          <span>Clear</span>
        </Button>
      </div>

      {filtered.length === 0 ? (
        <div className="gap-1 p-6 flex flex-1 flex-col items-center justify-center text-center">
          <p className="text-xs font-mono text-muted-foreground">No /elysia/* requests captured yet.</p>
          <p className="text-[11px] text-muted-foreground/70">API calls made via Elysia will appear here automatically.</p>
        </div>
      ) : (
        <div className="min-h-0 md:grid-cols-2 md:divide-x md:divide-y-0 grid flex-1 grid-cols-1 divide-y divide-border/70">
          <div className="min-h-0 overflow-y-auto">
            {filtered.map((entry) => {
              const isSelected = selected?.id === entry.id
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => setSelectedId(entry.id)}
                  className={cn("gap-2 px-3 py-2 flex w-full items-center border-b border-border/40 text-start transition-colors hover:bg-accent/50", isSelected && "bg-accent/80")}
                >
                  <MethodBadge method={entry.method} />
                  <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-foreground">{entry.path}</span>
                  {entry.serverTiming.length > 0 && <span className="rounded bg-violet-500/15 px-1 py-0.5 text-violet-400 font-mono text-[9px]">{entry.serverTiming.length}T</span>}
                  <StatusBadge entry={entry} />
                  <span className="w-12 shrink-0 text-end font-mono text-[10px] text-muted-foreground">{entry.durationMs !== null ? `${entry.durationMs}ms` : "..."}</span>
                </button>
              )
            })}
          </div>

          {selected && (
            <div className="min-h-0 flex flex-col bg-accent/10">
              <div className="gap-2 px-3 py-1.5 flex items-center justify-between border-b border-border/60">
                <div className="gap-1 flex items-center">
                  {(["response", "request", "headers", "timing"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setDetailTab(t)}
                      className={cn("rounded px-2 py-1 font-mono text-[11px] capitalize transition-colors", detailTab === t ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground")}
                    >
                      {t === "timing" ? `Timing${selected.serverTiming.length > 0 ? ` (${selected.serverTiming.length})` : ""}` : t}
                    </button>
                  ))}
                </div>

                <div className="gap-1 flex items-center">
                  <Button variant="ghost" size="xs" onClick={handleCopyCurl} aria-label="Copy as cURL">
                    {copiedCurl ? <IconCheck className="size-3 text-emerald-400" /> : <IconCopy className="size-3" />}
                    <span>cURL</span>
                  </Button>
                  <Button variant="ghost" size="xs" onClick={handleReplay} disabled={replaying} aria-label="Replay request">
                    <IconPlayerPlay className="size-3" />
                    <span>Replay</span>
                  </Button>
                </div>
              </div>

              <div className="min-h-0 p-3 flex-1 overflow-y-auto">
                <div className="mb-2 gap-2 flex items-center justify-between text-[10px] text-muted-foreground">
                  <span className="truncate font-mono">{selected.url}</span>
                  <span className="shrink-0 font-mono">{formatTime(selected.timestamp)}</span>
                </div>

                {detailTab === "response" && (
                  <pre className="p-2.5 leading-relaxed overflow-x-auto rounded-md border border-border/60 bg-background/70 font-mono text-[11px] whitespace-pre-wrap text-foreground">
                    {selected.error ? `Error: ${selected.error}` : selected.responseBody || "(empty response body)"}
                  </pre>
                )}

                {detailTab === "request" && (
                  <pre className="p-2.5 leading-relaxed overflow-x-auto rounded-md border border-border/60 bg-background/70 font-mono text-[11px] whitespace-pre-wrap text-foreground">{selected.requestBody || "(no request body)"}</pre>
                )}

                {detailTab === "headers" && (
                  <div className="space-y-3 font-mono text-[11px]">
                    <div>
                      <div className="mb-1 font-semibold text-muted-foreground">Response Headers</div>
                      <pre className="p-2 overflow-x-auto rounded-md border border-border/60 bg-background/70 text-[10px] whitespace-pre-wrap">
                        {Object.keys(selected.responseHeaders).length > 0 ? JSON.stringify(selected.responseHeaders, null, 2) : "(none)"}
                      </pre>
                    </div>
                    <div>
                      <div className="mb-1 font-semibold text-muted-foreground">Request Headers</div>
                      <pre className="p-2 overflow-x-auto rounded-md border border-border/60 bg-background/70 text-[10px] whitespace-pre-wrap">
                        {Object.keys(selected.requestHeaders).length > 0 ? JSON.stringify(selected.requestHeaders, null, 2) : "(none)"}
                      </pre>
                    </div>
                  </div>
                )}

                {detailTab === "timing" && (
                  <div className="space-y-2 font-mono text-[11px]">
                    {selected.serverTiming.length === 0 ? (
                      <div className="p-4 rounded-md border border-border/60 bg-background/70 text-center text-muted-foreground">No Server-Timing header on this response.</div>
                    ) : (
                      selected.serverTiming.map((metric, idx) => (
                        <div key={`${metric.name}-${idx}`} className="p-2.5 rounded-md border border-border/60 bg-background/70">
                          <div className="gap-2 flex items-center justify-between">
                            <span className="font-semibold text-foreground">{metric.name}</span>
                            <span className="text-violet-400">{metric.durationMs !== null ? `${metric.durationMs.toFixed(2)} ms` : "—"}</span>
                          </div>
                          {metric.description && <div className="mt-0.5 text-[10px] text-muted-foreground">{metric.description}</div>}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
