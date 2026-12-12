import type { DamageTypeId } from "@d20/srd"
import { spellById } from "@d20/srd/spells"
import { UNARMED_STRIKE } from "../attack"
import type { Check } from "../check"
import { withCondition } from "../conditions"
import { withHealing } from "../death"
import { sameSide } from "../sides"
import { between, type Point } from "../space"
import { spellEnded, withSpellEffect } from "../spell-effects"
import type { Bearer, SpellRules } from "../spell-rules"
import { type Castee, rollSave, spellcastingFor } from "../spells"
import { creatureTypeOf } from "./enchantments"

/**
 * SRD 5.2.1 buffs, auras, wards, mobility, and sense spells promoted from told to RUN:
 * Aura of Life, Holy Aura, Globe of Invulnerability, Antilife Shell, Antimagic Field,
 * True Seeing, Glibness, Nondetection, Water Breathing, Water Walk, Gaseous Form,
 * Wind Walk, Alter Self, Mislead, Etherealness, Time Stop, Gentle Repose, and Forbiddance.
 */

const CHA_SKILLS = new Set(["deception", "intimidation", "performance", "persuasion"])
const isCharismaCheck = (check: Check): boolean =>
  (check.kind === "ability" && check.ability === "cha") || (check.kind === "skill" && CHA_SKILLS.has(check.skill))

const posOf = (c: Bearer): Point | undefined => (c as { position?: Point }).position
const withinFeet = (a: Bearer, b: Bearer, feet: number): boolean => {
  const pa = posOf(a)
  const pb = posOf(b)
  return !pa || !pb || between(pa, pb) <= feet + 0.5
}

/**
 * Aura of Life (L4, Conc 10 min, 30-ft Emanation):
 * Caster and allies within 30 ft gain Necrotic Resistance, immunity to Hit Point maximum reduction,
 * and any living ally starting its turn at 0 HP in the aura regains 1 HP.
 */
export const auraOfLife: SpellRules = {
  spells: ["aura-of-life"],
  held: {
    byCaster: true,
    resistances: () => ["necrotic"],
    noMaximumReduction: true,
  },
  cast: (cast) => {
    for (const other of cast.everyone()) {
      if (other.id === cast.caster.id || other.dead || !sameSide(cast.caster, other)) continue
      if (withinFeet(cast.caster, other, 30)) {
        cast.put(withSpellEffect(other, { spell: "aura-of-life", by: cast.caster.id }))
      }
    }
  },
  round: (round, was) => {
    const effect = was.spellEffects?.find((e) => e.spell === "aura-of-life" && e.by === was.id)
    const spell = spellById.get("aura-of-life")
    const caster = effect && spell ? round.holds(spell, was.id) : undefined
    if (!effect || !spell || !caster) return
    for (const other of round.everyone()) {
      if (other.dead || !sameSide(caster, other)) continue
      const inAura = other.id === caster.id || withinFeet(caster, other, 30)
      if (inAura) {
        let now = other
        if (other.id !== caster.id && !other.spellEffects?.some((e) => e.spell === "aura-of-life" && e.by === caster.id)) {
          now = withSpellEffect(other, { spell: "aura-of-life", by: caster.id })
        }
        if ((now.hitPoints ?? 0) === 0 && !now.dead) {
          now = withHealing(now, 1)
          round.tell(now.id, spell.name, `${now.name} starts their turn at 0 hit points inside ${caster.name}'s Aura of Life and regains 1 hit point.`)
        }
        if (now !== other) round.put(now)
      } else if (other.id !== caster.id && other.spellEffects?.some((e) => e.spell === "aura-of-life" && e.by === caster.id)) {
        round.put(spellEnded(other, (id) => id === "aura-of-life"))
      }
    }
  },
}

/**
 * Holy Aura (L8, Conc 1 min, 30-ft Emanation):
 * Allies in the aura gain Advantage on all saving throws and foes have Disadvantage on attacks against them.
 * A Fiend or Undead hitting an affected creature with a melee attack must make a CON save or be Blinded until end of its next turn.
 */
