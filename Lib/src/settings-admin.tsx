"use client"

import * as React from "react"
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, IconCheck, IconSettings, IconShield, Input, Label, Spinner, Switch, toast } from "@NamelessLiberty/hephaestus"
import { createEleuthiaTreaty, extractTreatyErrorMessage } from "./treaty"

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
}

export function EleuthiaAdminConnectionsSettings() {
  const api = React.useMemo(() => createEleuthiaTreaty("/elysia"), [])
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
      const { data, error } = await api.connections.providers.get()
      if (!error && data?.providers) {
        setProviders(data.providers)
      }
    } catch {
      toast.error("Failed to load connection providers")
    } finally {
      setLoading(false)
    }
  }, [api])

  React.useEffect(() => {
    void loadProviders()
  }, [loadProviders])

  const handleSaveProviderConfig = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!configProvider) return
    setBusyId(configProvider.id)
    try {
      const { error } = await api.connections.providers({ provider: configProvider.id }).put({
        enabled: cfgEnabled,
        clientId: cfgClientId.trim() || undefined,
        clientSecret: cfgClientSecret.trim() || undefined,
        apiUrl: cfgApiUrl.trim() || null,
      })
      if (error) {
        toast.error(extractTreatyErrorMessage(error, "Failed to save provider configuration"))
        return
      }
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
      <div className="h-40 flex items-center justify-center">
        <Spinner />
      </div>
    )
  }

  return (
    <div id="connection-providers" className="gap-4 pb-8 flex flex-col">
      <Card effect="frost">
        <CardHeader>
          <CardTitle className="gap-2 flex items-center">
            <IconShield className="size-4" />
            <span>Connection Providers</span>
          </CardTitle>
          <CardDescription>Configure OAuth client credentials, enabled state, and custom API URLs for external providers.</CardDescription>
        </CardHeader>
        <CardContent className="gap-3 flex flex-col">
          {configProvider ? (
            <form className="gap-3 rounded-xl p-3 flex flex-col border border-border bg-surface/50" onSubmit={(e) => void handleSaveProviderConfig(e)}>
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">Configure {configProvider.name}</span>
                <Button type="button" size="xs" variant="ghost" onClick={() => setConfigProvider(null)}>
                  Cancel
                </Button>
              </div>
              <div className="gap-2 flex items-center">
                <Switch checked={cfgEnabled} onCheckedChange={setCfgEnabled} />
                <Label size="s">Enabled</Label>
              </div>
              {configProvider.authType === "oauth2" ? (
                <>
                  <div className="gap-2 sm:grid-cols-2 grid grid-cols-1">
                    <div className="space-y-1">
                      <Label size="s">Client ID / API Key</Label>
                      <Input value={cfgClientId} onChange={(e) => setCfgClientId(e.target.value)} placeholder="OAuth Client ID" />
                    </div>
                    <div className="space-y-1">
                      <Label size="s">Client Secret {configProvider.hasClientSecret ? "(saved)" : ""}</Label>
                      <Input type="password" value={cfgClientSecret} onChange={(e) => setCfgClientSecret(e.target.value)} placeholder={configProvider.hasClientSecret ? "Leave blank to keep current" : "OAuth Client Secret"} />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label size="s">Callback URL</Label>
                    <Input readOnly value={typeof window !== "undefined" ? `${window.location.origin}/elysia/connections/${configProvider.id}/oauth/callback` : `/elysia/connections/${configProvider.id}/oauth/callback`} />
                  </div>
                </>
              ) : null}
              <div className="space-y-1">
                <Label size="s">Default API URL</Label>
                <Input value={cfgApiUrl} onChange={(e) => setCfgApiUrl(e.target.value)} placeholder={configProvider.defaultApiUrl} />
              </div>
              <Button type="submit" size="s" disabled={busyId === configProvider.id} className="self-start">
                <IconCheck className="size-3.5" />
                <span>Save Provider Config</span>
              </Button>
            </form>
          ) : null}

          <div className="gap-2 sm:grid-cols-2 grid grid-cols-1">
            {providers.map((provider) => (
              <div key={provider.id} className="gap-2 rounded-xl p-2.5 flex items-center justify-between border border-border bg-surface/40">
                <div className="min-w-0">
                  <div className="gap-1.5 flex flex-wrap items-center">
                    <span className="text-xs font-semibold truncate">{provider.name}</span>
                    <Badge variant="outline" size="xs">
                      {provider.category}
                    </Badge>
                    {provider.enabled ? (
                      <Badge size="xs">Enabled</Badge>
                    ) : (
                      <Badge variant="outline" size="xs">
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
