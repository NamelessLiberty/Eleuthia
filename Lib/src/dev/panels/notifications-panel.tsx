"use client"

import React, { useState } from "react"
import { IconBellRinging, IconSend } from "@NamelessLiberty/hephaestus/icons"
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Switch, Textarea } from "@NamelessLiberty/hephaestus"
import { useEleuthia } from "../../eleuthia-provider"

type NotificationPriority = "none" | "low" | "medium" | "high" | "ultra"

const DEFAULT_BLOCKS = JSON.stringify(
  [
    { type: "progress", id: "prog-1", label: "Syncing", value: 65, max: 100 },
    { type: "actionButton", id: "btn-1", label: "Acknowledge", actionId: "ack", variant: "default" },
  ],
  null,
  2
)

export function NotificationsPanel() {
  const { user } = useEleuthia()
  const [endpoint, setEndpoint] = useState<string>("/elysia/eleuthia/notifications/send")
  const [userId, setUserId] = useState("")
  const [appId, setAppId] = useState("eleuthia")
  const [title, setTitle] = useState("DevTools Test Notification")
  const [body, setBody] = useState("Hello from Eleuthia DevTools!")
  const [priority, setPriority] = useState<NotificationPriority>("medium")
  const [tag, setTag] = useState("")
  const [includeBlocks, setIncludeBlocks] = useState(false)
  const [blocksJson, setBlocksJson] = useState(DEFAULT_BLOCKS)
  const [serviceSecret, setServiceSecret] = useState("")
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState<{ status: number; durationMs: number; body: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault()
    setSending(true)
    setError(null)
    setResult(null)

    let parsedBlocks: unknown = undefined
    if (includeBlocks && blocksJson.trim()) {
      try {
        parsedBlocks = JSON.parse(blocksJson)
      } catch (err) {
        setError(`Invalid blocks JSON: ${err instanceof Error ? err.message : String(err)}`)
        setSending(false)
        return
      }
    }

    const payload: Record<string, unknown> = {
      title,
      body,
      priority,
    }
    const resolvedUserId = userId.trim() || user?.id
    if (resolvedUserId) payload.userId = resolvedUserId
    if (appId.trim()) payload.appId = appId.trim()
    if (tag.trim()) payload.tag = tag.trim()
    if (parsedBlocks !== undefined) payload.blocks = parsedBlocks

    const headers: Record<string, string> = {
      "content-type": "application/json",
    }
    if (serviceSecret.trim()) {
      headers["x-service-secret"] = serviceSecret.trim()
    }

    const startedAt = performance.now()
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers,
        credentials: "include",
        body: JSON.stringify(payload),
      })
      const durationMs = Math.round(performance.now() - startedAt)
      const text = await res.text()
      let formatted = text
      try {
        formatted = JSON.stringify(JSON.parse(text), null, 2)
      } catch {
        // keep raw text
      }
      setResult({ status: res.status, durationMs, body: formatted || "(empty)" })
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="space-y-3 p-3 h-full overflow-y-auto">
      <Card>
        <CardHeader>
          <div className="gap-2 flex items-center justify-between">
            <div className="gap-2 flex items-center">
              <IconBellRinging className="size-4 text-amber-400" />
              <CardTitle className="text-xs font-mono">Send Test Notification</CardTitle>
            </div>
            <Badge>Dev Push</Badge>
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSend} className="space-y-3">
            <div className="gap-3 sm:grid-cols-2 grid grid-cols-1">
              <div className="space-y-1.5">
                <Label>Endpoint</Label>
                <Select value={endpoint} onValueChange={setEndpoint}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="/elysia/eleuthia/notifications/send">/elysia/eleuthia/notifications/send</SelectItem>
                    <SelectItem value="/elysia/eleuthia/notifications/test">/elysia/eleuthia/notifications/test</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Priority</Label>
                <Select value={priority} onValueChange={(v) => setPriority(v as NotificationPriority)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">none</SelectItem>
                    <SelectItem value="low">low</SelectItem>
                    <SelectItem value="medium">medium</SelectItem>
                    <SelectItem value="high">high</SelectItem>
                    <SelectItem value="ultra">ultra</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="gap-3 sm:grid-cols-2 grid grid-cols-1">
              <div className="space-y-1.5">
                <Label>User ID (optional, defaults to current user)</Label>
                <Input value={userId} onChange={(e) => setUserId(e.target.value)} placeholder={user?.id || "Auto from session"} />
              </div>
              <div className="space-y-1.5">
                <Label>App ID</Label>
                <Input value={appId} onChange={(e) => setAppId(e.target.value)} placeholder="eleuthia" />
              </div>
            </div>

            <div className="gap-3 sm:grid-cols-2 grid grid-cols-1">
              <div className="space-y-1.5">
                <Label>Title</Label>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Notification title" />
              </div>
              <div className="space-y-1.5">
                <Label>Tag (optional live update key)</Label>
                <Input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="e.g. build-status" />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Body</Label>
              <Textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Notification body..." rows={2} />
            </div>

            <div className="gap-4 flex flex-wrap items-center">
              <div className="gap-2 flex items-center">
                <Switch id="notif-blocks" checked={includeBlocks} onCheckedChange={setIncludeBlocks} />
                <Label htmlFor="notif-blocks">Interactive Blocks</Label>
              </div>
            </div>

            {includeBlocks && (
              <div className="space-y-1.5">
                <Label>Interactive Blocks (JSON)</Label>
                <Textarea value={blocksJson} onChange={(e) => setBlocksJson(e.target.value)} rows={5} className="text-xs font-mono" />
              </div>
            )}

            <div className="space-y-1.5">
              <Label>x-service-secret (optional)</Label>
              <Input type="password" value={serviceSecret} onChange={(e) => setServiceSecret(e.target.value)} placeholder="Optional service secret header" />
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={sending}>
                <IconSend className="size-3.5" />
                <span>{sending ? "Sending..." : "Send Notification"}</span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {error && <div className="rounded-lg border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-400 border font-mono">{error}</div>}

      {result && (
        <Card>
          <CardHeader className="py-2.5">
            <div className="gap-2 flex items-center justify-between font-mono text-[11px]">
              <span className="font-semibold text-foreground">Response</span>
              <div className="gap-2 flex items-center">
                <Badge>{result.status}</Badge>
                <span className="text-grey-vibrant">{result.durationMs} ms</span>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-0 pb-3">
            <pre className="p-2.5 overflow-x-auto rounded-md border border-border/60 bg-background/70 font-mono text-[11px] whitespace-pre-wrap">{result.body}</pre>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
