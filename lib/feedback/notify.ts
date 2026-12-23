import type { FeedbackRecord } from "./store"

const DEFAULT_FROM = "D20 Adventures <hello@d20adventures.com>"
const DEFAULT_ORIGIN = "https://d20adventures.com"
const RESEND_TIMEOUT_MS = 10_000

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

export type FeedbackSenderInfo = {
  label: string
  email?: string
}

export type NotifyFeedbackOptions = {
  origin?: string
  fetchImpl?: typeof fetch
  lookupSender?: (userId: string) => Promise<FeedbackSenderInfo>
}

async function defaultLookupSender(userId: string): Promise<FeedbackSenderInfo> {
  if (!process.env.CLERK_SECRET_KEY) return { label: userId }
  try {
    const { clerkClient } = await import("@/lib/clerk")
    const user = await clerkClient.users.getUser(userId)
    const email = user.primaryEmailAddress?.emailAddress
    return { label: email ?? user.username ?? userId, email }
  } catch {
    return { label: userId }
  }
}

export function formatFeedbackEmail(feedback: FeedbackRecord, sender: FeedbackSenderInfo, origin = DEFAULT_ORIGIN) {
  const kindLabel = feedback.kind === "ending" ? "Ending" : "General"
  const stars = feedback.rating !== undefined ? " " + "★".repeat(feedback.rating) + "☆".repeat(Math.max(0, 5 - feedback.rating)) : ""
  const subject = `[D20 Feedback] ${kindLabel}${stars} (${feedback.source})`
  const adminUrl = `${origin.replace(/\/$/, "")}/admin/feedback`

  const sections: Array<{ label: string; value: string }> = []
  if (feedback.message) sections.push({ label: "Message", value: feedback.message })
  if (feedback.bestMoment) sections.push({ label: "Best Moment", value: feedback.bestMoment })
  if (feedback.broke) sections.push({ label: "What Broke", value: feedback.broke })

  const contextEntries = Object.entries(feedback.context).filter(([, value]) => Boolean(value))
  const meta: string[] = [
    `From: ${sender.label}`,
    `Source: ${feedback.source}`,
    `Kind: ${feedback.kind}`,
    ...(feedback.rating !== undefined ? [`Rating: ${feedback.rating}/5`] : []),
    ...(feedback.screenshots.length > 0 ? [`Screenshots: ${feedback.screenshots.length}`] : []),
    ...(feedback.diagnostics ? ["Diagnostics: attached"] : []),
  ]

  const textParts = [
    meta.join("\n"),
    ...sections.map(({ label, value }) => `${label}:\n${value}`),
    ...(contextEntries.length > 0 ? [`Context:\n${contextEntries.map(([k, v]) => `- ${k}: ${v}`).join("\n")}`] : []),
    `View in Admin: ${adminUrl}`,
  ]

  const htmlParts = [
    `<h2>New D20 Adventures Feedback</h2>`,
    `<p>${meta.map((line) => escapeHtml(line)).join("<br>")}</p>`,
    ...sections.map(({ label, value }) => `<p><strong>${escapeHtml(label)}:</strong><br>${escapeHtml(value).replace(/\n/g, "<br>")}</p>`),
    ...(contextEntries.length > 0
      ? [`<p><strong>Context:</strong><br>${contextEntries.map(([k, v]) => `${escapeHtml(k)}: ${escapeHtml(v)}`).join("<br>")}</p>`]
      : []),
    `<p><a href="${escapeHtml(adminUrl)}">View in Admin</a></p>`,
  ]

  return { subject, text: textParts.join("\n\n"), html: htmlParts.join("\n") }
}

/** Sends an email alert via Resend when a player submits feedback. Never throws. */
export async function notifyFeedback(feedback: FeedbackRecord, options: NotifyFeedbackOptions = {}): Promise<{ sent: boolean; reason?: string }> {
  const apiKey = process.env.RESEND_API_KEY
  const to = process.env.FEEDBACK_NOTIFY_EMAIL ?? process.env.CONTACT_EMAIL
  if (!apiKey || !to) {
    if (process.env.NODE_ENV === "development") {
      console.warn("[feedback] Email notification skipped: RESEND_API_KEY or CONTACT_EMAIL/FEEDBACK_NOTIFY_EMAIL not set.")
    }
    return { sent: false, reason: "unconfigured" }
  }

  try {
    const sender = await (options.lookupSender ?? defaultLookupSender)(feedback.userId)
    const { subject, text, html } = formatFeedbackEmail(feedback, sender, options.origin ?? DEFAULT_ORIGIN)
    const fetchImpl = options.fetchImpl ?? fetch
    const response = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM ?? DEFAULT_FROM,
        to,
        ...(sender.email ? { reply_to: sender.email } : {}),
        subject,
        text,
        html,
      }),
      signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
    })

    if (!response.ok) {
      console.error("[feedback] Resend notification failed:", response.status, await response.text().catch(() => ""))
      return { sent: false, reason: `http_${response.status}` }
    }
    return { sent: true }
  } catch (error) {
    console.error("[feedback] Notification error:", error)
    return { sent: false, reason: "error" }
  }
}
