export const PROD_SITE_URL = "https://d20adventures.com"
export const DEFAULT_LOCAL_SITE_URL = "http://localhost:3000"

/** True when a site or invite URL points at a local dev server (localhost / *.localhost / 127.0.0.1). */
export function isLocalSiteUrl(url: string | null | undefined): boolean {
  if (!url) return false
  try {
    const host = new URL(url).hostname.toLowerCase()
    return host === "localhost" || host === "127.0.0.1" || host.endsWith(".localhost")
  } catch {
    return false
  }
}

/** Short host label for display, e.g. "d20adventures.com" or "localhost:3000". */
export function siteHostLabel(url: string | null | undefined): string {
  if (!url) return "d20adventures.com"
  try {
    return new URL(url).host || url
  } catch {
    return url
  }
}
