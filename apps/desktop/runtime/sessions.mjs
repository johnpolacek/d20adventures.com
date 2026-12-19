import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { homedir, tmpdir } from "node:os"
import { join } from "node:path"
import { createInterface } from "node:readline"
import { ClaudeSession, efforts, launch, locate, minimalEnv, runBounded, stop } from "./cli.mjs"
import { isHttpProvider, OpenAiCompatibleSession } from "./openai-compatible.mjs"
import { RpcPeer } from "./rpc.mjs"
import { reportsUsageLimit, UsageLimitError } from "./usage-limit.mjs"

// A call's tokens in the shape Claude reports, from what each CLI reports. Fresh input leaves out what was read from the
// cache. Undefined where a CLI reports none, so a call that reported nothing is never counted as free.
export function normalizeUsage(raw) {
  if (!raw || typeof raw !== "object") return undefined
  if ("input_tokens" in raw || "output_tokens" in raw) return raw
  const num = (...keys) => keys.map((k) => raw[k]).find((v) => typeof v === "number")
  // Codex counts cached input inside inputTokens. ACP and Gemini name theirs apart.
  const input = num("inputTokens", "promptTokenCount", "input")
  const read = num("cachedInputTokens", "cachedReadTokens", "cachedContentTokenCount", "cacheReadTokens") ?? 0
  const written = num("cacheWriteInputTokens", "cachedWriteTokens", "cacheWriteTokens") ?? 0
  const output = num("outputTokens", "candidatesTokenCount", "output")
  const thoughts = num("thoughtTokens", "thoughtsTokenCount") ?? 0
  if (input === undefined && output === undefined) return undefined
  const inclusive = "cachedInputTokens" in raw || "cachedContentTokenCount" in raw
  return {
    input_tokens: Math.max(0, (input ?? 0) - (inclusive ? read : 0)),
    cache_creation_input_tokens: written,
    cache_read_input_tokens: read,
    // Codex counts reasoning inside outputTokens. ACP and Gemini count thoughts apart.
    output_tokens: (output ?? 0) + ("reasoningOutputTokens" in raw ? 0 : thoughts),
  }
}

