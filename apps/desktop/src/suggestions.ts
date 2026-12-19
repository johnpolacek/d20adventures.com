import type { CardSuggestion } from "@d20/ui/stage/prompt-card"
import { isUsageLimit } from "../runtime/usage-limit.mjs"

// Give a transient failure or empty answer one more try. A usage limit waits
// for the player to retry or change models, even when it arrives on attempt two.
export type SuggestionResult = CardSuggestion[] | { limit?: string }

export async function requestSuggestions(ask: () => Promise<CardSuggestion[]>): Promise<SuggestionResult> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const list = await ask()
      if (list.length) return list
    } catch (error) {
      if (error instanceof Error && isUsageLimit(error.message)) return { limit: error.message }
    }
  }
  return {}
}
