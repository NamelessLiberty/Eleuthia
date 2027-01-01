"use client"

import * as React from "react"
import { fetchWithAuthRefresh } from "./auth-fetch"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Spinner,
  useAlertBus,
  IconLockOpen,
} from "@NamelessLiberty/hephaestus"

const APP_HEADERS = { "x-target-app": "reliquary" }

interface ActiveLockItem {
  pageId: string
  pageSlug: string
  pageTitle: string
  spaceId: string
  spaceSlug: string
  spaceTitle: string
  lockExpiresAt: string | null
}

async function relFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetchWithAuthRefresh(`/elysia${path}`, {
    ...init,
    credentials: "include",
    headers: {
      ...APP_HEADERS,
      ...(init?.headers as Record<string, string> | undefined),
    },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Request failed (${res.status})`)
  return data as T
}

export function ReliquaryLocksRemote() {
  const alertBus = useAlertBus()
  const [loading, setLoading] = React.useState(true)
  const [locks, setLocks] = React.useState<ActiveLockItem[]>([])

  const loadLocks = React.useCallback(async () => {
    setLoading(true)
    try {
      const res = await relFetch<{ activeLocks: ActiveLockItem[] }>("/reliquary/settings")
      setLocks(Array.isArray(res.activeLocks) ? res.activeLocks : [])
    } catch {
      setLocks([])
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    void loadLocks()
  }, [loadLocks])

  const releaseLock = async (lock: ActiveLockItem) => {
    try {
      await relFetch(`/reliquary/spaces/${lock.spaceSlug}/pages/${lock.pageSlug}/lock`, {
        method: "DELETE",
      })
      setLocks((prev) => prev.filter((item) => item.pageId !== lock.pageId))
      alertBus.addAlert({ header: `Released lock on ${lock.pageTitle}`, priority: "low", duration: 4000 })
    } catch (err) {
      alertBus.addAlert({
        header: err instanceof Error ? err.message : "Failed to release lock",
        priority: "high",
      })
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Active Edit Locks</CardTitle>
        <CardDescription>
          Release pages currently locked by your editing session across Reliquary spaces.
        </CardDescription>
      </CardHeader>
      <CardContent className="gap-3 flex flex-col">
        {loading ? (
          <div className="py-6 flex justify-center">
            <Spinner size="s" />
          </div>
        ) : locks.length === 0 ? (
          <p className="text-sm text-muted-foreground">No active page edit locks held by your account.</p>
        ) : (
          locks.map((lock) => (
            <div
              key={lock.pageId}
              className="gap-3 p-3 flex items-center justify-between rounded-xl border border-border bg-surface/40"
            >
              <div className="min-w-0 flex-1">
                <div className="gap-2 flex items-center">
                  <span className="text-sm font-medium truncate">{lock.pageTitle}</span>
                  <Badge variant="outline" size="s">{lock.spaceTitle}</Badge>
                </div>
                {lock.lockExpiresAt && (
                  <p className="text-xs text-muted-foreground">
                    Expires {new Date(lock.lockExpiresAt).toLocaleString()}
                  </p>
                )}
              </div>
              <Button
                type="button"
                variant="outline"
                size="s"
                startIcon={<IconLockOpen className="size-3.5" aria-hidden="true" />}
                onClick={() => void releaseLock(lock)}
              >
                Unlock
              </Button>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  )
}
