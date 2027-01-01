// Decides when a night agent may start, and which one. The night shift itself is plans/night-agents.md.
//
//   node scripts/night/gate.mjs wait --ignore <threadId>   waits up to 110 minutes, then prints one line of JSON
//   node scripts/night/gate.mjs now --ignore <threadId>    the same checks once, started nothing and wrote nothing
//   node scripts/night/gate.mjs started <job>              records a job as started, so the next one gets its turn
//
// state: "go" (start `job`), "wait" (run wait again), "closed" (past 6am), "on-pace" (no usage to spare), "done" (enough
// jobs for one night). It fails closed: if T3's threads or the usage cannot be read, it throws and nothing starts.

import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { homedir, tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { DatabaseSync } from "node:sqlite"
import { fileURLToPath } from "node:url"
import { LOCK_DIR } from "../heavy-lock.mjs"

const OPENS = 0
const CLOSES = 6
const QUIET_MS = 10 * 60_000
const POLL_MS = 60_000
const WAIT_MS = 110 * 60_000
const WEEK_MS = 7 * 24 * 3600_000
// The night may spend up to where an even pace puts the week at 6am. The least spare share worth a job, and where each
// window is left alone for John's own work.
const MIN_SPARE = 0.01
const WEEK_CAP = 0.95
const FIVE_HOUR_CAP = 0.7
const JOBS_A_NIGHT = 6
// When the week resets before 6am, what is unused is lost, so the night spends it all first, in playtests while there is
// this much to spend, and with no limit on jobs. The last percent stays, since calls past the plan are billed.
const RESET_WEEK_CAP = 0.99
const RESET_FIVE_HOUR_CAP = 0.9
const SPEND_DOWN = 0.03
// No job starts this close to the reset, or it would spend the new week.
const RESET_MARGIN_MS = 10 * 60_000
// A playtest may take half of what is spare, within these, and no more than it has time for before a reset. Claude reports whole percents and no tokens, so a percent's
// tokens are an estimate: five jobs, two of them playtests of 1M each, moved the week from 81% to 83% on 2027-01-01.
const TOKENS_A_PERCENT = 1_000_000
const PLAYTEST_MIN = 1_000_000
const PLAYTEST_MAX = 5_000_000
const PLAYTEST_TOKENS_A_MINUTE = 250_000
// Steps that leave some of the budget for the judge: 28 steps of play alone took 1M.
const TOKENS_A_STEP = 50_000

const ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)), "../..")
const STATE = join(ROOT, ".night/state.json")
const T3 = join(homedir(), ".t3/userdata/statev2.sqlite")
const ACTIVE = ["queued", "preparing", "starting", "running", "waiting"]
const ADVENTURES = ["covert-cargo", "welcome-to-kordavos", "the-midnight-summons"]
const PERSONAS = ["tactician", "munchkin", "faithful", "sneak", "staller"]

export const isOpen = (now) => now.getHours() >= OPENS && now.getHours() < CLOSES

function nextClose(now) {
  const close = new Date(now)
  close.setHours(CLOSES, 0, 0, 0)
  if (close <= now) close.setDate(close.getDate() + 1)
  return close.getTime()
}

/** The token cap and the steps for a playtest, from the share of the week that is spare and the minutes until a reset. */
export function playtestSize(spare, minutes = Number.POSITIVE_INFINITY) {
  const most = Math.min(PLAYTEST_MAX, (spare * 100 * TOKENS_A_PERCENT) / 2, minutes * PLAYTEST_TOKENS_A_MINUTE)
  const budget = Math.round(Math.max(PLAYTEST_MIN, most))
  return { budget, steps: Math.round(budget / TOKENS_A_STEP) }
}

