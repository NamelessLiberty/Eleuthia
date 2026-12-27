"use client"

import * as React from "react"
import QRCode from "qrcode/lib/browser"
import { Button, Card, CardContent, CardHeader, CardTitle, Input, Label, PasswordInput, PasswordStrength, Spinner, toast, useAlertBus } from "@NamelessLiberty/hephaestus"
import { useEleuthia } from "./eleuthia-provider"
import { createEleuthiaTreaty } from "./treaty"

interface PasskeyRow {
  id: string
  name: string
  deviceType: string | null
  backedUp: boolean
  createdAt: string
}

interface SessionRow {
  id: string
  clientType: string
  deviceName: string | null
  userAgent: string | null
  ipAddress: string | null
  lastActiveAt: string
  expiresAt: string
  createdAt: string
}

const MIN_PASSWORD_LENGTH = 12
const MIN_PASSWORD_NUMBERS = 2
const PASSWORD_RULE_COUNT = 5
const QR_SIZE_PX = 160

function evaluatePasswordRules(pw: string) {
  const numbers = (pw.match(/\d/g) ?? []).length
  const rules = [
    { key: "length", label: `At least ${MIN_PASSWORD_LENGTH} characters`, passed: pw.length >= MIN_PASSWORD_LENGTH },
    { key: "numbers", label: `At least ${MIN_PASSWORD_NUMBERS} numbers`, passed: numbers >= MIN_PASSWORD_NUMBERS },
    { key: "upper", label: "At least 1 uppercase letter", passed: /[A-Z]/.test(pw) },
    { key: "lower", label: "At least 1 lowercase letter", passed: /[a-z]/.test(pw) },
    { key: "special", label: "At least 1 special character", passed: /[^A-Za-z0-9]/.test(pw) },
  ]
  const score = rules.filter((r) => r.passed).length
  return { rules, score, isValid: score === PASSWORD_RULE_COUNT }
}

function base64UrlToUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const padded = base64Url
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(base64Url.length / 4) * 4, "=")
  const bin = atob(padded)
  const buf = new ArrayBuffer(bin.length)
  const bytes = new Uint8Array(buf)
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i)
  }
  return bytes
}

function bufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let bin = ""
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i] ?? 0)
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "")
}

function serializeAttestationCredential(credential: PublicKeyCredential): Record<string, unknown> {
  const maybeToJSON = (credential as unknown as { toJSON?: () => Record<string, unknown> }).toJSON
  if (typeof maybeToJSON === "function") {
    return maybeToJSON.call(credential)
  }
  const resp = credential.response as AuthenticatorAttestationResponse
  return {
    id: credential.id,
    rawId: bufferToBase64Url(credential.rawId),
    type: credential.type,
    authenticatorAttachment: credential.authenticatorAttachment ?? undefined,
    response: {
      clientDataJSON: bufferToBase64Url(resp.clientDataJSON),
      attestationObject: bufferToBase64Url(resp.attestationObject),
      transports: typeof resp.getTransports === "function" ? resp.getTransports() : [],
    },
    clientExtensionResults: credential.getClientExtensionResults(),
  }
}

