"use client"

import * as React from "react"
import {
  Button,
  Calendar,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ColorSelector,
  IconCalendar,
  IconDownload,
  IconTrash,
  IconUpload,
  ImageCropper,
  Input,
  Label,
  Markdown,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
  Textarea,
  cn,
  resolveColorValue,
  toast,
  useAlertBus,
} from "@NamelessLiberty/hephaestus"
import type { ImageCropperAspectRatio } from "@NamelessLiberty/hephaestus"
import { useEleuthia } from "./eleuthia-provider"
import { createEleuthiaTreaty } from "./treaty"

interface ExternalLink {
  label: string
  url: string
}

interface ProfileState {
  displayName: string
  pronouns: string
  status: string
  nameFont: string
  nameEffect: string
  aboutMe: string
  avatarUrl: string
  avatarFrame: string
  bannerUrl: string
  bannerFrame: string
  nameplate: string
  accentColor: string
  externalLinks: ExternalLink[]
  birthday: string
  country: string
  region: string
  timezone: string
  website: string
}

type AssetType = "avatar" | "avatarFrame" | "banner" | "bannerFrame" | "nameplate"

const EMPTY_PROFILE: ProfileState = {
  displayName: "",
  pronouns: "",
  status: "",
  nameFont: "default",
  nameEffect: "solid",
  aboutMe: "",
  avatarUrl: "",
  avatarFrame: "",
  bannerUrl: "",
  bannerFrame: "",
  nameplate: "",
  accentColor: "",
  externalLinks: [],
  birthday: "",
  country: "",
  region: "",
  timezone: "",
  website: "",
}

const FONT_OPTIONS = [
  { id: "default", label: "Modern Sans (Default)", fontFamily: "system-ui, -apple-system, sans-serif" },
  { id: "inter", label: "Inter", fontFamily: "'Inter', system-ui, sans-serif" },
  { id: "mono", label: "JetBrains Mono", fontFamily: "'JetBrains Mono', ui-monospace, monospace" },
  { id: "serif", label: "Playfair Display", fontFamily: "'Playfair Display', Georgia, serif" },
  { id: "orbitron", label: "Orbitron", fontFamily: "'Orbitron', sans-serif" },
  { id: "cinzel", label: "Cinzel Decorative", fontFamily: "'Cinzel Decorative', Georgia, serif" },
  { id: "dancing", label: "Dancing Script", fontFamily: "'Dancing Script', cursive" },
  { id: "cyberpunk", label: "Cyberpunk", fontFamily: "'Orbitron', ui-monospace, sans-serif" },
] as const

const EFFECT_OPTIONS = [
  { id: "solid", label: "Solid" },
  { id: "gradient", label: "Gradient" },
  { id: "neon", label: "Neon" },
  { id: "toon", label: "Toon" },
  { id: "pop", label: "Pop" },
  { id: "gummy", label: "Gummy" },
  { id: "prism", label: "Prism" },
  { id: "glitch", label: "Glitch" },
  { id: "chrome", label: "Chrome" },
] as const

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024
const COUNTRY_CODE_START = 65
const COUNTRY_CODE_END = 90
const REGIONAL_INDICATOR_OFFSET = 127397
const DEPRECATED_REGION_CODES = new Set([
  "AN", "BU", "CS", "DD", "FX", "NH", "NT", "SU", "TP", "VD", "YD", "YU", "ZR", "ZZ", "XA", "XB", "XK",
])

function getAllCountries(): Array<{ code: string; label: string }> {
  try {
    const regionNames = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" })
    const seenNames = new Set<string>()
    const list: Array<{ code: string; name: string; label: string }> = []
    for (let i = COUNTRY_CODE_START; i <= COUNTRY_CODE_END; i++) {
      for (let j = COUNTRY_CODE_START; j <= COUNTRY_CODE_END; j++) {
        const code = String.fromCharCode(i, j)
        if (DEPRECATED_REGION_CODES.has(code)) continue
        const name = regionNames.of(code)
        if (name && name !== code && !/^[A-Z]{2}$/.test(name) && !seenNames.has(name)) {
          seenNames.add(name)
          const flag = String.fromCodePoint(...[...code].map((c) => REGIONAL_INDICATOR_OFFSET + c.charCodeAt(0)))
          list.push({ code, name, label: `${flag} ${name}` })
        }
      }
    }
    return list.sort((a, b) => a.name.localeCompare(b.name)).map(({ code, label }) => ({ code, label }))
  } catch {
    return []
  }
}

