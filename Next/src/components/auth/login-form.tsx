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
  IconArrowLeft,
  IconArrowRight,
  IconDeviceMobile,
  IconFingerprint,
  Input,
  PasswordInput,
  Separator,
  Spinner,
  cn,
} from "@NamelessLiberty/hephaestus"
import { createEleuthiaTreaty } from "@NamelessLiberty/eleuthia-lib/react"
import { DEFAULT_API_BASE_URL, DEFAULT_HOME_HREF, DEFAULT_REGISTER_HREF } from "../../constants"
import { base64UrlToUint8Array } from "./auth-helpers"
import { AuthMediaPanel } from "./auth-media-panel"

export interface AuthSessionUser {
  id: string
  username: string
  email: string | null
  totpEnabled: boolean
  emailMfaEnabled: boolean
}

export interface AuthTokenResult {
  accessToken: string
  refreshToken: string
  expiresAt: string
  user: AuthSessionUser
}

interface ExternalProviderItem {
  id: string
  name: string
}

interface QuickConnectSession {
  code: string
  secret: string
  expiresAt: string
}

const QC_POLL_INTERVAL_MS = 5000
const MS_PER_SECOND = 1000
const SECONDS_PER_MINUTE = 60
const QC_HALF_LEN = 4
const QC_CODE_LEN = 8
const TIME_PAD_LEN = 2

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

function formatQcCode(code: string): string {
  const clean = code.replace(/[\s-]+/g, "").toUpperCase()
  if (clean.length === QC_CODE_LEN) {
    return `${clean.slice(0, QC_HALF_LEN)} - ${clean.slice(QC_HALF_LEN)}`
  }
  return code
}

function formatRemainingTime(seconds: number): string {
  const mins = Math.floor(seconds / SECONDS_PER_MINUTE)
  const secs = seconds % SECONDS_PER_MINUTE
  return `${mins}:${String(secs).padStart(TIME_PAD_LEN, "0")}`
}

function QuickConnectView({
  code,
  expiresAt,
  onBack,
  onRegenerate,
}: {
  code: string
  expiresAt: string
  onBack: () => void
  onRegenerate: () => void
}) {
  const [remainingSeconds, setRemainingSeconds] = React.useState(() =>
    Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / MS_PER_SECOND))
  )

  React.useEffect(() => {
    const update = () => {
      setRemainingSeconds(Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / MS_PER_SECOND)))
    }
    update()
    const timer = setInterval(update, MS_PER_SECOND)
    return () => clearInterval(timer)
  }, [expiresAt])

  const isExpired = remainingSeconds <= 0

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight">Quick Connect</h1>
        <p className="text-sm text-muted-foreground">On a signed-in device, open Security Settings and approve this link code:</p>
      </div>

      <div className="rounded-(--radius-md) border bg-background py-5 text-center font-mono text-2xl font-bold tracking-[0.25em]">
        {formatQcCode(code)}
      </div>

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <div className="flex items-center gap-2">
          <span className={cn("size-2 rounded-full", isExpired ? "bg-(--color-negative-vibrant)" : "bg-(--color-positive-vibrant)")} />
          <span>{isExpired ? "Code expired" : "Waiting for device approval..."}</span>
        </div>
        {!isExpired ? <span className="font-mono">Expires in {formatRemainingTime(remainingSeconds)}</span> : null}
      </div>

      <div className="flex items-center justify-between gap-2">
        <Button type="button" variant="ghost" onClick={onBack} className="px-0">
          <IconArrowLeft />
          Back to sign in
        </Button>
        {isExpired ? (
          <Button type="button" variant="outline" onClick={onRegenerate}>
            Generate new code
          </Button>
        ) : null}
      </div>
    </div>
  )
}

async function requestPasskeyAssertion(opts: {
  challenge: string
  rpId: string
  allowCredentials?: Array<{ id: string; type: PublicKeyCredentialType }>
}): Promise<PublicKeyCredential | null> {
  const challengeBytes = base64UrlToUint8Array(opts.challenge) as BufferSource
  const mappedAllow = opts.allowCredentials?.map((c) => ({
    id: base64UrlToUint8Array(c.id) as BufferSource,
    type: c.type,
  }))

  try {
    return (await navigator.credentials.get({
      publicKey: {
        challenge: challengeBytes,
        rpId: opts.rpId,
        allowCredentials: mappedAllow,
      },
    })) as PublicKeyCredential | null
  } catch (err) {
    if (mappedAllow && mappedAllow.length > 0) {
      return (await navigator.credentials.get({
        publicKey: {
          challenge: challengeBytes,
          rpId: opts.rpId,
        },
      })) as PublicKeyCredential | null
    }
    throw err
  }
}