function PasswordSection() {
  const api = React.useMemo(() => createEleuthiaTreaty("/elysia"), [])
  const { addAlert } = useAlertBus()
  const [currentPassword, setCurrentPassword] = React.useState("")
  const [newPassword, setNewPassword] = React.useState("")
  const [confirmPassword, setConfirmPassword] = React.useState("")
  const [pwFocused, setPwFocused] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [saving, setSaving] = React.useState(false)

  const pwEval = React.useMemo(() => evaluatePasswordRules(newPassword), [newPassword])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!pwEval.isValid) {
      setError("New password does not meet all requirements")
      return
    }
    if (newPassword !== confirmPassword) {
      setError("New passwords do not match")
      return
    }
    setSaving(true)
    try {
      const { error: resError } = await api.auth.password.change.post({ currentPassword, newPassword })
      if (resError) {
        setError("Failed to update password")
        addAlert({ priority: "high", header: "Failed to update password", body: "Check your current password.", duration: 4000 })
        return
      }
      setCurrentPassword("")
      setNewPassword("")
      setConfirmPassword("")
      addAlert({ priority: "low", header: "Password updated", body: "Your password has been changed.", duration: 3000 })
    } catch {
      setError("Failed to update password")
      addAlert({ priority: "high", header: "Failed to update password", body: "Network or server error.", duration: 4000 })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card effect="frost" data-settings-section="password">
      <CardHeader>
        <CardTitle>Password</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="gap-3 grid">
          {error ? <div className="rounded-xl px-3 py-2 text-xs border border-destructive/40 bg-destructive/10 text-destructive">{error}</div> : null}
          <div className="gap-1.5 grid">
            <Label htmlFor="sec-cur-pw">Current password</Label>
            <PasswordInput id="sec-cur-pw" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
          </div>
          <div className="gap-3 sm:grid-cols-2 grid grid-cols-1">
            <div className="gap-1.5 grid">
              <Label htmlFor="sec-new-pw">New password</Label>
              <PasswordInput id="sec-new-pw" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} onFocus={() => setPwFocused(true)} onBlur={() => setPwFocused(false)} required />
            </div>
            <div className="gap-1.5 grid">
              <Label htmlFor="sec-confirm-pw">Confirm new password</Label>
              <PasswordInput id="sec-confirm-pw" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required />
            </div>
          </div>
          {pwFocused || newPassword.length > 0 ? (
            <PasswordStrength score={pwEval.score} maxScore={PASSWORD_RULE_COUNT} strengthLabel={pwEval.score <= 2 ? "Weak" : pwEval.score < PASSWORD_RULE_COUNT ? "Good" : "Strong"} rules={pwEval.rules} />
          ) : null}
          <div className="flex justify-end">
            <Button type="submit" size="s" disabled={saving}>
              {saving ? "Updating..." : "Update Password"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}

