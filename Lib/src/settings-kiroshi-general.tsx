"use client"

import * as React from "react"
import { Button, IconBrowser, IconCheck, IconCopy, IconHistory, IconInfoCircle, IconTrash, Switch, toast } from "@NamelessLiberty/hephaestus"
import { useEleuthiaI18n } from "./i18n"
import { fetchWithAuthRefresh } from "./auth-fetch"
import { resolveBrowserUrl, useApps } from "./react"

const KIROSHI_HEADERS = { "x-target-app": "kiroshi" }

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

export function KiroshiGeneralRemote(): React.JSX.Element {
  const { t } = useEleuthiaI18n()
  const { apps } = useApps()
  const [historyEnabled, setHistoryEnabled] = React.useState(true)
  const [isLoading, setIsLoading] = React.useState(true)
  const [isUpdating, setIsUpdating] = React.useState(false)
  const [isClearing, setIsClearing] = React.useState(false)
  const [confirmClear, setConfirmClear] = React.useState(false)
  const [copiedUrl, setCopiedUrl] = React.useState(false)

  const kiroshiApp = React.useMemo(() => apps.find((a) => a.id === "kiroshi"), [apps])
  const origin = React.useMemo(() => {
    const resolved = resolveBrowserUrl(kiroshiApp?.url)
    if (resolved) return resolved.replace(/\/$/, "")
    if (typeof window !== "undefined") return window.location.origin
    return "http://localhost:10006"
  }, [kiroshiApp?.url])
  const searchEngineUrl = `${origin}/search?q=%s`

  React.useEffect(() => {
    let active = true
    void kiroshiRemoteFetch<{ settings?: { historyEnabled?: boolean } }>("/kiroshi/settings")
      .then((data) => {
        if (active && typeof data.settings?.historyEnabled === "boolean") {
          setHistoryEnabled(data.settings.historyEnabled)
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setIsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const handleToggleHistory = async (checked: boolean) => {
    setIsUpdating(true)
    setHistoryEnabled(checked)
    try {
      await kiroshiRemoteFetch("/kiroshi/settings", {
        method: "PATCH",
        body: JSON.stringify({ historyEnabled: checked }),
      })
      toast.success(checked ? t("kiroshi.historyEnabledToast") : t("kiroshi.historyPausedToast"))
    } catch {
      setHistoryEnabled(!checked)
      toast.error(t("kiroshi.historyUpdateErrorToast"))
    } finally {
      setIsUpdating(false)
    }
  }

  const handleClearHistory = async () => {
    if (!confirmClear) {
      setConfirmClear(true)
      return
    }
    setIsClearing(true)
    try {
      await kiroshiRemoteFetch("/kiroshi/history", { method: "DELETE" })
      toast.success(t("kiroshi.historyClearedToast"))
      setConfirmClear(false)
    } catch {
      toast.error(t("kiroshi.historyClearErrorToast"))
    } finally {
      setIsClearing(false)
    }
  }

  const handleCopy = () => {
    void navigator.clipboard.writeText(searchEngineUrl)
    setCopiedUrl(true)
    toast.success(t("kiroshi.copiedToast"))
    setTimeout(() => setCopiedUrl(false), 2000)
  }

  return (
    <div className="space-y-6 text-(--foreground)">
      <div className="space-y-4">
        <div className="flex items-center gap-2 text-base font-semibold">
          <IconHistory className="size-5 text-(--color-primary-vibrant)" aria-hidden="true" />
          <span>{t("kiroshi.searchHistory")}</span>
        </div>

        <div className="space-y-4 rounded-xl border border-(--border)/50 bg-(--surface) p-4">
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm font-medium">{t("kiroshi.recordHistory")}</span>
            <Switch checked={historyEnabled} disabled={isLoading || isUpdating} onCheckedChange={(c) => void handleToggleHistory(c)} />
          </div>

          <div className="flex items-center justify-between gap-4 border-t border-(--border)/40 pt-3">
            <span className="text-sm font-medium text-destructive">{t("kiroshi.clearHistory")}</span>
            <div className="flex items-center gap-2">
              {confirmClear && (
                <Button size="s" variant="ghost" onClick={() => setConfirmClear(false)} disabled={isClearing}>
                  {t("kiroshi.cancel")}
                </Button>
              )}
              <Button size="s" variant={confirmClear ? "destructive" : "outline"} disabled={isClearing} onClick={() => void handleClearHistory()} className="gap-1.5">
                <IconTrash className="size-4" aria-hidden="true" />
                {confirmClear ? t("kiroshi.confirmClear") : t("kiroshi.clearAllHistory")}
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-4 border-t border-(--border)/50 pt-4">
        <div className="flex items-center gap-2 text-base font-semibold">
          <IconBrowser className="size-5 text-(--color-primary-vibrant)" aria-hidden="true" />
          <span>{t("kiroshi.browserSearchEngine")}</span>
        </div>

        <div className="space-y-3 rounded-xl border border-(--border)/50 bg-(--surface) p-4">
          <div className="space-y-1.5">
            <span className="text-xs font-medium tracking-wider text-(--color-grey-vibrant) uppercase">{t("kiroshi.searchUrlTemplate")}</span>
            <div className="flex items-center gap-2">
              <div className="flex-1 truncate rounded-lg border border-(--border)/30 bg-(--accent)/60 p-2.5 font-mono text-xs select-all">{searchEngineUrl}</div>
              <Button size="s" variant="outline" onClick={handleCopy} className="shrink-0 gap-1.5">
                {copiedUrl ? <IconCheck className="size-4 text-emerald-500" aria-hidden="true" /> : <IconCopy className="size-4" aria-hidden="true" />}
                {copiedUrl ? t("kiroshi.copied") : t("kiroshi.copy")}
              </Button>
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-lg bg-(--accent)/40 p-3 text-xs text-(--color-grey-vibrant)">
            <IconInfoCircle className="mt-0.5 size-4 shrink-0 text-(--color-primary-vibrant)" aria-hidden="true" />
            <span>
              <strong>{t("kiroshi.authNoteLabel")}</strong> {t("kiroshi.authNoteBefore")}
              <code className="rounded bg-(--accent) px-1 py-0.5 text-(--foreground)">x-api-key</code>
              {t("kiroshi.authNoteOr")}
              <code className="rounded bg-(--accent) px-1 py-0.5 text-(--foreground)">Authorization: Bearer &lt;key&gt;</code>
              {t("kiroshi.authNoteAfter")}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
