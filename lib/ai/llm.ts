import { google } from "@ai-sdk/google"
import { createOpenAI, openai } from "@ai-sdk/openai"

const DEEPSEEK_MODEL_ID = "deepseek/deepseek-v4.1-flash"
// Fast US-hosted FP8 endpoints on OpenRouter with strict structured_outputs and automatic prompt caching.
const DEEPSEEK_PROVIDERS = ["coreweave/fp8", "deepinfra/fp8", "wafer/us"]
const OPENROUTER_TIMEOUT_MS = 45_000

const geminiModel = google("gemini-3.5-flash-lite")
const openaiModel = openai("gpt-5.6-terra")

const openrouter = createOpenAI({
  baseURL: "https://openrouter.ai/api/v1",
  apiKey: process.env.OPENROUTER_API_KEY,
  headers: {
    "HTTP-Referer": "https://d20adventures.com",
    "X-Title": "D20 Adventures",
  },
  fetch: async (url, init) => {
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : undefined
    const nextBody =
      body && typeof body === "object"
        ? JSON.stringify({
            ...body,
            provider: { order: DEEPSEEK_PROVIDERS, allow_fallbacks: false },
            reasoning: { effort: "low" },
          })
        : init?.body
    const timeout = AbortSignal.timeout(OPENROUTER_TIMEOUT_MS)
    const signal = init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout
    return fetch(url, { ...init, body: nextBody, signal })
  },
})

const deepseekModel = openrouter.chat(DEEPSEEK_MODEL_ID)

// Use DeepSeek V4.1 Flash (US FP8 via OpenRouter) when OPENROUTER_API_KEY is set; fall back to Gemini Flash-Lite otherwise.
const currentModel = process.env.OPENROUTER_API_KEY ? deepseekModel : geminiModel

export { deepseekModel, geminiModel, openaiModel, currentModel }
