"use client"

import * as React from "react"
import { useAlertBus } from "@NamelessLiberty/hephaestus"
import { NotificationBlocksRenderer } from "./notifications-blocks"
import type { NotificationPriority, NotificationRecord, NotificationStreamEvent } from "./notifications-types"
import { hasPermission as checkHasPermission, hasRole as checkHasRole } from "./permissions"
import { toSafeUser } from "./safe-user"
import type { SafeUser } from "./safe-user"
import { createEleuthiaTreaty } from "./treaty"

export interface EleuthiaContextValue {
  user: SafeUser | null
  isAuthenticated: boolean
  isLoading: boolean
  roles: string[]
  permissions: string[]
  hasRole: (role: string) => boolean
  hasPermission: (permission: string) => boolean
  refresh: () => Promise<void>
  setUser: React.Dispatch<React.SetStateAction<SafeUser | null>>
  notifications: NotificationRecord[]
  unreadCount: number
  refreshNotifications: () => Promise<void>
  markNotificationRead: (id: string) => Promise<void>
  markAllNotificationsRead: (appId?: string) => Promise<void>
  deleteNotification: (id: string) => Promise<void>
  triggerNotificationAction: (notificationId: string, actionId: string, payload?: Record<string, unknown>) => Promise<void>
}

export interface EleuthiaProviderProps {
  children: React.ReactNode
  apiBaseUrl?: string
  appId?: string
}

const DEFAULT_API_BASE = "/elysia"

const PRIORITY_ALERT_DURATION_MS: Record<NotificationPriority, number> = {
  none: 4_500,
  low: 5_000,
  medium: 7_000,
  high: 10_000,
  ultra: 0,
}

const EleuthiaContext = React.createContext<EleuthiaContextValue | null>(null)

