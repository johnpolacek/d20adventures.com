import assert from "node:assert/strict"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { createServer } from "node:http"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import {
  asModelList,
  chatUrlOf,
  cleanThought,
  configFileName,
  extractJsonCandidates,
  extractJsonValue,
  fetchModelCatalog,
  isNonChatModel,
  loadConfigFits,
  loops,
  normalizeOpenAiUsage,
  OpenAiCompatibleSession,
  pickSingleChatModel,
  probeHttpProviders,
  readOpenAiConfig,
  recommendedSampling,
  rootUrlOf,
  stripTrailingCommas,
  testHttpEndpoint,
  validateBaseUrl,
} from "./openai-compatible.mjs"
import { createSession } from "./sessions.mjs"

function startMockServer(handler) {
  return new Promise((resolve, reject) => {
    const server = createServer((req, res) => {
      let body = ""
      req.on("data", (chunk) => {
        body += chunk
      })
      req.on("end", () => {
        Promise.resolve(handler(req, res, body)).catch((err) => {
          if (!res.headersSent) {
            res.statusCode = 500
            res.end(String(err))
          }
        })
      })
    })
    server.on("error", reject)
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address()
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}/v1`,
        rootUrl: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise((done) => server.close(done)),
      })
    })
  })
}

async function closedLocalUrl() {
  const srv = await startMockServer((_req, res) => res.end("ok"))
  const url = srv.baseUrl
  await srv.close()
  return url
}

test("asModelList parses LM Studio native, OpenAI /v1/models, and Ollama /api/tags", () => {
  const lm = asModelList({
    models: [
      { key: "gemma-4-12b", type: "llm", loaded_instances: [{ id: "inst-1", config: { flash_attention: true } }] },
      { key: "text-embedding-nomic", type: "embeddings", loaded_instances: [] },
    ],
  })
  assert.equal(lm.length, 2)
  assert.equal(lm[0].id, "gemma-4-12b")
  assert.equal(lm[0].loaded, true)

  const openai = asModelList({ data: [{ id: "gpt-4.1-mini" }, { id: "text-embedding-3-small" }] })
  assert.deepEqual(
    openai.map((m) => m.id),
    ["gpt-4.1-mini", "text-embedding-3-small"]
  )

  const ollama = asModelList({ models: [{ name: "qwen3:14b" }, { name: "nomic-embed-text:latest" }] })
  assert.deepEqual(
    ollama.map((m) => m.id),
    ["qwen3:14b", "nomic-embed-text:latest"]
  )
})

test("pickSingleChatModel skips embeddings, encoders, audio/image models, and prefers loaded chat models", () => {
  const models = [
    { id: "nomic-embed-text", type: "embeddings", loaded: true },
    { id: "modern-bert-classifier", architecture: "modern-bert", loaded: true },
    { id: "whisper-1", loaded: true },
    { id: "dall-e-3", loaded: true },
    { id: "tts-1-hd", loaded: true },
    { id: "omni-moderation-latest", loaded: true },
    { id: "qwen3-32b", type: "llm", loaded: false },
    { id: "gemma-4-12b", type: "llm", loaded: true },
  ]
  assert.equal(isNonChatModel({ id: "whisper-1" }), true)
  assert.equal(isNonChatModel({ id: "gpt-4.1-mini" }), false)
  assert.equal(pickSingleChatModel(models), "gemma-4-12b")
  assert.equal(pickSingleChatModel(models, "qwen3-32b"), "qwen3-32b")
})

test("validateBaseUrl, rootUrlOf, and chatUrlOf normalize valid URLs and reject malformed ones", () => {
  assert.equal(validateBaseUrl("https://api.openai.com/v1/"), "https://api.openai.com/v1")
  assert.equal(rootUrlOf("https://api.openai.com/v1/chat/completions"), "https://api.openai.com")
  assert.equal(chatUrlOf("https://api.openai.com/v1/chat/completions"), "https://api.openai.com/v1/chat/completions")
  assert.equal(chatUrlOf("http://127.0.0.1:11434/v1/"), "http://127.0.0.1:11434/v1/chat/completions")

  for (const bad of ["", "not-a-url", "ftp://example.com/v1", "http://", "https://api.openai.com/v1\nX: y", "https://api example.com/v1"]) {
    assert.throws(() => validateBaseUrl(bad), (err) => err?.code === "bad_url" && err?.fatal === true)
  }
})

test("cleanThought strips inline reasoning channels, case variants, and orphan closing tags", () => {
  assert.equal(cleanThought('<think>weighing options</think>\n{"ok":true}'), '{"ok":true}')
  assert.equal(cleanThought('<THINK>checking dc</THINK>\n{"ok":true}'), '{"ok":true}')
  assert.equal(cleanThought('<reasoning>step 1</reasoning>Ready.'), "Ready.")
  assert.equal(cleanThought('<|channel>thought\nchecking rules\n<channel|>The door opens.'), "The door opens.")
  assert.equal(cleanThought("<|channel|>analysis<|message|>thinking<|end|>Ready."), "Ready.")
  // Chat templates often prefill `<think>`, leaving only `</think>` in the model completion.
  assert.equal(cleanThought('Let me check the DC first.\n</think>\n{"requiresRoll":true}'), '{"requiresRoll":true}')
  // Unclosed thought with no answer yields empty string.
  assert.equal(cleanThought("<think>still thinking without finishing"), "")
})

test("extractJsonValue and extractJsonCandidates recover JSON from think tags, fences, prose, and trailing commas", () => {
  assert.deepEqual(extractJsonValue('<think>drafting</think>\n```json\n{"narration":"The gate opens.","dc":12,}\n```'), {
    narration: "The gate opens.",
    dc: 12,
  })
  assert.deepEqual(
    extractJsonValue('Here is the result:\n```json\n{"say":"Wait, \\"hold {on}\\", she said.","items":["key",]}\n```\nHope this helps!'),
    {
      say: 'Wait, "hold {on}", she said.',
      items: ["key"],
    }
  )
  assert.deepEqual(extractJsonValue('Sure! {"ok":true,"n":2} Let me know if you need more.'), { ok: true, n: 2 })
  const multi = extractJsonCandidates('Example:\n```json\n{"wrong":1}\n```\nFinal answer:\n```json\n{"right":2}\n```')
  assert.deepEqual(multi[0], { right: 2 })
  assert.deepEqual(multi[1], { wrong: 1 })
  assert.equal(stripTrailingCommas('{"a":"keep, }", "b":[1, 2, ],}'), '{"a":"keep, }", "b":[1, 2 ]}')
  assert.throws(() => extractJsonValue("<think>only thoughts"), SyntaxError)
})

test("loops detects stuck repeating tails and leaves normal prose untouched", () => {
  assert.equal(loops("Hello, welcome to Kordavos. The lanterns flicker along the quay."), false)
  assert.equal(loops("thought\n".repeat(10)), true)
  assert.equal(loops(`{"a":1${"}".repeat(70)}`), true)
})

test("recommendedSampling picks family defaults for Gemma and Qwen3", () => {
  assert.deepEqual(recommendedSampling("gemma-4-12b-it"), { temperature: 1, topP: 0.95, topK: 64 })
  assert.deepEqual(recommendedSampling("qwen3:14b", true), { temperature: 0.6, topP: 0.95, topK: 20 })
  assert.deepEqual(recommendedSampling("qwen3:14b", false), { temperature: 0.7, topP: 0.8, topK: 20 })
})

test("loadConfigFits rejects disabled flash attention or mismatched context length", () => {
  assert.equal(loadConfigFits({ flash_attention: true, offload_kv_cache_to_gpu: true, eval_batch_size: 512, context_length: 16384 }, { contextLength: 16384 }), true)
  assert.equal(loadConfigFits({ flash_attention: false }, {}), false)
  assert.equal(loadConfigFits({ context_length: 4096 }, { contextLength: 16384 }), false)
})

test("normalizeOpenAiUsage maps OpenAI prompt/cached/completion tokens to D20 token shape", () => {
  assert.deepEqual(
    normalizeOpenAiUsage({
      prompt_tokens: 1000,
      completion_tokens: 250,
      prompt_tokens_details: { cached_tokens: 400 },
    }),
    {
      input_tokens: 600,
      cache_creation_input_tokens: 0,
      cache_read_input_tokens: 400,
      output_tokens: 250,
    }
  )
})

test("readOpenAiConfig reads saved file and respects dev vs prod filename", () => {
  const dir = mkdtempSync(join(tmpdir(), "d20-openai-cfg-"))
  try {
    writeFileSync(join(dir, configFileName({ D20_DEV_BUILD: "1" })), JSON.stringify({ baseUrl: "https://example.test/v1/", apiKey: "sk-test", model: "my-model" }))
    const cfg = readOpenAiConfig(dir, { D20_DEV_BUILD: "1" })
    assert.deepEqual(cfg, { baseUrl: "https://example.test/v1", apiKey: "sk-test", model: "my-model" })
    assert.equal(readOpenAiConfig(dir, {}), null)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("OpenAiCompatibleSession streams SSE, strips reasoning tags, and falls back when reasoning_effort is rejected", async () => {
  const seenBodies = []
  const fakeFetch = async (url, init) => {
    const body = init?.body ? JSON.parse(init.body) : null
    seenBodies.push({ url, body })
    if (seenBodies.length === 1) {
      return new Response("Unknown field: reasoning_effort", { status: 400 })
    }
    const sse = [
      'data: {"model":"qwen3:14b","choices":[{"delta":{"content":"<think>plan</think>{\\"ok\\":true}"}}]}\n\n',
      'data: {"usage":{"prompt_tokens":50,"completion_tokens":12}}\n\n',
      "data: [DONE]\n\n",
    ].join("")
    return new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(sse))
          controller.close()
        },
      }),
      { status: 200, headers: { "content-type": "text/event-stream" } }
    )
  }

  const session = createSession("ollama", process.cwd(), "Be the GM.", "qwen3:14b", "medium", {
    fetch: fakeFetch,
    endpoint: { provider: "ollama", baseUrl: "http://127.0.0.1:11434/v1", isLmStudio: false },
  })
  assert.ok(session instanceof OpenAiCompatibleSession)
  const answer = await session.ask("Roll initiative.")
  assert.equal(answer.text, '{"ok":true}')
  assert.equal(answer.failed, false)
  assert.deepEqual(answer.usage, { input_tokens: 50, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 12 })
  assert.equal(seenBodies.length, 2)
  assert.equal(seenBodies[0].body.reasoning_effort, "medium")
  assert.equal("reasoning_effort" in seenBodies[1].body, false)
  session.close()
})

test("OpenAiCompatibleSession aborts early on repetition loops during streaming", async () => {
  const fakeFetch = async () => {
    const loopChunk = "repeat me ".repeat(12)
    const sse = `data: ${JSON.stringify({ choices: [{ delta: { content: loopChunk } }] })}\n\ndata: [DONE]\n\n`
    return new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(sse))
          controller.close()
        },
      }),
      { status: 200, headers: { "content-type": "text/event-stream" } }
    )
  }
  const session = new OpenAiCompatibleSession("ollama", process.cwd(), "", "llama3", undefined, {
    fetch: fakeFetch,
    endpoint: { provider: "ollama", baseUrl: "http://127.0.0.1:11434/v1", isLmStudio: false },
  })
  await assert.rejects(() => session.ask("Hello"), /repetition loop/i)
})

test("probeHttpProviders detects running LM Studio / Ollama and configured OpenAI endpoint", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d20-probe-"))
  try {
    writeFileSync(join(dir, "openai-provider.json"), JSON.stringify({ baseUrl: "https://api.example.com/v1", apiKey: "sk-123" }))
    const fakeFetch = async (url) => {
      if (String(url).startsWith("http://127.0.0.1:1234/api/v1/models")) {
        return new Response(JSON.stringify({ models: [{ key: "gemma-4-12b", type: "llm", loaded_instances: [{ id: "1", config: {} }] }] }), { status: 200 })
      }
      throw new Error("ECONNREFUSED")
    }
    const found = await probeHttpProviders({ dataDir: dir, env: {}, fetch: fakeFetch, timeoutMs: 200 })
    assert.deepEqual(found, ["lmstudio", "openai"])

    const catalog = await fetchModelCatalog("http://127.0.0.1:1234/v1", { fetch: fakeFetch, provider: "lmstudio", timeoutMs: 200 })
    assert.equal(catalog[0]?.id, "gemma-4-12b")
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("testHttpEndpoint reports clear diagnostics for bad URL, offline server, missing/invalid key, and empty model list", async () => {
  // 1. Bad URL
  const bad = await testHttpEndpoint({ provider: "openai", baseUrl: "not-a-url" })
  assert.equal(bad.ok, false)
  assert.equal(bad.code, "bad_url")
  assert.match(bad.error, /http:\/\/ or https:\/\//i)

  // 2. Offline server (closed local port)
  const deadUrl = await closedLocalUrl()
  const offlineOllama = await testHttpEndpoint({ provider: "ollama", env: { D20_OLLAMA_URL: deadUrl }, timeoutMs: 500 })
  assert.equal(offlineOllama.ok, false)
  assert.equal(offlineOllama.code, "offline")
  assert.match(offlineOllama.error, /Ollama is not running/i)

  const offlineOpenAi = await testHttpEndpoint({ provider: "openai", baseUrl: deadUrl, timeoutMs: 500 })
  assert.equal(offlineOpenAi.ok, false)
  assert.equal(offlineOpenAi.code, "offline")
  assert.match(offlineOpenAi.error, /Could not reach/i)

  // 3. Auth failure: missing key vs invalid key
  const authServer = await startMockServer((req, res) => {
    if (req.headers.authorization !== "Bearer sk-good") {
      res.writeHead(401, { "content-type": "application/json" })
      res.end(JSON.stringify({ error: { message: "Incorrect API key provided" } }))
      return
    }
    res.writeHead(200, { "content-type": "application/json" })
    res.end(JSON.stringify({ data: [{ id: "gpt-4.1-mini" }, { id: "text-embedding-3-small" }] }))
  })
  try {
    const missingKey = await testHttpEndpoint({ provider: "openai", baseUrl: authServer.baseUrl })
    assert.equal(missingKey.ok, false)
    assert.equal(missingKey.code, "auth_error")
    assert.match(missingKey.error, /Authentication required/i)

    const badKey = await testHttpEndpoint({ provider: "openai", baseUrl: authServer.baseUrl, apiKey: "sk-wrong" })
    assert.equal(badKey.ok, false)
    assert.equal(badKey.code, "auth_error")
    assert.match(badKey.error, /API key rejected.*Incorrect API key/i)

    // Saved config in dataDir (no raw key passed directly)
    const dir = mkdtempSync(join(tmpdir(), "d20-test-ep-"))
    try {
      writeFileSync(join(dir, "openai-provider.json"), JSON.stringify({ baseUrl: authServer.baseUrl, apiKey: "sk-good" }))
      const ok = await testHttpEndpoint({ provider: "openai", dataDir: dir, env: {} })
      assert.equal(ok.ok, true)
      assert.equal(ok.model, "gpt-4.1-mini")
      assert.equal(ok.modelCount, 1)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  } finally {
    await authServer.close()
  }

  // 4. Online server with only embedding models (no chat models loaded)
  const emptyServer = await startMockServer((req, res) => {
    res.writeHead(200, { "content-type": "application/json" })
    if (req.url === "/api/tags") {
      res.end(JSON.stringify({ models: [{ name: "nomic-embed-text:latest" }] }))
      return
    }
    res.end(JSON.stringify({ data: [{ id: "nomic-embed-text:latest" }] }))
  })
  try {
    const noChat = await testHttpEndpoint({ provider: "ollama", env: { D20_OLLAMA_URL: emptyServer.baseUrl } })
    assert.equal(noChat.ok, false)
    assert.equal(noChat.code, "no_models")
    assert.match(noChat.error, /only embedding\/non-chat models/i)
  } finally {
    await emptyServer.close()
  }

  // 5. Proxy that returns 404 on /models but user configured an explicit model id
  const noModelsEndpoint = await startMockServer((_req, res) => {
    res.writeHead(404, { "content-type": "application/json" })
    res.end(JSON.stringify({ error: "Not found" }))
  })
  try {
    const okWithWarning = await testHttpEndpoint({ provider: "openai", baseUrl: noModelsEndpoint.baseUrl, apiKey: "sk-1", model: "my-custom-gm" })
    assert.equal(okWithWarning.ok, true)
    assert.equal(okWithWarning.model, "my-custom-gm")
    assert.match(okWithWarning.warning ?? "", /did not expose \/models/i)
  } finally {
    await noModelsEndpoint.close()
  }
})

test("OpenAiCompatibleSession over real mock HTTP downgrades response_format, handles SSE without trailing newline, and fails fast on 401", async () => {
  const seen = []
  let authFailCount = 0
  const server = await startMockServer((req, res, rawBody) => {
    const body = rawBody ? JSON.parse(rawBody) : null
    if (req.url === "/v1/models") {
      res.writeHead(200, { "content-type": "application/json" })
      res.end(JSON.stringify({ data: [{ id: "local-gm-14b" }] }))
      return
    }
    if (req.url !== "/v1/chat/completions") {
      res.writeHead(404)
      res.end()
      return
    }
    if (req.headers.authorization === "Bearer sk-invalid") {
      authFailCount++
      res.writeHead(401, { "content-type": "application/json" })
      res.end(JSON.stringify({ error: { message: "Invalid token" } }))
      return
    }
    seen.push(body)
    if (body?.response_format?.type === "json_schema") {
      res.writeHead(400, { "content-type": "application/json" })
      res.end(JSON.stringify({ error: { message: "response_format json_schema is not supported by this model" } }))
      return
    }
    if (body?.response_format?.type === "json_object") {
      res.writeHead(400, { "content-type": "application/json" })
      res.end(JSON.stringify({ error: { message: "response_format json_object is unsupported" } }))
      return
    }
    if (body?.stream_options) {
      res.writeHead(400, { "content-type": "application/json" })
      res.end(JSON.stringify({ error: { message: "Unknown field: stream_options" } }))
      return
    }
    res.writeHead(200, { "content-type": "text/event-stream" })
    // Deliberately omit trailing newline on the final SSE data frame.
    res.end('data: {"model":"local-gm-14b","choices":[{"delta":{"reasoning":"checking rules","content":"<think>hmm</think>{\\"ok\\":true}"}}]}')
  })

  try {
    const session = new OpenAiCompatibleSession("ollama", process.cwd(), "Be the GM.", undefined, undefined, {
      env: { D20_OLLAMA_URL: server.rootUrl },
    })
    const first = await session.ask("Reply in JSON.", { jsonSchema: { type: "object", properties: { ok: { type: "boolean" } } } })
    assert.equal(first.text, '{"ok":true}')
    assert.equal(session.model, "local-gm-14b")
    assert.equal(seen.length, 4) // json_schema -> json_object -> drop stream_options -> ok
    assert.equal(seen[0].response_format?.type, "json_schema")
    assert.equal(seen[1].response_format?.type, "json_object")
    assert.equal("response_format" in seen[2], false)
    assert.equal("stream_options" in seen[3], false)

    // Subsequent call remembers downgraded capabilities and succeeds in 1 request.
    const second = await session.ask("Second turn.", { jsonSchema: { type: "object" } })
    assert.equal(second.text, '{"ok":true}')
    assert.equal(seen.length, 5)
    session.close()

    // 401 must fail fast in 1 HTTP attempt (no retry storm).
    const badAuthSession = new OpenAiCompatibleSession("openai", process.cwd(), "", "local-gm-14b", undefined, {
      endpoint: { provider: "openai", baseUrl: server.baseUrl, apiKey: "sk-invalid", isLmStudio: false },
    })
    await assert.rejects(() => badAuthSession.ask("Hello"), /API key rejected.*Invalid token/i)
    assert.equal(authFailCount, 1)
    badAuthSession.close()
  } finally {
    await server.close()
  }
})

test("readOpenAiConfig supports OPENROUTER_API_KEY fallback and OpenRouter describe curates D20 Bench models", async () => {
  const fromOr = readOpenAiConfig(undefined, { OPENROUTER_API_KEY: "sk-or-test" })
  assert.deepEqual(fromOr, {
    baseUrl: "https://openrouter.ai/api/v1",
    apiKey: "sk-or-test",
    model: "deepseek/deepseek-v4.1-flash",
  })
  // Explicit OPENAI_API_KEY takes precedence over OPENROUTER_API_KEY.
  const fromOpenAi = readOpenAiConfig(undefined, { OPENAI_API_KEY: "sk-oa", OPENROUTER_API_KEY: "sk-or-test" })
  assert.equal(fromOpenAi?.baseUrl, "https://api.openai.com/v1")

  const fakeCatalog = [
    ...Array.from({ length: 120 }, (_, i) => ({ id: `noise/model-${i}`, name: `Noise ${i}` })),
    { id: "deepseek/deepseek-v4.1-flash", name: "DeepSeek: DeepSeek V4.1 Flash" },
    { id: "qwen/qwen4-max", name: "Qwen: Qwen4 Max" },
    { id: "minimax/minimax-m4", name: "MiniMax: MiniMax M4" },
    { id: "google/gemini-3.5-flash-lite", name: "Google: Gemini 3.5 Flash Lite" },
    { id: "moonshotai/kimi-k3", name: "Moonshot: Kimi K3" },
  ]
  const fakeFetch = async () => new Response(JSON.stringify({ data: fakeCatalog }), { status: 200, headers: { "content-type": "application/json" } })

  const session = new OpenAiCompatibleSession("openai", process.cwd(), "", undefined, undefined, {
    env: { OPENROUTER_API_KEY: "sk-or-test" },
    fetch: fakeFetch,
  })
  assert.deepEqual(await session.describe(), {
    name: "DeepSeek V4.1 Flash",
    source: "OpenRouter",
    options: [
      { value: "deepseek/deepseek-v4.1-flash", name: "DeepSeek V4.1 Flash" },
      { value: "qwen/qwen4-max", name: "Qwen4 Max" },
      { value: "minimax/minimax-m4", name: "MiniMax M4" },
      { value: "google/gemini-3.5-flash-lite", name: "Gemini 3.5 Flash-Lite" },
    ],
  })

  // A user-specified OpenRouter model outside the featured list is prepended with its catalog name.
  const custom = new OpenAiCompatibleSession("openai", process.cwd(), "", "moonshotai/kimi-k3", undefined, {
    env: { OPENROUTER_API_KEY: "sk-or-test" },
    fetch: fakeFetch,
  })
  const desc = await custom.describe()
  assert.equal(desc.name, "Moonshot: Kimi K3")
  assert.equal(desc.options[0].value, "moonshotai/kimi-k3")
  assert.equal(desc.options.length, 5)
})

test("OpenAiCompatibleSession fails fast on request TimeoutError without retrying into the runtime deadline", async () => {
  let calls = 0
  const slowFetch = async () => {
    calls++
    throw new DOMException("The operation was aborted due to timeout", "TimeoutError")
  }
  const session = new OpenAiCompatibleSession("ollama", process.cwd(), "Be the GM.", "qwen3:14b", undefined, {
    endpoint: { provider: "ollama", baseUrl: "http://127.0.0.1:11434/v1", isLmStudio: false },
    fetch: slowFetch,
    timeoutMs: 50,
  })
  await assert.rejects(
    () => session.ask("Hello"),
    (err) => err instanceof Error && err.fatal === true && err.code === "offline" && /Ollama at .* timed out/i.test(err.message)
  )
  assert.equal(calls, 1)
  session.close()
})
