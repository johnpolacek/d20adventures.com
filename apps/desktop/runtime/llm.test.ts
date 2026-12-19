import assert from "node:assert/strict"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { createServer } from "node:http"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { z } from "zod"
import { accountCommand } from "./account"
import { limiter, localLlm, schemaLlm } from "./llm"
import { UsageLimitError } from "./usage-limit.mjs"

type MockServer = {
  baseUrl: string
  rootUrl: string
  close: () => Promise<void>
}

function startMockServer(handler: (req: import("node:http").IncomingMessage, res: import("node:http").ServerResponse, body: string) => void | Promise<void>): Promise<MockServer> {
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
      const addr = server.address() as { port: number }
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}/v1`,
        rootUrl: `http://127.0.0.1:${addr.port}`,
        close: () => new Promise((done) => server.close(() => done())),
      })
    })
  })
}

async function closedLocalUrl() {
  const srv = await startMockServer((_req, res) => {
    res.end("ok")
  })
  const url = srv.baseUrl
  await srv.close()
  return url
}

test("limiter transfers freed slots without letting a newcomer overtake a queued caller", async () => {
  const limit = limiter(1)
  let running = 0
  let peak = 0
  const order: string[] = []

  let releaseA!: () => void
  const aGate = new Promise<void>((resolve) => {
    releaseA = resolve
  })

  const run = (label: string, gate?: Promise<void>) =>
    limit(async () => {
      running++
      peak = Math.max(peak, running)
      order.push(`start:${label}`)
      if (gate) await gate
      await Promise.resolve()
      order.push(`end:${label}`)
      running--
      return label
    })

  const pA = run("A", aGate)
  const pB = run("B")

  // Schedule C inside the microtask that runs right after A's finally resolves B, before B's body starts.
  let pC!: Promise<string>
  const pAfterA = pA.then(() => {
    pC = run("C")
  })
  releaseA()

  await pAfterA
  const results = await Promise.all([pA, pB, pC])

  assert.deepEqual(results, ["A", "B", "C"])
  assert.equal(peak, 1)
  assert.deepEqual(order, ["start:A", "end:A", "start:B", "end:B", "start:C", "end:C"])
})

test("limiter releases slots after rejections and still caps concurrency", async () => {
  const limit = limiter(2)
  let running = 0
  let peak = 0

  const failing = limit(async () => {
    running++
    peak = Math.max(peak, running)
    await Promise.resolve()
    running--
    throw new Error("boom")
  })
  const ok1 = limit(async () => {
    running++
    peak = Math.max(peak, running)
    await Promise.resolve()
    running--
    return 1
  })
  const ok2 = limit(async () => {
    running++
    peak = Math.max(peak, running)
    await Promise.resolve()
    running--
    return 2
  })

  await assert.rejects(failing, /boom/)
  assert.deepEqual(await Promise.all([ok1, ok2]), [1, 2])
  assert.equal(peak, 2)
})

test("schemaLlm recovers structured JSON from think tags, fenced blocks, prose, and retries invalid output once", async () => {
  const replies = [
    "Sorry, I forgot the JSON format.",
    '<think>Let me output valid JSON.</think>\nHere it is:\n```json\n{"requiresRoll":true,"dc":14,}\n```\nGood luck!',
  ]
  let calls = 0
  const schemaResults: boolean[] = []
  const llm = schemaLlm(
    async () => replies[calls++] ?? "",
    undefined,
    true,
    (firstTry) => schemaResults.push(firstTry)
  )
  const out = await llm.generateObject({
    schema: z.object({ requiresRoll: z.boolean(), dc: z.number() }),
    prompt: "Pick the lock.",
    system: "Be concise.",
  })
  assert.deepEqual(out.object, { requiresRoll: true, dc: 14 })
  assert.deepEqual(schemaResults, [false])
  const broken = schemaLlm(async () => "{}", undefined, true, (ok) => schemaResults.push(ok))
  await assert.rejects(broken.generateObject({ prompt: "test", schema: z.object({ ok: z.boolean() }) }))
  assert.deepEqual(schemaResults, [false, false])
  assert.equal(calls, 2)

  const proseLlm = schemaLlm(async () => "<think>choosing words</think>\nThe harbor fog thickens.")
  const prose = await proseLlm.generateText({ prompt: "Describe the harbor." })
  assert.equal(prose.text, "The harbor fog thickens.")
})

