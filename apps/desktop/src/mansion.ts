import type { TurnRecord } from "@d20/gm-core"

type Turn = Pick<TurnRecord, "encounterId" | "order" | "sceneFacts" | "roomChanges">

// Public room outcomes only. Old saves without a snapshot stay closed.
// Astrid's doorway is resolved by narration, not by a lock in the rules data.
export function mansionChanges(shown: Turn | undefined, turns: readonly Turn[]): string {
  if (!shown) return ""
  switch (shown.encounterId) {
    case "the-rangers-quarters": {
      const facts = turns.filter(t => t.encounterId === shown.encounterId && t.order <= shown.order)
        .flatMap(t => t.sceneFacts?.map(f => f.id) ?? [])
      if (facts.includes("ranger-niche-open")) return "ranger-door-open,ranger-niche-open"
      return facts.includes("ranger-door-open") ? "ranger-door-open" : ""
    }
    case "mystery-cargo":
    case "kordavos-watchhouse-cell":
    case "the-wine-cellar":
    case "thaddeus-blackthorns-private-chambers":
      return shown.roomChanges?.join(",") ?? ""
    default: return ""
  }
}

export const cellarStaff = ["mira-hearthstone", "clive-stonebrook"]
export function staffPresent(shown: Turn | undefined) {
  const facts = shown?.sceneFacts ?? []
  return facts.some(f => f.id === "cellar-staff-here") && !facts.some(f => f.id === "cellar-staff-gone")
}
