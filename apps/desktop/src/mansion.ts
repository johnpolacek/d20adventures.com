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

// Who guards Warehouse 14 depends on whether the river crate arrived. Everyone is in the staging, and this names those
// the game never put in the scene. The second and third blades stand with the first, who plays for all three.
const warehouseGuards: Record<string, string> = {
  "warehouse-thug": "warehouse-thug",
  "thug-b": "warehouse-thug",
  "thug-c": "warehouse-thug",
  "npcs-1749163978757": "npcs-1749163978757",
  "npcs-1749181492795": "npcs-1749181492795",
}
export function absentGuards(turns: readonly { characters: readonly { id: string }[] }[]): string[] {
  const met = new Set(turns.flatMap(t => t.characters.map(c => c.id)))
  return Object.keys(warehouseGuards).filter(id => !met.has(warehouseGuards[id]))
}

export const cellarStaff = ["mira-hearthstone", "clive-stonebrook"]
export function staffPresent(shown: Turn | undefined) {
  const facts = shown?.sceneFacts ?? []
  return facts.some(f => f.id === "cellar-staff-here") && !facts.some(f => f.id === "cellar-staff-gone")
}

// The city watch breaks up the clans' quarrel as Clan Conflict ends. They are in its staging, and come on only while that
// ending is told, when the game recorded that the watch stepped in or the heroes leave for its cell. When a hero has drawn
// blood they come a round sooner, to face that hero, and the game records that they stand there.
export const clanWatch = ["clan-watch-a", "clan-watch-b", "clan-watch-c"]
export function watchComes(closing: boolean, next: string | undefined, outcome: unknown) {
  return closing && (outcome === "watch-intervened" || next === "kordavos-watchhouse-cell")
}
export function watchStands(shown: Pick<Turn, "sceneFacts"> | undefined) {
  return Boolean(shown?.sceneFacts?.some(f => f.id === "watch-here"))
}
