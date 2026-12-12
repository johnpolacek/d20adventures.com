import { withSpellEffect } from "../spell-effects"
import type { SpellRules } from "../spell-rules"

/**
 * Heat Metal, held by its caster with the slot it was cast at, and used again as a Bonus Action on their later turns.
 * Its burn falls on the one named, who is taken to hold or wear the metal, and its Constitution save follows the burn,
 * at the cast and each time it is used again. On a failure, the target suffers Disadvantage on attack rolls and ability
 * checks until the start of the caster's next turn (unless they drop the metal).
 */
export const heatMetal: SpellRules = {
  spells: ["heat-metal"],
  held: {
    byCaster: true,
    attacksAgainst: (effect) => (effect.choice === "burning" ? "disadvantage" : undefined),
    checkModes: (effect, check) => (effect.choice === "burning" && check.kind !== "save" ? [{ mode: "disadvantage", from: "Heat Metal" }] : []),
  },
  again: { takes: "bonus-action" },
  applies: (part) => !("condition" in part),
  savedAtCast: (save, again, later) => again || (save.when === "initial" && !later) || save.when === "on-damage",
  failedSave: (cast, target) => {
    const now = cast.find(target.id)
    if (now && !now.dead) {
      cast.put(withSpellEffect(now, { spell: "heat-metal", by: cast.caster.id, turns: 1 + (now.isComplete ? 1 : 0), choice: "burning" }))
    }
    cast.facts.push(
      `${target.name} must drop the burning metal if they can. If they do not, they have Disadvantage on attack rolls and ability checks until the start of ${cast.caster.name}'s next turn.`
    )
  },
}
