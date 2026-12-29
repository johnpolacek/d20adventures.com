const RESEND_TIMEOUT_MS = 10_000

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/** The email a player sends themselves from a phone, to go on with the story at their computer. */
export function nextAdventureEmail(title: string, url: string) {
  const intro = `Here is your link to ${title}, the next part of the story. Open it on a Mac, Windows or Linux computer.`
  const why = "You asked for this email on D20 Adventures. It is the only one we will send for it."
  return {
    subject: `Continue the Story: ${title}`,
    text: `${intro}\n\n${url}\n\n${why}`,
    html: `<p>${escapeHtml(intro)}</p>\n<p><a href="${escapeHtml(url)}">Play ${escapeHtml(title)}</a></p>\n<p style="color:#666">${escapeHtml(why)}</p>`,
  }
}

/** Sends it through Resend. True when Resend took it. */
export async function sendNextAdventureEmail(to: string, title: string, url: string, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  const key = process.env.RESEND_API_KEY
  if (!key) {
    console.error("[demo-next] RESEND_API_KEY is not set, so no email was sent.")
    return false
  }
  try {
    const response = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      // The sender's domain must be verified in Resend.
      body: JSON.stringify({ from: process.env.EMAIL_FROM ?? "D20 Adventures <hello@d20adventures.com>", to, ...nextAdventureEmail(title, url) }),
      signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
    })
    if (!response.ok) console.error("[demo-next] Resend refused the email:", response.status, await response.text().catch(() => ""))
    return response.ok
  } catch (error) {
    console.error("[demo-next] email failed", error)
    return false
  }
}