export class CodexSession {
  // `model` is a Codex model id. Without one the CLI runs its own default.
  constructor(cwd, system, model, effort) {
    this.cwd = cwd
    this.asked = model
    this.effort = effort ?? efforts.codex
    this.system = system
    this.requests = 0
    this.toolEvents = 0
    const config = {
      "features.shell_tool": false,
      "features.unified_exec": false,
      "features.apply_patch_freeform": false,
      "features.multi_agent": false,
      "features.apps": false,
      "features.hooks": false,
      web_search: "disabled",
    }
    this.peer = new RpcPeer(locate("codex"), [...Object.entries(config).flatMap(([key, value]) => ["-c", `${key}=${JSON.stringify(value)}`]), "app-server"], cwd)
    this.peer.onNotification = (method, params) => {
      if (method === "item/completed" && params.item?.type === "agentMessage") this.messages.push(params.item)
      if (method === "item/started" && ["commandExecution", "fileChange", "mcpToolCall", "webSearch"].includes(params.item?.type)) this.toolEvents++
      // Each call is a thread of its own, so the thread's total is the call's.
      if (method === "thread/tokenUsage/updated" && params.threadId === this.id) this.usage = params.tokenUsage?.total
      if (method === "turn/completed" && this.waiting) {
        const waiting = this.waiting
        this.waiting = null
        clearTimeout(waiting.timer)
        const error = params.turn.error
        if (error?.codexErrorInfo === "usageLimitExceeded" || reportsUsageLimit(error?.message)) {
          waiting.reject(new UsageLimitError())
          return
        }
        const final = this.messages.filter((m) => m.phase === "final_answer")
        waiting.resolve({ text: (final.length ? final : this.messages).map((m) => m.text).join("\n"), failed: params.turn.status !== "completed", providerTurns: 1, usage: normalizeUsage(this.usage) })
      }
    }
    this.peer.onFailure = (reason) => {
      if (this.waiting) {
        clearTimeout(this.waiting.timer)
        this.waiting.reject(new Error(reason))
        this.waiting = null
      }
    }
    this.start = performance.now()
  }
  async initialize() {
    await this.peer.request("initialize", { clientInfo: { name: "d20_desktop_spike", version: "0.0.0" }, capabilities: { experimentalApi: true } })
    this.peer.send({ jsonrpc: "2.0", method: "initialized" })
    this.connected = true
    await this.thread()
  }
  // Each request is a thread of its own, so no prompt is sent again with the next.
  async thread() {
    const thread = await this.peer.request("thread/start", {
      cwd: this.cwd,
      ephemeral: true,
      ...(this.asked ? { model: this.asked } : {}),
      approvalPolicy: "untrusted",
      sandbox: "read-only",
      baseInstructions: this.system,
      developerInstructions: "All game context is supplied in messages. Answer directly without host operations.",
      dynamicTools: [],
      environments: [],
    })
    this.id = thread.thread.id
    this.model = thread.model
    this.startupMs = Math.round(performance.now() - this.start)
  }
  async ask(text) {
    if (!this.connected) await this.initialize()
    else if (this.requests) await this.thread()
    this.requests++
    this.messages = []
    this.usage = undefined
    const completion = new Promise((resolve, reject) => {
      this.waiting = { resolve, reject, timer: setTimeout(() => this.peer.fail("turn_timeout"), 120000) }
    })
    // Attach rejection handling while the start request is outstanding.
    completion.catch(() => {})
    try {
      await this.peer.request("turn/start", { threadId: this.id, input: [{ type: "text", text }], effort: this.effort })
      return await completion
    } catch (error) {
      this.peer.fail(error.message)
      throw error
    }
  }
  // The model a thread starts on and all visible models the CLI lists. Starts no turn.
  async describe() {
    if (!this.id) await this.initialize()
    const listed = await this.peer.request("model/list", {}).catch(() => ({}))
    const rows = Array.isArray(listed.data) ? listed.data : []
    const seen = new Set()
    const options = []
    for (const m of rows) {
      if (!m || typeof m.model !== "string" || !m.model.trim() || m.hidden || seen.has(m.model)) continue
      seen.add(m.model)
      options.push({ value: m.model, name: m.displayName ?? m.model })
    }
    const name = rows.find((m) => m?.model === this.model)?.displayName ?? this.model
    return { name, effort: efforts.codex, ...(options.length ? { options } : {}) }
  }
  close() {
    this.peer.close()
  }
}

// Grok reads Claude's and Cursor's MCP servers, plugins, CLAUDE.md, rules, skills and hooks from the home folder, and
// would start the player's MCP servers in the GM's session. The GM runs with an empty home of its own and Grok's own
// folder named directly, so its sign-in holds and nothing else is read, as Claude's session runs with
// --strict-mcp-config and no setting sources. The switches below cover what an empty home might not.
function grokLockdown() {
  const home = join(tmpdir(), "d20-grok-home")
  mkdirSync(home, { recursive: true })
  const off = ["CLAUDE_AGENTS", "CLAUDE_HOOKS", "CLAUDE_MCPS", "CLAUDE_RULES", "CLAUDE_SKILLS", "CURSOR_AGENTS", "CURSOR_HOOKS", "CURSOR_MCPS", "CURSOR_RULES", "CURSOR_SKILLS", "MANAGED_MCPS"]
  return {
    GROK_HOME: process.env.GROK_HOME ?? join(homedir(), ".grok"),
    HOME: home,
    ...(process.platform === "win32" ? { USERPROFILE: home } : {}),
    ...Object.fromEntries(off.map((name) => [`GROK_${name}_ENABLED`, "0"])),
  }
}

