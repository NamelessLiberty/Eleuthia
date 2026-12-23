"use client"

import * as React from "react"
import { Empty, EmptyDescription, EmptyTitle } from "@NamelessLiberty/hephaestus"

import {
  AccountAccessCard,
  ControlsMatrixCard,
  PayoutThresholdCard,
  PreferencesCard,
  SavingsProgressCard,
  SwatchesCard,
} from "./bento-finance-cards"
import {
  CalendarCard,
  DataTableCard,
  GesturesFeedbackCard,
  IntlFormattingCard,
  MultiSelectAndDisclosureCard,
  OverlaysFrostCard,
  SelectorsSearchCard,
  UtilitiesCard,
} from "./bento-interactive-cards"

interface ShowcaseEntry {
  id: string
  keywords: string
  render: () => React.ReactNode
}

const ENTRIES: ShowcaseEntry[] = [
  { id: "swatches", keywords: "color token palette typography font swatch onyx majorelle", render: () => <SwatchesCard /> },
  { id: "controls", keywords: "button badge avatar toggle copy group frost", render: () => <ControlsMatrixCard /> },
  { id: "account", keywords: "form input password strength validation error summary email", render: () => <AccountAccessCard /> },
  { id: "payout", keywords: "slider textarea native select payout threshold currency", render: () => <PayoutThresholdCard /> },
  { id: "savings", keywords: "progress ring bar target milestone", render: () => <SavingsProgressCard /> },
  { id: "prefs", keywords: "switch checkbox radio group indeterminate preferences", render: () => <PreferencesCard /> },
  { id: "overlays", keywords: "dialog sheet drawer dropdown popover tooltip hover card context menu radial menu frost", render: () => <OverlaysFrostCard /> },
  { id: "table", keywords: "table data table sort resize column multi select transactions", render: () => <DataTableCard /> },
  { id: "selectors", keywords: "select combobox command color selector search", render: () => <SelectorsSearchCard /> },
  { id: "disclosure", keywords: "multi select list accordion tabs disclosure", render: () => <MultiSelectAndDisclosureCard /> },
  { id: "calendar", keywords: "calendar date picker payments", render: () => <CalendarCard /> },
  { id: "intl", keywords: "intl locale number format decimal percent currency unit numbering system latin arabic hanidec devanagari bengali calendar gregorian japanese buddhist taiwan persian indian islamic hebrew coptic ethiopic", render: () => <IntlFormattingCard /> },
  { id: "gestures", keywords: "drag lift swipe actions toast stack alert odometer text decode", render: () => <GesturesFeedbackCard /> },
  { id: "utilities", keywords: "breadcrumb pagination input code otp kbd skeleton spinner", render: () => <UtilitiesCard /> },
]

export function BentoShowcase({ query }: { query: string }) {
  const normalized = query.trim().toLowerCase()
  const visible = normalized
    ? ENTRIES.filter((e) => e.id.includes(normalized) || e.keywords.includes(normalized))
    : ENTRIES

  if (visible.length === 0) {
    return (
      <Empty className="py-16">
        <EmptyTitle>No matching components</EmptyTitle>
        <EmptyDescription>Try searching for button, dialog, table, frost, or drag.</EmptyDescription>
      </Empty>
    )
  }

  return (
    <section
      aria-label="Hephaestus bento showcase"
      className="columns-1 gap-4 space-y-4 md:columns-2 xl:columns-3 2xl:columns-4"
    >
      {visible.map((entry) => (
        <div key={entry.id} className="break-inside-avoid">
          {entry.render()}
        </div>
      ))}
    </section>
  )
}
