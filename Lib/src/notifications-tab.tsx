"use client"

import * as React from "react"
import {
  Alert,
  AlertBody,
  AlertControls,
  AlertHeader,
  Button,
  IconBell,
  IconCheck,
  IconExternalLink,
  IconTrash,
  ScrollContainer,
  cn,
} from "@NamelessLiberty/hephaestus"
import { AppSelector } from "./app-selector"
import { useEleuthia } from "./eleuthia-provider"
import { NotificationBlocksRenderer } from "./notifications-blocks"
import type { NotificationRecord } from "./notifications-types"
import { resolveBrowserUrl, useApps } from "./react"
import type { RegisteredAppInfo } from "./react"

export interface NotificationsPanelProps {
  apiBaseUrl?: string
  currentAppId?: string
  onNavigate?: () => void
}

const SWIPE_READ_THRESHOLD_PX = 52
const SWIPE_DELETE_THRESHOLD_PX = 135
const SWIPE_MAX_OFFSET_PX = 180

function getGradientTextStyle(gradient?: string): React.CSSProperties | undefined {
  if (!gradient) return undefined
  return {
    backgroundImage: gradient,
    WebkitBackgroundClip: "text",
    backgroundClip: "text",
    WebkitTextFillColor: "transparent",
    color: "transparent",
  }
}

interface SwipeableNotificationItemProps {
  item: NotificationRecord
  app?: RegisteredAppInfo
  onRead: (id: string) => Promise<void>
  onDelete: (id: string) => Promise<void>
  onAction: (id: string, actionId: string, payload?: Record<string, unknown>) => Promise<void>
  onNavigate?: () => void
}

function SwipeableNotificationItem({
  item,
  app,
  onRead,
  onDelete,
  onAction,
  onNavigate,
}: SwipeableNotificationItemProps) {
  const [offsetX, setOffsetX] = React.useState(0)
  const [dragging, setDragging] = React.useState(false)
  const startXRef = React.useRef<number | null>(null)

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    if (target.closest("button, input, a, select")) return
    startXRef.current = e.clientX
    setDragging(true)
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (startXRef.current === null) return
    const delta = e.clientX - startXRef.current
    if (delta >= 0) {
      setOffsetX(0)
      return
    }
    setOffsetX(Math.max(-SWIPE_MAX_OFFSET_PX, delta))
  }

  const finishSwipe = () => {
    if (startXRef.current === null) return
    startXRef.current = null
    setDragging(false)
    const abs = Math.abs(offsetX)
    if (abs >= SWIPE_DELETE_THRESHOLD_PX) {
      setOffsetX(0)
      void onDelete(item.id)
      return
    }
    if (abs >= SWIPE_READ_THRESHOLD_PX && !item.read) {
      setOffsetX(0)
      void onRead(item.id)
      return
    }
    setOffsetX(0)
  }

  const absOffset = Math.abs(offsetX)
  const isDeleteIntent = absOffset >= SWIPE_DELETE_THRESHOLD_PX
  const isReadIntent = absOffset >= SWIPE_READ_THRESHOLD_PX && !isDeleteIntent
  const appLogo = resolveBrowserUrl(app?.logo)

  return (
    <div className="relative overflow-hidden rounded-(--radius-md)">
      {absOffset > 6 ? (
        <div
          className={cn(
            "absolute inset-0 flex items-center justify-end gap-1.5 rounded-(--radius-md) px-4 text-xs font-medium transition-colors",
            isDeleteIntent
              ? "bg-(--color-negative-vibrant)/25 text-(--color-negative-vibrant)"
              : isReadIntent
                ? "bg-(--color-primary-vibrant)/20 text-(--color-primary-vibrant)"
                : "bg-(--surface)/60 text-muted-foreground"
          )}
        >
          {isDeleteIntent ? (
            <>
              <IconTrash className="size-4" />
              <span>Delete</span>
            </>
          ) : (
            <>
              <IconCheck className="size-4" />
              <span>{item.read ? "Release to delete" : "Mark read"}</span>
            </>
          )}
        </div>
      ) : null}

      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishSwipe}
        onPointerCancel={finishSwipe}
        style={{
          transform: `translateX(${offsetX}px)`,
          transition: dragging ? "none" : "transform 180ms cubic-bezier(0.22, 1, 0.36, 1)",
        }}
        className="relative touch-pan-y select-none"
      >
        <Alert
          priority={item.priority}
          className={cn(
            "group items-start p-2.5 transition-opacity",
            item.read && "border-border/50 opacity-50"
          )}
        >
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <AlertHeader className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                {!item.read ? (
                  <span className="size-1.5 shrink-0 rounded-full bg-(--color-primary-vibrant)" aria-label="Unread" />
                ) : null}
                {appLogo ? (
                  <img src={appLogo} alt={app?.name ?? item.appId} className="size-4 shrink-0 rounded-md object-cover" />
                ) : null}
                <span className="truncate text-xs font-semibold" style={getGradientTextStyle(app?.gradient)}>
                  {app?.name ?? item.appId}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                {item.link ? (
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    iconOnly
                    aria-label="Open link"
                    onClick={() => {
                      onNavigate?.()
                      window.open(item.link!, "_blank", "noopener,noreferrer")
                    }}
                  >
                    <IconExternalLink className="size-3.5" />
                  </Button>
                ) : null}
                {!item.read ? (
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    iconOnly
                    aria-label="Mark as read"
                    onClick={() => void onRead(item.id)}
                  >
                    <IconCheck className="size-3.5" />
                  </Button>
                ) : null}
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  iconOnly
                  aria-label="Delete notification"
                  onClick={() => void onDelete(item.id)}
                >
                  <IconTrash className="size-3.5" />
                </Button>
              </div>
            </AlertHeader>

            <p className={cn("truncate text-xs text-foreground", item.read ? "font-normal text-muted-foreground" : "font-semibold")}>
              {item.title}
            </p>

            {item.body ? (
              <AlertBody className="whitespace-pre-wrap text-[11px] text-muted-foreground">{item.body}</AlertBody>
            ) : null}

            {item.blocks && item.blocks.length > 0 ? (
              <AlertControls>
                <NotificationBlocksRenderer
                  blocks={item.blocks}
                  actionState={item.actionState}
                  onAction={(actionId, payload) => onAction(item.id, actionId, payload)}
                />
              </AlertControls>
            ) : null}
          </div>
        </Alert>
      </div>
    </div>
  )
}