function getAllTimezones(): Array<{ id: string; label: string }> {
  try {
    const raw = Array.from(
      new Set(
        typeof Intl.supportedValuesOf === "function"
          ? Intl.supportedValuesOf("timeZone")
          : ["UTC", "America/New_York", "Europe/London", "Europe/Paris", "Asia/Tokyo"]
      )
    )
    const now = new Date()
    return raw.map((tz) => {
      try {
        const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "shortOffset" }).formatToParts(now)
        const offset = parts.find((p) => p.type === "timeZoneName")?.value ?? ""
        return { id: tz, label: offset ? `${tz} (${offset})` : tz }
      } catch {
        return { id: tz, label: tz }
      }
    })
  } catch {
    return [{ id: "UTC", label: "UTC" }]
  }
}

function parseBirthdayDate(value: string): Date | undefined {
  if (!value) return undefined
  const [y, m, d] = value.split("-").map(Number)
  if (!y || !m || !d) return undefined
  return new Date(y, m - 1, d)
}

function formatBirthdayIso(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

function renderEffectLabel(effectId: string, label: string) {
  switch (effectId) {
    case "gradient":
      return (
        <span
          className="inline-block font-bold"
          style={{
            backgroundImage: "linear-gradient(135deg, #2dd4bf 0%, #fde68a 50%, #fda4af 100%)",
            WebkitBackgroundClip: "text",
            backgroundClip: "text",
            WebkitTextFillColor: "transparent",
          }}
        >
          {label}
        </span>
      )
    case "neon":
      return (
        <span className="font-bold text-white" style={{ textShadow: "0 0 4px #d946ef, 0 0 10px #d946ef" }}>
          {label}
        </span>
      )
    case "toon":
      return (
        <span className="font-black text-pink-400" style={{ textShadow: "1px 1px 0 #000" }}>
          {label}
        </span>
      )
    case "pop":
      return (
        <span className="font-black text-emerald-400" style={{ textShadow: "1px 1px 0 #059669" }}>
          {label}
        </span>
      )
    case "gummy":
      return (
        <span
          className="inline-block font-black"
          style={{
            backgroundImage: "linear-gradient(180deg, #fff 0%, #f472b6 100%)",
            WebkitBackgroundClip: "text",
            backgroundClip: "text",
            WebkitTextFillColor: "transparent",
          }}
        >
          {label}
        </span>
      )
    case "prism":
      return (
        <span
          className="inline-block font-black"
          style={{
            backgroundImage: "linear-gradient(90deg, #a855f7, #3b82f6, #10b981, #f59e0b, #ef4444)",
            WebkitBackgroundClip: "text",
            backgroundClip: "text",
            WebkitTextFillColor: "transparent",
          }}
        >
          {label}
        </span>
      )
    case "glitch":
      return (
        <span className="font-black text-white" style={{ textShadow: "-1.5px 0 0 #06b6d4, 1.5px 0 0 #ef4444" }}>
          {label}
        </span>
      )
    case "chrome":
      return (
        <span
          className="inline-block font-black"
          style={{
            backgroundImage: "linear-gradient(180deg, #f8fafc 0%, #94a3b8 50%, #475569 100%)",
            WebkitBackgroundClip: "text",
            backgroundClip: "text",
            WebkitTextFillColor: "transparent",
          }}
        >
          {label}
        </span>
      )
    default:
      return <span className="font-semibold text-foreground">{label}</span>
  }
}

function formatAccentColorLabel(value: string): string {
  if (!value) return "Select accent color"
  const match = value.match(/^var\(--color-([a-z0-9-]+?)(?:-vibrant)?\)$/i)
  if (match?.[1]) {
    return match[1]
      .split("-")
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ")
  }
  return value
}

interface SearchableOption {
  value: string
  label: string
}

function SearchableSelect({
  value,
  options,
  placeholder,
  searchPlaceholder,
  onValueChange,
}: {
  value: string
  options: readonly SearchableOption[]
  placeholder: string
  searchPlaceholder: string
  onValueChange: (val: string) => void
}) {
  const [open, setOpen] = React.useState(false)
  const [query, setQuery] = React.useState("")
  const selected = options.find((o) => o.value === value)
  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options
    return options.filter((o) => o.label.toLowerCase().includes(q) || o.value.toLowerCase().includes(q))
  }, [options, query])

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setQuery("")
      }}
    >
      <PopoverTrigger variant="outline" className="h-9 w-full justify-between rounded-xl px-3 text-xs font-normal">
        <span className={cn("truncate", !selected && "text-muted-foreground")}>{selected ? selected.label : placeholder}</span>
      </PopoverTrigger>
      <PopoverContent side="bottom" align="start" offset={6} className="z-[90]! w-72 rounded-2xl p-2 shadow-xl">
        <div className="flex flex-col gap-2">
          <Input size="s" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={searchPlaceholder} autoFocus />
          <div className="no-scrollbar flex max-h-56 flex-col gap-0.5 overflow-y-auto">
            {filtered.length === 0 ? (
              <p className="py-3 text-center text-xs text-muted-foreground">No matches found</p>
            ) : (
              filtered.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    onValueChange(opt.value)
                    setOpen(false)
                    setQuery("")
                  }}
                  className={cn(
                    "flex w-full cursor-pointer items-center justify-between rounded-xl px-2.5 py-1.5 text-start text-xs transition-colors hover:bg-[color-mix(in_srgb,var(--color-primary-vibrant)_16%,transparent)] hover:text-(--color-primary-vibrant)",
                    opt.value === value && "bg-[color-mix(in_srgb,var(--color-primary-vibrant)_16%,transparent)] font-semibold text-(--color-primary-vibrant)"
                  )}
                >
                  <span className="truncate">{opt.label}</span>
                </button>
              ))
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}