function PasskeysSection() {
  const api = React.useMemo(() => createEleuthiaTreaty("/elysia"), [])
  const [passkeys, setPasskeys] = React.useState<PasskeyRow[]>([])
  const [loading, setLoading] = React.useState(true)
  const [registering, setRegistering] = React.useState(false)
  const [passkeyName, setPasskeyName] = React.useState("")
  const [removingId, setRemovingId] = React.useState<string | null>(null)
  const [removePassword, setRemovePassword] = React.useState("")

  const load = React.useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.passkeys.get()
      if (data?.passkeys) setPasskeys(data.passkeys)
    } finally {
      setLoading(false)
    }
  }, [api])

  React.useEffect(() => {
    void load()
  }, [load])

  const handleAddPasskey = async () => {
    if (typeof window === "undefined" || !window.PublicKeyCredential) {
      toast.error("Passkeys are not supported in this browser")
      return
    }
    setRegistering(true)
    try {
      const { data: opts, error: optsError } = await api.passkeys.register.options.post()
      if (optsError || !opts || !("options" in opts)) {
        toast.error("Failed to start passkey registration")
        return
      }
      const { challengeId } = opts
      const rawOptions = opts.options as {
        challenge: string
        rp: PublicKeyCredentialRpEntity
        user: { id: string; name: string; displayName: string }
        pubKeyCredParams?: PublicKeyCredentialParameters[]
        excludeCredentials?: Array<{ id: string; type?: string }>
      }
      const credential = (await navigator.credentials.create({
        publicKey: {
          challenge: base64UrlToUint8Array(rawOptions.challenge),
          rp: rawOptions.rp,
          user: {
            id: base64UrlToUint8Array(rawOptions.user.id),
            name: rawOptions.user.name,
            displayName: rawOptions.user.displayName,
          },
          pubKeyCredParams: rawOptions.pubKeyCredParams ?? [
            { type: "public-key", alg: -7 },
            { type: "public-key", alg: -257 },
          ],
          excludeCredentials: (rawOptions.excludeCredentials ?? []).map((c) => ({
            id: base64UrlToUint8Array(c.id),
            type: "public-key" as const,
          })),
        },
      })) as PublicKeyCredential | null

      if (!credential) {
        toast.error("Passkey registration cancelled")
        return
      }

      const { error: verifyError } = await api.passkeys.register.verify.post({
        challengeId,
        name: passkeyName.trim() || "Passkey",
        response: serializeAttestationCredential(credential),
      })
      if (verifyError) {
        toast.error("Failed to verify passkey")
        return
      }
      setPasskeyName("")
      toast.success("Passkey added")
      await load()
    } catch {
      toast.error("Passkey registration failed")
    } finally {
      setRegistering(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!removePassword) {
      toast.error("Enter your password to remove this passkey")
      return
    }
    const { error } = await api.passkeys({ id }).delete({ password: removePassword })
    if (!error) {
      setRemovingId(null)
      setRemovePassword("")
      toast.success("Passkey removed")
      await load()
    } else {
      toast.error("Invalid password or failed to remove passkey")
    }
  }

  return (
    <Card effect="frost" data-settings-section="passkeys">
      <CardHeader>
        <CardTitle>Passkeys</CardTitle>
      </CardHeader>
      <CardContent className="gap-3 grid">
        <div className="gap-2 flex items-center">
          <Input size="s" value={passkeyName} onChange={(e) => setPasskeyName(e.target.value)} placeholder="Passkey label (e.g. MacBook Touch ID)" />
          <Button type="button" size="s" disabled={registering} onClick={() => void handleAddPasskey()}>
            {registering ? "Adding..." : "Add Passkey"}
          </Button>
        </div>
        {loading ? (
          <Spinner />
        ) : passkeys.length === 0 ? (
          <p className="text-xs text-muted-foreground">No passkeys registered yet.</p>
        ) : (
          passkeys.map((pk) => (
            <div key={pk.id} className="gap-2 rounded-xl px-3 py-2 text-xs grid border border-border">
              <div className="gap-2 flex items-center justify-between">
                <div className="min-w-0">
                  <div className="font-medium truncate">{pk.name}</div>
                  <div className="text-[11px] text-muted-foreground">{pk.deviceType ?? "Security key"}</div>
                </div>
                <Button
                  type="button"
                  size="xs"
                  variant="destructive"
                  onClick={() => {
                    setRemovingId(removingId === pk.id ? null : pk.id)
                    setRemovePassword("")
                  }}
                >
                  {removingId === pk.id ? "Cancel" : "Remove"}
                </Button>
              </div>
              {removingId === pk.id ? (
                <div className="gap-2 flex items-center">
                  <PasswordInput size="s" value={removePassword} onChange={(e) => setRemovePassword(e.target.value)} placeholder="Confirm password" />
                  <Button type="button" size="s" variant="destructive" onClick={() => void handleDelete(pk.id)}>
                    Confirm
                  </Button>
                </div>
              ) : null}
            </div>
          ))
        )}
      </CardContent>
    </Card>
  )
}

