/*
 * Adapted from ArcDirector (https://github.com/danielsig/ArcDirector)
 * MIT License — Copyright (c) Daniel Sigurdsson
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

export const HTTP_PROVIDERS = ["lmstudio", "ollama", "openai"]
export const DEFAULT_LMSTUDIO_URL = "http://127.0.0.1:1234/v1"
export const DEFAULT_OLLAMA_URL = "http://127.0.0.1:11434/v1"
export const DEFAULT_SAMPLING = { temperature: 0.7, topP: 0.95 }

const REASONING_EFFORT = { off: "none", on: "medium", low: "low", medium: "medium", high: "high" }
const FAMILY_TAGS = [
  { open: "<|channel>thought", close: "<channel|>" },
  { open: "<|channel|>analysis<|message|>", close: "<|end|>" },
  { open: "<think>", close: "</think>" },
  { open: "<thought>", close: "</thought>" },
]

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function stripTrailingSlash(url) {
  return String(url ?? "").trim().replace(/\/+$/, "")
}

export function rootUrlOf(baseUrl) {
  return stripTrailingSlash(baseUrl).replace(/\/v1$/i, "")
}

export function chatUrlOf(baseUrl) {
  const clean = stripTrailingSlash(baseUrl)
  if (/\/chat\/completions$/i.test(clean)) return clean
  return `${clean}/chat/completions`
}

export function isHttpProvider(name) {
  return HTTP_PROVIDERS.includes(name)
}

export function configFileName(env = process.env) {
  return env.D20_DEV_BUILD === "1" ? "openai-provider.dev.json" : "openai-provider.json"
}

/**
 * Reads the saved OpenAI-compatible endpoint config from the app data folder (written 0600 by Rust),
 * with environment variable fallback for CLI/eval runs.
 */
export function readOpenAiConfig(dataDir, env = process.env) {
  if (dataDir) {
    const file = join(dataDir, configFileName(env))
    if (existsSync(file)) {
      try {
        const parsed = JSON.parse(readFileSync(file, "utf8"))
        if (isRecord(parsed) && typeof parsed.baseUrl === "string" && parsed.baseUrl.trim()) {
          return {
            baseUrl: stripTrailingSlash(parsed.baseUrl),
            apiKey: typeof parsed.apiKey === "string" && parsed.apiKey.trim() ? parsed.apiKey.trim() : undefined,
            model: typeof parsed.model === "string" && parsed.model.trim() ? parsed.model.trim() : undefined,
          }
        }
      } catch {}
    }
  }
  const envUrl = env.D20_OPENAI_BASE_URL?.trim() || (env.OPENAI_API_KEY?.trim() ? "https://api.openai.com/v1" : "")
  if (envUrl) {
    return {
      baseUrl: stripTrailingSlash(envUrl),
      apiKey: env.D20_OPENAI_API_KEY?.trim() || env.OPENAI_API_KEY?.trim() || undefined,
      model: env.D20_OPENAI_MODEL?.trim() || undefined,
    }
  }
  return null
}

/**
 * Resolves the endpoint settings for `lmstudio`, `ollama`, or `openai`.
 */
export function resolveHttpEndpoint(provider, { dataDir, env = process.env } = {}) {
  if (provider === "lmstudio") {
    const baseUrl = stripTrailingSlash(env.D20_LMSTUDIO_URL || DEFAULT_LMSTUDIO_URL)
    return { provider, baseUrl, apiKey: env.D20_LMSTUDIO_API_KEY?.trim() || undefined, model: env.D20_LMSTUDIO_MODEL?.trim() || undefined, isLmStudio: true }
  }
  if (provider === "ollama") {
    const baseUrl = stripTrailingSlash(env.D20_OLLAMA_URL || DEFAULT_OLLAMA_URL)
    return { provider, baseUrl, apiKey: env.D20_OLLAMA_API_KEY?.trim() || undefined, model: env.D20_OLLAMA_MODEL?.trim() || undefined, isLmStudio: false }
  }
  if (provider === "openai") {
    const saved = readOpenAiConfig(dataDir, env)
    if (!saved) return null
    return { provider, baseUrl: saved.baseUrl, apiKey: saved.apiKey, model: saved.model, isLmStudio: false }
  }
  return null
}