interface AssetUploadBoxProps {
  label: string
  url: string
  underlayUrl?: string
  aspectRatio: ImageCropperAspectRatio
  fit?: "cover" | "contain"
  squircle?: boolean
  onSelectFile: (file: File, previewUrl: string) => void
  onRemove: () => void
  onOpenCropper: (file: File, aspectRatio: ImageCropperAspectRatio, title: string, onCropped: (f: File) => void) => void
}

function AssetUploadBox({ label, url, underlayUrl, aspectRatio, fit = "cover", squircle = false, onSelectFile, onRemove, onOpenCropper }: AssetUploadBoxProps) {
  const inputRef = React.useRef<HTMLInputElement>(null)

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    if (file.size > MAX_UPLOAD_BYTES) {
      toast.error("File exceeds 10MB limit")
      return
    }
    if (file.type === "image/svg+xml" || file.type === "image/gif") {
      onSelectFile(file, URL.createObjectURL(file))
      return
    }
    onOpenCropper(file, aspectRatio, label, (cropped) => {
      onSelectFile(cropped, URL.createObjectURL(cropped))
    })
  }

  return (
    <div className="flex flex-col gap-1.5">
      <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" className="hidden" onChange={handleFile} />
      <Label>{label}</Label>
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") inputRef.current?.click()
        }}
        className="group relative flex h-24 w-full cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-dashed border-(--border) bg-(--accent)/20 transition-colors hover:border-(--color-primary-vibrant)/50 hover:bg-(--accent)/35"
      >
        {url ? (
          <>
            {squircle ? (
              <div className="relative flex size-16 items-center justify-center">
                {underlayUrl ? <img src={underlayUrl} alt="" className="size-14 rounded-xl object-cover" /> : null}
                <img
                  src={url}
                  alt={label}
                  className={cn(
                    underlayUrl ? "pointer-events-none absolute inset-0 size-full scale-[1.15]" : "size-16 rounded-xl",
                    fit === "cover" ? "object-cover" : "object-contain"
                  )}
                />
              </div>
            ) : (
              <img src={url} alt={label} className={cn("h-full w-full", fit === "cover" ? "object-cover" : "object-contain p-1")} />
            )}
            <div className="absolute inset-0 flex items-center justify-center gap-2 bg-black/55 opacity-0 transition-opacity group-hover:opacity-100">
              <Button
                type="button"
                size="xs"
                variant="secondary"
                iconOnly
                aria-label={`Upload ${label}`}
                onClick={(e) => {
                  e.stopPropagation()
                  inputRef.current?.click()
                }}
              >
                <IconUpload className="size-3.5" />
              </Button>
              <Button
                type="button"
                size="xs"
                variant="secondary"
                iconOnly
                aria-label={`Download ${label}`}
                onClick={(e) => {
                  e.stopPropagation()
                  window.open(url, "_blank", "noopener,noreferrer")
                }}
              >
                <IconDownload className="size-3.5" />
              </Button>
              <Button
                type="button"
                size="xs"
                variant="destructive"
                iconOnly
                aria-label={`Remove ${label}`}
                onClick={(e) => {
                  e.stopPropagation()
                  onRemove()
                }}
              >
                <IconTrash className="size-3.5" />
              </Button>
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center gap-1 text-xs text-muted-foreground">
            <IconUpload className="size-4" />
            <span>Upload Image</span>
          </div>
        )}
      </div>
    </div>
  )
}

