"use client"

import * as React from "react"
import { Button, Input } from "@NamelessLiberty/hephaestus"
import type { NotificationBlock } from "./notifications-types"

export interface NotificationBlocksRendererProps {
  blocks: NotificationBlock[]
  actionState: Record<string, unknown> | null
  onAction: (actionId: string, payload?: Record<string, unknown>) => Promise<void>
}

export function NotificationBlocksRenderer({ blocks, actionState, onAction }: NotificationBlocksRendererProps) {
  const [inputs, setInputs] = React.useState<Record<string, string>>({})
  const [busyAction, setBusyAction] = React.useState<string | null>(null)

  const submitAction = async (actionId: string, payload?: Record<string, unknown>) => {
    setBusyAction(actionId)
    try {
      await onAction(actionId, payload)
    } finally {
      setBusyAction(null)
    }
  }

  const submittedActionId = typeof actionState?.actionId === "string" ? actionState.actionId : null

  return (
    <div className="mt-2 flex flex-col gap-2">
      {blocks.map((block) => {
        if (block.type === "progress") {
          const max = block.max && block.max > 0 ? block.max : 100
          const pct = Math.max(0, Math.min(100, Math.round((block.value / max) * 100)))
          return (
            <div key={block.id} className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>{block.label ?? "Progress"}</span>
                <span>{pct}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div className="h-full bg-(--color-primary-vibrant) transition-all" style={{ width: `${pct}%` }} />
              </div>
            </div>
          )
        }

        if (block.type === "actionConfirm") {
          return (
            <div key={block.id} className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                size="xs"
                disabled={busyAction !== null}
                onClick={() => void submitAction(block.confirmActionId, { confirmed: true })}
              >
                {block.confirmLabel ?? "Confirm"}
              </Button>
              {block.denyActionId ? (
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  disabled={busyAction !== null}
                  onClick={() => void submitAction(block.denyActionId!, { confirmed: false })}
                >
                  {block.denyLabel ?? "Deny"}
                </Button>
              ) : null}
            </div>
          )
        }

        if (block.type === "actionButton") {
          return (
            <div key={block.id} className="flex items-center gap-1.5">
              <Button
                type="button"
                size="xs"
                variant={block.variant === "destructive" ? "destructive" : block.variant === "outline" ? "outline" : "default"}
                disabled={busyAction !== null}
                onClick={() => void submitAction(block.actionId)}
              >
                {block.label}
              </Button>
            </div>
          )
        }

        if (block.type === "actionSelect") {
          return (
            <div key={block.id} className="flex flex-wrap items-center gap-1.5">
              {block.label ? <span className="text-[11px] text-muted-foreground">{block.label}:</span> : null}
              {block.options.map((opt) => (
                <Button
                  key={opt.value}
                  type="button"
                  size="xs"
                  variant={submittedActionId === block.actionId ? "default" : "outline"}
                  disabled={busyAction !== null}
                  onClick={() => void submitAction(block.actionId, { value: opt.value })}
                >
                  {opt.label}
                </Button>
              ))}
            </div>
          )
        }

        if (block.type === "actionInputs") {
          return (
            <form
              key={block.id}
              className="flex flex-col gap-1.5"
              onSubmit={(e) => {
                e.preventDefault()
                const payload: Record<string, string> = {}
                for (const field of block.fields) {
                  payload[field.name] = inputs[field.name] ?? ""
                }
                void submitAction(block.actionId, payload)
              }}
            >
              {block.fields.map((field) => (
                <Input
                  key={field.name}
                  type={field.secret ? "password" : "text"}
                  placeholder={field.placeholder ?? field.label ?? field.name}
                  required={field.required}
                  value={inputs[field.name] ?? ""}
                  onChange={(e) => setInputs((prev) => ({ ...prev, [field.name]: e.target.value }))}
                  className="h-7 text-xs"
                />
              ))}
              <Button type="submit" size="xs" disabled={busyAction !== null} className="self-start">
                {block.submitLabel ?? "Submit"}
              </Button>
            </form>
          )
        }

        return null
      })}
      {submittedActionId ? (
        <span className="text-[10px] text-muted-foreground">Action "{submittedActionId}" submitted</span>
      ) : null}
    </div>
  )
}
