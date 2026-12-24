"use client"

import React, { useState } from "react"
import { IconBrandDiscord, IconBrandX, IconBrandGoogle, IconBrandSlack, IconBrandFacebook, IconBrandTelegram, IconSun, IconMoon, IconPhoto } from "@NamelessLiberty/hephaestus/icons"
import type { PageMetadataInfo, SocialPlatformId } from "./types"

interface PlatformPreviewsProps {
  metadata: PageMetadataInfo
  selectedPlatform: SocialPlatformId
  onSelectPlatform: (platform: SocialPlatformId) => void
}

export function PlatformPreviews({ metadata, selectedPlatform, onSelectPlatform }: PlatformPreviewsProps) {
  const platforms: Array<{
    id: SocialPlatformId
    name: string
    icon: React.ComponentType<{ className?: string }>
  }> = [
    { id: "discord", name: "Discord", icon: IconBrandDiscord },
    { id: "twitter", name: "Twitter / X", icon: IconBrandX },
    { id: "google", name: "Google SERP", icon: IconBrandGoogle },
    { id: "slack", name: "Slack", icon: IconBrandSlack },
    { id: "facebook", name: "Facebook & LinkedIn", icon: IconBrandFacebook },
    { id: "telegram", name: "Telegram", icon: IconBrandTelegram },
  ]

  return (
    <div className="gap-4 flex flex-col">
      <div className="gap-1.5 rounded-xl p-1 flex flex-wrap border border-border/50 bg-accent/60">
        {platforms.map((p) => {
          const Icon = p.icon
          const isActive = selectedPlatform === p.id
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectPlatform(p.id)}
              className={`gap-1.5 px-2.5 py-1.5 text-xs font-medium flex items-center rounded-lg transition-all ${
                isActive ? "shadow-xs border border-border/60 bg-background text-foreground" : "text-muted-foreground hover:bg-background/40 hover:text-foreground"
              }`}
            >
              <Icon className="size-3.5" />
              <span>{p.name}</span>
            </button>
          )
        })}
      </div>

      <div className="pt-1">
        {selectedPlatform === "discord" && <DiscordPreview metadata={metadata} />}
        {selectedPlatform === "twitter" && <TwitterPreview metadata={metadata} />}
        {selectedPlatform === "google" && <GooglePreview metadata={metadata} />}
        {selectedPlatform === "slack" && <SlackPreview metadata={metadata} />}
        {selectedPlatform === "facebook" && <FacebookPreview metadata={metadata} />}
        {selectedPlatform === "telegram" && <TelegramPreview metadata={metadata} />}
      </div>
    </div>
  )
}

