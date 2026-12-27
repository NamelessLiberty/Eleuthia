"use client"

import * as React from "react"
import { Avatar, AvatarFallback, AvatarImage, Dropdown, DropdownContent, DropdownItem, DropdownSeparator, DropdownTrigger, IconCheck, cn } from "@NamelessLiberty/hephaestus"
import { resolveBrowserUrl, useApps } from "./react"

export interface AppSelectorProps {
  value: string
  onChange: (appId: string) => void
  emptyLabel?: string
  triggerClassName?: string
  align?: "start" | "end"
}

export function AppSelector({ value, onChange, emptyLabel = "All apps", triggerClassName, align = "start" }: AppSelectorProps) {
  const { apps } = useApps()
  const selected = React.useMemo(() => (value ? apps.find((a) => a.id.toLowerCase() === value.toLowerCase()) : undefined), [apps, value])

  return (
    <Dropdown>
      <DropdownTrigger variant="outline" size="s" className={cn("font-normal justify-between", triggerClassName)}>
        <span className="min-w-0 gap-1.5 flex items-center">
          {selected ? (
            <>
              <Avatar size="xs" className="size-3.5">
                <AvatarImage src={resolveBrowserUrl(selected.logo) ?? "/logo.png"} alt={selected.name} />
                <AvatarFallback className="font-bold text-[8px]">{(selected.name[0] ?? "N").toUpperCase()}</AvatarFallback>
              </Avatar>
              <span className="truncate">{selected.name}</span>
            </>
          ) : (
            <span className="truncate text-muted-foreground">{emptyLabel}</span>
          )}
        </span>
      </DropdownTrigger>
      <DropdownContent side="bottom" align={align} offset={4} className="z-[90]!">
        <DropdownItem onClick={() => onChange("")} className="text-xs justify-between">
          <span className="text-muted-foreground">{emptyLabel}</span>
          {!value ? <IconCheck className="size-3.5 text-primary" /> : null}
        </DropdownItem>
        <DropdownSeparator />
        {apps.map((app) => {
          const isSelected = value.toLowerCase() === app.id.toLowerCase()
          return (
            <DropdownItem key={app.id} onClick={() => onChange(app.id)} className="text-xs justify-between">
              <span className="gap-2 flex items-center">
                <Avatar size="xs" className="size-3.5">
                  <AvatarImage src={resolveBrowserUrl(app.logo) ?? "/logo.png"} alt={app.name} />
                  <AvatarFallback className="font-bold text-[8px]">{(app.name[0] ?? "N").toUpperCase()}</AvatarFallback>
                </Avatar>
                <span>{app.name}</span>
              </span>
              {isSelected ? <IconCheck className="size-3.5 text-primary" /> : null}
            </DropdownItem>
          )
        })}
      </DropdownContent>
    </Dropdown>
  )
}