/** What the plan's usage allows: "go", "on-pace", or "wait" for the five-hour window to clear or the week to reset. */
export function pace(limit, now) {
  const week = limit?.unifiedWindows?.seven_day
  const five = limit?.unifiedWindows?.five_hour
  if (typeof week?.utilization !== "number" || !week.resetsAt || typeof five?.utilization !== "number") throw new Error("Claude did not report its usage windows")
  const resets = week.resetsAt * 1000
  const goneAt = (at) => Math.min(1, Math.max(0, 1 - (resets - at) / WEEK_MS))
  const round = (share) => Math.round(share * 1000) / 1000
  const close = nextClose(now)
  const resetAhead = resets > now.getTime() && resets <= close
  const resetBehind = resets - WEEK_MS >= close - (CLOSES - OPENS) * 3600_000
  const target = resetAhead ? RESET_WEEK_CAP : Math.min(WEEK_CAP, goneAt(close))
  const spare = round(Math.max(0, target - week.utilization))
  const facts = { weekUsed: week.utilization, weekGone: round(goneAt(now.getTime())), target: round(target), spare, resetsAt: new Date(resets).toISOString(), resetNight: resetAhead || resetBehind, fiveHourUsed: five.utilization }
  if (limit.isUsingOverage || spare < MIN_SPARE) return resetAhead ? { state: "wait", why: "the week is spent until it resets", ...facts } : { state: "on-pace", ...facts }
  if (resetAhead && resets - now.getTime() < RESET_MARGIN_MS) return { state: "wait", why: "the week is about to reset", ...facts }
  if (five.utilization >= (resetAhead ? RESET_FIVE_HOUR_CAP : FIVE_HOUR_CAP)) return { state: "wait", why: "the five-hour window is nearly used", ...facts }
  return { state: "go", ...facts, ...(resetAhead ? { minutesToReset: Math.floor((resets - now.getTime()) / 60_000) } : {}) }
}

/** The job that has waited longest, or a playtest when there is a week to spend before it resets, since it spends the
 * most. The bug hunter only has work when there are commits it has not read. */
export function nextJob(state, head, plan = {}) {
  const spendDown = plan.minutesToReset !== undefined && plan.spare >= SPEND_DOWN
  const jobs = spendDown ? ["playtester"] : ["bug-hunter", "playtester", "rules-auditor"].filter((job) => job !== "bug-hunter" || state.reviewed !== head)
  const job = jobs.sort((a, b) => (state.last?.[a] ?? 0) - (state.last?.[b] ?? 0))[0]
  if (job === "bug-hunter") return { job, since: state.reviewed ?? null, head }
  if (job === "rules-auditor") return { job }
  const n = state.playtests ?? 0
  return { job, adventure: ADVENTURES[n % ADVENTURES.length], persona: PERSONAS[n % PERSONAS.length], ...playtestSize(plan.spare ?? 0, plan.minutesToReset) }
}

