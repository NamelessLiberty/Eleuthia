import { COOKIE_ACCESS_TOKEN, COOKIE_REFRESH_TOKEN } from "../constants"
import { env } from "../env/env"

export interface CookieStore {
  [key: string]: {
    value?: unknown
    set?: (options: Record<string, unknown>) => void
    remove?: () => void
  }
}

export function setSessionCookies(
  cookie: CookieStore,
  tokens: {
    accessToken: string
    refreshToken: string
    accessTtlSeconds: number
    refreshTtlSeconds: number
  }
): void {
  const isProd = env.BUN_ENV === "production"
  const domain = getCookieDomain(isProd)
  cookie[COOKIE_ACCESS_TOKEN].set?.({
    value: tokens.accessToken,
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    ...(domain ? { domain } : {}),
    maxAge: tokens.accessTtlSeconds,
  })
  cookie[COOKIE_REFRESH_TOKEN].set?.({
    value: tokens.refreshToken,
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    ...(domain ? { domain } : {}),
    maxAge: tokens.refreshTtlSeconds,
  })
}

function getCookieDomain(isProd: boolean): string | undefined {
  if (!isProd || !env.BASE_DOMAIN || env.BASE_DOMAIN === "localhost") return undefined
  return `.${env.BASE_DOMAIN}`
}

export function clearSessionCookies(cookie: CookieStore): void {
  const isProd = env.BUN_ENV === "production"
  const domain = getCookieDomain(isProd)
  if (domain) {
    cookie[COOKIE_ACCESS_TOKEN].set?.({
      value: "",
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      path: "/",
      domain,
      maxAge: 0,
    })
    cookie[COOKIE_REFRESH_TOKEN].set?.({
      value: "",
      httpOnly: true,
      secure: isProd,
      sameSite: "lax",
      path: "/",
      domain,
      maxAge: 0,
    })
    return
  }
  cookie[COOKIE_ACCESS_TOKEN].remove?.()
  cookie[COOKIE_REFRESH_TOKEN].remove?.()
}
