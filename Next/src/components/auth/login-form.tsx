"use client"

import { AuthShell } from "./auth-shell"
import type { AuthSessionUser, AuthTokenResult } from "./auth-shell"

export type { AuthSessionUser, AuthTokenResult }

export interface LoginFormProps {
  apiBaseUrl?: string
  redirectTo?: string
  registerHref?: string
  showRegisterLink?: boolean
  title?: string
  description?: string
  onSuccess?: (data: AuthTokenResult) => void
  onContinue?: (user: AuthSessionUser) => void
  className?: string
}

export function LoginForm({
  apiBaseUrl,
  redirectTo,
  registerHref,
  showRegisterLink = true,
  title,
  description,
  onSuccess,
  onContinue,
  className,
}: LoginFormProps) {
  return (
    <AuthShell
      initialTab="login"
      apiBaseUrl={apiBaseUrl}
      redirectTo={redirectTo}
      registerHref={registerHref}
      showTabSwitch={showRegisterLink}
      syncUrl={showRegisterLink}
      loginTitle={title}
      loginDescription={description}
      onSuccess={onSuccess}
      onContinue={onContinue}
      className={className}
    />
  )
}
