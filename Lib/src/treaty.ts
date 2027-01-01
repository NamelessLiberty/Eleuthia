import { treaty, type Treaty } from "@elysia/eden"
import type { App as EleuthiaApp } from "../../Elysia/src/app"
import { createAuthFetch } from "./auth-fetch"

/** Discovery proxy header that routes `/elysia/*` requests to the Eleuthia backend. */
export const ELEUTHIA_TARGET_APP_HEADER = "x-target-app"
export const ELEUTHIA_APP_ID = "eleuthia"

export interface CreateEleuthiaTreatyOptions {
  headers?: Record<string, string>
  fetcher?: typeof globalThis.fetch
  autoRefresh?: boolean
}

function resolveTreatyBaseUrl(baseUrl: string): string {
  const normalized = baseUrl.replace(/\/$/, "")
  if (normalized.startsWith("http://") || normalized.startsWith("https://")) {
    return normalized
  }
  const path = normalized.startsWith("/") ? normalized : `/${normalized}`
  if (typeof window !== "undefined") {
    return `${window.location.origin}${path}`
  }
  return `http://127.0.0.1:10000${path}`
}

export type EleuthiaTreatyClient = Treaty.Create<EleuthiaApp>

export function createEleuthiaTreaty(baseUrl = "/elysia", options: CreateEleuthiaTreatyOptions = {}): EleuthiaTreatyClient {
  const resolvedBaseUrl = resolveTreatyBaseUrl(baseUrl)
  const fetcher = createAuthFetch({
    baseUrl: resolvedBaseUrl,
    fetcher: options.fetcher,
    autoRefresh: options.autoRefresh,
  })
  return treaty<EleuthiaApp>(resolvedBaseUrl, {
    headers: {
      [ELEUTHIA_TARGET_APP_HEADER]: ELEUTHIA_APP_ID,
      ...options.headers,
    },
    fetcher,
    fetch: {
      credentials: "include",
    },
  }) as unknown as EleuthiaTreatyClient
}

export function extractTreatyErrorMessage(
  err: { status?: unknown; value?: unknown } | null | undefined,
  fallback: string
): string {
  if (!err) return fallback
  if (err.status === 429) {
    if (err.value && typeof err.value === "object" && "error" in err.value && typeof err.value.error === "string") {
      return err.value.error
    }
    return "Too many requests. Please wait a moment and try again."
  }
  if (typeof err.value === "string" && err.value.trim()) {
    return err.value
  }
  if (err.value && typeof err.value === "object") {
    const obj = err.value as { error?: unknown; message?: unknown; summary?: unknown }
    if (typeof obj.error === "string" && obj.error.trim()) return obj.error
    if (typeof obj.message === "string" && obj.message.trim()) return obj.message
    if (typeof obj.summary === "string" && obj.summary.trim()) return obj.summary
  }
  return fallback
}