// OpenCode loads project/global config, Claude/Agents skills, MCP servers, LSPs, formatters, and a built-in coding
// agent with shell/file tools. Like grokLockdown, the GM runs with an isolated home and XDG dirs, keeping only a
// read-only link to the user's auth.json (for OpenRouter credentials) inside a per-session data dir so concurrent runs
// never contend on opencode.db or pollute the player's history. OPENCODE_CONFIG_CONTENT installs a tool-free d20-gm
// primary agent whose prompt replaces OpenCode's default coding prompt, preventing tool calls and wasted input tokens.
// Each session's data dir is named for the process that made it. A dir whose process is gone was left by a crash or a
// kill, and on Windows it may hold a copy of auth.json, so the next session deletes it.
const opencodeDataPrefix = "d20-opencode-data-"
const processAlive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === "EPERM"
  }
}
export function sweepOpencodeData(dir = tmpdir(), alive = processAlive) {
  let names = []
  try {
    names = readdirSync(dir)
  } catch {
    return
  }
  for (const name of names) {
    const pid = Number(/^d20-opencode-data-(\d+)-/.exec(name)?.[1])
    if (!pid || alive(pid)) continue
    try {
      rmSync(join(dir, name), { recursive: true, force: true })
    } catch {}
  }
}

function openrouterFallbackProvider(model, cacheDir) {
  if (!model?.startsWith("openrouter/")) return undefined
  const slug = model.slice("openrouter/".length)
  let matched
  const catalogFile = join(cacheDir, "opencode", "models.json")
  if (existsSync(catalogFile)) {
    try {
      const catalog = JSON.parse(readFileSync(catalogFile, "utf8"))
      if (catalog?.openrouter?.models?.[slug]) return undefined
      const want = slug.toLowerCase()
      for (const provider of Object.values(catalog ?? {})) {
        for (const [id, entry] of Object.entries(provider?.models ?? {})) {
          if (id.toLowerCase() === want || String(entry?.canonical_model_id ?? "").toLowerCase() === want) {
            matched = entry
            break
          }
        }
        if (matched) break
      }
    } catch {}
  }
  return {
    openrouter: {
      models: {
        [slug]: {
          name: matched?.name ?? slug,
          reasoning: matched?.reasoning ?? true,
          limit: matched?.limit ?? { context: 1000000, output: 131072 },
          variants: {
            low: { reasoning: { effort: "low" } },
            medium: { reasoning: { effort: "medium" } },
            high: { reasoning: { effort: "high" } },
          },
        },
      },
    },
  }
}

export function opencodeLockdown(system, { realDataDir, model } = {}) {
  sweepOpencodeData()
  const root = join(tmpdir(), "d20-opencode-home")
  const home = join(root, "home")
  const config = join(root, "config")
  const cache = join(root, "cache")
  const state = join(root, "state")
  for (const dir of [home, config, cache, state]) mkdirSync(dir, { recursive: true })
  const data = mkdtempSync(join(tmpdir(), `${opencodeDataPrefix}${process.pid}-`))
  const opencodeData = join(data, "opencode")
  mkdirSync(opencodeData, { recursive: true })
  const sourceData = realDataDir ?? process.env.XDG_DATA_HOME ?? join(homedir(), ".local", "share")
  const realAuth = join(sourceData, "opencode", "auth.json")
  const destAuth = join(opencodeData, "auth.json")
  if (existsSync(realAuth)) {
    try {
      symlinkSync(realAuth, destAuth)
    } catch {
      // Windows without developer mode may refuse symlinks; copy 0600 and delete with `data` on close.
      copyFileSync(realAuth, destAuth)
      try {
        chmodSync(destAuth, 0o600)
      } catch {}
    }
  }
  const provider = openrouterFallbackProvider(model, cache)
  const env = {
    HOME: home,
    ...(process.platform === "win32" ? { USERPROFILE: home } : {}),
    XDG_CONFIG_HOME: config,
    XDG_DATA_HOME: data,
    XDG_CACHE_HOME: cache,
    XDG_STATE_HOME: state,
    OPENCODE_DISABLE_PROJECT_CONFIG: "true",
    OPENCODE_DISABLE_CLAUDE_CODE: "true",
    OPENCODE_DISABLE_CLAUDE_CODE_PROMPT: "true",
    OPENCODE_DISABLE_CLAUDE_CODE_SKILLS: "true",
    OPENCODE_DISABLE_LSP_DOWNLOAD: "true",
    OPENCODE_DISABLE_AUTOUPDATE: "true",
    OPENCODE_CONFIG_CONTENT: JSON.stringify({
      default_agent: "d20-gm",
      agent: {
        "d20-gm": {
          mode: "primary",
          ...(system ? { prompt: system } : {}),
          permission: { "*": "deny" },
        },
      },
      ...(provider ? { provider } : {}),
      permission: { "*": "deny" },
      mcp: {},
      lsp: false,
      formatter: false,
      instructions: [],
      autoupdate: false,
    }),
  }
  return { env, cleanupDir: data }
}

