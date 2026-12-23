"use client"

import * as React from "react"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  IconCheck,
  IconSettings,
  IconShield,
  Input,
  Label,
  Spinner,
  Switch,
  toast,
} from "@NamelessLiberty/hephaestus"

interface ProviderInfo {
  id: string
  name: string
  category: string
  description: string
  authType: "oauth2" | "apiKey" | "credentials"
  defaultApiUrl: string
  apiUrl: string
  supportsCustomApiUrl: boolean
  enabled: boolean
  configured: boolean
  hasClientId: boolean
  hasClientSecret: boolean
  clientId: string | null
}

const API_BASE = "/elysia/eleuthia/connections"

export function EleuthiaAdminConnectionsSettings() {
  const [providers, setProviders] = React.useState<ProviderInfo[]>([])
  const [loading, setLoading] = React.useState(true)
  const [busyId, setBusyId] = React.useState<string | null>(null)
  const [configProvider, setConfigProvider] = React.useState<ProviderInfo | null>(null)
  const [cfgEnabled, setCfgEnabled] = React.useState(true)
  const [cfgClientId, setCfgClientId] = React.useState("")
  const [cfgClientSecret, setCfgClientSecret] = React.useState("")
  const [cfgApiUrl, setCfgApiUrl] = React.useState("")

  const loadProviders = React.useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`${API_BASE}/providers`, { credentials: "include" })
      if (res.ok) {
        const data = (await res.json()) as { providers?: ProviderInfo[] }
        setProviders(data.providers ?? [])
      }
    } catch {
      toast.error("Failed to load connection providers")
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    void loadProviders()
  }, [loadProviders])

  const handleSaveProviderConfig = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!configProvider) return
    setBusyId(configProvider.id)
    try {
      const res = await fetch(`${API_BASE}/providers/${encodeURIComponent(configProvider.id)}`, {
        method: "PUT",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          enabled: cfgEnabled,
          clientId: cfgClientId.trim() || undefined,
          clientSecret: cfgClientSecret.trim() || undefined,
          apiUrl: cfgApiUrl.trim() || null,
        }),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      toast.success(`Saved ${configProvider.name} configuration`)
      setConfigProvider(null)
      setCfgClientSecret("")
      await loadProviders()
    } catch {
      toast.error("Failed to save provider configuration")
    } finally {
      setBusyId(null)
    }
  }

  if (loading) {
    return (
      <div className="flex h-40 items-center justify-center">
        <Spinner />
      </div>
    )
  }

  return (
    <div id="connection-providers" className="flex flex-col gap-4 pb-8">
      <Card effect="frost">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <IconShield className="size-4" />
            <span>Connection Providers</span>
          </CardTitle>
          <CardDescription>
            Configure OAuth client credentials, enabled state, and custom API URLs for external providers.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {configProvider ? (
            <form
              className="flex flex-col gap-3 rounded-xl border border-(--border) bg-(--surface)/50 p-3"
              onSubmit={(e) => void handleSaveProviderConfig(e)}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">Configure {configProvider.name}</span>
                <Button type="button" size="xs" variant="ghost" onClick={() => setConfigProvider(null)}>
                  Cancel
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <Switch checked={cfgEnabled} onCheckedChange={setCfgEnabled} />
                <Label className="text-xs">Enabled</Label>
              </div>
              {configProvider.authType === "oauth2" ? (
                <>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label className="text-xs">Client ID / API Key</Label>
                      <Input
                        value={cfgClientId}
                        onChange={(e) => setCfgClientId(e.target.value)}
                        placeholder="OAuth Client ID"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">
                        Client Secret {configProvider.hasClientSecret ? "(saved)" : ""}
                      </Label>
                      <Input
                        type="password"
                        value={cfgClientSecret}
                        onChange={(e) => setCfgClientSecret(e.target.value)}
                        placeholder={
                          configProvider.hasClientSecret ? "Leave blank to keep current" : "OAuth Client Secret"
                        }
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Callback URL</Label>
                    <Input
                      readOnly
                      value={
                        typeof window !== "undefined"
                          ? `${window.location.origin}/elysia/eleuthia/connections/${configProvider.id}/oauth/callback`
                          : `/elysia/eleuthia/connections/${configProvider.id}/oauth/callback`
                      }
                    />
                  </div>
                </>
              ) : null}
              <div className="space-y-1">
                <Label className="text-xs">Default API URL</Label>
                <Input
                  value={cfgApiUrl}
                  onChange={(e) => setCfgApiUrl(e.target.value)}
                  placeholder={configProvider.defaultApiUrl}
                />
              </div>
              <Button type="submit" size="s" disabled={busyId === configProvider.id} className="self-start">
                <IconCheck className="size-3.5" />
                <span>Save Provider Config</span>
              </Button>
            </form>
          ) : null}

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {providers.map((provider) => (
              <div
                key={provider.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-(--border) bg-(--surface)/40 p-2.5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-xs font-semibold">{provider.name}</span>
                    <Badge variant="outline" className="text-[10px]">
                      {provider.category}
                    </Badge>
                    {provider.enabled ? (
                      <Badge className="text-[10px]">Enabled</Badge>
                    ) : (
                      <Badge variant="outline" className="text-[10px]">
                        Disabled
                      </Badge>
                    )}
                  </div>
                  <p className="truncate text-[11px] text-muted-foreground">{provider.apiUrl}</p>
                </div>
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() => {
                    setConfigProvider(provider)
                    setCfgEnabled(provider.configured ? provider.enabled : true)
                    setCfgClientId(provider.clientId ?? "")
                    setCfgClientSecret("")
                    setCfgApiUrl(provider.apiUrl)
                  }}
                >
                  <IconSettings className="size-3.5" />
                  <span>Configure</span>
                </Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
