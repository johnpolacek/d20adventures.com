// Cross-session lock for memory-heavy commands (Blender, Playwright, Next build, 4K texture pipelines) on an 8 GB Mac.
// Serializes heavy spikes across concurrent CLI sessions instead of thrashing swap, and caps Node/sharp memory.
//
//   node scripts/heavy-lock.mjs <label> [--skip=arg1,arg2] -- <command> [args...]
//
// Waiters run in the order they came. A script people start directly calls holdHeavyLock(label) instead.
// Set D20_NO_HEAVY_LOCK=1 to bypass. Nested invocations pass through via D20_HEAVY_LOCK_HELD=1.

import { spawn } from "node:child_process"
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

// One path for the whole Mac. A sandbox or a one-chrome job has a TMPDIR of its own, and would wait on a lock of its own.
const SHARED = process.platform === "win32" ? join(tmpdir(), "d20-heavy.lock") : `/tmp/d20-heavy-${process.getuid()}.lock`
export const LOCK_DIR = process.env.D20_HEAVY_LOCK || SHARED
const OWNER_FILE = join(LOCK_DIR, "owner.json")
const QUEUE_DIR = `${LOCK_DIR}.queue`
const POLL_MS = Number(process.env.D20_HEAVY_POLL_MS) || 500
const SLEEP = (ms) => new Promise((r) => setTimeout(r, ms))

function alive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (err) {
    return err?.code === "EPERM"
  }
}

function readOwner() {
  try {
    return JSON.parse(readFileSync(OWNER_FILE, "utf8"))
  } catch {
    return null
  }
}

// Moves the lock folder aside before deleting it, so nobody can take the lock halfway through the delete.
function discardLock() {
  const aside = `${LOCK_DIR}.old-${process.pid}`
  try {
    renameSync(LOCK_DIR, aside)
  } catch {
    return
  }
  rmSync(aside, { recursive: true, force: true })
}

// Set while holdHeavyLock has the lock, so release takes back only a flag this process raised.
let raised = false

export function release() {
  if (readOwner()?.pid === process.pid) discardLock()
  if (raised) delete process.env.D20_HEAVY_LOCK_HELD
  raised = false
}

// Takes the lock in one step: the folder arrives with its owner already written, so no one sees a lock without one.
function take(label) {
  const ready = `${LOCK_DIR}.new-${process.pid}`
  rmSync(ready, { recursive: true, force: true })
  mkdirSync(ready, { recursive: true })
  writeFileSync(join(ready, "owner.json"), `${JSON.stringify({ pid: process.pid, label, startedAt: new Date().toISOString() })}\n`)
  try {
    renameSync(ready, LOCK_DIR)
    return true
  } catch (err) {
    rmSync(ready, { recursive: true, force: true })
    if (err?.code !== "ENOTEMPTY" && err?.code !== "EEXIST") throw err
    return false
  }
}

// Live tickets, oldest first. A ticket is an empty file named by arrival time and pid.
function queue() {
  const live = []
  for (const name of readdirSync(QUEUE_DIR).sort()) {
    if (alive(Number(name.split("-")[1]))) live.push(name)
    else rmSync(join(QUEUE_DIR, name), { force: true })
  }
  return live
}

/** Who has the lock and the pids waiting for it, oldest first. For `one-chrome status`. */
export const lockState = () => ({ owner: readOwner(), waiting: existsSync(QUEUE_DIR) ? queue().map((name) => Number(name.split("-")[1])) : [] })

