import assert from "node:assert/strict"
import { test } from "node:test"
import {
  checkUpdate,
  compareSemver,
  GITHUB_LATEST_RELEASE_URL,
  installCommandForPlatform,
  isNewerVersion,
  normalizePlatform,
  parseReleaseTag,
  parseSemver,
  sanitizeReleaseUrl,
  UNIX_INSTALL_COMMAND,
  WINDOWS_INSTALL_COMMAND,
} from "./update"

function mockFetch(status: number, body: unknown, onCall?: (url: string, init?: RequestInit) => void): typeof fetch {
  return (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
    onCall?.(String(input), init)
    return new Response(typeof body === "string" ? body : JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    })
  }) as typeof fetch
}

test("parseReleaseTag strips desktop-v prefix and rejects prerelease and malformed tags", () => {
  assert.equal(parseReleaseTag("desktop-v0.1.8"), "0.1.8")
  assert.equal(parseReleaseTag("desktop-v1.12.30"), "1.12.30")
  assert.equal(parseReleaseTag("desktop-v0.0.0"), "0.0.0")
  // Prerelease and build metadata tags are ignored
  assert.equal(parseReleaseTag("desktop-v0.1.8-beta.1"), null)
  assert.equal(parseReleaseTag("desktop-v0.2.0-rc.1"), null)
  assert.equal(parseReleaseTag("desktop-v0.1.8+build.5"), null)
  // Missing prefix or malformed semver
  assert.equal(parseReleaseTag("v0.1.8"), null)
  assert.equal(parseReleaseTag("0.1.8"), null)
  assert.equal(parseReleaseTag("desktop-v0.1"), null)
  assert.equal(parseReleaseTag("desktop-v0.1.8.1"), null)
  assert.equal(parseReleaseTag("desktop-v01.2.3"), null)
  assert.equal(parseReleaseTag("desktop-v0.02.3"), null)
  assert.equal(parseReleaseTag("desktop-vabc"), null)
  assert.equal(parseReleaseTag(""), null)
  assert.equal(parseReleaseTag(null), null)
  assert.equal(parseReleaseTag(123), null)
})

test("parseSemver and compareSemver compare numerically across major, minor, and patch", () => {
  assert.deepEqual(parseSemver("0.1.7"), [0, 1, 7])
  assert.equal(parseSemver("0.1.7-alpha.1"), null)
  assert.equal(compareSemver("0.1.8", "0.1.7"), 1)
  assert.equal(compareSemver("0.1.10", "0.1.9"), 1)
  assert.equal(compareSemver("0.2.0", "0.1.99"), 1)
  assert.equal(compareSemver("1.0.0", "0.99.99"), 1)
  assert.equal(compareSemver("0.1.7", "0.1.7"), 0)
  assert.equal(compareSemver("0.1.6", "0.1.7"), -1)
  assert.equal(compareSemver("0.1.9", "0.1.10"), -1)
  assert.equal(compareSemver("0.1.8-rc.1", "0.1.7"), null)
  assert.equal(compareSemver("0.1.8", "invalid"), null)

  assert.equal(isNewerVersion("0.1.8", "0.1.7"), true)
  assert.equal(isNewerVersion("0.1.10", "0.1.9"), true)
  assert.equal(isNewerVersion("0.1.7", "0.1.7"), false)
  assert.equal(isNewerVersion("0.1.6", "0.1.7"), false)
  assert.equal(isNewerVersion("0.1.8-beta.1", "0.1.7"), false)
})

test("platform normalization and OS-specific install commands", () => {
  assert.equal(normalizePlatform("darwin"), "darwin")
  assert.equal(normalizePlatform("linux"), "linux")
  assert.equal(normalizePlatform("win32"), "win32")
  assert.equal(normalizePlatform("freebsd"), "darwin")

  assert.equal(installCommandForPlatform("darwin"), UNIX_INSTALL_COMMAND)
  assert.equal(installCommandForPlatform("linux"), UNIX_INSTALL_COMMAND)
  assert.equal(installCommandForPlatform("win32"), WINDOWS_INSTALL_COMMAND)
})

test("sanitizeReleaseUrl enforces GitHub releases prefix and falls back safely", () => {
  assert.equal(
    sanitizeReleaseUrl("https://github.com/johnpolacek/d20adventures.com/releases/tag/desktop-v0.1.8", "desktop-v0.1.8"),
    "https://github.com/johnpolacek/d20adventures.com/releases/tag/desktop-v0.1.8"
  )
  assert.equal(
    sanitizeReleaseUrl("https://evil.example/releases/tag/desktop-v0.1.8", "desktop-v0.1.8"),
    "https://github.com/johnpolacek/d20adventures.com/releases/tag/desktop-v0.1.8"
  )
  assert.equal(
    sanitizeReleaseUrl("https://github.com/johnpolacek/d20adventures.com/releases/../issues", "desktop-v0.1.8"),
    "https://github.com/johnpolacek/d20adventures.com/releases/tag/desktop-v0.1.8"
  )
})