export function NotificationsPanel({ onNavigate }: NotificationsPanelProps) {
  const {
    notifications,
    unreadCount,
    markNotificationRead,
    markAllNotificationsRead,
    deleteNotification,
    triggerNotificationAction,
  } = useEleuthia()
  const { apps } = useApps()

  const [appFilter, setAppFilter] = React.useState<string>("")
  const [unreadOnly, setUnreadOnly] = React.useState(false)

  const filtered = React.useMemo(() => {
    return notifications.filter((n: NotificationRecord) => {
      if (appFilter && n.appId.toLowerCase() !== appFilter.toLowerCase()) return false
      if (unreadOnly && n.read) return false
      return true
    })
  }, [notifications, appFilter, unreadOnly])

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden rounded-2xl border border-(--border) bg-(--surface)/50 p-3">
      <div className="flex shrink-0 items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <IconBell className="size-4 text-muted-foreground" />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Notifications</span>
        </div>

        <div className="flex items-center gap-1.5">
          <AppSelector
            value={appFilter}
            onChange={setAppFilter}
            emptyLabel="All apps"
            align="end"
            triggerClassName="h-7 min-w-28"
          />

          <Button
            type="button"
            size="xs"
            variant={unreadOnly ? "default" : "outline"}
            onClick={() => setUnreadOnly((v) => !v)}
            className="h-7 text-[11px]"
          >
            Unread
          </Button>

          {unreadCount > 0 ? (
            <Button
              type="button"
              size="xs"
              variant="ghost"
              iconOnly
              onClick={() => void markAllNotificationsRead(appFilter || undefined)}
              aria-label="Mark all read"
              title="Mark all read"
            >
              <IconCheck className="size-3.5" />
            </Button>
          ) : null}
        </div>
      </div>

      <ScrollContainer className="min-h-0 flex-1 pr-0.5">
        {filtered.length === 0 ? (
          <div className="flex h-full min-h-40 flex-col items-center justify-center gap-2 text-muted-foreground">
            <IconBell className="size-6 opacity-50" />
            <p className="text-xs font-medium">No notifications found</p>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {filtered.map((item) => {
              const app = apps.find((a) => a.id.toLowerCase() === item.appId.toLowerCase())
              return (
                <SwipeableNotificationItem
                  key={item.id}
                  item={item}
                  app={app}
                  onRead={markNotificationRead}
                  onDelete={deleteNotification}
                  onAction={triggerNotificationAction}
                  onNavigate={onNavigate}
                />
              )
            })}
          </div>
        )}
      </ScrollContainer>
    </div>
  )
}
