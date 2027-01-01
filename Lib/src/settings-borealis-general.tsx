"use client"

import * as React from "react"
import { fetchWithAuthRefresh } from "./auth-fetch"
import {
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
  Switch,
  toast,
} from "@NamelessLiberty/hephaestus"

const BOREALIS_HEADERS = { "x-target-app": "borealis" }

interface BorealisRemoteUserSettings {
  privateLists: boolean
  privateFavorites: boolean
  privateStats: boolean
  titleLanguage: "english" | "romaji" | "native"
  showAdultContent: boolean
  defaultListStatus: "IN_PROGRESS" | "ON_HOLD" | "DROPPED" | "COMPLETED" | "PLANNED" | "MAYBE"
  defaultSearchExternal: boolean
}

const DEFAULT_SETTINGS: BorealisRemoteUserSettings = {
  privateLists: false,
  privateFavorites: false,
  privateStats: false,
  titleLanguage: "english",
  showAdultContent: false,
  defaultListStatus: "PLANNED",
  defaultSearchExternal: false,
}

async function borealisRemoteFetch<T>(path: string, init?: RequestInit): Promise<T> {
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

export function BorealisGeneralRemote(): React.JSX.Element {
  const [settings, setSettings] = React.useState<BorealisRemoteUserSettings>(DEFAULT_SETTINGS)
  const [loading, setLoading] = React.useState(true)
  const [saving, setSaving] = React.useState(false)

  React.useEffect(() => {
    let active = true
    void borealisRemoteFetch<{ settings?: BorealisRemoteUserSettings }>("/borealis/settings")
      .then((data) => {
        if (active && data.settings) setSettings(data.settings)
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const update = async (patch: Partial<BorealisRemoteUserSettings>) => {
    const prev = settings
    setSettings({ ...prev, ...patch })
    setSaving(true)
    try {
      const res = await borealisRemoteFetch<{ settings: BorealisRemoteUserSettings }>(
        "/borealis/settings",
        { method: "PATCH", body: JSON.stringify(patch) },
      )
      setSettings(res.settings)
      toast.success("Preferences updated")
    } catch (err) {
      setSettings(prev)
      toast.error(err instanceof Error ? err.message : "Failed to update preferences")
    } finally {
      setSaving(false)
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
    <div className="space-y-6 text-(--foreground)">
      <div className="space-y-4 rounded-xl border border-(--border)/50 bg-(--surface) p-4">
        <h3 className="text-sm font-semibold">Privacy</h3>

        <div className="flex items-center justify-between gap-4">
          <div>
            <Label>Private lists</Label>
            <p className="text-xs text-muted-foreground">Hide all media lists from other users.</p>
          </div>
          <Switch
            checked={settings.privateLists}
            disabled={saving}
            onCheckedChange={(c) => void update({ privateLists: c })}
          />
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-(--border)/40 pt-3">
          <div>
            <Label>Private favorites</Label>
            <p className="text-xs text-muted-foreground">Hide favorite media, characters, people, and studios.</p>
          </div>
          <Switch
            checked={settings.privateFavorites}
            disabled={saving}
            onCheckedChange={(c) => void update({ privateFavorites: c })}
          />
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-(--border)/40 pt-3">
          <div>
            <Label>Private stats</Label>
            <p className="text-xs text-muted-foreground">Hide aggregated list statistics from other users.</p>
          </div>
          <Switch
            checked={settings.privateStats}
            disabled={saving}
            onCheckedChange={(c) => void update({ privateStats: c })}
          />
        </div>
      </div>

      <div className="space-y-4 rounded-xl border border-(--border)/50 bg-(--surface) p-4">
        <h3 className="text-sm font-semibold">Catalog & Defaults</h3>

        <div className="flex items-center justify-between gap-4">
          <div>
            <Label>Title language</Label>
            <p className="text-xs text-muted-foreground">Preferred display title when multiple translations exist.</p>
          </div>
          <Select
            value={settings.titleLanguage}
            onValueChange={(v) =>
              void update({ titleLanguage: v as BorealisRemoteUserSettings["titleLanguage"] })
            }
          >
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="english">English</SelectItem>
              <SelectItem value="romaji">Romaji</SelectItem>
              <SelectItem value="native">Native</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-(--border)/40 pt-3">
          <div>
            <Label>Default list status</Label>
            <p className="text-xs text-muted-foreground">Assigned when adding a new item without choosing a status.</p>
          </div>
          <Select
            value={settings.defaultListStatus}
            onValueChange={(v) =>
              void update({
                defaultListStatus: v as BorealisRemoteUserSettings["defaultListStatus"],
              })
            }
          >
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="PLANNED">Planned</SelectItem>
              <SelectItem value="IN_PROGRESS">In Progress</SelectItem>
              <SelectItem value="COMPLETED">Completed</SelectItem>
              <SelectItem value="ON_HOLD">On Hold</SelectItem>
              <SelectItem value="DROPPED">Dropped</SelectItem>
              <SelectItem value="MAYBE">Maybe</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-(--border)/40 pt-3">
          <div>
            <Label>Include external search by default</Label>
            <p className="text-xs text-muted-foreground">Automatically query upstream providers when searching.</p>
          </div>
          <Switch
            checked={settings.defaultSearchExternal}
            disabled={saving}
            onCheckedChange={(c) => void update({ defaultSearchExternal: c })}
          />
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-(--border)/40 pt-3">
          <div>
            <Label>Show adult content (18+)</Label>
            <p className="text-xs text-muted-foreground">Allow adult-tagged titles in catalog browsing and search.</p>
          </div>
          <Switch
            checked={settings.showAdultContent}
            disabled={saving}
            onCheckedChange={(c) => void update({ showAdultContent: c })}
          />
        </div>
      </div>
    </div>
  )
}