test("checkUpdate reports an available update and sends required GitHub headers and timeout signal", async () => {
  let seenUrl = ""
  let seenHeaders: Record<string, string> = {}
  let hasSignal = false
  const fetchImpl = mockFetch(
    200,
    {
      tag_name: "desktop-v0.1.8",
      html_url: "https://github.com/johnpolacek/d20adventures.com/releases/tag/desktop-v0.1.8",
      draft: false,
      prerelease: false,
    },
    (url, init) => {
      seenUrl = url
      seenHeaders = (init?.headers ?? {}) as Record<string, string>
      hasSignal = init?.signal instanceof AbortSignal
    }
  )
  const result = await checkUpdate({ currentVersion: "0.1.7", platform: "darwin", fetchImpl })
  assert.equal(seenUrl, GITHUB_LATEST_RELEASE_URL)
  assert.equal(seenHeaders.Accept, "application/vnd.github+json")
  assert.equal(seenHeaders["User-Agent"], "D20-Adventures-Desktop/0.1.7")
  assert.equal(hasSignal, true)
  assert.deepEqual(result, {
    currentVersion: "0.1.7",
    latestVersion: "0.1.8",
    updateAvailable: true,
    releaseUrl: "https://github.com/johnpolacek/d20adventures.com/releases/tag/desktop-v0.1.8",
    installCommand: UNIX_INSTALL_COMMAND,
    platform: "darwin",
  })
})

test("checkUpdate returns Windows PowerShell command on win32 and shell command on linux", async () => {
  const fetchImpl = mockFetch(200, {
    tag_name: "desktop-v0.2.0",
    html_url: "https://github.com/johnpolacek/d20adventures.com/releases/tag/desktop-v0.2.0",
  })
  const win = await checkUpdate({ currentVersion: "0.1.7", platform: "win32", fetchImpl })
  assert.equal(win.platform, "win32")
  assert.equal(win.installCommand, WINDOWS_INSTALL_COMMAND)
  assert.equal(win.updateAvailable, true)

  const linux = await checkUpdate({ currentVersion: "0.1.7", platform: "linux", fetchImpl })
  assert.equal(linux.platform, "linux")
  assert.equal(linux.installCommand, UNIX_INSTALL_COMMAND)
  assert.equal(linux.updateAvailable, true)
})

test("checkUpdate reports no update when latest equals or is older than current", async () => {
  const same = await checkUpdate({
    currentVersion: "0.1.7",
    platform: "darwin",
    fetchImpl: mockFetch(200, { tag_name: "desktop-v0.1.7" }),
  })
  assert.equal(same.updateAvailable, false)
  assert.equal(same.latestVersion, "0.1.7")

  const older = await checkUpdate({
    currentVersion: "0.1.7",
    platform: "darwin",
    fetchImpl: mockFetch(200, { tag_name: "desktop-v0.1.6" }),
  })
  assert.equal(older.updateAvailable, false)
  assert.equal(older.latestVersion, "0.1.6")
})

test("checkUpdate ignores prerelease, draft, and malformed tags silently", async () => {
  const prereleaseFlag = await checkUpdate({
    currentVersion: "0.1.7",
    platform: "darwin",
    fetchImpl: mockFetch(200, { tag_name: "desktop-v0.1.8", prerelease: true }),
  })
  assert.equal(prereleaseFlag.updateAvailable, false)
  assert.equal(prereleaseFlag.latestVersion, null)

  const draftFlag = await checkUpdate({
    currentVersion: "0.1.7",
    platform: "darwin",
    fetchImpl: mockFetch(200, { tag_name: "desktop-v0.1.8", draft: true }),
  })
  assert.equal(draftFlag.updateAvailable, false)
  assert.equal(draftFlag.latestVersion, null)

  const prereleaseTag = await checkUpdate({
    currentVersion: "0.1.7",
    platform: "darwin",
    fetchImpl: mockFetch(200, { tag_name: "desktop-v0.1.8-rc.1" }),
  })
  assert.equal(prereleaseTag.updateAvailable, false)
  assert.equal(prereleaseTag.latestVersion, null)

  const malformedTag = await checkUpdate({
    currentVersion: "0.1.7",
    platform: "darwin",
    fetchImpl: mockFetch(200, { tag_name: "site-v1.0.0" }),
  })
  assert.equal(malformedTag.updateAvailable, false)
  assert.equal(malformedTag.latestVersion, null)
})

test("checkUpdate falls back silently on offline, timeout, rate limit, and invalid JSON", async () => {
  const offline = await checkUpdate({
    currentVersion: "0.1.7",
    platform: "darwin",
    fetchImpl: (async () => {
      throw new TypeError("fetch failed")
    }) as typeof fetch,
  })
  assert.equal(offline.updateAvailable, false)
  assert.equal(offline.latestVersion, null)
  assert.equal(offline.releaseUrl, null)

  const timedOut = await checkUpdate({
    currentVersion: "0.1.7",
    platform: "darwin",
    timeoutMs: 25,
    fetchImpl: ((_input: Parameters<typeof fetch>[0], init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(init.signal?.reason ?? new Error("aborted")))
      })) as typeof fetch,
  })
  assert.equal(timedOut.updateAvailable, false)
  assert.equal(timedOut.latestVersion, null)

  const rateLimited = await checkUpdate({
    currentVersion: "0.1.7",
    platform: "darwin",
    fetchImpl: mockFetch(403, { message: "API rate limit exceeded" }),
  })
  assert.equal(rateLimited.updateAvailable, false)
  assert.equal(rateLimited.latestVersion, null)

  const badJson = await checkUpdate({
    currentVersion: "0.1.7",
    platform: "darwin",
    fetchImpl: mockFetch(200, "not-json"),
  })
  assert.equal(badJson.updateAvailable, false)
  assert.equal(badJson.latestVersion, null)
})