export function EleuthiaProfileSettings() {
  const api = React.useMemo(() => createEleuthiaTreaty("/elysia"), [])
  const { user, refresh: refreshEleuthia } = useEleuthia()
  const { addAlert } = useAlertBus()
  const [form, setForm] = React.useState<ProfileState>(EMPTY_PROFILE)
  const [pendingFiles, setPendingFiles] = React.useState<Partial<Record<AssetType, File | null>>>({})
  const [loading, setLoading] = React.useState(true)
  const [savingSection, setSavingSection] = React.useState<string | null>(null)
  const [isEditingAbout, setIsEditingAbout] = React.useState(false)
  const [birthdayOpen, setBirthdayOpen] = React.useState(false)
  const [newLinkLabel, setNewLinkLabel] = React.useState("")
  const [newLinkUrl, setNewLinkUrl] = React.useState("")
  const [cropState, setCropState] = React.useState<{
    file: File
    aspectRatio: ImageCropperAspectRatio
    title: string
    onComplete: (cropped: File) => void
  } | null>(null)

  const countries = React.useMemo(() => getAllCountries(), [])
  const timezones = React.useMemo(() => getAllTimezones(), [])

  React.useEffect(() => {
    if (user) {
      setForm({
        displayName: user.displayName ?? "",
        pronouns: user.pronouns ?? "",
        status: user.status ?? "",
        nameFont: user.nameFont ?? "default",
        nameEffect: user.nameEffect ?? "solid",
        aboutMe: user.aboutMe ?? "",
        avatarUrl: user.avatarUrl ?? "",
        avatarFrame: user.avatarFrame ?? "",
        bannerUrl: user.bannerUrl ?? "",
        bannerFrame: user.bannerFrame ?? "",
        nameplate: user.nameplate ?? "",
        accentColor: user.accentColor ?? "",
        externalLinks: user.externalLinks ?? [],
        birthday: user.birthday ?? "",
        country: user.country ?? "",
        region: user.region ?? "",
        timezone: user.timezone ?? "",
        website: user.website ?? "",
      })
      setLoading(false)
      return
    }
    let active = true
    api.eleuthia.profile
      .get()
      .then(({ data }) => {
        if (!active || !data || !("profile" in data)) return
        const p = data.profile
        setForm({
          displayName: p.displayName ?? "",
          pronouns: p.pronouns ?? "",
          status: p.status ?? "",
          nameFont: p.nameFont ?? "default",
          nameEffect: p.nameEffect ?? "solid",
          aboutMe: p.aboutMe ?? "",
          avatarUrl: p.avatarUrl ?? "",
          avatarFrame: p.avatarFrame ?? "",
          bannerUrl: p.bannerUrl ?? "",
          bannerFrame: p.bannerFrame ?? "",
          nameplate: p.nameplate ?? "",
          accentColor: p.accentColor ?? "",
          externalLinks: p.externalLinks ?? [],
          birthday: p.birthday ?? "",
          country: p.country ?? "",
          region: p.region ?? "",
          timezone: p.timezone ?? "",
          website: p.website ?? "",
        })
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [api, user])

  const setField = <K extends keyof ProfileState>(key: K, value: ProfileState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  const patchSection = async (section: string, payload: Record<string, unknown>) => {
    setSavingSection(section)
    try {
      const { error } = await api.eleuthia.profile.patch(payload)
      if (error) {
        addAlert({ priority: "high", header: `Failed to save ${section}`, body: "Please try again.", duration: 4000 })
        return
      }
      addAlert({ priority: "low", header: `${section} saved`, body: "Your profile changes have been saved.", duration: 3000 })
      await refreshEleuthia()
    } catch {
      addAlert({ priority: "high", header: `Failed to save ${section}`, body: "Network or server error.", duration: 4000 })
    } finally {
      setSavingSection(null)
    }
  }

  const handleSaveImages = async () => {
    setSavingSection("Images")
    try {
      const nextUrls: Record<AssetType, string | null> = {
        avatar: form.avatarUrl || null,
        avatarFrame: form.avatarFrame || null,
        banner: form.bannerUrl || null,
        bannerFrame: form.bannerFrame || null,
        nameplate: form.nameplate || null,
      }
      for (const [assetType, file] of Object.entries(pendingFiles) as Array<[AssetType, File | null]>) {
        if (file instanceof File) {
          const { data, error } = await api.eleuthia.profile.assets.post({ file, assetType })
          if (error || !data || !("url" in data)) {
            const msg = error && typeof error === "object" && "value" in error ? String((error.value as { error?: string })?.error ?? "Upload failed") : "Upload failed"
            addAlert({ priority: "high", header: `Failed to upload ${assetType}`, body: msg, duration: 5000 })
            return
          }
          nextUrls[assetType] = data.url
        } else if (file === null) {
          nextUrls[assetType] = null
        }
      }
      const { error } = await api.eleuthia.profile.patch({
        avatarUrl: nextUrls.avatar,
        avatarFrame: nextUrls.avatarFrame,
        bannerUrl: nextUrls.banner,
        bannerFrame: nextUrls.bannerFrame,
        nameplate: nextUrls.nameplate,
      })
      if (error) {
        addAlert({ priority: "high", header: "Failed to save images", body: "Could not update profile image fields.", duration: 4000 })
        return
      }
      setForm((prev) => ({
        ...prev,
        avatarUrl: nextUrls.avatar ?? "",
        avatarFrame: nextUrls.avatarFrame ?? "",
        bannerUrl: nextUrls.banner ?? "",
        bannerFrame: nextUrls.bannerFrame ?? "",
        nameplate: nextUrls.nameplate ?? "",
      }))
      setPendingFiles({})
      addAlert({ priority: "low", header: "Images saved", body: "Profile images updated.", duration: 3000 })
      await refreshEleuthia()
    } catch {
      addAlert({ priority: "high", header: "Failed to save images", body: "Network or server error.", duration: 4000 })
    } finally {
      setSavingSection(null)
    }
  }

  const selectAsset = (type: AssetType, fieldKey: keyof ProfileState, file: File, previewUrl: string) => {
    setPendingFiles((prev) => ({ ...prev, [type]: file }))
    setField(fieldKey, previewUrl)
  }

  const removeAsset = (type: AssetType, fieldKey: keyof ProfileState) => {
    setPendingFiles((prev) => ({ ...prev, [type]: null }))
    setField(fieldKey, "")
  }

  const addExternalLink = () => {
    if (!newLinkLabel.trim() || !newLinkUrl.trim()) return
    setField("externalLinks", [...form.externalLinks, { label: newLinkLabel.trim(), url: newLinkUrl.trim() }])
    setNewLinkLabel("")
    setNewLinkUrl("")
  }

  if (loading) {
    return (
      <div className="flex h-40 items-center justify-center">
        <Spinner />
      </div>
    )
  }

  const accentPreview = form.accentColor ? resolveColorValue(form.accentColor) : undefined
  const selectedFont = FONT_OPTIONS.find((f) => f.id === (form.nameFont || "default"))
  const birthdayDate = parseBirthdayDate(form.birthday)

  return (
    <div className="flex flex-col gap-4 pb-8">
      <Card effect="frost" data-settings-section="identity">
        <CardHeader>
          <CardTitle>Identity</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="profile-display-name">Display name</Label>
              <Input id="profile-display-name" value={form.displayName} onChange={(e) => setField("displayName", e.target.value)} placeholder="Display name" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="profile-pronouns">Pronouns</Label>
              <Input id="profile-pronouns" value={form.pronouns} onChange={(e) => setField("pronouns", e.target.value)} placeholder="they/them" />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="profile-status">Status</Label>
            <Input id="profile-status" value={form.status} onChange={(e) => setField("status", e.target.value)} placeholder="What are you up to?" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="profile-about">About me</Label>
            {isEditingAbout ? (
              <Textarea
                id="profile-about"
                value={form.aboutMe}
                onChange={(e) => setField("aboutMe", e.target.value)}
                onBlur={() => setIsEditingAbout(false)}
                placeholder="Markdown supported..."
                rows={4}
                autoFocus
              />
            ) : (
              <div
                role="button"
                tabIndex={0}
                onClick={() => setIsEditingAbout(true)}
                onFocus={() => setIsEditingAbout(true)}
                className="min-h-24 cursor-text rounded-xl border border-(--border) bg-(--surface)/40 p-3 transition-colors hover:border-(--color-primary-vibrant)/40"
              >
                {form.aboutMe.trim() ? (
                  <Markdown size="s" className="[&_p]:whitespace-pre-wrap">
                    {form.aboutMe}
                  </Markdown>
                ) : (
                  <span className="text-xs text-muted-foreground">Click to write your bio (Markdown supported)...</span>
                )}
              </div>
            )}
          </div>
          <div className="flex justify-end pt-1">
            <Button
              type="button"
              size="s"
              disabled={savingSection === "Identity"}
              onClick={() =>
                void patchSection("Identity", {
                  displayName: form.displayName || null,
                  pronouns: form.pronouns || null,
                  status: form.status || null,
                  aboutMe: form.aboutMe || null,
                })
              }
            >
              {savingSection === "Identity" ? "Saving..." : "Save Identity"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card effect="frost" data-settings-section="name-styling">
        <CardHeader>
          <CardTitle>Name styling</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label>Font</Label>
              <Select value={form.nameFont || "default"} onValueChange={(v) => setField("nameFont", v)}>
                <SelectTrigger style={selectedFont ? { fontFamily: selectedFont.fontFamily } : undefined}>
                  <SelectValue placeholder="Select font" />
                </SelectTrigger>
                <SelectContent className="z-[90]!">
                  {FONT_OPTIONS.map((f) => (
                    <SelectItem key={f.id} value={f.id} style={{ fontFamily: f.fontFamily }}>
                      {f.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label>Effect</Label>
              <Select value={form.nameEffect || "solid"} onValueChange={(v) => setField("nameEffect", v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select effect" />
                </SelectTrigger>
                <SelectContent className="z-[90]!">
                  {EFFECT_OPTIONS.map((ef) => (
                    <SelectItem key={ef.id} value={ef.id}>
                      {renderEffectLabel(ef.id, ef.label)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label>Profile accent color</Label>
            <Popover>
              <PopoverTrigger variant="outline" className="h-9 w-full justify-start gap-2 rounded-xl px-3 text-xs font-normal">
                <span className="size-3.5 shrink-0 rounded-full border border-(--border)" style={{ backgroundColor: accentPreview }} />
                <span className="truncate">{formatAccentColorLabel(form.accentColor)}</span>
              </PopoverTrigger>
              <PopoverContent side="bottom" align="start" offset={6} className="z-[90]! w-64 rounded-2xl p-2.5 shadow-xl">
                <ColorSelector value={form.accentColor} onValueChange={(c) => setField("accentColor", c)} allowCustom />
              </PopoverContent>
            </Popover>
          </div>
          <div className="flex justify-end pt-1">
            <Button
              type="button"
              size="s"
              disabled={savingSection === "Name styling"}
              onClick={() =>
                void patchSection("Name styling", {
                  nameFont: form.nameFont || null,
                  nameEffect: form.nameEffect || null,
                  accentColor: form.accentColor || null,
                })
              }
            >
              {savingSection === "Name styling" ? "Saving..." : "Save Name Styling"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card effect="frost" data-settings-section="images">
        <CardHeader>
          <CardTitle>Profile Picture &amp; Banners</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <AssetUploadBox
              label="Profile Picture"
              url={form.avatarUrl}
              aspectRatio="square"
              fit="cover"
              squircle
              onSelectFile={(f, url) => selectAsset("avatar", "avatarUrl", f, url)}
              onRemove={() => removeAsset("avatar", "avatarUrl")}
              onOpenCropper={(file, aspectRatio, title, onComplete) => setCropState({ file, aspectRatio, title, onComplete })}
            />
            <AssetUploadBox
              label="Avatar Frame"
              url={form.avatarFrame}
              underlayUrl={form.avatarUrl}
              aspectRatio="square"
              fit="contain"
              squircle
              onSelectFile={(f, url) => selectAsset("avatarFrame", "avatarFrame", f, url)}
              onRemove={() => removeAsset("avatarFrame", "avatarFrame")}
              onOpenCropper={(file, aspectRatio, title, onComplete) => setCropState({ file, aspectRatio, title, onComplete })}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <AssetUploadBox
              label="Banner"
              url={form.bannerUrl}
              aspectRatio="banner"
              fit="cover"
              onSelectFile={(f, url) => selectAsset("banner", "bannerUrl", f, url)}
              onRemove={() => removeAsset("banner", "bannerUrl")}
              onOpenCropper={(file, aspectRatio, title, onComplete) => setCropState({ file, aspectRatio, title, onComplete })}
            />
            <AssetUploadBox
              label="Banner Frame"
              url={form.bannerFrame}
              aspectRatio="banner"
              fit="contain"
              onSelectFile={(f, url) => selectAsset("bannerFrame", "bannerFrame", f, url)}
              onRemove={() => removeAsset("bannerFrame", "bannerFrame")}
              onOpenCropper={(file, aspectRatio, title, onComplete) => setCropState({ file, aspectRatio, title, onComplete })}
            />
            <AssetUploadBox
              label="Nameplate"
              url={form.nameplate}
              aspectRatio="sidebar"
              fit="cover"
              onSelectFile={(f, url) => selectAsset("nameplate", "nameplate", f, url)}
              onRemove={() => removeAsset("nameplate", "nameplate")}
              onOpenCropper={(file, aspectRatio, title, onComplete) => setCropState({ file, aspectRatio, title, onComplete })}
            />
          </div>
          <div className="flex justify-end pt-1">
            <Button type="button" size="s" disabled={savingSection === "Images"} onClick={() => void handleSaveImages()}>
              {savingSection === "Images" ? "Saving..." : "Save Images"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card effect="frost" data-settings-section="personal-links">
        <CardHeader>
          <CardTitle>Personal &amp; Links</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label>Birthday</Label>
              <Popover open={birthdayOpen} onOpenChange={setBirthdayOpen}>
                <PopoverTrigger variant="outline" className="h-9 w-full justify-start gap-2 rounded-xl px-3 text-xs font-normal">
                  <IconCalendar className="size-3.5 text-muted-foreground" />
                  <span>{form.birthday || "Select birthday"}</span>
                </PopoverTrigger>
                <PopoverContent side="bottom" align="start" offset={6} className="z-[90]! w-auto rounded-2xl p-2 shadow-xl">
                  <Calendar
                    mode="single"
                    captionLayout="dropdown"
                    effect="frost"
                    defaultMonth={birthdayDate}
                    selected={birthdayDate}
                    onSelect={(val) => {
                      if (val instanceof Date) {
                        setField("birthday", formatBirthdayIso(val))
                        setBirthdayOpen(false)
                      }
                    }}
                  />
                </PopoverContent>
              </Popover>
            </div>
            <div className="grid gap-1.5">
              <Label>Timezone</Label>
              <SearchableSelect
                value={form.timezone}
                options={timezones.map((tz) => ({ value: tz.id, label: tz.label }))}
                placeholder="Select timezone"
                searchPlaceholder="Search timezone..."
                onValueChange={(v) => setField("timezone", v)}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label>Country</Label>
              <SearchableSelect
                value={form.country}
                options={countries.map((c) => ({ value: c.code, label: c.label }))}
                placeholder="Select country"
                searchPlaceholder="Search country..."
                onValueChange={(v) => setField("country", v)}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="profile-region">Region / City / State</Label>
              <Input id="profile-region" value={form.region} onChange={(e) => setField("region", e.target.value)} placeholder="City, State" />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="profile-website">Website</Label>
            <Input id="profile-website" value={form.website} onChange={(e) => setField("website", e.target.value)} placeholder="https://example.com" />
          </div>
          <div className="grid gap-2">
            <Label>External links</Label>
            {form.externalLinks.map((link, idx) => (
              <div key={`${link.label}-${idx}`} className="flex items-center justify-between gap-2 rounded-xl border border-(--border) px-3 py-1.5 text-xs">
                <span className="truncate font-medium">{link.label}</span>
                <span className="truncate text-muted-foreground">{link.url}</span>
                <Button
                  type="button"
                  size="xs"
                  variant="ghost"
                  onClick={() => setField("externalLinks", form.externalLinks.filter((_, i) => i !== idx))}
                >
                  Remove
                </Button>
              </div>
            ))}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_2fr_auto]">
              <Input size="s" value={newLinkLabel} onChange={(e) => setNewLinkLabel(e.target.value)} placeholder="Label (e.g. GitHub)" />
              <Input size="s" value={newLinkUrl} onChange={(e) => setNewLinkUrl(e.target.value)} placeholder="https://..." />
              <Button type="button" size="s" variant="outline" onClick={addExternalLink}>
                Add
              </Button>
            </div>
          </div>
          <div className="flex justify-end pt-1">
            <Button
              type="button"
              size="s"
              disabled={savingSection === "Personal & Links"}
              onClick={() =>
                void patchSection("Personal & Links", {
                  birthday: form.birthday || null,
                  country: form.country || null,
                  region: form.region || null,
                  timezone: form.timezone || null,
                  website: form.website || null,
                  externalLinks: form.externalLinks,
                })
              }
            >
              {savingSection === "Personal & Links" ? "Saving..." : "Save Personal & Links"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {cropState ? (
        <ImageCropper
          open
          onOpenChange={(open) => {
            if (!open) setCropState(null)
          }}
          imageFile={cropState.file}
          aspectRatio={cropState.aspectRatio}
          title={cropState.title}
          onCropComplete={(cropped) => {
            cropState.onComplete(cropped)
            setCropState(null)
          }}
        />
      ) : null}
    </div>
  )
}
