"use client"

import * as React from "react"
import {
  Avatar,
  AvatarFallback,
  Button,
  Card,
  Dropdown,
  DropdownContent,
  DropdownItem,
  DropdownSub,
  DropdownSubContent,
  DropdownSubTrigger,
  DropdownTrigger,
  Field,
  FieldGroup,
  FieldLabel,
  Flag,
  HEPHAESTUS_THEMES,
  IconAlertCircle,
  IconArrowLeft,
  IconArrowRight,
  IconCheck,
  IconChevronDown,
  IconDeviceMobile,
  IconFingerprint,
  IconKey,
  IconMail,
  IconMoon,
  IconMoonStars,
  IconShieldCheck,
  IconSun,
  Input,
  InputCode,
  InputCodeGroup,
  InputCodeSeparator,
  InputCodeSlot,
  LOCALE_GROUPS,
  PasswordInput,
  PasswordStrength,
  Spinner,
  Tabs,
  TabsList,
  TabsTrigger,
  cn,
  getLocaleFlagCode,
  normalizeLocaleCode,
  useHephaestusI18n,
  useTheme,
} from "@NamelessLiberty/hephaestus"
import { createEleuthiaTreaty, extractTreatyErrorMessage } from "@NamelessLiberty/eleuthia-lib/react"
import { DEFAULT_API_BASE_URL, DEFAULT_HOME_HREF, DEFAULT_LOGIN_HREF, DEFAULT_REGISTER_HREF, PASSWORD_RULE_COUNT } from "../../constants"
import { arrayBufferToBase64Url, base64UrlToUint8Array } from "./auth-helpers"
import { AuthMediaPanel } from "./auth-media-panel"
import { evaluatePassword } from "./password-rules"

export interface AuthSessionUser {
  id: string
  username: string
  email: string | null
  totpEnabled: boolean
  emailMfaEnabled: boolean
}

export interface AuthTokenResult {
  accessToken: string
  refreshToken?: string
  expiresAt: string
  user: AuthSessionUser
}

interface QuickConnectSession {
  code: string
  secret: string
  expiresAt: string
}

type AuthTab = "login" | "register"
type LoginStep = "identifier" | "password" | "mfa" | "quick-connect"
type RegisterStep = "account" | "security"
type SlideDirection = "forward" | "back"
type MfaMethod = "totp" | "email" | "passkey" | "backup"
type ErrorField = "loginUsername" | "loginPassword" | "mfaCode" | "regUsername" | "regEmail" | "regPassword" | "general"

interface FieldErrorState {
  field: ErrorField
  message: string
  nonce: number
}

const QC_POLL_INTERVAL_MS = 5000
const MS_PER_SECOND = 1000
const SECONDS_PER_MINUTE = 60
const QC_HALF_LEN = 4
const QC_CODE_LEN = 8
const TIME_PAD_LEN = 2

const MFA_METHOD_META: Record<MfaMethod, { label: string; description: string; placeholder: string; icon: React.ComponentType<{ className?: string }> }> = {
  totp: {
    label: "Authenticator app",
    description: "6-digit code from your authenticator",
    placeholder: "123456",
    icon: IconShieldCheck,
  },
  email: {
    label: "Email code",
    description: "Send a one-time code to your email",
    placeholder: "123456",
    icon: IconMail,
  },
  passkey: {
    label: "Passkey",
    description: "Verify with your registered passkey",
    placeholder: "",
    icon: IconFingerprint,
  },
  backup: {
    label: "Backup code",
    description: "Use one of your saved recovery codes",
    placeholder: "XXXX-XXXX",
    icon: IconKey,
  },
}

export interface AuthShellProps {
  initialTab?: AuthTab
  apiBaseUrl?: string
  redirectTo?: string
  loginHref?: string
  registerHref?: string
  showTabSwitch?: boolean
  syncUrl?: boolean
  loginTitle?: string
  loginDescription?: string
  registerTitle?: string
  registerDescription?: string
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

function serializeAssertionCredential(credential: PublicKeyCredential): Record<string, unknown> {
  const maybeToJSON = (credential as unknown as { toJSON?: () => Record<string, unknown> }).toJSON
  if (typeof maybeToJSON === "function") {
    return maybeToJSON.call(credential)
  }
  const resp = credential.response as AuthenticatorAssertionResponse
  return {
    id: credential.id,
    rawId: arrayBufferToBase64Url(credential.rawId),
    type: credential.type,
    authenticatorAttachment: credential.authenticatorAttachment ?? undefined,
    response: {
      clientDataJSON: arrayBufferToBase64Url(resp.clientDataJSON),
      authenticatorData: arrayBufferToBase64Url(resp.authenticatorData),
      signature: arrayBufferToBase64Url(resp.signature),
      userHandle: resp.userHandle ? arrayBufferToBase64Url(resp.userHandle) : undefined,
    },
    clientExtensionResults: credential.getClientExtensionResults(),
  }
}

function InlineFieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null
  return (
    <p id={id} role="alert" className="gap-1.5 text-xs font-medium flex items-center text-destructive">
      <IconAlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  )
}

function ThemeIcon({ theme }: { theme: string }) {
  if (theme === "light") return <IconSun className="size-3.5" />
  if (theme === "amoled") return <IconMoonStars className="size-3.5" />
  return <IconMoon className="size-3.5" />
}

