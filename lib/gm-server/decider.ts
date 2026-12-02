import { auth } from "@clerk/nextjs/server"
import type { Billing, Decider, DecisionAnswer, DecisionQuestion, Usage } from "@d20/gm-core"
import { serverBilling } from "./billing"
import { paid } from "./budget"

export const DECISION_MODEL = "gemini-decision-1"
const DECISIONS_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/decisions"
const DECISION_TIMEOUT_MS = 8000

type GeminiDecisionsResponse = {
  answers?: Record<string, DecisionAnswer>
  usage?: {
    total_input_tokens?: number
    total_output_tokens?: number
    total_tokens?: number
  }
}

/**
 * Site-only System One decision model adapter (Google Gemini Decisions API).
 * Runs inside the same daily budget and token billing as `createServerLlm`, returning `undefined`
 * when no Google API key is configured so callers fall back cleanly to the generative GM LLM.
 */
export function createServerDecider(billing: Billing = serverBilling): Decider | undefined {
  const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()
  if (!apiKey) return undefined
  const key: string = apiKey
  const chargeForUsageOrThrow = billing.chargeUsage.bind(billing)

  async function decide<Q extends Record<string, DecisionQuestion>>(args: {
    input: string
    questions: Q
  }): Promise<{ answers: { [K in keyof Q]: DecisionAnswer }; usage?: Usage }> {
    const { userId } = await auth()
    if (!userId) throw new Error("User not authenticated")

    const result = await paid(DECISION_MODEL, async () => {
      const response = await fetch(DECISIONS_ENDPOINT, {
        method: "POST",
        headers: {
          "x-goog-api-key": key,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: DECISION_MODEL,
          input: args.input,
          questions: args.questions,
        }),
        signal: AbortSignal.timeout(DECISION_TIMEOUT_MS),
      })
      if (!response.ok) {
        const text = await response.text().catch(() => "")
        throw new Error(`Gemini Decisions API ${response.status}: ${text.slice(0, 300)}`)
      }
      const data = (await response.json()) as GeminiDecisionsResponse
      if (!data.answers) throw new Error("Gemini Decisions API returned no answers")
      const inputTokens = data.usage?.total_input_tokens ?? data.usage?.total_tokens ?? 0
      const outputTokens = data.usage?.total_output_tokens ?? 0
      const usage: Usage = { inputTokens, outputTokens, totalTokens: inputTokens + outputTokens }
      return { answers: data.answers as { [K in keyof Q]: DecisionAnswer }, usage }
    })

    const totalTokens = result.usage?.totalTokens ?? 0
    await chargeForUsageOrThrow(totalTokens, "usage_generate_object", "decide operation")
    return result
  }

  return { decide }
}