export class AcpSession {
  // `model` and `effort` are set on each new session through its config options. Without them the CLI runs its own
  // defaults, which for Grok is high effort.
  constructor(provider, cwd, system, model, effort) {
    this.provider = provider
    this.cwd = cwd
    this.system = system
    const effortKey = provider === "opencode" ? "effort" : "reasoning_effort"
    this.asked = { model, [effortKey]: effort }
    this.requests = 0
    this.toolEvents = 0
    const binary = locate(provider)
    const env = minimalEnv()
    if (provider === "grok") {
      env.GROK_DISABLE_AUTOUPDATER = "1"
      Object.assign(env, grokLockdown())
    }
    if (provider === "opencode") {
      const locked = opencodeLockdown(system, { model })
      Object.assign(env, locked.env)
      this.cleanupDir = locked.cleanupDir
    }
    const args = provider === "opencode" ? ["acp", "--pure", "--cwd", cwd] : ["agent", "stdio"]
    this.peer = new RpcPeer(binary, args, cwd, env)
    if (this.cleanupDir) {
      const dir = this.cleanupDir
      this.peer.child.on("close", () => {
        try {
          rmSync(dir, { recursive: true, force: true })
        } catch {}
      })
    }
    this.peer.onNotification = (method, params) => {
      if (method !== "session/update") return
      const update = params.update
      if (update.sessionUpdate === "agent_message_chunk" && update.content?.type === "text") this.text += update.content.text
      if (update.sessionUpdate === "tool_call") {
        this.toolEvents++
        if (this.provider === "opencode") this.peer.fail("tool_attempt")
      }
      if (update.sessionUpdate === "current_model_update") this.model = update.currentModelId
      if (update.sessionUpdate === "usage_update" && update.usage) this.usage = update.usage
      if (update.sessionUpdate === "config_option_update") this.configured(update.configOptions)
    }
    this.start = performance.now()
  }
  async initialize() {
    const init = await this.peer.request("initialize", {
      protocolVersion: 1,
      clientInfo: { name: "d20-desktop-spike", version: "0.0.0" },
      clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false },
    })
    this.protocolVersion = init.protocolVersion
    this.agentVersion = init.agentInfo?.version
    // These are protocol identifiers. Authentication itself stays inside the CLI.
    const methods = (init.authMethods ?? []).map((method) => method.id)
    const auth = methods.find((m) => m === "cached_token")
    if (auth) {
      await this.peer.request("authenticate", { methodId: auth, _meta: { headless: true } })
      this.authMethod = auth
    }
    this.connected = true
    await this.conversation()
  }
  // Each request is a session of its own, so no prompt is sent again with the next.
  async conversation() {
    const session = await this.peer.request("session/new", { cwd: this.cwd, mcpServers: [] })
    this.id = session.sessionId
    this.model = session.models?.currentModelId ?? "CLI default (unreported)"
    this.available = session.models?.availableModels ?? []
    this.mode = session.modes?.currentModeId
    this.configured(session.configOptions)
    if (this.provider === "opencode" && this.mode !== "d20-gm") {
      throw new Error("opencode lockdown_failed")
    }
    // A model or effort the CLI does not offer is refused here, so a run never goes on at one it was not asked for.
    for (const [configId, value] of Object.entries(this.asked)) {
      if (!value || this.config?.[configId] === value) continue
      const set = await this.peer.request("session/set_config_option", { sessionId: this.id, configId, value }).catch((error) => {
        if (error instanceof UsageLimitError) throw error
        throw new Error(`${this.provider} refused ${configId} "${value}" (${error.message})`)
      })
      this.configured(set?.configOptions)
      if (this.config?.[configId] !== value) throw new Error(`${this.provider} did not set ${configId} to "${value}"`)
    }
    this.startupMs = Math.round(performance.now() - this.start)
  }
  // The session's model and effort as the CLI reports them.
  configured(options) {
    if (!Array.isArray(options)) return
    this.config = Object.fromEntries(options.map((o) => [o.id, o.currentValue]))
    if (this.config.model) this.model = this.config.model
    this.effort = this.config.reasoning_effort ?? this.config.effort
    if (this.config.mode) this.mode = this.config.mode
    const modelOpt = options.find((o) => o.id === "model")
    if (!this.available?.length && Array.isArray(modelOpt?.options)) {
      const flat = modelOpt.options.flatMap((o) => (Array.isArray(o?.options) ? o.options : [o]))
      this.available = flat.filter((o) => o && typeof o.value === "string").map((o) => ({ modelId: o.value, name: o.name }))
    }
  }
  async ask(text) {
    if (!this.connected) await this.initialize()
    else if (this.requests) await this.conversation()
    this.requests++
    this.text = ""
    this.usage = undefined
    const promptText = this.provider === "opencode" && this.system ? text : `${this.system}\n\n${text}`
    const result = await this.peer.request("session/prompt", { sessionId: this.id, prompt: [{ type: "text", text: promptText }] })
    return { text: this.text, failed: result.stopReason !== "end_turn", stopReason: result.stopReason, providerTurns: null, usage: normalizeUsage(result.usage ?? result._meta?.usage ?? this.usage) }
  }
  // The session's model and available options, with the name and effort the CLI reports. Sends no prompt.
  async describe() {
    if (!this.id) await this.initialize()
    const current = this.available.find((m) => m.modelId === this.model)
    const seen = new Set()
    const options = []
    for (const m of this.available) {
      if (!m || typeof m.modelId !== "string" || !m.modelId.trim() || seen.has(m.modelId)) continue
      seen.add(m.modelId)
      options.push({ value: m.modelId, name: m.name ?? m.modelId })
    }
    return {
      name: current?.name ?? (this.model && this.model !== "CLI default (unreported)" ? this.model : undefined),
      effort: this.effort ?? current?._meta?.reasoningEffort,
      ...(options.length ? { options } : {}),
    }
  }
  close() {
    this.peer.close()
  }
}

