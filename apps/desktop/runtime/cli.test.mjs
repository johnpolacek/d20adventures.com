import assert from "node:assert/strict"
import { delimiter, dirname } from "node:path"
import test from "node:test"
import { ClaudeSession, claudeArgs, claudeArgsAt, efforts, minimalEnv } from "./cli.mjs"
import { createSession, flushSessionCleanup, parseAntigravityModels, setAntigravityCleaner } from "./sessions.mjs"

test("CLI environment excludes credential variables and parent agent context", () => {
  assert.deepEqual(
    minimalEnv({ HOME: "/home/player", PATH: "/bin", OPENAI_API_KEY: "fake", ANTHROPIC_API_KEY: "fake", GEMINI_API_KEY: "fake", XAI_API_KEY: "fake", NODE_OPTIONS: "injected", CLAUDECODE: "parent" }),
    { HOME: "/home/player", PATH: [dirname(process.execPath), "/bin"].join(delimiter) }
  )
})
test("stream rejects incomplete capability evidence, loaded plugins and tool attempts", () => {
  const init = { type: "system", subtype: "init", tools: [], mcp_servers: [], plugins: [], skills: [] }
  for (const event of [
    { ...init, tools: undefined },
    { ...init, plugins: ["unexpected-plugin"] },
    { ...init, plugins: [{ name: "runpod", path: "/Users/player/.claude/plugins/runpod", source: "runpod@runpod" }] },
    { type: "assistant", message: { content: [{ type: "tool_use", name: "Bash" }] } },
  ]) {
    const session = Object.create(ClaudeSession.prototype)
    session.start = performance.now()
    session.close = () => {}
    session.consume(JSON.stringify(event))
    assert.ok(["lockdown_failed", "tool_attempt"].includes(session.failure))
    assert.notEqual(session.lockdownVerified, true)
  }
  for (const ok of [init, { ...init, plugins: [{ name: "cc-plugin-promos", path: "builtin", source: "cc-plugin-promos@builtin" }] }]) {
    const session = Object.create(ClaudeSession.prototype)
    session.start = performance.now()
    session.consume(JSON.stringify(ok))
    assert.equal(session.lockdownVerified, true)
  }
})

test("ClaudeSession preserves root failure reason when close fires", () => {
  const session = Object.create(ClaudeSession.prototype)
  session.closed = false
  session.child = null
  // Simulate fail("tool_attempt") triggering child close event -> fail("process_exited").
  session.close = function () {
    if (this.closed) return
    this.closed = true
    this.fail("process_exited")
  }
  session.fail("tool_attempt")
  assert.equal(session.failure, "tool_attempt")
  assert.equal(session.closed, true)
})

test("AntigravitySession rejects ask after close without spawning", async () => {
  const session = createSession("antigravity", process.cwd(), "system", "gemini-2.5-flash")
  session.close()
  await assert.rejects(() => session.ask("hello"), /closed/)
  assert.equal(session.child, undefined)
})

test("parseAntigravityModels picks Neon over Flash at medium effort and lists all medium Gemini options", () => {
  const stdout = [
    "\r⠋ Fetching available models...\rgemini-4-neon-high             Gemini 4 Neon (High)",
    "gemini-4-neon-medium           Gemini 4 Neon (Medium)",
    "gemini-4-hydrogen-medium\tGemini 4 Hydrogen (Medium)",
    "gemini-3.8-flash-medium        Gemini 3.8 Flash (Medium)",
    "gemini-pro-orchestrator-neon   Orchestrator (Neon)",
    "claude-opus-5-5-medium         Claude Opus 5.5 (Medium)",
  ].join("\n")
  const { picked, options } = parseAntigravityModels(stdout)
  assert.deepEqual(picked, { slug: "gemini-4-neon-medium", name: "Gemini 4 Neon", effort: "medium" })
  assert.deepEqual(options, [
    { value: "gemini-4-neon-medium", name: "Gemini 4 Neon" },
    { value: "gemini-4-hydrogen-medium", name: "Gemini 4 Hydrogen" },
    { value: "gemini-3.8-flash-medium", name: "Gemini 3.8 Flash" },
  ])
})

test("all desktop CLI providers default to medium effort", () => {
  assert.deepEqual(efforts, { claude: "medium", codex: "medium", antigravity: "medium" })
})

test("an eval's effort replaces the app's for that session only", () => {
  const at = claudeArgsAt("low")
  assert.equal(at[at.indexOf("--effort") + 1], "low")
  assert.equal(claudeArgs[claudeArgs.indexOf("--effort") + 1], "medium")
  assert.equal(claudeArgsAt(undefined), claudeArgs)
})

test("ClaudeSession.close() rejects the ask in flight at once", async () => {
  const session = Object.create(ClaudeSession.prototype)
  session.closed = false
  session.child = { kill: () => {}, stdin: { write: () => {} }, pid: undefined, exitCode: 0 }
  session.requests = 0
  const asked = session.ask("hello")
  session.close()
  await assert.rejects(asked, /closed/)
})

test("concurrent sessions in one folder never read a half-written GM agent file", async () => {
  const { mkdtempSync, readFileSync, rmSync } = await import("node:fs")
  const { tmpdir } = await import("node:os")
  const { join } = await import("node:path")
  const { writeGmAgent } = await import("./sessions.mjs")
  const cwd = mkdtempSync(join(tmpdir(), "agy-"))
  try {
    const system = "x".repeat(2_000_000)
    const written = Array.from({ length: 4 }, () => writeGmAgent(cwd, system))
    const file = join(cwd, ".agents", "agents", "d20-gm.md")
    assert.equal(written.every((p) => p === file), true)
    assert.ok(readFileSync(file, "utf8").endsWith(`${system}\n`))
  } finally {
    rmSync(cwd, { recursive: true, force: true })
  }
})

test("AntigravitySession cleans its conversation_id after child exit and flushes cleanly", async () => {
  const { EventEmitter } = await import("node:events")
  const batches = []
  let active = 0
  let maxActive = 0
  setAntigravityCleaner(async (ids) => {
    active++
    maxActive = Math.max(maxActive, active)
    batches.push(ids)
    await new Promise((r) => setTimeout(r, 15))
    active--
  })
  try {
    const fakeSession = (id) => {
      const session = createSession("antigravity", process.cwd(), "system", "gemini-4-hydrogen-medium")
      const child = new EventEmitter()
      session.child = child
      session.childClosed = new Promise((resolve) => {
        child.on("close", () => {
          session.childExited = true
          session.cleanConversation()
          resolve()
        })
      })
      session.consume(JSON.stringify({ event: "init", conversation_id: id, init: { agent: "d20-gm", model: "gemini-4-hydrogen-medium" } }))
      session.consume(JSON.stringify({ event: "result", result: { conversation_id: id, status: "SUCCESS", response: "ok" } }))
      return { session, child }
    }
    const a = fakeSession("conv-aaa")
    const b = fakeSession("conv-bbb")
    a.session.close()
    b.session.close()
    // Simulate child processes exiting asynchronously after SIGTERM.
    setTimeout(() => a.child.emit("close", 0), 5)
    setTimeout(() => b.child.emit("close", 0), 10)
    await flushSessionCleanup(2000)
    assert.equal(maxActive, 1)
    assert.deepEqual(batches.flat().sort(), ["conv-aaa", "conv-bbb"])
  } finally {
    setAntigravityCleaner(null)
  }
})
