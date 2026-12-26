const RELEASES_API_URL = "https://api.github.com/repos/johnpolacek/d20adventures.com/releases?per_page=25"
const LATEST_RELEASE_API_URL = "https://api.github.com/repos/johnpolacek/d20adventures.com/releases/latest"
const GITHUB_RELEASES_PREFIX = "https://github.com/johnpolacek/d20adventures.com/releases/"
const RELEASE_TAG_PREFIX = "desktop-v"
const STRICT_SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/

type GitHubAsset = {
  name?: unknown
  download_count?: unknown
}

type GitHubRelease = {
  tag_name?: unknown
  html_url?: unknown
  draft?: unknown
  prerelease?: unknown
  published_at?: unknown
  assets?: unknown
}

export type DesktopLatestRelease = {
  tag_name: string
  version: string
  html_url: string
  published_at: string | null
  draft: false
  prerelease: false
}

export type DesktopReleaseDownloadSummary = {
  totalDownloads: number
  byPlatform: {
    mac: number
    windows: number
    linux: number
    other: number
  }
  releaseCount: number
  latest: {
    tag: string
    version: string
    downloads: number
    publishedAt: string | null
  } | null
}

function parseDesktopVersion(tag: unknown): string | null {
  if (typeof tag !== "string" || !tag.startsWith(RELEASE_TAG_PREFIX)) return null
  const version = tag.slice(RELEASE_TAG_PREFIX.length)
  return STRICT_SEMVER.test(version) ? version : null
}

function sanitizeReleaseUrl(rawUrl: unknown, tagName: string): string {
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

export function classifyReleaseAsset(name: string): "mac" | "windows" | "linux" | "other" {
  const lower = name.toLowerCase()
  // Ignore signature/checksum/metadata helper files when counting binary downloads.
  if (lower.endsWith(".sig") || lower.endsWith(".sha256") || lower.endsWith(".txt") || lower.endsWith(".json")) {
    return "other"
  }
  if (lower.endsWith(".dmg") || lower.includes("darwin") || lower.includes("macos") || lower.endsWith(".app.tar.gz")) {
    return "mac"
  }
  if (lower.endsWith(".msi") || lower.endsWith(".exe") || lower.includes("windows") || lower.includes("win32") || lower.includes("x64-setup")) {
    return "windows"
  }
  if (lower.endsWith(".appimage") || lower.endsWith(".deb") || lower.endsWith(".rpm") || lower.includes("linux")) {
    return "linux"
  }
  return "other"
}

export function summarizeDesktopReleases(releases: readonly GitHubRelease[]): DesktopReleaseDownloadSummary {
  const byPlatform = { mac: 0, windows: 0, linux: 0, other: 0 }
  let totalDownloads = 0
  let releaseCount = 0
  let latest: DesktopReleaseDownloadSummary["latest"] = null

  for (const rel of releases) {
    if (!rel || typeof rel !== "object" || rel.draft === true || rel.prerelease === true) continue
    const version = parseDesktopVersion(rel.tag_name)
    if (!version) continue
    const tag = String(rel.tag_name)
    releaseCount++

    let relDownloads = 0
    const assets = Array.isArray(rel.assets) ? (rel.assets as GitHubAsset[]) : []
    for (const asset of assets) {
      const name = typeof asset?.name === "string" ? asset.name : ""
      const count = typeof asset?.download_count === "number" && Number.isFinite(asset.download_count) ? Math.max(0, Math.floor(asset.download_count)) : 0
      if (!name || count === 0) continue
      const kind = classifyReleaseAsset(name)
      byPlatform[kind] += count
      if (kind !== "other") {
        totalDownloads += count
        relDownloads += count
      }
    }

    if (!latest) {
      latest = {
        tag,
        version,
        downloads: relDownloads,
        publishedAt: typeof rel.published_at === "string" ? rel.published_at : null,
      }
    }
  }

  return { totalDownloads, byPlatform, releaseCount, latest }
}

function githubHeaders(): Record<string, string> {
  const token = process.env.GITHUB_TOKEN?.trim()
  return {
    Accept: "application/vnd.github+json",
    "User-Agent": "D20-Adventures-Web",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  }
}

export async function getLatestDesktopRelease(fetchImpl: typeof fetch = fetch): Promise<DesktopLatestRelease | null> {
  try {
    const res = await fetchImpl(LATEST_RELEASE_API_URL, {
      headers: githubHeaders(),
      signal: AbortSignal.timeout(5000),
      next: { revalidate: 300 },
    } as RequestInit)
    if (!res.ok) return null
    const data = (await res.json()) as GitHubRelease | null
    if (!data || typeof data !== "object" || data.draft === true || data.prerelease === true) return null
    const version = parseDesktopVersion(data.tag_name)
    if (!version) return null
    const tag_name = String(data.tag_name)
    return {
      tag_name,
      version,
      html_url: sanitizeReleaseUrl(data.html_url, tag_name),
      published_at: typeof data.published_at === "string" ? data.published_at : null,
      draft: false,
      prerelease: false,
    }
  } catch {
    return null
  }
}

export async function getDesktopReleaseDownloads(fetchImpl: typeof fetch = fetch): Promise<DesktopReleaseDownloadSummary | null> {
  try {
    const res = await fetchImpl(RELEASES_API_URL, {
      headers: githubHeaders(),
      signal: AbortSignal.timeout(5000),
      next: { revalidate: 900 },
    } as RequestInit)
    if (!res.ok) return null
    const data = (await res.json()) as unknown
    if (!Array.isArray(data)) return null
    return summarizeDesktopReleases(data as GitHubRelease[])
  } catch {
    return null
  }
}

export type DesktopMetricRow = {
  day: string
  kind: "install_script" | "version_check"
  platform: string
  version?: string
  count: number
}

export function summarizeDesktopMetrics(rows: readonly DesktopMetricRow[], since7dDay: string) {
  let installTotal = 0
  let installWeek = 0
  const installByPlatform: Record<string, number> = {}
  let versionChecksTotal = 0
  let versionChecksWeek = 0
  const versionByPlatform: Record<string, number> = {}
  const versionCounts: Record<string, number> = {}

  for (const row of rows) {
    const inWeek = row.day >= since7dDay
    if (row.kind === "install_script") {
      installTotal += row.count
      if (inWeek) installWeek += row.count
      installByPlatform[row.platform] = (installByPlatform[row.platform] ?? 0) + row.count
    } else if (row.kind === "version_check") {
      versionChecksTotal += row.count
      if (inWeek) versionChecksWeek += row.count
      versionByPlatform[row.platform] = (versionByPlatform[row.platform] ?? 0) + row.count
      if (row.version) versionCounts[row.version] = (versionCounts[row.version] ?? 0) + row.count
    }
  }

  return {
    installTotal,
    installWeek,
    installByPlatform,
    versionChecksTotal,
    versionChecksWeek,
    versionByPlatform,
    versionCounts,
  }
}