// Parse `agy models` output (tab- or multi-space-separated, stripping any TTY spinner prefix).
export function parseAntigravityModels(stdout) {
  const rows = []
  for (const raw of stdout.split("\n")) {
    const line = raw.split("\r").pop()?.trim() ?? ""
    if (!line) continue
    const match = line.match(/^(gemini-[a-z0-9.-]+)(?:\t|\s{2,})(.+)$/)
    if (!match) continue
    const [, slug, rawLabel] = match
    const labelMatch = rawLabel.trim().match(/^(.*?)(?: \((\w+)\))?$/)
    const name = labelMatch ? labelMatch[1].trim() : rawLabel.trim()
    const effort = labelMatch?.[2]?.toLowerCase()
    rows.push({ slug, name, effort })
  }
  const atEffort = rows.filter((m) => m.slug.endsWith(`-${efforts.antigravity}`))
  const picked =
    atEffort.find((m) => m.slug.includes("neon")) ??
    atEffort.find((m) => m.slug.includes("flash")) ??
    atEffort[0] ??
    rows[0]
  const options = atEffort.map((m) => ({ value: m.slug, name: m.name }))
  return { picked, options, all: rows }
}

// The app's pick of model at another effort: the same model family the catalog picks, at the effort asked.
function atEffort(catalog, effort) {
  const base = catalog?.picked?.slug?.replace(/-(low|medium|high|xhigh)$/, "")
  return base ? catalog.all.find((m) => m.slug === `${base}-${effort}`) : undefined
}

