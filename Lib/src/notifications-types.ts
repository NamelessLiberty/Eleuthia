export type NotificationPriority = "none" | "low" | "medium" | "high" | "ultra"

export type NotificationBlock =
  | {
      type: "progress"
      id: string
      label?: string
      value: number
      max?: number
    }
  | {
      type: "actionConfirm"
      id: string
      confirmLabel?: string
      denyLabel?: string
      confirmActionId: string
      denyActionId?: string
    }
  | {
      type: "actionInputs"
      id: string
      submitLabel?: string
      actionId: string
      fields: Array<{
        name: string
        label?: string
        placeholder?: string
        required?: boolean
        secret?: boolean
      }>
    }
  | {
      type: "actionSelect"
      id: string
      label?: string
      actionId: string
      options: Array<{ label: string; value: string }>
    }
  | {
      type: "actionButton"
      id: string
      label: string
      actionId: string
      variant?: "default" | "outline" | "destructive"
    }

export interface NotificationRecord {
  id: string
  userId: string
  appId: string
  tag: string | null
  title: string
  body: string | null
  icon: string | null
  image: string | null
  link: string | null
  priority: NotificationPriority
  blocks: NotificationBlock[] | null
  actionState: Record<string, unknown> | null
  callbackAction: string | null
  callbackPath: string | null
  read: boolean
  readAt: string | null
  expiresAt: string | null
  createdAt: string
  updatedAt: string
}

export interface NotificationPreferenceRecord {
  appId: string
  inAppEnabled: boolean
  toastEnabled: boolean
  pushEnabled: boolean
  mutedUntil: string | null
}

export interface NotificationStreamEvent {
  type: "sync" | "created" | "updated" | "read" | "read_all" | "deleted" | "action_state"
  userId: string
  notifications?: NotificationRecord[]
  unreadCount?: number
  notification?: NotificationRecord
  notificationId?: string
  appId?: string
  actionState?: Record<string, unknown>
}
