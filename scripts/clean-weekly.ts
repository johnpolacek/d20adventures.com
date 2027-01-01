// pnpm clean:weekly: the cleanup that runs by itself on Sundays at 7am, after the chat pictures
// (~/Library/LaunchAgents/com.johnpolacek.chats-media.plist, log in ~/Library/Logs/chats-media.log).
// `pnpm clean:space` runs it too. --dry says what would go.
//
//   Playtest pictures in apps/desktop/.logs, after 7 days: to the private bucket. `pnpm media:fetch <folder>` restores.
//   Lab art of 500 KB or more in public/stage-lab, after 30 days: the public bucket has it, and the dev site loads it
//     from there. `pnpm stage:sync --fetch public/stage-lab` restores it for a script that reads it from disk.
//   Next's dev build and cache, while no Next server or build is running.
//   T3 Code's worktrees, 3 days after their thread settled (scripts/worktrees-prune.ts).
//
// launchd gives no PATH to speak of, so this starts Node by its own path and not through pnpm.

import { execFileSync } from "node:child_process"
import { existsSync } from "node:fs"
import { rm } from "node:fs/promises"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { pruneWorktrees } from "./worktrees-prune"

process.chdir(resolve(fileURLToPath(import.meta.url), "../.."))
const dry = process.argv.includes("--dry")

const script = (file: string, ...args: string[]) =>
  execFileSync(process.execPath, ["--env-file-if-exists=.env", "--env-file-if-exists=.env.local", "--import", "tsx", file, ...args, ...(dry ? ["--dry"] : [])], { stdio: "inherit" })

/** pgrep exits 1 when nothing matches. Any other failure is an error, so a build is never taken for stopped. */
function nextIsRunning() {
  try {
    execFileSync("/usr/bin/pgrep", ["-f", "next(/dist/bin/next)? (dev|build)|next-server"], { stdio: "ignore" })
    return true
  } catch (e) {
    if ((e as { status?: number }).status === 1) return false
    throw e
  }
}

async function cleanNext() {
  if (nextIsRunning()) return console.log("skipped .next: a Next server or build is running")
  for (const dir of [".next/dev", ".next/cache"]) {
    if (!existsSync(dir)) continue
    const size = execFileSync("/usr/bin/du", ["-sh", dir]).toString().split("\t")[0].trim()
    if (!dry) await rm(dir, { recursive: true, force: true })
    console.log(`${dry ? "would remove" : "removed"} ${dir}, ${size}`)
  }
}

const steps: [string, () => unknown][] = [
  ["playtest pictures", () => existsSync("apps/desktop/.logs") && script("scripts/media-archive.ts", "apps/desktop/.logs", "--pictures", "--idle=7", "--prune")],
  ["lab art", () => existsSync("public/stage-lab") && script("scripts/stage-assets-sync.ts", "public/stage-lab", "--prune", "--idle=30")],
  ["the Next build", cleanNext],
  ["worktrees", () => pruneWorktrees({ dry })],
]

async function main() {
  for (const [what, step] of steps) {
    try {
      await step()
    } catch (e) {
      console.error(`could not finish ${what}, so what is left stays on disk: ${e instanceof Error ? e.message : e}`)
      process.exitCode = 1
    }
  }
}

void main()
