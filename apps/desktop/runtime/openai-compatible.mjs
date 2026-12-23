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
import { UsageLimitError } from "./usage-limit.mjs"

export const HTTP_PROVIDERS = ["lmstudio", "ollama", "openai"]
export const DEFAULT_LMSTUDIO_URL = "http://127.0.0.1:1234/v1"
export const DEFAULT_OLLAMA_URL = "http://127.0.0.1:11434/v1"
export const DEFAULT_OPENROUTER_URL = "https://openrouter.ai/api/v1"
export const OPENROUTER_FEATURED = [
  { id: "deepseek/deepseek-v4.1-flash", name: "DeepSeek V4.1 Flash" },
  { id: "qwen/qwen4-max", name: "Qwen4 Max" },
  { id: "minimax/minimax-m4", name: "MiniMax M4" },
  { id: "google/gemini-3.5-flash-lite", name: "Gemini 3.5 Flash-Lite" },
]
export const DEFAULT_SAMPLING = { temperature: 0.7, topP: 0.95 }

export function isOpenRouterUrl(baseUrl) {
  try {
    const host = new URL(baseUrl).hostname.toLowerCase()
    return host === "openrouter.ai" || host.endsWith(".openrouter.ai")
  } catch {
    return false
  }
}

const REASONING_EFFORT = { off: "none", on: "medium", low: "low", medium: "medium", high: "high" }
const FAMILY_TAGS = [
  { open: "<|channel>thought", close: "<channel|>", caseInsensitive: false },
  { open: "<|channel|>analysis<|message|>", close: "<|end|>", caseInsensitive: false },
  { open: "<think>", close: "</think>", caseInsensitive: true },
  { open: "<thought>", close: "</thought>", caseInsensitive: true },
  { open: "<reasoning>", close: "</reasoning>", caseInsensitive: true },
]
const ORPHAN_CLOSE_TAGS = ["</think>", "</thought>", "</reasoning>"]

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function stripTrailingSlash(url) {
  return String(url ?? "").trim().replace(/\/+$/, "")
}

function stripChatCompletionsSuffix(url) {
  return stripTrailingSlash(url).replace(/\/chat\/completions$/i, "")
}

export function providerLabel(provider) {
  if (provider === "lmstudio") return "LM Studio"
  if (provider === "ollama") return "Ollama"
  if (provider === "openai") return "OpenAI-compatible endpoint"
  return String(provider ?? "HTTP provider")
}

function makeEndpointError(message, code, { fatal = true, status } = {}) {
  const err = new Error(message)
  err.code = code
  err.fatal = fatal
  if (status !== undefined) err.status = status
  return err
}

/**
 * Validates and normalizes an OpenAI-compatible HTTP base URL.
 * Throws a fatal EndpointError (`code: "bad_url"`) on empty, malformed, or non-HTTP(S) URLs.
 */
export function validateBaseUrl(raw) {
  const clean = stripTrailingSlash(raw)
  if (!clean || clean.length > 512 || /[\s\u0000-\u001f]/.test(clean)) {
    throw makeEndpointError("Invalid endpoint URL. Enter a full http:// or https:// URL (for example https://api.openai.com/v1 or http://127.0.0.1:11434/v1).", "bad_url")
  }
  let parsed
  try {
    parsed = new URL(clean)
  } catch {
    throw makeEndpointError("Invalid endpoint URL. Enter a full http:// or https:// URL (for example https://api.openai.com/v1 or http://127.0.0.1:11434/v1).", "bad_url")
  }
  if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") || !parsed.hostname) {
    throw makeEndpointError("Invalid endpoint URL. Enter a full http:// or https:// URL (for example https://api.openai.com/v1 or http://127.0.0.1:11434/v1).", "bad_url")
  }
  return clean
}

function normalizeLocalUrl(raw, fallback) {
  const clean = stripTrailingSlash(raw || fallback)
  try {
    const parsed = new URL(clean)
    if (parsed.pathname === "/" || parsed.pathname === "") return `${clean}/v1`
  } catch {}
  return clean
}

export function rootUrlOf(baseUrl) {
  return stripChatCompletionsSuffix(baseUrl).replace(/\/v1$/i, "")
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
  const envUrl =
    env.D20_OPENAI_BASE_URL?.trim() ||
    (env.OPENAI_API_KEY?.trim() ? "https://api.openai.com/v1" : "") ||
    (env.OPENROUTER_API_KEY?.trim() ? DEFAULT_OPENROUTER_URL : "")
  if (envUrl) {
    const fromOpenRouter = !env.D20_OPENAI_BASE_URL?.trim() && !env.OPENAI_API_KEY?.trim() && Boolean(env.OPENROUTER_API_KEY?.trim())
    return {
      baseUrl: stripTrailingSlash(envUrl),
      apiKey: env.D20_OPENAI_API_KEY?.trim() || env.OPENAI_API_KEY?.trim() || env.OPENROUTER_API_KEY?.trim() || undefined,
      model: env.D20_OPENAI_MODEL?.trim() || (fromOpenRouter ? OPENROUTER_FEATURED[0].id : undefined),
    }
  }
  return null
}