function AuthFooterControls() {
  const { locale: rawLocale, setLocale } = useHephaestusI18n()
  const { theme, setTheme } = useTheme()
  const currentLocale = normalizeLocaleCode(rawLocale)
  const currentFlagCode = getLocaleFlagCode(currentLocale)
  const currentGroup = LOCALE_GROUPS.find((g) => g.variants.some((v) => v.code === currentLocale)) ?? LOCALE_GROUPS[0]
  const currentTheme = theme ?? "amoled"

  return (
    <div className="gap-2 px-1 text-xs flex w-full max-w-[880px] flex-wrap items-center justify-between text-muted-foreground">
      <Dropdown>
        <DropdownTrigger variant="ghost" size="s" className="gap-2 text-xs font-medium text-muted-foreground hover:text-foreground">
          <Flag code={currentFlagCode} type="rectangle" size="xs" decorative />
          <span>{currentGroup?.nativeLabel ?? currentLocale}</span>
          <IconChevronDown className="size-3.5 opacity-70" />
        </DropdownTrigger>
        <DropdownContent side="top" align="start" offset={6} className="scrollbar max-h-72 min-w-48 scrollbar-thin overflow-y-auto">
          {LOCALE_GROUPS.map((group) => {
            const isGroupActive = group.variants.some((v) => v.code === currentLocale)
            if (group.variants.length > 1) {
              return (
                <DropdownSub key={group.id}>
                  <DropdownSubTrigger className={cn("text-xs justify-between", isGroupActive && "font-semibold text-primary")}>
                    <span className="min-w-0 gap-2 flex items-center">
                      <Flag code={group.flagCode} type="rectangle" size="xs" decorative />
                      <span className="truncate">{group.nativeLabel}</span>
                    </span>
                  </DropdownSubTrigger>
                  <DropdownSubContent className="min-w-44">
                    {group.variants.map((variant) => {
                      const isCurrent = variant.code === currentLocale
                      return (
                        <DropdownItem key={variant.code} onClick={() => setLocale(variant.code)} className={cn("text-xs justify-between", isCurrent && "font-semibold text-primary")}>
                          <span className="min-w-0 gap-2 flex items-center">
                            <Flag code={variant.flagCode} type="rectangle" size="xs" decorative />
                            <span className="truncate">{variant.label}</span>
                          </span>
                          {isCurrent ? <IconCheck className="size-3.5" /> : null}
                        </DropdownItem>
                      )
                    })}
                  </DropdownSubContent>
                </DropdownSub>
              )
            }
            const singleCode = group.defaultLocale
            const isCurrent = currentLocale === singleCode
            return (
              <DropdownItem key={group.id} onClick={() => setLocale(singleCode)} className={cn("text-xs justify-between", isCurrent && "font-semibold text-primary")}>
                <span className="min-w-0 gap-2 flex items-center">
                  <Flag code={group.flagCode} type="rectangle" size="xs" decorative />
                  <span className="truncate">{group.nativeLabel}</span>
                </span>
                {isCurrent ? <IconCheck className="size-3.5" /> : null}
              </DropdownItem>
            )
          })}
        </DropdownContent>
      </Dropdown>

      <Dropdown>
        <DropdownTrigger variant="ghost" size="s" className="gap-2 text-xs font-medium text-muted-foreground hover:text-foreground">
          <ThemeIcon theme={currentTheme} />
          <span className="capitalize">{currentTheme}</span>
          <IconChevronDown className="size-3.5 opacity-70" />
        </DropdownTrigger>
        <DropdownContent side="top" align="end" offset={6} className="min-w-40">
          {HEPHAESTUS_THEMES.map((tName: (typeof HEPHAESTUS_THEMES)[number]) => {
            const isCurrent = currentTheme === tName
            return (
              <DropdownItem key={tName} onClick={() => setTheme(tName)} className={cn("text-xs justify-between", isCurrent && "font-semibold text-primary")}>
                <span className="gap-2 flex items-center">
                  <ThemeIcon theme={tName} />
                  <span className="capitalize">{tName}</span>
                </span>
                {isCurrent ? <IconCheck className="size-3.5" /> : null}
              </DropdownItem>
            )
          })}
        </DropdownContent>
      </Dropdown>
    </div>
  )
}

function AccountChip({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  const initial = (label.trim()[0] ?? "U").toUpperCase()
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="pressable gap-2 py-1 ps-1 pe-3 text-xs font-medium inline-flex max-w-full items-center rounded-full border border-border bg-surface-high text-foreground transition-colors hover:bg-surface-highest disabled:pointer-events-none disabled:opacity-50"
    >
      <Avatar size="xs" className="size-5 rounded-full">
        <AvatarFallback className="font-bold text-[10px]">{initial}</AvatarFallback>
      </Avatar>
      <span className="max-w-52 truncate">{label}</span>
      <IconChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
    </button>
  )
}

function QuickConnectStep({ code, expiresAt, onBack, onRegenerate }: { code: string; expiresAt: string; onBack: () => void; onRegenerate: () => void }) {
  const [remainingSeconds, setRemainingSeconds] = React.useState(() => Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / MS_PER_SECOND)))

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
    <div className="gap-4 flex h-full flex-col justify-between">
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">On a signed-in device, open Security Settings and approve this link code:</p>

        <div className="py-5 text-2xl font-bold rounded-(--radius-md) border border-border bg-surface-high text-center font-mono tracking-[0.25em] tabular-nums">{formatQcCode(code)}</div>

        <div className="text-xs flex items-center justify-between text-muted-foreground">
          <div className="gap-2 flex items-center">
            <span className={cn("size-2 rounded-full", isExpired ? "bg-destructive" : "bg-positive")} />
            <span>{isExpired ? "Code expired" : "Waiting for device approval..."}</span>
          </div>
          {!isExpired ? <span className="font-mono tabular-nums">Expires in {formatRemainingTime(remainingSeconds)}</span> : null}
        </div>
      </div>

      <div className="gap-2 pt-2 flex items-center justify-between">
        <Button type="button" variant="ghost" onClick={onBack}>
          <IconArrowLeft className="rtl:rotate-180" />
          Back
        </Button>
        {isExpired ? (
          <Button type="button" variant="outline" onClick={onRegenerate}>
            New code
          </Button>
        ) : null}
      </div>
    </div>
  )
}