/**
 * Model-family recommended sampling parameters, avoiding greedy loops on reasoning models.
 */
export function recommendedSampling(id, thinking = false) {
  const lower = String(id ?? "").toLowerCase()
  if (/gemma-?4/.test(lower)) return { temperature: 1, topP: 0.95, topK: 64 }
  if (/qwen3|qwq/.test(lower)) return thinking ? { temperature: 0.6, topP: 0.95, topK: 20 } : { temperature: 0.7, topP: 0.8, topK: 20 }
  return { ...DEFAULT_SAMPLING }
}

export function isEmbeddingModel(model) {
  return model.type === "embeddings" || /embed/i.test(model.id)
}

export function isEncoderModel(model) {
  return /bert|encoder/i.test(model.architecture ?? "") || model.type === "decision"
}

export function isLoadedModel(model) {
  return model.loaded === true || model.state === "loaded"
}

export function modelIDsMatch(id, name) {
  if (id === name) return true
  return id.endsWith(name) || name.endsWith(id) || id.includes(name) || name.includes(id)
}

/**
 * Parses OpenAI `/v1/models`, LM Studio `/api/v1/models` and `/api/v0/models`, and Ollama `/api/tags`.
 */
export function asModelList(payload) {
  if (!isRecord(payload)) return []
  // LM Studio native `/api/v1/models` or Ollama `/api/tags`
  if (Array.isArray(payload.models)) {
    const out = []
    for (const row of payload.models) {
      if (!isRecord(row)) continue
      const id = typeof row.key === "string" ? row.key : typeof row.id === "string" ? row.id : typeof row.name === "string" ? row.name : ""
      if (!id) continue
      const instances = Array.isArray(row.loaded_instances) ? row.loaded_instances : []
      const caps = isRecord(row.capabilities) ? row.capabilities : {}
      const reasoning = isRecord(caps.reasoning) && Array.isArray(caps.reasoning.allowed_options)
        ? {
            allowed: caps.reasoning.allowed_options.filter((v) => typeof v === "string"),
            default: typeof caps.reasoning.default === "string" ? caps.reasoning.default : undefined,
          }
        : undefined
      out.push({
        id,
        type: typeof row.type === "string" ? row.type : undefined,
        loaded: instances.length > 0 ? true : undefined,
        instances,
        reasoning,
        architecture: typeof row.architecture === "string" ? row.architecture : undefined,
        maxContextLength: typeof row.max_context_length === "number" ? row.max_context_length : undefined,
      })
    }
    return out
  }
  // OpenAI `/v1/models` or LM Studio `/api/v0/models`
  if (Array.isArray(payload.data)) {
    const out = []
    for (const row of payload.data) {
      if (!isRecord(row) || typeof row.id !== "string" || !row.id) continue
      out.push({
        id: row.id,
        state: typeof row.state === "string" ? row.state : undefined,
        type: typeof row.type === "string" ? row.type : undefined,
        loaded: typeof row.loaded === "boolean" ? row.loaded : undefined,
        architecture: typeof row.architecture === "string" ? row.architecture : undefined,
        maxContextLength: typeof row.max_context_length === "number" ? row.max_context_length : undefined,
      })
    }
    return out
  }
  return []
}

/**
 * Grades local chat models so a sensible default is chosen when none is explicitly requested.
 * Prefers mid-sized chat models (around 14B–32B total params or 4B+ active MoE params).
 */
export function modelGrade(id, targetB = 20) {
  const active = Number(String(id).match(/\W[ae](\d+)b(?:-|$)/i)?.[1])
  const total = Number(String(id).match(/(?:^|\W)(\d+)b(?:-|$)/i)?.[1])
  return (Number.isFinite(active) ? -Math.abs(active - 4) : -8) + (Number.isFinite(total) ? -Math.abs(total - targetB) / 10 : -4)
}