export const holyAura: SpellRules = {
  spells: ["holy-aura"],
  held: {
    byCaster: true,
    saveAdvantage: ["str", "dex", "con", "int", "wis", "cha"],
    attacked: "disadvantage",
  },
  cast: (cast) => {
    for (const other of cast.everyone()) {
      if (other.id === cast.caster.id || other.dead || !sameSide(cast.caster, other)) continue
      if (withinFeet(cast.caster, other, 30)) {
        cast.put(withSpellEffect(other, { spell: "holy-aura", by: cast.caster.id }))
      }
    }
  },
  damaged: ({ bearer, d20, characters, by, roll, melee }) => {
    if (!melee || !by || !roll) return undefined
    const effect = bearer.spellEffects?.find((e) => e.spell === "holy-aura")
    const attacker = characters.find((c) => c.id === by)
    const caster = effect ? characters.find((c) => c.id === effect.by) : undefined
    const attackerType = attacker ? creatureTypeOf(attacker as Castee) : undefined
    if (!effect || !attacker || !caster || (attackerType !== "fiend" && attackerType !== "undead")) return undefined
    const dc = spellcastingFor(caster as Castee, "holy-aura")?.saveDc ?? 15
    const saved = rollSave({ target: attacker as Castee, ability: "con", dc, d20, roll, characters: characters as readonly Castee[], against: ["blinded"], stakes: { conditions: ["blinded"] } })
    if (saved.success) {
      return { bearer, facts: [`${attacker.name ?? "The attacker"} succeeds on the DC ${dc} Constitution save (${saved.total}) against Holy Aura's radiance.`] }
    }
    const blinded = withCondition(attacker, { id: "blinded", source: caster.id, span: "turn", spell: "holy-aura" }, { acted: true, present: characters })
    return {
      bearer,
      others: [blinded.character],
      facts: [`${attacker.name ?? "The attacker"} fails the DC ${dc} Constitution save (${saved.total}) against Holy Aura and is Blinded until the end of its next turn.`],
    }
  },
  round: (round, was) => {
    const effect = was.spellEffects?.find((e) => e.spell === "holy-aura" && e.by === was.id)
    const spell = spellById.get("holy-aura")
    const caster = effect && spell ? round.holds(spell, was.id) : undefined
    if (!effect || !spell || !caster) return
    for (const other of round.everyone()) {
      if (other.id === caster.id || other.dead || !sameSide(caster, other)) continue
      const inAura = withinFeet(caster, other, 30)
      const hasIt = !!other.spellEffects?.some((e) => e.spell === "holy-aura" && e.by === caster.id)
      if (inAura && !hasIt) round.put(withSpellEffect(other, { spell: "holy-aura", by: caster.id }))
      else if (!inAura && hasIt) round.put(spellEnded(other, (id) => id === "holy-aura"))
    }
  },
}

/**
 * Globe of Invulnerability (L6, Conc 1 min, 10-ft Emanation):
 * Blocks any spell of level <= 5 (+1 per slot above 6) cast from outside the 10-ft barrier from affecting anything inside.
 */
export const globeOfInvulnerability: SpellRules = {
  spells: ["globe-of-invulnerability"],
  held: {
    byCaster: true,
    amount: (slot) => 5 + Math.max(0, slot - 6),
    blocksSpell: (effect, holder, spell, _slot, caster, target) => {
      const cap = effect.amount ?? 5
      if (spell.level > cap) return undefined
      const center = effect.at ?? posOf(holder)
      const targetPos = posOf(target)
      const casterPos = posOf(caster)
      const targetInside = target.id === holder.id || !center || !targetPos || between(center, targetPos) <= 10.5
      if (!targetInside) return undefined
      const casterOutside = caster.id !== holder.id && (!center || !casterPos || between(center, casterPos) > 10.5)
      if (!casterOutside) return undefined
      return `${spell.name} (level ${spell.level}) is blocked by ${holder.name ?? "the caster"}'s Globe of Invulnerability and has no effect on ${target.name ?? "the target"}.`
    },
  },
}

/**
 * Antilife Shell (L5, Conc 1 hr, 10-ft Emanation):
 * Prevents living creatures (other than Constructs and Undead) from entering or reaching within 10 ft of the caster.
 */
export const antilifeShell: SpellRules = {
  spells: ["antilife-shell"],
  held: {
    byCaster: true,
    attackedFrom: (attacker) => {
      const t = creatureTypeOf(attacker as Castee)
      return t === "construct" || t === "undead" ? undefined : "disadvantage"
    },
  },
  stays: {
    area: () => ({ shape: "emanation", size: 10 }),
  },
}

/**
 * Antimagic Field (L8, Conc 1 hr, 10-ft Emanation):
 * Suppresses spellcasting inside the 10-ft Emanation and blocks spells cast from outside from affecting anyone inside.
 */
export const antimagicField: SpellRules = {
  spells: ["antimagic-field"],
  held: {
    byCaster: true,
    suppressesCasting: (_effect, holder, caster) => {
      if (withinFeet(holder, caster, 10)) {
        return `${caster.name ?? "This character"} is inside ${holder.name ?? "the"}'s Antimagic Field and cannot cast spells.`
      }
      return undefined
    },
    blocksSpell: (_effect, holder, spell, _slot, _caster, target) => {
      if (withinFeet(holder, target, 10)) {
        return `${spell.name} cannot affect ${target.name ?? "the target"} inside ${holder.name ?? "the"}'s Antimagic Field.`
      }
      return undefined
    },
  },
}