export function LoginForm({
  apiBaseUrl = DEFAULT_API_BASE_URL,
  redirectTo,
  registerHref = DEFAULT_REGISTER_HREF,
  showRegisterLink = true,
  title = "Welcome back",
  description = "Sign in to your account to continue.",
  onSuccess,
  onContinue,
  className,
}: LoginFormProps) {
  const api = React.useMemo(() => createEleuthiaTreaty(apiBaseUrl), [apiBaseUrl])
  const base = apiBaseUrl.replace(/\/$/, "")
  const [username, setUsername] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [mfaCode, setMfaCode] = React.useState("")
  const [mfaRequired, setMfaRequired] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [providers, setProviders] = React.useState<ExternalProviderItem[]>([])
  const [existingUser, setExistingUser] = React.useState<AuthSessionUser | null>(null)
  const [qcSession, setQcSession] = React.useState<QuickConnectSession | null>(null)

  const completeAuth = React.useCallback(
    (result: AuthTokenResult) => {
      onSuccess?.(result)
      if (!onSuccess) {
        window.location.assign(redirectTo ?? DEFAULT_HOME_HREF)
      }
    },
    [onSuccess, redirectTo]
  )

  React.useEffect(() => {
    let active = true
    api.eleuthia.auth.session
      .get()
      .then(({ data }) => {
        if (active && data?.authenticated && data.user) setExistingUser(data.user)
      })
      .catch(() => {
        // Ignore session check errors when offline
      })
    api.eleuthia.auth.external.providers
      .get()
      .then(({ data }) => {
        if (active && data?.providers) setProviders(data.providers)
      })
      .catch(() => {
        // Ignore provider discovery errors when offline
      })
    return () => {
      active = false
    }
  }, [api])

  React.useEffect(() => {
    if (!qcSession) return
    const timer = setInterval(async () => {
      if (new Date(qcSession.expiresAt).getTime() <= Date.now()) return
      try {
        const { data } = await api.eleuthia.qc.status.get({ query: { secret: qcSession.secret } })
        if (data?.approved && data.auth) {
          setQcSession(null)
          completeAuth(data.auth)
        }
      } catch {
        // Retry on next poll
      }
    }, QC_POLL_INTERVAL_MS)
    return () => clearInterval(timer)
  }, [api, completeAuth, qcSession])

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    setIsSubmitting(true)
    try {
      const { data, error: treatyError } = await api.eleuthia.auth.login.post({
        username,
        password,
        ...(mfaCode ? { mfaCode } : {}),
      })
      if (treatyError) {
        const errBody = treatyError.value as { error?: string; mfaRequired?: boolean } | null
        if (errBody?.mfaRequired) setMfaRequired(true)
        setError(errBody?.error ?? "Login failed")
        return
      }
      if (data?.accessToken && data.refreshToken && data.expiresAt && data.user) {
        completeAuth({ accessToken: data.accessToken, refreshToken: data.refreshToken, expiresAt: data.expiresAt, user: data.user })
      }
    } catch {
      setError("Network error while signing in")
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handlePasskeyLogin() {
    if (typeof window === "undefined" || !("PublicKeyCredential" in window)) {
      setError("Passkeys are not supported in this browser")
      return
    }
    setError(null)
    setIsSubmitting(true)
    try {
      const { data: payload, error: optError } = await api.eleuthia.auth.passkeys.login.options.post(
        username.trim() ? { username: username.trim() } : {}
      )
      if (optError || !payload) {
        setError("Failed to start passkey authentication")
        return
      }
      const credential = await requestPasskeyAssertion({
        challenge: payload.options.challenge,
        rpId: payload.options.rpId || window.location.hostname,
        allowCredentials: payload.options.allowCredentials.map((c) => ({
          id: c.id,
          type: c.type as PublicKeyCredentialType,
        })),
      })
      if (!credential) {
        setError("Passkey authentication was cancelled")
        return
      }
      const { data: body, error: verifyError } = await api.eleuthia.auth.passkeys.login.verify.post({
        challengeId: payload.challengeId,
        credentialId: credential.id,
      })
      if (verifyError || !body) {
        const errVal = verifyError?.value as { error?: string } | null
        setError(errVal?.error ?? "Passkey verification failed")
        return
      }
      if (body.accessToken && body.refreshToken && body.expiresAt && body.user) {
        completeAuth({ accessToken: body.accessToken, refreshToken: body.refreshToken, expiresAt: body.expiresAt, user: body.user })
      }
    } catch {
      setError("Passkey authentication failed or was cancelled")
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleQuickConnect() {
    setError(null)
    try {
      const { data, error: qcError } = await api.eleuthia.qc.init.post()
      if (qcError || !data) {
        setError("Failed to initialize Quick Connect")
        return
      }
      setQcSession(data)
    } catch {
      setError("Network error starting Quick Connect")
    }
  }

  const activeSubtitle = existingUser ? "Continue with your active session or sign in to another account." : description

  return (
    <Card className={cn("w-full max-w-4xl min-h-130 overflow-hidden p-0 grid md:grid-cols-2", className)}>
      <div className="flex flex-col justify-center p-8 sm:p-10">
        {qcSession ? (
          <QuickConnectView
            code={qcSession.code}
            expiresAt={qcSession.expiresAt}
            onBack={() => setQcSession(null)}
            onRegenerate={() => void handleQuickConnect()}
          />
        ) : (
          <>
            <div className="mb-6 space-y-1.5">
              <h1 className="text-2xl font-semibold tracking-tight">
                {title}
                {existingUser ? (
                  <>
                    , <span className="text-(--color-primary-vibrant)">{existingUser.username}</span>
                  </>
                ) : null}
              </h1>
              <p className="text-sm text-muted-foreground">{activeSubtitle}</p>
            </div>

            <form id="eleuthia-login-form" onSubmit={handleSubmit} className="space-y-4">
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
                  <FieldLabel htmlFor="eleuthia-login-username">Email or Username</FieldLabel>
                  <Input
                    id="eleuthia-login-username"
                    name="username"
                    placeholder="eileithyia@example.com or Eileithyia"
                    autoComplete="username"
                    required={!existingUser || Boolean(password)}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    disabled={isSubmitting}
                  />
                </Field>

                <Field>
                  <FieldLabel htmlFor="eleuthia-login-password">Password</FieldLabel>
                  <PasswordInput
                    id="eleuthia-login-password"
                    name="password"
                    placeholder="Eileithyia's password"
                    autoComplete="current-password"
                    required={!existingUser || Boolean(username.trim())}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={isSubmitting}
                  />
                </Field>

                {mfaRequired ? (
                  <Field>
                    <FieldLabel htmlFor="eleuthia-login-mfa">MFA / Backup Code</FieldLabel>
                    <Input
                      id="eleuthia-login-mfa"
                      name="mfaCode"
                      placeholder="Enter 6-digit or backup code"
                      autoComplete="one-time-code"
                      required
                      value={mfaCode}
                      onChange={(e) => setMfaCode(e.target.value)}
                      disabled={isSubmitting}
                    />
                  </Field>
                ) : null}
              </FieldGroup>

              {existingUser && !username.trim() && !password ? (
                <Button
                  type="button"
                  className="w-full"
                  onClick={() => {
                    if (onContinue) {
                      onContinue(existingUser)
                    } else {
                      window.location.assign(redirectTo ?? DEFAULT_HOME_HREF)
                    }
                  }}
                >
                  Continue
                  <IconArrowRight />
                </Button>
              ) : (
                <Button type="submit" className="w-full" disabled={isSubmitting}>
                  {isSubmitting ? <Spinner /> : <IconArrowRight />}
                  {isSubmitting ? "Signing in..." : "Sign In"}
                </Button>
              )}
            </form>

            <Separator spacing="md">Or continue with</Separator>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <Button type="button" variant="outline" disabled={isSubmitting} onClick={() => void handlePasskeyLogin()}>
                  <IconFingerprint />
                  Passkey
                </Button>
                <Button type="button" variant="outline" disabled={isSubmitting} onClick={() => void handleQuickConnect()}>
                  <IconDeviceMobile />
                  Quick Connect
                </Button>
              </div>

              {providers.length > 0 ? (
                <div className="grid gap-2">
                  {providers.map((provider) => (
                    <Button
                      key={provider.id}
                      type="button"
                      variant="outline"
                      className="w-full"
                      onClick={() => window.location.assign(`${base}/auth/external/${provider.id}/start`)}
                    >
                      {provider.name}
                    </Button>
                  ))}
                </div>
              ) : null}
            </div>

            {showRegisterLink ? (
              <div className="mt-5 border-t pt-4 text-center text-sm text-muted-foreground">
                <span>
                  New here?{" "}
                  <Link href={registerHref} className="font-semibold text-foreground underline underline-offset-4 transition-colors hover:text-(--color-primary-vibrant)">
                    Create an account
                  </Link>
                </span>
              </div>
            ) : null}
          </>
        )}
      </div>

      <AuthMediaPanel error={error} onClearError={() => setError(null)} />
    </Card>
  )
}
