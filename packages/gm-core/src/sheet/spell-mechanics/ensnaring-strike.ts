import type { DamageTypeId } from "@d20/srd"
import { spellById } from "@d20/srd/spells"
import type { Spell } from "@d20/srd/schema/spells"
import { parseDice } from "../attack"
import { endConcentration } from "../spell-effects"
import type { RoundBearer, RoundContext, SpellRules } from "../spell-rules"
import type { SpellEffect } from "../turn-effect"

type Vines = { effect: SpellEffect; spell: Spell; caster: RoundBearer; held: boolean }

// Each Ensnaring Strike on `was` whose caster still holds it, and whether its vines still do.
function* vinesOn(round: RoundContext, was: RoundBearer): Generator<Vines> {
  for (const effect of was.spellEffects ?? []) {
    const spell = effect.spell === "ensnaring-strike" ? spellById.get(effect.spell) : undefined
    const caster = spell && round.holds(spell, effect.by)
    const now = round.find(was.id)
    if (!spell || !caster || !now || now.dead) continue
    yield { effect, spell, caster, held: !!now.conditions?.some((entry) => entry.id === "restrained" && entry.spell === spell.id && entry.source === effect.by) }
  }
}

function burn(round: RoundContext, was: RoundBearer, { effect, spell, caster }: Vines) {
  const harm = spell.damage?.find((entry) => entry.dice && entry.appliesWhen === "While Restrained")
  if (!harm?.dice) return
  const base = parseDice(harm.dice)
  const above = Math.max(0, (effect.amount ?? spell.level) - spell.level)
  const type = harm.types[0] as DamageTypeId
  const amount = round.hurt(was.id, `${base.count + (harm.perSlot ? parseDice(harm.perSlot).count * above : 0)}d${base.sides}`, type)
  round.tell(was.id, spell.name, `${caster.name}'s ${spell.name} tears at ${was.name} for ${amount} ${type} damage.${round.standing(was.id)}`)
}

/**
 * Ensnaring Strike as each of its target's turns starts. "While Restrained, the target takes 1d6 Piercing damage at the
 * start of each of its turns", and 1d6 more for each slot level above 1, held as the effect's `amount`. One no longer
 * Restrained by it has broken free ("On a success, the spell ends"), and the caster's Concentration on it ends. It is
 * cast with the hit it rides (../classes/ranger), which gives the Restrained condition and the effect.
 */
export const ensnaringStrike: SpellRules = {
  spells: ["ensnaring-strike"],
  held: { placed: true, escape: { condition: "restrained", skill: "athletics", allyCanHelp: true, endsSpell: true } },
  firstTurn: (round, was) => {
    for (const vines of vinesOn(round, was)) if (vines.held) burn(round, was, vines)
  },
  round: (round, was) => {
    for (const vines of vinesOn(round, was)) {
      if (vines.held) {
        burn(round, was, vines)
        continue
      }
      round.replace(endConcentration(round.everyone(), vines.effect.by).characters)
      round.tell(was.id, vines.spell.name, `${was.name} is free of the vines, and ${vines.caster.name}'s ${vines.spell.name} ends.`)
    }
  },
}
