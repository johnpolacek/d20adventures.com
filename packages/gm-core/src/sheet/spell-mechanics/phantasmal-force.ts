import { spellById } from "@d20/srd/spells"
import { isDead, isDown, isIncapacitated } from "../../utils/turn-actors"
import { type Check, checkBonus, type CheckResult, combineModes, resolveCheck } from "../check"
import { checkModesFrom } from "../conditions"
import { checkAdds, endConcentration, saveModesFor, spellEnded } from "../spell-effects"
import type { SpellRules } from "../spell-rules"
import { type Castee, spellcastingFor } from "../spells"

/**
 * Phantasmal Force (SRD 5.2.1): on a failed Intelligence save, an illusory threat deals 2d8 Psychic damage at the end
 * of each of the target's turns while Concentration holds. The target can take a Study action to make an Intelligence
 * (Investigation) check against the caster's spell save DC, ending the spell on a success.
 */
export const phantasmalForce: SpellRules = {
  spells: ["phantasmal-force"],
  held: {},
  savedAtCast: (save, again) => !again && save.when === "initial" && !save.timing,
  round: (round, was) => {
    const effect = was.spellEffects?.find((e) => e.spell === "phantasmal-force")
    const spell = spellById.get("phantasmal-force")
    const caster = spell && effect ? round.holds(spell, effect.by) : undefined
    const target = round.find(was.id)
    if (!effect || !spell || !caster || !target || target.dead) return
    const dealt = round.hurt(target.id, "2d8", "psychic")
    round.tell(target.id, spell.name, `${caster.name}'s ${spell.name} deals ${target.name} ${dealt} psychic damage.${round.standing(target.id)}`)
  },
}

/**
 * Study action to examine a Phantasmal Force illusion: Intelligence (Investigation) check against the caster's spell
 * save DC, ending Phantasmal Force on a success.
 */
export function investigatePhantasmalForce<T extends Castee>(args: {
  characters: readonly T[]
  actorId: string
  d20: () => number
  roll: (sides: number) => number
}): { characters: T[]; disbelieved: boolean; result?: CheckResult; facts: string[] } {
  let characters = [...args.characters]
  const actor = characters.find((c) => c.id === args.actorId)
  const effect = actor?.spellEffects?.find((e) => e.spell === "phantasmal-force")
  if (!actor || !effect || isDead(actor) || isDown(actor) || isIncapacitated(actor)) {
    return { characters, disbelieved: false, facts: [] }
  }
  const caster = characters.find((c) => c.id === effect.by)
  const dc = (caster && spellcastingFor(caster, "phantasmal-force")?.saveDc) ?? 10
  const check: Check = { kind: "skill", skill: "investigation" }
  const mode = combineModes([...checkModesFrom(actor, check, characters), ...saveModesFor(actor, check)].map((s) => s.mode))
  const dice = Array.from({ length: mode === "normal" ? 1 : 2 }, () => args.d20())
  const result = resolveCheck({ dice, bonus: checkBonus(actor, check), dc, mode, adds: checkAdds(actor, check, args.roll) })
  if (!result.success) {
    return {
      characters,
      disbelieved: false,
      result,
      facts: [`${actor.name} examines the illusion and FAILS the Investigation check (${result.total} against DC ${dc}); Phantasmal Force holds.`],
    }
  }
  if (caster?.concentration?.spell === "phantasmal-force") {
    characters = endConcentration(characters, caster.id).characters
  }
  characters = characters.map((c) => (c.id === actor.id ? spellEnded(c, (id) => id === "phantasmal-force") : c))
  return {
    characters,
    disbelieved: true,
    result,
    facts: [`${actor.name} sees through the illusion (${result.total} against DC ${dc}), and Phantasmal Force ends.`],
  }
}
