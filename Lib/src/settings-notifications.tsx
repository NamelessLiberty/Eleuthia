"use client"

import * as React from "react"
import { Card, CardContent, Switch, toast } from "@NamelessLiberty/hephaestus"
import type { NotificationPreferenceRecord } from "./notifications-types"
import { createEleuthiaTreaty } from "./treaty"

export interface AppNotificationsSettingsProps {
  appId: string
  appName: string
  apiBaseUrl?: string
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replaceAll("-", "+").replaceAll("_", "/")
  const raw = atob(base64)
  const out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) {
    out[i] = raw.charCodeAt(i)
  }
  return out
}

export function AppNotificationsSettings({ appId, appName, apiBaseUrl = "/elysia" }: AppNotificationsSettingsProps) {
  const api = React.useMemo(() => createEleuthiaTreaty(apiBaseUrl), [apiBaseUrl])
  // Eden Treaty reserves the `.subscribe` key name in types for WebSockets, while runtime proxy routes HTTP normally.
  const pushSubscribe = React.useMemo(
    () =>
      api.notifications.push.subscribe as unknown as {
        post: (body: { appId: string; endpoint: string; keys: { p256dh: string; auth: string } }) => Promise<{ error: { status?: unknown; value?: unknown } | null }>
        delete: (body: { appId: string; endpoint: string }) => Promise<{ error: { status?: unknown; value?: unknown } | null }>
      },
    [api]
  )
  const [pref, setPref] = React.useState<NotificationPreferenceRecord>({
    appId,
    inAppEnabled: true,
    toastEnabled: true,
    pushEnabled: false,
    mutedUntil: null,
  })
  const [saving, setSaving] = React.useState(false)

  React.useEffect(() => {
    void api.notifications.preferences
      .get()
      .then(({ data, error }) => {
        if (error || !data?.preferences) return
        const match = data.preferences.find((p) => p.appId === appId)
        if (match) setPref(match)
      })
      .catch(() => {})
  }, [api, appId])

  const syncBrowserPush = async (enable: boolean): Promise<boolean> => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      if (enable) toast.error("Push notifications are not supported in this browser")
      return false
    }
    const reg = await navigator.serviceWorker.register("/sw.js")
    const existing = await reg.pushManager.getSubscription()

    if (!enable) {
      if (existing) {
        await pushSubscribe.delete({ appId, endpoint: existing.endpoint })
      }
      return true
    }

    const permission = await Notification.requestPermission()
    if (permission !== "granted") {
      toast.error("Browser notification permission was denied")
      return false
    }

    const { data: keyData, error: keyError } = await api.notifications.push["vapid-public-key"].get()
    if (keyError || !keyData?.publicKey) {
      toast.error("VAPID public key is not configured on Eleuthia")
      return false
    }

    const rawKey = urlBase64ToUint8Array(keyData.publicKey)
    const appServerKey = new Uint8Array(rawKey.byteLength)
    appServerKey.set(rawKey)
    const sub = existing ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: appServerKey.buffer }))
    const json = sub.toJSON()
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
      throw new Error("Incomplete browser push subscription")
    }
    await pushSubscribe.post({
      appId,
      endpoint: json.endpoint,
      keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
    })
    return true
  }

  const updatePref = async (patch: Partial<NotificationPreferenceRecord>) => {
    setSaving(true)
    try {
      if (patch.pushEnabled !== undefined) {
        const ok = await syncBrowserPush(patch.pushEnabled)
        if (!ok) {
          setSaving(false)
          return
        }
      }
      setPref((prev) => ({ ...prev, ...patch }))
      const { error } = await api.notifications.preferences({ appId }).put(patch)
      if (error) throw new Error(`HTTP ${String(error.status)}`)
      toast.success(`Saved notification settings for ${appName}`)
    } catch {
      toast.error(`Failed to update notification settings for ${appName}`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card effect="frost">
      <CardContent className="gap-4 flex flex-col">
        <div className="gap-4 flex items-center justify-between">
          <div>
            <p className="text-sm font-medium">In-app notifications</p>
            <p className="text-xs text-muted-foreground">Receive live notifications in your notification center.</p>
          </div>
          <Switch checked={pref.inAppEnabled} disabled={saving} onCheckedChange={(checked) => void updatePref({ inAppEnabled: checked })} />
        </div>

        <div className="gap-4 flex items-center justify-between">
          <div>
            <p className="text-sm font-medium">Live alert toasts</p>
            <p className="text-xs text-muted-foreground">Show top-right AlertBus toasts when notifications arrive.</p>
          </div>
          <Switch checked={pref.toastEnabled} disabled={saving} onCheckedChange={(checked) => void updatePref({ toastEnabled: checked })} />
        </div>

        <div className="gap-4 flex items-center justify-between">
          <div>
            <p className="text-sm font-medium">Browser Web Push</p>
            <p className="text-xs text-muted-foreground">Deliver OS push notifications from {appName} only.</p>
          </div>
          <Switch checked={pref.pushEnabled} disabled={saving} onCheckedChange={(checked) => void updatePref({ pushEnabled: checked })} />
        </div>
      </CardContent>
    </Card>
  )
}
