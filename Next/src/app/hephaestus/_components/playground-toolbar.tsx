"use client"

import * as React from "react"
import {
  Button,
  CALENDAR_SYSTEMS,
  HEPHAESTUS_THEMES,
  Input,
  LanguageSelector,
  NUMBERING_SYSTEMS,
  NUMBER_FORMAT_STYLES,
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
  Tabs,
  TabsList,
  TabsTrigger,
} from "@NamelessLiberty/hephaestus"
import type { CalendarSystemId, NumberFormatStyle, NumberingSystemId } from "@NamelessLiberty/hephaestus"
import { IconSearch } from "@NamelessLiberty/hephaestus/icons"

export type PlaygroundView = "bento" | "explorer"

const RADIUS_PRESETS = [
  { label: "0px", value: "0px" },
  { label: "8px", value: "8px" },
  { label: "12px (Default)", value: "12px" },
  { label: "16px", value: "16px" },
  { label: "24px", value: "24px" },
] as const

const PREFERRED_CALENDARS = CALENDAR_SYSTEMS.filter((c) => c.group === "preferred")
const OTHER_CALENDARS = CALENDAR_SYSTEMS.filter((c) => c.group === "other")

export interface PlaygroundToolbarProps {
  theme: string
  onThemeChange: (theme: string) => void
  locale: string
  onLocaleChange: (locale: string) => void
  radius: string
  onRadiusChange: (radius: string) => void
  numberFormat: NumberFormatStyle
  onNumberFormatChange: (format: NumberFormatStyle) => void
  numberingSystem: NumberingSystemId
  onNumberingSystemChange: (system: NumberingSystemId) => void
  calendarSystem: CalendarSystemId
  onCalendarSystemChange: (calendar: CalendarSystemId) => void
  view: PlaygroundView
  onViewChange: (view: PlaygroundView) => void
  query: string
  onQueryChange: (query: string) => void
  onReset: () => void
}

/**
 * Sticky frosted control bar inspired by `ui.shadcn.com/create`.
 * Lets users live-switch theme, language/dialect, Intl format/numbering/calendar,
 * default radius, view mode, and filter query.
 */
export function PlaygroundToolbar({
  theme,
  onThemeChange,
  locale,
  onLocaleChange,
  radius,
  onRadiusChange,
  numberFormat,
  onNumberFormatChange,
  numberingSystem,
  onNumberingSystemChange,
  calendarSystem,
  onCalendarSystemChange,
  view,
  onViewChange,
  query,
  onQueryChange,
  onReset,
}: PlaygroundToolbarProps) {
  return (
    <header className="frost sticky top-3 z-40 mx-auto mb-6 flex w-full flex-wrap items-center justify-between gap-3 rounded-(--radius-md) px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-col">
          <h1 className="font-heading text-base font-semibold tracking-[-0.015em] text-foreground">
            Hephaestus
          </h1>
          <span className="text-vibrant-muted text-xs">
            Component Playground · 10 Themes · 52 Locales · 13 Calendars
          </span>
        </div>

        <Tabs value={view} onValueChange={(v) => onViewChange(v as PlaygroundView)}>
          <TabsList>
            <TabsTrigger value="bento">Bento Grid</TabsTrigger>
            <TabsTrigger value="explorer">Explorer</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex items-center">
          <IconSearch
            aria-hidden="true"
            className="pointer-events-none absolute start-2.5 size-3.5 text-muted-foreground"
          />
          <Input
            type="search"
            size="s"
            aria-label="Filter components"
            placeholder="Filter components..."
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            className="w-40 ps-8 sm:w-48"
          />
        </div>

        <NativeSelect
          aria-label="Theme"
          size="sm"
          value={theme}
          onChange={(e) => onThemeChange(e.target.value)}
          className="w-36"
        >
          {HEPHAESTUS_THEMES.map((t) => (
            <NativeSelectOption key={t} value={t}>
              {t}
            </NativeSelectOption>
          ))}
        </NativeSelect>

        <NativeSelect
          aria-label="Border radius"
          size="sm"
          value={radius}
          onChange={(e) => onRadiusChange(e.target.value)}
          className="w-28"
        >
          {RADIUS_PRESETS.map((r) => (
            <NativeSelectOption key={r.value} value={r.value}>
              {r.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>

        <NativeSelect
          aria-label="Number format"
          size="sm"
          value={numberFormat}
          onChange={(e) => onNumberFormatChange(e.target.value as NumberFormatStyle)}
          className="w-28"
        >
          {NUMBER_FORMAT_STYLES.map((style) => (
            <NativeSelectOption key={style} value={style}>
              {style.charAt(0).toUpperCase() + style.slice(1)}
            </NativeSelectOption>
          ))}
        </NativeSelect>

        <NativeSelect
          aria-label="Numbering system"
          size="sm"
          value={numberingSystem}
          onChange={(e) => onNumberingSystemChange(e.target.value as NumberingSystemId)}
          className="w-36"
        >
          {NUMBERING_SYSTEMS.map((ns) => (
            <NativeSelectOption key={ns.id} value={ns.id}>
              {ns.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>

        <NativeSelect
          aria-label="Calendar system"
          size="sm"
          value={calendarSystem}
          onChange={(e) => onCalendarSystemChange(e.target.value as CalendarSystemId)}
          className="w-40"
        >
          <NativeSelectOptGroup label="Preferred">
            {PREFERRED_CALENDARS.map((cal) => (
              <NativeSelectOption key={cal.id} value={cal.id}>
                {cal.label}
              </NativeSelectOption>
            ))}
          </NativeSelectOptGroup>
          <NativeSelectOptGroup label="Other">
            {OTHER_CALENDARS.map((cal) => (
              <NativeSelectOption key={cal.id} value={cal.id}>
                {cal.label}
              </NativeSelectOption>
            ))}
          </NativeSelectOptGroup>
        </NativeSelect>

        <LanguageSelector
          value={locale}
          onValueChange={onLocaleChange}
          size="sm"
        />

        <Button size="s" variant="outline" onClick={onReset}>
          Reset
        </Button>
      </div>
    </header>
  )
}
