"use client"

import { AuthShell } from "./auth-shell"
import type { AuthTokenResult } from "./auth-shell"

export interface RegisterFormProps {
  apiBaseUrl?: string
  redirectTo?: string
  loginHref?: string
  showLoginLink?: boolean
  title?: string
  description?: string
  onSuccess?: (data: AuthTokenResult) => void
  className?: string
}

export function RegisterForm({
  apiBaseUrl,
  redirectTo,
  loginHref,
  showLoginLink = true,
  title,
  description,
  onSuccess,
  className,
}: RegisterFormProps) {
  return (
    <AuthShell
      initialTab="register"
      apiBaseUrl={apiBaseUrl}
      redirectTo={redirectTo}
      loginHref={loginHref}
      showTabSwitch={showLoginLink}
      syncUrl={showLoginLink}
      registerTitle={title}
      registerDescription={description}
      onSuccess={onSuccess}
      className={className}
    />
  )
}
