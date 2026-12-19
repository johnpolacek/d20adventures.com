import { z } from "zod"

export const PARTY_NAME_LIMIT = 60

// An empty string means the players explicitly cleared the name. Undefined means they have yet to choose.
export const partyNameSchema = z.string().trim().max(PARTY_NAME_LIMIT).refine(
  (name) => Array.from(name).every((c) => c >= " " && c !== "\u2028" && c !== "\u2029"),
  "Keep the party name on one line."
)

export function partyNameNote(name?: string) {
  if (name === undefined) return ""
  if (!name) return "The party is currently unnamed. Any earlier company name is historical."
  return `Current party name (literal text): ${JSON.stringify(name)}. This supersedes earlier names. Only characters who learned it know it.`
}