test("end-to-end local Ollama solo GM calls (generateObject + generateText) work with no account and no json_schema support", async () => {
  // Verify zero account state makes zero website calls.
  let accountCalls = 0
  const unlinked = await accountCommand({ kind: "accountStatus" }, "https://d20adventures.com", (async () => {
    accountCalls++
    throw new Error("should not reach website")
  }) as typeof fetch)
  assert.deepEqual(unlinked, { account: { linked: false } })
  assert.equal(accountCalls, 0)

  const seenAuth: Array<string | undefined> = []
  const chatRequests: Array<Record<string, unknown>> = []
  const server = await startMockServer((req, res, rawBody) => {
    seenAuth.push(req.headers.authorization)
    if (req.url === "/api/tags") {
      res.writeHead(200, { "content-type": "application/json" })
      res.end(JSON.stringify({ models: [{ name: "nomic-embed-text:latest" }, { name: "qwen3:14b" }] }))
      return
    }
    if (req.url === "/v1/models") {
      res.writeHead(404, { "content-type": "application/json" })
      res.end(JSON.stringify({ error: "not found" }))
      return
    }
    if (req.url === "/v1/chat/completions") {
      const body = JSON.parse(rawBody) as Record<string, unknown>
      chatRequests.push(body)
      // Simulate an Ollama model/version that rejects json_schema and json_object.
      if (body.response_format) {
        res.writeHead(400, { "content-type": "application/json" })
        res.end(JSON.stringify({ error: { message: "response_format is not supported for this model" } }))
        return
      }
      const userPrompt = String((body.messages as Array<{ role: string; content: string }>).find((m) => m.role === "user")?.content ?? "")
      const isJsonCall = userPrompt.includes("Return only a JSON value")
      res.writeHead(200, { "content-type": "text/event-stream" })
      if (isJsonCall) {
        const content = [
          "<think>Evaluating Branka's search of the dock crates.</think>\n",
          "Here is the structured round outcome:\n",
          "```json\n",
          '{"narration":"Branka pries up the salt-stained lid and spots a brass seal.","adventurePatch":{"characterUpdates":[{"characterId":"branka","inventoryChanges":[{"op":"add","name":"Brass Seal",}],}],},}\n',
          "```\n",
          "End of turn.",
        ].join("")
        res.end(
          `data: ${JSON.stringify({ model: "qwen3:14b", choices: [{ delta: { content } }] })}\n\n` +
            `data: ${JSON.stringify({ usage: { prompt_tokens: 180, completion_tokens: 42 } })}\n\n` +
            "data: [DONE]\n\n"
        )
      } else {
        const content = "<think>Setting the mood.</think>\nLantern light ripples over the dark quay of Kordavos."
        res.end(
          `data: ${JSON.stringify({ model: "qwen3:14b", choices: [{ delta: { content } }] })}\n\n` +
            `data: ${JSON.stringify({ usage: { prompt_tokens: 90, completion_tokens: 16 } })}\n\n` +
            "data: [DONE]\n\n"
        )
      }
      return
    }
    res.writeHead(404)
    res.end()
  })

  const patched: Array<{ characterUpdates?: unknown }> = []
  const callMetrics: Array<{ model?: string; output?: number }> = []
  const schemaHits: boolean[] = []
  const handle = localLlm(
    "ollama",
    process.cwd(),
    (patch) => patched.push(patch),
    true,
    undefined,
    false,
    {
      env: { D20_OLLAMA_URL: server.rootUrl },
      onCall: (call) => callMetrics.push({ model: call.model, output: call.usage?.output_tokens }),
      onSchema: (firstTry) => schemaHits.push(firstTry),
    }
  )

  try {
    const advancementSchema = z.object({
      narration: z.string(),
      adventurePatch: z.object({
        characterUpdates: z.array(z.unknown()).optional(),
      }),
    })
    const obj = await handle.llm.generateObject({
      schema: advancementSchema,
      prompt: "Branka inspects the dockside crate.",
      system: "Run the round.",
    })
    assert.equal(obj.object.narration, "Branka pries up the salt-stained lid and spots a brass seal.")
    assert.equal(patched.length, 1)
    assert.deepEqual(schemaHits, [true])

    const text = await handle.llm.generateText({
      prompt: "Open the scene at the harbor.",
      system: "Be atmospheric.",
    })
    assert.equal(text.text, "Lantern light ripples over the dark quay of Kordavos.")
    assert.equal(seenAuth.every((a) => a === undefined), true)
    assert.deepEqual(callMetrics, [
      { model: "qwen3:14b", output: 42 },
      { model: "qwen3:14b", output: 16 },
    ])
    // Fallback negotiated json_schema -> json_object -> none, then generateText used 1 clean call.
    assert.equal(chatRequests.length, 4)
  } finally {
    handle.close()
    await server.close()
  }
})

