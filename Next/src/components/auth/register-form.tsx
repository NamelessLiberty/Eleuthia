"use client"

import * as React from "react"
import Link from "next/link"
import {
  Alert,
  AlertBody,
  AlertIcon,
  Button,
  Card,
  Field,
  FieldGroup,
  FieldLabel,
  IconArrowRight,
  Input,
  PasswordInput,
  PasswordStrength,
  Spinner,
  cn,
} from "@NamelessLiberty/hephaestus"
import { createEleuthiaTreaty } from "@NamelessLiberty/eleuthia-lib/react"
import { DEFAULT_API_BASE_URL, DEFAULT_HOME_HREF, DEFAULT_LOGIN_HREF, PASSWORD_RULE_COUNT } from "../../constants"
import { AuthMediaPanel } from "./auth-media-panel"
import type { AuthTokenResult } from "./login-form"
import { evaluatePassword } from "./password-rules"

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
  apiBaseUrl = DEFAULT_API_BASE_URL,
  redirectTo,
  loginHref = DEFAULT_LOGIN_HREF,
  showLoginLink = true,
  title = "Create an account",
  description = "Fill in your details below to get started.",
  onSuccess,
  className,
}: RegisterFormProps) {
  const api = React.useMemo(() => createEleuthiaTreaty(apiBaseUrl), [apiBaseUrl])
  const [username, setUsername] = React.useState("")
  const [email, setEmail] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [isPasswordFocused, setIsPasswordFocused] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = React.useState(false)

  const passwordEval = React.useMemo(() => evaluatePassword(password), [password])

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)

    if (!email.trim()) {
      setError("Email is required")
      return
    }
    if (!passwordEval.isValid) {
      setError("Password does not meet all requirements")
      return
    }

    setIsSubmitting(true)
    try {
      const { data, error: treatyError } = await api.eleuthia.auth.register.post({
        username,
        email: email.trim(),
        password,
      })
      if (treatyError) {
        const errBody = treatyError.value as { error?: string } | null
        setError(errBody?.error ?? "Registration failed")
        return
      }

      if (data?.accessToken && data.refreshToken && data.expiresAt && data.user) {
        const result: AuthTokenResult = {
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
          expiresAt: data.expiresAt,
          user: data.user,
        }
        onSuccess?.(result)
        if (!onSuccess) {
          window.location.assign(redirectTo ?? DEFAULT_HOME_HREF)
        }
      }
    } catch {
      setError("Network error while creating account")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Card className={cn("w-full max-w-4xl min-h-[520px] overflow-hidden p-0 grid md:grid-cols-2", className)}>
      <div className="flex flex-col justify-center p-8 sm:p-10">
        <div className="mb-6 space-y-1.5">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>

        <form id="eleuthia-register-form" onSubmit={handleSubmit} className="space-y-4">
          {error ? (
            <div className="md:hidden">
              <Alert priority="ultra" duration={0} onClose={() => setError(null)} className="border-(--color-negative-vibrant)">
                <AlertIcon />
                <AlertBody>{error}</AlertBody>
              </Alert>
            </div>
          ) : null}

          <FieldGroup className="gap-4">
            <Field>
              <FieldLabel htmlFor="eleuthia-register-username">Username</FieldLabel>
              <Input
                id="eleuthia-register-username"
                name="username"
                placeholder="Eileithyia"
                autoComplete="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={isSubmitting}
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="eleuthia-register-email">Email</FieldLabel>
              <Input
                id="eleuthia-register-email"
                name="email"
                type="email"
                placeholder="eileithyia@example.com"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={isSubmitting}
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="eleuthia-register-password">Password</FieldLabel>
              <PasswordInput
                id="eleuthia-register-password"
                name="password"
                placeholder="Eileithyia's password"
                autoComplete="new-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                onFocus={() => setIsPasswordFocused(true)}
                onBlur={() => setIsPasswordFocused(false)}
                disabled={isSubmitting}
              />
            </Field>

            {isPasswordFocused ? (
              <PasswordStrength
                strengthLabel={passwordEval.strengthLabel}
                score={passwordEval.score}
                maxScore={PASSWORD_RULE_COUNT}
                rules={passwordEval.rules}
              />
            ) : null}
          </FieldGroup>

          <Button type="submit" className="w-full" disabled={isSubmitting || !passwordEval.isValid || !email.trim()}>
            {isSubmitting ? <Spinner /> : null}
            {isSubmitting ? "Creating account..." : "Create Account"}
            {isSubmitting ? null : <IconArrowRight />}
          </Button>
        </form>

        {showLoginLink ? (
          <div className="mt-5 border-t pt-4 text-center text-sm text-muted-foreground">
            <span>
              Already have an account?{" "}
              <Link href={loginHref} className="font-semibold text-foreground underline underline-offset-4 transition-colors hover:text-(--color-primary-vibrant)">
                Sign In
              </Link>
            </span>
          </div>
        ) : null}
      </div>

      <AuthMediaPanel error={error} onClearError={() => setError(null)} />
    </Card>
  )
}
