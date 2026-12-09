import { sameSide } from "../sides"
import { withSpellEffect } from "../spell-effects"
import type { SpellRules } from "../spell-rules"

/**
 * Enlarge/Reduce (SRD 5.2.1, p. 127): Action, 30 ft, Concentration up to 1 minute.
 * Choose Enlarge or Reduce. Willing allies accept without a save; unwilling creatures make a Constitution save.
 * - Enlarge: Size increases by 1 category (up to Gargantuan), Advantage on Strength checks & saves, +1d4 damage on
 *   weapon and Unarmed Strike hits.
 * - Reduce: Size decreases by 1 category (down to Tiny), Disadvantage on Strength checks & saves, -1d4 damage on
 *   weapon and Unarmed Strike hits (minimum 1 damage on a hit).
 * Unworn objects and weight multipliers remain told.
 */
export const enlargeReduce: SpellRules = {
  spells: ["enlarge-reduce"],
  choice: { values: ["enlarge", "reduce"], field: "spellChoice", words: "whether to enlarge or reduce the target" },
  savedAtCast: () => false,
  settles: (cast, target) => {
    const willing = sameSide(cast.caster, target)
    const mode = cast.choice === "enlarge" || cast.choice === "reduce" ? cast.choice : willing ? "enlarge" : "reduce"
    if (!willing) {
      const saved = cast.save(target, "con", {})
      if (saved.success) {
        cast.facts.push(`${target.name} succeeds on the Constitution save against Enlarge/Reduce and is unaffected.`)
        return true
      }
    }
    const updated = withSpellEffect(target, { spell: cast.spell.id, by: cast.caster.id, choice: mode })
    cast.put(updated)
    cast.facts.push(
      mode === "enlarge"
        ? `${target.name} is Enlarged: one size larger, Advantage on Strength checks and saves, and +1d4 damage on weapon and Unarmed Strike hits.`
        : `${target.name} is Reduced: one size smaller, Disadvantage on Strength checks and saves, and -1d4 damage (min 1) on weapon and Unarmed Strike hits.`
    )
    return true
  },
  held: {
    placed: true,
    sizeDelta: (effect) => (effect.choice === "reduce" ? -1 : 1),
    checkModes: (effect, check) => {
      const isStrength =
        (check.kind === "ability" && check.ability === "str") ||
        (check.kind === "save" && check.ability === "str") ||
        (check.kind === "skill" && check.skill === "athletics")
      if (!isStrength) return []
      return effect.choice === "reduce"
        ? [{ mode: "disadvantage", from: "Reduce" }]
        : [{ mode: "advantage", from: "Enlarge" }]
    },
    weaponDamage: (effect, { weapon, unarmed }) => {
      if (!weapon && !unarmed) return undefined
      return effect.choice === "reduce" ? { dice: "1d4", subtract: true } : { dice: "1d4" }
    },
  },
}
