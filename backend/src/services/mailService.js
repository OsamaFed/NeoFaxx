import { logger } from "../utils/logger.js"

const DEFAULT_MAIL_FROM_NAME = "NeoFax"
const MAIL_TIMEOUT_MS = 10000
const RESET_CODE_TTL_MINUTES = 10

const SUPPORTED_PROVIDERS = ["brevo", "resend", "console"]

const isProduction = () => process.env.NODE_ENV === "production"

// Never fall back to console for invalid config: logs would expose reset codes and hide delivery failure.
function resolveMailProvider() {
  const provider = (process.env.MAIL_PROVIDER || "").trim().toLowerCase()

  if (!provider) {
    if (isProduction()) {
      throw new Error("MAIL_PROVIDER must be set in production (brevo or resend)")
    }
    return "console"
  }

  if (!SUPPORTED_PROVIDERS.includes(provider)) {
    throw new Error(`Unsupported MAIL_PROVIDER "${provider}". Use brevo, resend or console.`)
  }

  if (provider === "console" && isProduction()) {
    throw new Error("MAIL_PROVIDER=console is not allowed in production: it logs reset codes")
  }

  return provider
}

// Called at startup (index.js) so a misconfigured mailer fails before the service
// serves traffic, rather than silently swallowing every reset email afterwards.
export function validateMailConfig() {
  const provider = resolveMailProvider()

  if (provider === "console") {
    logger.warn("MAIL_PROVIDER=console: reset codes are printed to the log. Development only.")
    return
  }

  if (!(process.env.MAIL_API_KEY || "").trim() || !(process.env.MAIL_FROM || "").trim()) {
    throw new Error(`MAIL_PROVIDER=${provider} requires MAIL_API_KEY and MAIL_FROM`)
  }
}

function resolveFrom() {
  const email = (process.env.MAIL_FROM || "").trim()
  const name = (process.env.MAIL_FROM_NAME || DEFAULT_MAIL_FROM_NAME).trim() || DEFAULT_MAIL_FROM_NAME
  if (!email) return null
  return { name, email }
}

function escapeHtml(value) {
  const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }
  return String(value).replace(/[&<>"']/g, (char) => map[char])
}

function buildEmailContent(code) {
  const html = [
    "<p>Your NeoFax password reset code is:</p>",
    `<p><strong>${escapeHtml(code)}</strong></p>`,
    `<p>This code expires in ${RESET_CODE_TTL_MINUTES} minutes. If you did not request a password reset, you can ignore this email.</p>`
  ].join("")
  const text = `Your NeoFax password reset code is ${code}. It expires in ${RESET_CODE_TTL_MINUTES} minutes. If you did not request a password reset, you can ignore this email.`
  return { html, text }
}

async function sendViaHttp({ url, provider, apiKey, body }) {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(provider === "brevo" ? { "api-key": apiKey } : { Authorization: `Bearer ${apiKey}` })
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(MAIL_TIMEOUT_MS)
  })

  if (!response.ok) {
    let providerMessage = "The email provider rejected the request"
    try {
      const errorBody = await response.json()
      providerMessage = errorBody?.message || errorBody?.error || providerMessage
    } catch {
      // The error body was not JSON; keep the generic short message.
    }
    // Status and the provider's own short message only — never the API key or
    // any other credential material.
    throw new Error(`Email provider error (${response.status}): ${providerMessage}`)
  }
}

async function sendCode({ to, code, purpose }) {
  const provider = resolveMailProvider()

  if (provider === "console") {
    // Development only: never log production verification codes.
    logger.info(purpose === "email" ? "Email verification code" : "Password reset code", { to, code })
    return
  }

  const from = resolveFrom()
  const apiKey = (process.env.MAIL_API_KEY || "").trim()
  if (!from || !apiKey) {
    throw new Error("Email provider is not configured: MAIL_API_KEY and MAIL_FROM must be set")
  }

  const subject = purpose === "email" ? "Your NeoFax email verification code" : "Your NeoFax password reset code"
  const { html, text } = purpose === "email"
    ? { html: `<p>Your NeoFax email verification code is <strong>${escapeHtml(code)}</strong>. It expires in 10 minutes. If you did not request this change, ignore this email.</p><p>رمز تأكيد البريد الإلكتروني هو <strong>${escapeHtml(code)}</strong>. تنتهي صلاحيته خلال 10 دقائق.</p>`, text: `Your NeoFax email verification code is ${code}. It expires in 10 minutes. If you did not request this change, ignore this email.\nرمز تأكيد البريد الإلكتروني هو ${code}. تنتهي صلاحيته خلال 10 دقائق.` }
    : buildEmailContent(code)

  if (provider === "brevo") {
    await sendViaHttp({
      url: "https://api.brevo.com/v3/smtp/email",
      provider,
      apiKey,
      body: {
        sender: { name: from.name, email: from.email },
        to: [{ email: to }],
        subject,
        htmlContent: html,
        textContent: text
      }
    })
    return
  }

  await sendViaHttp({
    url: "https://api.resend.com/emails",
    provider,
    apiKey,
    body: {
      from: `${from.name} <${from.email}>`,
      to: [to],
      subject,
      html,
      text
    }
  })
}

export async function sendPasswordResetCode({ to, code }) {
  return sendCode({ to, code, purpose: "password" })
}

export async function sendEmailChangeCode({ to, code }) {
  return sendCode({ to, code, purpose: "email" })
}
