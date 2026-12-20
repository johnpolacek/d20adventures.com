import { auth } from "@clerk/nextjs/server"
import type { Billing } from "@d20/gm-core"
import { Output, generateText as baseGenerateText, streamText as baseStreamText } from "ai"
import type { z } from "zod"
import { sanitizeUserVisibleProse } from "@/lib/utils/narrative-utils"
import { currentModel } from "../ai/llm"
import { composeSystemPrompt } from "../ai/style"
import { isTokenChargeError, serverBilling } from "./billing"
import { assertBudget, costOf, isBudgetError, paid, recordSpend } from "./budget"

// The model's name, as the budget prices it.
const MODEL = currentModel.modelId

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function cleanJsonResponse(text: string): string {
  // Remove markdown code blocks if present
  const codeBlockMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/)
  if (codeBlockMatch) {
    return codeBlockMatch[1].trim()
  }
  return text.trim()
}

type GenerateObjectReturn<T extends z.ZodTypeAny> = {
  object: z.infer<T>
  usage?: {
    inputTokens?: number
    outputTokens?: number
    totalTokens?: number
  }
  [key: string]: unknown
}

function shouldPreserveGeneratedString(key: string): boolean {
  return /(^|_)?id$|Id$|path|Path|key|Key|url|Url|URL/.test(key)
}

function sanitizeGeneratedStrings<T>(value: T, key = ""): T {
  if (typeof value === "string") {
    return (shouldPreserveGeneratedString(key) ? value : sanitizeUserVisibleProse(value)) as T
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeGeneratedStrings(item, key)) as T
  }

  if (value && typeof value === "object") {
    const entries = Object.entries(value).map(([entryKey, entryValue]) => [entryKey, sanitizeGeneratedStrings(entryValue, entryKey)])
    return Object.fromEntries(entries) as T
  }

  return value
}

type StyledPromptOptions = {
  prompt: string
  system?: string
}