// Cached for the process lifetime so Antigravity does not spawn `agy models` before every GM call.
let cachedAntigravity = null
async function antigravityCatalog(cwd) {
  if (!cachedAntigravity) {
    cachedAntigravity = runBounded(locate("antigravity"), ["models"], { cwd, timeout: 8000 })
      .then((listed) => {
        const parsed = parseAntigravityModels(listed.stdout)
        if (!parsed.picked) cachedAntigravity = null
        return parsed
      })
      .catch(() => {
        cachedAntigravity = null
        return { picked: undefined, options: [] }
      })
  }
  return cachedAntigravity
}

// The GM agent file Antigravity runs, written whole under a temporary name and renamed into place, so a session starting
// in the same folder never reads one half written by another.
let agentWrites = 0
export function writeGmAgent(cwd, system) {
  const agents = join(cwd, ".agents", "agents")
  mkdirSync(agents, { recursive: true })
  const file = join(agents, "d20-gm.md")
  const temp = join(agents, `.d20-gm.${process.pid}.${++agentWrites}.tmp`)
  writeFileSync(temp, `---\nname: d20-gm\ndescription: The Game Master for D20 Adventures.\ntools: []\nmainAgent: true\nsubagent: false\n---\n\n${system}\n`)
  renameSync(temp, file)
  return file
}

// Antigravity has no --no-session-persistence flag: every GM call writes a saved conversation to disk and adds it to
// `/resume`. Each closed session queues its conversation_id here so one non-overlapping `agy conversations clean`
// removes them once their child process has exited.
const pendingAntigravityClean = new Set()
const closingAntigravityChildren = new Set()
let antigravityCleanRun = null
const defaultAntigravityCleaner = (ids) =>
  runBounded(locate("antigravity"), ["conversations", "clean", "--yes", ...ids], { cwd: tmpdir(), timeout: 15_000 })
let antigravityCleaner = defaultAntigravityCleaner

export function setAntigravityCleaner(fn) {
  antigravityCleaner = fn ?? defaultAntigravityCleaner
}

function drainAntigravityClean() {
  if (antigravityCleanRun || pendingAntigravityClean.size === 0) return antigravityCleanRun
  const ids = [...pendingAntigravityClean]
  pendingAntigravityClean.clear()
  antigravityCleanRun = Promise.resolve()
    .then(() => antigravityCleaner(ids))
    .catch(() => {})
    .finally(() => {
      antigravityCleanRun = null
      if (pendingAntigravityClean.size > 0) drainAntigravityClean()
    })
  return antigravityCleanRun
}

function queueAntigravityClean(id) {
  if (!id) return
  pendingAntigravityClean.add(id)
  drainAntigravityClean()
}

// Wait for recently closed Antigravity children to exit and finish removing their ephemeral conversations.
// Call before process.exit() in scripts that stop right after closing a session.
export async function flushSessionCleanup(timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs
  while (closingAntigravityChildren.size > 0) {
    const remaining = deadline - Date.now()
    if (remaining <= 0) return
    await Promise.race([Promise.allSettled([...closingAntigravityChildren]), new Promise((r) => setTimeout(r, remaining))])
  }
  while (antigravityCleanRun || pendingAntigravityClean.size > 0) {
    const remaining = deadline - Date.now()
    if (remaining <= 0) return
    const run = drainAntigravityClean()
    if (!run) break
    await Promise.race([run, new Promise((r) => setTimeout(r, remaining))])
  }
}

