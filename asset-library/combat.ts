import type { Stage } from "@d20/stage"
import { effectQuery, type EffectCard } from "./effects"

// Pairs that stand face to face in the shipped stagings. Keep the other cast members,
// lights and scenery exactly where they are in the encounter.
export const combatScenes = [
  { id: "stones", name: "Old Standing Stones", staging: "the-midnight-summons/meeting-at-the-stones", caster: "wollandora", target: "thalbern" },
  { id: "cabin", name: "Riverboat cabin", staging: "covert-cargo/battle-on-the-boat", caster: "lyra", target: "npcs-1749163978757" },
  { id: "forest", name: "Valkarr Forest Trail", staging: "the-midnight-summons/owlbear-confrontation", caster: "thalbern", target: "owlbear" },
] as const
export type CombatScene = (typeof combatScenes)[number]
export const combatScene = (id?: string) => combatScenes.find((s) => s.id === id) ?? combatScenes[0]
export const combatOutcome = (outcome?: string) => (outcome === "crit" || outcome === "miss" ? outcome : "hit")
export type CombatOutcome = ReturnType<typeof combatOutcome>

export function combatQuery(card: EffectCard, scene: CombatScene, reverse: boolean, outcome: CombatOutcome) {
  const query = effectQuery(card, card.element)
  query.set("view", "combat")
  query.set("scene", scene.id)
  if (reverse) query.set("swap", "1")
  if (outcome !== "hit") query.set("outcome", outcome)
  return query
}

export function castPreview(stage: Pick<Stage, "effect">, card: EffectCard, caster: string, target: string, outcome: CombatOutcome) {
  return stage.effect(card.kind, caster, target, card.element, {
    signature: card.signature,
    using: card.name,
    darts: card.darts ? Array(card.darts).fill(target) : undefined,
    miss: outcome === "miss",
    outcome: outcome === "crit" ? "crit" : undefined,
  })
}
