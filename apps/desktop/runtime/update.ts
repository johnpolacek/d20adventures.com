import pkg from "../package.json"

export type UpdatePlatform = "darwin" | "linux" | "win32"

export type UpdateCheckResult = {
  currentVersion: string
  latestVersion: string | null
  updateAvailable: boolean
  releaseUrl: string | null
  installCommand: string
  platform: UpdatePlatform
}

export type CheckUpdateOptions = {
  currentVersion?: string
  platform?: string
  fetchImpl?: typeof fetch
  timeoutMs?: number
  versionUrl?: string
  fallbackUrl?: string
}

export const SITE_VERSION_URL = "https://d20adventures.com/api/desktop/version"
export const GITHUB_LATEST_RELEASE_URL = "https://api.github.com/repos/johnpolacek/d20adventures.com/releases/latest"
export const GITHUB_RELEASES_PREFIX = "https://github.com/johnpolacek/d20adventures.com/releases/"
export const RELEASE_TAG_PREFIX = "desktop-v"
export const UNIX_INSTALL_COMMAND = "curl -fsSL https://d20adventures.com/install.sh | sh"
export const WINDOWS_INSTALL_COMMAND = "irm https://d20adventures.com/install.ps1 | iex"
export const DEFAULT_TIMEOUT_MS = 5000

const STRICT_SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/

export function normalizePlatform(platform: string = process.platform): UpdatePlatform {
  if (platform === "win32") return "win32"
  if (platform === "linux") return "linux"
  return "darwin"
}

export function installCommandForPlatform(platform: UpdatePlatform): string {
  return platform === "win32" ? WINDOWS_INSTALL_COMMAND : UNIX_INSTALL_COMMAND
}

/** Parses a strict stable X.Y.Z semver string. Rejects prefixes, prereleases, build metadata, and leading zeros. */
export function parseSemver(version: string): [number, number, number] | null {
  const match = STRICT_SEMVER.exec(version.trim())
  if (!match) return null
  return [Number(match[1]), Number(match[2]), Number(match[3])]
}

/** Extracts a strict stable X.Y.Z version from a desktop release tag (`desktop-vX.Y.Z`). */
export function parseReleaseTag(tag: unknown): string | null {
  if (typeof tag !== "string" || !tag.startsWith(RELEASE_TAG_PREFIX)) return null
  const version = tag.slice(RELEASE_TAG_PREFIX.length)
  return parseSemver(version) ? version : null
}

/** Compares two strict semver strings: 1 if a > b, -1 if a < b, 0 if equal, null if either is invalid. */
export function compareSemver(a: string, b: string): -1 | 0 | 1 | null {
  const pa = parseSemver(a)
  const pb = parseSemver(b)
  if (!pa || !pb) return null
  for (let i = 0; i < 3; i++) {
    if (pa[i] > pb[i]) return 1
    if (pa[i] < pb[i]) return -1
  }
  return 0
}

export function isNewerVersion(latest: string, current: string): boolean {
  return compareSemver(latest, current) === 1
}

export function sanitizeReleaseUrl(rawUrl: unknown, tagName: string): string {
  if (
    typeof rawUrl === "string" &&
    rawUrl.length <= 512 &&
    rawUrl.startsWith(GITHUB_RELEASES_PREFIX) &&
    rawUrl.length > GITHUB_RELEASES_PREFIX.length &&
    !/[\s\x00-\x1f\\]/.test(rawUrl) &&
    !rawUrl.includes("..")
  ) {
    return rawUrl
  }
  return `${GITHUB_RELEASES_PREFIX}tag/${encodeURIComponent(tagName)}`
}

type ParsedRelease = {
  latestVersion: string
  releaseUrl: string
}

async function fetchLatestRelease(
  url: string,
  headers: Record<string, string>,
  fetchImpl: typeof fetch,
  timeoutMs: number
): Promise<ParsedRelease | null> {
  try {
    const res = await fetchImpl(url, {
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!res.ok) return null
    const data = (await res.json()) as { tag_name?: unknown; html_url?: unknown; draft?: unknown; prerelease?: unknown } | null
    if (!data || typeof data !== "object" || data.draft === true || data.prerelease === true) return null
    const latestVersion = parseReleaseTag(data.tag_name)
    if (!latestVersion) return null
    const tagName = String(data.tag_name)
    return {
      latestVersion,
      releaseUrl: sanitizeReleaseUrl(data.html_url, tagName),
    }
  } catch {
    return null
  }
}

export async function checkUpdate(options: CheckUpdateOptions = {}): Promise<UpdateCheckResult> {
  const currentVersion = options.currentVersion?.trim() || pkg.version
  const platform = normalizePlatform(options.platform)
  const installCommand = installCommandForPlatform(platform)
  const fallback: UpdateCheckResult = {
    currentVersion,
    latestVersion: null,
    updateAvailable: false,
    releaseUrl: null,
    installCommand,
    platform,
  }
  const fetchImpl = options.fetchImpl ?? fetch
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const userAgent = `D20-Adventures-Desktop/${currentVersion}`
  const primaryBase = options.versionUrl ?? SITE_VERSION_URL
  const primaryUrl = `${primaryBase}?platform=${encodeURIComponent(platform)}&current=${encodeURIComponent(currentVersion)}`
  const fallbackUrl = options.fallbackUrl ?? GITHUB_LATEST_RELEASE_URL

  const parsed =
    (await fetchLatestRelease(
      primaryUrl,
      { Accept: "application/json", "User-Agent": userAgent },
      fetchImpl,
      timeoutMs
    )) ??
    (await fetchLatestRelease(
      fallbackUrl,
      { Accept: "application/vnd.github+json", "User-Agent": userAgent },
      fetchImpl,
      timeoutMs
    ))

  if (!parsed) return fallback
  return {
    currentVersion,
    latestVersion: parsed.latestVersion,
    updateAvailable: isNewerVersion(parsed.latestVersion, currentVersion),
    releaseUrl: parsed.releaseUrl,
    installCommand,
    platform,
  }
}
