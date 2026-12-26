import assert from "node:assert/strict"
import test from "node:test"
import {
  classifyReleaseAsset,
  getDesktopReleaseDownloads,
  getLatestDesktopRelease,
  summarizeDesktopMetrics,
  summarizeDesktopReleases,
} from "./releases"

test("classifyReleaseAsset categorizes desktop installers and ignores metadata files", () => {
  assert.equal(classifyReleaseAsset("D20-Adventures_0.1.9_aarch64.dmg"), "mac")
  assert.equal(classifyReleaseAsset("D20-Adventures_aarch64.app.tar.gz"), "mac")
  assert.equal(classifyReleaseAsset("D20-Adventures_0.1.9_x64-setup.exe"), "windows")
  assert.equal(classifyReleaseAsset("D20-Adventures_0.1.9_x64_en-US.msi"), "windows")
  assert.equal(classifyReleaseAsset("D20-Adventures_0.1.9_amd64.AppImage"), "linux")
  assert.equal(classifyReleaseAsset("D20-Adventures_0.1.9_amd64.deb"), "linux")
  assert.equal(classifyReleaseAsset("D20-Adventures_0.1.9_aarch64.dmg.sig"), "other")
  assert.equal(classifyReleaseAsset("checksums.sha256"), "other")
  assert.equal(classifyReleaseAsset("latest.json"), "other")
})

test("summarizeDesktopReleases totals binary downloads per platform and ignores drafts/prereleases", () => {
  const summary = summarizeDesktopReleases([
    {
      tag_name: "desktop-v0.2.0-rc.1",
      prerelease: true,
      assets: [{ name: "D20-Adventures_0.2.0-rc.1_aarch64.dmg", download_count: 99 }],
    },
    {
      tag_name: "desktop-v0.1.9",
      draft: false,
      prerelease: false,
      published_at: "2026-12-25T12:00:00Z",
      assets: [
        { name: "D20-Adventures_0.1.9_aarch64.dmg", download_count: 14 },
        { name: "D20-Adventures_0.1.9_aarch64.dmg.sig", download_count: 14 },
        { name: "D20-Adventures_0.1.9_x64-setup.exe", download_count: 5 },
      ],
    },
    {
      tag_name: "desktop-v0.1.8",
      draft: false,
      prerelease: false,
      published_at: "2026-12-20T12:00:00Z",
      assets: [
        { name: "D20-Adventures_0.1.8_aarch64.dmg", download_count: 7 },
        { name: "D20-Adventures_0.1.8_amd64.AppImage", download_count: 2 },
      ],
    },
    {
      tag_name: "site-v1.0.0",
      assets: [{ name: "bundle.tar.gz", download_count: 50 }],
    },
  ])

  assert.equal(summary.releaseCount, 2)
  assert.equal(summary.totalDownloads, 28)
  assert.deepEqual(summary.byPlatform, { mac: 21, windows: 5, linux: 2, other: 14 })
  assert.deepEqual(summary.latest, {
    tag: "desktop-v0.1.9",
    version: "0.1.9",
    downloads: 19,
    publishedAt: "2026-12-25T12:00:00Z",
  })
})

test("getLatestDesktopRelease and getDesktopReleaseDownloads sanitize URLs and degrade on failures", async () => {
  const latestOk = await getLatestDesktopRelease(
    (async () =>
      new Response(
        JSON.stringify({
          tag_name: "desktop-v0.1.9",
          html_url: "https://evil.example/hijack",
          published_at: "2026-12-25T12:00:00Z",
          draft: false,
          prerelease: false,
        }),
        { status: 200 }
      )) as typeof fetch
  )
  assert.deepEqual(latestOk, {
    tag_name: "desktop-v0.1.9",
    version: "0.1.9",
    html_url: "https://github.com/johnpolacek/d20adventures.com/releases/tag/desktop-v0.1.9",
    published_at: "2026-12-25T12:00:00Z",
    draft: false,
    prerelease: false,
  })

  const failedDownloads = await getDesktopReleaseDownloads(
    (async () => new Response("rate limited", { status: 403 })) as typeof fetch
  )
  assert.equal(failedDownloads, null)
})

test("summarizeDesktopMetrics aggregates 30d totals and 7d windows by kind, platform, and version", () => {
  const summary = summarizeDesktopMetrics(
    [
      { day: "2026-12-26", kind: "install_script", platform: "unix", count: 4 },
      { day: "2026-12-24", kind: "install_script", platform: "windows", count: 2 },
      { day: "2026-12-10", kind: "install_script", platform: "unix", count: 9 },
      { day: "2026-12-26", kind: "version_check", platform: "darwin", version: "0.1.9", count: 11 },
      { day: "2026-12-25", kind: "version_check", platform: "win32", version: "0.1.8", count: 3 },
      { day: "2026-12-05", kind: "version_check", platform: "linux", version: "0.1.7", count: 5 },
    ],
    "2026-12-20"
  )

  assert.equal(summary.installTotal, 15)
  assert.equal(summary.installWeek, 6)
  assert.deepEqual(summary.installByPlatform, { unix: 13, windows: 2 })
  assert.equal(summary.versionChecksTotal, 19)
  assert.equal(summary.versionChecksWeek, 14)
  assert.deepEqual(summary.versionByPlatform, { darwin: 11, win32: 3, linux: 5 })
  assert.deepEqual(summary.versionCounts, { "0.1.9": 11, "0.1.8": 3, "0.1.7": 5 })
})
