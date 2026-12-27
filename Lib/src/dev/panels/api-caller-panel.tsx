"use client"

import React, { useState } from "react"
import { IconPlayerPlay, IconPlus, IconServer, IconTrash } from "@NamelessLiberty/hephaestus/icons"
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Textarea, cn } from "@NamelessLiberty/hephaestus"
import { parseServerTimingHeader } from "../dev-interceptors"
import type { ServerTimingMetric } from "../types"
import { ELEUTHIA_APP_ID, ELEUTHIA_TARGET_APP_HEADER, createEleuthiaTreaty } from "../../treaty"

type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE"

interface KeyValuePair {
  id: string
  key: string
  value: string
}

interface ApiResponse {
  status: number
  statusText: string
  durationMs: number
  headers: Record<string, string>
  serverTiming: ServerTimingMetric[]
  body: string
}

const PRESETS: Array<{ label: string; method: HttpMethod; path: string }> = [
  { label: "Me", method: "GET", path: "/elysia/auth/me" },
  { label: "Apps", method: "GET", path: "/elysia/apps" },
  { label: "Roles", method: "GET", path: "/elysia/roles/me" },
  { label: "Health", method: "GET", path: "/elysia/health" },
]

function makePair(key = "", value = ""): KeyValuePair {
  return {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    key,
    value,
  }
}

