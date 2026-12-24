"use client"

import React, { useState, useMemo } from "react"
import { IconCircleCheck, IconAlertTriangle, IconAlertCircle, IconInfoCircle, IconCopy, IconCheck, IconSearch, IconCode } from "@NamelessLiberty/hephaestus/icons"
import { Tooltip, TooltipContent, TooltipTrigger } from "@NamelessLiberty/hephaestus"
import type { PageMetadataInfo, DiagnosticItem } from "./types"

interface MetadataDiagnosticsProps {
  metadata: PageMetadataInfo
  diagnostics: DiagnosticItem[]
}

export function MetadataDiagnostics({ metadata, diagnostics }: MetadataDiagnosticsProps) {
  const [activeSubTab, setActiveSubTab] = useState<"checklist" | "raw">("checklist")
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [searchFilter, setSearchFilter] = useState("")

  const copyToClipboard = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKey(key)
      setTimeout(() => setCopiedKey(null), 2000)
    } catch {
      // fallback
    }
  }

  const filteredTags = useMemo(() => {
    if (!searchFilter.trim()) return metadata.rawTags
    const q = searchFilter.toLowerCase()
    return metadata.rawTags.filter((t) => t.key.toLowerCase().includes(q) || t.value.toLowerCase().includes(q) || t.rawHtml.toLowerCase().includes(q))
  }, [metadata.rawTags, searchFilter])

  const nextjsSnippet = useMemo(() => {
    return `import type { Metadata } from "next"

export const metadata: Metadata = {
  title: ${JSON.stringify(metadata.title || "")},
  description: ${JSON.stringify(metadata.description || "")},
  openGraph: {
    title: ${JSON.stringify(metadata.openGraph.title || metadata.title || "")},
    description: ${JSON.stringify(metadata.openGraph.description || metadata.description || "")},
    siteName: ${JSON.stringify(metadata.openGraph.siteName || "NamelessLiberty")},
    ${metadata.openGraph.image ? `images: [{ url: ${JSON.stringify(metadata.openGraph.image)} }],` : `// images: [{ url: "/og-image.png" }],`}
  },
  twitter: {
    card: ${JSON.stringify(metadata.twitter.card || "summary_large_image")},
    title: ${JSON.stringify(metadata.twitter.title || metadata.title || "")},
    description: ${JSON.stringify(metadata.twitter.description || metadata.description || "")},
    ${metadata.twitter.image ? `images: [${JSON.stringify(metadata.twitter.image)}],` : `// images: ["/og-image.png"],`}
  },
}`
  }, [metadata])

  const rawHtmlSnippet = useMemo(() => {
    return metadata.rawTags.map((t) => t.rawHtml).join("\n")
  }, [metadata.rawTags])

  return (
    <div className="gap-4 flex flex-col">
      <div className="pb-2 flex items-center justify-between border-b border-border/60">
        <div className="gap-1.5 rounded-xl p-1 text-xs flex items-center border border-border/50 bg-accent/60">
          <button
            type="button"
            onClick={() => setActiveSubTab("checklist")}
            className={`px-3 py-1 font-medium rounded-lg transition-all ${activeSubTab === "checklist" ? "shadow-xs bg-background text-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            Health Checklist ({diagnostics.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab("raw")}
            className={`px-3 py-1 font-medium rounded-lg transition-all ${activeSubTab === "raw" ? "shadow-xs bg-background text-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            Raw &lt;head&gt; Tags ({metadata.rawTags.length})
          </button>
        </div>

        <div className="gap-1.5 flex items-center">
          <Tooltip delayDuration={200}>
            <TooltipTrigger>
              <button
                type="button"
                onClick={() => copyToClipboard(nextjsSnippet, "nextjs")}
                aria-label="Copy as Next.js Metadata TypeScript object"
                className="gap-1 px-2.5 py-1 font-medium flex items-center rounded-lg border border-border/50 bg-accent/50 text-[11px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                {copiedKey === "nextjs" ? <IconCheck className="size-3 text-emerald-500" /> : <IconCode className="size-3" />}
                <span>{copiedKey === "nextjs" ? "Copied Next.js!" : "Copy Next.js"}</span>
              </button>
            </TooltipTrigger>
            <TooltipContent>Copy as Next.js Metadata TypeScript object</TooltipContent>
          </Tooltip>

          <Tooltip delayDuration={200}>
            <TooltipTrigger>
              <button
                type="button"
                onClick={() => copyToClipboard(rawHtmlSnippet, "html")}
                aria-label="Copy all raw HTML meta tags"
                className="gap-1 px-2.5 py-1 font-medium flex items-center rounded-lg border border-border/50 bg-accent/50 text-[11px] text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                {copiedKey === "html" ? <IconCheck className="size-3 text-emerald-500" /> : <IconCopy className="size-3" />}
                <span>{copiedKey === "html" ? "Copied HTML!" : "Copy HTML"}</span>
              </button>
            </TooltipTrigger>
            <TooltipContent>Copy all raw HTML meta tags</TooltipContent>
          </Tooltip>
        </div>
      </div>

      {activeSubTab === "checklist" && (
        <div className="gap-2.5 flex flex-col">
          {diagnostics.map((item) => (
            <div
              key={item.id}
              className={`gap-3 rounded-xl p-3 text-xs flex items-start border transition-colors ${
                item.status === "pass"
                  ? "border-emerald-500/20 bg-emerald-500/5 text-emerald-950 dark:text-emerald-200"
                  : item.status === "warn"
                    ? "border-amber-500/20 bg-amber-500/5 text-amber-950 dark:text-amber-200"
                    : item.status === "fail"
                      ? "border-rose-500/20 bg-rose-500/5 text-rose-950 dark:text-rose-200"
                      : "border-blue-500/20 bg-blue-500/5 text-blue-950 dark:text-blue-200"
              }`}
            >
              <div className="mt-0.5 shrink-0">
                {item.status === "pass" && <IconCircleCheck className="size-4 text-emerald-500" />}
                {item.status === "warn" && <IconAlertTriangle className="size-4 text-amber-500" />}
                {item.status === "fail" && <IconAlertCircle className="size-4 text-rose-500" />}
                {item.status === "info" && <IconInfoCircle className="size-4 text-blue-500" />}
              </div>

              <div className="min-w-0 gap-1 flex flex-1 flex-col">
                <div className="gap-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-foreground">{item.label}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                      item.status === "pass"
                        ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                        : item.status === "warn"
                          ? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
                          : item.status === "fail"
                            ? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
                            : "bg-blue-500/15 text-blue-600 dark:text-blue-400"
                    }`}
                  >
                    {item.status}
                  </span>
                </div>

                <div className="leading-relaxed text-muted-foreground">{item.message}</div>

                {item.value && <div className="rounded px-2 py-1 max-w-full truncate border border-border/50 bg-background/80 font-mono text-[11px] text-foreground/80">{item.value}</div>}

                {item.recommendation && <div className="mt-0.5 text-[11px] text-muted-foreground/80 italic">{item.recommendation}</div>}
              </div>
            </div>
          ))}
        </div>
      )}

      {activeSubTab === "raw" && (
        <div className="gap-3 flex flex-col">
          <div className="relative">
            <IconSearch className="start-3 size-3.5 absolute top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder="Filter tags (e.g. og:, twitter, canonical)..."
              value={searchFilter}
              onChange={(e) => setSearchFilter(e.target.value)}
              className="rounded-xl py-1.5 ps-9 pe-3 text-xs focus:ring-rose-500 w-full border border-border/60 bg-accent/40 text-foreground placeholder:text-muted-foreground focus:ring-1 focus:outline-none"
            />
          </div>

          <div className="gap-1.5 pe-1 flex max-h-[460px] flex-col overflow-y-auto">
            {filteredTags.length === 0 ? (
              <div className="py-8 text-xs text-center text-muted-foreground">No matching tags found.</div>
            ) : (
              filteredTags.map((tag) => (
                <div key={tag.id} className="group gap-2 p-2 flex items-start justify-between rounded-lg border border-border/40 bg-surface/60 transition-colors hover:border-border hover:bg-surface">
                  <div className="min-w-0 gap-0.5 flex flex-1 flex-col">
                    <span className="font-semibold text-rose-500 dark:text-rose-400 truncate font-mono text-[11px]">{tag.key}</span>
                    <span className="text-xs font-mono break-all text-foreground">{tag.value || <em className="text-muted-foreground">empty</em>}</span>
                  </div>

                  <Tooltip delayDuration={200}>
                    <TooltipTrigger>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(tag.rawHtml, tag.id)}
                        aria-label="Copy tag HTML"
                        className="rounded p-1 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:bg-accent hover:text-foreground"
                      >
                        {copiedKey === tag.id ? <IconCheck className="size-3.5 text-emerald-500" /> : <IconCopy className="size-3.5" />}
                      </button>
                    </TooltipTrigger>
                    <TooltipContent>Copy tag HTML</TooltipContent>
                  </Tooltip>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}