/**
 * Resolves the endpoint settings for `lmstudio`, `ollama`, or `openai`.
 */
export function resolveHttpEndpoint(provider, { dataDir, env = process.env } = {}) {
  if (provider === "lmstudio") {
    const baseUrl = normalizeLocalUrl(env.D20_LMSTUDIO_URL, DEFAULT_LMSTUDIO_URL)
    return { provider, baseUrl, apiKey: env.D20_LMSTUDIO_API_KEY?.trim() || undefined, model: env.D20_LMSTUDIO_MODEL?.trim() || undefined, isLmStudio: true }
  }
  if (provider === "ollama") {
    const baseUrl = normalizeLocalUrl(env.D20_OLLAMA_URL, DEFAULT_OLLAMA_URL)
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

export function isNonChatModel(model) {
  if (isEmbeddingModel(model) || isEncoderModel(model)) return true
  const id = String(model.id ?? "")
  return /(?:^|[-_/:])(whisper|tts|dall-e|gpt-image|moderation|rerank|transcribe|realtime|sora|babbage|davinci|curie|ada)(?:$|[-_/:0-9])/i.test(id)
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
        name: typeof row.name === "string" && row.name.trim() ? row.name.trim() : undefined,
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
  const chat = models.filter((m) => !isNonChatModel(m))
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

function extractServerErrorMessage(raw) {
  const trimmed = String(raw ?? "").trim()
  if (!trimmed) return ""
  try {
    const parsed = JSON.parse(trimmed)
    if (isRecord(parsed)) {
      if (isRecord(parsed.error) && typeof parsed.error.message === "string" && parsed.error.message.trim()) return parsed.error.message.trim()
      if (typeof parsed.error === "string" && parsed.error.trim()) return parsed.error.trim()
      if (typeof parsed.message === "string" && parsed.message.trim()) return parsed.message.trim()
      if (typeof parsed.detail === "string" && parsed.detail.trim()) return parsed.detail.trim()
    }
  } catch {}
  return trimmed.replace(/\s+/g, " ").slice(0, 240)
}

export function formatHttpError(provider, baseUrl, status, bodyText, { hasApiKey = false, modelId } = {}) {
  if (status === 429) return new UsageLimitError()
  const detail = extractServerErrorMessage(bodyText)
  const suffix = detail ? ` (${detail})` : ""
  if (status === 401 || status === 403) {
    if (!hasApiKey) {
      return makeEndpointError(
        `Authentication required at ${baseUrl} (HTTP ${status})${suffix}. Add a valid API key in Settings → Local & Custom AI.`,
        "auth_error",
        { fatal: true, status }
      )
    }
    return makeEndpointError(
      `API key rejected by ${baseUrl} (HTTP ${status})${suffix}. Check your API key in Settings → Local & Custom AI.`,
      "auth_error",
      { fatal: true, status }
    )
  }
  if (status === 404 && modelId && /model|not found/i.test(detail || "model")) {
    return makeEndpointError(
      `Model "${modelId}" was not found at ${baseUrl} (HTTP 404)${suffix}. Check the model id or load it in ${providerLabel(provider)}.`,
      "model_not_found",
      { fatal: true, status }
    )
  }
  if (status === 400 && modelId && /model.*(not found|does not exist|invalid)|no such model/i.test(detail)) {
    return makeEndpointError(
      `Model "${modelId}" is not available at ${baseUrl}${suffix}. Pick another model or load it in ${providerLabel(provider)}.`,
      "model_not_found",
      { fatal: true, status }
    )
  }
  const retryable = shouldRetryStatus(status)
  return makeEndpointError(
    `${providerLabel(provider)} returned HTTP ${status}${suffix || "."}`,
    retryable ? "transient_http" : "http_error",
    { fatal: !retryable, status }
  )
}

function formatOfflineError(provider, baseUrl, err) {
  const isTimeout = err?.name === "TimeoutError" || err?.name === "AbortError" || /timeout|aborted/i.test(String(err?.message ?? ""))
  if (provider === "lmstudio") {
    return makeEndpointError(
      isTimeout
        ? `LM Studio at ${baseUrl} timed out. Make sure its Local Server is running and responsive.`
        : `LM Studio is not running at ${baseUrl}. Start LM Studio's Local Server and retry.`,
      "offline",
      { fatal: true }
    )
  }
  if (provider === "ollama") {
    return makeEndpointError(
      isTimeout
        ? `Ollama at ${baseUrl} timed out. Make sure Ollama is running and responsive.`
        : `Ollama is not running at ${baseUrl}. Start Ollama and retry.`,
      "offline",
      { fatal: true }
    )
  }
  return makeEndpointError(
    isTimeout
      ? `Timed out connecting to ${baseUrl}. Check that the server is reachable and try again.`
      : `Could not reach ${baseUrl}. Make sure the server is running and the URL is right.`,
    "offline",
    { fatal: true }
  )
}

function formatNoModelsError(provider, baseUrl, totalModels) {
  if (provider === "lmstudio") {
    return makeEndpointError(
      totalModels > 0
        ? `Connected to LM Studio at ${baseUrl}, but only embedding/non-chat models were found. Load a chat model in LM Studio and retry.`
        : `Connected to LM Studio at ${baseUrl}, but no chat models are loaded. Load a chat model in LM Studio and retry.`,
      "no_models",
      { fatal: true }
    )
  }
  if (provider === "ollama") {
    return makeEndpointError(
      totalModels > 0
        ? `Connected to Ollama at ${baseUrl}, but only embedding/non-chat models are installed. Pull a chat model (for example "ollama pull qwen3:14b") and retry.`
        : `Connected to Ollama at ${baseUrl}, but no chat models are installed. Pull a chat model (for example "ollama pull qwen3:14b") and retry.`,
      "no_models",
      { fatal: true }
    )
  }
  return makeEndpointError(
    totalModels > 0
      ? `Connected to ${baseUrl}, but no chat models were listed (only embeddings/non-chat models). Enter a default model id and retry.`
      : `Connected to ${baseUrl}, but no chat models were returned. Load a model or enter a default model id and retry.`,
    "no_models",
    { fatal: true }
  )
}

function catalogUrlsOf(baseUrl, provider) {
  const cleanBase = stripChatCompletionsSuffix(baseUrl)
  const root = rootUrlOf(cleanBase)
  const urls =
    provider === "lmstudio"
      ? [`${root}/api/v1/models`, `${root}/api/v0/models`, `${root}/v1/models`]
      : provider === "ollama"
        ? [`${root}/v1/models`, `${root}/api/tags`]
        : [`${cleanBase}/models`, `${root}/v1/models`]
  return [...new Set(urls)]
}

/**
 * Fetches available models plus structured diagnostic status (auth failure, offline, HTTP error, or empty catalog).
 */
export async function inspectModelCatalog(baseUrl, { timeoutMs = 4000, headers = {}, fetch: fetchImpl = fetch, provider = "openai", hasApiKey = false } = {}) {
  let cleanBase
  try {
    cleanBase = validateBaseUrl(baseUrl)
  } catch (err) {
    return { ok: false, code: "bad_url", models: [], chatModels: [], error: err }
  }
  const urls = catalogUrlsOf(cleanBase, provider)
  let fallback = []
  let anyOk = false
  let authFailure = null
  let lastHttpFailure = null
  let lastNetworkFailure = null

  for (const url of urls) {
    try {
      const res = await fetchImpl(url, { headers, signal: AbortSignal.timeout(timeoutMs) })
      if (res.status === 429) return { ok: false, code: "http_error", status: 429, baseUrl: cleanBase, models: [], chatModels: [], error: new UsageLimitError() }
      if (res.status === 401 || res.status === 403) {
        const errText = await res.text().catch(() => "")
        authFailure = formatHttpError(provider, cleanBase, res.status, errText, { hasApiKey })
        continue
      }
      if (!res.ok) {
        const errText = await res.text().catch(() => "")
        lastHttpFailure ??= { status: res.status, bodyText: errText }
        continue
      }
      anyOk = true
      const json = await res.json().catch(() => null)
      const list = asModelList(json)
      if (list.length === 0) continue
      if (list.some(isLoadedModel) || list.some((m) => m.state !== undefined || m.loaded !== undefined)) {
        const chatModels = list.filter((m) => !isNonChatModel(m))
        return { ok: true, code: chatModels.length ? "ok" : "no_models", baseUrl: cleanBase, models: list, chatModels }
      }
      if (fallback.length === 0) fallback = list
    } catch (err) {
      lastNetworkFailure = err
      continue
    }
  }

  if (fallback.length > 0) {
    const chatModels = fallback.filter((m) => !isNonChatModel(m))
    return { ok: true, code: chatModels.length ? "ok" : "no_models", baseUrl: cleanBase, models: fallback, chatModels }
  }
  if (anyOk) {
    return { ok: true, code: "no_models", baseUrl: cleanBase, models: [], chatModels: [] }
  }
  if (authFailure) {
    return { ok: false, code: "auth_error", baseUrl: cleanBase, models: [], chatModels: [], error: authFailure }
  }
  if (lastHttpFailure) {
    const err = formatHttpError(provider, cleanBase, lastHttpFailure.status, lastHttpFailure.bodyText, { hasApiKey })
    return { ok: false, code: "http_error", status: lastHttpFailure.status, baseUrl: cleanBase, models: [], chatModels: [], error: err }
  }
  return {
    ok: false,
    code: "offline",
    baseUrl: cleanBase,
    models: [],
    chatModels: [],
    error: formatOfflineError(provider, cleanBase, lastNetworkFailure),
  }
}

/**
 * Fetches available models from LM Studio (`/api/v1/models`, `/api/v0/models`), OpenAI (`/v1/models`),
 * or Ollama (`/v1/models`, `/api/tags`).
 */
export async function fetchModelCatalog(baseUrl, { timeoutMs = 4000, headers = {}, fetch: fetchImpl = fetch, provider } = {}) {
  const inspected = await inspectModelCatalog(baseUrl, { timeoutMs, headers, fetch: fetchImpl, provider })
  return inspected.models
}

/**
 * Tests connectivity, authentication, and chat model availability for `lmstudio`, `ollama`, or `openai`.
 * Never throws; returns a structured result suitable for UI display and CLI checks.
 * @param {{ provider?: string; baseUrl?: string; apiKey?: string; model?: string; dataDir?: string; env?: Record<string, string | undefined>; fetch?: typeof fetch; timeoutMs?: number }} [opts]
 */
export async function testHttpEndpoint({ provider = "openai", baseUrl = undefined, apiKey = undefined, model = undefined, dataDir = undefined, env = process.env, fetch: fetchImpl = fetch, timeoutMs = 5000 } = {}) {
  if (!isHttpProvider(provider)) {
    return { ok: false, code: "bad_provider", provider, error: `Unsupported HTTP provider "${provider}".` }
  }
  let resolved
  if (baseUrl !== undefined && String(baseUrl).trim() !== "") {
    resolved = {
      provider,
      baseUrl: stripTrailingSlash(baseUrl),
      apiKey: typeof apiKey === "string" && apiKey.trim() ? apiKey.trim() : undefined,
      model: typeof model === "string" && model.trim() ? model.trim() : undefined,
      isLmStudio: provider === "lmstudio",
    }
  } else {
    resolved = resolveHttpEndpoint(provider, { dataDir, env })
    if (!resolved) {
      return {
        ok: false,
        code: "not_configured",
        provider,
        error: "No OpenAI-compatible endpoint is saved yet. Enter a base URL first.",
      }
    }
    if (typeof apiKey === "string" && apiKey.trim()) resolved = { ...resolved, apiKey: apiKey.trim() }
    if (typeof model === "string" && model.trim()) resolved = { ...resolved, model: model.trim() }
  }

  let validUrl
  try {
    validUrl = validateBaseUrl(resolved.baseUrl)
  } catch (err) {
    return { ok: false, code: "bad_url", provider, baseUrl: resolved.baseUrl, error: err.message }
  }

  const headers = { "content-type": "application/json" }
  if (resolved.apiKey) headers.authorization = `Bearer ${resolved.apiKey}`

  const inspected = await inspectModelCatalog(validUrl, {
    timeoutMs,
    headers,
    fetch: fetchImpl,
    provider,
    hasApiKey: Boolean(resolved.apiKey),
  })

  if (!inspected.ok) {
    // Some custom OpenAI-compatible proxies do not expose GET /models (404/405/501) but still work when a model id is given.
    if (inspected.code === "http_error" && [404, 405, 501].includes(inspected.status) && resolved.model) {
      return {
        ok: true,
        code: "ok",
        provider,
        baseUrl: validUrl,
        model: resolved.model,
        models: [resolved.model],
        modelCount: 1,
        warning: `Server did not expose /models (HTTP ${inspected.status}); using configured model "${resolved.model}".`,
      }
    }
    return {
      ok: false,
      code: inspected.code,
      provider,
      baseUrl: validUrl,
      error: inspected.error?.message ?? `Could not connect to ${validUrl}.`,
    }
  }

  const chat = inspected.chatModels
  if (chat.length === 0) {
    if (resolved.model && provider === "openai") {
      return {
        ok: true,
        code: "ok",
        provider,
        baseUrl: validUrl,
        model: resolved.model,
        models: [resolved.model],
        modelCount: 1,
        warning: `Connected to ${validUrl}, though /models listed no chat models; using "${resolved.model}".`,
      }
    }
    return {
      ok: false,
      code: "no_models",
      provider,
      baseUrl: validUrl,
      error: formatNoModelsError(provider, validUrl, inspected.models.length).message,
    }
  }

  const picked = pickSingleChatModel(chat, resolved.model)
  const listedIds = chat.map((m) => m.id)
  if (resolved.model && !chat.some((m) => m.id === resolved.model || modelIDsMatch(m.id, resolved.model))) {
    if (provider === "lmstudio" || provider === "ollama") {
      return {
        ok: false,
        code: "model_not_found",
        provider,
        baseUrl: validUrl,
        models: listedIds.slice(0, 20),
        modelCount: chat.length,
        error: `Model "${resolved.model}" was not found at ${validUrl}. Available: ${listedIds.slice(0, 5).join(", ")}.`,
      }
    }
    return {
      ok: true,
      code: "ok",
      provider,
      baseUrl: validUrl,
      model: resolved.model,
      models: [resolved.model, ...listedIds.slice(0, 19)],
      modelCount: chat.length,
      warning: `Connected (${chat.length} models listed), though "${resolved.model}" was not in /models.`,
    }
  }

  return {
    ok: true,
    code: "ok",
    provider,
    baseUrl: validUrl,
    model: picked,
    models: listedIds.slice(0, 20),
    modelCount: chat.length,
  }
}

/**
 * Strips inline reasoning/thought tags from a model's response so downstream JSON/prose parsing sees only the answer.
 * Also handles orphan closing tags (e.g. `...</think>` when a chat template injected `<think>` into the prompt prefix).
 */
export function cleanThought(text) {
  let out = String(text ?? "").replace(/^\uFEFF/, "")
  for (const { open, close, caseInsensitive } of FAMILY_TAGS) {
    while (true) {
      const hay = caseInsensitive ? out.toLowerCase() : out
      const openNeedle = caseInsensitive ? open.toLowerCase() : open
      const closeNeedle = caseInsensitive ? close.toLowerCase() : close
      const start = hay.indexOf(openNeedle)
      if (start < 0) break
      const end = hay.indexOf(closeNeedle, start + openNeedle.length)
      if (end < 0) {
        out = out.slice(0, start)
        break
      }
      out = out.slice(0, start) + out.slice(end + closeNeedle.length)
    }
  }
  // If a chat template injected `<think>` before generation, only the closing tag appears in the completion.
  for (const close of ORPHAN_CLOSE_TAGS) {
    const lower = out.toLowerCase()
    const idx = lower.lastIndexOf(close)
    if (idx >= 0) {
      out = out.slice(idx + close.length)
    }
  }
  return out.trim()
}

/**
 * Removes trailing commas before `}` or `]` outside of JSON string literals.
 */
export function stripTrailingCommas(text) {
  let out = ""
  let inString = false
  let escaped = false
  const s = String(text ?? "")
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (inString) {
      out += ch
      if (escaped) {
        escaped = false
      } else if (ch === "\\") {
        escaped = true
      } else if (ch === '"') {
        inString = false
      }
      continue
    }
    if (ch === '"') {
      inString = true
      out += ch
      continue
    }
    if (ch === ",") {
      let j = i + 1
      while (j < s.length && /\s/.test(s[j])) j++
      if (s[j] === "}" || s[j] === "]") continue
    }
    out += ch
  }
  return out
}

function tryParseJson(text) {
  const trimmed = String(text ?? "").trim()
  if (!trimmed) return { ok: false }
  try {
    return { ok: true, value: JSON.parse(trimmed) }
  } catch {
    try {
      return { ok: true, value: JSON.parse(stripTrailingCommas(trimmed)) }
    } catch {
      return { ok: false }
    }
  }
}

function scanBalancedJsonSpans(text) {
  const spans = []
  const s = String(text ?? "")
  for (let i = 0; i < s.length; i++) {
    const open = s[i]
    if (open !== "{" && open !== "[") continue
    const stack = [open === "{" ? "}" : "]"]
    let inString = false
    let escaped = false
    let foundEnd = -1
    for (let j = i + 1; j < s.length; j++) {
      const ch = s[j]
      if (inString) {
        if (escaped) escaped = false
        else if (ch === "\\") escaped = true
        else if (ch === '"') inString = false
        continue
      }
      if (ch === '"') {
        inString = true
      } else if (ch === "{") {
        stack.push("}")
      } else if (ch === "[") {
        stack.push("]")
      } else if (ch === "}" || ch === "]") {
        if (stack[stack.length - 1] !== ch) break
        stack.pop()
        if (stack.length === 0) {
          foundEnd = j
          break
        }
      }
    }
    if (foundEnd > i) {
      spans.push(s.slice(i, foundEnd + 1))
      i = foundEnd
    }
  }
  return spans
}

/**
 * Extracts parsed JSON candidates from a model reply, handling `<think>` / reasoning blocks,
 * markdown fences (with or without preamble/postamble), bare embedded JSON objects/arrays,
 * and trailing commas from local models without strict `json_schema` enforcement.
 */
export function extractJsonCandidates(rawText) {
  const cleaned = cleanThought(rawText)
  if (!cleaned) return []
  const candidates = []
  const seen = new Set()
  const addCandidate = (fragment) => {
    const key = fragment.trim()
    if (!key || seen.has(key)) return
    seen.add(key)
    const parsed = tryParseJson(key)
    if (parsed.ok) candidates.push(parsed.value)
  }

  // 1. Direct JSON fast path.
  addCandidate(cleaned)

  // 2. Markdown code fences (preferring the last block when a model includes an earlier example).
  const fenced = []
  const fenceRe = /```(?:json|jsonc)?\s*\r?\n?([\s\S]*?)```/gi
  let match
  while ((match = fenceRe.exec(cleaned)) !== null) {
    if (match[1]?.trim()) fenced.push(match[1].trim())
  }
  for (let i = fenced.length - 1; i >= 0; i--) {
    addCandidate(fenced[i])
  }

  // 3. Balanced top-level JSON objects/arrays embedded in prose.
  const spans = scanBalancedJsonSpans(cleaned)
  for (let i = spans.length - 1; i >= 0; i--) {
    addCandidate(spans[i])
  }
  return candidates
}

/**
 * Parses the best JSON value from a model reply or throws a SyntaxError if none can be extracted.
 */
export function extractJsonValue(rawText) {
  const candidates = extractJsonCandidates(rawText)
  if (candidates.length > 0) return candidates[0]
  throw new SyntaxError("Response did not contain valid JSON.")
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
  return status === 502 || status === 503 || status === 504
}

function isContextOverflow(text) {
  return /context.*(length|limit|window|overflow)|maximum context|too many tokens|prompt is too long|exceeds.*context/i.test(String(text ?? ""))
}

function isModelMissingError(text) {
  return /model.*(not found|does not exist|invalid)|no such model/i.test(String(text ?? ""))
}

function thinkOffMode(modelId) {
  const id = String(modelId ?? "")
  if (/qwen3|qwq/i.test(id) && !/instruct|thinking/i.test(id)) return "no_think"
  return undefined
}

function extractMessageText(content) {
  if (typeof content === "string") return content
  if (Array.isArray(content)) {
    return content
      .map((part) => (isRecord(part) && typeof part.text === "string" ? part.text : ""))
      .join("")
  }
  return ""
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

  const consumeLine = (rawLine) => {
    const line = rawLine.trim()
    if (!line.startsWith("data:")) return
    const payload = line.slice(5).trim()
    if (!payload || payload === "[DONE]") return
    let ev
    try {
      ev = JSON.parse(payload)
    } catch {
      return
    }
    if (typeof ev.model === "string" && ev.model) model = ev.model
    if (isRecord(ev.usage)) usage = ev.usage
    const choice = Array.isArray(ev.choices) && isRecord(ev.choices[0]) ? ev.choices[0] : null
    if (!choice) return
    if (isRecord(choice.message)) {
      const msgText = extractMessageText(choice.message.content)
      if (msgText) content = msgText
      const msgThought = typeof choice.message.reasoning_content === "string" ? choice.message.reasoning_content : typeof choice.message.reasoning === "string" ? choice.message.reasoning : ""
      if (msgThought) thought = msgThought
    }
    const delta = isRecord(choice.delta) ? choice.delta : null
    if (delta) {
      const piece = extractMessageText(delta.content)
      if (piece) {
        content += piece
        if (loops(content)) throw makeEndpointError("model stuck in a repetition loop", "repetition_loop", { fatal: true })
      }
      const rPiece = typeof delta.reasoning_content === "string" ? delta.reasoning_content : typeof delta.reasoning === "string" ? delta.reasoning : ""
      if (rPiece) {
        thought += rPiece
        if (loops(thought)) throw makeEndpointError("model stuck in a repetition loop", "repetition_loop", { fatal: true })
      }
    }
  }

  try {
    while (true) {
      if (signal?.aborted) throw new Error("aborted")
      const { value, done } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split(/\r?\n/)
      buffer = lines.pop() ?? ""
      for (const rawLine of lines) consumeLine(rawLine)
    }
    buffer += decoder.decode()
    if (buffer.trim()) {
      for (const rawLine of buffer.split(/\r?\n/)) consumeLine(rawLine)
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
    fetchModelCatalog(normalizeLocalUrl(env.D20_LMSTUDIO_URL, DEFAULT_LMSTUDIO_URL), { timeoutMs, fetch: fetchImpl, provider: "lmstudio" }).catch(() => []),
    fetchModelCatalog(normalizeLocalUrl(env.D20_OLLAMA_URL, DEFAULT_OLLAMA_URL), { timeoutMs, fetch: fetchImpl, provider: "ollama" }).catch(() => []),
  ])
  if (lmModels.some((m) => !isNonChatModel(m))) found.push("lmstudio")
  if (ollamaModels.some((m) => !isNonChatModel(m))) found.push("ollama")
  const openai = readOpenAiConfig(dataDir, env)
  if (openai) {
    try {
      validateBaseUrl(openai.baseUrl)
      found.push("openai")
    } catch {}
  }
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
    this.jsonMode = "json_schema"
    this.includeStreamOptions = true
    this.streamSupported = true
    this.endpoint = options.endpoint ?? resolveHttpEndpoint(provider, { dataDir: this.dataDir, env: this.env })
  }

  headers() {
    const out = { "content-type": "application/json" }
    if (this.endpoint?.apiKey) out.authorization = `Bearer ${this.endpoint.apiKey}`
    return out
  }

  async resolveModel() {
    if (!this.endpoint) throw makeEndpointError(`${providerLabel(this.provider)} is not configured.`, "not_configured", { fatal: true })
    const validBaseUrl = validateBaseUrl(this.endpoint.baseUrl)
    if (this.asked) return this.asked
    if (this.endpoint.model) return this.endpoint.model
    if (!this.catalog) {
      const inspected = await inspectModelCatalog(validBaseUrl, {
        timeoutMs: 4000,
        headers: this.headers(),
        fetch: this.fetchImpl,
        provider: this.provider,
        hasApiKey: Boolean(this.endpoint.apiKey),
      })
      if (!inspected.ok) throw inspected.error
      this.catalog = inspected.models
    }
    const picked = pickSingleChatModel(this.catalog)
    if (!picked) throw formatNoModelsError(this.provider, validBaseUrl, this.catalog.length)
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
        const catalog = await inspectModelCatalog(this.endpoint.baseUrl, {
          timeoutMs: 4000,
          headers: this.headers(),
          fetch: this.fetchImpl,
          provider: "lmstudio",
        })
        if (catalog.error instanceof UsageLimitError) throw catalog.error
        const match = catalog.models.find((m) => m.id === modelId || modelIDsMatch(m.id, modelId))
        if (match?.instances?.some((inst) => loadConfigFits(inst.config, {}))) return
        const loadUrl = `${rootUrlOf(this.endpoint.baseUrl)}/api/v1/models/load`
        const loaded = await this.fetchImpl(loadUrl, {
          method: "POST",
          headers: this.headers(),
          body: JSON.stringify({ model: modelId, flash_attention: true, offload_kv_cache_to_gpu: true }),
          signal: AbortSignal.timeout(30_000),
        })
        if (loaded.status === 429) throw new UsageLimitError()
      } catch (error) {
        if (error instanceof UsageLimitError) throw error
      }
    })()
    jitGate.set(key, run)
    try {
      await run
    } finally {
      if (jitGate.get(key) === run) jitGate.delete(key)
    }
  }

  async ask(prompt, options = {}) {
    if (this.closed) throw new Error("closed")
    if (!this.endpoint) throw makeEndpointError(`${providerLabel(this.provider)} is not configured.`, "not_configured", { fatal: true })
    const validBaseUrl = validateBaseUrl(this.endpoint.baseUrl)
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

    const url = chatUrlOf(validBaseUrl)
    const hasSchema = Boolean(options?.jsonSchema && isRecord(options.jsonSchema))
    let lastError = null
    let transientRetries = 0
    let adaptations = 0

    while (transientRetries <= 3 && adaptations <= 6) {
      if (this.closed) throw new Error("closed")
      const ac = new AbortController()
      this.aborts.add(ac)
      const requestBody = { ...body }
      if (hasSchema) {
        if (this.jsonMode === "json_schema") {
          requestBody.response_format = {
            type: "json_schema",
            json_schema: { name: "d20_response", schema: options.jsonSchema },
          }
        } else if (this.jsonMode === "json_object") {
          requestBody.response_format = { type: "json_object" }
        }
      }
      const payload = this.streamSupported
        ? { ...requestBody, stream: true, ...(this.includeStreamOptions ? { stream_options: { include_usage: true } } : {}) }
        : { ...requestBody, stream: false }
      try {
        const res = await this.fetchImpl(url, {
          method: "POST",
          headers: this.headers(),
          body: JSON.stringify(payload),
          signal: AbortSignal.any([ac.signal, AbortSignal.timeout(this.timeoutMs)]),
        })
        if (!res.ok) {
          const errText = await res.text().catch(() => "")
          lastError = formatHttpError(this.provider, validBaseUrl, res.status, errText, {
            hasApiKey: Boolean(this.endpoint.apiKey),
            modelId,
          })
          if (res.status === 401 || res.status === 403 || res.status === 429) throw lastError
          if (this.streamSupported && this.includeStreamOptions && (res.status === 400 || res.status === 422) && /stream_options/i.test(errText)) {
            this.includeStreamOptions = false
            adaptations++
            continue
          }
          if (this.streamSupported && (res.status === 400 || res.status === 415 || res.status === 422) && /stream/i.test(errText)) {
            this.streamSupported = false
            adaptations++
            continue
          }
          if ((res.status === 400 || res.status === 422) && /reasoning|enable_thinking/i.test(errText) && ("reasoning_effort" in body || "enable_thinking" in body)) {
            delete body.reasoning_effort
            delete body.enable_thinking
            adaptations++
            continue
          }
          if ((res.status === 400 || res.status === 422) && /temperature|top_p/i.test(errText) && ("temperature" in body || "top_p" in body)) {
            delete body.temperature
            delete body.top_p
            adaptations++
            continue
          }
          if (
            hasSchema &&
            (res.status === 400 || res.status === 422) &&
            this.jsonMode !== "none" &&
            !isContextOverflow(errText) &&
            !isModelMissingError(errText) &&
            (/response_format|json_schema|json_object|schema|grammar|structured|additionalProperties|strict|unsupported/i.test(errText) || res.status === 422)
          ) {
            this.jsonMode = this.jsonMode === "json_schema" ? "json_object" : "none"
            adaptations++
            continue
          }
          if (isContextOverflow(errText) && adaptations < 5 && body.max_tokens !== 512) {
            body.max_tokens = 512
            delete body.reasoning_effort
            adaptations++
            continue
          }
          if (shouldRetryStatus(res.status) && transientRetries < 3) {
            transientRetries++
            await new Promise((r) => setTimeout(r, 350 * transientRetries))
            continue
          }
          throw lastError
        }
        const contentType = res.headers.get("content-type") ?? ""
        if (this.streamSupported && contentType.includes("text/event-stream")) {
          const got = await readStreamResponse(res, { signal: ac.signal })
          if (got.model) this.model = got.model
          return { text: got.text, failed: !got.text.trim(), providerTurns: 1, usage: got.usage }
        }
        const json = await res.json()
        const rawText = extractMessageText(json?.choices?.[0]?.message?.content)
        const text = cleanThought(rawText)
        if (typeof json?.model === "string" && json.model) this.model = json.model
        return { text, failed: !text.trim(), providerTurns: 1, usage: normalizeOpenAiUsage(json?.usage) }
      } catch (err) {
        if (this.closed) throw new Error("closed")
        const error = err instanceof Error ? err : new Error(String(err))
        if (error.fatal || /repetition loop/i.test(error.message)) throw error
        if (this.streamSupported && /empty stream|stream/i.test(error.message) && adaptations < 5) {
          this.streamSupported = false
          adaptations++
          continue
        }
        // Connection refused / DNS failure means the server is offline — fail fast with a clear message.
        const causeCode = error.cause?.code ?? error.code ?? ""
        if (["ECONNREFUSED", "ENOTFOUND", "EHOSTUNREACH", "ENETUNREACH"].includes(String(causeCode))) {
          throw formatOfflineError(this.provider, validBaseUrl, error)
        }
        // A full request timeout (120 s by default) should fail fast instead of retrying 3x into the runtime's 480 s deadline.
        if (error.name === "TimeoutError" || error.name === "AbortError") {
          throw formatOfflineError(this.provider, validBaseUrl, error)
        }
        lastError = error
        if (transientRetries >= 3) {
          if (error.name === "TypeError" || error.name === "TimeoutError" || error.name === "AbortError") {
            throw formatOfflineError(this.provider, validBaseUrl, error)
          }
          throw lastError
        }
        transientRetries++
        await new Promise((r) => setTimeout(r, 350 * transientRetries))
      } finally {
        this.aborts.delete(ac)
      }
    }
    throw lastError ?? makeEndpointError(`${providerLabel(this.provider)} request failed.`, "http_error", { fatal: false })
  }

  async describe() {
    if (!this.endpoint) return {}
    let validBaseUrl
    try {
      validBaseUrl = validateBaseUrl(this.endpoint.baseUrl)
    } catch {
      return { name: this.endpoint.model ?? providerLabel(this.provider) }
    }
    const list = await fetchModelCatalog(validBaseUrl, {
      timeoutMs: 3000,
      headers: this.headers(),
      fetch: this.fetchImpl,
      provider: this.provider,
    })
    const chat = list.filter((m) => !isNonChatModel(m))
    if (isOpenRouterUrl(validBaseUrl)) {
      const byId = new Map(chat.map((m) => [m.id, m]))
      const featured = OPENROUTER_FEATURED.filter((m) => !byId.size || byId.has(m.id))
      const options = (featured.length ? featured : OPENROUTER_FEATURED).map((m) => ({ value: m.id, name: m.name }))
      const explicit = this.asked ?? this.endpoint.model
      if (explicit && !options.some((o) => o.value === explicit)) {
        options.unshift({ value: explicit, name: byId.get(explicit)?.name ?? explicit })
      }
      const chosen = (explicit && options.find((o) => o.value === explicit)) || options[0]
      return {
        name: chosen?.name ?? "OpenRouter",
        source: "OpenRouter",
        ...(options.length ? { options } : {}),
      }
    }
    const picked = pickSingleChatModel(chat, this.asked ?? this.endpoint.model)
    const sorted = picked
      ? [chat.find((m) => m.id === picked), ...chat.filter((m) => m.id !== picked)].filter(Boolean)
      : chat
    const options = sorted.slice(0, 60).map((m) => ({ value: m.id, name: m.id }))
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
