"use client"

import { cn } from "@NamelessLiberty/hephaestus"
import { EileithyiaCharacterPanel } from "./eileithyia-character-panel"
import type { EileithyiaCharacterPanelProps } from "./eileithyia-character-panel"

export interface AuthMediaPanelProps extends EileithyiaCharacterPanelProps {
  panelClassName?: string
}

export function AuthMediaPanel({ panelClassName, ...panelProps }: AuthMediaPanelProps) {
  return (
    <div
      className={cn(
        "relative hidden h-full w-full items-center justify-center overflow-hidden border-s border-border bg-surface-low p-0 md:flex",
        panelClassName
      )}
    >
      <EileithyiaCharacterPanel {...panelProps} />
    </div>
  )
}
