export type ShareLinkKind = "host_profile" | "invite_lobby" | "invite_play"

const BOT_UA_RE =
  /bot|crawl|spider|slurp|facebookexternalhit|twitterbot|discordbot|slackbot|whatsapp|telegrambot|linkedinbot|applebot|bingpreview|embedly|quora|outbrain|pinterest|vkshare|w3c_validator|curl|wget|headless|lighthouse/i

const SELF_HOSTS = new Set(["d20adventures.com", "www.d20adventures.com", "localhost", "127.0.0.1"])

export function isBotUserAgent(ua: string | null | undefined): boolean {
  if (!ua) return false
  return BOT_UA_RE.test(ua)
}

export function referrerHost(referer: string | null | undefined): string | undefined {
  if (!referer) return undefined
  try {
    const host = new URL(referer).hostname.toLowerCase()
    if (!host || SELF_HOSTS.has(host)) return undefined
    return host.slice(0, 80)
  } catch {
    return undefined
  }
}