function TwoFactorSection() {
  const api = React.useMemo(() => createEleuthiaTreaty("/elysia"), [])
  const { user, refresh: refreshEleuthia } = useEleuthia()
  const [totpEnabled, setTotpEnabled] = React.useState(Boolean(user?.totpEnabled))
  const [emailMfaEnabled, setEmailMfaEnabled] = React.useState(Boolean(user?.emailMfaEnabled))
  const [totpSecret, setTotpSecret] = React.useState<string | null>(null)
  const [totpQrDataUrl, setTotpQrDataUrl] = React.useState<string | null>(null)
  const [totpCode, setTotpCode] = React.useState("")
  const [disableTotpPassword, setDisableTotpPassword] = React.useState("")
  const [emailSetupSent, setEmailSetupSent] = React.useState(false)
  const [emailSetupCode, setEmailSetupCode] = React.useState("")
  const [showDisableEmailPrompt, setShowDisableEmailPrompt] = React.useState(false)
  const [disableEmailPassword, setDisableEmailPassword] = React.useState("")
  const [showRegeneratePrompt, setShowRegeneratePrompt] = React.useState(false)
  const [regeneratePassword, setRegeneratePassword] = React.useState("")
  const [backupCount, setBackupCount] = React.useState<number | null>(null)
  const [generatedCodes, setGeneratedCodes] = React.useState<string[]>([])

  React.useEffect(() => {
    if (user) {
      setTotpEnabled(user.totpEnabled)
      setEmailMfaEnabled(user.emailMfaEnabled)
    }
  }, [user])

  const refreshStatus = React.useCallback(async () => {
    const { data, error } = await api.mfa.status.get()
    if (!error && data) {
      setTotpEnabled(data.totpEnabled)
      setEmailMfaEnabled(data.emailMfaEnabled)
      setBackupCount(data.backupCodesRemaining)
    }
  }, [api])

  React.useEffect(() => {
    void refreshStatus()
  }, [refreshStatus])

  const handleSetupTotp = async () => {
    const { data, error } = await api.mfa.totp.setup.post()
    if (error || !data) {
      toast.error("Failed to start TOTP setup")
      return
    }
    setTotpSecret(data.secret)
    try {
      const qr = await QRCode.toDataURL(data.otpauthUri, { width: QR_SIZE_PX, margin: 1 })
      setTotpQrDataUrl(qr)
    } catch {
      setTotpQrDataUrl(null)
    }
  }

  const handleVerifyTotp = async () => {
    const { error } = await api.mfa.totp.enable.post({ code: totpCode })
    if (error) {
      toast.error("Invalid TOTP code")
      return
    }
    setTotpEnabled(true)
    setTotpSecret(null)
    setTotpQrDataUrl(null)
    setTotpCode("")
    toast.success("Authenticator app enabled")
    await Promise.all([refreshStatus(), refreshEleuthia()])
  }

  const handleDisableTotp = async () => {
    if (!disableTotpPassword) {
      toast.error("Enter your password to disable TOTP")
      return
    }
    const { error } = await api.mfa.totp.disable.post({ password: disableTotpPassword })
    if (error) {
      toast.error("Invalid password")
      return
    }
    setTotpEnabled(false)
    setDisableTotpPassword("")
    toast.success("Authenticator app disabled")
    await Promise.all([refreshStatus(), refreshEleuthia()])
  }

  const handleSendEmailMfaSetup = async () => {
    const { error } = await api.mfa.email["send-setup"].post()
    if (error) {
      toast.error("Failed to send setup verification code")
      return
    }
    setEmailSetupSent(true)
    setEmailSetupCode("")
    toast.success("Verification code sent to your email")
  }

  const handleEnableEmailMfa = async () => {
    if (!emailSetupCode.trim()) {
      toast.error("Enter the 6-digit code sent to your email")
      return
    }
    const { error } = await api.mfa.email.enable.post({ code: emailSetupCode.trim() })
    if (error) {
      toast.error("Invalid verification code")
      return
    }
    setEmailMfaEnabled(true)
    setEmailSetupSent(false)
    setEmailSetupCode("")
    toast.success("Email 2FA enabled")
    await Promise.all([refreshStatus(), refreshEleuthia()])
  }

  const handleDisableEmailMfa = async () => {
    if (!disableEmailPassword) {
      toast.error("Enter your password to disable email 2FA")
      return
    }
    const { error } = await api.mfa.email.disable.post({ password: disableEmailPassword })
    if (error) {
      toast.error("Invalid password")
      return
    }
    setEmailMfaEnabled(false)
    setShowDisableEmailPrompt(false)
    setDisableEmailPassword("")
    toast.success("Email 2FA disabled")
    await Promise.all([refreshStatus(), refreshEleuthia()])
  }

  return (
    <Card effect="frost" data-settings-section="two-factor">
      <CardHeader>
        <CardTitle>Two-Factor Authentication</CardTitle>
      </CardHeader>
      <CardContent className="gap-3 grid">
        <div className="gap-2 rounded-xl px-3 py-2 text-xs grid border border-border">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-medium">Email Two-Factor</div>
              <div className="text-[11px] text-muted-foreground">{emailMfaEnabled ? "Enabled" : "Disabled"}</div>
            </div>
            {emailMfaEnabled ? (
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => {
                  setShowDisableEmailPrompt((p) => !p)
                  setDisableEmailPassword("")
                }}
              >
                {showDisableEmailPrompt ? "Cancel" : "Disable"}
              </Button>
            ) : (
              <Button type="button" size="xs" variant="outline" onClick={() => void handleSendEmailMfaSetup()}>
                {emailSetupSent ? "Resend code" : "Enable"}
              </Button>
            )}
          </div>
          {!emailMfaEnabled && emailSetupSent ? (
            <div className="gap-2 flex items-center">
              <Input size="s" value={emailSetupCode} onChange={(e) => setEmailSetupCode(e.target.value)} placeholder="6-digit email code" />
              <Button type="button" size="s" onClick={() => void handleEnableEmailMfa()}>
                Verify
              </Button>
            </div>
          ) : null}
          {showDisableEmailPrompt ? (
            <div className="gap-2 flex items-center">
              <PasswordInput size="s" value={disableEmailPassword} onChange={(e) => setDisableEmailPassword(e.target.value)} placeholder="Confirm password" />
              <Button type="button" size="s" variant="destructive" onClick={() => void handleDisableEmailMfa()}>
                Confirm
              </Button>
            </div>
          ) : null}
        </div>

        <div className="gap-2 rounded-xl px-3 py-2 text-xs grid border border-border">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-medium">Authenticator App (TOTP)</div>
              <div className="text-[11px] text-muted-foreground">{totpEnabled ? "Enabled" : "Not configured"}</div>
            </div>
            {!totpEnabled && !totpSecret ? (
              <Button type="button" size="xs" variant="outline" onClick={() => void handleSetupTotp()}>
                Set up
              </Button>
            ) : null}
          </div>
          {totpSecret ? (
            <div className="gap-2 pt-1 grid">
              {totpQrDataUrl ? (
                <div className="rounded-xl p-2 mx-auto flex w-fit justify-center bg-white">
                  <img src={totpQrDataUrl} alt="TOTP QR Code" width={QR_SIZE_PX} height={QR_SIZE_PX} />
                </div>
              ) : null}
              <div className="p-2 rounded-lg bg-background/60 font-mono text-[11px] break-all">Secret: {totpSecret}</div>
              <div className="gap-2 flex items-center">
                <Input size="s" value={totpCode} onChange={(e) => setTotpCode(e.target.value)} placeholder="6-digit code" />
                <Button type="button" size="s" onClick={() => void handleVerifyTotp()}>
                  Verify
                </Button>
              </div>
            </div>
          ) : null}
          {totpEnabled ? (
            <div className="gap-2 pt-1 sm:grid-cols-[1fr_auto] grid grid-cols-1">
              <PasswordInput size="s" value={disableTotpPassword} onChange={(e) => setDisableTotpPassword(e.target.value)} placeholder="Confirm password" />
              <Button type="button" size="s" variant="destructive" onClick={() => void handleDisableTotp()}>
                Disable
              </Button>
            </div>
          ) : null}
        </div>

        <div className="gap-2 rounded-xl px-3 py-2 text-xs grid border border-border">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-medium">Backup Codes</div>
              <div className="text-[11px] text-muted-foreground">{backupCount !== null ? `${backupCount} unused codes remaining` : "Manage recovery codes"}</div>
            </div>
            <Button
              type="button"
              size="xs"
              variant="outline"
              onClick={() => {
                setShowRegeneratePrompt((p) => !p)
                setRegeneratePassword("")
              }}
            >
              {showRegeneratePrompt ? "Cancel" : "Regenerate"}
            </Button>
          </div>
          {showRegeneratePrompt ? (
            <div className="gap-2 flex items-center">
              <PasswordInput size="s" value={regeneratePassword} onChange={(e) => setRegeneratePassword(e.target.value)} placeholder="Confirm password" />
              <Button
                type="button"
                size="s"
                onClick={async () => {
                  if (!regeneratePassword) {
                    toast.error("Enter your password to regenerate backup codes")
                    return
                  }
                  const { data, error } = await api.mfa["backup-codes"].regenerate.post({ password: regeneratePassword })
                  if (!error && data?.codes) {
                    setGeneratedCodes(data.codes)
                    setShowRegeneratePrompt(false)
                    setRegeneratePassword("")
                    toast.success(`Generated ${data.codes.length} new backup codes`)
                    await refreshStatus()
                  } else {
                    toast.error("Invalid password or failed to regenerate backup codes")
                  }
                }}
              >
                Confirm
              </Button>
            </div>
          ) : null}
          {generatedCodes.length > 0 ? (
            <div className="gap-1 p-2 grid grid-cols-2 rounded-lg bg-background/60 font-mono text-[11px]">
              {generatedCodes.map((c) => (
                <span key={c}>{c}</span>
              ))}
            </div>
          ) : null}
        </div>
      </CardContent>
    </Card>
  )
}

