import assert from "node:assert/strict"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import {
  asModelList,
  cleanThought,
  configFileName,
  fetchModelCatalog,
  loadConfigFits,
  loops,
  normalizeOpenAiUsage,
  OpenAiCompatibleSession,
  pickSingleChatModel,
  probeHttpProviders,
  readOpenAiConfig,
  recommendedSampling,
} from "./openai-compatible.mjs"
import { createSession } from "./sessions.mjs"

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

test("pickSingleChatModel skips embeddings/encoders and prefers loaded chat models", () => {
  const models = [
    { id: "nomic-embed-text", type: "embeddings", loaded: true },
    { id: "modern-bert-classifier", architecture: "modern-bert", loaded: true },
    { id: "qwen3-32b", type: "llm", loaded: false },
    { id: "gemma-4-12b", type: "llm", loaded: true },
  ]
  assert.equal(pickSingleChatModel(models), "gemma-4-12b")
  assert.equal(pickSingleChatModel(models, "qwen3-32b"), "qwen3-32b")
})

test("cleanThought strips inline reasoning channels without corrupting JSON answers", () => {
  assert.equal(cleanThought('<think>weighing options</think>\n{"ok":true}'), '{"ok":true}')
  assert.equal(cleanThought('<|channel>thought\nchecking rules\n<channel|>The door opens.'), "The door opens.")
  assert.equal(cleanThought("<|channel|>analysis<|message|>thinking<|end|>Ready."), "Ready.")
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
