import { closeSync, openSync, appendFileSync, existsSync, readFileSync } from "node:fs"
import type { Llm } from "@d20/gm-core"
import { z } from "zod"
import { createSession } from "./sessions.mjs"
import { cleanThought, extractJsonCandidates, isHttpProvider } from "./openai-compatible.mjs"
import { quietProgressionSchema } from "@d20/gm-core/orchestration/advance-turn"
import { desktopPatchSchema } from "./characters"

export const SYSTEM = "You are the Game Master for D20 Adventures. Use only supplied fictional context. Do not use tools or host operations. Follow the requested output format exactly."
// These CLIs hold one conversation per process. Codex and Grok start a new one on the same process for each call.
const perProcess = ["claude", "antigravity", "gemini"]
// How many CLI processes may answer at once when a hosted game runs heroes' beats side by side, so a host with 8 GB is
// not swamped. A CLI that answers on one shared process (Codex, Grok) takes one call at a time, so two calls never mix
// their answers on it.
export const MAX_CLI_PROCESSES = 4

/** Runs at most `max` of the calls given at once, the rest in the order they came. */
export function limiter(max: number) {
  let active = 0
  const waiting: (() => void)[] = []
  return async <T>(run: () => Promise<T>): Promise<T> => {
    if (active < max) {
      active++
    } else {
      await new Promise<void>((resolve) => waiting.push(resolve))
    }
    try {
      return await run()
    } finally {
      const next = waiting.shift()
      if (next) next()
      else active--
    }
  }
}

// Each GM call runs in a conversation of its own, as the website's calls do. Every prompt carries all it needs, and one
// shared conversation would send every earlier prompt again with each call, and show a character's prompt what was
// written for another. A CLI that holds one conversation per process is started anew for each call, the next one
// launched while this one works, so no call waits for a CLI to start but the first.
// `strict` holds advancement to the local game's world-state contract. Hosted games keep the website's contract.
// `model` is a Claude alias or Antigravity slug from the Game Master picker. Without one the CLI runs its own default.
// `prewarm` starts the next per-process CLI in the background while the current call runs; pass false for 1-shot runs.
// `effort` overrides the app's effort, for evals that compare levels. `onCall` hears each answered call's time, tokens,
// and the model and effort the CLI reports it ran. `onSchema` hears whether each structured answer passed on its first try.
export type CallMeter = (call: { ms: number; usage?: Tokens; model?: string; effort?: string }) => void
export type SchemaMeter = (firstTry: boolean, retry?: "recovered" | "exhausted") => void

// A run's live cap: `D20_EVAL_CAP` ("tokens=2000000,calls=500") over `D20_EVAL_SPEND`, a file every process of the run
// adds each call to. A call past the cap is refused before it is sent. A provider that reports no tokens is capped by
// calls, and a token cap alone refuses to run it.
type Cap = { tokens?: number; calls?: number }
function liveCap(): { cap: Cap; file: string } | undefined {
  const file = process.env.D20_EVAL_SPEND
  const raw = process.env.D20_EVAL_CAP
  if (!file || !raw) return undefined
  const cap = Object.fromEntries(raw.split(",").map((part) => part.split("=")).map(([k, v]) => [k, Number(v)])) as Cap
  return { cap, file }
}
function spent(file: string) {
  if (!existsSync(file)) return { tokens: 0, calls: 0 }
  const lines = readFileSync(file, "utf8").split("\n").filter(Boolean)
  return { tokens: lines.reduce((sum, line) => sum + (Number(line) || 0), 0), calls: lines.length }
}
let unmetered = false
export function reserveCall() {
  const live = liveCap()
  if (!live) return
  if (unmetered && live.cap.calls === undefined) throw new Error("this provider reports no tokens, so a token cap cannot hold it. Cap it with --max-calls.")
  const { tokens, calls } = spent(live.file)
  if (live.cap.tokens !== undefined && tokens >= live.cap.tokens) throw new Error(`eval cap reached: ${tokens} of ${live.cap.tokens} fresh tokens`)
  if (live.cap.calls !== undefined) {
    // Exclusive creation reserves one slot even when several processes ask at once.
    // Failed requests keep their slot. The spend file only advances after a reply.
    for (let i = calls; i < live.cap.calls; i++) {
      try {
        closeSync(openSync(`${live.file}.call-${i}`, "wx"))
        return
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error
      }
    }
    throw new Error(`eval cap reached: ${live.cap.calls} of ${live.cap.calls} calls`)
  }
}
function recordSpend(usage?: Tokens) {
  const live = liveCap()
  if (!live) return
  if (!usage) unmetered = true
  const fresh = usage ? (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) + (usage.output_tokens ?? 0) : 0
  appendFileSync(live.file, `${fresh}\n`)
}
export type AskOptions = { jsonSchema?: Record<string, unknown> }

