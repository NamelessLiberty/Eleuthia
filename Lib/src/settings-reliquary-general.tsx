"use client"

import * as React from "react"
import { fetchWithAuthRefresh } from "./auth-fetch"
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
  SUPPORTED_LOCALES,
  Switch,
  useAlertBus,
} from "@NamelessLiberty/hephaestus"

const APP_HEADERS = { "x-target-app": "reliquary" }

interface ReliquaryPrefs {
  defaultEditSubMode: "build" | "interact"
  inspectorSide: "left" | "right"
  showBindingBadges: boolean
  defaultLocale: string
}

async function relSettingsFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetchWithAuthRefresh(`/elysia${path}`, {
    ...init,
    credentials: "include",
    headers: {
      ...APP_HEADERS,
      ...(init?.body ? { "content-type": "application/json" } : {}),
      ...(init?.headers as Record<string, string> | undefined),
    },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Request failed (${res.status})`)
  return data as T
}

export function ReliquaryGeneralRemote() {
  const alertBus = useAlertBus()
  const [loading, setLoading] = React.useState(true)
  const [saving, setSaving] = React.useState(false)
  const [prefs, setPrefs] = React.useState<ReliquaryPrefs>({
    defaultEditSubMode: "build",
    inspectorSide: "right",
    showBindingBadges: true,
    defaultLocale: "en",
  })

  React.useEffect(() => {
    let active = true
    void relSettingsFetch<{ preferences: ReliquaryPrefs }>("/reliquary/settings")
      .then((res) => {
        if (active && res.preferences) setPrefs(res.preferences)
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const handleSave = async () => {
    setSaving(true)
    try {
      await relSettingsFetch("/reliquary/settings", {
        method: "PATCH",
        body: JSON.stringify(prefs),
      })
      alertBus.addAlert({ header: "Reliquary editor preferences saved", priority: "low", duration: 4000 })
    } catch (err) {
      alertBus.addAlert({
        header: err instanceof Error ? err.message : "Failed to save preferences",
        priority: "high",
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Reliquary Editor Preferences</CardTitle>
        <CardDescription>
          Customize how the inline Reliquary page builder behaves across spaces.
        </CardDescription>
      </CardHeader>
      <CardContent className="gap-4 flex flex-col">
        {loading ? (
          <div className="py-6 flex justify-center">
            <Spinner size="s" />
          </div>
        ) : (
          <>
            <div className="gap-2 grid grid-cols-1 sm:grid-cols-2">
              <div className="gap-1.5 flex flex-col">
                <Label>Default Edit Sub-Mode</Label>
                <Select
                  value={prefs.defaultEditSubMode}
                  onValueChange={(v) =>
                    setPrefs((p) => ({ ...p, defaultEditSubMode: v as "build" | "interact" }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="build">Build (show raw {"{{ }}"} bindings)</SelectItem>
                    <SelectItem value="interact">Interact (live evaluation)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="gap-1.5 flex flex-col">
                <Label>Inspector Position</Label>
                <Select
                  value={prefs.inspectorSide}
                  onValueChange={(v) =>
                    setPrefs((p) => ({ ...p, inspectorSide: v as "left" | "right" }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="right">Right</SelectItem>
                    <SelectItem value="left">Left</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="gap-1.5 flex flex-col max-w-xs">
              <Label>Default Preview Locale</Label>
              <Select
                value={prefs.defaultLocale}
                onValueChange={(v) => setPrefs((p) => ({ ...p, defaultLocale: v }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SUPPORTED_LOCALES.map((loc) => (
                    <SelectItem key={loc} value={loc}>
                      {loc}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <label className="gap-3 p-3 flex cursor-pointer items-center justify-between rounded-xl border border-border bg-surface/40">
              <div>
                <div className="text-sm font-medium">Highlight AST Binding Tokens</div>
                <div className="text-xs text-muted-foreground">
                  Show monospace pill styling around literal {"{{ ... }}"} tokens in Build mode.
                </div>
              </div>
              <Switch
                checked={prefs.showBindingBadges}
                onCheckedChange={(checked) =>
                  setPrefs((p) => ({ ...p, showBindingBadges: Boolean(checked) }))
                }
              />
            </label>

            <div className="flex justify-end">
              <Button variant="primary" loading={saving} onClick={() => void handleSave()}>
                Save Preferences
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
