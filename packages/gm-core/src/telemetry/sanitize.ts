import type { StoryBeat } from "../story/beats"
import type { DiagnosticEntry, ErrorCategory, ErrorSeverity, SharedTranscriptV1 } from "./schema"

const FORBIDDEN_CONTEXT_KEYS = new Set([
  "apikey",
  "api_key",
  "token",
  "accesstoken",
  "access_token",
  "refreshtoken",
  "refresh_token",
  "secret",
  "password",
  "passwd",
  "authorization",
  "cookie",
  "cookies",
  "env",
  "environment",
  "rawrequest",
  "raw_request",
  "headers",
  "save",
  "savedata",
  "prompt",
  "installationsecret",
])

const SECRET_PATTERNS: Array<[RegExp, string]> = [
  [/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, "Bearer [REDACTED_SECRET]"],
  [/\bBasic\s+[A-Za-z0-9+/=]{8,}/gi, "Basic [REDACTED_SECRET]"],
  [/\b(?:sk-ant-|sk-proj-|sk-live-|sk-test-|sk-)[A-Za-z0-9_-]{10,}\b/g, "[REDACTED_SECRET]"],
  [/\bAIza[0-9A-Za-z_-]{20,}\b/g, "[REDACTED_SECRET]"],
  [/\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{16,}\b/g, "[REDACTED_SECRET]"],
  [/\bgithub_pat_[A-Za-z0-9_]{20,}\b/g, "[REDACTED_SECRET]"],
  [/\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g, "[REDACTED_SECRET]"],
  [/\bfal[_-][A-Za-z0-9_-]{12,}\b/gi, "[REDACTED_SECRET]"],
  [/([?&](?:token|key|api_key|apikey|secret|sig|signature|x-amz-signature|x-amz-security-token|x-amz-credential)=)[^&\s"'<>]+/gi, "$1[REDACTED]"],
  [/\b([A-Z0-9_]*(?:API_KEY|SECRET|TOKEN|PASSWORD|CREDENTIAL)[A-Z0-9_]*)\s*=\s*[^\s,;]+/g, "$1=[REDACTED_SECRET]"],
  [/((?:api[_-]?key|authorization|x-api-key|x-d20-install-secret|secret|token)\s*[:=]\s*["']?)[^\s"',;}{]+/gi, "$1[REDACTED_SECRET]"],
]

const EMAIL_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g

function clip(value: string, maxLen: number): string {
  if (value.length <= maxLen) return value
  return `${value.slice(0, Math.max(0, maxLen - 1)).trimEnd()}…`
}

function redactPaths(text: string): string {
  let out = text.replace(/file:\/\/\/([^\s):'"<>]+)/gi, (_m, inner: string) => {
    const parts = inner.split(/[\\/]/).filter(Boolean)
    const leaf = parts[parts.length - 1] ?? "file"
    return `[REDACTED_PATH]/${leaf}`
  })
  out = out.replace(/(?:\/Users\/|\/home\/)[^/\s:'")\]>]+((?:\/[^\s:'")\]>]*)*)/g, (_m, tail: string) => {
    const parts = tail.split("/").filter(Boolean)
    const leaf = parts[parts.length - 1]
    return leaf ? `[REDACTED_PATH]/${leaf}` : "[REDACTED_PATH]"
  })
  out = out.replace(/[A-Za-z]:\\Users\\[^\\\s:'")\]>]+((?:\\[^\s:'")\]>]*)*)/g, (_m, tail: string) => {
    const parts = tail.split("\\").filter(Boolean)
    const leaf = parts[parts.length - 1]
    return leaf ? `[REDACTED_PATH]/${leaf}` : "[REDACTED_PATH]"
  })
  out = out.replace(/\/var\/folders\/[^\s:'")\]>]+/g, "[REDACTED_PATH]")
  return out
}

export function sanitizeSecretsAndPaths(input: string, maxLen = 500): string {
  let out = input.replace(/\r\n/g, "\n").trim()
  for (const [pattern, replacement] of SECRET_PATTERNS) {
    out = out.replace(pattern, replacement)
  }
  out = redactPaths(out)
  return clip(out, maxLen)
}

export function sanitizeText(input: string, maxLen = 500): string {
  const out = sanitizeSecretsAndPaths(input, maxLen * 2).replace(EMAIL_PATTERN, "[REDACTED_EMAIL]")
  return clip(out, maxLen)
}

export function sanitizeStack(stack: string | undefined, maxLen = 2000): string | undefined {
  if (!stack) return undefined
  const trimmed = stack.trim()
  if (!trimmed) return undefined
  let out = sanitizeText(trimmed, maxLen * 2)
  out = out.replace(/https?:\/\/127\.0\.0\.1:\d+/g, "http://127.0.0.1")
  out = out.replace(/https?:\/\/localhost:\d+/g, "http://localhost")
  return clip(out, maxLen)
}

export function sanitizeAssetPath(raw: string | undefined, maxLen = 240): string | undefined {
  if (!raw) return undefined
  let out = raw.trim()
  if (!out) return undefined
  out = out.replace(/[?#].*$/, "")
  out = out.replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\/[^/]+/, "")
  const known = out.match(/\/?(stage\/.+|asset-library\/.+|adventures\/.+|images\/.+)$/)
  if (known?.[1]) {
    out = known[1]
  } else {
    out = redactPaths(out)
    out = out.replace(/^\/+/, "")
  }
  return clip(sanitizeText(out, maxLen), maxLen)
}

export function sanitizeContext(
  context: Record<string, unknown> | undefined
): Record<string, string | number | boolean> | undefined {
  if (!context || typeof context !== "object") return undefined
  const out: Record<string, string | number | boolean> = {}
  let count = 0
  for (const [rawKey, value] of Object.entries(context)) {
    if (count >= 16) break
    const key = rawKey.trim().slice(0, 48)
    if (!key) continue
    const normalized = key.toLowerCase().replace(/[^a-z0-9_]/g, "")
    if (FORBIDDEN_CONTEXT_KEYS.has(normalized) || normalized.includes("secret") || normalized.includes("token") || normalized.includes("apikey") || normalized.includes("password")) {
      continue
    }
    if (typeof value === "boolean") {
      out[key] = value
      count++
    } else if (typeof value === "number" && Number.isFinite(value)) {
      out[key] = value
      count++
    } else if (typeof value === "string") {
      const clean = sanitizeText(value, 200)
      if (clean) {
        out[key] = clean
        count++
      }
    }
  }
  return count > 0 ? out : undefined
}

export function classifyTechnicalError(input: {
  message: string
  source?: string
  assetPath?: string
  errorName?: string
  category?: ErrorCategory
  code?: string
}): { category: ErrorCategory; code: string; severity: ErrorSeverity } {
  const msg = `${input.errorName ?? ""} ${input.message}`.toLowerCase()
  const src = (input.source ?? "").toLowerCase()
  const asset = (input.assetPath ?? "").toLowerCase()

  if (input.category && input.code) {
    return {
      category: input.category,
      code: input.code.toUpperCase().replace(/[^A-Z0-9_]/g, "_").slice(0, 80) || "UNKNOWN_ERROR",
      severity: input.category === "runtime_exception" ? "error" : "error",
    }
  }

  if (msg.includes("webglcontextlost") || msg.includes("context lost") || msg.includes("webgl context")) {
    return { category: "webgl_context_loss", code: "WEBGL_CONTEXT_LOST", severity: "error" }
  }
  if (msg.includes("shader") && (msg.includes("compile") || msg.includes("program") || msg.includes("runnable"))) {
    return { category: "webgl_context_loss", code: "WEBGL_SHADER_PROGRAM_ERROR", severity: "error" }
  }
  if (msg.includes("ktx2") || msg.includes("basis_transcoder") || msg.includes("incomplete ktx2") || asset.endsWith(".ktx2.glb") || asset.includes("/basis/")) {
    if (msg.includes("wasm") || msg.includes("webassembly") || msg.includes("csp") || msg.includes("unsafe-eval") || msg.includes("mime")) {
      return { category: "wasm_init", code: "KTX2_WASM_INIT_FAILED", severity: "error" }
    }
    return {
      category: "ktx2_decode",
      code: msg.includes("incomplete") ? "KTX2_INCOMPLETE_TEXTURES" : "KTX2_TRANSCODE_FAILED",
      severity: "warning",
    }
  }
  if (msg.includes("meshopt") || src.includes("meshopt")) {
    if (msg.includes("wasm") || msg.includes("webassembly") || msg.includes("compile") || msg.includes("instantiate")) {
      return { category: "wasm_init", code: "MESHOPT_WASM_INIT_FAILED", severity: "error" }
    }
    return { category: "meshopt_decode", code: "MESHOPT_DECODE_FAILED", severity: "error" }
  }
  if (msg.includes("webassembly") || msg.includes("wasm")) {
    if (msg.includes("csp") || msg.includes("content security policy") || msg.includes("unsafe-eval")) {
      return { category: "wasm_init", code: "WASM_CSP_BLOCKED", severity: "error" }
    }
    if (msg.includes("mime") || msg.includes("application/wasm")) {
      return { category: "wasm_init", code: "WASM_INVALID_MIME", severity: "error" }
    }
    if (msg.includes("out of memory") || msg.includes("memory")) {
      return { category: "wasm_init", code: "WASM_OOM", severity: "fatal" }
    }
    return { category: "wasm_init", code: "WASM_INIT_FAILED", severity: "error" }
  }
  if (src.includes("files") || msg.includes("sha-256") || msg.includes("hash mismatch") || msg.includes("cache")) {
    return {
      category: "asset_load",
      code: msg.includes("hash") ? "ASSET_HASH_MISMATCH" : "ASSET_FETCH_FAILED",
      severity: "error",
    }
  }
  if (
    src.includes("gltf") ||
    src.includes("models") ||
    src.includes("standee") ||
    src.includes("texture") ||
    src.includes("material") ||
    src.includes("painted") ||
    msg.includes("404") ||
    msg.includes("missing model") ||
    msg.includes("texture failed") ||
    msg.includes("figure for")
  ) {
    return {
      category: "missing_asset",
      code: asset.endsWith(".glb") || msg.includes("model") || msg.includes("figure") ? "MISSING_MODEL" : "MISSING_TEXTURE",
      severity: "warning",
    }
  }
  if (
    src.includes("gm") ||
    src.includes("llm") ||
    src.includes("provider") ||
    msg.includes("request_timeout") ||
    msg.includes("turn_timeout") ||
    msg.includes("usage limit") ||
    msg.includes("invalid response twice")
  ) {
    if (msg.includes("timeout")) return { category: "gm_provider", code: "GM_TIMEOUT", severity: "error" }
    if (msg.includes("usage limit") || msg.includes("429")) return { category: "gm_provider", code: "GM_RATE_LIMIT", severity: "warning" }
    if (msg.includes("invalid response")) return { category: "gm_provider", code: "GM_SCHEMA_EXHAUSTED", severity: "error" }
    return { category: "gm_provider", code: "GM_PROVIDER_ERROR", severity: "error" }
  }
  if (src.includes("unhandledrejection")) {
    return { category: "runtime_exception", code: "UNHANDLED_REJECTION", severity: "error" }
  }
  if (src.includes("rust.panic")) {
    return { category: "runtime_exception", code: "RUST_PANIC", severity: "fatal" }
  }
  return { category: "runtime_exception", code: "RUNTIME_EXCEPTION", severity: "error" }
}

export function errorFingerprint(input: {
  category: ErrorCategory
  code: string
  source: string
  assetPath?: string
  message: string
}): string {
  const sourceSlug = input.source.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").slice(0, 32) || "app"
  if (input.assetPath) {
    const cleanAsset = sanitizeAssetPath(input.assetPath, 64) ?? ""
    return `${input.category}:${input.code}:${sourceSlug}:${cleanAsset}`.slice(0, 160)
  }
  const normalizedMsg = sanitizeText(input.message, 80)
    .toLowerCase()
    .replace(/0x[0-9a-f]+/g, "#")
    .replace(/\b\d+\b/g, "#")
    .replace(/[^a-z0-9#]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 56)
  return `${input.category}:${input.code}:${sourceSlug}:${normalizedMsg || "err"}`.slice(0, 160)
}

export function sanitizeDiagnosticEntry(input: {
  id: string
  ts: number
  message: string
  source: string
  category?: ErrorCategory
  code?: string
  severity?: ErrorSeverity
  encounterId?: string
  turnOrder?: number
  assetPath?: string
  graphicsTier?: DiagnosticEntry["graphicsTier"]
  recoverable?: boolean
  stack?: string
  context?: Record<string, unknown>
}): DiagnosticEntry {
  const cleanAsset = sanitizeAssetPath(input.assetPath)
  const cleanMessage = sanitizeText(input.message || "Unknown error", 500) || "Unknown error"
  const cleanSource = sanitizeText(input.source || "app", 100) || "app"
  const classified = classifyTechnicalError({
    message: cleanMessage,
    source: cleanSource,
    assetPath: cleanAsset,
    category: input.category,
    code: input.code,
  })
  const category = input.category ?? classified.category
  const code = (input.code ?? classified.code).toUpperCase().replace(/[^A-Z0-9_]/g, "_").slice(0, 80) || classified.code
  const severity = input.severity ?? classified.severity
  return {
    id: input.id.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 80) || `diag_${input.ts}`,
    ts: Math.max(0, Math.floor(input.ts)),
    category,
    code,
    severity,
    message: cleanMessage,
    source: cleanSource,
    fingerprint: errorFingerprint({
      category,
      code,
      source: cleanSource,
      assetPath: cleanAsset,
      message: cleanMessage,
    }),
    ...(input.encounterId ? { encounterId: input.encounterId.slice(0, 120) } : {}),
    ...(typeof input.turnOrder === "number" && Number.isFinite(input.turnOrder) ? { turnOrder: Math.max(0, Math.floor(input.turnOrder)) } : {}),
    ...(cleanAsset ? { assetPath: cleanAsset } : {}),
    ...(input.graphicsTier ? { graphicsTier: input.graphicsTier } : {}),
    recoverable: input.recoverable ?? severity !== "fatal",
    ...(input.stack ? { stack: sanitizeStack(input.stack) } : {}),
    ...(input.context ? { context: sanitizeContext(input.context) } : {}),
  }
}

function sanitizeBeatForTranscript(beat: StoryBeat): StoryBeat | null {
  // Defensively exclude any private beat (multiplayer whispers/hidden beats are never shared).
  if ((beat.kind === "action" || beat.kind === "line" || (beat.kind === "feature" && beat.sensed)) && beat.private) return null
  if (beat.kind === "narration" || beat.kind === "action" || beat.kind === "line" || beat.kind === "reply") {
    return {
      ...beat,
      text: sanitizeSecretsAndPaths(beat.text, 4000),
    }
  }
  if (beat.kind === "feature") {
    return {
      ...beat,
      text: sanitizeSecretsAndPaths(beat.text, 1000),
    }
  }
  return beat
}

export function sanitizeTranscriptForUpload(transcript: SharedTranscriptV1): SharedTranscriptV1 {
  if (transcript.mode !== "solo") {
    throw new Error("Only solo desktop transcripts may be shared.")
  }
  return {
    ...transcript,
    adventureTitle: sanitizeText(transcript.adventureTitle, 160),
    model: transcript.model ? sanitizeText(transcript.model, 120) : undefined,
    effort: transcript.effort ? sanitizeText(transcript.effort, 120) : undefined,
    characters: transcript.characters.map((c) => ({
      ...c,
      name: sanitizeSecretsAndPaths(c.name, 120),
    })),
    rounds: transcript.rounds.map((round) => ({
      ...round,
      encounterTitle: round.encounterTitle ? sanitizeText(round.encounterTitle, 120) : undefined,
      model: round.model ? sanitizeText(round.model, 120) : undefined,
      story: round.story
        .map(sanitizeBeatForTranscript)
        .filter((beat): beat is StoryBeat => beat !== null),
    })),
    errorMarkers: transcript.errorMarkers?.map((marker) => ({
      ...marker,
      message: sanitizeText(marker.message, 500),
    })),
  }
}