export function localLlm(
  provider: string,
  cwd: string,
  validatePatch?: (patch: { characterUpdates?: unknown }) => void,
  strict = true,
  model?: string,
  prewarm = true,
  options: {
    effort?: string
    privateRequest?: boolean
    onCall?: CallMeter
    onSchema?: SchemaMeter
    onReply?: ReplyMeter
    dataDir?: string
    env?: Record<string, string | undefined>
    fetch?: typeof fetch
    timeoutMs?: number
  } = {}
) {
  type Session = ReturnType<typeof createSession>
  const open = new Set<Session>()
  let kept: Session | undefined
  let closed = false
  const start = () => {
    const session = createSession(provider, cwd, SYSTEM, model, options.effort, {
      dataDir: options.dataDir,
      ...(options.env ? { env: options.env } : {}),
      ...(options.fetch ? { fetch: options.fetch } : {}),
      ...(options.timeoutMs ? { timeoutMs: options.timeoutMs } : {}),
    })
    open.add(session)
    return session
  }
  const take = () => {
    if (closed) throw new Error("closed")
    if (!perProcess.includes(provider)) return (kept ??= start())
    const session = kept ?? start()
    if (prewarm) {
      // Pre-warm the spare process in the background for both Claude and Antigravity so the next call has no cold start.
      kept = start()
      if ("warm" in kept && typeof kept.warm === "function") kept.warm()
    } else {
      kept = undefined
    }
    return session
  }
  const done = (session: Session) => {
    session.close()
    open.delete(session)
    if (kept === session) kept = undefined
  }
  // Remote OpenAI-compatible endpoints handle parallel requests; local GPU servers (LM Studio / Ollama) stay serial by
  // default so concurrent prompts do not thrash VRAM or stall decoding.
  const concurrency = perProcess.includes(provider) || provider === "openai" ? MAX_CLI_PROCESSES : 1
  const limit = limiter(concurrency)
  const ask = (prompt: string, askOpts?: AskOptions) => limit(() => askOnce(prompt, askOpts))
  const askOnce = async (prompt: string, askOpts?: AskOptions) => {
    let result
    // A session that failed stays failed, so it is replaced and the request tried once more.
    for (let attempt = 0; !result; attempt++) {
      if (closed) throw new Error("closed")
      reserveCall()
      const session = take()
      try {
        const started = Date.now()
        const answer = await (session as { ask: (p: string, o?: AskOptions) => Promise<{ text: string; failed?: boolean; usage?: Tokens }> }).ask(prompt, askOpts)
        const usage = (answer as { usage?: Tokens }).usage
        const ms = Date.now() - started
        const ran = session as { model?: string; effort?: string }
        if (!options.privateRequest && process.env.D20_GM_TRACE) trace(process.env.D20_GM_TRACE, prompt, ms, usage, ran.model ?? model, ran.effort)
        recordSpend(usage)
        options.onCall?.({ ms, usage, model: ran.model, effort: ran.effort })
        if (answer.failed || !answer.text.trim()) throw new Error("failed")
        result = answer
        if (perProcess.includes(provider)) done(session)
      } catch (error) {
        done(session)
        if (closed) throw new Error("closed")
        // Fatal HTTP config/auth/offline/no-model errors are already user-facing and non-retryable.
        if (error instanceof Error && (error as { fatal?: boolean }).fatal) throw error
        // The session's own reason goes with it: a failed lockdown or a timeout is not a usage limit.
        const reason = error instanceof Error && error.message !== "failed" ? ` (${error.message})` : ""
        if (attempt > 0) {
          const hint = isHttpProvider(provider) ? "Check that the server is running and the model/API key are valid, then retry." : "Check its sign-in or usage limit, then retry."
          throw new Error(`${provider} could not finish this request${reason}. ${hint}`)
        }
      }
    }
    return result.text.trim()
  }
  return {
    llm: schemaLlm(ask, validatePatch, strict, options.onSchema, options.onReply),
    close: () => {
      closed = true
      for (const session of open) session.close()
      open.clear()
      kept = undefined
    },
  }
}

