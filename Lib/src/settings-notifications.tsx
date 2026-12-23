"use client"

import * as React from "react"
import { Card, CardContent, Switch, toast } from "@NamelessLiberty/hephaestus"
import type { NotificationPreferenceRecord } from "./notifications-types"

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
  const base = apiBaseUrl.replace(/\/$/, "")
  const [pref, setPref] = React.useState<NotificationPreferenceRecord>({
    appId,
    inAppEnabled: true,
    toastEnabled: true,
    pushEnabled: false,
    mutedUntil: null,
  })
  const [saving, setSaving] = React.useState(false)

  React.useEffect(() => {
    void fetch(`${base}/eleuthia/notifications/preferences`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { preferences?: NotificationPreferenceRecord[] } | null) => {
        const match = data?.preferences?.find((p) => p.appId === appId)
        if (match) setPref(match)
      })
      .catch(() => {})
  }, [base, appId])

  const syncBrowserPush = async (enable: boolean): Promise<boolean> => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      if (enable) toast.error("Push notifications are not supported in this browser")
      return false
    }
    const reg = await navigator.serviceWorker.register("/sw.js")
    const existing = await reg.pushManager.getSubscription()

    if (!enable) {
      if (existing) {
        await fetch(`${base}/eleuthia/notifications/push/subscribe`, {
          method: "DELETE",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ appId, endpoint: existing.endpoint }),
        })
      }
      return true
    }

    const permission = await Notification.requestPermission()
    if (permission !== "granted") {
      toast.error("Browser notification permission was denied")
      return false
    }

    const keyRes = await fetch(`${base}/eleuthia/notifications/push/vapid-public-key`, {
      credentials: "include",
    })
    const keyData = (await keyRes.json()) as { publicKey?: string | null }
    if (!keyData.publicKey) {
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
    await fetch(`${base}/eleuthia/notifications/push/subscribe`, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        appId,
        endpoint: json.endpoint,
        keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
      }),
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
      const res = await fetch(`${base}/eleuthia/notifications/preferences/${encodeURIComponent(appId)}`, {
        method: "PUT",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(patch),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      toast.success(`Saved notification settings for ${appName}`)
    } catch {
      toast.error(`Failed to update notification settings for ${appName}`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card effect="frost">
      <CardContent className="flex flex-col gap-4 pt-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium">In-app notifications</p>
            <p className="text-xs text-muted-foreground">Receive live notifications in your notification center.</p>
          </div>
          <Switch
            checked={pref.inAppEnabled}
            disabled={saving}
            onCheckedChange={(checked) => void updatePref({ inAppEnabled: checked })}
          />
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium">Live alert toasts</p>
            <p className="text-xs text-muted-foreground">Show top-right AlertBus toasts when notifications arrive.</p>
          </div>
          <Switch
            checked={pref.toastEnabled}
            disabled={saving}
            onCheckedChange={(checked) => void updatePref({ toastEnabled: checked })}
          />
        </div>

        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium">Browser Web Push</p>
            <p className="text-xs text-muted-foreground">Deliver OS push notifications from {appName} only.</p>
          </div>
          <Switch
            checked={pref.pushEnabled}
            disabled={saving}
            onCheckedChange={(checked) => void updatePref({ pushEnabled: checked })}
          />
        </div>
      </CardContent>
    </Card>
  )
}
