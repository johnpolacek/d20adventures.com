// Diagnostic script for human hosts and AI setup agents.
// Usage:
//   pnpm host:doctor          (human-readable checklist)
//   pnpm host:doctor --json   (machine-readable JSON for AI agents)

import { spawnSync } from "node:child_process"
import { existsSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"
import { locateBlender, locatePainter, probeFigureCapabilities } from "../runtime/capabilities"
import { locate } from "../runtime/cli.mjs"

const GM_PROVIDERS = ["claude", "codex", "grok", "antigravity", "opencode"] as const

function tauriDataDirs(): string[] {
  const dirs: string[] = []
  if (process.env.D20_DATA_DIR) dirs.push(process.env.D20_DATA_DIR)
  const home = homedir()
  if (process.platform === "darwin") {
    dirs.push(
      join(home, "Library", "Application Support", "com.d20adventures.desktop"),
      join(home, "Library", "Application Support", "com.d20adventures.desktop.dev")
    )
  } else if (process.platform === "win32") {
    const appData = process.env.APPDATA ?? join(home, "AppData", "Roaming")
    dirs.push(join(appData, "com.d20adventures.desktop"), join(appData, "com.d20adventures.desktop.dev"))
  } else {
    const xdg = process.env.XDG_DATA_HOME ?? join(home, ".local", "share")
    dirs.push(join(xdg, "com.d20adventures.desktop"), join(xdg, "com.d20adventures.desktop.dev"))
  }
  return dirs
}

function hasStoredFalKey(): boolean {
  if (process.env.FAL_KEY?.trim()) return true
  return tauriDataDirs().some((dir) => existsSync(join(dir, "fal-key")) || existsSync(join(dir, "fal-key.dev")))
}

function blenderVersion(path: string | null): string | null {
  if (!path) return null
  const res = spawnSync(path, ["-b", "--version"], { encoding: "utf8", timeout: 10_000 })
  if (res.status !== 0) return null
  return res.stdout.split("\n")[0]?.trim() || "detected"
}

function blenderInstallHint(platform: NodeJS.Platform): string {
  if (platform === "darwin") return "brew install --cask blender"
  if (platform === "win32") return "winget install BlenderFoundation.Blender"
  return "sudo apt install blender  # or: sudo snap install blender --classic"
}

const nodeMajor = Number(process.versions.node.split(".")[0]) || 0
const nodeOk = nodeMajor >= 24
const providers = GM_PROVIDERS.filter((name) => {
  try {
    locate(name)
    return true
  } catch {
    return false
  }
})
const blenderPath = locateBlender()
const bVersion = blenderVersion(blenderPath)
const painter = locatePainter()
const falConfigured = hasStoredFalKey()
const caps = probeFigureCapabilities({
  falKeyConfigured: falConfigured,
  findBlender: () => blenderPath,
  findPainter: () => painter,
})

const nextSteps: { tier: "host" | "variant" | "sculpt"; item: string; action: string }[] = []
if (!nodeOk) nextSteps.push({ tier: "host", item: "Node.js 24+", action: `Current Node is v${process.versions.node}. Install Node.js 24 or newer.` })
if (!providers.length) nextSteps.push({ tier: "host", item: "GM CLI", action: "Install and sign in to claude, codex, grok, antigravity, or opencode." })
if (!caps.blender.available) nextSteps.push({ tier: "variant", item: "Blender", action: `Install Blender: ${blenderInstallHint(process.platform)}` })
if (!caps.fal.configured) {
  nextSteps.push({
    tier: "sculpt",
    item: "fal.ai API key",
    action: "Open D20 Adventures -> Settings -> 3D Figure Tools -> paste your fal.ai key (stored 0600 on disk; never paste keys into chat or git).",
  })
}

const report = {
  os: process.platform,
  arch: process.arch,
  node: { version: process.versions.node, ok: nodeOk },
  tiers: {
    host: nodeOk && providers.length > 0,
    stock3d: nodeOk && providers.length > 0,
    variant: nodeOk && providers.length > 0 && caps.variant,
    sculpt: nodeOk && providers.length > 0 && caps.sculpt,
  },
  checks: {
    gmProviders: providers,
    blender: { available: caps.blender.available, path: caps.blender.path ?? null, version: bVersion },
    imageCli: { available: caps.painter.available, provider: caps.painter.provider ?? null },
    falKey: { configured: caps.fal.configured },
  },
  nextSteps,
  docs: "docs/host-setup.md",
}

if (process.argv.includes("--json")) {
  console.log(JSON.stringify(report, null, 2))
} else {
  const mark = (ok: boolean) => (ok ? "✓" : "✗")
  console.log("D20 Adventures Host Doctor")
  console.log("──────────────────────────")
  console.log(`${mark(nodeOk)} Node.js        v${process.versions.node} ${nodeOk ? "(ok)" : "(needs >= 24)"}`)
  console.log(`${mark(providers.length > 0)} GM CLI         ${providers.length ? providers.join(", ") : "none detected"}`)
  console.log(`${mark(caps.blender.available)} Blender        ${caps.blender.available ? `${bVersion ?? "detected"} (${caps.blender.path})` : "not found"}`)
  console.log(`${mark(caps.painter.available)} Image CLI      ${caps.painter.available ? `${caps.painter.provider} (optional, $0 faces/sheets)` : "not found (optional)"}`)
  console.log(`${mark(caps.fal.configured)} fal API key    ${caps.fal.configured ? "configured" : "not set (optional, for bespoke 3D sculpts)"}`)
  console.log("")
  console.log("Ready tiers:")
  console.log(`  ${mark(report.tiers.host)} Tier 1 · Host & stock 3D figures ($0, instant)`)
  console.log(`  ${mark(report.tiers.variant)} Tier 2 · $0 Blender recolor + face variants`)
  console.log(`  ${mark(report.tiers.sculpt)} Tier 3 · Bespoke fal + Blender 3D sculpts`)
  if (nextSteps.length) {
    console.log("\nNext steps:")
    for (const step of nextSteps) console.log(`  [${step.tier}] ${step.item}: ${step.action}`)
  }
  console.log("\nGuide: docs/host-setup.md")
}

process.exit(report.tiers.host ? 0 : 1)