export function createServerLlm(billing: Billing = serverBilling, options?: { privateRequest?: boolean }) {
  const chargeForUsageOrThrow = billing.chargeUsage.bind(billing)
  async function generateObject<T extends z.ZodTypeAny>({ prompt, schema, system }: StyledPromptOptions & { schema: T }): Promise<GenerateObjectReturn<T>> {
    let result: GenerateObjectReturn<T>
    try {
      const { userId } = await auth()

      if (!userId) {
        throw new Error("User not authenticated")
      }

      const raw = await paid(MODEL, () =>
        baseGenerateText({
          prompt,
          instructions: composeSystemPrompt(system),
          output: Output.object({ schema }),
          model: currentModel,
        })
      )
      result = { object: raw.output as z.infer<T>, usage: raw.usage }

      const totalTokens = result.usage?.totalTokens ?? 0
      await chargeForUsageOrThrow(totalTokens, "usage_generate_object", "generateObject operation")

      result.object = sanitizeGeneratedStrings(result.object)
      return result
    } catch (error) {
      // Provider errors and retry diagnostics can include the entire conversation.
      if (options?.privateRequest) throw new Error("The GM couldn’t answer this question.")
      console.warn("generateObject failed. Error details:", error)

      if (isTokenChargeError(error) || isBudgetError(error)) {
        throw error
      }

      // Check if it's a JSON parsing error with markdown-wrapped content
      const errorMessage = error instanceof Error ? error.message : String(error)
      const isJsonParseError = errorMessage.includes("JSON parsing failed") || errorMessage.includes("could not parse the response")

      if (isJsonParseError && error && typeof error === "object" && "text" in error) {
        console.warn("Attempting to clean markdown-wrapped JSON response...")
        try {
          const errorWithText = error as { text: string; usage?: { totalTokens?: number; inputTokens?: number; outputTokens?: number } }
          const rawText = errorWithText.text
          const cleanedText = cleanJsonResponse(rawText)
          console.log("Original text:", rawText)
          console.log("Cleaned text:", cleanedText)

          // Try to parse and validate the cleaned JSON manually
          const parsedObject = schema.parse(JSON.parse(cleanedText))

          // Return the result in the expected format
          result = {
            object: parsedObject,
            usage: errorWithText.usage || {},
          } as GenerateObjectReturn<T>

          console.log("Successfully parsed cleaned JSON response")

          // Record daily budget spend (paid() threw before recording) and token decrementation
          await recordSpend(costOf(MODEL, result.usage))
          const totalTokens = result.usage?.totalTokens ?? 0
          await chargeForUsageOrThrow(totalTokens, "usage_generate_object", "generateObject operation (cleaned parse)")

          result.object = sanitizeGeneratedStrings(result.object)
          return result
        } catch (cleaningError) {
          console.warn("Failed to clean and parse JSON response:", cleaningError)
          // Fall through to normal retry logic
        }
      }

      // Check if it's a quota/rate limit error
      const isQuotaError = errorMessage.includes("quota") || errorMessage.includes("rate") || errorMessage.includes("exceeded")

      // Add longer delay for quota errors, shorter for others
      const retryDelay = isQuotaError ? 10000 : 2000 // 10 seconds for quota errors, 2 seconds for others
      console.warn(`Retrying generateObject in ${retryDelay / 1000} seconds...`)
      await sleep(retryDelay)

      // Retry once
      try {
        const raw = await paid(MODEL, () =>
          baseGenerateText({
            prompt,
            instructions: composeSystemPrompt(system),
            output: Output.object({ schema }),
            model: currentModel,
          })
        )
        result = { object: raw.output as z.infer<T>, usage: raw.usage }

        console.log("generateObject (retry) raw result:", result)

        const retryTotalTokens = result.usage?.totalTokens ?? 0
        if (retryTotalTokens > 0) {
          const inputTokens = result.usage?.inputTokens ?? 0
          const outputTokens = result.usage?.outputTokens ?? 0
          const tokensInputOutputRatio = outputTokens > 0 ? inputTokens / outputTokens : 0
          console.log("Token Usage (generateObject retry):", {
            tokensInputOutputRatio,
            totalTokens: retryTotalTokens,
            model: currentModel.modelId,
          })
        }
        await chargeForUsageOrThrow(retryTotalTokens, "usage_generate_object", "generateObject operation (retry)")

        result.object = sanitizeGeneratedStrings(result.object)
        return result
      } catch (retryError) {
        console.error("generateObject retry also failed. Error details:", retryError)

        // Try the same JSON cleaning logic on retry error
        const retryErrorMessage = retryError instanceof Error ? retryError.message : String(retryError)
        const isRetryJsonParseError = retryErrorMessage.includes("JSON parsing failed") || retryErrorMessage.includes("could not parse the response")

        if (isRetryJsonParseError && retryError && typeof retryError === "object" && "text" in retryError) {
          console.warn("Attempting to clean markdown-wrapped JSON response on retry...")
          try {
            const retryErrorWithText = retryError as { text: string; usage?: { totalTokens?: number; inputTokens?: number; outputTokens?: number } }
            const rawText = retryErrorWithText.text
            const cleanedText = cleanJsonResponse(rawText)
            console.log("Retry - Original text:", rawText)
            console.log("Retry - Cleaned text:", cleanedText)

            // Try to parse and validate the cleaned JSON manually
            const parsedObject = schema.parse(JSON.parse(cleanedText))

            // Return the result in the expected format
            result = {
              object: parsedObject,
              usage: retryErrorWithText.usage || {},
            } as GenerateObjectReturn<T>

            console.log("Successfully parsed cleaned JSON response on retry")

            // Record daily budget spend (paid() threw before recording) and token decrementation
            await recordSpend(costOf(MODEL, result.usage))
            const totalTokens = result.usage?.totalTokens ?? 0
            await chargeForUsageOrThrow(totalTokens, "usage_generate_object", "generateObject operation (retry cleaned parse)")

            result.object = sanitizeGeneratedStrings(result.object)
            return result
          } catch (retryCleaningError) {
            console.warn("Failed to clean and parse JSON response on retry:", retryCleaningError)
            // Fall through to throw the original retry error
          }
        }

        throw retryError // Re-throw the error from the retry attempt
      }
    }
  }

  async function streamObject<T extends z.ZodTypeAny>({ prompt, schema, system }: StyledPromptOptions & { schema: T }) {
    const { userId } = await auth()

    if (!userId) {
      throw new Error("User not authenticated")
    }

    await assertBudget()
    const stream = baseStreamText({
      prompt,
      instructions: composeSystemPrompt(system),
      output: Output.object({ schema }),
      model: currentModel,
    })
    // A stream's usage is known only once it has ended.
    void Promise.resolve(stream.usage).then(
      (usage) => recordSpend(costOf(MODEL, usage)),
      () => {}
    )
    return stream
  }

  async function generateText({ prompt, system }: StyledPromptOptions): Promise<{ text: string; usage?: { inputTokens?: number; outputTokens?: number; totalTokens?: number } }> {
    let result
    try {
      const { userId } = await auth()

      if (!userId) {
        throw new Error("User not authenticated")
      }

      result = await paid(MODEL, () =>
        baseGenerateText({
          prompt,
          instructions: composeSystemPrompt(system),
          model: currentModel,
        })
      )

      const totalTokens = result.usage?.totalTokens ?? 0
      await chargeForUsageOrThrow(totalTokens, "usage_generate_text", "generateText operation")

      return {
        text: sanitizeUserVisibleProse(result.text ?? ""),
        usage: result.usage,
      }
    } catch (error) {
      console.warn("generateText failed. Error details:", error)

      if (isTokenChargeError(error) || isBudgetError(error)) {
        throw error
      }

      // Check if it's a quota/rate limit error
      const errorMessage = error instanceof Error ? error.message : String(error)
      const isQuotaError = errorMessage.includes("quota") || errorMessage.includes("rate") || errorMessage.includes("exceeded")

      // Add longer delay for quota errors, shorter for others
      const retryDelay = isQuotaError ? 10000 : 2000 // 10 seconds for quota errors, 2 seconds for others
      console.warn(`Retrying generateText in ${retryDelay / 1000} seconds...`)
      await sleep(retryDelay)

      // Retry once
      try {
        result = await paid(MODEL, () =>
          baseGenerateText({
            prompt,
            instructions: composeSystemPrompt(system),
            model: currentModel,
          })
        )

        console.log("generateText (retry) raw result:", result)

        const retryTotalTokens = result.usage?.totalTokens ?? 0
        if (retryTotalTokens > 0) {
          const inputTokens = result.usage?.inputTokens ?? 0
          const outputTokens = result.usage?.outputTokens ?? 0
          const tokensInputOutputRatio = outputTokens > 0 ? inputTokens / outputTokens : 0
          console.log("Token Usage (generateText retry):", {
            tokensInputOutputRatio,
            totalTokens: retryTotalTokens,
            model: currentModel.modelId,
          })
        }
        await chargeForUsageOrThrow(retryTotalTokens, "usage_generate_text", "generateText operation (retry)")

        return {
          text: sanitizeUserVisibleProse(result.text ?? ""),
          usage: result.usage,
        }
      } catch (retryError) {
        console.error("generateText retry also failed. Error details:", retryError)
        throw retryError // Re-throw the error from the retry attempt
      }
    }
  }
  return { generateObject, generateText, streamObject }
}