export function EleuthiaProvider({ children, apiBaseUrl = DEFAULT_API_BASE, appId }: EleuthiaProviderProps) {
  const parent = React.useContext(EleuthiaContext)
  const base = apiBaseUrl.replace(/\/$/, "")
  const api = React.useMemo(() => createEleuthiaTreaty(base), [base])
  const { addAlert } = useAlertBus()
  const [user, setUser] = React.useState<SafeUser | null>(null)
  const [roles, setRoles] = React.useState<string[]>([])
  const [permissions, setPermissions] = React.useState<string[]>([])
  const [isLoading, setIsLoading] = React.useState<boolean>(!parent)
  const [notifications, setNotifications] = React.useState<NotificationRecord[]>([])
  const [unreadCount, setUnreadCount] = React.useState<number>(0)
  const wsRef = React.useRef<WebSocket | null>(null)
  const refreshInFlightRef = React.useRef<Promise<boolean> | null>(null)
  const addAlertRef = React.useRef(addAlert)
  const triggerActionRef = React.useRef<((id: string, actionId: string, payload?: Record<string, unknown>) => Promise<void>) | null>(null)
  addAlertRef.current = addAlert

  const tryRefreshSession = React.useCallback(async (): Promise<boolean> => {
    if (refreshInFlightRef.current) return refreshInFlightRef.current
    const pending = (async () => {
      try {
        const { error } = await api.auth.refresh.post({})
        return !error
      } catch {
        return false
      } finally {
        refreshInFlightRef.current = null
      }
    })()
    refreshInFlightRef.current = pending
    return pending
  }, [api])

  const refresh = React.useCallback(async () => {
    if (parent) {
      await parent.refresh()
      return
    }
    try {
      let { data: meData, error: meError } = await api.auth.me.get()
      if (meError?.status === 401) {
        const refreshed = await tryRefreshSession()
        if (refreshed) {
          const retry = await api.auth.me.get()
          meData = retry.data
          meError = retry.error
        }
      }
      if (meError || !meData?.user) {
        setUser(null)
        setRoles([])
        setPermissions([])
        return
      }
      const baseUser = meData.user as unknown as Record<string, unknown>
      const [profileResult, accessResult] = await Promise.allSettled([
        api.profile.get(),
        api.roles.me.get({ query: appId ? { appId } : {} }),
      ])
      if (accessResult.status === "fulfilled" && !accessResult.value.error && accessResult.value.data) {
        setRoles(Array.isArray(accessResult.value.data.roles) ? accessResult.value.data.roles : [])
        setPermissions(Array.isArray(accessResult.value.data.permissions) ? accessResult.value.data.permissions : [])
      } else {
        setRoles(Array.isArray(meData.roles) ? meData.roles : [])
        setPermissions(Array.isArray(meData.permissions) ? meData.permissions : [])
      }
      if (profileResult.status === "fulfilled" && !profileResult.value.error && profileResult.value.data?.profile) {
        setUser(toSafeUser({ ...baseUser, ...(profileResult.value.data.profile as unknown as Record<string, unknown>) }))
        return
      }
      setUser(toSafeUser(baseUser))
    } catch {
      setUser(null)
      setRoles([])
      setPermissions([])
    } finally {
      setIsLoading(false)
    }
  }, [api, appId, parent, tryRefreshSession])

  const sendWs = React.useCallback((payload: Record<string, unknown>): boolean => {
    const ws = wsRef.current
    if (!ws || ws.readyState !== WebSocket.OPEN) return false
    ws.send(JSON.stringify(payload))
    return true
  }, [])

  const refreshNotifications = React.useCallback(async () => {
    if (parent) {
      await parent.refreshNotifications()
      return
    }
    sendWs({ type: "sync" })
  }, [parent, sendWs])

  const triggerNotificationAction = React.useCallback(
    async (notificationId: string, actionId: string, payload?: Record<string, unknown>) => {
      if (parent) {
        await parent.triggerNotificationAction(notificationId, actionId, payload)
        return
      }
      sendWs({ type: "action", notificationId, actionId, payload: payload ?? {} })
    },
    [parent, sendWs]
  )
  triggerActionRef.current = triggerNotificationAction

  const markNotificationRead = React.useCallback(
    async (id: string) => {
      if (parent) {
        await parent.markNotificationRead(id)
        return
      }
      sendWs({ type: "read", notificationId: id })
      setNotifications((prev) => {
        const next = prev.map((n) => (n.id === id ? { ...n, read: true } : n))
        setUnreadCount(next.filter((n) => !n.read).length)
        return next
      })
      addAlertRef.current({
        priority: "low",
        duration: 3_000,
        header: "Notification marked as read",
      })
    },
    [parent, sendWs]
  )
  triggerActionRef.current = triggerNotificationAction

  const markAllNotificationsRead = React.useCallback(
    async (appId?: string) => {
      if (parent) {
        await parent.markAllNotificationsRead(appId)
        return
      }
      sendWs({ type: "read_all", ...(appId ? { appId } : {}) })
      setNotifications((prev) => {
        const next = prev.map((n) => (!appId || n.appId === appId ? { ...n, read: true } : n))
        setUnreadCount(next.filter((n) => !n.read).length)
        return next
      })
      addAlertRef.current({
        priority: "low",
        duration: 3_000,
        header: "All notifications marked as read",
      })
    },
    [parent, sendWs]
  )
  triggerActionRef.current = triggerNotificationAction

  const deleteNotification = React.useCallback(
    async (id: string) => {
      if (parent) {
        await parent.deleteNotification(id)
        return
      }
      sendWs({ type: "delete", notificationId: id })
      setNotifications((prev) => {
        const next = prev.filter((n) => n.id !== id)
        setUnreadCount(next.filter((n) => !n.read).length)
        return next
      })
      addAlertRef.current({
        priority: "low",
        duration: 3_000,
        header: "Notification deleted",
      })
    },
    [parent, sendWs]
  )
  triggerActionRef.current = triggerNotificationAction

  React.useEffect(() => {
    if (parent) return
    void refresh()
    const onUpdated = () => {
      void refresh()
    }
    window.addEventListener("eleuthia:profile-updated", onUpdated)
    return () => window.removeEventListener("eleuthia:profile-updated", onUpdated)
  }, [parent, refresh])

  const userId = user?.id ?? null

  React.useEffect(() => {
    if (parent || !userId) {
      if (!parent) {
        wsRef.current?.close()
        wsRef.current = null
        setNotifications([])
        setUnreadCount(0)
      }
      return
    }

    let disposed = false
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null
    let pingTimer: ReturnType<typeof setInterval> | null = null
    let attempt = 0

    const resolveWsUrl = () => {
      const wsProtocol = window.location.protocol === "https:" ? "wss:" : "ws:"
      if (window.location.protocol === "http:") {
        return `${wsProtocol}//${window.location.hostname}:11000/notifications/ws`
      }
      const host = window.location.host
      const dotIdx = host.indexOf(".")
      if (dotIdx > 0) {
        const sub = host.slice(0, dotIdx)
        const rest = host.slice(dotIdx)
        const eleuthiaSub = sub.startsWith("dev-") ? "dev-eleuthia" : "eleuthia"
        return `${wsProtocol}//${eleuthiaSub}${rest}${base}/notifications/ws`
      }
      return `${wsProtocol}//${host}${base}/notifications/ws`
    }

    const connect = async () => {
      if (disposed) return
      let ticket: string | null = null
      try {
        const { data, error } = await api.notifications["ws-ticket"].get()
        if (!error && data?.ticket) {
          ticket = data.ticket
        }
      } catch {
        // Retry below
      }
      if (disposed) return
      if (!ticket) {
        const delayMs = Math.min(30_000, 2_000 * Math.pow(2, attempt))
        attempt++
        reconnectTimer = setTimeout(() => void connect(), delayMs)
        return
      }

      const ws = new WebSocket(resolveWsUrl())
      wsRef.current = ws

      ws.onopen = () => {
        attempt = 0
        ws.send(JSON.stringify({ type: "auth", ticket }))
        if (pingTimer) clearInterval(pingTimer)
        pingTimer = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "ping" }))
          }
        }, 25_000)
      }

      ws.onmessage = (event) => {
        try {
          const parsed = JSON.parse(String(event.data)) as NotificationStreamEvent
          if (parsed.type === "sync" && Array.isArray(parsed.notifications)) {
            setNotifications(parsed.notifications)
            setUnreadCount(typeof parsed.unreadCount === "number" ? parsed.unreadCount : parsed.notifications.filter((n) => !n.read).length)
            return
          }

          if ((parsed.type === "created" || parsed.type === "updated") && parsed.notification) {
            const resolved = parsed.notification
            setNotifications((prev) => {
              const without = prev.filter((n) => n.id !== resolved.id)
              const next = [resolved, ...without]
              setUnreadCount(next.filter((n) => !n.read).length)
              return next
            })

            const alertId = resolved.tag ? `notif:${resolved.appId}:${resolved.tag}` : `notif:${resolved.id}`
            addAlertRef.current({
              id: alertId,
              priority: resolved.priority,
              duration: PRIORITY_ALERT_DURATION_MS[resolved.priority],
              header: `${resolved.appId.toUpperCase()} · ${resolved.title}`,
              body: resolved.body ?? undefined,
              controls:
                resolved.blocks && resolved.blocks.length > 0 ? (
                  <NotificationBlocksRenderer
                    blocks={resolved.blocks}
                    actionState={resolved.actionState}
                    onAction={(actionId, payload) => (triggerActionRef.current ? triggerActionRef.current(resolved.id, actionId, payload) : Promise.resolve())}
                  />
                ) : undefined,
            })
          } else if (parsed.type === "read" && parsed.notificationId) {
            setNotifications((prev) => {
              const next = prev.map((n) => (n.id === parsed.notificationId ? { ...n, read: true } : n))
              setUnreadCount(next.filter((n) => !n.read).length)
              return next
            })
          } else if (parsed.type === "read_all") {
            setNotifications((prev) => {
              const next = prev.map((n) => (!parsed.appId || n.appId === parsed.appId ? { ...n, read: true } : n))
              setUnreadCount(next.filter((n) => !n.read).length)
              return next
            })
          } else if (parsed.type === "deleted" && parsed.notificationId) {
            setNotifications((prev) => {
              const next = prev.filter((n) => n.id !== parsed.notificationId)
              setUnreadCount(next.filter((n) => !n.read).length)
              return next
            })
          } else if (parsed.type === "action_state" && parsed.notificationId && parsed.actionState) {
            setNotifications((prev) => prev.map((n) => (n.id === parsed.notificationId ? { ...n, actionState: parsed.actionState ?? null, read: true } : n)))
          }
        } catch {
          // Ignore malformed WS payload
        }
      }

      ws.onclose = (ev) => {
        if (pingTimer) {
          clearInterval(pingTimer)
          pingTimer = null
        }
        if (wsRef.current === ws) wsRef.current = null
        if (!disposed && ev.code !== 1008) {
          const delayMs = Math.min(30_000, 2_000 * Math.pow(2, attempt))
          attempt++
          reconnectTimer = setTimeout(() => void connect(), delayMs)
        }
      }
    }

    void connect()

    return () => {
      disposed = true
      if (reconnectTimer) clearTimeout(reconnectTimer)
      if (pingTimer) clearInterval(pingTimer)
      wsRef.current?.close()
      wsRef.current = null
    }
  }, [api, base, parent, userId])

  const hasRole = React.useCallback((role: string) => checkHasRole(roles, role), [roles])
  const hasPermission = React.useCallback((permission: string) => checkHasPermission(permissions, permission), [permissions])

  const value = React.useMemo<EleuthiaContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      roles,
      permissions,
      hasRole,
      hasPermission,
      refresh,
      setUser,
      notifications,
      unreadCount,
      refreshNotifications,
      markNotificationRead,
      markAllNotificationsRead,
      deleteNotification,
      triggerNotificationAction,
    }),
    [user, isLoading, roles, permissions, hasRole, hasPermission, refresh, notifications, unreadCount, refreshNotifications, markNotificationRead, markAllNotificationsRead, deleteNotification, triggerNotificationAction]
  )

  if (parent) {
    return <>{children}</>
  }

  return <EleuthiaContext.Provider value={value}>{children}</EleuthiaContext.Provider>
}

export function useEleuthia(): EleuthiaContextValue {
  const ctx = React.useContext(EleuthiaContext)
  if (!ctx) {
    return {
      user: null,
      isAuthenticated: false,
      isLoading: false,
      roles: [],
      permissions: [],
      hasRole: () => false,
      hasPermission: () => false,
      refresh: async () => {
        // No-op outside EleuthiaProvider
      },
      setUser: () => {
        // No-op outside EleuthiaProvider
      },
      notifications: [],
      unreadCount: 0,
      refreshNotifications: async () => {},
      markNotificationRead: async () => {},
      markAllNotificationsRead: async () => {},
      deleteNotification: async () => {},
      triggerNotificationAction: async () => {},
    }
  }
  return ctx
}

export const useUser = useEleuthia