async function requestPasskeyAssertion(opts: { challenge: string; rpId: string; allowCredentials?: Array<{ id: string; type: PublicKeyCredentialType }> }): Promise<PublicKeyCredential | null> {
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

export function AuthShell({
  initialTab = "login",
  apiBaseUrl = DEFAULT_API_BASE_URL,
  redirectTo,
  loginHref = DEFAULT_LOGIN_HREF,
  registerHref = DEFAULT_REGISTER_HREF,
  showTabSwitch = true,
  syncUrl = true,
  loginTitle = "Sign in",
  loginDescription = "Use your Eleuthia account to continue.",
  registerTitle = "Create account",
  registerDescription = "Set up a new Eleuthia account in two quick steps.",
  onSuccess,
  onContinue,
  className,
}: AuthShellProps) {
  const api = React.useMemo(() => createEleuthiaTreaty(apiBaseUrl), [apiBaseUrl])
  const hiddenPasswordRef = React.useRef<HTMLInputElement | null>(null)

  const [tab, setTab] = React.useState<AuthTab>(initialTab)
  const [loginStep, setLoginStep] = React.useState<LoginStep>("identifier")
  const [registerStep, setRegisterStep] = React.useState<RegisterStep>("account")
  const [direction, setDirection] = React.useState<SlideDirection>("forward")
  const [animKey, setAnimKey] = React.useState(0)

  const [loginUsername, setLoginUsername] = React.useState("")
  const [loginPassword, setLoginPassword] = React.useState("")
  const [mfaCode, setMfaCode] = React.useState("")
  const [mfaTicket, setMfaTicket] = React.useState<string | null>(null)
  const [availableMfaMethods, setAvailableMfaMethods] = React.useState<MfaMethod[]>([])
  const [selectedMfaMethod, setSelectedMfaMethod] = React.useState<MfaMethod | null>(null)
  const [emailMfaSent, setEmailMfaSent] = React.useState(false)
  const [isSendingEmailMfa, setIsSendingEmailMfa] = React.useState(false)

  const [regUsername, setRegUsername] = React.useState("")
  const [regEmail, setRegEmail] = React.useState("")
  const [regPassword, setRegPassword] = React.useState("")

  const [loginPasswordRevealed, setLoginPasswordRevealed] = React.useState(false)
  const [regPasswordRevealed, setRegPasswordRevealed] = React.useState(false)
  const [isPasskeyActive, setIsPasskeyActive] = React.useState(false)

  const [fieldError, setFieldError] = React.useState<FieldErrorState | null>(null)
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [existingUser, setExistingUser] = React.useState<AuthSessionUser | null>(null)
  const [qcSession, setQcSession] = React.useState<QuickConnectSession | null>(null)

  const passwordEval = React.useMemo(() => evaluatePassword(regPassword), [regPassword])

  const triggerError = React.useCallback((field: ErrorField, message: string) => {
    setFieldError((prev) => ({ field, message, nonce: (prev?.nonce ?? 0) + 1 }))
  }, [])

  const clearFieldError = React.useCallback((field?: ErrorField) => {
    setFieldError((prev) => {
      if (!prev) return null
      if (!field || prev.field === field || prev.field === "general") return null
      return prev
    })
  }, [])

  const errorFor = (field: ErrorField) => (fieldError?.field === field ? fieldError.message : undefined)
  const shakeKeyFor = (field: ErrorField) => (fieldError?.field === field ? `shake-${fieldError.nonce}` : "idle")
  const shakeClassFor = (field: ErrorField) => (fieldError?.field === field ? "auth-shake" : undefined)

  const transition = React.useCallback((dir: SlideDirection, clearErr = true) => {
    setDirection(dir)
    setAnimKey((k) => k + 1)
    if (clearErr) setFieldError(null)
  }, [])

  const switchTab = React.useCallback(
    (next: string) => {
      const nextTab: AuthTab = next === "register" ? "register" : "login"
      if (nextTab === tab) return
      setTab(nextTab)
      setLoginStep("identifier")
      setRegisterStep("account")
      setQcSession(null)
      setAvailableMfaMethods([])
      setSelectedMfaMethod(null)
      setMfaTicket(null)
      setEmailMfaSent(false)
      setMfaCode("")
      transition(nextTab === "register" ? "forward" : "back")
      if (syncUrl && typeof window !== "undefined") {
        const target = nextTab === "register" ? registerHref : loginHref
        const qs = window.location.search
        window.history.replaceState(null, "", `${target}${qs}`)
      }
    },
    [loginHref, registerHref, syncUrl, tab, transition]
  )

  const goLoginStep = React.useCallback(
    (step: LoginStep, dir: SlideDirection, clearErr = true) => {
      setLoginStep(step)
      transition(dir, clearErr)
    },
    [transition]
  )

  const goRegisterStep = React.useCallback(
    (step: RegisterStep, dir: SlideDirection, clearErr = true) => {
      setRegisterStep(step)
      transition(dir, clearErr)
    },
    [transition]
  )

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
    const loadSession = async () => {
      try {
        let { data, error } = await api.auth.me.get()
        if (error?.status === 401) {
          const refreshed = await api.auth.refresh.post({})
          if (!refreshed.error) {
            const retry = await api.auth.me.get()
            data = retry.data
            error = retry.error
          }
        }
        if (active && !error && data?.user) setExistingUser(data.user)
      } catch {
        // Ignore offline errors
      }
    }
    void loadSession()
    return () => {
      active = false
    }
  }, [api])

  React.useEffect(() => {
    if (!qcSession || loginStep !== "quick-connect") return
    const timer = setInterval(async () => {
      if (new Date(qcSession.expiresAt).getTime() <= Date.now()) return
      try {
        const { data, error } = await api.auth["quick-connect"].poll.post({ secret: qcSession.secret })
        if (!error && data?.status === "approved") {
          setQcSession(null)
          completeAuth({
            accessToken: data.accessToken,
            refreshToken: data.refreshToken,
            expiresAt: data.expiresAt,
            user: data.user,
          })
        }
      } catch {
        // Retry on next poll
      }
    }, QC_POLL_INTERVAL_MS)
    return () => clearInterval(timer)
  }, [api, completeAuth, loginStep, qcSession])

  async function submitLogin(opts?: { passwordOverride?: string; fromAutofill?: boolean }) {
    const pwd = opts?.passwordOverride ?? loginPassword
    setFieldError(null)
    setIsSubmitting(true)
    try {
      if (loginStep === "mfa") {
        if (!mfaTicket) {
          triggerError("mfaCode", "Verification session expired. Please sign in again.")
          goLoginStep("password", "back", false)
          return
        }
        const trimmedCode = mfaCode.trim()
        const mfaRes =
          selectedMfaMethod === "backup"
            ? await api.auth.mfa.backup.post({ mfaTicket, code: trimmedCode })
            : selectedMfaMethod === "email"
              ? await api.auth.mfa.email.verify.post({ mfaTicket, code: trimmedCode })
              : await api.auth.mfa.totp.post({ mfaTicket, code: trimmedCode })

        if (mfaRes.error) {
          triggerError("mfaCode", extractTreatyErrorMessage(mfaRes.error, "Invalid verification code"))
          return
        }
        if (mfaRes.data && "accessToken" in mfaRes.data) {
          setMfaTicket(null)
          completeAuth({
            accessToken: mfaRes.data.accessToken,
            refreshToken: mfaRes.data.refreshToken,
            expiresAt: mfaRes.data.expiresAt,
            user: mfaRes.data.user,
          })
        }
        return
      }

      const { data, error: treatyError } = await api.auth.login.post({
        identifier: loginUsername.trim(),
        password: pwd,
      })
      if (treatyError) {
        const message = extractTreatyErrorMessage(treatyError, "Login failed")
        if (opts?.fromAutofill) {
          setLoginPassword(pwd)
          triggerError("loginPassword", message)
          goLoginStep("password", "forward", false)
          return
        }
        triggerError("loginPassword", message)
        return
      }
      if (data && "status" in data && data.status === "mfa_required") {
        const methods: MfaMethod[] = data.methods && data.methods.length > 0 ? data.methods : ["totp"]
        setMfaTicket(data.mfaTicket)
        setAvailableMfaMethods(methods)
        setSelectedMfaMethod(methods.length === 1 ? methods[0]! : null)
        setEmailMfaSent(false)
        setMfaCode("")
        setLoginPassword(pwd)
        goLoginStep("mfa", "forward")
        return
      }
      if (data && "accessToken" in data && data.accessToken && data.expiresAt && data.user) {
        completeAuth({
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
          expiresAt: data.expiresAt,
          user: data.user,
        })
      }
    } catch {
      triggerError(loginStep === "mfa" ? "mfaCode" : "loginPassword", "Network error while signing in")
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleSendEmailMfa() {
    if (!mfaTicket) {
      triggerError("general", "Verification session expired. Please sign in again.")
      return
    }
    setFieldError(null)
    setIsSendingEmailMfa(true)
    try {
      const { error } = await api.auth.mfa.email.send.post({ mfaTicket })
      if (error) {
        triggerError("general", extractTreatyErrorMessage(error, "Failed to send email code"))
        return
      }
      setEmailMfaSent(true)
    } catch {
      triggerError("general", "Network error sending email code")
    } finally {
      setIsSendingEmailMfa(false)
    }
  }

  async function handleCheckRegisterAvailability() {
    setFieldError(null)
    if (!regUsername.trim()) {
      triggerError("regUsername", "Enter a username")
      return
    }
    if (!regEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(regEmail.trim())) {
      triggerError("regEmail", "Enter a valid email address")
      return
    }
    setIsSubmitting(true)
    try {
      const { data, error } = await api.auth["check-availability"].post({
        username: regUsername.trim(),
        email: regEmail.trim(),
      })
      if (error) {
        if (Number(error.status) === 429) {
          triggerError("regUsername", "Too many requests. Please wait a moment and try again.")
          return
        }
        goRegisterStep("security", "forward")
        return
      }
      if (data?.usernameTaken) {
        triggerError("regUsername", "Username already taken")
        return
      }
      if (data?.emailTaken) {
        triggerError("regEmail", "Email already registered")
        return
      }
      goRegisterStep("security", "forward")
    } catch {
      goRegisterStep("security", "forward")
    } finally {
      setIsSubmitting(false)
    }
  }

  async function submitRegister() {
    setFieldError(null)
    if (!passwordEval.isValid) {
      triggerError("regPassword", "Password does not meet all requirements")
      return
    }
    setIsSubmitting(true)
    try {
      const { data, error: treatyError } = await api.auth.register.post({
        username: regUsername.trim(),
        email: regEmail.trim(),
        password: regPassword,
      })
      if (treatyError) {
        const message = extractTreatyErrorMessage(treatyError, "Registration failed")
        const lower = message.toLowerCase()
        if (lower.includes("email")) {
          triggerError("regEmail", message)
          goRegisterStep("account", "back", false)
          return
        }
        if (lower.includes("username")) {
          triggerError("regUsername", message)
          goRegisterStep("account", "back", false)
          return
        }
        triggerError("regPassword", message)
        return
      }
      if (data?.accessToken && data.expiresAt && data.user) {
        completeAuth({
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
          expiresAt: data.expiresAt,
          user: data.user,
        })
      }
    } catch {
      triggerError("regPassword", "Network error while creating account")
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handlePasskeyLogin(opts?: { fromMfa?: boolean }) {
    const errorField: ErrorField = opts?.fromMfa ? "mfaCode" : "general"
    if (typeof window === "undefined" || !("PublicKeyCredential" in window)) {
      triggerError(errorField, "Passkeys are not supported in this browser")
      return
    }
    if (opts?.fromMfa && !mfaTicket) {
      triggerError(errorField, "Verification session expired. Please sign in again.")
      return
    }
    setFieldError(null)
    setIsSubmitting(true)
    setIsPasskeyActive(true)
    try {
      const optRes = opts?.fromMfa
        ? await api.auth.mfa.passkey.options.post({ mfaTicket: mfaTicket! })
        : await api.auth.passkey.options.post(loginUsername.trim() ? { identifier: loginUsername.trim() } : {})

      if (optRes.error || !optRes.data) {
        triggerError(errorField, extractTreatyErrorMessage(optRes.error, "Failed to start passkey authentication"))
        return
      }
      const rawOptions = optRes.data.options as {
        challenge: string
        rpId?: string
        allowCredentials?: Array<{ id: string; type?: string }>
      }
      const credential = await requestPasskeyAssertion({
        challenge: rawOptions.challenge,
        rpId: rawOptions.rpId || window.location.hostname,
        allowCredentials: rawOptions.allowCredentials?.map((c) => ({
          id: c.id,
          type: (c.type ?? "public-key") as PublicKeyCredentialType,
        })),
      })
      if (!credential) {
        triggerError(errorField, "Passkey authentication was cancelled")
        return
      }
      const serialized = serializeAssertionCredential(credential)
      const verifyRes = opts?.fromMfa
        ? await api.auth.mfa.passkey.verify.post({
            mfaTicket: mfaTicket!,
            challengeId: optRes.data.challengeId,
            response: serialized,
          })
        : await api.auth.passkey.verify.post({
            challengeId: optRes.data.challengeId,
            response: serialized,
          })

      if (verifyRes.error || !verifyRes.data) {
        triggerError(errorField, extractTreatyErrorMessage(verifyRes.error, "Passkey verification failed"))
        return
      }
      if (verifyRes.data.accessToken && verifyRes.data.expiresAt && verifyRes.data.user) {
        setMfaTicket(null)
        completeAuth({
          accessToken: verifyRes.data.accessToken,
          refreshToken: verifyRes.data.refreshToken,
          expiresAt: verifyRes.data.expiresAt,
          user: verifyRes.data.user,
        })
      }
    } catch {
      triggerError(errorField, "Passkey authentication failed or was cancelled")
    } finally {
      setIsSubmitting(false)
      setIsPasskeyActive(false)
    }
  }

  async function handleQuickConnect() {
    setFieldError(null)
    try {
      const { data, error: qcError } = await api.auth["quick-connect"].init.post()
      if (qcError || !data) {
        triggerError("general", extractTreatyErrorMessage(qcError, "Failed to initialize Quick Connect"))
        return
      }
      setQcSession({ code: data.code, secret: data.secret, expiresAt: data.expiresAt })
      goLoginStep("quick-connect", "forward")
    } catch {
      triggerError("general", "Network error starting Quick Connect")
    }
  }

  const activeHeading =
    tab === "register"
      ? registerStep === "account"
        ? registerTitle
        : "Secure your account"
      : loginStep === "quick-connect"
        ? "Quick Connect"
        : loginStep === "password"
          ? "Enter password"
          : loginStep === "mfa"
            ? selectedMfaMethod
              ? MFA_METHOD_META[selectedMfaMethod].label
              : "Two-step verification"
            : existingUser
              ? `Welcome back, ${existingUser.username}`
              : loginTitle

  const activeSubtitle =
    tab === "register"
      ? registerStep === "account"
        ? registerDescription
        : "Choose a strong password to protect your account."
      : loginStep === "quick-connect"
        ? "Approve this device from a signed-in session."
        : loginStep === "password"
          ? "Verify it's you to continue."
          : loginStep === "mfa"
            ? selectedMfaMethod
              ? MFA_METHOD_META[selectedMfaMethod].description
              : "Choose how you want to verify your identity."
            : existingUser
              ? "Continue with your active session or switch accounts."
              : loginDescription

  const stepClass = direction === "forward" ? "auth-step-forward" : "auth-step-back"
  const activeStepCount = tab === "login" ? (loginStep === "mfa" ? 3 : 2) : 2
  const activeStepIndex = tab === "login" ? (loginStep === "identifier" ? 0 : loginStep === "password" ? 1 : 2) : registerStep === "account" ? 0 : 1

  const generalError = errorFor("general")

  return (
    <div className={cn("gap-3 flex w-full max-w-[880px] flex-col items-center", className)}>
      <Card className="p-0 md:h-[552px] md:grid-cols-2 grid h-[580px] w-full max-w-[880px] overflow-hidden">
        <div className="min-h-0 p-7 sm:p-8 relative flex h-full flex-col">
          {/* Pinned Header + Pill Tabs */}
          <div className="space-y-4 shrink-0">
            {showTabSwitch ? (
              <Tabs value={tab} onValueChange={switchTab}>
                <TabsList variant="pill" className="grid w-full grid-cols-2">
                  <TabsTrigger value="login">Sign in</TabsTrigger>
                  <TabsTrigger value="register">Create account</TabsTrigger>
                </TabsList>
              </Tabs>
            ) : null}

            <div className="space-y-1">
              <div className="gap-3 flex items-center justify-between">
                <h1 className="text-2xl font-semibold tracking-tight truncate">{activeHeading}</h1>
                {tab === "login" && loginStep === "quick-connect" ? null : (
                  <div className="gap-1.5 flex shrink-0 items-center" aria-label={`Step ${activeStepIndex + 1} of ${activeStepCount}`}>
                    {Array.from({ length: activeStepCount }, (_, i) => (
                      <span key={i} className={cn("h-1.5 rounded-full transition-all duration-200", i === activeStepIndex ? "w-5 bg-primary" : "w-1.5 bg-border-strong")} />
                    ))}
                  </div>
                )}
              </div>
              <p className="text-sm truncate text-muted-foreground">{activeSubtitle}</p>
            </div>
          </div>

          {/* Fixed-Height Animated Step Viewport */}
          <div className="mt-5 min-h-0 relative flex-1 overflow-hidden">
            <div key={`${tab}-${loginStep}-${registerStep}-${selectedMfaMethod ?? "pick"}-${animKey}`} className={cn("h-full", stepClass)}>
              {tab === "login" ? (
                loginStep === "quick-connect" && qcSession ? (
                  <QuickConnectStep code={qcSession.code} expiresAt={qcSession.expiresAt} onBack={() => goLoginStep("identifier", "back")} onRegenerate={() => void handleQuickConnect()} />
                ) : loginStep === "identifier" ? (
                  <form
                    noValidate
                    className="gap-4 flex h-full flex-col"
                    onSubmit={(e) => {
                      e.preventDefault()
                      if (existingUser && !loginUsername.trim()) {
                        if (onContinue) onContinue(existingUser)
                        else window.location.assign(redirectTo ?? DEFAULT_HOME_HREF)
                        return
                      }
                      if (!loginUsername.trim()) {
                        triggerError("loginUsername", "Enter your email or username")
                        return
                      }
                      const autofilled = hiddenPasswordRef.current?.value || loginPassword
                      if (autofilled) {
                        void submitLogin({ passwordOverride: autofilled, fromAutofill: true })
                        return
                      }
                      goLoginStep("password", "forward")
                    }}
                  >
                    <FieldGroup className="gap-3">
                      <Field>
                        <FieldLabel htmlFor="eleuthia-login-username">Email or Username</FieldLabel>
                        <InlineFieldError id="eleuthia-login-username-error" message={errorFor("loginUsername")} />
                        <div key={shakeKeyFor("loginUsername")} className={shakeClassFor("loginUsername")}>
                          <Input
                            id="eleuthia-login-username"
                            name="username"
                            placeholder="eileithyia@example.com or Eileithyia"
                            autoComplete="username"
                            autoFocus
                            invalid={Boolean(errorFor("loginUsername"))}
                            aria-describedby={errorFor("loginUsername") ? "eleuthia-login-username-error" : undefined}
                            value={loginUsername}
                            onChange={(e) => {
                              setLoginUsername(e.target.value)
                              clearFieldError("loginUsername")
                            }}
                            disabled={isSubmitting}
                          />
                        </div>
                      </Field>

                      {/* Hidden password input so password managers can autofill immediately and skip Step 2 */}
                      <input
                        ref={hiddenPasswordRef}
                        type="password"
                        name="password"
                        autoComplete="current-password"
                        tabIndex={-1}
                        aria-hidden="true"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        className="sr-only"
                      />
                    </FieldGroup>

                    <Button type="submit" className="w-full" disabled={isSubmitting}>
                      {isSubmitting ? <Spinner /> : null}
                      {existingUser && !loginUsername.trim() ? "Continue" : isSubmitting ? "Signing in..." : "Next"}
                      {isSubmitting ? null : <IconArrowRight className="rtl:rotate-180" />}
                    </Button>

                    <div className="space-y-2 pt-2">
                      <p className="text-xs font-medium text-muted-foreground">Or continue with</p>
                      <div className="gap-2.5 grid grid-cols-2">
                        <Button type="button" variant="outline" disabled={isSubmitting} onClick={() => void handlePasskeyLogin()}>
                          <IconFingerprint />
                          Passkey
                        </Button>
                        <Button type="button" variant="outline" disabled={isSubmitting} onClick={() => void handleQuickConnect()}>
                          <IconDeviceMobile />
                          Quick Connect
                        </Button>
                      </div>
                      <InlineFieldError id="eleuthia-login-general-error" message={generalError} />
                    </div>
                  </form>
                ) : loginStep === "password" ? (
                  <form
                    noValidate
                    className="gap-4 flex h-full flex-col justify-between"
                    onSubmit={(e) => {
                      e.preventDefault()
                      if (!loginPassword) {
                        triggerError("loginPassword", "Enter your password")
                        return
                      }
                      void submitLogin()
                    }}
                  >
                    <div className="space-y-4">
                      <div>
                        <AccountChip label={loginUsername} onClick={() => goLoginStep("identifier", "back")} disabled={isSubmitting} />
                      </div>

                      <FieldGroup className="gap-3.5">
                        <Field>
                          <FieldLabel htmlFor="eleuthia-login-password">Password</FieldLabel>
                          <InlineFieldError id="eleuthia-login-password-error" message={errorFor("loginPassword")} />
                          <div key={shakeKeyFor("loginPassword")} className={shakeClassFor("loginPassword")}>
                            <PasswordInput
                              id="eleuthia-login-password"
                              name="password"
                              maskStyle="pixel"
                              placeholder="Enter your password"
                              autoComplete="current-password"
                              autoFocus
                              invalid={Boolean(errorFor("loginPassword"))}
                              aria-describedby={errorFor("loginPassword") ? "eleuthia-login-password-error" : undefined}
                              value={loginPassword}
                              revealed={loginPasswordRevealed}
                              onRevealedChange={setLoginPasswordRevealed}
                              onChange={(e) => {
                                setLoginPassword(e.target.value)
                                clearFieldError("loginPassword")
                              }}
                              disabled={isSubmitting}
                            />
                          </div>
                        </Field>
                      </FieldGroup>
                    </div>

                    <div className="gap-2 pt-2 flex items-center justify-between">
                      <Button type="button" variant="ghost" onClick={() => goLoginStep("identifier", "back")} disabled={isSubmitting}>
                        <IconArrowLeft className="rtl:rotate-180" />
                        Back
                      </Button>
                      <Button type="submit" disabled={isSubmitting}>
                        {isSubmitting ? <Spinner /> : null}
                        {isSubmitting ? "Signing in..." : "Sign in"}
                        {isSubmitting ? null : <IconArrowRight className="rtl:rotate-180" />}
                      </Button>
                    </div>
                  </form>
                ) : !selectedMfaMethod ? (
                  <div className="gap-4 flex h-full flex-col justify-between">
                    <div className="space-y-3">
                      <div>
                        <AccountChip label={loginUsername} onClick={() => goLoginStep("password", "back")} disabled={isSubmitting} />
                      </div>

                      <div className="gap-2 flex flex-col">
                        {availableMfaMethods.map((method) => {
                          const meta = MFA_METHOD_META[method]
                          const Icon = meta.icon
                          return (
                            <button
                              key={method}
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => {
                                if (method === "passkey") {
                                  void handlePasskeyLogin({ fromMfa: true })
                                  return
                                }
                                setSelectedMfaMethod(method)
                                setMfaCode("")
                                setEmailMfaSent(false)
                                transition("forward")
                              }}
                              className="pressable gap-3 px-3.5 py-2.5 flex w-full items-center rounded-(--radius-md) border border-border bg-surface-high text-start transition-colors hover:border-primary/50 hover:bg-surface-highest disabled:pointer-events-none disabled:opacity-50"
                            >
                              <span className="size-9 flex shrink-0 items-center justify-center rounded-(--radius-sm) bg-primary-container text-primary">
                                <Icon className="size-4" />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="text-sm font-medium block truncate text-foreground">{meta.label}</span>
                                <span className="text-xs block truncate text-muted-foreground">{meta.description}</span>
                              </span>
                              <IconArrowRight className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" />
                            </button>
                          )
                        })}
                      </div>
                      <InlineFieldError id="eleuthia-mfa-picker-error" message={errorFor("mfaCode")} />
                    </div>

                    <div className="pt-2 flex items-center justify-start">
                      <Button type="button" variant="ghost" onClick={() => goLoginStep("password", "back")}>
                        <IconArrowLeft className="rtl:rotate-180" />
                        Back
                      </Button>
                    </div>
                  </div>
                ) : (
                  <form
                    noValidate
                    className="gap-4 flex h-full flex-col justify-between"
                    onSubmit={(e) => {
                      e.preventDefault()
                      if (selectedMfaMethod === "passkey") {
                        void handlePasskeyLogin({ fromMfa: true })
                        return
                      }
                      if (!mfaCode.trim()) {
                        triggerError("mfaCode", "Enter your verification code")
                        return
                      }
                      void submitLogin()
                    }}
                  >
                    <div className="space-y-4">
                      <div className="gap-2 flex flex-wrap items-center justify-between">
                        <AccountChip label={loginUsername} onClick={() => goLoginStep("password", "back")} disabled={isSubmitting} />
                        {availableMfaMethods.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedMfaMethod(null)
                              setMfaCode("")
                              transition("back")
                            }}
                            className="text-xs font-medium cursor-pointer text-primary hover:underline"
                          >
                            Use another method
                          </button>
                        ) : null}
                      </div>

                      {selectedMfaMethod === "passkey" ? (
                        <div className="space-y-3 p-4 rounded-(--radius-md) border border-border bg-surface-high">
                          <p className="text-sm text-muted-foreground">Use your registered passkey or security key to finish signing in.</p>
                          <InlineFieldError id="eleuthia-login-mfa-error" message={errorFor("mfaCode")} />
                          <Button type="button" className="w-full" disabled={isSubmitting} onClick={() => void handlePasskeyLogin({ fromMfa: true })}>
                            {isSubmitting ? <Spinner /> : <IconFingerprint className="size-4" />}
                            {isSubmitting ? "Waiting for passkey..." : "Verify with Passkey"}
                          </Button>
                        </div>
                      ) : selectedMfaMethod === "email" && !emailMfaSent ? (
                        <div className="space-y-3 p-4 rounded-(--radius-md) border border-border bg-surface-high">
                          <p className="text-sm text-muted-foreground">We&apos;ll send a 6-digit verification code to your registered email address.</p>
                          <InlineFieldError id="eleuthia-mfa-send-error" message={generalError} />
                          <Button type="button" className="w-full" disabled={isSendingEmailMfa} onClick={() => void handleSendEmailMfa()}>
                            {isSendingEmailMfa ? <Spinner /> : <IconMail className="size-4" />}
                            {isSendingEmailMfa ? "Sending..." : "Send code"}
                          </Button>
                        </div>
                      ) : (
                        <FieldGroup className="gap-3">
                          <Field>
                            <FieldLabel htmlFor="eleuthia-login-mfa">{selectedMfaMethod === "backup" ? "Recovery code" : "Verification code"}</FieldLabel>
                            <InlineFieldError id="eleuthia-login-mfa-error" message={errorFor("mfaCode")} />
                            <div key={shakeKeyFor("mfaCode")} className={shakeClassFor("mfaCode")}>
                              {selectedMfaMethod === "backup" ? (
                                <InputCode
                                  id="eleuthia-login-mfa"
                                  name="mfaCode"
                                  maxLength={8}
                                  size="s"
                                  uppercase
                                  pattern={/^[A-Za-z0-9]$/}
                                  autoComplete="one-time-code"
                                  autoFocus
                                  invalid={Boolean(errorFor("mfaCode"))}
                                  aria-describedby={errorFor("mfaCode") ? "eleuthia-login-mfa-error" : undefined}
                                  value={mfaCode}
                                  onChange={(val) => {
                                    setMfaCode(val)
                                    clearFieldError("mfaCode")
                                  }}
                                  disabled={isSubmitting}
                                >
                                  <InputCodeGroup>
                                    <InputCodeSlot index={0} />
                                    <InputCodeSlot index={1} />
                                    <InputCodeSlot index={2} />
                                    <InputCodeSlot index={3} />
                                  </InputCodeGroup>
                                  <InputCodeSeparator />
                                  <InputCodeGroup>
                                    <InputCodeSlot index={4} />
                                    <InputCodeSlot index={5} />
                                    <InputCodeSlot index={6} />
                                    <InputCodeSlot index={7} />
                                  </InputCodeGroup>
                                </InputCode>
                              ) : (
                                <InputCode
                                  id="eleuthia-login-mfa"
                                  name="mfaCode"
                                  maxLength={6}
                                  size="l"
                                  inputMode="numeric"
                                  pattern={/^[0-9]$/}
                                  autoComplete="one-time-code"
                                  autoFocus
                                  invalid={Boolean(errorFor("mfaCode"))}
                                  aria-describedby={errorFor("mfaCode") ? "eleuthia-login-mfa-error" : undefined}
                                  value={mfaCode}
                                  onChange={(val) => {
                                    setMfaCode(val)
                                    clearFieldError("mfaCode")
                                  }}
                                  disabled={isSubmitting}
                                >
                                  <InputCodeGroup>
                                    <InputCodeSlot index={0} />
                                    <InputCodeSlot index={1} />
                                    <InputCodeSlot index={2} />
                                  </InputCodeGroup>
                                  <InputCodeSeparator />
                                  <InputCodeGroup>
                                    <InputCodeSlot index={3} />
                                    <InputCodeSlot index={4} />
                                    <InputCodeSlot index={5} />
                                  </InputCodeGroup>
                                </InputCode>
                              )}
                            </div>
                          </Field>
                          {selectedMfaMethod === "email" ? (
                            <div className="text-xs flex items-center justify-between text-muted-foreground">
                              <span>Code sent to your email.</span>
                              <button type="button" disabled={isSendingEmailMfa} onClick={() => void handleSendEmailMfa()} className="font-medium cursor-pointer text-primary hover:underline disabled:opacity-50">
                                {isSendingEmailMfa ? "Sending..." : "Resend"}
                              </button>
                            </div>
                          ) : null}
                        </FieldGroup>
                      )}
                    </div>

                    <div className="gap-2 pt-2 flex items-center justify-between">
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => {
                          if (availableMfaMethods.length > 1) {
                            setSelectedMfaMethod(null)
                            setMfaCode("")
                            transition("back")
                          } else {
                            goLoginStep("password", "back")
                          }
                        }}
                        disabled={isSubmitting}
                      >
                        <IconArrowLeft className="rtl:rotate-180" />
                        Back
                      </Button>
                      {selectedMfaMethod === "passkey" ? null : (
                        <Button type="submit" disabled={isSubmitting || (selectedMfaMethod === "email" && !emailMfaSent)}>
                          {isSubmitting ? <Spinner /> : null}
                          {isSubmitting ? "Verifying..." : "Verify"}
                          {isSubmitting ? null : <IconArrowRight className="rtl:rotate-180" />}
                        </Button>
                      )}
                    </div>
                  </form>
                )
              ) : registerStep === "account" ? (
                <form
                  noValidate
                  className="gap-4 flex h-full flex-col"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void handleCheckRegisterAvailability()
                  }}
                >
                  <FieldGroup className="gap-3.5">
                    <Field>
                      <FieldLabel htmlFor="eleuthia-register-username">Username</FieldLabel>
                      <InlineFieldError id="eleuthia-register-username-error" message={errorFor("regUsername")} />
                      <div key={shakeKeyFor("regUsername")} className={shakeClassFor("regUsername")}>
                        <Input
                          id="eleuthia-register-username"
                          name="username"
                          placeholder="Eileithyia"
                          autoComplete="username"
                          autoFocus
                          invalid={Boolean(errorFor("regUsername"))}
                          aria-describedby={errorFor("regUsername") ? "eleuthia-register-username-error" : undefined}
                          value={regUsername}
                          onChange={(e) => {
                            setRegUsername(e.target.value)
                            clearFieldError("regUsername")
                          }}
                          disabled={isSubmitting}
                        />
                      </div>
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="eleuthia-register-email">Email</FieldLabel>
                      <InlineFieldError id="eleuthia-register-email-error" message={errorFor("regEmail")} />
                      <div key={shakeKeyFor("regEmail")} className={shakeClassFor("regEmail")}>
                        <Input
                          id="eleuthia-register-email"
                          name="email"
                          type="email"
                          placeholder="eileithyia@example.com"
                          autoComplete="email"
                          invalid={Boolean(errorFor("regEmail"))}
                          aria-describedby={errorFor("regEmail") ? "eleuthia-register-email-error" : undefined}
                          value={regEmail}
                          onChange={(e) => {
                            setRegEmail(e.target.value)
                            clearFieldError("regEmail")
                          }}
                          disabled={isSubmitting}
                        />
                      </div>
                    </Field>
                  </FieldGroup>

                  <Button type="submit" className="mt-1 w-full" disabled={isSubmitting}>
                    {isSubmitting ? <Spinner /> : null}
                    {isSubmitting ? "Checking..." : "Next"}
                    {isSubmitting ? null : <IconArrowRight className="rtl:rotate-180" />}
                  </Button>
                </form>
              ) : (
                <form
                  noValidate
                  className="gap-3 flex h-full flex-col justify-between"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void submitRegister()
                  }}
                >
                  <div className="space-y-2.5">
                    <div>
                      <AccountChip label={`${regUsername} · ${regEmail}`} onClick={() => goRegisterStep("account", "back")} disabled={isSubmitting} />
                    </div>

                    <FieldGroup className="gap-2.5">
                      <Field>
                        <FieldLabel htmlFor="eleuthia-register-password">Password</FieldLabel>
                        <InlineFieldError id="eleuthia-register-password-error" message={errorFor("regPassword")} />
                        <div key={shakeKeyFor("regPassword")} className={shakeClassFor("regPassword")}>
                          <PasswordInput
                            id="eleuthia-register-password"
                            name="password"
                            maskStyle="pixel"
                            placeholder="Create a strong password"
                            autoComplete="new-password"
                            autoFocus
                            invalid={Boolean(errorFor("regPassword"))}
                            aria-describedby={errorFor("regPassword") ? "eleuthia-register-password-error" : undefined}
                            value={regPassword}
                            revealed={regPasswordRevealed}
                            onRevealedChange={setRegPasswordRevealed}
                            onChange={(e) => {
                              setRegPassword(e.target.value)
                              clearFieldError("regPassword")
                            }}
                            disabled={isSubmitting}
                          />
                        </div>
                      </Field>

                      <PasswordStrength strengthLabel={passwordEval.strengthLabel} score={passwordEval.score} maxScore={PASSWORD_RULE_COUNT} rules={passwordEval.rules} />
                    </FieldGroup>
                  </div>

                  <div className="gap-2 pt-1 flex items-center justify-between">
                    <Button type="button" variant="ghost" onClick={() => goRegisterStep("account", "back")} disabled={isSubmitting}>
                      <IconArrowLeft className="rtl:rotate-180" />
                      Back
                    </Button>
                    <Button type="submit" disabled={isSubmitting}>
                      {isSubmitting ? <Spinner /> : null}
                      {isSubmitting ? "Creating..." : "Create account"}
                      {isSubmitting ? null : <IconArrowRight className="rtl:rotate-180" />}
                    </Button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>

        <AuthMediaPanel
          tab={tab}
          loginStep={loginStep}
          registerStep={registerStep}
          mfaMethod={selectedMfaMethod}
          codeProgress={selectedMfaMethod === "backup" ? mfaCode.length / 8 : selectedMfaMethod === "totp" || selectedMfaMethod === "email" ? mfaCode.length / 6 : 0}
          passwordScore={passwordEval.score}
          passwordMaxScore={PASSWORD_RULE_COUNT}
          passwordRevealed={tab === "register" ? regPasswordRevealed : loginPasswordRevealed}
          isPasskeyActive={isPasskeyActive}
          hasError={Boolean(fieldError)}
          errorNonce={fieldError?.nonce ?? 0}
        />
      </Card>
      <AuthFooterControls />
    </div>
  )
}