export function pickSingleChatModel(models, requested) {
  const chat = models.filter((m) => !isEmbeddingModel(m) && !isEncoderModel(m))
  const loaded = chat.filter(isLoadedModel)
  const pool = loaded.length > 0 ? loaded : chat
  if (requested) {
    const exact = chat.find((m) => m.id === requested) ?? chat.find((m) => modelIDsMatch(m.id, requested))
    if (exact) return exact.id
    return requested
  }
  return pool.slice().sort((a, b) => modelGrade(b.id) - modelGrade(a.id))[0]?.id
}

export function loadConfigFits(got, want = {}) {
  if (!isRecord(got)) return true
  if (want.flashAttention !== false && got.flash_attention === false) return false
  if (want.offloadKvCacheToGpu !== false && got.offload_kv_cache_to_gpu === false) return false
  const batch = want.evalBatchSize ?? 512
  if (typeof got.eval_batch_size === "number" && got.eval_batch_size < batch) return false
  if (want.contextLength !== undefined) {
    const gotCtx = [got.context_length, got.contextLength, got.n_ctx, got.max_context_length].find((n) => typeof n === "number" && n > 0)
    if (gotCtx !== undefined && gotCtx !== want.contextLength) return false
  }
  return true
}

/**
 * Fetches available models from LM Studio (`/api/v1/models`, `/api/v0/models`), OpenAI (`/v1/models`),
 * or Ollama (`/v1/models`, `/api/tags`).
 */
export async function fetchModelCatalog(baseUrl, { timeoutMs = 4000, headers = {}, fetch: fetchImpl = fetch, provider } = {}) {
  const root = rootUrlOf(baseUrl)
  const urls =
    provider === "lmstudio"
      ? [`${root}/api/v1/models`, `${root}/api/v0/models`, `${root}/v1/models`]
      : provider === "ollama"
        ? [`${root}/v1/models`, `${root}/api/tags`]
        : [`${stripTrailingSlash(baseUrl)}/models`, `${root}/v1/models`]
  const seen = new Set()
  let fallback = []
  for (const url of urls) {
    if (seen.has(url)) continue
    seen.add(url)
    try {
      const res = await fetchImpl(url, { headers, signal: AbortSignal.timeout(timeoutMs) })
      if (!res.ok) continue
      const list = asModelList(await res.json())
      if (list.length === 0) continue
      if (list.some(isLoadedModel) || list.some((m) => m.state !== undefined || m.loaded !== undefined)) return list
      if (fallback.length === 0) fallback = list
    } catch {
      continue
    }
  }
  return fallback
}

/**
 * Strips inline reasoning/thought tags from a model's response so downstream JSON/prose parsing sees only the answer.
 */
export function cleanThought(text) {
  let out = String(text ?? "")
  for (const { open, close } of FAMILY_TAGS) {
    while (true) {
      const start = out.indexOf(open)
      if (start < 0) break
      const end = out.indexOf(close, start + open.length)
      if (end < 0) {
        out = out.slice(0, start)
        break
      }
      out = out.slice(0, start) + out.slice(end + close.length)
    }
  }
  return out.trim()
}

/**
 * Detects whether `text` ends in a short repeating unit (`times` times back to back over at least `minSpan` chars),
 * catching stuck local models early during streaming.
 */
export function loops(text, times = 8, maxUnit = 40, minSpan = 64) {
  const end = text.length - 1
  for (let unit = Math.ceil(minSpan / times); unit <= maxUnit && unit * times <= end + 1; unit++) {
    let i = unit
    while (i < unit * times && text.charCodeAt(end - i) === text.charCodeAt(end - i + unit)) {
      i++
    }
    if (i === unit * times) return true
  }
  return false
}

