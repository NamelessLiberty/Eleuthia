"use client"

import * as React from "react"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  IconCheck,
  IconCopy,
  IconEdit,
  IconEye,
  IconEyeOff,
  IconPlayerPause,
  IconPlayerPlay,
  IconRefresh,
  IconTrash,
  IconX,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  toast,
} from "@NamelessLiberty/hephaestus"
import { createEleuthiaTreaty } from "./treaty"

interface ApiKeyRow {
  id: string
  name: string
  prefix: string
  disabled: boolean
  expiresAt: string | null
  lastUsedAt: string | null
  createdAt: string
}

const MS_PER_DAY = 86_400_000
const TOOLTIP_DELAY_MS = 150
const MASKED_KEY_DISPLAY = "eleuthia_key_••••••••••••••••••••••••••••••••"

const EXPIRY_OPTIONS = [
  { id: "never", label: "Never expires", days: null },
  { id: "7d", label: "7 days", days: 7 },
  { id: "30d", label: "30 days", days: 30 },
  { id: "90d", label: "90 days", days: 90 },
  { id: "365d", label: "1 year", days: 365 },
] as const

function formatDate(iso: string | null): string {
  if (!iso) return "Never"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "Never"
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })
}

function getKeyStatus(key: ApiKeyRow): { label: "Active" | "Disabled" | "Expired"; variant: "primary" | "secondary" | "destructive" } {
  if (key.expiresAt && new Date(key.expiresAt).getTime() <= Date.now()) {
    return { label: "Expired", variant: "destructive" }
  }
  if (key.disabled) {
    return { label: "Disabled", variant: "secondary" }
  }
  return { label: "Active", variant: "primary" }
}

