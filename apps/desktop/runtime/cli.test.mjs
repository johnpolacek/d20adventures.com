import assert from "node:assert/strict"
import { delimiter, dirname } from "node:path"
import test from "node:test"
import { ClaudeSession, claudeArgs, claudeArgsAt, efforts, gate, minimalEnv, providers } from "./cli.mjs"
import { claudeWindowLimited, GM_USAGE_LIMIT, UsageLimitError } from "./usage-limit.mjs"
import { AcpSession, CodexSession, createSession, flushSessionCleanup, opencodeLockdown, parseAntigravityModels, setAntigravityCleaner, sweepOpencodeData } from "./sessions.mjs"

test("CLI environment excludes credential variables and parent agent context", () => {
  assert.deepEqual(
    minimalEnv({
      HOME: "/home/player",
      PATH: "/bin",
      OPENAI_API_KEY: "fake",
      ANTHROPIC_API_KEY: "fake",
      GEMINI_API_KEY: "fake",
      XAI_API_KEY: "fake",
      OPENROUTER_API_KEY: "fake",
      NODE_OPTIONS: "injected",
      CLAUDECODE: "parent",
    }),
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

test("Claude reports a rejected window even outside evals, without leaking the provider's reply", async () => {
  function reply(events) {
    const session = Object.create(ClaudeSession.prototype)
    session.lockdownVerified = true
    return new Promise((resolve, reject) => {
      session.pending = { resolve, reject }
      for (const event of events) session.consume(JSON.stringify(event))
    })
  }
  const limit = (status) => ({ type: "rate_limit_event", rate_limit_info: { status } })
  const failure = { type: "result", is_error: true, result: "Private details" }
  for (const events of [
    [limit("rejected"), failure],
    [{ type: "assistant", error: "rate_limit" }, failure],
    [{ ...failure, result: "You've hit your limit · resets at 4pm" }],
  ]) {
    await assert.rejects(reply(events), (e) => e instanceof UsageLimitError && e.fatal && e.message === GM_USAGE_LIMIT)
  }
  const resetsAt = Math.floor(Date.now() / 1000) + 3600
  const window = { type: "rate_limit_event", rate_limit_info: { status: "rejected", rateLimitType: "five_hour", resetsAt } }
  await assert.rejects(reply([window, { type: "assistant", error: "rate_limit" }, failure]), (e) => {
    assert.ok(claudeWindowLimited(e.message))
    assert.ok(e.message.includes(new Date(resetsAt * 1000).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })))
    return true
  })
  const ok = await reply([limit("allowed_warning"), { type: "result", result: "The guard reached his usage limit." }])
  assert.equal(ok.failed, false)
  assert.equal((await reply([{ ...failure, result: "Output token limit exceeded" }])).failed, true)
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

test("opencode is a supported CLI provider gated on its acp subcommand", () => {
  assert.ok(providers.includes("opencode"))
  assert.deepEqual(gate("opencode", "Commands:\n  opencode acp  start ACP server\n"), { allowed: true })
  assert.equal(gate("opencode", "Commands:\n  opencode run\n").allowed, false)
})

test("opencodeLockdown isolates home and config, denies tools, and bridges only auth.json", async () => {
  const { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = await import("node:fs")
  const { tmpdir } = await import("node:os")
  const { join } = await import("node:path")
  const fakeData = mkdtempSync(join(tmpdir(), "oc-real-data-"))
  const ocDir = join(fakeData, "opencode")
  mkdirSync(ocDir, { recursive: true })
  writeFileSync(join(ocDir, "auth.json"), JSON.stringify({ openrouter: { type: "api", key: "test-placeholder" } }))
  writeFileSync(join(ocDir, "opencode.db"), "existing-history")
  const { env, cleanupDir } = opencodeLockdown("You are the GM.", { realDataDir: fakeData })
  try {
    assert.notEqual(env.XDG_DATA_HOME, fakeData)
    assert.equal(env.XDG_DATA_HOME, cleanupDir)
    assert.equal(env.OPENCODE_DISABLE_PROJECT_CONFIG, "true")
    assert.equal(env.OPENCODE_DISABLE_CLAUDE_CODE, "true")
    assert.equal(env.OPENCODE_DISABLE_CLAUDE_CODE_PROMPT, "true")
    assert.equal(env.OPENCODE_DISABLE_CLAUDE_CODE_SKILLS, "true")
    assert.equal(env.OPENCODE_DISABLE_LSP_DOWNLOAD, "true")
    assert.equal(env.OPENCODE_DISABLE_AUTOUPDATE, "true")
    const cfg = JSON.parse(env.OPENCODE_CONFIG_CONTENT)
    assert.equal(cfg.default_agent, "d20-gm")
    assert.deepEqual(cfg.permission, { "*": "deny" })
    assert.deepEqual(cfg.agent["d20-gm"], { mode: "primary", prompt: "You are the GM.", permission: { "*": "deny" } })
    assert.deepEqual(cfg.mcp, {})
    assert.equal(cfg.lsp, false)
    assert.equal(cfg.formatter, false)
    assert.deepEqual(cfg.instructions, [])
    assert.equal(existsSync(join(cleanupDir, "opencode", "auth.json")), true)
    assert.equal(existsSync(join(cleanupDir, "opencode", "opencode.db")), false)
  } finally {
    rmSync(cleanupDir, { recursive: true, force: true })
    // Deleting the session's data dir must leave the player's real auth.json untouched.
    assert.equal(existsSync(join(ocDir, "auth.json")), true)
    assert.ok(readFileSync(join(ocDir, "auth.json"), "utf8").includes("test-placeholder"))
    rmSync(fakeData, { recursive: true, force: true })
  }
})

test("sweepOpencodeData deletes data dirs whose process is gone and keeps live ones", async () => {
  const { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } = await import("node:fs")
  const { tmpdir } = await import("node:os")
  const { join } = await import("node:path")
  const dir = mkdtempSync(join(tmpdir(), "oc-sweep-"))
  try {
    for (const name of ["d20-opencode-data-111-aaaaaa", "d20-opencode-data-222-bbbbbb", "d20-opencode-data-cccccc", "other-333-dddddd"]) {
      mkdirSync(join(dir, name, "opencode"), { recursive: true })
      writeFileSync(join(dir, name, "opencode", "auth.json"), "{}")
    }
    sweepOpencodeData(dir, (pid) => pid === 222)
    assert.equal(existsSync(join(dir, "d20-opencode-data-111-aaaaaa")), false)
    assert.equal(existsSync(join(dir, "d20-opencode-data-222-bbbbbb")), true)
    assert.equal(existsSync(join(dir, "d20-opencode-data-cccccc")), true)
    assert.equal(existsSync(join(dir, "other-333-dddddd")), true)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("opencodeLockdown names its data dir for this process", async () => {
  const { rmSync } = await import("node:fs")
  const { cleanupDir } = opencodeLockdown("You are the GM.")
  try {
    assert.ok(cleanupDir.includes(`d20-opencode-data-${process.pid}-`))
  } finally {
    rmSync(cleanupDir, { recursive: true, force: true })
  }
})

test("AcpSession configures OpenCode model, effort, lockdown mode, and prompt handling", async () => {
  const session = Object.create(AcpSession.prototype)
  session.provider = "opencode"
  session.cwd = "/tmp"
  session.system = "You are the GM."
  session.asked = { model: "openrouter/deepseek/deepseek-v4.1-flash", effort: "low" }
  session.requests = 0
  session.toolEvents = 0
  session.start = performance.now()
  const calls = []
  session.peer = {
    request: async (method, params) => {
      calls.push([method, params])
      if (method === "session/new") {
        return {
          sessionId: "ses_1",
          configOptions: [
            {
              id: "model",
              currentValue: "opencode/big-pickle",
              options: [
                { value: "openrouter/deepseek/deepseek-v4.1-flash", name: "OpenRouter/DeepSeek V4.1 Flash" },
              ],
            },
            { id: "mode", currentValue: "d20-gm", options: [{ value: "d20-gm", name: "d20-gm" }] },
          ],
        }
      }
      if (method === "session/set_config_option" && params.configId === "model") {
        return {
          configOptions: [
            { id: "model", currentValue: params.value },
            { id: "effort", currentValue: "none" },
            { id: "mode", currentValue: "d20-gm" },
          ],
        }
      }
      if (method === "session/set_config_option" && params.configId === "effort") {
        return {
          configOptions: [
            { id: "model", currentValue: "openrouter/deepseek/deepseek-v4.1-flash" },
            { id: "effort", currentValue: params.value },
            { id: "mode", currentValue: "d20-gm" },
          ],
        }
      }
      if (method === "session/prompt") {
        session.text = '{"ok":true}'
        return { stopReason: "end_turn", usage: { inputTokens: 120, outputTokens: 25, cachedReadTokens: 10 } }
      }
      throw new Error(`unexpected ${method}`)
    },
  }
  await session.conversation()
  session.connected = true
  assert.equal(session.model, "openrouter/deepseek/deepseek-v4.1-flash")
  assert.equal(session.effort, "low")
  assert.equal(session.mode, "d20-gm")
  assert.deepEqual(await session.describe(), {
    name: "OpenRouter/DeepSeek V4.1 Flash",
    effort: "low",
    options: [{ value: "openrouter/deepseek/deepseek-v4.1-flash", name: "OpenRouter/DeepSeek V4.1 Flash" }],
  })

  const answer = await session.ask("Roll initiative.")
  assert.equal(answer.text, '{"ok":true}')
  assert.equal(answer.failed, false)
  assert.deepEqual(answer.usage, { input_tokens: 120, cache_creation_input_tokens: 0, cache_read_input_tokens: 10, output_tokens: 25 })
  // System prompt lives on the d20-gm agent, so the user prompt is not duplicated with it.
  const promptCall = calls.find(([m]) => m === "session/prompt")
  assert.equal(promptCall[1].prompt[0].text, "Roll initiative.")
})

test("AcpSession rejects OpenCode session if d20-gm agent mode is not active", async () => {
  const session = Object.create(AcpSession.prototype)
  session.provider = "opencode"
  session.cwd = "/tmp"
  session.system = "You are the GM."
  session.asked = { model: undefined, effort: undefined }
  session.start = performance.now()
  session.peer = {
    request: async () => ({
      sessionId: "ses_bad",
      configOptions: [
        { id: "model", currentValue: "opencode/big-pickle" },
        { id: "mode", currentValue: "build" },
      ],
    }),
  }
  await assert.rejects(() => session.conversation(), /lockdown_failed/)
})

test("CodexSession.describe returns all visible models as picker options", async () => {
  const session = Object.create(CodexSession.prototype)
  session.id = "thr_1"
  session.model = "gpt-6.3-astra"
  session.peer = {
    request: async (method) => {
      assert.equal(method, "model/list")
      return {
        data: [
          { model: "gpt-6.3-astra", displayName: "GPT-6.3-Astra", hidden: false },
          { model: "gpt-6.2-sol", displayName: "GPT-6.2-Sol", hidden: false },
          { model: "gpt-6-luna", displayName: "GPT-6-Luna", hidden: false },
          { model: "gpt-internal", displayName: "Internal", hidden: true },
          { model: "gpt-6-luna", displayName: "Duplicate", hidden: false },
        ],
      }
    },
  }
  assert.deepEqual(await session.describe(), {
    name: "GPT-6.3-Astra",
    effort: efforts.codex,
    options: [
      { value: "gpt-6.3-astra", name: "GPT-6.3-Astra" },
      { value: "gpt-6.2-sol", name: "GPT-6.2-Sol" },
      { value: "gpt-6-luna", name: "GPT-6-Luna" },
    ],
  })
})

test("AcpSession.describe returns all available Grok models and supports grouped OpenCode options", async () => {
  const grok = Object.create(AcpSession.prototype)
  grok.provider = "grok"
  grok.id = "ses_grok"
  grok.model = "grok-4.7"
  grok.effort = "high"
  grok.available = [
    { modelId: "grok-4.7", name: "Grok 4.7", _meta: { reasoningEffort: "high" } },
    { modelId: "grok-4.7-build-fast", name: "Grok 4.7 Fast", _meta: { reasoningEffort: "high" } },
  ]
  assert.deepEqual(await grok.describe(), {
    name: "Grok 4.7",
    effort: "high",
    options: [
      { value: "grok-4.7", name: "Grok 4.7" },
      { value: "grok-4.7-build-fast", name: "Grok 4.7 Fast" },
    ],
  })

  const opencode = Object.create(AcpSession.prototype)
  opencode.provider = "opencode"
  opencode.id = "ses_oc"
  opencode.available = []
  opencode.configured([
    {
      id: "model",
      currentValue: "openrouter/deepseek/deepseek-v4.1-flash",
      options: [
        {
          group: "openrouter",
          name: "OpenRouter",
          options: [
            { value: "openrouter/deepseek/deepseek-v4.1-flash", name: "OpenRouter/DeepSeek V4.1 Flash" },
            { value: "openrouter/qwen/qwen4-max", name: "OpenRouter/Qwen4 Max" },
          ],
        },
      ],
    },
    { id: "effort", currentValue: "low" },
  ])
  assert.deepEqual(await opencode.describe(), {
    name: "OpenRouter/DeepSeek V4.1 Flash",
    effort: "low",
    options: [
      { value: "openrouter/deepseek/deepseek-v4.1-flash", name: "OpenRouter/DeepSeek V4.1 Flash" },
      { value: "openrouter/qwen/qwen4-max", name: "OpenRouter/Qwen4 Max" },
    ],
  })
})