function DiscordPreview({ metadata }: { metadata: PageMetadataInfo }) {
  const embedColor = metadata.themeColor
  const title = metadata.openGraph.title || metadata.title || "NamelessLiberty"
  const description = metadata.openGraph.description || metadata.description || "No description provided."
  const image = metadata.openGraph.image || metadata.twitter.image
  const siteName = metadata.openGraph.siteName || "NamelessLiberty"

  return (
    <div className="gap-3 flex flex-col">
      <div className="text-xs flex items-center justify-between text-muted-foreground">
        <span className="font-semibold tracking-wider text-[11px] uppercase">Discord Embed Card</span>
        <span className="gap-1 flex items-center text-[11px]">
          <span className="size-2 bg-indigo-500 inline-block rounded-full" style={embedColor ? { backgroundColor: embedColor } : undefined} />
          Accent: {embedColor || "indigo-500"}
        </span>
      </div>

      <div className="rounded-xl border-zinc-900 bg-zinc-800 p-4 text-sm text-zinc-200 border font-sans shadow-md">
        <div className="mb-2 gap-2 flex items-center">
          <div className="size-6 bg-indigo-500 font-bold text-white flex items-center justify-center rounded-full text-[10px]">U</div>
          <span className="text-xs font-medium text-zinc-100">User</span>
          <span className="text-zinc-400 text-[10px]">Today at 12:00 PM</span>
        </div>

        <div className="mb-2 text-xs text-sky-400 break-all underline">{metadata.url || "https://localhost/..."}</div>

        <div className="gap-2 border-s-indigo-500 bg-zinc-900/70 p-3.5 text-xs flex max-w-[440px] flex-col rounded-lg border-s-[4px] shadow-sm" style={embedColor ? { borderInlineStartColor: embedColor } : undefined}>
          <div className="font-medium tracking-wide text-zinc-400 text-[11px]">{siteName}</div>
          <div className="text-sm leading-snug font-semibold text-sky-400 cursor-pointer hover:underline">{title}</div>
          <div className="text-xs leading-relaxed text-zinc-200 line-clamp-4 whitespace-pre-wrap">{description}</div>

          {image ? (
            <div className="mt-1 border-zinc-700 bg-zinc-900 max-h-[260px] overflow-hidden rounded-md border">
              <img
                src={image}
                alt={title}
                className="h-full max-h-[260px] w-full object-cover"
                onError={(e) => {
                  ;(e.currentTarget as HTMLElement).style.display = "none"
                }}
              />
            </div>
          ) : (
            <div className="gap-1.5 rounded bg-zinc-900 p-3 text-zinc-400 flex items-center text-[11px] italic">
              <IconPhoto className="size-3.5" /> No image attached (missing og:image)
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function TwitterPreview({ metadata }: { metadata: PageMetadataInfo }) {
  const [cardMode, setCardMode] = useState<"summary_large_image" | "summary">(metadata.twitter.card === "summary" ? "summary" : "summary_large_image")

  const title = metadata.twitter.title || metadata.title || "NamelessLiberty"
  const description = metadata.twitter.description || metadata.description || "No description provided."
  const image = metadata.twitter.image || metadata.openGraph.image
  const domain = typeof window !== "undefined" ? window.location.hostname : "localhost"

  return (
    <div className="gap-3 flex flex-col">
      <div className="flex items-center justify-between">
        <span className="font-semibold tracking-wider text-[11px] text-muted-foreground uppercase">X / Twitter Card</span>
        <div className="gap-1 p-0.5 flex items-center rounded-lg border border-border/50 bg-accent text-[11px]">
          <button
            type="button"
            onClick={() => setCardMode("summary_large_image")}
            className={`rounded px-2 py-0.5 font-medium transition-all ${cardMode === "summary_large_image" ? "shadow-xs bg-background text-foreground" : "text-muted-foreground"}`}
          >
            Large Image
          </button>
          <button type="button" onClick={() => setCardMode("summary")} className={`rounded px-2 py-0.5 font-medium transition-all ${cardMode === "summary" ? "shadow-xs bg-background text-foreground" : "text-muted-foreground"}`}>
            Summary Card
          </button>
        </div>
      </div>

      <div className="rounded-xl border-zinc-800 bg-black p-4 text-zinc-100 border font-sans shadow-md">
        <div className="mb-2.5 gap-2 flex items-center">
          <div className="size-8 bg-sky-500 text-xs font-bold text-white flex items-center justify-center rounded-full">X</div>
          <div>
            <div className="gap-1 text-xs font-bold flex items-center">
              Account <span className="font-normal text-zinc-500">@user · 1m</span>
            </div>
            <div className="text-xs text-sky-500 cursor-pointer hover:underline">{metadata.url}</div>
          </div>
        </div>

        {cardMode === "summary_large_image" ? (
          <div className="rounded-2xl border-zinc-800 bg-black hover:bg-zinc-950 max-w-[460px] cursor-pointer overflow-hidden border transition-colors">
            {image ? (
              <div className="bg-zinc-900 relative aspect-[1.91/1] w-full overflow-hidden">
                <img src={image} alt={title} className="h-full w-full object-cover" />
              </div>
            ) : (
              <div className="gap-1.5 bg-zinc-900 text-xs text-zinc-500 flex aspect-[1.91/1] w-full items-center justify-center">
                <IconPhoto className="size-4" /> No twitter:image or og:image
              </div>
            )}
            <div className="gap-0.5 p-3 flex flex-col">
              <div className="text-zinc-500 truncate text-[12px]">{domain}</div>
              <div className="text-sm font-bold text-zinc-100 line-clamp-1">{title}</div>
              <div className="text-xs leading-relaxed text-zinc-500 line-clamp-2">{description}</div>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border-zinc-800 bg-black hover:bg-zinc-950 flex max-w-[460px] cursor-pointer overflow-hidden border transition-colors">
            <div className="min-w-0 gap-0.5 p-3 flex flex-1 flex-col justify-center">
              <div className="text-zinc-500 truncate text-[12px]">{domain}</div>
              <div className="text-sm font-bold text-zinc-100 line-clamp-1">{title}</div>
              <div className="text-xs leading-relaxed text-zinc-500 line-clamp-2">{description}</div>
            </div>
            {image ? (
              <div className="size-24 border-zinc-800 bg-zinc-900 shrink-0 border-s">
                <img src={image} alt={title} className="h-full w-full object-cover" />
              </div>
            ) : (
              <div className="size-24 border-zinc-800 bg-zinc-900 text-zinc-500 flex shrink-0 items-center justify-center border-s text-[10px]">No image</div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

function GooglePreview({ metadata }: { metadata: PageMetadataInfo }) {
  const [isDarkMode, setIsDarkMode] = useState(true)

  const title = metadata.title || "NamelessLiberty"
  const description = metadata.description || "Detailed page description."
  const domain = typeof window !== "undefined" ? window.location.hostname : "localhost"
  const pathname = metadata.pathname || "/"
  const breadcrumb = `${domain} › ${pathname.split("/").filter(Boolean).join(" › ")}`
  const image = metadata.openGraph.image || metadata.twitter.image

  return (
    <div className="gap-3 flex flex-col">
      <div className="flex items-center justify-between">
        <span className="font-semibold tracking-wider text-[11px] text-muted-foreground uppercase">Google SERP Preview</span>
        <button type="button" onClick={() => setIsDarkMode(!isDarkMode)} className="gap-1 px-2 py-1 text-xs flex items-center rounded-md border border-border/50 bg-accent/60 text-muted-foreground hover:text-foreground">
          {isDarkMode ? <IconSun className="size-3" /> : <IconMoon className="size-3" />}
          <span>{isDarkMode ? "Light SERP" : "Dark SERP"}</span>
        </button>
      </div>

      <div className={`rounded-xl p-4 border font-sans shadow-sm transition-colors ${isDarkMode ? "border-zinc-700 bg-zinc-900 text-zinc-200" : "border-zinc-300 bg-white text-zinc-900"}`}>
        <div className="mb-1 gap-2 flex items-center">
          <div className={`size-6 text-xs font-bold flex items-center justify-center rounded-full ${isDarkMode ? "bg-zinc-800 text-white" : "bg-zinc-100 text-zinc-700"}`}>N</div>
          <div className="flex flex-col">
            <span className={`text-xs font-medium leading-none ${isDarkMode ? "text-zinc-300" : "text-zinc-900"}`}>{metadata.openGraph.siteName || "NamelessLiberty"}</span>
            <span className={`leading-tight max-w-[380px] truncate text-[11px] ${isDarkMode ? "text-zinc-400" : "text-zinc-600"}`}>{breadcrumb}</span>
          </div>
        </div>

        <div className="gap-3 flex items-start justify-between">
          <div className="min-w-0 flex-1">
            <div className={`mb-1 leading-snug font-normal line-clamp-1 cursor-pointer text-[18px] hover:underline ${isDarkMode ? "text-blue-400" : "text-blue-800"}`}>{title}</div>
            <div className={`text-xs leading-relaxed line-clamp-2 ${isDarkMode ? "text-zinc-300" : "text-zinc-600"}`}>{description}</div>
          </div>

          {image && (
            <div className={`size-20 rounded-xl relative shrink-0 overflow-hidden border ${isDarkMode ? "border-zinc-700 bg-zinc-800" : "border-zinc-300 bg-zinc-100"}`}>
              <img src={image} alt={title} className="h-full w-full object-cover" />
            </div>
          )}
        </div>
      </div>

      <div className="gap-2 text-xs grid grid-cols-2">
        <div className="gap-0.5 p-2.5 flex flex-col rounded-lg border border-border/50 bg-accent/40">
          <div className="flex justify-between text-[11px] text-muted-foreground">
            <span>Title Length</span>
            <span className="font-mono">{title.length} / 60</span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-accent">
            <div className={`h-full rounded-full transition-all ${title.length > 60 ? "bg-amber-500" : title.length >= 30 ? "bg-emerald-500" : "bg-blue-500"}`} style={{ width: `${Math.min(100, (title.length / 60) * 100)}%` }} />
          </div>
        </div>

        <div className="gap-0.5 p-2.5 flex flex-col rounded-lg border border-border/50 bg-accent/40">
          <div className="flex justify-between text-[11px] text-muted-foreground">
            <span>Description Length</span>
            <span className="font-mono">{description.length} / 160</span>
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-accent">
            <div
              className={`h-full rounded-full transition-all ${description.length > 160 ? "bg-amber-500" : description.length >= 50 ? "bg-emerald-500" : "bg-blue-500"}`}
              style={{ width: `${Math.min(100, (description.length / 160) * 100)}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  )
}

function SlackPreview({ metadata }: { metadata: PageMetadataInfo }) {
  const title = metadata.openGraph.title || metadata.title || "NamelessLiberty"
  const description = metadata.openGraph.description || metadata.description || "No description provided."
  const image = metadata.openGraph.image || metadata.twitter.image

  return (
    <div className="gap-3 flex flex-col">
      <div className="font-semibold tracking-wider text-[11px] text-muted-foreground uppercase">Slack Message Unfurl</div>

      <div className="rounded-xl border-zinc-800 bg-zinc-900 p-4 text-xs text-zinc-300 border font-sans shadow-md">
        <div className="mb-2 gap-2 flex items-center">
          <div className="size-7 rounded bg-rose-600 text-xs font-bold text-white flex items-center justify-center">#</div>
          <div>
            <span className="text-xs font-bold text-zinc-100">bot_agent</span>
            <span className="ms-1.5 text-zinc-400 text-[10px]">APP 2:45 PM</span>
          </div>
        </div>

        <div className="mb-2 text-sky-400 break-all underline">{metadata.url}</div>

        <div className="gap-1 border-rose-600 py-1 ps-3 flex max-w-[420px] flex-col border-s-[4px]">
          <div className="font-bold text-zinc-400 text-[11px] uppercase">{metadata.openGraph.siteName || "NamelessLiberty"}</div>
          <div className="text-sm font-bold text-sky-400 cursor-pointer hover:underline">{title}</div>
          <div className="text-xs leading-relaxed text-zinc-300 line-clamp-3">{description}</div>
          {image && (
            <div className="mt-2 max-h-48 max-w-sm border-zinc-800 overflow-hidden rounded-lg border">
              <img src={image} alt={title} className="h-full w-full object-cover" />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function FacebookPreview({ metadata }: { metadata: PageMetadataInfo }) {
  const title = metadata.openGraph.title || metadata.title || "NamelessLiberty"
  const description = metadata.openGraph.description || metadata.description || "No description provided."
  const image = metadata.openGraph.image
  const domain = typeof window !== "undefined" ? window.location.hostname.toUpperCase() : "LOCALHOST"

  return (
    <div className="gap-3 flex flex-col">
      <div className="font-semibold tracking-wider text-[11px] text-muted-foreground uppercase">Facebook &amp; LinkedIn Preview</div>

      <div className="rounded-xl max-w-[440px] overflow-hidden border border-border/60 bg-surface text-surface-foreground shadow-md">
        {image ? (
          <div className="aspect-[1.91/1] w-full overflow-hidden bg-accent">
            <img src={image} alt={title} className="h-full w-full object-cover" />
          </div>
        ) : (
          <div className="gap-1.5 text-xs flex aspect-[1.91/1] w-full items-center justify-center bg-accent text-muted-foreground">
            <IconPhoto className="size-4" /> Missing og:image
          </div>
        )}

        <div className="gap-0.5 p-3 flex flex-col border-t border-border/40 bg-accent/30">
          <div className="font-medium tracking-wide text-[10px] text-muted-foreground uppercase">{domain}</div>
          <div className="text-sm font-semibold line-clamp-1 text-foreground">{title}</div>
          <div className="text-xs leading-relaxed line-clamp-2 text-muted-foreground">{description}</div>
        </div>
      </div>
    </div>
  )
}

function TelegramPreview({ metadata }: { metadata: PageMetadataInfo }) {
  const title = metadata.openGraph.title || metadata.title || "NamelessLiberty"
  const description = metadata.openGraph.description || metadata.description || "No description provided."
  const image = metadata.openGraph.image || metadata.twitter.image

  return (
    <div className="gap-3 flex flex-col">
      <div className="font-semibold tracking-wider text-[11px] text-muted-foreground uppercase">Telegram Preview</div>

      <div className="rounded-xl border-slate-800 bg-slate-900 p-4 text-xs text-white max-w-[420px] border font-sans shadow-md">
        <div className="mb-2 text-xs text-sky-400 break-all underline">{metadata.url}</div>

        <div className="gap-1.5 rounded-xl border-emerald-500 bg-slate-800 p-3 flex flex-col overflow-hidden border-s-[3px]">
          <div className="font-semibold text-emerald-500 text-[11px]">{metadata.openGraph.siteName || "NamelessLiberty"}</div>
          <div className="text-sm leading-snug font-bold text-slate-100">{title}</div>
          <div className="text-xs leading-relaxed text-slate-400 line-clamp-3">{description}</div>
          {image && (
            <div className="mt-1.5 max-h-48 overflow-hidden rounded-lg">
              <img src={image} alt={title} className="h-full w-full object-cover" />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
