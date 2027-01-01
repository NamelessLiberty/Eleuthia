"use client"

import * as React from "react"
import { fetchWithAuthRefresh } from "./auth-fetch"
import {
  Badge,
  Button,
  IconPlayerPlay,
  IconRefresh,
  IconTrash,
  Spinner,
  toast,
} from "@NamelessLiberty/hephaestus"

const BOREALIS_HEADERS = { "x-target-app": "borealis" }

interface RemoteWorkerStats {
  connected: boolean
  queueName: string
  counts: {
    waiting: number
    active: number
    completed: number
    failed: number
    delayed: number
  }
  recentFailed: Array<{
    id: string
    name: string
    failedReason: string
    attemptsMade: number
  }>
}

async function borealisWorkerFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetchWithAuthRefresh(`/elysia${path}`, {
    ...init,
    headers: {
      ...BOREALIS_HEADERS,
      ...(init?.body ? { "content-type": "application/json" } : {}),
      ...(init?.headers as Record<string, string> | undefined),
    },
    credentials: "include",
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error((data as { error?: string }).error ?? `Request failed (${res.status})`)
  }
  return data as T
}

export function BorealisWorkersRemote(): React.JSX.Element {
  const [stats, setStats] = React.useState<RemoteWorkerStats | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [busyAction, setBusyAction] = React.useState<string | null>(null)

  const load = React.useCallback(async () => {
    try {
      setStats(await borealisWorkerFetch<RemoteWorkerStats>("/borealis/admin/workers"))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load queue status")
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    void load()
  }, [load])

  const triggerAction = async (action: "retry_failed" | "clean_failed" | "trigger_cron" | "reset_queue") => {
    setBusyAction(action)
    try {
      const res = await borealisWorkerFetch<{ ok: boolean; message: string }>(
        "/borealis/admin/workers/action",
        { method: "POST", body: JSON.stringify({ action }) },
      )
      if (res.ok) toast.success(res.message)
      else toast.error(res.message)
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed")
    } finally {
      setBusyAction(null)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Spinner />
      </div>
    )
  }

  return (
    <div className="space-y-5 text-(--foreground)">
      <div className="space-y-4 rounded-xl border border-(--border)/50 bg-(--surface) p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold">BullMQ Queue</span>
              <Badge variant={stats?.connected ? "positive" : "destructive"}>
                {stats?.connected ? "Connected" : "Disconnected"}
              </Badge>
            </div>
            <p className="font-mono text-xs text-muted-foreground">
              {stats?.queueName ?? "borealis-enrich"}
            </p>
          </div>
          <Button size="s" variant="outline" onClick={() => void load()} className="gap-1.5">
            <IconRefresh className="size-3.5" aria-hidden="true" />
            Refresh
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {[
            { label: "Waiting", value: stats?.counts.waiting ?? 0 },
            { label: "Active", value: stats?.counts.active ?? 0 },
            { label: "Delayed", value: stats?.counts.delayed ?? 0 },
            { label: "Completed", value: stats?.counts.completed ?? 0 },
            { label: "Failed", value: stats?.counts.failed ?? 0 },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-lg border border-(--border)/40 bg-(--accent)/30 p-3 text-center"
            >
              <div className="text-lg font-semibold tabular-nums">{item.value}</div>
              <div className="text-[11px] text-muted-foreground">{item.label}</div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2 border-t border-(--border)/40 pt-3">
          <Button
            size="s"
            disabled={busyAction !== null}
            onClick={() => void triggerAction("trigger_cron")}
            className="gap-1.5"
          >
            <IconPlayerPlay className="size-3.5" aria-hidden="true" />
            Run Active Sync Scan
          </Button>
          <Button
            size="s"
            variant="outline"
            disabled={busyAction !== null || (stats?.counts.failed ?? 0) === 0}
            onClick={() => void triggerAction("retry_failed")}
            className="gap-1.5"
          >
            <IconRefresh className="size-3.5" aria-hidden="true" />
            Retry Failed
          </Button>
          <Button
            size="s"
            variant="outline"
            disabled={busyAction !== null || (stats?.counts.failed ?? 0) === 0}
            onClick={() => void triggerAction("clean_failed")}
            className="gap-1.5"
          >
            <IconTrash className="size-3.5" aria-hidden="true" />
            Clean Failed
          </Button>
          <Button
            size="s"
            variant="destructive"
            disabled={busyAction !== null || !stats?.connected}
            onClick={() => void triggerAction("reset_queue")}
            className="gap-1.5"
          >
            <IconTrash className="size-3.5" aria-hidden="true" />
            Reset Queue
          </Button>
        </div>
      </div>

      {stats && stats.recentFailed.length > 0 && (
        <div className="space-y-2 rounded-xl border border-(--border)/50 bg-(--surface) p-4">
          <h4 className="text-xs font-semibold tracking-wider text-destructive uppercase">
            Recent Failed Jobs
          </h4>
          <div className="space-y-2">
            {stats.recentFailed.map((job) => (
              <div
                key={job.id}
                className="rounded-lg border border-(--border)/40 bg-(--accent)/30 p-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2 font-mono">
                  <span className="truncate font-semibold">{job.id}</span>
                  <span className="shrink-0 text-muted-foreground">
                    attempts: {job.attemptsMade}
                  </span>
                </div>
                <p className="mt-1 text-destructive">{job.failedReason}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