export function normalizeOpenAiUsage(raw) {
  if (!isRecord(raw)) return undefined
  const prompt = typeof raw.prompt_tokens === "number" ? raw.prompt_tokens : typeof raw.input_tokens === "number" ? raw.input_tokens : undefined
  const completion = typeof raw.completion_tokens === "number" ? raw.completion_tokens : typeof raw.output_tokens === "number" ? raw.output_tokens : undefined
  if (prompt === undefined && completion === undefined) return undefined
  const cached = typeof raw.prompt_tokens_details?.cached_tokens === "number" ? raw.prompt_tokens_details.cached_tokens : 0
  return {
    input_tokens: Math.max(0, (prompt ?? 0) - cached),
    cache_creation_input_tokens: 0,
    cache_read_input_tokens: cached,
    output_tokens: completion ?? 0,
  }
}

function shouldRetryStatus(status) {
  return status === 429 || status === 502 || status === 503 || status === 504
}

function isContextOverflow(text) {
  return /context.*(length|limit|window|overflow)|maximum context|too many tokens|prompt is too long|exceeds.*context/i.test(String(text ?? ""))
}

function thinkOffMode(modelId) {
  const id = String(modelId ?? "")
  if (/qwen3|qwq/i.test(id) && !/instruct|thinking/i.test(id)) return "no_think"
  return undefined
}

async function readStreamResponse(res, { signal } = {}) {
  const reader = res.body?.getReader()
  if (!reader) throw new Error("empty stream")
  const decoder = new TextDecoder()
  let buffer = ""
  let content = ""
  let thought = ""
  let usage
  let model
  try {
    while (true) {
      if (signal?.aborted) throw new Error("aborted")
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split(/\r?\n/)
      buffer = lines.pop() ?? ""
      for (const rawLine of lines) {
        const line = rawLine.trim()
        if (!line.startsWith("data:")) continue
        const payload = line.slice(5).trim()
        if (!payload || payload === "[DONE]") continue
        let ev
        try {
          ev = JSON.parse(payload)
        } catch {
          continue
        }
        if (typeof ev.model === "string" && ev.model) model = ev.model
        if (isRecord(ev.usage)) usage = ev.usage
        const choice = Array.isArray(ev.choices) && isRecord(ev.choices[0]) ? ev.choices[0] : null
        if (!choice) continue
        if (isRecord(choice.message)) {
          if (typeof choice.message.content === "string") content = choice.message.content
          if (typeof choice.message.reasoning_content === "string") thought = choice.message.reasoning_content
        }
        const delta = isRecord(choice.delta) ? choice.delta : null
        if (delta) {
          if (typeof delta.content === "string" && delta.content) {
            content += delta.content
            if (loops(content)) throw new Error("model stuck in a repetition loop")
          }
          if (typeof delta.reasoning_content === "string" && delta.reasoning_content) {
            thought += delta.reasoning_content
            if (loops(thought)) throw new Error("model stuck in a repetition loop")
          }
        }
      }
    }
  } finally {
    try {
      await reader.cancel()
    } catch {}
  }
  return { text: cleanThought(content), thought, usage: normalizeOpenAiUsage(usage), model }
}

/**
 * Probes locally running LM Studio / Ollama servers and checks for a configured OpenAI-compatible endpoint.
 * Runs in parallel with a short timeout so unavailable local servers fail fast without delaying app boot.
 * @param {{ dataDir?: string; env?: NodeJS.ProcessEnv; fetch?: typeof fetch; timeoutMs?: number }} [opts]
 */
export async function probeHttpProviders({ dataDir = undefined, env = process.env, fetch: fetchImpl = fetch, timeoutMs = 600 } = {}) {
  const found = []
  const [lmModels, ollamaModels] = await Promise.all([
    fetchModelCatalog(env.D20_LMSTUDIO_URL || DEFAULT_LMSTUDIO_URL, { timeoutMs, fetch: fetchImpl, provider: "lmstudio" }).catch(() => []),
    fetchModelCatalog(env.D20_OLLAMA_URL || DEFAULT_OLLAMA_URL, { timeoutMs, fetch: fetchImpl, provider: "ollama" }).catch(() => []),
  ])
  if (lmModels.some((m) => !isEmbeddingModel(m) && !isEncoderModel(m))) found.push("lmstudio")
  if (ollamaModels.some((m) => !isEmbeddingModel(m) && !isEncoderModel(m))) found.push("ollama")
  if (readOpenAiConfig(dataDir, env)) found.push("openai")
  return found
}

