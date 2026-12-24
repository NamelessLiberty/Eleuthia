"use client"

import * as React from "react"
import { Button, IconRefresh } from "@NamelessLiberty/hephaestus"

export interface AdminPageHeaderProps {
  title: string
  description: string
  onRefresh?: () => void
  isRefreshing?: boolean
  actions?: React.ReactNode
}

export function AdminPageHeader({
  title,
  description,
  onRefresh,
  isRefreshing = false,
  actions,
}: AdminPageHeaderProps) {
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="flex items-center gap-2">
        {onRefresh ? (
          <Button
            type="button"
            variant="outline"
            size="m"
            iconOnly
            aria-label="Refresh"
            loading={isRefreshing}
            onClick={onRefresh}
          >
            <IconRefresh className="size-4" aria-hidden="true" />
          </Button>
        ) : null}
        {actions}
      </div>
    </header>
  )
}
