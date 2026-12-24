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
  SwipeActions,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  cn,
  type SwipeAction,
} from "@NamelessLiberty/hephaestus"
import { useEleuthiaI18n } from "./i18n"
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
  const { t } = useEleuthiaI18n()
  const appLogo = resolveBrowserUrl(app?.logo)

  const rightActions = React.useMemo<SwipeAction[]>(() => {
    const actions: SwipeAction[] = [
      {
        id: "delete",
        label: t("notifications.delete"),
        icon: <IconTrash className="size-4" />,
        tone: "destructive",
        onAction: () => onDelete(item.id),
      },
    ]
    if (!item.read) {
      actions.unshift({
        id: "read",
        label: t("notifications.markRead"),
        icon: <IconCheck className="size-4" />,
        tone: "primary",
        onAction: () => onRead(item.id),
      })
    }
    return actions
  }, [item.id, item.read, onDelete, onRead, t])

  return (
    <SwipeActions
      releaseMode="stepped"
      partialThreshold={SWIPE_READ_THRESHOLD_PX}
      fullSwipeThreshold={SWIPE_DELETE_THRESHOLD_PX}
      rightActions={rightActions}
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
                  <span className="size-1.5 shrink-0 rounded-full bg-primary" aria-label={t("notifications.unread")} />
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
                    aria-label={t("notifications.openLink")}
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
                    aria-label={t("notifications.markAsRead")}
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
                  aria-label={t("notifications.deleteNotification")}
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
    </SwipeActions>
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
  const { t } = useEleuthiaI18n()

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
    <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden rounded-2xl border border-border bg-surface/50 p-3">
      <div className="flex shrink-0 items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <IconBell className="size-4 text-muted-foreground" />
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{t("notifications.title")}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <AppSelector
            value={appFilter}
            onChange={setAppFilter}
            emptyLabel={t("notifications.allApps")}
            align="end"
            triggerClassName="min-w-28"
          />

          <Button
            type="button"
            size="s"
            variant={unreadOnly ? "default" : "outline"}
            onClick={() => setUnreadOnly((v) => !v)}
          >
            {t("notifications.unread")}
          </Button>

          {unreadCount > 0 ? (
            <Tooltip>
              <TooltipTrigger>
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  iconOnly
                  onClick={() => void markAllNotificationsRead(appFilter || undefined)}
                  aria-label={t("notifications.markAllRead")}
                >
                  <IconCheck className="size-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{t("notifications.markAllRead")}</TooltipContent>
            </Tooltip>
          ) : null}
        </div>
      </div>

      <ScrollContainer className="min-h-0 flex-1 pe-0.5">
        {filtered.length === 0 ? (
          <div className="flex h-full min-h-40 flex-col items-center justify-center gap-2 text-muted-foreground">
            <IconBell className="size-6 opacity-50" />
            <p className="text-xs font-medium">{t("notifications.empty")}</p>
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