// Antigravity runs in print mode over streamed JSON, as the GM agent written into the session's
// folder: a custom agent with no tools, whose body is the system prompt. Its init event lists the CLI's tools
// whatever the agent may use, so the lockdown is that agent being the one that runs, and any tool step failing the
// session.
class AntigravitySession {
  // `model` is a slug from `agy models` (picked in the UI or passed to probes). Its effort is the slug's last part, so
  // `effort` picks the same model's slug at that effort, and refuses a slug whose effort says otherwise.
  constructor(cwd, system, model, effort) {
    this.cwd = cwd
    this.system = system
    this.slug = model?.startsWith("gemini-") ? model : undefined
    this.askedEffort = effort
    if (this.slug && effort) {
      const suffix = this.slug.match(/-(low|medium|high|xhigh)$/)?.[1]
      if (!suffix) throw new Error(`antigravity model "${this.slug}" names no effort, so --effort ${effort} cannot be set`)
      this.slug = this.slug.replace(/-(low|medium|high|xhigh)$/, `-${effort}`)
    }
    this.requests = 0
    this.toolEvents = 0
    this.closed = false
    this.childExited = false
    this.cleaned = false
    this.initPromise = null
    this.start = performance.now()
  }
  // Pre-warm the CLI process in the background while the previous call runs (matching ClaudeSession).
  warm() {
    if (this.closed || this.failure || this.initPromise) return
    this.initPromise = this.initialize().catch((error) => {
      if (!this.closed) this.fail(error instanceof Error ? error.message : "launch_failed")
    })
  }
  cleanConversation() {
    if (!this.conversationId || this.cleaned) return
    this.cleaned = true
    queueAntigravityClean(this.conversationId)
  }
  async initialize() {
    if (this.failure || this.closed) throw new Error(this.failure ?? "closed")
    const catalog = this.slug || this.askedEffort ? await antigravityCatalog(this.cwd) : undefined
    const picked = this.slug ? { slug: this.slug } : this.askedEffort ? atEffort(catalog, this.askedEffort) : (await antigravityCatalog(this.cwd)).picked
    if (catalog?.all?.length && !catalog.all.some((m) => m.slug === picked?.slug)) throw new Error(`antigravity offers no model "${picked?.slug ?? `at ${this.askedEffort} effort`}"`)
    this.effort = picked?.slug?.match(/-(low|medium|high|xhigh)$/)?.[1]
    if (this.failure || this.closed) throw new Error(this.failure ?? "closed")
    writeGmAgent(this.cwd, this.system)
    const args = ["--agent", "d20-gm", ...(picked ? ["--model", picked.slug] : []), "--input-format", "stream-json", "--output-format", "stream-json", "--disable-slash-commands", "--print="]
    this.child = launch(locate("antigravity"), args, { cwd: this.cwd, env: minimalEnv(), stdio: ["pipe", "pipe", "pipe"] })
    this.child.stdin.on("error", () => {})
    this.child.stderr.on("data", () => {})
    this.child.on("error", () => this.fail("launch_failed"))
    this.childClosed = new Promise((resolve) => {
      this.child.on("close", () => {
        this.childExited = true
        this.cleanConversation()
        resolve()
        if (!this.closed) this.fail("process_exited")
      })
    })
    this.bytes = 0
    this.child.stdout.on("data", (chunk) => {
      this.bytes += chunk.length
      if (this.bytes > 16_777_216) this.fail("output_limit")
    })
    createInterface({ input: this.child.stdout }).on("line", (line) => this.consume(line))
  }
  consume(line) {
    let event
    try {
      event = JSON.parse(line)
    } catch {
      this.fail("invalid_stream")
      return
    }
    const conversationId = event.conversation_id ?? event.init?.conversation_id ?? event.result?.conversation_id
    if (typeof conversationId === "string" && conversationId) {
      this.conversationId = conversationId
      if (this.childExited) this.cleanConversation()
    }
    if (event.event === "init") {
      this.model = event.init?.model
      this.startupMs ??= Math.round(performance.now() - this.start)
      if (event.init?.agent !== "d20-gm") {
        this.fail("lockdown_failed")
        return
      }
      this.lockdownVerified = true
    }
    if (event.event === "step_update" && event.step_type === "tool") {
      this.toolEvents++
      this.fail("tool_attempt")
      return
    }
    if (event.event === "result" && this.pending) {
      if (!this.lockdownVerified) {
        this.fail("missing_lockdown_evidence")
        return
      }
      const pending = this.pending
      this.pending = null
      clearTimeout(pending.timer)
      if (event.result?.status !== "SUCCESS" && reportsUsageLimit(event.result?.response)) return pending.reject(new UsageLimitError())
      pending.resolve({ text: event.result?.response ?? "", failed: event.result?.status !== "SUCCESS", providerTurns: event.result?.num_turns ?? null, usage: normalizeUsage(event.result?.usage) })
    }
  }
  fail(reason) {
    this.failure ??= reason
    if (this.pending) {
      clearTimeout(this.pending.timer)
      this.pending.reject(new Error(this.failure))
      this.pending = null
    }
    this.close()
  }
  async ask(text) {
    if (this.failure || this.closed) throw new Error(this.failure ?? "closed")
    if (!this.child) await (this.initPromise ??= this.initialize())
    if (this.failure || this.closed) throw new Error(this.failure ?? "closed")
    this.requests++
    return new Promise((resolve, reject) => {
      this.pending = { resolve, reject, timer: setTimeout(() => this.fail("request_timeout"), 120000) }
      this.child.stdin.write(`${JSON.stringify({ event: "user", message: { content: text } })}\n`)
    })
  }
  // The models Antigravity offers for the GM, from the CLI's list. Starts no session.
  async describe() {
    const { picked, options } = await antigravityCatalog(this.cwd)
    return { name: picked?.name, effort: picked?.effort, options }
  }
  // Closing rejects the ask in flight, so a caller shutting down is not left waiting out its 120 s timeout.
  close() {
    if (this.closed) return
    this.closed = true
    if (this.pending) {
      clearTimeout(this.pending.timer)
      this.pending.reject(new Error(this.failure ?? "closed"))
      this.pending = null
    }
    if (!this.child) return
    if (this.childClosed && !this.childExited) {
      const tracked = this.childClosed.finally(() => closingAntigravityChildren.delete(tracked))
      closingAntigravityChildren.add(tracked)
    }
    stop(this.child)
  }
}

