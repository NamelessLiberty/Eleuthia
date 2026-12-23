"use client"

import * as React from "react"
import {
  AlertBus,
  AlertBusProvider,
  LanguageProvider,
  TooltipProvider,
  useTheme,
} from "@NamelessLiberty/hephaestus"
import type { CalendarSystemId, NumberFormatStyle, NumberingSystemId } from "@NamelessLiberty/hephaestus"

import { BentoShowcase } from "./bento-showcase"
import { ComponentExplorer } from "./component-explorer"
import { PlaygroundToolbar } from "./playground-toolbar"
import type { PlaygroundView } from "./playground-toolbar"

const DEFAULT_THEME = "dark"
const DEFAULT_LOCALE = "en-US"
const DEFAULT_RADIUS = "12px"
const DEFAULT_NUMBER_FORMAT: NumberFormatStyle = "decimal"
const DEFAULT_NUMBERING_SYSTEM: NumberingSystemId = "latn"
const DEFAULT_CALENDAR_SYSTEM: CalendarSystemId = "gregory"

export function HephaestusPlayground() {
  const { theme, setTheme } = useTheme()
  const [locale, setLocale] = React.useState(DEFAULT_LOCALE)
  const [radius, setRadius] = React.useState(DEFAULT_RADIUS)
  const [numberFormat, setNumberFormat] = React.useState<NumberFormatStyle>(DEFAULT_NUMBER_FORMAT)
  const [numberingSystem, setNumberingSystem] = React.useState<NumberingSystemId>(DEFAULT_NUMBERING_SYSTEM)
  const [calendarSystem, setCalendarSystem] = React.useState<CalendarSystemId>(DEFAULT_CALENDAR_SYSTEM)
  const [view, setView] = React.useState<PlaygroundView>("bento")
  const [query, setQuery] = React.useState("")

  React.useEffect(() => {
    document.documentElement.style.setProperty("--radius-md", radius)
  }, [radius])

  const handleReset = () => {
    setTheme(DEFAULT_THEME)
    setLocale(DEFAULT_LOCALE)
    setRadius(DEFAULT_RADIUS)
    setNumberFormat(DEFAULT_NUMBER_FORMAT)
    setNumberingSystem(DEFAULT_NUMBERING_SYSTEM)
    setCalendarSystem(DEFAULT_CALENDAR_SYSTEM)
    setQuery("")
  }

  return (
    <LanguageProvider
      locale={locale}
      numberFormat={numberFormat}
      numberingSystem={numberingSystem}
      calendarSystem={calendarSystem}
      syncDocumentDir
    >
      <TooltipProvider>
        <AlertBusProvider>
          <div className="relative min-h-screen w-full overflow-x-clip">
            <div
              aria-hidden="true"
              className="pointer-events-none fixed inset-0 -z-10 opacity-45"
              style={{
                background:
                  "radial-gradient(600px circle at 14% 12%, color-mix(in srgb, var(--primary) 34%, transparent), transparent 60%), radial-gradient(540px circle at 86% 18%, color-mix(in srgb, var(--accent-color) 28%, transparent), transparent 58%), radial-gradient(620px circle at 52% 84%, color-mix(in srgb, var(--secondary) 22%, transparent), transparent 62%)",
              }}
            />
            <main className="mx-auto min-h-screen w-full max-w-[1800px] px-3 py-4 sm:px-5 lg:px-6">
              <PlaygroundToolbar
                theme={theme ?? DEFAULT_THEME}
                onThemeChange={setTheme}
                locale={locale}
                onLocaleChange={setLocale}
                radius={radius}
                onRadiusChange={setRadius}
                numberFormat={numberFormat}
                onNumberFormatChange={setNumberFormat}
                numberingSystem={numberingSystem}
                onNumberingSystemChange={setNumberingSystem}
                calendarSystem={calendarSystem}
                onCalendarSystemChange={setCalendarSystem}
                view={view}
                onViewChange={setView}
                query={query}
                onQueryChange={setQuery}
                onReset={handleReset}
              />

              {view === "bento" ? <BentoShowcase query={query} /> : <ComponentExplorer query={query} />}
            </main>
          </div>
          <AlertBus position="bottom-right" />
        </AlertBusProvider>
      </TooltipProvider>
    </LanguageProvider>
  )
}