/** True Seeing (L6, 1 hr, Touch): grants Truesight 120 ft (read by ../sight). */
export const trueSeeing: SpellRules = {
  spells: ["true-seeing"],
  held: {},
}

/** Glibness (L8, 1 hr, Self): any Charisma check d20 roll below 15 counts as 15. */
export const glibness: SpellRules = {
  spells: ["glibness"],
  held: {
    byCaster: true,
    d20Floor: (_effect, check) => (isCharismaCheck(check) ? 15 : undefined),
  },
}

/** Nondetection (L3, 8 hr, Touch): hides the target from Divination spells and magical scrying sensors. */
export const nondetection: SpellRules = {
  spells: ["nondetection"],
  held: { blocksDivination: true },
}

/** Water Breathing (L3, 24 hr, up to 10 willing creatures): grants underwater breathing. */
export const waterBreathing: SpellRules = {
  spells: ["water-breathing"],
  held: { breathesWater: true },
}

/** Water Walk (L3, 1 hr, up to 10 willing creatures): move across liquid surfaces as harmless solid ground. */
export const waterWalk: SpellRules = {
  spells: ["water-walk"],
  held: { swimSpeed: true },
}

/**
 * Gaseous Form (L3, Conc 1 hr, Touch, +1 target/slot):
 * Fly Speed 10 ft + Hover, Resistance to B/P/S, Immunity to Prone, Advantage on STR/DEX/CON saves,
 * cannot attack or cast spells; ends if target drops to 0 HP.
 */
export const gaseousForm: SpellRules = {
  spells: ["gaseous-form"],
  held: {
    flySpeed: 10,
    hover: true,
    resistances: () => ["bludgeoning", "piercing", "slashing"],
    immunities: ["prone"],
    saveAdvantage: ["str", "dex", "con"],
    barsCasting: true,
    noAttacks: true,
  },
  damaged: ({ bearer }) => {
    if ((bearer.hitPoints ?? 0) > 0) return undefined
    return {
      bearer: spellEnded(bearer, (id) => id === "gaseous-form"),
      facts: [`${bearer.name ?? "The target"} drops to 0 hit points and Gaseous Form ends.`],
    }
  },
}

/**
 * Wind Walk (L6, 8 hr, caster + up to 10 willing creatures):
 * Fly Speed 300 ft + Hover, Resistance to B/P/S, Immunity to Prone, cannot attack or cast spells.
 */
export const windWalk: SpellRules = {
  spells: ["wind-walk"],
  held: {
    flySpeed: 300,
    hover: true,
    resistances: () => ["bludgeoning", "piercing", "slashing"],
    immunities: ["prone"],
    barsCasting: true,
    noAttacks: true,
  },
}

const ALTER_SELF_MODES = ["weapons", "aquatic", "appearance"] as const

/**
 * Alter Self (L2, Conc 1 hr, Self): choose Natural Weapons (Unarmed Strike becomes 1d6 Slashing using spellcasting mod),
 * Aquatic Adaptation (Swim Speed + water breathing), or Change Appearance; switch via `castAgain` as a Magic action.
 */
export const alterSelf: SpellRules = {
  spells: ["alter-self"],
  choice: { values: ALTER_SELF_MODES, field: "spellChoice", words: "Alter Self adaptation: weapons, aquatic, or appearance" },
  held: {
    byCaster: true,
    swimSpeed: (effect) => effect.choice === "aquatic",
    breathesWater: (effect) => effect.choice === "aquatic",
    weaponAttack: (effect, attack, bearer) => {
      if (effect.choice !== "weapons" || attack.id !== UNARMED_STRIKE) return attack
      const casting = spellcastingFor(bearer as Castee, "alter-self")
      if (!casting) return attack
      const mod = casting.modifier
      const bonusStr = mod === 0 ? "" : mod > 0 ? ` + ${mod}` : ` - ${Math.abs(mod)}`
      return {
        ...attack,
        name: "Natural Weapons (Alter Self)",
        bonus: casting.attackBonus,
        damage: [{ dice: `1d6${bonusStr}`, type: "slashing" }],
      }
    },
  },
  again: { takes: "action" },
  usedAgain: (cast) => {
    const mode = cast.choice ?? "weapons"
    const caster = cast.find(cast.caster.id)
    if (!caster) return
    const nextEffects = (caster.spellEffects ?? []).map((e) => (e.spell === "alter-self" && e.by === cast.caster.id ? { ...e, choice: mode } : e))
    cast.put({ ...caster, spellEffects: nextEffects })
    cast.facts.push(`${cast.caster.name} shifts Alter Self to ${mode}.`)
  },
}

/**
 * Mislead (L5, Conc 1 hr, Self): grants Invisible (which ends on attack/damage/spellcasting while the illusory double persists)
 * and lets the caster move the double with a Magic action (`castAgain`).
 */
