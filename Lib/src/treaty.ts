import { treaty } from "@elysia/eden"
import type { App as EleuthiaApp } from "../../Elysia/src/app"

function resolveTreatyBaseUrl(baseUrl: string): string {
  const normalized = baseUrl.replace(/\/$/, "")
  if (normalized.startsWith("http://") || normalized.startsWith("https://")) {
    return normalized
  }
  const path = normalized.startsWith("/") ? normalized : `/${normalized}`
  if (typeof window !== "undefined") {
    return `${window.location.origin}${path}`
  }
  return `http://127.0.0.1:10005${path}`
}

export function createEleuthiaTreaty(baseUrl = "/elysia") {
  return treaty<EleuthiaApp>(resolveTreatyBaseUrl(baseUrl), {
    fetch: {
      credentials: "include",
    },
  })
}

export type EleuthiaTreatyClient = ReturnType<typeof createEleuthiaTreaty>