export function EleuthiaApiKeysSettings() {
  const api = React.useMemo(() => createEleuthiaTreaty("/elysia"), [])
  const [keys, setKeys] = React.useState<ApiKeyRow[]>([])
  const [loading, setLoading] = React.useState(true)
  const [search, setSearch] = React.useState("")
  const [name, setName] = React.useState("")
  const [expiryPreset, setExpiryPreset] = React.useState<string>("never")
  const [creating, setCreating] = React.useState(false)
  const [createdSecret, setCreatedSecret] = React.useState<string | null>(null)
  const [revealSecret, setRevealSecret] = React.useState(false)
  const [editingId, setEditingId] = React.useState<string | null>(null)
  const [editingName, setEditingName] = React.useState("")

  const load = React.useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.eleuthia.auth.apikeys.get()
      if (data?.apiKeys) setKeys(data.apiKeys)
    } finally {
      setLoading(false)
    }
  }, [api])

  React.useEffect(() => {
    void load()
  }, [load])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    setCreating(true)
    try {
      const option = EXPIRY_OPTIONS.find((o) => o.id === expiryPreset)
      const expiresAt = option?.days ? new Date(Date.now() + option.days * MS_PER_DAY).toISOString() : undefined
      const { data, error } = await api.eleuthia.auth.apikeys.post({ name: name.trim(), expiresAt })
      if (error || !data) {
        toast.error("Failed to create API key")
        return
      }
      setName("")
      setExpiryPreset("never")
      setRevealSecret(false)
      setCreatedSecret(data.key)
      toast.success("API key created")
      await load()
    } finally {
      setCreating(false)
    }
  }

  const handleRename = async (keyId: string) => {
    if (!editingName.trim()) return
    const { error } = await api.eleuthia.auth.apikeys({ keyId }).patch({ name: editingName.trim() })
    if (error) {
      toast.error("Failed to rename API key")
      return
    }
    setEditingId(null)
    setEditingName("")
    toast.success("API key renamed")
    await load()
  }

  const handleToggleDisabled = async (key: ApiKeyRow) => {
    const { error } = await api.eleuthia.auth.apikeys({ keyId: key.id }).patch({ disabled: !key.disabled })
    if (error) {
      toast.error("Failed to update API key")
      return
    }
    toast.success(key.disabled ? "API key enabled" : "API key disabled")
    await load()
  }

  const handleRotate = async (keyId: string) => {
    const { data, error } = await api.eleuthia.auth.apikeys({ keyId }).rotate.post()
    if (error || !data) {
      toast.error("Failed to rotate API key")
      return
    }
    setRevealSecret(false)
    setCreatedSecret(data.key)
    toast.success("API key rotated")
    await load()
  }

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return keys
    return keys.filter((k) => k.name.toLowerCase().includes(q) || k.prefix.toLowerCase().includes(q))
  }, [keys, search])

  return (
    <div className="flex flex-col gap-4 pb-8">
      <Card effect="frost">
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle>API Keys</CardTitle>
          <Tooltip delayDuration={TOOLTIP_DELAY_MS}>
            <TooltipTrigger>
              <Button type="button" size="xs" variant="outline" iconOnly aria-label="Refresh API keys" onClick={() => void load()}>
                <IconRefresh className="size-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Refresh</TooltipContent>
          </Tooltip>
        </CardHeader>
        <CardContent className="grid gap-3">
          <form onSubmit={handleCreate} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_140px_auto]">
            <Input size="s" value={name} onChange={(e) => setName(e.target.value)} placeholder="Key name (e.g. CLI token)" required />
            <Select value={expiryPreset} onValueChange={setExpiryPreset}>
              <SelectTrigger size="s">
                <SelectValue placeholder="Expiration" />
              </SelectTrigger>
              <SelectContent className="z-[90]!">
                {EXPIRY_OPTIONS.map((opt) => (
                  <SelectItem key={opt.id} value={opt.id}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button type="submit" size="s" disabled={creating}>
              {creating ? "Creating..." : "Create"}
            </Button>
          </form>

          {keys.length > 0 ? (
            <Input size="s" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search API keys..." />
          ) : null}

          {createdSecret ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-(--color-primary-vibrant)/40 bg-(--color-primary-vibrant)/10 p-3 text-xs">
              <div className="min-w-0">
                <div className="mb-1 font-medium">Copy your new API key now (shown once):</div>
                <code className="block font-mono text-[11px] break-all">{revealSecret ? createdSecret : MASKED_KEY_DISPLAY}</code>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Tooltip delayDuration={TOOLTIP_DELAY_MS}>
                  <TooltipTrigger>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      iconOnly
                      aria-label={revealSecret ? "Hide key" : "Reveal key"}
                      onClick={() => setRevealSecret((r) => !r)}
                    >
                      {revealSecret ? <IconEyeOff className="size-3.5" /> : <IconEye className="size-3.5" />}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{revealSecret ? "Hide" : "Reveal"}</TooltipContent>
                </Tooltip>
                <Tooltip delayDuration={TOOLTIP_DELAY_MS}>
                  <TooltipTrigger>
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      iconOnly
                      aria-label="Copy key"
                      onClick={() => {
                        void navigator.clipboard?.writeText(createdSecret)
                        setCreatedSecret(null)
                        setRevealSecret(false)
                        toast.success("Copied to clipboard")
                      }}
                    >
                      <IconCopy className="size-3.5" />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Copy &amp; dismiss</TooltipContent>
                </Tooltip>
              </div>
            </div>
          ) : null}

          {loading ? (
            <Spinner />
          ) : filtered.length === 0 ? (
            <p className="text-xs text-muted-foreground">{keys.length === 0 ? "No API keys created yet." : "No matching API keys."}</p>
          ) : (
            <div className="grid gap-2">
              {filtered.map((k) => {
                const status = getKeyStatus(k)
                return (
                  <div key={k.id} className="flex items-center justify-between gap-2 rounded-xl border border-(--border) px-3 py-2 text-xs">
                    {editingId === k.id ? (
                      <div className="flex flex-1 items-center gap-1.5">
                        <Input size="s" value={editingName} onChange={(e) => setEditingName(e.target.value)} />
                        <Button type="button" size="xs" iconOnly aria-label="Save name" onClick={() => void handleRename(k.id)}>
                          <IconCheck className="size-3.5" />
                        </Button>
                        <Button type="button" size="xs" variant="ghost" iconOnly aria-label="Cancel rename" onClick={() => setEditingId(null)}>
                          <IconX className="size-3.5" />
                        </Button>
                      </div>
                    ) : (
                      <>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate font-medium">{k.name}</span>
                            <Badge variant={status.variant} className="text-[10px]">
                              {status.label}
                            </Badge>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
                            <span className="font-mono">{k.prefix}...</span>
                            <span>Created: {formatDate(k.createdAt)}</span>
                            <span>Last used: {formatDate(k.lastUsedAt)}</span>
                            {k.expiresAt ? <span>Expires: {formatDate(k.expiresAt)}</span> : null}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <Tooltip delayDuration={TOOLTIP_DELAY_MS}>
                            <TooltipTrigger>
                              <Button
                                type="button"
                                size="xs"
                                variant="outline"
                                iconOnly
                                aria-label={k.disabled ? "Enable key" : "Disable key"}
                                onClick={() => void handleToggleDisabled(k)}
                              >
                                {k.disabled ? <IconPlayerPlay className="size-3.5" /> : <IconPlayerPause className="size-3.5" />}
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>{k.disabled ? "Enable" : "Disable"}</TooltipContent>
                          </Tooltip>
                          <Tooltip delayDuration={TOOLTIP_DELAY_MS}>
                            <TooltipTrigger>
                              <Button type="button" size="xs" variant="outline" iconOnly aria-label="Rotate key" onClick={() => void handleRotate(k.id)}>
                                <IconRefresh className="size-3.5" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Rotate</TooltipContent>
                          </Tooltip>
                          <Tooltip delayDuration={TOOLTIP_DELAY_MS}>
                            <TooltipTrigger>
                              <Button
                                type="button"
                                size="xs"
                                variant="outline"
                                iconOnly
                                aria-label="Rename key"
                                onClick={() => {
                                  setEditingId(k.id)
                                  setEditingName(k.name)
                                }}
                              >
                                <IconEdit className="size-3.5" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Rename</TooltipContent>
                          </Tooltip>
                          <Tooltip delayDuration={TOOLTIP_DELAY_MS}>
                            <TooltipTrigger>
                              <Button
                                type="button"
                                size="xs"
                                variant="destructive"
                                iconOnly
                                aria-label="Revoke key"
                                onClick={async () => {
                                  const { error } = await api.eleuthia.auth.apikeys({ keyId: k.id }).delete()
                                  if (!error) {
                                    toast.success("API key revoked")
                                    await load()
                                  }
                                }}
                              >
                                <IconTrash className="size-3.5" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Revoke</TooltipContent>
                          </Tooltip>
                        </div>
                      </>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
