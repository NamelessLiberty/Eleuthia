import { Suspense } from "react"
import type { Metadata } from "next"

import { HephaestusPlayground } from "./_components/playground"

export const metadata: Metadata = {
  title: "Hephaestus Playground",
  description: "Interactive component showcase and theme/locale playground for Hephaestus UI.",
}

export default function HephaestusPlaygroundPage() {
  return (
    <Suspense fallback={null}>
      <HephaestusPlayground />
    </Suspense>
  )
}