export function ApiCallerPanel() {
  const [method, setMethod] = useState<HttpMethod>("GET")
  const [path, setPath] = useState("/elysia/auth/me")
  const [queryParams, setQueryParams] = useState<KeyValuePair[]>([])
  const [headers, setHeaders] = useState<KeyValuePair[]>([
    makePair("content-type", "application/json"),
    makePair(ELEUTHIA_TARGET_APP_HEADER, ELEUTHIA_APP_ID),
  ])
  const [bodyText, setBodyText] = useState("{\n  \n}")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [response, setResponse] = useState<ApiResponse | null>(null)
  const [resTab, setResTab] = useState<"body" | "headers" | "timing">("body")

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setResponse(null)

    const normalizedPath = path.startsWith("/") ? path : `/${path}`
    const queryObj: Record<string, string> = {}
    for (const pair of queryParams) {
      if (pair.key.trim()) {
        queryObj[pair.key.trim()] = pair.value
      }
    }

    const reqHeaders: Record<string, string> = {}
    for (const h of headers) {
      if (h.key.trim()) {
        reqHeaders[h.key.trim()] = h.value
      }
    }

    const hasBody = method !== "GET" && bodyText.trim().length > 0
    let parsedBody: unknown = undefined
    if (hasBody) {
      try {
        parsedBody = JSON.parse(bodyText)
      } catch (err) {
        setError(`Invalid JSON body: ${err instanceof Error ? err.message : String(err)}`)
        setLoading(false)
        return
      }
    }

    const basePrefix = normalizedPath.startsWith("/elysia") ? "/elysia" : ""
    const relativePath = normalizedPath.slice(basePrefix.length).replace(/^\/+/, "").replace(/\/+$/, "")
    const segments = relativePath ? relativePath.split("/") : []
    const client = createEleuthiaTreaty(basePrefix || "/")

    let node: Record<string, unknown> = client as unknown as Record<string, unknown>
    for (const seg of segments) {
      node = node[seg] as Record<string, unknown>
    }

    const methodFn = node[method.toLowerCase()] as (
      ...args: unknown[]
    ) => Promise<{
      data: unknown
      error: { status: number; value: unknown } | null
      status: number
      headers: HeadersInit
      response: Response
    }>

    const reqOptions = {
      query: queryObj,
      headers: reqHeaders,
    }

    const startedAt = performance.now()
    try {
      const res =
        method === "GET" || method === "DELETE"
          ? await methodFn(reqOptions)
          : await methodFn(parsedBody, reqOptions)
      const durationMs = Math.round(performance.now() - startedAt)
      const resHeaders: Record<string, string> = {}
      res.response.headers.forEach((v, k) => {
        resHeaders[k] = v
      })
      const serverTiming = parseServerTimingHeader(res.response.headers.get("server-timing"))
      const payload = res.error ? res.error.value : res.data
      let formattedBody = ""
      if (typeof payload === "string") {
        formattedBody = payload
      } else if (payload !== undefined && payload !== null) {
        formattedBody = JSON.stringify(payload, null, 2)
      }

      setResponse({
        status: res.response.status || res.status,
        statusText: res.response.statusText,
        durationMs,
        headers: resHeaders,
        serverTiming,
        body: formattedBody || "(empty response)",
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-3 p-3 h-full overflow-y-auto">
      <div className="gap-1.5 flex flex-wrap items-center">
        <span className="font-mono text-[11px] text-muted-foreground">Presets:</span>
        {PRESETS.map((p) => (
          <Button
            key={p.path}
            variant="outline"
            size="xs"
            onClick={() => {
              setMethod(p.method)
              setPath(p.path)
            }}
          >
            {p.label}
          </Button>
        ))}
      </div>

      <form onSubmit={handleSend} className="space-y-3">
        <div className="gap-2 flex items-center">
          <div className="w-28 shrink-0">
            <Select value={method} onValueChange={(v) => setMethod(v as HttpMethod)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="GET">GET</SelectItem>
                <SelectItem value="POST">POST</SelectItem>
                <SelectItem value="PUT">PUT</SelectItem>
                <SelectItem value="PATCH">PATCH</SelectItem>
                <SelectItem value="DELETE">DELETE</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Input size="s" value={path} onChange={(e) => setPath(e.target.value)} placeholder="/elysia/..." className="flex-1 font-mono" />

          <Button type="submit" disabled={loading}>
            <IconPlayerPlay className="size-3.5" />
            <span>{loading ? "Calling..." : "Send"}</span>
          </Button>
        </div>

        <div className="gap-3 md:grid-cols-2 grid grid-cols-1">
          <Card>
            <CardHeader className="py-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-xs font-mono">Query Params</CardTitle>
                <Button type="button" variant="ghost" size="xs" onClick={() => setQueryParams((prev) => [...prev, makePair()])}>
                  <IconPlus className="size-3" />
                  <span>Add</span>
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-1.5">
              {queryParams.length === 0 ? (
                <p className="font-mono text-[11px] text-muted-foreground">No query params</p>
              ) : (
                queryParams.map((pair) => (
                  <div key={pair.id} className="gap-1.5 flex items-center">
                    <Input size="s" value={pair.key} onChange={(e) => setQueryParams((prev) => prev.map((p) => (p.id === pair.id ? { ...p, key: e.target.value } : p)))} placeholder="key" className="font-mono" />
                    <Input size="s" value={pair.value} onChange={(e) => setQueryParams((prev) => prev.map((p) => (p.id === pair.id ? { ...p, value: e.target.value } : p)))} placeholder="value" className="font-mono" />
                    <Button type="button" variant="ghost" size="xs" onClick={() => setQueryParams((prev) => prev.filter((p) => p.id !== pair.id))}>
                      <IconTrash className="size-3" />
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="py-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-xs font-mono">Headers</CardTitle>
                <Button type="button" variant="ghost" size="xs" onClick={() => setHeaders((prev) => [...prev, makePair()])}>
                  <IconPlus className="size-3" />
                  <span>Add</span>
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-1.5">
              {headers.length === 0 ? (
                <p className="font-mono text-[11px] text-muted-foreground">No custom headers</p>
              ) : (
                headers.map((pair) => (
                  <div key={pair.id} className="gap-1.5 flex items-center">
                    <Input size="s" value={pair.key} onChange={(e) => setHeaders((prev) => prev.map((p) => (p.id === pair.id ? { ...p, key: e.target.value } : p)))} placeholder="header" className="font-mono" />
                    <Input size="s" value={pair.value} onChange={(e) => setHeaders((prev) => prev.map((p) => (p.id === pair.id ? { ...p, value: e.target.value } : p)))} placeholder="value" className="font-mono" />
                    <Button type="button" variant="ghost" size="xs" onClick={() => setHeaders((prev) => prev.filter((p) => p.id !== pair.id))}>
                      <IconTrash className="size-3" />
                    </Button>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        {method !== "GET" && (
          <div className="space-y-1.5">
            <Label>JSON Body</Label>
            <Textarea size="s" value={bodyText} onChange={(e) => setBodyText(e.target.value)} rows={4} className="font-mono" />
          </div>
        )}
      </form>

      {error && <div className="border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-400 rounded-lg border font-mono">{error}</div>}

      {response && (
        <Card>
          <CardHeader className="py-2.5">
            <div className="gap-2 flex flex-wrap items-center justify-between">
              <div className="gap-2 flex items-center">
                <IconServer className="size-3.5 text-sky-400" />
                <span className="text-xs font-semibold font-mono">
                  {response.status} {response.statusText}
                </span>
                <Badge>{response.durationMs} ms</Badge>
              </div>

              <div className="gap-1 flex items-center">
                {(["body", "headers", "timing"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setResTab(t)}
                    className={cn("rounded px-2 py-0.5 font-mono text-[11px] capitalize transition-colors", resTab === t ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground")}
                  >
                    {t === "timing" ? `Server-Timing (${response.serverTiming.length})` : t}
                  </button>
                ))}
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {resTab === "body" && <pre className="max-h-72 p-2.5 overflow-auto rounded-md border border-border/60 bg-background/70 font-mono text-[11px] whitespace-pre-wrap">{response.body}</pre>}

            {resTab === "headers" && <pre className="max-h-72 p-2.5 overflow-auto rounded-md border border-border/60 bg-background/70 font-mono text-[11px] whitespace-pre-wrap">{JSON.stringify(response.headers, null, 2)}</pre>}

            {resTab === "timing" && (
              <div className="space-y-1.5 font-mono text-[11px]">
                {response.serverTiming.length === 0 ? (
                  <div className="p-3 rounded-md border border-border/60 bg-background/70 text-center text-muted-foreground">No Server-Timing header in response.</div>
                ) : (
                  response.serverTiming.map((m, idx) => (
                    <div key={`${m.name}-${idx}`} className="p-2 flex items-center justify-between rounded-md border border-border/60 bg-background/70">
                      <span>
                        {m.name}
                        {m.description ? <span className="ms-1.5 text-muted-foreground">({m.description})</span> : null}
                      </span>
                      <span className="text-violet-400">{m.durationMs !== null ? `${m.durationMs.toFixed(2)} ms` : "—"}</span>
                    </div>
                  ))
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