// Per-endpoint serialized JIT gate so parallel requests to LM Studio do not trigger duplicate model loads in VRAM.
const jitGate = new Map()

/**
 * OpenAI-compatible HTTP session implementing the same `{ ask, describe, close }` contract as CLI sessions.
 * Works with LM Studio, Ollama, and any OpenAI-compatible endpoint + API key.
 */
export class OpenAiCompatibleSession {
  constructor(provider, cwd, system, model, effort, options = {}) {
    this.provider = provider
    this.cwd = cwd
    this.system = system ?? ""
    this.asked = model
    this.effort = effort
    this.dataDir = options.dataDir
    this.env = options.env ?? process.env
    this.fetchImpl = options.fetch ?? fetch
    this.timeoutMs = options.timeoutMs ?? 120_000
    this.requests = 0
    this.toolEvents = 0
    this.closed = false
    this.aborts = new Set()
    this.catalog = null
    this.model = model
    this.endpoint = options.endpoint ?? resolveHttpEndpoint(provider, { dataDir: this.dataDir, env: this.env })
  }

  headers() {
    const out = { "content-type": "application/json" }
    if (this.endpoint?.apiKey) out.authorization = `Bearer ${this.endpoint.apiKey}`
    return out
  }

  async resolveModel() {
    if (!this.endpoint) throw new Error(`${this.provider} is not configured.`)
    if (this.asked) return this.asked
    if (this.endpoint.model) return this.endpoint.model
    this.catalog ??= await fetchModelCatalog(this.endpoint.baseUrl, {
      timeoutMs: 4000,
      headers: this.headers(),
      fetch: this.fetchImpl,
      provider: this.provider,
    })
    const picked = pickSingleChatModel(this.catalog)
    if (!picked) throw new Error(`No chat model is loaded at ${this.endpoint.baseUrl}.`)
    return picked
  }

  async ensureLmStudioLoaded(modelId) {
    if (!this.endpoint?.isLmStudio) return
    const key = `${this.endpoint.baseUrl}::${modelId}`
    const existing = jitGate.get(key)
    if (existing) {
      await existing
      return
    }
    const run = (async () => {
      try {
        const list = await fetchModelCatalog(this.endpoint.baseUrl, {
          timeoutMs: 4000,
          headers: this.headers(),
          fetch: this.fetchImpl,
          provider: "lmstudio",
        })
        const match = list.find((m) => m.id === modelId || modelIDsMatch(m.id, modelId))
        if (match?.instances?.some((inst) => loadConfigFits(inst.config, {}))) return
        const loadUrl = `${rootUrlOf(this.endpoint.baseUrl)}/api/v1/models/load`
        await this.fetchImpl(loadUrl, {
          method: "POST",
          headers: this.headers(),
          body: JSON.stringify({ model: modelId, flash_attention: true, offload_kv_cache_to_gpu: true }),
          signal: AbortSignal.timeout(30_000),
        }).catch(() => {})
      } catch {}
    })()
    jitGate.set(key, run)
    try {
      await run
    } finally {
      if (jitGate.get(key) === run) jitGate.delete(key)
    }
  }