test("end-to-end local LM Studio solo GM calls handle JIT load, orphan </think>, and no account state", async () => {
  let loaded = false
  let loadCalls = 0
  const server = await startMockServer((req, res, rawBody) => {
    if (req.url === "/api/v1/models") {
      res.writeHead(200, { "content-type": "application/json" })
      res.end(
        JSON.stringify({
          models: [
            {
              key: "gemma-4-12b-it",
              type: "llm",
              loaded_instances: loaded ? [{ id: "inst-1", config: { flash_attention: true, offload_kv_cache_to_gpu: true, eval_batch_size: 512 } }] : [],
            },
          ],
        })
      )
      return
    }
    if (req.url === "/api/v1/models/load" && req.method === "POST") {
      loadCalls++
      const body = JSON.parse(rawBody) as { model?: string; flash_attention?: boolean; offload_kv_cache_to_gpu?: boolean }
      assert.equal(body.model, "gemma-4-12b-it")
      assert.equal(body.flash_attention, true)
      assert.equal(body.offload_kv_cache_to_gpu, true)
      loaded = true
      res.writeHead(200, { "content-type": "application/json" })
      res.end(JSON.stringify({ status: "loaded" }))
      return
    }
    if (req.url === "/v1/chat/completions") {
      const body = JSON.parse(rawBody) as { messages: Array<{ role: string; content: string }> }
      const userPrompt = body.messages.find((m) => m.role === "user")?.content ?? ""
      res.writeHead(200, { "content-type": "text/event-stream" })
      if (userPrompt.includes("Return only a JSON value")) {
        // Template-injected `<think>` leaves an orphan `</think>` in the streamed text, with no trailing newline.
        res.end(
          `data: ${JSON.stringify({
            model: "gemma-4-12b-it",
            choices: [{ delta: { content: 'Considering difficulty.\n</think>\n{"requiresRoll":true,"skill":"Stealth","dc":13}' } }],
            usage: { prompt_tokens: 140, completion_tokens: 21 },
          })}`
        )
      } else {
        res.end(
          `data: ${JSON.stringify({
            model: "gemma-4-12b-it",
            choices: [{ delta: { content: "The watchman's boots echo past the alley." } }],
            usage: { prompt_tokens: 80, completion_tokens: 12 },
          })}\n\ndata: [DONE]\n\n`
        )
      }
      return
    }
    res.writeHead(404)
    res.end()
  })

  const handle = localLlm("lmstudio", process.cwd(), undefined, true, undefined, false, {
    env: { D20_LMSTUDIO_URL: server.baseUrl },
  })
  try {
    const roll = await handle.llm.generateObject({
      schema: z.object({ requiresRoll: z.boolean(), skill: z.string(), dc: z.number() }),
      prompt: "Milos slips into the shadows behind the watchman.",
    })
    assert.deepEqual(roll.object, { requiresRoll: true, skill: "Stealth", dc: 13 })

    const prose = await handle.llm.generateText({ prompt: "Narrate the patrol passing." })
    assert.equal(prose.text, "The watchman's boots echo past the alley.")
    // JIT load triggered once when unloaded, then skipped once loaded.
    assert.equal(loadCalls, 1)
  } finally {
    handle.close()
    await server.close()
  }
})

