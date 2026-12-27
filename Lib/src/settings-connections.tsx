"use client"

import * as React from "react"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownTrigger,
  IconCheck,
  IconExternalLink,
  IconLink,
  IconPlus,
  IconRefresh,
  IconSettings,
  IconTrash,
  Input,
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
import { createEleuthiaTreaty, extractTreatyErrorMessage } from "./treaty"

type ConnectionVisibility = "private" | "friends" | "public"

interface CredentialField {
  key: string
  label: string
  placeholder?: string
  secret?: boolean
  required?: boolean
}

type SettingField =
  | { key: string; label: string; description?: string; type: "boolean"; defaultValue: boolean }
  | { key: string; label: string; description?: string; type: "string"; defaultValue: string; placeholder?: string }
  | { key: string; label: string; description?: string; type: "number"; defaultValue: number }
  | {
      key: string
      label: string
      description?: string
      type: "select"
      defaultValue: string
      options: Array<{ label: string; value: string }>
    }

interface ProviderInfo {
  id: string
  name: string
  category: string
  description: string
  authType: string
  defaultApiUrl: string
  apiUrl: string
  supportsCustomApiUrl: boolean
  enabled: boolean
  configured: boolean
  hasClientId: boolean
  hasClientSecret: boolean
  clientId: string | null
  credentialFields: CredentialField[]
  settingsSchema: SettingField[]
}

interface ConnectionRecord {
  id: string
  provider: string
  label: string | null
  isDefault: boolean
  apiUrl: string | null
  visibility: ConnectionVisibility
  showOnProfile: boolean
  syncProfile: boolean
  externalId: string | null
  externalUsername: string | null
  externalDisplayName: string | null
  externalAvatarUrl: string | null
  externalUrl: string | null
  settings: Record<string, unknown>
  lastSyncedAt: string | null
}

