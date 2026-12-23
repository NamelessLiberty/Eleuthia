"use client"

import * as React from "react"
import {
  Alert,
  AlertBody,
  AlertHeader,
  AlertIcon,
  Avatar,
  AvatarBadge,
  AvatarFallback,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  CopyButton,
  Input,
  Kbd,
  NativeSelect,
  NativeSelectOption,
  Progress,
  ProgressIndicator,
  ProgressRing,
  ProgressTrack,
  Skeleton,
  Slider,
  Spinner,
  Switch,
  Textarea,
  Toggle,
} from "@NamelessLiberty/hephaestus"

const COMPONENTS = [
  "button",
  "badge",
  "input",
  "textarea",
  "checkbox",
  "switch",
  "toggle",
  "slider",
  "progress",
  "alert",
  "avatar",
  "skeleton",
  "spinner",
  "kbd",
] as const

type ExplorerId = (typeof COMPONENTS)[number]

const BUTTON_VARIANTS = ["primary", "secondary", "outline", "dim", "ghost", "link", "destructive"] as const
const BADGE_VARIANTS = ["primary", "secondary", "outline", "dim", "ghost", "destructive", "positive", "warning", "info"] as const
const ALERT_PRIORITIES = ["none", "low", "medium", "high", "ultra"] as const
const AVATAR_STATUSES = ["online", "away", "busy", "offline"] as const
const SIZES = ["xs", "s", "m", "l", "xl"] as const
const EFFECTS = ["none", "frost"] as const

