// Removes the worktrees T3 Code made for threads that settled 3 days ago or more. Branches stay, so no commit is lost.
// A worktree is kept, and named, when it holds unsaved changes, commits on no branch, or an ignored file that a setup
// did not make. It is also kept while a thread, an enabled schedule or a running process uses it. If T3 Code's records
// cannot be read, nothing is removed. Worktrees made by `pnpm wt:create` are left alone, since each has its own database.

import { execFileSync } from "node:child_process"
import { existsSync, realpathSync, statSync } from "node:fs"
import { homedir } from "node:os"
import { basename, join } from "node:path"
import { DatabaseSync } from "node:sqlite"

const DAY = 24 * 60 * 60 * 1000
const T3_WORKTREES = join(homedir(), ".t3/worktrees/d20adventures.com")
const T3_RECORDS = join(homedir(), ".t3/userdata/statev2.sqlite")
// What an install, a build or scripts/night/setup.sh puts in a worktree, and can make again.
const REMADE =
  /(^|\/)(node_modules|\.next|\.turbo)(\/|$)|\.tsbuildinfo$|(^|\/)\.DS_Store$|^build\/$|^next-env\.d\.ts$|^convex\/_generated\/|^apps\/desktop\/(public|dist|src-tauri\/(resources|target))\/|^\.(agents|claude)\/skills\//

export type Use = { path: string; settledAt: string | null; scheduled: boolean }

const git = (cwd: string, ...args: string[]) => execFileSync("git", ["-C", cwd, ...args], { maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "pipe"] }).toString()

function usesInT3(): Use[] {
  const db = new DatabaseSync(T3_RECORDS, { readOnly: true })
  try {
    const rows = db
      .prepare(
        `select json_extract(t.payload_json, '$.worktreePath') as path, coalesce(json_extract(t.payload_json, '$.settledAt'), t.archived_at) as settledAt,
          exists (select 1 from scheduled_tasks s where s.enabled = 1 and s.thread_id = t.thread_id) as scheduled
        from orchestration_v2_projection_threads t
        where t.deleted_at is null and json_extract(t.payload_json, '$.worktreePath') is not null`
      )
      .all() as { path: string; settledAt: string | null; scheduled: number }[]
    return rows.map((r) => ({ ...r, scheduled: r.scheduled === 1 }))
  } finally {
    db.close()
  }
}

/** The folders that running processes work in. */
function openFolders(): string[] {
  let out: string
  try {
    out = execFileSync("/usr/sbin/lsof", ["-nP", "-a", "-d", "cwd", "-Fn", "-u", String(process.getuid?.())], { maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] }).toString()
  } catch (e) {
    // lsof exits 1 when it cannot see some process, and still prints the rest.
    out = (e as { stdout?: Buffer }).stdout?.toString() ?? ""
  }
  if (!out) throw new Error("could not tell which folders are in use")
  return out.split("\n").filter((l) => l.startsWith("n")).map((l) => l.slice(1))
}

/** Why a worktree must stay, or null when it can go. */
export function reasonToKeep(path: string, uses: Use[], open: string[], now = Date.now(), days = 3): string | null {
  const cutoff = now - days * DAY
  const mine = uses.filter((u) => u.path === path)
  if (mine.some((u) => u.scheduled)) return "a schedule runs in it"
  if (mine.some((u) => !u.settledAt)) return "a thread is still open in it"
  if (mine.some((u) => !(Date.parse(u.settledAt ?? "") <= cutoff))) return `its thread settled less than ${days} days ago`
  if (statSync(join(git(path, "rev-parse", "--absolute-git-dir").trim(), "logs/HEAD")).mtimeMs > cutoff) return `it was used less than ${days} days ago`
  if (open.some((folder) => folder === path || folder.startsWith(`${path}/`))) return "a process is running in it"
  // --no-optional-locks, so that looking does not write to the worktree.
  const status = git(path, "--no-optional-locks", "status", "--porcelain", "-z", "--ignored").split("\0").filter(Boolean)
  if (status.some((l) => !l.startsWith("!! "))) return "it holds uncommitted changes"
  const extra = status.map((l) => l.slice(3)).filter((file) => !REMADE.test(file))
  if (extra.length) return `git ignores files in it that may matter: ${extra.slice(0, 5).join(", ")}`
  if (!git(path, "for-each-ref", "--contains", "HEAD", "--count=1", "refs/heads", "refs/remotes").trim()) return "its commits are on no branch"
  return null
}

export function pruneWorktrees({ dry = false, root = process.cwd(), within = T3_WORKTREES, uses = usesInT3, open = openFolders } = {}) {
  const removed: string[] = []
  const kept: string[] = []
  if (!existsSync(within)) return { removed, kept }
  const inside = `${realpathSync(within)}/`
  const paths = git(root, "worktree", "list", "--porcelain")
    .split("\n")
    .filter((l) => l.startsWith("worktree "))
    .map((l) => l.slice(9))
    .filter((path) => existsSync(path) && realpathSync(path).startsWith(inside))
  if (!paths.length) return { removed, kept }
  const used = uses()
  const folders = open()
  for (const path of paths) {
    const why = reasonToKeep(path, used, folders)
    if (why) {
      console.log(`kept worktree ${basename(path)}: ${why}`)
      kept.push(path)
      continue
    }
    // Never --force, so git refuses if something changed since the look above.
    if (!dry) git(root, "worktree", "remove", path)
    console.log(`${dry ? "would remove" : "removed"} worktree ${basename(path)}`)
    removed.push(path)
  }
  return { removed, kept }
}