function QuickConnectSection() {
  const api = React.useMemo(() => createEleuthiaTreaty("/elysia"), [])
  const [code, setCode] = React.useState("")
  const [submitting, setSubmitting] = React.useState(false)

  const handleApprove = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!code.trim()) return
    setSubmitting(true)
    try {
      const { error } = await api.auth["quick-connect"].approve.post({ code: code.trim() })
      if (error) {
        toast.error("Quick Connect code not found or expired")
        return
      }
      setCode("")
      toast.success("Device authorized via Quick Connect")
    } catch {
      toast.error("Failed to approve Quick Connect code")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Card effect="frost" data-settings-section="quick-connect">
      <CardHeader>
        <CardTitle>Quick Connect</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleApprove} className="gap-2 flex items-center">
          <Input size="s" value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX" />
          <Button type="submit" size="s" disabled={submitting}>
            {submitting ? "Approving..." : "Authorize"}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}

function SessionsSection() {
  const api = React.useMemo(() => createEleuthiaTreaty("/elysia"), [])
  const [sessions, setSessions] = React.useState<SessionRow[]>([])
  const [currentSessionId, setCurrentSessionId] = React.useState<string | null>(null)
  const [loading, setLoading] = React.useState(true)

  const load = React.useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.sessions.get()
      if (data?.sessions) {
        setSessions(data.sessions)
        setCurrentSessionId(data.currentSessionId ?? null)
      }
    } finally {
      setLoading(false)
    }
  }, [api])

  React.useEffect(() => {
    void load()
  }, [load])

  return (
    <Card effect="frost" data-settings-section="sessions">
      <CardHeader className="gap-2 flex flex-row items-center justify-between">
        <CardTitle>Sessions</CardTitle>
        <Button
          type="button"
          size="xs"
          variant="outline"
          onClick={async () => {
            const { error } = await api.sessions.delete()
            if (!error) {
              toast.success("Revoked all other sessions")
              await load()
            }
          }}
        >
          Revoke others
        </Button>
      </CardHeader>
      <CardContent className="gap-2 grid">
        {loading ? (
          <Spinner />
        ) : sessions.length === 0 ? (
          <p className="text-xs text-muted-foreground">No active sessions.</p>
        ) : (
          sessions.map((s) => {
            const isCurrent = s.id === currentSessionId
            return (
              <div key={s.id} className="gap-2 rounded-xl px-3 py-2 text-xs flex items-center justify-between border border-border">
                <div className="min-w-0">
                  <div className="font-medium truncate">
                    {s.deviceName ?? s.userAgent ?? "Unknown device"} {isCurrent ? "(Current)" : ""}
                  </div>
                  <div className="text-[11px] text-muted-foreground">{s.ipAddress ?? "Unknown IP"}</div>
                </div>
                {!isCurrent ? (
                  <Button
                    type="button"
                    size="xs"
                    variant="destructive"
                    onClick={async () => {
                      const { error } = await api.sessions({ id: s.id }).delete()
                      if (!error) {
                        toast.success("Session revoked")
                        await load()
                      }
                    }}
                  >
                    Revoke
                  </Button>
                ) : null}
              </div>
            )
          })
        )}
      </CardContent>
    </Card>
  )
}

export function EleuthiaSecuritySettings() {
  return (
    <div className="gap-4 pb-8 flex flex-col">
      <PasswordSection />
      <PasskeysSection />
      <TwoFactorSection />
      <QuickConnectSection />
      <SessionsSection />
    </div>
  )
}