  async ask(prompt) {
    if (this.closed) throw new Error("closed")
    if (!this.endpoint) throw new Error(`${this.provider} is not configured.`)
    this.requests++
    const modelId = await this.resolveModel()
    this.model = modelId
    await this.ensureLmStudioLoaded(modelId)

    const sampling = recommendedSampling(modelId, Boolean(this.effort && this.effort !== "off"))
    const systemContent =
      !this.effort && thinkOffMode(modelId) === "no_think" && !this.system.includes("/no_think")
        ? `${this.system}\n/no_think`.trim()
        : this.system

    const messages = [
      ...(systemContent ? [{ role: "system", content: systemContent }] : []),
      { role: "user", content: prompt },
    ]
    const body = {
      model: modelId,
      messages,
      temperature: sampling.temperature,
      top_p: sampling.topP,
    }
    if (this.effort && REASONING_EFFORT[this.effort]) {
      body.reasoning_effort = REASONING_EFFORT[this.effort]
    }
    if (this.effort === "off" && thinkOffMode(modelId) === "no_think") {
      body.enable_thinking = false
    }

    const url = chatUrlOf(this.endpoint.baseUrl)
    let stream = true
    let lastError = null

    for (let attempt = 0; attempt < 4; attempt++) {
      if (this.closed) throw new Error("closed")
      if (attempt > 0) await new Promise((r) => setTimeout(r, 350 * attempt))
      const ac = new AbortController()
      this.aborts.add(ac)
      const payload = stream ? { ...body, stream: true, stream_options: { include_usage: true } } : { ...body, stream: false }
      try {
        const res = await this.fetchImpl(url, {
          method: "POST",
          headers: this.headers(),
          body: JSON.stringify(payload),
          signal: AbortSignal.any([ac.signal, AbortSignal.timeout(this.timeoutMs)]),
        })
        if (!res.ok) {
          const errText = await res.text().catch(() => "")
          lastError = new Error(`${this.provider} ${res.status}: ${errText.slice(0, 300) || res.statusText}`)
          if (stream && (res.status === 400 || res.status === 415) && /stream/i.test(errText)) {
            stream = false
            continue
          }
          if (res.status === 400 && /reasoning|enable_thinking/i.test(errText) && ("reasoning_effort" in body || "enable_thinking" in body)) {
            delete body.reasoning_effort
            delete body.enable_thinking
            continue
          }
          if (isContextOverflow(errText) && attempt < 3) {
            body.max_tokens = 512
            delete body.reasoning_effort
            continue
          }
          if (shouldRetryStatus(res.status) && attempt < 3) continue
          throw lastError
        }
        const contentType = res.headers.get("content-type") ?? ""
        if (stream && contentType.includes("text/event-stream")) {
          const got = await readStreamResponse(res, { signal: ac.signal })
          if (got.model) this.model = got.model
          return { text: got.text, failed: !got.text.trim(), providerTurns: 1, usage: got.usage }
        }
        const json = await res.json()
        const rawText = json?.choices?.[0]?.message?.content ?? ""
        const text = cleanThought(rawText)
        if (typeof json?.model === "string" && json.model) this.model = json.model
        return { text, failed: !text.trim(), providerTurns: 1, usage: normalizeOpenAiUsage(json?.usage) }
      } catch (err) {
        if (this.closed) throw new Error("closed")
        lastError = err instanceof Error ? err : new Error(String(err))
        if (/repetition loop/i.test(lastError.message)) throw lastError
        if (stream && /empty stream|stream/i.test(lastError.message) && attempt < 2) {
          stream = false
          continue
        }
        if (attempt >= 3) throw lastError
      } finally {
        this.aborts.delete(ac)
      }
    }
    throw lastError ?? new Error(`${this.provider} request failed`)
  }

  async describe() {
    if (!this.endpoint) return {}
    const list = await fetchModelCatalog(this.endpoint.baseUrl, {
      timeoutMs: 3000,
      headers: this.headers(),
      fetch: this.fetchImpl,
      provider: this.provider,
    })
    const chat = list.filter((m) => !isEmbeddingModel(m) && !isEncoderModel(m))
    const picked = pickSingleChatModel(chat, this.asked ?? this.endpoint.model)
    const options = chat.map((m) => ({ value: m.id, name: m.id }))
    if (picked && !options.some((o) => o.value === picked)) {
      options.unshift({ value: picked, name: picked })
    }
    return {
      name: picked ?? this.endpoint.model ?? (this.provider === "lmstudio" ? "LM Studio" : this.provider === "ollama" ? "Ollama" : "OpenAI-Compatible"),
      ...(options.length ? { options } : {}),
    }
  }

  close() {
    this.closed = true
    for (const ac of this.aborts) ac.abort()
    this.aborts.clear()
  }
}