export async function acquire(label) {
  mkdirSync(QUEUE_DIR, { recursive: true })
  const ticket = `${String(Date.now()).padStart(15, "0")}-${process.pid}`
  writeFileSync(join(QUEUE_DIR, ticket), "")
  let announced = null
  let announcedAt = 0
  let ownerless = 0
  try {
    for (;;) {
      const ahead = queue().indexOf(ticket)
      // Only the oldest waiter may take the lock or clear a dead owner's, so waiters run in the order they came.
      if (ahead <= 0) {
        if (take(label)) return
        const owner = readOwner()
        ownerless = owner ? 0 : ownerless + 1
        if (owner ? !alive(owner.pid) : ownerless > 10) {
          discardLock()
          continue
        }
      }
      const owner = readOwner()
      const key = `${owner?.pid}:${owner?.label}`
      if (owner && (announced !== key || Date.now() - announcedAt > 60_000)) {
        const held = Math.round((Date.now() - Date.parse(owner.startedAt)) / 1000)
        process.stderr.write(`[heavy-lock] ${label} waiting for ${owner.label} (pid ${owner.pid}, held ${held}s${ahead > 0 ? `, ${ahead} ahead in line` : ""})...\n`)
        announced = key
        announcedAt = Date.now()
      }
      await SLEEP(POLL_MS)
    }
  } finally {
    rmSync(join(QUEUE_DIR, ticket), { force: true })
  }
}

// For a script that people start directly: takes the lock inside its own process and lets go when it exits. A script that
// calls release() between batches waits its turn again on the next hold.
export async function holdHeavyLock(label) {
  if (process.env.D20_NO_HEAVY_LOCK === "1" || process.env.D20_HEAVY_LOCK_HELD === "1") return
  await acquire(label)
  process.env.D20_HEAVY_LOCK_HELD = "1"
  raised = true
  if (!process.listeners("exit").includes(release)) process.on("exit", release)
}

function cappedEnv(held) {
  const env = { ...process.env }
  if (held) env.D20_HEAVY_LOCK_HELD = "1"
  if (!env.VIPS_CONCURRENCY) env.VIPS_CONCURRENCY = "2"
  const opts = env.NODE_OPTIONS ?? ""
  // 2 GB keeps sessions sharing this 8 GB Mac alive. Vercel's build machine has 8 GB to itself, and the build's type
  // check needs more than 2 GB, so it gets 6 GB there.
  const heap = env.VERCEL ? 6144 : 2048
  if (!opts.includes("--max-old-space-size")) env.NODE_OPTIONS = `${opts} --max-old-space-size=${heap}`.trim()
  return env
}

async function main() {
  const sep = process.argv.indexOf("--")
  if (sep < 3 || sep === process.argv.length - 1) {
    process.stderr.write("Usage: node scripts/heavy-lock.mjs <label> [--skip=a,b] -- <command> [args...]\n")
    process.exit(2)
  }
  const meta = process.argv.slice(2, sep)
  const label = meta[0]
  const skipArg = meta.find((a) => a.startsWith("--skip="))?.slice(7) ?? ""
  const skip = new Set(skipArg.split(",").filter(Boolean))
  const [cmd, ...cmdArgs] = process.argv.slice(sep + 1)

  const bypass =
    process.env.D20_NO_HEAVY_LOCK === "1" ||
    process.env.D20_HEAVY_LOCK_HELD === "1" ||
    (skip.size > 0 && cmdArgs.some((a) => skip.has(a)))

  let holding = false
  if (!bypass) {
    await acquire(label)
    holding = true
  }

  const child = spawn(cmd, cmdArgs, { stdio: "inherit", env: cappedEnv(holding || process.env.D20_HEAVY_LOCK_HELD === "1") })
  const forward = (sig) => {
    try {
      child.kill(sig)
    } catch {}
  }
  process.on("SIGINT", forward)
  process.on("SIGTERM", forward)

  const code = await new Promise((resolve) => {
    child.on("error", (err) => {
      process.stderr.write(`[heavy-lock] failed to launch ${cmd}: ${err.message}\n`)
      resolve(1)
    })
    child.on("close", (status, signal) => resolve(signal ? 128 : (status ?? 1)))
  })

  if (holding) release()
  process.exit(code)
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    release()
    process.stderr.write(`[heavy-lock] ${err instanceof Error ? err.message : String(err)}\n`)
    process.exit(1)
  })
}