export function ComponentExplorer({ query }: { query: string }) {
  const [selected, setSelected] = React.useState<ExplorerId>("button")
  const [variant, setVariant] = React.useState("primary")
  const [size, setSize] = React.useState<(typeof SIZES)[number]>("m")
  const [effect, setEffect] = React.useState<(typeof EFFECTS)[number]>("none")
  const [disabled, setDisabled] = React.useState(false)
  const [invalid, setInvalid] = React.useState(false)
  const [loading, setLoading] = React.useState(false)
  const [numericValue, setNumericValue] = React.useState(64)

  const filtered = COMPONENTS.filter((c) => c.includes(query.trim().toLowerCase()))

  const snippet = (() => {
    switch (selected) {
      case "button":
        return `<Button variant="${variant}" size="${size}" effect="${effect}"${disabled ? " disabled" : ""}${loading ? " loading" : ""}>Action</Button>`
      case "badge":
        return `<Badge variant="${variant}" size="${size === "xl" ? "l" : size}" effect="${effect}">Status</Badge>`
      case "input":
        return `<Input placeholder="Type here..."${disabled ? " disabled" : ""}${invalid ? ' aria-invalid="true"' : ""} />`
      case "textarea":
        return `<Textarea placeholder="Write notes..."${disabled ? " disabled" : ""} />`
      case "checkbox":
        return `<Checkbox defaultChecked${disabled ? " disabled" : ""}${invalid ? " invalid" : ""} />`
      case "switch":
        return `<Switch defaultChecked${disabled ? " disabled" : ""}${invalid ? " invalid" : ""} />`
      case "toggle":
        return `<Toggle variant="${variant === "link" || variant === "destructive" ? "default" : variant}"${disabled ? " disabled" : ""}>Toggle</Toggle>`
      case "slider":
        return `<Slider value={${numericValue}} min={0} max={100}${disabled ? " disabled" : ""} />`
      case "progress":
        return `<Progress value={${numericValue}}><ProgressTrack><ProgressIndicator /></ProgressTrack></Progress>`
      case "alert":
        return `<Alert priority="${ALERT_PRIORITIES.includes(variant as (typeof ALERT_PRIORITIES)[number]) ? variant : "low"}"><AlertIcon /><AlertHeader>Notice</AlertHeader><AlertBody>System update ready.</AlertBody></Alert>`
      case "avatar":
        return `<Avatar size="${size}"><AvatarFallback>HL</AvatarFallback><AvatarBadge status="${AVATAR_STATUSES.includes(variant as (typeof AVATAR_STATUSES)[number]) ? variant : "online"}" /></Avatar>`
      case "skeleton":
        return `<Skeleton className="h-6 w-48" />`
      case "spinner":
        return `<Spinner size="${size === "xs" || size === "s" ? "s" : size === "l" || size === "xl" ? "l" : "m"}" />`
      case "kbd":
        return `<Kbd>Ctrl</Kbd>`
    }
  })()

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[220px_1fr_280px]">
      <Card>
        <CardHeader>
          <CardTitle>Components ({filtered.length})</CardTitle>
        </CardHeader>
        <CardContent className="scrollbar scrollbar-thin flex max-h-[60vh] flex-col gap-1 overflow-y-auto">
          {filtered.map((item) => (
            <Button
              key={item}
              size="s"
              variant={selected === item ? "primary" : "ghost"}
              className="justify-start capitalize"
              onClick={() => {
                setSelected(item)
                setVariant(item === "alert" ? "low" : item === "avatar" ? "online" : "primary")
              }}
            >
              {item}
            </Button>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="capitalize">{selected} Preview</CardTitle>
          <CardDescription>Live interactive stage synced to theme, locale & radius.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-6">
          <div className="flex min-h-56 items-center justify-center rounded-(--radius-md) border border-border-subtle bg-muted p-8">
            {selected === "button" ? (
              <Button variant={variant as (typeof BUTTON_VARIANTS)[number]} size={size} effect={effect} disabled={disabled} loading={loading}>
                Live Action
              </Button>
            ) : selected === "badge" ? (
              <Badge variant={variant as (typeof BADGE_VARIANTS)[number]} size={size === "xl" ? "l" : size} effect={effect}>
                Live Badge
              </Badge>
            ) : selected === "input" ? (
              <Input className="max-w-xs" placeholder="Type here..." disabled={disabled} aria-invalid={invalid || undefined} />
            ) : selected === "textarea" ? (
              <Textarea className="max-w-sm" placeholder="Write notes..." disabled={disabled} aria-invalid={invalid || undefined} />
            ) : selected === "checkbox" ? (
              <label className="flex items-center gap-2 text-sm">
                <Checkbox defaultChecked disabled={disabled} invalid={invalid} aria-label="Demo checkbox" /> Accept terms
              </label>
            ) : selected === "switch" ? (
              <label className="flex items-center gap-2 text-sm">
                <Switch defaultChecked disabled={disabled} invalid={invalid} aria-label="Demo switch" /> Enabled
              </label>
            ) : selected === "toggle" ? (
              <Toggle variant="outline" defaultPressed disabled={disabled} effect={effect}>
                Bold
              </Toggle>
            ) : selected === "slider" ? (
              <div className="w-full max-w-xs">
                <Slider aria-label="Demo slider" value={numericValue} onValueChange={(v) => setNumericValue(Array.isArray(v) ? (v[0] ?? 0) : v)} disabled={disabled} />
              </div>
            ) : selected === "progress" ? (
              <div className="flex w-full max-w-sm items-center gap-4">
                <ProgressRing value={numericValue} size="l" label={`${numericValue}%`} />
                <Progress value={numericValue} className="flex-1" />
              </div>
            ) : selected === "alert" ? (
              <Alert priority={ALERT_PRIORITIES.includes(variant as (typeof ALERT_PRIORITIES)[number]) ? (variant as (typeof ALERT_PRIORITIES)[number]) : "low"} className="max-w-sm">
                <AlertIcon />
                <div>
                  <AlertHeader>System Notice</AlertHeader>
                  <AlertBody>Rendered with live theme & frost tokens.</AlertBody>
                </div>
              </Alert>
            ) : selected === "avatar" ? (
              <Avatar size={size}>
                <AvatarFallback>HL</AvatarFallback>
                <AvatarBadge status={AVATAR_STATUSES.includes(variant as (typeof AVATAR_STATUSES)[number]) ? (variant as (typeof AVATAR_STATUSES)[number]) : "online"} aria-label={variant} />
              </Avatar>
            ) : selected === "skeleton" ? (
              <div className="flex w-full max-w-xs flex-col gap-2">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : selected === "spinner" ? (
              <Spinner size={size === "xs" || size === "s" ? "s" : size === "l" || size === "xl" ? "l" : "m"} />
            ) : (
              <Kbd>Ctrl + K</Kbd>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 rounded-(--radius-sm) border border-border-subtle bg-surface px-3 py-2 font-mono text-xs">
            <code className="overflow-x-auto">{snippet}</code>
            <CopyButton value={snippet} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Props</CardTitle>
          <CardDescription>Configure component variants live.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {selected === "button" || selected === "badge" || selected === "alert" || selected === "avatar" ? (
            <label className="flex flex-col gap-1 text-xs">
              <span className="text-muted-foreground">{selected === "alert" ? "Priority" : selected === "avatar" ? "Status" : "Variant"}</span>
              <NativeSelect value={variant} onChange={(e) => setVariant(e.target.value)} className="w-full">
                {(selected === "button" ? BUTTON_VARIANTS : selected === "badge" ? BADGE_VARIANTS : selected === "alert" ? ALERT_PRIORITIES : AVATAR_STATUSES).map((v) => (
                  <NativeSelectOption key={v} value={v}>{v}</NativeSelectOption>
                ))}
              </NativeSelect>
            </label>
          ) : null}

          {selected === "button" || selected === "badge" || selected === "avatar" || selected === "spinner" ? (
            <label className="flex flex-col gap-1 text-xs">
              <span className="text-muted-foreground">Size</span>
              <NativeSelect value={size} onChange={(e) => setSize(e.target.value as (typeof SIZES)[number])} className="w-full">
                {SIZES.map((s) => (
                  <NativeSelectOption key={s} value={s}>{s}</NativeSelectOption>
                ))}
              </NativeSelect>
            </label>
          ) : null}

          {selected === "button" || selected === "badge" || selected === "toggle" ? (
            <label className="flex flex-col gap-1 text-xs">
              <span className="text-muted-foreground">Effect</span>
              <NativeSelect value={effect} onChange={(e) => setEffect(e.target.value as (typeof EFFECTS)[number])} className="w-full">
                {EFFECTS.map((ef) => (
                  <NativeSelectOption key={ef} value={ef}>{ef}</NativeSelectOption>
                ))}
              </NativeSelect>
            </label>
          ) : null}

          {selected === "slider" || selected === "progress" ? (
            <label className="flex flex-col gap-1 text-xs">
              <span className="text-muted-foreground">Value ({numericValue})</span>
              <Slider aria-label="Numeric value" value={numericValue} onValueChange={(v) => setNumericValue(Array.isArray(v) ? (v[0] ?? 0) : v)} />
            </label>
          ) : null}

          {selected === "input" || selected === "textarea" || selected === "checkbox" || selected === "switch" ? (
            <label className="flex items-center justify-between text-xs">
              <span>Invalid state</span>
              <Switch checked={invalid} onCheckedChange={setInvalid} aria-label="Invalid state" />
            </label>
          ) : null}

          <label className="flex items-center justify-between text-xs">
            <span>Disabled</span>
            <Switch checked={disabled} onCheckedChange={setDisabled} aria-label="Disabled" />
          </label>

          {selected === "button" ? (
            <label className="flex items-center justify-between text-xs">
              <span>Loading</span>
              <Switch checked={loading} onCheckedChange={setLoading} aria-label="Loading" />
            </label>
          ) : null}
        </CardContent>
      </Card>
    </div>
  )
}