// A night ends at six, so its jobs all start on one date.
const nightOf = (now) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`
const readState = () => (existsSync(STATE) ? JSON.parse(readFileSync(STATE, "utf8")) : {})
const git = (...args) => execFileSync("git", ["-C", ROOT, ...args], { encoding: "utf8" }).trim()

/** Threads at work in any project, less the caller's own. One that waits on an answer from John is not at work. */
function busyThreads(ignore) {
  const db = new DatabaseSync(T3, { readOnly: true })
  try {
    const marks = ACTIVE.map(() => "?").join(",")
    const busy = db
      .prepare(
        `SELECT DISTINCT t.title FROM orchestration_v2_projection_runs r JOIN orchestration_v2_projection_threads t USING (thread_id)
         WHERE r.status IN (${marks}) AND r.thread_id <> ? AND t.deleted_at IS NULL
         AND NOT EXISTS (SELECT 1 FROM orchestration_v2_projection_runtime_requests q WHERE q.thread_id = r.thread_id AND q.status = 'pending')`
      )
      .all(...ACTIVE, ignore)
      .map((row) => row.title)
    // The shift's own jobs say nothing of whether John is at work.
    const last = db
      .prepare(
        `SELECT MAX(r.completed_at) AS at FROM orchestration_v2_projection_runs r JOIN orchestration_v2_projection_threads t USING (thread_id)
         WHERE r.thread_id <> ? AND t.title NOT LIKE 'Night: %'`
      )
      .get(ignore)?.at
    return { busy, quietMs: last ? Date.now() - Date.parse(last) : Number.POSITIVE_INFINITY }
  } finally {
    db.close()
  }
}

// A build or test in a terminal session outside T3 holds this lock.
function heavyJob() {
  const owner = join(LOCK_DIR, "owner.json")
  if (!existsSync(owner)) return false
  try {
    process.kill(JSON.parse(readFileSync(owner, "utf8")).pid, 0)
    return true
  } catch (err) {
    return err?.code === "EPERM"
  }
}

// The smallest call there is. Claude reports the plan's usage windows with every one.
function usage() {
  const args = ["-p", "Reply with ok", "--model", "haiku", "--output-format", "stream-json", "--verbose", "--tools", "", "--strict-mcp-config", "--no-session-persistence", "--setting-sources", ""]
  const out = execFileSync("claude", args, { cwd: tmpdir(), encoding: "utf8", timeout: 120_000, stdio: ["ignore", "pipe", "inherit"] })
  const event = out.split("\n").filter(Boolean).map((line) => JSON.parse(line)).find((e) => e.type === "rate_limit_event")
  return event?.rate_limit_info
}

function check(ignore, anyHour) {
  const now = new Date()
  if (!anyHour && !isOpen(now)) return { state: "closed" }
  const state = readState()
  const { busy, quietMs } = busyThreads(ignore)
  if (busy.length) return { state: "wait", why: `busy: ${busy.join(", ")}` }
  if (quietMs < QUIET_MS) return { state: "wait", why: "a thread finished in the last 10 minutes" }
  if (heavyJob()) return { state: "wait", why: "a heavy job holds the lock" }
  const plan = pace(usage(), now)
  if (!plan.resetNight && state.night === nightOf(now) && state.count >= JOBS_A_NIGHT) return { state: "done" }
  return plan.state === "go" ? { ...plan, ...nextJob(state, git("rev-parse", "HEAD"), plan) } : plan
}

function started(job) {
  const now = new Date()
  const state = readState()
  const count = state.night === nightOf(now) ? state.count + 1 : 1
  const next = { ...state, night: nightOf(now), count, last: { ...state.last, [job]: now.getTime() } }
  if (job === "playtester") next.playtests = (state.playtests ?? 0) + 1
  if (job === "bug-hunter") next.reviewed = git("rev-parse", "HEAD")
  mkdirSync(join(ROOT, ".night/reports"), { recursive: true })
  writeFileSync(STATE, `${JSON.stringify(next, null, 2)}\n`)
}

async function main() {
  const [command, ...rest] = process.argv.slice(2)
  if (command === "started") {
    if (!["bug-hunter", "playtester", "rules-auditor"].includes(rest[0])) throw new Error(`Unknown job: ${rest[0]}`)
    return started(rest[0])
  }
  const ignore = rest[rest.indexOf("--ignore") + 1]
  if (!["wait", "now"].includes(command) || !rest.includes("--ignore") || !ignore) throw new Error("usage: gate.mjs wait|now --ignore <threadId>, or gate.mjs started <job>")
  if (command === "now") return console.log(JSON.stringify({ ...check(ignore, true), open: isOpen(new Date()) }))
  const until = Date.now() + WAIT_MS
  for (;;) {
    const result = check(ignore, false)
    if (result.state !== "wait" || Date.now() >= until) return console.log(JSON.stringify(result))
    // A usage reading costs a call, so the five-hour window is asked about less often.
    await new Promise((done) => setTimeout(done, "fiveHourUsed" in result ? 15 * POLL_MS : POLL_MS))
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main()
