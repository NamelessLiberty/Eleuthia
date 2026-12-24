import { db } from "../../../prisma/db"
import { decryptSecret, encryptSecret } from "../../../utils/crypto"
import type { EmailConfigPublic, UpdateEmailConfigBody } from "./model"
import { sendSmtpMail } from "./smtp"

export const EMAIL_CONFIG_ID = "email"

interface StoredEmailConfig {
  sendEmails: boolean
  logEmailContent: boolean
  smtpHost: string
  smtpPort: number
  smtpSecure: boolean
  smtpUser: string
  smtpPassword: string
  fromEmail: string
  fromName: string
}

const DEFAULT_EMAIL_CONFIG: StoredEmailConfig = {
  sendEmails: false,
  logEmailContent: true,
  smtpHost: "",
  smtpPort: 587,
  smtpSecure: false,
  smtpUser: "",
  smtpPassword: "",
  fromEmail: "",
  fromName: "Eleuthia",
}

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue }

function toPublic(cfg: StoredEmailConfig): EmailConfigPublic {
  return {
    sendEmails: cfg.sendEmails,
    logEmailContent: cfg.logEmailContent,
    smtpHost: cfg.smtpHost,
    smtpPort: cfg.smtpPort,
    smtpSecure: cfg.smtpSecure,
    smtpUser: cfg.smtpUser,
    hasSmtpPassword: cfg.smtpPassword.length > 0,
    fromEmail: cfg.fromEmail,
    fromName: cfg.fromName,
  }
}

export async function getStoredEmailConfig(): Promise<StoredEmailConfig> {
  const row = await db.orm.config.where({ id: EMAIL_CONFIG_ID }).first()
  if (!row || !row.settings || typeof row.settings !== "object") {
    return { ...DEFAULT_EMAIL_CONFIG }
  }
  const settings = row.settings as Record<string, unknown>
  const encrypted = settings.encrypted
  if (typeof encrypted !== "string" || encrypted.length === 0) {
    return { ...DEFAULT_EMAIL_CONFIG }
  }
  try {
    const parsed = JSON.parse(decryptSecret(encrypted)) as Partial<StoredEmailConfig>
    return {
      sendEmails: Boolean(parsed.sendEmails),
      logEmailContent: parsed.logEmailContent !== undefined ? Boolean(parsed.logEmailContent) : true,
      smtpHost: typeof parsed.smtpHost === "string" ? parsed.smtpHost : "",
      smtpPort: typeof parsed.smtpPort === "number" ? parsed.smtpPort : 587,
      smtpSecure: Boolean(parsed.smtpSecure),
      smtpUser: typeof parsed.smtpUser === "string" ? parsed.smtpUser : "",
      smtpPassword: typeof parsed.smtpPassword === "string" ? parsed.smtpPassword : "",
      fromEmail: typeof parsed.fromEmail === "string" ? parsed.fromEmail : "",
      fromName: typeof parsed.fromName === "string" && parsed.fromName.trim() ? parsed.fromName : "Eleuthia",
    }
  } catch (err) {
    console.error("[eleuthia:email] Failed to decrypt email config with ENCRYPTION_KEY:", err)
    return { ...DEFAULT_EMAIL_CONFIG }
  }
}

export async function getPublicEmailConfig(): Promise<EmailConfigPublic> {
  return toPublic(await getStoredEmailConfig())
}

export async function saveEmailConfig(body: UpdateEmailConfigBody): Promise<EmailConfigPublic> {
  const existing = await getStoredEmailConfig()
  const next: StoredEmailConfig = {
    sendEmails: body.sendEmails,
    logEmailContent: body.logEmailContent,
    smtpHost: body.smtpHost.trim(),
    smtpPort: body.smtpPort,
    smtpSecure: body.smtpSecure,
    smtpUser: body.smtpUser.trim(),
    smtpPassword: body.smtpPassword && body.smtpPassword.length > 0 ? body.smtpPassword : existing.smtpPassword,
    fromEmail: body.fromEmail.trim(),
    fromName: body.fromName.trim() || "Eleuthia",
  }

  const encryptedPayload: JsonValue = { encrypted: encryptSecret(JSON.stringify(next)) }
  await db.orm.config.where({ id: EMAIL_CONFIG_ID }).upsert({
    create: { id: EMAIL_CONFIG_ID, settings: encryptedPayload },
    update: { settings: encryptedPayload, updatedAt: new Date() },
  })

  return toPublic(next)
}

export async function sendEmail(params: {
  to: string
  subject: string
  text: string
  html?: string
}): Promise<{ sent: boolean; logged: boolean; error?: string }> {
  const cfg = await getStoredEmailConfig()
  let logged = false
  let sent = false

  if (cfg.logEmailContent) {
    logged = true
    console.info(
      `[eleuthia:email]\n  To: ${params.to}\n  Subject: ${params.subject}\n  Content:\n${params.text}`
    )
  }

  if (!cfg.sendEmails) {
    return { sent, logged }
  }

  if (!cfg.smtpHost || !cfg.fromEmail) {
    return { sent: false, logged, error: "SMTP host and From email must be configured before sending emails." }
  }

  try {
    await sendSmtpMail({
      host: cfg.smtpHost,
      port: cfg.smtpPort,
      secure: cfg.smtpSecure,
      user: cfg.smtpUser,
      password: cfg.smtpPassword,
      fromEmail: cfg.fromEmail,
      fromName: cfg.fromName,
      to: params.to,
      subject: params.subject,
      text: params.text,
      html: params.html,
    })
    sent = true
    return { sent, logged }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to send email via SMTP"
    console.error("[eleuthia:email] SMTP send failed:", message)
    return { sent: false, logged, error: message }
  }
}