// `model` picks the model by the id its CLI or HTTP endpoint uses: a Claude alias, a Codex model, an Antigravity slug,
// a Grok model id, an OpenCode provider/model slug, or an LM Studio / Ollama / OpenAI-compatible model id. Without one
// each provider runs its own default. `effort` overrides the app's effort, for evals.
export function createSession(provider, cwd, system, model, effort, options = {}) {
  if (provider === "claude") return new ClaudeSession(cwd, system, model, effort)
  if (provider === "codex") return new CodexSession(cwd, system, model, effort)
  // The Gemini CLI gave way to Antigravity, so a save started on it goes on there.
  if (["antigravity", "gemini"].includes(provider)) return new AntigravitySession(cwd, system, model, effort)
  if (provider === "grok" || provider === "opencode") return new AcpSession(provider, cwd, system, model, effort)
  if (isHttpProvider(provider)) return new OpenAiCompatibleSession(provider, cwd, system, model, effort, options)
  throw new Error("Unsupported provider")
}

// What a CLI or HTTP provider would run as the GM: its model's name and effort, where it says. Failing the session on
// the time limit rejects the request it is waiting on, so no timer outlives the call.
export async function describeModel(provider, cwd, timeout = 10000, options = {}) {
  const session = createSession(provider, cwd, "", undefined, undefined, options)
  const timer = setTimeout(() => (session.peer ?? session).fail?.("describe_timeout") ?? session.close(), timeout)
  try {
    return await session.describe()
  } finally {
    clearTimeout(timer)
    session.close()
  }
}

export function sessionReport(session) {
  return {
    model: session.model,
    startupMs: session.startupMs ?? null,
    processCount: 1,
    requests: session.requests,
    protocolVersion: session.protocolVersion,
    agentVersion: session.agentVersion,
    authMethod: session.authMethod,
    mode: session.mode,
    toolEvents: session.toolEvents ?? 0,
    deniedHostRequests: session.peer?.deniedRequests ?? 0,
    protocolMethods: session.peer?.methods,
    protocolError: session.peer?.lastError,
    capabilities: session.capabilities,
    configurationPolicy: "Existing CLI home retained. Supported invocation controls applied. Configuration presence is not a failure.",
  }
}
