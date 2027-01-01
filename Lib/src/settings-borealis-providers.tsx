"use client"

import * as React from "react"
import { fetchWithAuthRefresh } from "./auth-fetch"
import {
  Badge,
  Button,
  IconCheck,
  IconKey,
  IconPlugConnected,
  Input,
  Label,
  Spinner,
  Switch,
  toast,
} from "@NamelessLiberty/hephaestus"

const BOREALIS_HEADERS = { "x-target-app": "borealis" }

interface RemoteProviderField {
  key: string
  label: string
  secret: boolean
  required: boolean
  placeholder?: string
  isSet: boolean
  maskedValue: string | null
}

interface RemoteProviderItem {
  id: string
  name: string
  group: string
  docsUrl: string
  defaultBaseUrl: string
  baseUrl: string
  enabled: boolean
  requiresCredentials: boolean
  supportsCustomBaseUrl: boolean
  optional: boolean
  configured: boolean
  credentialFields: RemoteProviderField[]
}

interface RemoteProvidersPayload {
  providers: RemoteProviderItem[]
}

const GROUP_LABELS: Record<string, string> = {
  anime_manga: "Anime & Manga",
  movies_tv: "Movies & TV",
  music: "Music",
  games: "Games",
  books: "Books",
}

async function borealisAdminFetch<T>(path: string, init?: RequestInit): Promise<T> {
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

export function BorealisProvidersRemote(): React.JSX.Element {
  const [providers, setProviders] = React.useState<RemoteProviderItem[]>([])
  const [draftCreds, setDraftCreds] = React.useState<Record<string, Record<string, string>>>({})
  const [draftUrls, setDraftUrls] = React.useState<Record<string, string>>({})
  const [loading, setLoading] = React.useState(true)
  const [savingId, setSavingId] = React.useState<string | null>(null)
  const [testingId, setTestingId] = React.useState<string | null>(null)
  const [testResults, setTestResults] = React.useState<
    Record<string, { ok: boolean; latencyMs: number; message: string }>
  >({})

  const load = React.useCallback(async () => {
    setLoading(true)
    try {
      const data = await borealisAdminFetch<RemoteProvidersPayload>("/borealis/admin/providers")
      setProviders(data.providers)
      const urlMap: Record<string, string> = {}
      for (const p of data.providers) urlMap[p.id] = p.baseUrl
      setDraftUrls(urlMap)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load providers")
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    void load()
  }, [load])

  const saveProvider = async (providerId: string, override?: { enabled?: boolean }) => {
    setSavingId(providerId)
    try {
      const credsPatch = draftCreds[providerId]
      const baseUrl = draftUrls[providerId]
      const res = await borealisAdminFetch<RemoteProvidersPayload>("/borealis/admin/providers", {
        method: "PATCH",
        body: JSON.stringify({
          providers: {
            [providerId]: {
              ...(override?.enabled !== undefined ? { enabled: override.enabled } : {}),
              ...(baseUrl !== undefined ? { baseUrl: baseUrl.trim() || null } : {}),
              ...(credsPatch && Object.keys(credsPatch).length > 0 ? { credentials: credsPatch } : {}),
            },
          },
        }),
      })
      setProviders(res.providers)
      setDraftCreds((prev) => {
        const next = { ...prev }
        delete next[providerId]
        return next
      })
      toast.success(`Saved ${providerId}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save provider")
    } finally {
      setSavingId(null)
    }
  }

  const runTest = async (providerId: string) => {
    setTestingId(providerId)
    try {
      const res = await borealisAdminFetch<{ ok: boolean; latencyMs: number; message: string }>(
        `/borealis/admin/providers/${encodeURIComponent(providerId)}/test`,
        { method: "POST" },
      )
      setTestResults((prev) => ({ ...prev, [providerId]: res }))
      if (res.ok) toast.success(`${providerId}: ${res.message} (${res.latencyMs}ms)`)
      else toast.error(`${providerId}: ${res.message}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Connection test failed")
    } finally {
      setTestingId(null)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Spinner />
      </div>
    )
  }

  const grouped = new Map<string, RemoteProviderItem[]>()
  for (const p of providers) {
    const arr = grouped.get(p.group) ?? []
    arr.push(p)
    grouped.set(p.group, arr)
  }

  return (
    <div className="space-y-6 text-(--foreground)">
      {[...grouped.entries()].map(([group, list]) => (
        <div key={group} className="space-y-3">
          <h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            {GROUP_LABELS[group] ?? group}
          </h3>
          <div className="space-y-3">
            {list.map((p) => {
              const testRes = testResults[p.id]
              const isSaving = savingId === p.id
              const isTesting = testingId === p.id
              const hasDraft = Boolean(
                (draftCreds[p.id] && Object.keys(draftCreds[p.id]!).length > 0) ||
                  (p.supportsCustomBaseUrl && draftUrls[p.id] !== p.baseUrl),
              )
              return (
                <div
                  key={p.id}
                  className="space-y-3 rounded-xl border border-(--border)/50 bg-(--surface) p-4"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold">{p.name}</span>
                        <Badge variant={p.configured ? "positive" : "outline"}>
                          {p.requiresCredentials
                            ? p.configured
                              ? "Configured"
                              : "Key Required"
                            : "Keyless"}
                        </Badge>
                        {p.optional && <Badge variant="secondary">Optional</Badge>}
                      </div>
                      <a
                        href={p.docsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-muted-foreground underline-offset-2 hover:underline"
                      >
                        {p.defaultBaseUrl}
                      </a>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        size="s"
                        variant="outline"
                        disabled={isTesting || !p.enabled}
                        onClick={() => void runTest(p.id)}
                        className="gap-1.5"
                      >
                        <IconPlugConnected className="size-3.5" aria-hidden="true" />
                        {isTesting ? "Testing..." : "Test"}
                      </Button>
                      <Switch
                        checked={p.enabled}
                        disabled={isSaving}
                        onCheckedChange={(checked) => void saveProvider(p.id, { enabled: checked })}
                      />
                    </div>
                  </div>

                  {p.credentialFields.length > 0 && (
                    <div className="grid gap-2.5 border-t border-(--border)/40 pt-3">
                      {p.credentialFields.map((field) => (
                        <div key={field.key} className="space-y-1">
                          <div className="flex items-center justify-between">
                            <Label className="flex items-center gap-1.5 text-xs">
                              <IconKey className="size-3.5 text-muted-foreground" aria-hidden="true" />
                              {field.label}
                            </Label>
                            {field.isSet && (
                              <span className="font-mono text-[11px] text-muted-foreground">
                                {field.maskedValue}
                              </span>
                            )}
                          </div>
                          <Input
                            type={field.secret ? "password" : "text"}
                            placeholder={
                              field.isSet ? "Enter new value to replace..." : field.placeholder ?? ""
                            }
                            value={draftCreds[p.id]?.[field.key] ?? ""}
                            onChange={(e) =>
                              setDraftCreds((prev) => ({
                                ...prev,
                                [p.id]: {
                                  ...(prev[p.id] ?? {}),
                                  [field.key]: e.target.value,
                                },
                              }))
                            }
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {p.supportsCustomBaseUrl && (
                    <div className="space-y-1 border-t border-(--border)/40 pt-3">
                      <Label className="text-xs">Custom Endpoint URL</Label>
                      <Input
                        value={draftUrls[p.id] ?? p.baseUrl}
                        onChange={(e) =>
                          setDraftUrls((prev) => ({ ...prev, [p.id]: e.target.value }))
                        }
                      />
                    </div>
                  )}

                  {(hasDraft || testRes) && (
                    <div className="flex items-center justify-between gap-2 border-t border-(--border)/40 pt-2.5">
                      <div className="text-xs">
                        {testRes && (
                          <span className={testRes.ok ? "text-emerald-500" : "text-destructive"}>
                            {testRes.ok ? "OK" : "Error"}: {testRes.message} ({testRes.latencyMs}ms)
                          </span>
                        )}
                      </div>
                      {hasDraft && (
                        <Button
                          size="s"
                          disabled={isSaving}
                          onClick={() => void saveProvider(p.id)}
                          className="gap-1.5"
                        >
                          <IconCheck className="size-3.5" aria-hidden="true" />
                          {isSaving ? "Saving..." : "Save"}
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