export function EleuthiaConnectionsSettings() {
  const api = React.useMemo(() => createEleuthiaTreaty("/elysia"), [])
  // Eden Treaty intersects sibling dynamic params (`:id` and `:provider`) under `/connections`.
  const connectionById = React.useCallback(
    (id: string) =>
      api.connections({ id } as unknown as { id: string; provider: string }) as unknown as {
        patch: (body: Record<string, unknown>) => Promise<{ error: { status?: unknown; value?: unknown } | null }>
        delete: () => Promise<{ error: { status?: unknown; value?: unknown } | null }>
        sync: { post: () => Promise<{ error: { status?: unknown; value?: unknown } | null }> }
      },
    [api]
  )
  const connectionByProvider = React.useCallback(
    (provider: string) =>
      api.connections({ provider } as unknown as { id: string; provider: string }) as unknown as {
        post: (body: { label?: string; apiUrl?: string; credentials: Record<string, string> }) => Promise<{ error: { status?: unknown; value?: unknown } | null }>
        oauth: {
          start: {
            post: (body: { redirectUri: string }) => Promise<{ data: { authorizationUrl: string } | null; error: { status?: unknown; value?: unknown } | null }>
          }
        }
      },
    [api]
  )
  const [providers, setProviders] = React.useState<ProviderInfo[]>([])
  const [connections, setConnections] = React.useState<ConnectionRecord[]>([])
  const [loading, setLoading] = React.useState(true)
  const [busyId, setBusyId] = React.useState<string | null>(null)

  const [editingId, setEditingId] = React.useState<string | null>(null)
  const [editState, setEditState] = React.useState<{
    label: string
    isDefault: boolean
    apiUrl: string
    visibility: ConnectionVisibility
    showOnProfile: boolean
    syncProfile: boolean
    settings: Record<string, unknown>
  } | null>(null)

  const [addingProvider, setAddingProvider] = React.useState<ProviderInfo | null>(null)
  const [addLabel, setAddLabel] = React.useState("")
  const [addApiUrl, setAddApiUrl] = React.useState("")
  const [addCreds, setAddCreds] = React.useState<Record<string, string>>({})

  const loadAll = React.useCallback(async () => {
    setLoading(true)
    try {
      const [provRes, connRes] = await Promise.all([api.connections.providers.get(), api.connections.get()])
      if (!provRes.error && provRes.data?.providers) {
        setProviders(provRes.data.providers as unknown as ProviderInfo[])
      }
      if (!connRes.error && connRes.data?.connections) {
        setConnections(connRes.data.connections as unknown as ConnectionRecord[])
      }
    } catch {
      toast.error("Failed to load connections")
    } finally {
      setLoading(false)
    }
  }, [api])

  React.useEffect(() => {
    void loadAll()
  }, [loadAll])

  const startEdit = (conn: ConnectionRecord) => {
    if (editingId === conn.id) {
      setEditingId(null)
      setEditState(null)
      return
    }
    setEditingId(conn.id)
    setEditState({
      label: conn.label ?? "",
      isDefault: conn.isDefault,
      apiUrl: conn.apiUrl ?? "",
      visibility: conn.visibility,
      showOnProfile: conn.showOnProfile,
      syncProfile: conn.syncProfile,
      settings: { ...(conn.settings ?? {}) },
    })
  }

  const handleSaveEdit = async (connId: string) => {
    if (!editState) return
    setBusyId(connId)
    try {
      const { error } = await connectionById(connId).patch({
        label: editState.label.trim() || null,
        isDefault: editState.isDefault,
        apiUrl: editState.apiUrl.trim() || null,
        visibility: editState.visibility,
        showOnProfile: editState.showOnProfile,
        syncProfile: editState.syncProfile,
        settings: editState.settings,
      })
      if (error) throw new Error(extractTreatyErrorMessage(error, `HTTP ${String(error.status)}`))
      toast.success("Connection updated")
      setEditingId(null)
      setEditState(null)
      await loadAll()
    } catch {
      toast.error("Failed to update connection")
    } finally {
      setBusyId(null)
    }
  }

  const handleSync = async (connId: string) => {
    setBusyId(connId)
    try {
      const { error } = await connectionById(connId).sync.post()
      if (error) {
        toast.error(extractTreatyErrorMessage(error, `Sync failed (${String(error.status)})`))
        return
      }
      toast.success("Connection profile synced")
      await loadAll()
    } catch {
      toast.error("Failed to sync connection")
    } finally {
      setBusyId(null)
    }
  }

  const handleDelete = async (connId: string) => {
    setBusyId(connId)
    try {
      const { error } = await connectionById(connId).delete()
      if (error) throw new Error(extractTreatyErrorMessage(error, `HTTP ${String(error.status)}`))
      toast.success("Connection disconnected")
      if (editingId === connId) {
        setEditingId(null)
        setEditState(null)
      }
      await loadAll()
    } catch {
      toast.error("Failed to disconnect")
    } finally {
      setBusyId(null)
    }
  }

  const handleStartOAuth = async (provider: ProviderInfo) => {
    setBusyId(provider.id)
    try {
      const { data, error } = await connectionByProvider(provider.id).oauth.start.post({
        redirectUri: window.location.href,
      })
      if (error || !data?.authorizationUrl) {
        toast.error(extractTreatyErrorMessage(error, "OAuth provider is not configured"))
        return
      }
      window.location.assign(data.authorizationUrl)
    } catch {
      toast.error("Failed to start OAuth flow")
    } finally {
      setBusyId(null)
    }
  }

  const handleCreateCredential = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!addingProvider) return
    setBusyId(addingProvider.id)
    try {
      const { error } = await connectionByProvider(addingProvider.id).post({
        label: addLabel.trim() || undefined,
        apiUrl: addApiUrl.trim() || undefined,
        credentials: addCreds,
      })
      if (error) {
        toast.error(extractTreatyErrorMessage(error, "Failed to verify credentials"))
        return
      }
      toast.success(`Connected ${addingProvider.name}`)
      setAddingProvider(null)
      setAddLabel("")
      setAddApiUrl("")
      setAddCreds({})
      await loadAll()
    } catch {
      toast.error("Failed to connect provider")
    } finally {
      setBusyId(null)
    }
  }

  if (loading) {
    return (
      <div className="h-40 flex items-center justify-center">
        <Spinner />
      </div>
    )
  }

  return (
    <div className="gap-4 pb-8 flex flex-col">
      <Card effect="frost">
        <CardHeader className="gap-3 flex flex-row items-start justify-between">
          <div className="space-y-1">
            <CardTitle className="gap-2 flex items-center">
              <IconLink className="size-4" />
              <span>Connected Accounts</span>
            </CardTitle>
            <CardDescription>Manage your linked external services, per-connection sync, privacy, and app settings.</CardDescription>
          </div>
          <Dropdown>
            <DropdownTrigger size="s" variant="outline" className="shrink-0">
              <IconPlus className="size-3.5" />
              <span>Add Connection</span>
            </DropdownTrigger>
            <DropdownContent align="end" className="max-h-80 w-64 overflow-y-auto">
              {providers.map((provider) => {
                const isDisabled = busyId === provider.id || (provider.authType === "oauth2" && !provider.enabled)
                return (
                  <DropdownItem
                    key={provider.id}
                    disabled={isDisabled}
                    onSelect={() => {
                      if (provider.authType === "oauth2") {
                        void handleStartOAuth(provider)
                      } else {
                        setAddingProvider(provider)
                        setAddLabel("")
                        setAddApiUrl(provider.apiUrl)
                        setAddCreds({})
                      }
                    }}
                    className="gap-2 flex items-center justify-between"
                  >
                    <span className="truncate">{provider.name}</span>
                    <Badge variant="outline" size="xs">
                      {provider.category}
                    </Badge>
                  </DropdownItem>
                )
              })}
            </DropdownContent>
          </Dropdown>
        </CardHeader>
        <CardContent className="gap-3 flex flex-col">
          {addingProvider ? (
            <form className="gap-3 rounded-xl p-3 flex flex-col border border-border bg-surface/50" onSubmit={(e) => void handleCreateCredential(e)}>
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">Connect {addingProvider.name}</span>
                <Button type="button" size="xs" variant="ghost" onClick={() => setAddingProvider(null)}>
                  Cancel
                </Button>
              </div>
              <div className="space-y-1">
                <Label size="s">Label (optional)</Label>
                <Input value={addLabel} onChange={(e) => setAddLabel(e.target.value)} placeholder={`My ${addingProvider.name}`} />
              </div>
              {addingProvider.supportsCustomApiUrl ? (
                <div className="space-y-1">
                  <Label size="s">API URL</Label>
                  <Input value={addApiUrl} onChange={(e) => setAddApiUrl(e.target.value)} placeholder={addingProvider.apiUrl} />
                </div>
              ) : null}
              {addingProvider.credentialFields.map((field) => (
                <div key={field.key} className="space-y-1">
                  <Label size="s">{field.label}</Label>
                  <Input type={field.secret ? "password" : "text"} value={addCreds[field.key] ?? ""} onChange={(e) => setAddCreds({ ...addCreds, [field.key]: e.target.value })} placeholder={field.placeholder} required={field.required} />
                </div>
              ))}
              <Button type="submit" size="s" disabled={busyId === addingProvider.id} className="self-start">
                <IconPlus className="size-3.5" />
                <span>Verify &amp; Connect</span>
              </Button>
            </form>
          ) : null}
          {connections.length === 0 ? (
            <p className="text-xs text-muted-foreground">No external accounts connected yet.</p>
          ) : (
            connections.map((conn) => {
              const adapter = providers.find((p) => p.id === conn.provider)
              const isEditing = editingId === conn.id && editState !== null
              const isBusy = busyId === conn.id
              return (
                <div key={conn.id} className="gap-3 rounded-xl p-3 flex flex-col border border-border bg-surface/50">
                  <div className="gap-2 flex flex-wrap items-center justify-between">
                    <div className="min-w-0 gap-2.5 flex items-center">
                      <Avatar size="s">
                        {conn.externalAvatarUrl ? <AvatarImage src={conn.externalAvatarUrl} alt={conn.externalUsername ?? conn.provider} /> : null}
                        <AvatarFallback>{(adapter?.name[0] ?? conn.provider[0] ?? "C").toUpperCase()}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <div className="gap-1.5 flex flex-wrap items-center">
                          <span className="text-sm font-semibold">{adapter?.name ?? conn.provider}</span>
                          {conn.label ? <Badge variant="outline">{conn.label}</Badge> : null}
                          {conn.isDefault ? <Badge>Default</Badge> : null}
                          <Badge variant="outline">{conn.visibility}</Badge>
                        </div>
                        <p className="text-xs truncate text-muted-foreground">
                          {conn.externalDisplayName ?? conn.externalUsername ?? conn.externalId ?? "Connected"}
                          {conn.lastSyncedAt ? ` · Synced ${new Date(conn.lastSyncedAt).toLocaleDateString()}` : ""}
                        </p>
                      </div>
                    </div>

                    <div className="gap-1 flex items-center">
                      {conn.externalUrl ? (
                        <Button type="button" size="xs" variant="ghost" iconOnly onClick={() => window.open(conn.externalUrl!, "_blank", "noopener,noreferrer")} aria-label="Open external profile">
                          <IconExternalLink className="size-3.5" />
                        </Button>
                      ) : null}
                      <Button type="button" size="xs" variant="outline" disabled={isBusy} onClick={() => void handleSync(conn.id)}>
                        <IconRefresh className="size-3.5" />
                        <span>Sync</span>
                      </Button>
                      <Button type="button" size="xs" variant="outline" onClick={() => startEdit(conn)}>
                        <IconSettings className="size-3.5" />
                        <span>Settings</span>
                      </Button>
                      <Button type="button" size="xs" variant="destructive" iconOnly disabled={isBusy} onClick={() => void handleDelete(conn.id)} aria-label="Disconnect">
                        <IconTrash className="size-3.5" />
                      </Button>
                    </div>
                  </div>

                  {isEditing && editState ? (
                    <div className="gap-3 pt-3 flex flex-col border-t border-border">
                      <div className="gap-3 sm:grid-cols-2 grid grid-cols-1">
                        <div className="space-y-1">
                          <Label size="s">Label</Label>
                          <Input value={editState.label} onChange={(e) => setEditState({ ...editState, label: e.target.value })} placeholder="Account label" />
                        </div>
                        <div className="space-y-1">
                          <Label size="s">Privacy visibility</Label>
                          <Select value={editState.visibility} onValueChange={(v) => setEditState({ ...editState, visibility: v as ConnectionVisibility })}>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="private">Private (only you &amp; apps)</SelectItem>
                              <SelectItem value="friends">Friends</SelectItem>
                              <SelectItem value="public">Public</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      {adapter?.supportsCustomApiUrl ? (
                        <div className="space-y-1">
                          <Label size="s">Custom API URL (optional)</Label>
                          <Input value={editState.apiUrl} onChange={(e) => setEditState({ ...editState, apiUrl: e.target.value })} placeholder={adapter.apiUrl} />
                        </div>
                      ) : null}

                      <div className="gap-4 flex flex-wrap items-center">
                        <div className="gap-2 flex items-center">
                          <Switch checked={editState.isDefault} onCheckedChange={(checked) => setEditState({ ...editState, isDefault: checked })} />
                          <Label size="s">Default for {adapter?.name ?? conn.provider}</Label>
                        </div>
                        <div className="gap-2 flex items-center">
                          <Switch checked={editState.showOnProfile} onCheckedChange={(checked) => setEditState({ ...editState, showOnProfile: checked })} />
                          <Label size="s">Show on profile</Label>
                        </div>
                        <div className="gap-2 flex items-center">
                          <Switch checked={editState.syncProfile} onCheckedChange={(checked) => setEditState({ ...editState, syncProfile: checked })} />
                          <Label size="s">Auto-sync monthly</Label>
                        </div>
                      </div>

                      {adapter?.settingsSchema.map((field) => {
                        const val = editState.settings[field.key] ?? field.defaultValue
                        if (field.type === "boolean") {
                          return (
                            <div key={field.key} className="gap-4 flex items-center justify-between">
                              <Label size="s">{field.label}</Label>
                              <Switch
                                checked={Boolean(val)}
                                onCheckedChange={(checked) =>
                                  setEditState({
                                    ...editState,
                                    settings: { ...editState.settings, [field.key]: checked },
                                  })
                                }
                              />
                            </div>
                          )
                        }
                        return (
                          <div key={field.key} className="space-y-1">
                            <Label size="s">{field.label}</Label>
                            <Input
                              value={String(val ?? "")}
                              onChange={(e) =>
                                setEditState({
                                  ...editState,
                                  settings: { ...editState.settings, [field.key]: e.target.value },
                                })
                              }
                            />
                          </div>
                        )
                      })}

                      <div className="gap-2 flex justify-end">
                        <Button type="button" size="xs" variant="ghost" onClick={() => setEditingId(null)}>
                          Cancel
                        </Button>
                        <Button type="button" size="xs" disabled={isBusy} onClick={() => void handleSaveEdit(conn.id)}>
                          <IconCheck className="size-3.5" />
                          <span>Save</span>
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </div>
              )
            })
          )}
        </CardContent>
      </Card>
    </div>
  )
}