test("end-to-end OpenAI-compatible endpoint with API key stored in dataDir runs structured GM calls without any account", async () => {
  const seenSchemas: unknown[] = []
  const server = await startMockServer((req, res, rawBody) => {
    if (req.headers.authorization !== "Bearer sk-custom-endpoint-key") {
      res.writeHead(401, { "content-type": "application/json" })
      res.end(JSON.stringify({ error: { message: "Missing or invalid bearer key" } }))
      return
    }
    if (req.url === "/v1/models") {
      res.writeHead(200, { "content-type": "application/json" })
      res.end(JSON.stringify({ data: [{ id: "custom/gm-70b" }] }))
      return
    }
    if (req.url === "/v1/chat/completions") {
      const body = JSON.parse(rawBody) as { model?: string; response_format?: unknown; messages: Array<{ role: string; content: string }> }
      assert.equal(body.model, "custom/gm-70b")
      if (body.response_format) seenSchemas.push(body.response_format)
      const isJson = (body.messages.find((m) => m.role === "user")?.content ?? "").includes("Return only a JSON value")
      res.writeHead(200, { "content-type": "application/json" })
      res.end(
        JSON.stringify({
          model: "custom/gm-70b",
          choices: [
            {
              message: {
                content: isJson
                  ? JSON.stringify({
                      narration: "The merchant slides a sealed ledger across the oak counter.",
                      adventurePatch: { characterUpdates: [{ characterId: "thalbern", inventoryChanges: [{ op: "add", name: "Sealed Ledger" }] }] },
                    })
                  : "Rain patters softly against the leaded glass.",
              },
            },
          ],
          usage: { prompt_tokens: 300, completion_tokens: 55, prompt_tokens_details: { cached_tokens: 100 } },
        })
      )
      return
    }
    res.writeHead(404)
    res.end()
  })

  const dataDir = mkdtempSync(join(tmpdir(), "d20-e2e-openai-"))
  try {
    writeFileSync(
      join(dataDir, "openai-provider.json"),
      JSON.stringify({ baseUrl: server.baseUrl, apiKey: "sk-custom-endpoint-key", model: "custom/gm-70b" })
    )
    const callUsage: Array<{ input?: number; cached?: number; output?: number }> = []
    const handle = localLlm("openai", process.cwd(), undefined, true, undefined, false, {
      dataDir,
      env: {},
      onCall: (c) => callUsage.push({ input: c.usage?.input_tokens, cached: c.usage?.cache_read_input_tokens, output: c.usage?.output_tokens }),
    })
    try {
      const out = await handle.llm.generateObject({
        schema: z.object({
          narration: z.string(),
          adventurePatch: z.object({
            characterUpdates: z.array(z.unknown()).optional(),
          }),
        }),
        prompt: "Thalbern asks for the shipping manifest.",
      })
      assert.equal(out.object.narration, "The merchant slides a sealed ledger across the oak counter.")
      assert.equal(seenSchemas.length, 1)

      const prose = await handle.llm.generateText({ prompt: "Describe the tavern rain." })
      assert.equal(prose.text, "Rain patters softly against the leaded glass.")
      assert.deepEqual(callUsage[0], { input: 200, cached: 100, output: 55 })
    } finally {
      handle.close()
    }
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
    await server.close()
  }
})

test("an HTTP 429 stops both endpoint and GM session retries", async () => {
  let hits = 0
  const server = await startMockServer((_req, res) => {
    hits++
    res.writeHead(429)
    res.end("Rate limit reached")
  })
  const env = { D20_LMSTUDIO_URL: server.baseUrl, D20_OLLAMA_URL: server.baseUrl }
  try {
    // LM Studio checks its model catalog first. Ollama goes straight to chat.
    for (const provider of ["lmstudio", "ollama"]) {
      const handle = localLlm(provider, process.cwd(), undefined, true, "test", false, { env })
      hits = 0
      try {
        await assert.rejects(handle.llm.generateText({ prompt: "Hello" }), UsageLimitError)
        assert.equal(hits, 1)
      } finally {
        handle.close()
      }
    }
  } finally {
    await server.close()
  }
})

test("localLlm surfaces fatal HTTP errors (invalid key, offline server, no chat models) clearly and immediately", async () => {
  // 1. Invalid key (401) -> fails fast in 1 request with clear API key error
  let authHits = 0
  const authSrv = await startMockServer((_req, res) => {
    authHits++
    res.writeHead(401, { "content-type": "application/json" })
    res.end(JSON.stringify({ error: { message: "Invalid API key" } }))
  })
  const dataDir = mkdtempSync(join(tmpdir(), "d20-err-openai-"))
  try {
    writeFileSync(join(dataDir, "openai-provider.json"), JSON.stringify({ baseUrl: authSrv.baseUrl, apiKey: "sk-bad", model: "gpt-4.1-mini" }))
    const handle = localLlm("openai", process.cwd(), undefined, true, undefined, false, { dataDir, env: {} })
    await assert.rejects(() => handle.llm.generateText({ prompt: "Hello" }), /API key rejected.*Invalid API key/i)
    assert.equal(authHits, 1)
    handle.close()
  } finally {
    rmSync(dataDir, { recursive: true, force: true })
    await authSrv.close()
  }

  // 2. Offline Ollama server -> clear error without hanging retries
  const deadUrl = await closedLocalUrl()
  const offlineHandle = localLlm("ollama", process.cwd(), undefined, true, undefined, false, { env: { D20_OLLAMA_URL: deadUrl }, timeoutMs: 1000 })
  await assert.rejects(() => offlineHandle.llm.generateText({ prompt: "Hello" }), /Ollama is not running/i)
  offlineHandle.close()

  // 3. Running Ollama server with zero chat models loaded
  const emptySrv = await startMockServer((_req, res) => {
    res.writeHead(200, { "content-type": "application/json" })
    res.end(JSON.stringify({ models: [] }))
  })
  try {
    const emptyHandle = localLlm("ollama", process.cwd(), undefined, true, undefined, false, { env: { D20_OLLAMA_URL: emptySrv.baseUrl } })
    await assert.rejects(() => emptyHandle.llm.generateText({ prompt: "Hello" }), /no chat models are installed/i)
    emptyHandle.close()
  } finally {
    await emptySrv.close()
  }
})
