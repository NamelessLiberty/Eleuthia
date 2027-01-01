"use client"

import * as React from "react"
import { Badge, Button, IconAdjustments, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Spinner, Switch, toast } from "@NamelessLiberty/hephaestus"
import { useEleuthiaI18n } from "./i18n"
import { fetchWithAuthRefresh } from "./auth-fetch"

const KIROSHI_HEADERS = { "x-target-app": "kiroshi" }
const DEFAULT_CATEGORIES = ["general", "images", "videos", "news", "map", "music", "it", "science", "files", "social_media"] as const

interface RemoteKiroshiSettings {
  historyEnabled: boolean
  defaultCategory: string
  defaultLanguage: string
  defaultSafeSearch: string
  defaultTimeRange: string
  imageProxyEnabled: boolean
  enabledEngines: string[]
  disabledEngines: string[]
  enabledPlugins: string[]
  disabledPlugins: string[]
}

interface RemoteSearxConfig {
  locales?: Record<string, string>
  engines?: Array<{ name: string; enabled?: boolean }>
  plugins?: Array<{ name: string; enabled?: boolean }>
}

async function kiroshiRemoteFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetchWithAuthRefresh(`/elysia${path}`, {
    ...init,
    headers: {
      ...KIROSHI_HEADERS,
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

export function KiroshiDefaultsRemote(): React.JSX.Element {
  const { t } = useEleuthiaI18n()
  const [settings, setSettings] = React.useState<RemoteKiroshiSettings | null>(null)
  const [config, setConfig] = React.useState<RemoteSearxConfig | null>(null)
  const [isLoading, setIsLoading] = React.useState(true)
  const [isSaving, setIsSaving] = React.useState(false)

  React.useEffect(() => {
    let active = true
    void Promise.all([
      kiroshiRemoteFetch<{ settings: RemoteKiroshiSettings }>("/kiroshi/settings"),
      kiroshiRemoteFetch<RemoteSearxConfig>("/kiroshi/config").catch(() => null),
    ])
      .then(([sData, cfg]) => {
        if (!active) return
        setSettings(sData.settings)
        setConfig(cfg)
      })
      .catch(() => {
        if (active) toast.error(t("kiroshi.loadErrorToast"))
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [t])

  const update = async (patch: Partial<RemoteKiroshiSettings>) => {
    if (!settings) return
    const prev = settings
    setSettings({ ...settings, ...patch })
    setIsSaving(true)
    try {
      const saved = await kiroshiRemoteFetch<{ settings: RemoteKiroshiSettings }>("/kiroshi/settings", {
        method: "PATCH",
        body: JSON.stringify(patch),
      })
      setSettings(saved.settings)
      toast.success(t("kiroshi.savedToast"))
    } catch {
      setSettings(prev)
      toast.error(t("kiroshi.saveErrorToast"))
    } finally {
      setIsSaving(false)
    }
  }

  const toggleList = (
    name: string,
    currentlyEnabled: boolean,
    kind: "engine" | "plugin",
  ) => {
    if (!settings) return
    const enabledKey = kind === "engine" ? "enabledEngines" : "enabledPlugins"
    const disabledKey = kind === "engine" ? "disabledEngines" : "disabledPlugins"
    const enabled = new Set(settings[enabledKey])
    const disabled = new Set(settings[disabledKey])
    if (currentlyEnabled) {
      enabled.delete(name)
      disabled.add(name)
    } else {
      disabled.delete(name)
      enabled.add(name)
    }
    void update({
      [enabledKey]: Array.from(enabled),
      [disabledKey]: Array.from(disabled),
    })
  }

  if (isLoading || !settings) {
    return (
      <div className="flex items-center justify-center py-12">
        <Spinner className="size-6 text-(--color-primary-vibrant)" />
      </div>
    )
  }

  const locales = Object.entries(config?.locales ?? {})

  return (
    <div className="space-y-6 text-(--foreground)">
      <div className="flex items-center gap-2 text-base font-semibold">
        <IconAdjustments className="size-5 text-(--color-primary-vibrant)" aria-hidden="true" />
        <span>{t("kiroshi.defaultsTitle")}</span>
      </div>

      <div className="grid gap-4 rounded-xl border border-(--border)/50 bg-(--surface) p-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>{t("kiroshi.defaultCategory")}</Label>
          <Select value={settings.defaultCategory} disabled={isSaving} onValueChange={(v) => void update({ defaultCategory: v })}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DEFAULT_CATEGORIES.map((cat) => (
                <SelectItem key={cat} value={cat}>
                  {t(`kiroshi.categories.${cat}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label>{t("kiroshi.defaultLanguage")}</Label>
          <Select value={settings.defaultLanguage} disabled={isSaving} onValueChange={(v) => void update({ defaultLanguage: v })}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="auto">{t("kiroshi.langAuto")}</SelectItem>
              <SelectItem value="all">{t("kiroshi.langAll")}</SelectItem>
              {locales.map(([code, name]) => (
                <SelectItem key={code} value={code}>
                  {name} ({code})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label>{t("kiroshi.safeSearch")}</Label>
          <Select value={String(settings.defaultSafeSearch)} disabled={isSaving} onValueChange={(v) => void update({ defaultSafeSearch: v })}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="0">{t("kiroshi.safeOff")}</SelectItem>
              <SelectItem value="1">{t("kiroshi.safeModerate")}</SelectItem>
              <SelectItem value="2">{t("kiroshi.safeStrict")}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label>{t("kiroshi.defaultTimeRange")}</Label>
          <Select value={settings.defaultTimeRange || "anytime"} disabled={isSaving} onValueChange={(v) => void update({ defaultTimeRange: v === "anytime" ? "" : v })}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="anytime">{t("kiroshi.timeAnytime")}</SelectItem>
              <SelectItem value="day">{t("kiroshi.timeDay")}</SelectItem>
              <SelectItem value="week">{t("kiroshi.timeWeek")}</SelectItem>
              <SelectItem value="month">{t("kiroshi.timeMonth")}</SelectItem>
              <SelectItem value="year">{t("kiroshi.timeYear")}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center justify-between gap-4 border-t border-(--border)/40 pt-3 sm:col-span-2">
          <div>
            <div className="text-sm font-medium">{t("kiroshi.imageProxy")}</div>
            <div className="text-xs text-(--color-grey-vibrant)">{t("kiroshi.imageProxyDescription")}</div>
          </div>
          <Switch checked={settings.imageProxyEnabled} disabled={isSaving} onCheckedChange={(checked) => void update({ imageProxyEnabled: checked })} />
        </div>
      </div>

      {config?.engines && config.engines.length > 0 && (
        <div className="space-y-3 rounded-xl border border-(--border)/50 bg-(--surface) p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">{t("kiroshi.engines")}</h3>
            <Button size="s" variant="ghost" disabled={isSaving} onClick={() => void update({ enabledEngines: [], disabledEngines: [] })} className="text-xs">
              {t("kiroshi.reset")}
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {config.engines.map((eng) => {
              const isEnabled = settings.enabledEngines.includes(eng.name)
                ? true
                : settings.disabledEngines.includes(eng.name)
                  ? false
                  : Boolean(eng.enabled)
              return (
                <button
                  key={eng.name}
                  type="button"
                  disabled={isSaving}
                  onClick={() => toggleList(eng.name, isEnabled, "engine")}
                  className="cursor-pointer disabled:opacity-50"
                >
                  <Badge variant={isEnabled ? "primary" : "outline"} className="font-mono text-xs">
                    {eng.name}
                  </Badge>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {config?.plugins && config.plugins.length > 0 && (
        <div className="space-y-3 rounded-xl border border-(--border)/50 bg-(--surface) p-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">{t("kiroshi.plugins")}</h3>
            <Button size="s" variant="ghost" disabled={isSaving} onClick={() => void update({ enabledPlugins: [], disabledPlugins: [] })} className="text-xs">
              {t("kiroshi.reset")}
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {config.plugins.map((pl) => {
              const isEnabled = settings.enabledPlugins.includes(pl.name)
                ? true
                : settings.disabledPlugins.includes(pl.name)
                  ? false
                  : Boolean(pl.enabled)
              return (
                <button
                  key={pl.name}
                  type="button"
                  disabled={isSaving}
                  onClick={() => toggleList(pl.name, isEnabled, "plugin")}
                  className="cursor-pointer disabled:opacity-50"
                >
                  <Badge variant={isEnabled ? "primary" : "outline"} className="text-xs">
                    {pl.name}
                  </Badge>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
