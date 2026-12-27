"use client"

import * as React from "react"
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, IconCheck, IconMail, IconSend, Input, Label, PasswordInput, Spinner, Switch, toast } from "@NamelessLiberty/hephaestus"
import { createEleuthiaTreaty, extractTreatyErrorMessage } from "./treaty"

export function EleuthiaAdminEmailSettings() {
  const api = React.useMemo(() => createEleuthiaTreaty("/elysia"), [])
  const [loading, setLoading] = React.useState(true)
  const [saving, setSaving] = React.useState(false)
  const [testing, setTesting] = React.useState(false)

  const [sendEmails, setSendEmails] = React.useState(false)
  const [logEmailContent, setLogEmailContent] = React.useState(true)
  const [smtpHost, setSmtpHost] = React.useState("")
  const [smtpPort, setSmtpPort] = React.useState("587")
  const [smtpSecure, setSmtpSecure] = React.useState(false)
  const [smtpUser, setSmtpUser] = React.useState("")
  const [smtpPassword, setSmtpPassword] = React.useState("")
  const [hasSmtpPassword, setHasSmtpPassword] = React.useState(false)
  const [fromEmail, setFromEmail] = React.useState("")
  const [fromName, setFromName] = React.useState("Eleuthia")
  const [testTo, setTestTo] = React.useState("")

  const loadConfig = React.useCallback(async () => {
    setLoading(true)
    try {
      const { data, error } = await api.admin.email.get()
      if (error || !data) throw new Error(extractTreatyErrorMessage(error, "Failed to load email settings"))
      setSendEmails(data.sendEmails)
      setLogEmailContent(data.logEmailContent)
      setSmtpHost(data.smtpHost)
      setSmtpPort(String(data.smtpPort || 587))
      setSmtpSecure(data.smtpSecure)
      setSmtpUser(data.smtpUser)
      setHasSmtpPassword(data.hasSmtpPassword)
      setFromEmail(data.fromEmail)
      setFromName(data.fromName || "Eleuthia")
    } catch {
      toast.error("Failed to load email settings")
    } finally {
      setLoading(false)
    }
  }, [api])

  React.useEffect(() => {
    void loadConfig()
  }, [loadConfig])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    const portNum = Number.parseInt(smtpPort, 10)
    if (Number.isNaN(portNum) || portNum < 1 || portNum > 65535) {
      toast.error("Enter a valid SMTP port (1–65535)")
      return
    }
    setSaving(true)
    try {
      const { data: updated, error } = await api.admin.email.put({
        sendEmails,
        logEmailContent,
        smtpHost: smtpHost.trim(),
        smtpPort: portNum,
        smtpSecure,
        smtpUser: smtpUser.trim(),
        smtpPassword: smtpPassword || undefined,
        fromEmail: fromEmail.trim(),
        fromName: fromName.trim() || "Eleuthia",
      })
      if (error || !updated) {
        toast.error(extractTreatyErrorMessage(error, "Failed to save email settings"))
        return
      }
      setHasSmtpPassword(updated.hasSmtpPassword)
      setSmtpPassword("")
      toast.success("Email settings saved (encrypted)")
    } catch {
      toast.error("Failed to save email settings")
    } finally {
      setSaving(false)
    }
  }

  const handleTest = async () => {
    setTesting(true)
    try {
      const { data, error } = await api.admin.email.test.post({
        to: testTo.trim() || undefined,
      })
      if (error || !data) {
        toast.error(extractTreatyErrorMessage(error, "Failed to send test email"))
        return
      }
      if (data.error) {
        toast.error(data.error)
      } else if (data.sent) {
        toast.success("Test email sent via SMTP")
      } else if (data.logged) {
        toast.success("Test email logged to server console")
      } else {
        toast.info("Both Send Emails and Log Email Content are disabled")
      }
    } catch {
      toast.error("Failed to send test email")
    } finally {
      setTesting(false)
    }
  }

  if (loading) {
    return (
      <div className="h-40 flex items-center justify-center">
        <Spinner />
      </div>
    )
  }

  return (
    <Card effect="frost">
      <CardHeader>
        <div className="gap-2 flex flex-wrap items-center justify-between">
          <CardTitle className="gap-2 flex items-center">
            <IconMail className="size-4" />
            <span>Emails</span>
          </CardTitle>
          <Badge variant="outline" size="xs">
            Encrypted (ENCRYPTION_KEY)
          </Badge>
        </div>
        <CardDescription>Configure SMTP delivery and console logging. Stored encrypted in the config database under id &quot;email&quot;.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={(e) => void handleSave(e)} className="gap-4 flex flex-col">
          <div className="gap-3 sm:grid-cols-2 grid grid-cols-1">
            <div className="gap-3 rounded-xl p-3 flex items-center justify-between border border-border bg-surface/40">
              <div className="min-w-0">
                <Label size="s" className="font-semibold block">
                  Send Emails
                </Label>
                <p className="text-xs text-muted-foreground">Deliver emails via the SMTP server below.</p>
              </div>
              <Switch checked={sendEmails} onCheckedChange={setSendEmails} aria-label="Send Emails" />
            </div>

            <div className="gap-3 rounded-xl p-3 flex items-center justify-between border border-border bg-surface/40">
              <div className="min-w-0">
                <Label size="s" className="font-semibold block">
                  Log Email Content
                </Label>
                <p className="text-xs text-muted-foreground">Write recipient, subject, and body to console.</p>
              </div>
              <Switch checked={logEmailContent} onCheckedChange={setLogEmailContent} aria-label="Log Email Content" />
            </div>
          </div>

          <div className="gap-3 sm:grid-cols-3 grid grid-cols-1">
            <div className="space-y-1 sm:col-span-2">
              <Label size="s" htmlFor="admin-smtp-host">
                SMTP Host
              </Label>
              <Input id="admin-smtp-host" value={smtpHost} onChange={(e) => setSmtpHost(e.target.value)} placeholder="smtp.example.com" />
            </div>

            <div className="space-y-1">
              <Label size="s" htmlFor="admin-smtp-port">
                Port
              </Label>
              <Input id="admin-smtp-port" type="number" min={1} max={65535} value={smtpPort} onChange={(e) => setSmtpPort(e.target.value)} placeholder="587" className="tabular-nums" />
            </div>
          </div>

          <div className="gap-3 rounded-xl p-3 flex items-center justify-between border border-border bg-surface/40">
            <div className="min-w-0">
              <Label size="s" className="font-semibold block">
                Implicit TLS / SSL
              </Label>
              <p className="text-xs text-muted-foreground">Enable for port 465. Leave off for STARTTLS on port 587.</p>
            </div>
            <Switch checked={smtpSecure} onCheckedChange={setSmtpSecure} aria-label="Implicit TLS / SSL" />
          </div>

          <div className="gap-3 sm:grid-cols-2 grid grid-cols-1">
            <div className="space-y-1">
              <Label size="s" htmlFor="admin-smtp-user">
                SMTP Username
              </Label>
              <Input id="admin-smtp-user" value={smtpUser} onChange={(e) => setSmtpUser(e.target.value)} placeholder="noreply@example.com" />
            </div>

            <div className="space-y-1">
              <Label size="s" htmlFor="admin-smtp-pass">
                SMTP Password {hasSmtpPassword ? "(saved)" : ""}
              </Label>
              <PasswordInput id="admin-smtp-pass" value={smtpPassword} onChange={(e) => setSmtpPassword(e.target.value)} placeholder={hasSmtpPassword ? "Leave blank to keep current" : "Enter SMTP password"} />
            </div>
          </div>

          <div className="gap-3 sm:grid-cols-2 grid grid-cols-1">
            <div className="space-y-1">
              <Label size="s" htmlFor="admin-email-from-name">
                From Name
              </Label>
              <Input id="admin-email-from-name" value={fromName} onChange={(e) => setFromName(e.target.value)} placeholder="Eleuthia" />
            </div>

            <div className="space-y-1">
              <Label size="s" htmlFor="admin-email-from">
                From Address
              </Label>
              <Input id="admin-email-from" type="email" value={fromEmail} onChange={(e) => setFromEmail(e.target.value)} placeholder="no-reply@example.com" />
            </div>
          </div>

          <div className="gap-3 pt-3 flex flex-wrap items-end justify-between border-t border-border">
            <div className="min-w-56 gap-2 flex flex-1 items-end">
              <div className="min-w-0 space-y-1 flex-1">
                <Label size="s" htmlFor="admin-email-test-to">
                  Test Recipient
                </Label>
                <Input id="admin-email-test-to" type="email" value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="Defaults to your email" />
              </div>
              <Button type="button" variant="outline" size="s" disabled={testing} onClick={() => void handleTest()}>
                {testing ? <Spinner /> : <IconSend className="size-3.5" />}
                <span>Test</span>
              </Button>
            </div>

            <Button type="submit" size="s" disabled={saving}>
              {saving ? <Spinner /> : <IconCheck className="size-3.5" />}
              <span>Save Email Settings</span>
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
