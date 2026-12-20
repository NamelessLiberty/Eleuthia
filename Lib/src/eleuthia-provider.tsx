"use client"

import * as React from "react"
import { toSafeUser } from "./safe-user"
import type { SafeUser } from "./safe-user"
import { createEleuthiaTreaty } from "./treaty"

export interface EleuthiaContextValue {
  user: SafeUser | null
  isAuthenticated: boolean
  isLoading: boolean
  refresh: () => Promise<void>
  setUser: React.Dispatch<React.SetStateAction<SafeUser | null>>
}

export interface EleuthiaProviderProps {
  children: React.ReactNode
  apiBaseUrl?: string
}

const DEFAULT_API_BASE = "/elysia"

const EleuthiaContext = React.createContext<EleuthiaContextValue | null>(null)

export function EleuthiaProvider({ children, apiBaseUrl = DEFAULT_API_BASE }: EleuthiaProviderProps) {
  const parent = React.useContext(EleuthiaContext)
  const api = React.useMemo(() => createEleuthiaTreaty(apiBaseUrl), [apiBaseUrl])
  const [user, setUser] = React.useState<SafeUser | null>(null)
  const [isLoading, setIsLoading] = React.useState<boolean>(!parent)

  const refresh = React.useCallback(async () => {
    if (parent) {
      await parent.refresh()
      return
    }
    try {
      const { data: sessionData } = await api.eleuthia.auth.session.get()
      if (!sessionData?.authenticated || !sessionData.user) {
        setUser(null)
        return
      }
      const baseUser = sessionData.user as unknown as Record<string, unknown>
      try {
        const { data: profileData } = await api.eleuthia.profile.get()
        if (profileData && "profile" in profileData) {
          setUser(toSafeUser({ ...baseUser, ...(profileData.profile as unknown as Record<string, unknown>) }))
          return
        }
      } catch {
        // Fallback to session user if profile endpoint is unavailable
      }
      setUser(toSafeUser(baseUser))
    } catch {
      setUser(null)
    } finally {
      setIsLoading(false)
    }
  }, [api, parent])

  React.useEffect(() => {
    if (parent) return
    void refresh()
    const onUpdated = () => {
      void refresh()
    }
    window.addEventListener("eleuthia:profile-updated", onUpdated)
    return () => window.removeEventListener("eleuthia:profile-updated", onUpdated)
  }, [parent, refresh])

  const value = React.useMemo<EleuthiaContextValue>(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      refresh,
      setUser,
    }),
    [user, isLoading, refresh]
  )

  if (parent) {
    return <>{children}</>
  }

  return <EleuthiaContext.Provider value={value}>{children}</EleuthiaContext.Provider>
}

export function useEleuthia(): EleuthiaContextValue {
  const ctx = React.useContext(EleuthiaContext)
  if (!ctx) {
    return {
      user: null,
      isAuthenticated: false,
      isLoading: false,
      refresh: async () => {
        // No-op outside EleuthiaProvider
      },
      setUser: () => {
        // No-op outside EleuthiaProvider
      },
    }
  }
  return ctx
}

export const useUser = useEleuthia
