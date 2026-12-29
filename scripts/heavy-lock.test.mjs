import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

const LOCK_SCRIPT = new URL("./heavy-lock.mjs", import.meta.url).pathname

function runLock(args, env = {}) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [LOCK_SCRIPT, ...args], {
      env: { ...process.env, D20_HEAVY_POLL_MS: "40", ...env },
      stdio: ["ignore", "pipe", "pipe"],
    })
    let stdout = ""
    let stderr = ""
    child.stdout.on("data", (c) => (stdout += c))
    child.stderr.on("data", (c) => (stderr += c))
    child.on("close", (code) => resolve({ code, stdout, stderr }))
  })
}

test("heavy-lock serializes two concurrent heavy commands and caps VIPS_CONCURRENCY / NODE_OPTIONS", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d20-lock-test-"))
  const lockPath = join(dir, "heavy.lock")
  try {
    const a = runLock(["first", "--", process.execPath, "-e", "console.log('A:start', process.env.VIPS_CONCURRENCY, process.env.NODE_OPTIONS); setTimeout(() => console.log('A:end'), 220)"], {
      D20_HEAVY_LOCK: lockPath,
      NODE_OPTIONS: "",
      VIPS_CONCURRENCY: "",
    })
    await new Promise((r) => setTimeout(r, 60))
    const b = runLock(["second", "--", process.execPath, "-e", "console.log('B:run')"], {
      D20_HEAVY_LOCK: lockPath,
    })
    const [ra, rb] = await Promise.all([a, b])
    assert.equal(ra.code, 0)
    assert.equal(rb.code, 0)
    assert.match(ra.stdout, /A:start 2 .*--max-old-space-size=2048/)
    assert.match(rb.stderr, /second waiting for first/)
    assert.match(rb.stdout, /B:run/)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("heavy-lock recovers automatically from a stale lock owned by a dead pid", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d20-lock-stale-"))
  const lockPath = join(dir, "heavy.lock")
  mkdirSync(lockPath)
  writeFileSync(join(lockPath, "owner.json"), JSON.stringify({ pid: 999999, label: "crashed", startedAt: new Date().toISOString() }))
  try {
    const res = await runLock(["fresh", "--", process.execPath, "-e", "console.log('ok')"], { D20_HEAVY_LOCK: lockPath })
    assert.equal(res.code, 0)
    assert.equal(res.stdout.trim(), "ok")
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("heavy-lock skips locking when --skip matches a read-only subcommand", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d20-lock-skip-"))
  const lockPath = join(dir, "heavy.lock")
  mkdirSync(lockPath)
  // Current process is alive, so a non-skipped command would block; --skip=list must run immediately.
  writeFileSync(join(lockPath, "owner.json"), JSON.stringify({ pid: process.pid, label: "busy", startedAt: new Date().toISOString() }))
  try {
    const res = await runLock(["assets", "--skip=list", "--", process.execPath, "-e", "console.log(process.argv[1])", "list"], {
      D20_HEAVY_LOCK: lockPath,
    })
    assert.equal(res.code, 0)
    assert.equal(res.stdout.trim(), "list")
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("many waiters on a dead owner's lock never run at once", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d20-lock-many-"))
  const lockPath = join(dir, "heavy.lock")
  const log = join(dir, "log")
  mkdirSync(lockPath)
  writeFileSync(join(lockPath, "owner.json"), JSON.stringify({ pid: 999999, label: "crashed", startedAt: new Date().toISOString() }))
  const work = `const fs = require("fs"); fs.appendFileSync(${JSON.stringify(log)}, "+"); setTimeout(() => fs.appendFileSync(${JSON.stringify(log)}, "-"), 30)`
  try {
    const runs = await Promise.all(Array.from({ length: 10 }, (_, i) => runLock([`w${i}`, "--", process.execPath, "-e", work], { D20_HEAVY_LOCK: lockPath, D20_HEAVY_POLL_MS: "5" })))
    assert.deepEqual(runs.map((r) => r.code), Array(10).fill(0))
    assert.equal(readFileSync(log, "utf8"), "+-".repeat(10))
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// Runs a module that imports the lock, outside any lock this test itself runs under.
function runModule(code, env) {
  return new Promise((resolve) => {
    const { D20_HEAVY_LOCK_HELD, D20_NO_HEAVY_LOCK, D20_HEAVY_LOCK, ...clean } = process.env
    const child = spawn(process.execPath, ["--input-type=module", "-e", `import * as lock from ${JSON.stringify(LOCK_SCRIPT)}\n${code}`], {
      env: { ...clean, D20_HEAVY_POLL_MS: "20", ...env },
      stdio: ["ignore", "pipe", "inherit"],
    })
    let stdout = ""
    child.stdout.on("data", (c) => (stdout += c))
    child.on("close", (code) => resolve({ code, stdout: stdout.trim() }))
  })
}

test("a script that lets go between batches takes the lock again for each", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d20-lock-batches-"))
  const lockPath = join(dir, "heavy.lock")
  const batches = `import { existsSync } from "node:fs"
    for (let i = 0; i < 12; i++) {
      await lock.holdHeavyLock("batch")
      process.stdout.write(existsSync(lock.LOCK_DIR) && process.env.D20_HEAVY_LOCK_HELD === "1" ? "+" : "x")
      lock.release()
      process.stdout.write(existsSync(lock.LOCK_DIR) || process.env.D20_HEAVY_LOCK_HELD ? "x" : "-")
    }
    process.stdout.write(String(process.listenerCount("exit")))`
  try {
    const res = await runModule(batches, { D20_HEAVY_LOCK: lockPath })
    assert.equal(res.stdout, `${"+-".repeat(12)}1`)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("a script inside another's lock leaves that lock's flag alone", async () => {
  const res = await runModule(`await lock.holdHeavyLock("inner"); lock.release(); process.stdout.write(process.env.D20_HEAVY_LOCK_HELD)`, { D20_HEAVY_LOCK: join(tmpdir(), "never-taken.lock"), D20_HEAVY_LOCK_HELD: "1" })
  assert.equal(res.stdout, "1")
})

test("a process with its own TMPDIR shares the lock", { skip: process.platform === "win32" }, async () => {
  const [a, b] = await Promise.all(["/tmp/one", "/tmp/two"].map((TMPDIR) => runModule("process.stdout.write(lock.LOCK_DIR)", { TMPDIR })))
  assert.equal(a.stdout, b.stdout)
})

test("waiters run in the order they came", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d20-lock-order-"))
  const lockPath = join(dir, "heavy.lock")
  const log = join(dir, "log")
  appendFileSync(log, "")
  mkdirSync(lockPath)
  writeFileSync(join(lockPath, "owner.json"), JSON.stringify({ pid: process.pid, label: "busy", startedAt: new Date().toISOString() }))
  try {
    const runs = []
    for (const name of ["a", "b", "c"]) {
      const started = runLock([name, "--", process.execPath, "-e", `require("fs").appendFileSync(${JSON.stringify(log)}, "${name}")`], { D20_HEAVY_LOCK: lockPath })
      runs.push(started)
      // The next one starts only once this one has its ticket.
      const queue = `${lockPath}.queue`
      while (!existsSync(queue) || readdirSync(queue).length < runs.length) await new Promise((r) => setTimeout(r, 10))
    }
    rmSync(lockPath, { recursive: true, force: true })
    await Promise.all(runs)
    assert.equal(readFileSync(log, "utf8"), "abc")
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