// One line per GM call, for measuring what calls cost: `D20_GM_TRACE=file.jsonl`. Claude reports its tokens.
export type Tokens = { input_tokens?: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number; output_tokens?: number }
// The model and effort go with each line, so calls at another effort do not muddy what a run projects from.
function trace(file: string, prompt: string, ms: number, usage?: Tokens, model?: string, effort?: string) {
  const line = {
    ms,
    ...(model ? { model } : {}),
    ...(effort ? { effort } : {}),
    chars: prompt.length,
    head: prompt.slice(0, 60),
    input: usage?.input_tokens,
    written: usage?.cache_creation_input_tokens,
    read: usage?.cache_read_input_tokens,
    output: usage?.output_tokens,
  }
  appendFileSync(file, `${JSON.stringify(line)}\n`)
}

// Each reply the model sent to a schema call, as text, with its attempt: 0, or 1 for the one that corrects it.
export type ReplyMeter = (text: string, attempt: number, prompt: string) => void

// A round left on a question is asked only the way on and what was learned, and its instructions name no hero changes.
// So an answer without them means none, and is not asked again. A told round end must still say so itself.
function withNoHeroChanges(value: unknown): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value
  const patch = (value as { adventurePatch?: unknown }).adventurePatch ?? {}
  return typeof patch === "object" && !Array.isArray(patch) ? { ...value, adventurePatch: { characterUpdates: [], ...patch } } : value
}

export function schemaLlm(
  ask: (prompt: string, options?: AskOptions) => Promise<string>,
  validatePatch?: (patch: { characterUpdates?: unknown }) => void,
  strict = true,
  onSchema?: SchemaMeter,
  onReply?: ReplyMeter
): Llm {
  return {
    async generateText({ prompt, system }) {
      const raw = await ask(`${system ?? ""}\n${prompt}\nReturn only the requested prose.`)
      return { text: cleanThought(raw) }
    },
    async generateObject({ schema, prompt, system }) {
      // Require the strict world-state contract before core validation.
      const advancement = strict && schema instanceof z.ZodObject && "adventurePatch" in schema.shape
      // The patch asked for is what play reads (story.ts, characters.ts): no discoveries or entity updates, which
      // took most of a round end's output and were read by nothing.
      const effective = advancement ? schema.extend({ adventurePatch: desktopPatchSchema.omit({ discoveries: true, entityUpdates: true }).required({ characterUpdates: true }) }) : schema
      const jsonSchema = z.toJSONSchema(effective, { unrepresentable: "any" })
      let correction = ""
      for (let attempt = 0; attempt < 2; attempt++) {
        const text = await ask(`${system ?? ""}\n${prompt}\nReturn only a JSON value matching this schema:\n${JSON.stringify(jsonSchema)}${correction}`, {
          jsonSchema: jsonSchema as Record<string, unknown>,
        })
        onReply?.(text, attempt, prompt)
        try {
          const candidates = extractJsonCandidates(text)
          if (!candidates.length) throw new SyntaxError("Response did not contain valid JSON.")
          let lastValidationError: unknown
          for (const value of candidates) {
            try {
              const parsed = effective.parse(advancement && (schema as unknown) === quietProgressionSchema ? withNoHeroChanges(value) : value)
              if (advancement) validatePatch?.(desktopPatchSchema.parse((parsed as { adventurePatch?: unknown }).adventurePatch ?? {}))
              const object = schema.parse(parsed)
              onSchema?.(attempt === 0, attempt ? "recovered" : undefined)
              return { object }
            } catch (candidateError) {
              lastValidationError ??= candidateError
            }
          }
          throw lastValidationError
        } catch (error) {
          if (attempt === 1) {
            onSchema?.(false, "exhausted")
            throw new Error("The GM returned an invalid response twice. Your saved progress is intact. Retry the action.")
          }
          // Each call is a new conversation, so the answer that failed is quoted for the model to correct.
          correction = `\nYour previous response was:\n${text.slice(0, 6000)}\nIt failed validation: ${String(error).slice(0, 1800)}. Correct it.`
        }
      }
      throw new Error("No valid GM response.")
    },
  }
}