export const mislead: SpellRules = {
  spells: ["mislead"],
  held: {
    byCaster: true,
    endsInvisibleOnOffense: true,
  },
  again: { takes: "action" },
  usedAgain: (cast) => {
    cast.facts.push(`${cast.caster.name} moves and directs their Mislead illusory double.`)
  },
}

/**
 * Etherealness (L7, 8 hr, Self; up to 3 willing creatures per slot above 7): steps into the Border Ethereal (`away: true`).
 */
export const etherealness: SpellRules = {
  spells: ["etherealness"],
  held: { placed: true, away: true },
  cast: (cast) => {
    const limit = cast.slot <= 7 ? 1 : (cast.slot - 7) * 3
    const willing = [
      cast.caster.id,
      ...cast.namedTargets.filter((id) => {
        if (id === cast.caster.id) return false
        const other = cast.find(id)
        return !!other && !other.dead && sameSide(cast.caster, other) && withinFeet(cast.caster, other, 10)
      }),
    ].slice(0, limit)
    for (const id of willing) {
      const target = cast.find(id)
      if (!target || target.dead) continue
      cast.put(withSpellEffect(target, { spell: "etherealness", by: cast.caster.id, away: true }))
      cast.facts.push(`${target.name} steps into the Border Ethereal.`)
    }
  },
}

/**
 * Time Stop (L9, Instantaneous, Self): rolls 1d4 + 1 consecutive stopped-time turns (`amount`), ending early if
 * the caster attacks or affects another creature (`endsOnAttackOrDamage`).
 */
export const timeStop: SpellRules = {
  spells: ["time-stop"],
  held: {
    byCaster: true,
    endsOnAttackOrDamage: true,
  },
  cast: (cast) => {
    const turns = cast.roll(4) + 1
    const caster = cast.find(cast.caster.id)
    if (!caster) return
    cast.put(withSpellEffect(caster, { spell: "time-stop", by: cast.caster.id, amount: turns, turns }))
    cast.facts.push(`Time stops for everyone else: ${cast.caster.name} takes ${turns} turns in a row.`)
  },
}

/** Gentle Repose (L2, 10 days, Touch): preserves a corpse from decay, pauses revival timers, and prevents raising as Undead. */
export const gentleRepose: SpellRules = {
  spells: ["gentle-repose"],
  held: {
    placed: true,
    preservesCorpse: true,
    rested: (effect) => effect,
  },
  settles: (cast, target) => {
    const now = cast.find(target.id) ?? target
    cast.put(withSpellEffect(now, { spell: "gentle-repose", by: cast.caster.id }))
    cast.facts.push(`${now.name}'s remains are protected from decay and cannot become Undead for 10 days.`)
    return true
  },
}

const FORBIDDANCE_TYPES = ["fiend", "undead", "aberration", "celestial", "elemental", "fey"] as const

/**
 * Forbiddance (L6, 10 min, 1 day, Touch): wards an area against planar/teleport travel and deals 5d10 Radiant or Necrotic
 * damage to creatures of the chosen type entering or ending their turn inside.
 */
export const forbiddance: SpellRules = {
  spells: ["forbiddance"],
  choice: { values: FORBIDDANCE_TYPES, field: "spellChoice", words: "creature type warded by Forbiddance" },
  held: { byCaster: true },
  cast: (cast) => {
    const caster = cast.find(cast.caster.id)
    if (!caster) return
    const necrotic = cast.damageType === "necrotic" ? 1 : 0
    const nextEffects = (caster.spellEffects ?? []).map((e) => (e.spell === "forbiddance" && e.by === cast.caster.id ? { ...e, amount: necrotic } : e))
    cast.put({ ...caster, spellEffects: nextEffects })
  },
  stays: {
    area: () => ({ shape: "sphere", size: 100 }),
    when: ["enter", "end"],
    oncePerTurn: true,
    touches: ({ round, area, creature }) => {
      const target = round.find(creature.id)
      if (!target || target.dead) return
      const wardedType = area.effect.choice ?? "fiend"
      if (creatureTypeOf(target as Castee) !== wardedType) return
      const dmgType: DamageTypeId = area.effect.amount === 1 ? "necrotic" : "radiant"
      const lost = round.hurt(target.id, "5d10", dmgType)
      round.tell(target.id, area.spell.name, `${target.name} is seared by Forbiddance for ${lost} ${dmgType} damage.${round.standing(target.id)}`)
    },
  },
}

export const toldWardsBuffsSpells: readonly SpellRules[] = [
  auraOfLife,
  holyAura,
  globeOfInvulnerability,
  antilifeShell,
  antimagicField,
  trueSeeing,
  glibness,
  nondetection,
  waterBreathing,
  waterWalk,
  gaseousForm,
  windWalk,
  alterSelf,
  mislead,
  etherealness,
  timeStop,
  gentleRepose,
  forbiddance,
]
