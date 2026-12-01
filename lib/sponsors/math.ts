// What a demo sponsorship buys, and what a sponsor may write. Pure, so the form, the server, Convex and the tests share
// it. A sponsorship is marked up by half: two thirds of what is paid funds the demo's AI calls, and the rest keeps the
// site running and being built, as the Terms say.

export const MARKUP = 1.5
export const MIN_CENTS = 500
export const PRESET_CENTS = [500, 2000, 10000] as const
export const NAME_MAX = 60
export const MESSAGE_MAX = 120
export const URL_MAX = 200
// About what one Midnight Summons playthrough costs on gemini-3.5-flash-lite: a GM call runs near $0.001 in the ledger,
// and narration near $0.01 a turn, over some twenty turns. The owner corrects it on /admin as real games come in.
export const DEFAULT_EST_PLAYTHROUGH_USD = 0.25

/** The demo AI budget a payment buys, in US dollars. $5 buys $3.33, $20 buys $13.33 and $100 buys $66.67. */
export const budgetUsdOf = (paidCents: number) => paidCents / 100 / MARKUP

/** About how many demo playthroughs a budget covers. Always at least one, since it is an estimate to show, not a promise. */
export function playthroughsOf(budgetUsd: number, estPlaythroughUsd: number) {
  if (!(estPlaythroughUsd > 0)) return 1
  return Math.max(1, Math.round(budgetUsd / estPlaythroughUsd))
}

/** Whole cents from a dollar amount typed into the form, or null when it is not a usable amount. */
export function centsOf(dollars: string | number): number | null {
  const text = String(dollars).trim().replace(/^\$/, "")
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null
  return Math.round(Number(text) * 100)
}

export const validAmount = (cents: number) => Number.isInteger(cents) && cents >= MIN_CENTS && cents <= 1_000_000

/** A sponsor's link: https only, a real host, no credentials in it. Returns the cleaned address, or null. */
export function cleanSponsorUrl(raw: string): string | null {
  const text = raw.trim()
  if (!text || text.length > URL_MAX) return null
  let url: URL
  try {
    url = new URL(text)
  } catch {
    return null
  }
  if (url.protocol !== "https:" || url.username || url.password) return null
  if (!url.hostname.includes(".") || url.hostname.endsWith(".")) return null
  return url.toString()
}

export type SponsorProfile = { displayName: string; url?: string; message?: string; anonymous: boolean }
export type ProfileCheck = { ok: true; profile: SponsorProfile } | { ok: false; error: string }

/** Checks and trims what a sponsor wrote. An anonymous sponsor needs no name, and keeps none of it. */
export function checkProfile(input: { displayName?: string; url?: string; message?: string; anonymous?: boolean }): ProfileCheck {
  const anonymous = Boolean(input.anonymous)
  const displayName = (input.displayName ?? "").trim().replace(/\s+/g, " ")
  const rawUrl = (input.url ?? "").trim()
  const message = (input.message ?? "").trim().replace(/\s+/g, " ")
  if (anonymous) return { ok: true, profile: { displayName: "", anonymous: true } }
  if (!displayName) return { ok: false, error: "Enter a display name, or sponsor anonymously." }
  if (displayName.length > NAME_MAX) return { ok: false, error: `Keep the display name to ${NAME_MAX} characters.` }
  if (message.length > MESSAGE_MAX) return { ok: false, error: `Keep the message to ${MESSAGE_MAX} characters.` }
  let url: string | undefined
  if (rawUrl) {
    const clean = cleanSponsorUrl(rawUrl)
    if (!clean) return { ok: false, error: "The link must be a full https:// address." }
    url = clean
  }
  return { ok: true, profile: { displayName, anonymous: false, ...(url && { url }), ...(message && { message }) } }
}

export const usd = (value: number) => `$${value.toFixed(2)}`
