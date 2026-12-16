// Check, update, and prune old local Baku installations.
//
//   pnpm exec tsx asset-library/props/baku-update.ts --check   # check only (no install, no prune)
//   pnpm exec tsx asset-library/props/baku-update.ts           # check, run `ba update --notes` if newer, prune old versions
//
// Refuses to prune old versions while any Baku daemon is running (`ba daemon list` count > 0).

import { execFileSync } from "node:child_process"
import { existsSync, readdirSync, realpathSync, rmSync, statSync } from "node:fs"
import { homedir } from "node:os"
import { join, resolve } from "node:path"

type DaemonList = { count: number; sessions: Array<{ name?: string }> }
type UpdateCheck = {
  installed?: string
  latest?: string
  update_available?: boolean
  prefix?: string
}

const args = process.argv.slice(2)
const checkOnly = args.includes("--check")
const help = args.includes("--help") || args.includes("-h")

if (help) {
  console.log("Usage:")
  console.log("  pnpm exec tsx asset-library/props/baku-update.ts [--check]")
  console.log("")
  console.log("Checks for a newer Baku CLI (`ba update --check`), installs it with")
  console.log("`ba update --notes` when available, and removes old versions under")
  console.log("~/.local/share/baku/versions/ once no Baku daemons are running.")
  process.exit(0)
}

function runBa(baArgs: string[], inherit = false): string {
  try {
    const out = execFileSync("ba", baArgs, {
      encoding: "utf8",
      stdio: inherit ? "inherit" : ["ignore", "pipe", "pipe"],
    })
    return out ?? ""
  } catch (err) {
    const e = err as { code?: string; stderr?: string; message?: string }
    if (e.code === "ENOENT") {
      console.error("Baku (`ba`) is not installed on PATH.")
      process.exit(1)
    }
    if (e.stderr) console.error(e.stderr.trim())
    else console.error(e.message ?? String(err))
    process.exit(1)
  }
}

function listDaemons(): DaemonList {
  const raw = runBa(["daemon", "list"]).trim()
  return JSON.parse(raw) as DaemonList
}

function dirBytes(dir: string): number {
  let total = 0
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isSymbolicLink()) continue
    if (entry.isDirectory()) total += dirBytes(full)
    else if (entry.isFile()) total += statSync(full).size
  }
  return total
}

function pruneOldVersions(prefix: string): { removed: string[]; freedMb: number } {
  const currentLink = join(prefix, "current")
  const versionsDir = join(prefix, "versions")
  if (!existsSync(currentLink) || !existsSync(versionsDir)) {
    return { removed: [], freedMb: 0 }
  }

  const activeDir = realpathSync(currentLink)
  const versionsRoot = realpathSync(versionsDir)
  const removed: string[] = []
  let freedBytes = 0

  for (const entry of readdirSync(versionsRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const candidate = resolve(versionsRoot, entry.name)
    if (candidate === activeDir) continue
    freedBytes += dirBytes(candidate)
    rmSync(candidate, { recursive: true, force: true })
    removed.push(entry.name)
  }

  return { removed, freedMb: Math.round(freedBytes / (1024 * 1024)) }
}

function main() {
  const daemons = listDaemons()
  const check = JSON.parse(runBa(["update", "--check"]).trim()) as UpdateCheck
  const prefix = process.env.BAKU_PREFIX || check.prefix || join(homedir(), ".local", "share", "baku")
  const installed = check.installed ?? "unknown"
  const latest = check.latest ?? "unknown"

  if (checkOnly) {
    console.log(
      check.update_available
        ? `Baku update available: ${installed} -> ${latest} (running daemons: ${daemons.count})`
        : `Baku is up to date (${installed}; running daemons: ${daemons.count})`,
    )
    return
  }

  if (check.update_available) {
    if (daemons.count > 0) {
      console.error(
        `Baku ${latest} is available (installed ${installed}), but ${daemons.count} daemon(s) are running. Stop your session first, then re-run.`,
      )
      process.exit(1)
    }
    console.log(`Updating Baku ${installed} -> ${latest}...`)
    runBa(["update", "--notes"], true)
  } else {
    console.log(`Baku is up to date (${installed}).`)
  }

  const afterDaemons = listDaemons()
  if (afterDaemons.count > 0) {
    console.log(`Skipping old-version cleanup (${afterDaemons.count} running daemon(s)).`)
    return
  }

  const { removed, freedMb } = pruneOldVersions(prefix)
  if (removed.length > 0) {
    console.log(`Removed old Baku version(s): ${removed.join(", ")} (~${freedMb} MB freed).`)
  } else {
    console.log("No old Baku versions to remove.")
  }
}

main()
