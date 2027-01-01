import { spellById } from "@d20/srd/spells"
import type { SpellRules } from "../spell-rules"

/**
 * Acid Arrow. "On a miss, the arrow splashes the target with acid for half as much of the initial damage only." On a hit
 * it burns again for 2d4 Acid at the end of the target's next turn, and 1d4 more for each slot level above 2, held as
 * the effect's `amount`. An arrow a Mirror Image duplicate took in the target's place hit no one, and burns no one.
 *
 * The spell is Instantaneous, so two arrows have no durations to overlap, and each one's later burn is held beside the
 * other's in place of renewing it (../spell-effects `withSpellEffect`).
 */
export const acidArrow: SpellRules = {
  spells: ["acid-arrow"],
  halfOnMiss: true,
  cast: (cast) => {
    const [first] = cast.attacks
    if (!first?.roll.hit || first.deflected) return
    const target = cast.find(first.target)
    if (!target || target.dead) return
    const burn = { spell: cast.spell.id, by: cast.caster.id, turns: target.isComplete ? 2 : 1, amount: cast.slot }
    cast.put({ ...target, spellEffects: [...(target.spellEffects ?? []), burn] })
  },
  round: (round, was) => {
    const spell = spellById.get("acid-arrow")
    if (!spell) return
    for (const effect of was.spellEffects ?? []) {
      if (effect.spell !== spell.id || effect.turns !== 1) continue
      const target = round.find(was.id)
      if (!target || target.dead) return
      const amount = round.hurt(was.id, `${2 + Math.max(0, (effect.amount ?? spell.level) - spell.level)}d4`, "acid")
      round.tell(target.id, spell.name, `Acid Arrow's acid burns ${target.name} again for ${amount} acid damage.${round.standing(was.id)}`)
    }
  },
}
