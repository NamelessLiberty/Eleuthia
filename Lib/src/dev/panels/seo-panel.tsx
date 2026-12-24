"use client"

import React, { useState } from "react"
import { IconAlertTriangle, IconCircleCheck, IconEye, IconRefresh } from "@NamelessLiberty/hephaestus/icons"
import { Button, cn } from "@NamelessLiberty/hephaestus"
import { PlatformPreviews } from "../platform-previews"
import { MetadataDiagnostics } from "../metadata-diagnostics"
import type { DiagnosticItem, PageMetadataInfo, SocialPlatformId } from "../types"

interface SeoPanelProps {
  metadata: PageMetadataInfo
  diagnostics: DiagnosticItem[]
  warnCount: number
  refresh: () => void
}

export function SeoPanel({ metadata, diagnostics, warnCount, refresh }: SeoPanelProps) {
  const [subTab, setSubTab] = useState<"previews" | "diagnostics">("previews")
  const [selectedPlatform, setSelectedPlatform] = useState<SocialPlatformId>("discord")

  return (
    <div className="min-h-0 flex h-full flex-col">
      <div className="gap-2 px-3 py-2 flex items-center justify-between border-b border-border/70">
        <div className="gap-1 flex items-center">
          <button
            type="button"
            onClick={() => setSubTab("previews")}
            className={cn("gap-1.5 px-2.5 py-1 text-xs flex items-center rounded-md font-mono transition-colors", subTab === "previews" ? "font-semibold bg-accent text-foreground" : "text-muted-foreground hover:text-foreground")}
          >
            <IconEye className="size-3.5" />
            <span>Social Previews</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab("diagnostics")}
            className={cn("gap-1.5 px-2.5 py-1 text-xs flex items-center rounded-md font-mono transition-colors", subTab === "diagnostics" ? "font-semibold bg-accent text-foreground" : "text-muted-foreground hover:text-foreground")}
          >
            {warnCount > 0 ? <IconAlertTriangle className="size-3.5 text-amber-400" /> : <IconCircleCheck className="size-3.5 text-emerald-400" />}
            <span>Diagnostics</span>
            {warnCount > 0 && <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-bold text-amber-400 text-[10px]">{warnCount}</span>}
          </button>
        </div>

        <Button variant="ghost" onClick={refresh} aria-label="Re-inspect document.head">
          <IconRefresh className="size-3.5" />
          <span>Refresh</span>
        </Button>
      </div>

      <div className="min-h-0 p-4 flex-1 overflow-y-auto">
        {subTab === "previews" ? <PlatformPreviews metadata={metadata} selectedPlatform={selectedPlatform} onSelectPlatform={setSelectedPlatform} /> : <MetadataDiagnostics metadata={metadata} diagnostics={diagnostics} />}
      </div>
    </div>
  )
}
