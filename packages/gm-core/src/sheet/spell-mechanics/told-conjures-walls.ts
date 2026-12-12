import { type DamageTypeId, damageTypeIds } from "@d20/srd"
import { spellById } from "@d20/srd/spells"
import { damageTaken, defensesOf, resolveAttack, rollDamage } from "../attack"
import { withCondition } from "../conditions"
import { withHealing } from "../death"
import { floorAreas, inFloorArea, shovedTo } from "../floor-areas"
import { damageOnSave } from "../save-rules"
import { sameSide } from "../sides"
import { between, type Point, sizeOf } from "../space"
import { spellEnded, withSpellEffect } from "../spell-effects"
import type { Bearer, CastContext, SpellRules, Summon } from "../spell-rules"
import { type Castee, rollSave, spellcastingFor } from "../spells"
import { combatStatsOf } from "../stat-block"
import { creatureTypeOf } from "./enchantments"

/**
 * SRD 5.2.1 conjurations, summons, walls, and force/control hazards promoted from told to RUN:
 * Arcane Hand, Conjure Minor Elementals, Conjure Elemental, Conjure Fey, Conjure Celestial,
 * Faithful Hound, Create Undead, Wall of Ice, Wall of Stone, Prismatic Wall, Resilient Sphere,
 * Reverse Gravity, Forcecage, Telekinesis, Antipathy/Sympathy, and Magic Circle.
 */

const posOf = (c: Bearer): Point | undefined => (c as { position?: Point }).position
const withinFeet = (a: Bearer, b: Bearer, feet: number): boolean => {
  const pa = posOf(a)
  const pb = posOf(b)
  return !pa || !pb || between(pa, pb) <= feet + 0.5
}

const ARCANE_HAND_MODES = ["clenched-fist", "forceful-hand", "grasping-hand", "interposing-hand"] as const

function runArcaneHand(cast: CastContext): void {
  const mode = cast.choice ?? "clenched-fist"
  const caster = cast.find(cast.caster.id)
  if (!caster) return
  const nextEffects = (caster.spellEffects ?? []).map((e) => (e.spell === "arcane-hand" && e.by === cast.caster.id ? { ...e, choice: mode } : e))
  cast.put({ ...caster, spellEffects: nextEffects })
  if (mode === "interposing-hand") {
    cast.facts.push(`${cast.caster.name}'s Arcane Hand interposes itself, granting Half Cover (+2 AC).`)
    return
  }
  const targetId = cast.targets[0] ?? cast.namedTargets[0]
  const target = targetId ? cast.find(targetId) : undefined
  if (!target || target.dead) return
  const above = Math.max(0, cast.slot - 5)
  if (mode === "clenched-fist") {
    const ac = combatStatsOf(target)?.armorClass ?? 10
    const d20 = cast.d20()
    const roll = resolveAttack({ dice: [d20], bonus: cast.casting.attackBonus, armorClass: ac, mode: "normal" })
    if (roll.hit) {
      const dice = `${5 + above * 2}d8`
      const rolled = rollDamage([{ dice, type: "force" }], cast.roll, roll.critical)
      const dealt = cast.hurt(target.id, rolled, (taken) => taken, roll.critical)
      cast.attacks.push({ target: target.id, roll, damage: rolled, taken: dealt?.amount ?? 0, ...(dealt?.fate ? { fate: dealt.fate } : {}) })
      cast.facts.push(
        `${cast.caster.name}'s Arcane Hand (Clenched Fist) HITS ${target.name} (${roll.total} vs AC ${ac}) for ${dealt?.amount ?? 0} force damage. ${cast.standing(cast.find(target.id) ?? target, dealt?.fate)}`.trim()
      )
    } else {
      cast.attacks.push({ target: target.id, roll, taken: 0 })
      cast.facts.push(`${cast.caster.name}'s Arcane Hand (Clenched Fist) MISSES ${target.name} (${roll.total} vs AC ${ac}).`)
    }
  } else if (mode === "forceful-hand") {
    const thrown = cast.save(target, "str", {})
    if (thrown.success) {
      cast.facts.push(`${target.name} SUCCEEDS on the Strength save (${thrown.total} vs DC ${thrown.dc}) against Forceful Hand.`)
    } else {
      const pushFeet = 5 + Math.max(0, cast.casting.modifier) * 5
      const tPos = posOf(target)
      const cPos = posOf(caster)
      if (tPos && cPos) {
        const dest = shovedTo(cast.floor, cast.everyone() as readonly (Castee & { position?: Point })[], tPos, cPos, pushFeet)
        cast.put({ ...(cast.find(target.id) ?? target), position: dest } as Castee)
      }
      cast.facts.push(`${target.name} FAILS the Strength save (${thrown.total} vs DC ${thrown.dc}) and is pushed ${pushFeet} feet by Forceful Hand.`)
    }
  } else if (mode === "grasping-hand") {
    const alreadyGrappled = target.conditions?.some((c) => c.id === "grappled" && c.spell === "arcane-hand" && c.source === cast.caster.id)
    if (alreadyGrappled) {
      const mod = cast.casting.modifier
      const dice = `${4 + above * 2}d6${mod >= 0 ? ` + ${mod}` : ` - ${Math.abs(mod)}`}`
      const rolled = rollDamage([{ dice, type: "bludgeoning" }], cast.roll)
      const dealt = cast.hurt(target.id, rolled)
      cast.facts.push(
        `${cast.caster.name}'s Grasping Hand crushes ${target.name} for ${dealt?.amount ?? 0} bludgeoning damage. ${cast.standing(cast.find(target.id) ?? target, dealt?.fate)}`.trim()
      )
    } else {
      const thrown = cast.save(target, "dex", { conditions: ["grappled"] })
      if (thrown.success) {
        cast.facts.push(`${target.name} SUCCEEDS on the Dexterity save (${thrown.total} vs DC ${thrown.dc}) against Grasping Hand.`)
      } else {
        cast.give(target.id, "grappled", "minute")
        cast.facts.push(`${target.name} FAILS the Dexterity save (${thrown.total} vs DC ${thrown.dc}) and is Grappled by Grasping Hand.`)
      }
    }
  }
}

/**
 * Arcane Hand (L5, Conc 1 min): Large force hand with 4 modes on cast and as Bonus Action (`castAgain`):
 * Clenched Fist (5d8 + 2d8/slot Force), Forceful Hand (STR save push 5+5*mod ft), Grasping Hand (DEX save Grappled + 4d6+mod crush),
 * and Interposing Hand (+2 AC Half Cover).
 */
export const arcaneHand: SpellRules = {
  spells: ["arcane-hand"],
  choice: { values: ARCANE_HAND_MODES, field: "spellChoice", words: "Arcane Hand mode: clenched-fist, forceful-hand, grasping-hand, or interposing-hand" },
  savedAtCast: () => false,
  held: {
    byCaster: true,
    amount: (slot) => slot,
    armorClassBonus: (effect) => (effect.choice === "interposing-hand" ? 2 : 0),
  },
  again: { takes: "bonus-action", onlyLater: true, reach: 120 },
  cast: (cast) => runArcaneHand(cast),
  usedAgain: (cast) => runArcaneHand(cast),
}

/**
 * Conjure Minor Elementals (L4, Conc 10 min, 15-ft Emanation):
 * Adds 2d8 (+1d8/slot above 4) Acid/Cold/Fire/Lightning damage to hits inside the Emanation,
 * and makes the 15-ft Emanation Difficult Terrain for enemies.
 */
export const conjureMinorElementals: SpellRules = {
  spells: ["conjure-minor-elementals"],
  choice: { values: ["acid", "cold", "fire", "lightning"], field: "damageType", words: "elemental damage type for Conjure Minor Elementals" },
  held: {
    byCaster: true,
    amount: (slot) => 2 + Math.max(0, slot - 4),
    weaponDamage: (effect) => ({ dice: `${effect.amount ?? 2}d8`, type: (effect.choice as DamageTypeId) ?? "acid" }),
  },
  stays: { area: () => ({ shape: "emanation", size: 15 }), rough: 2 },
}

const ELEMENT_DAMAGE: Record<string, DamageTypeId> = {
  air: "lightning",
  earth: "thunder",
  fire: "fire",
  water: "cold",
}

/**
 * Conjure Elemental (L5, Conc 10 min): Large intangible elemental spirit (Air/Earth/Fire/Water).
 * Foes entering or starting within 5 ft make a DEX save or take 8d8 (+1d8/slot) damage and are Restrained;
 * Restrained targets repeat the DEX save each turn or take 4d8 (+1d8/slot) damage.
 */
export const conjureElemental: SpellRules = {
  spells: ["conjure-elemental"],
  choice: { values: ["air", "earth", "fire", "water"], field: "spellChoice", words: "elemental spirit type: air, earth, fire, or water" },
  savedAtCast: () => false,
  held: { byCaster: true, amount: (slot) => slot },
  stays: {
    area: () => ({ shape: "sphere", size: 10 }),
    when: ["enter", "start"],
    oncePerTurn: true,
    touches: ({ round, area, creature }) => {
      const target = round.find(creature.id)
      const caster = round.holds(area.spell, area.by)
      if (!target || !caster || target.dead || sameSide(caster, target)) return
      const someoneHeld = round.everyone().some((c) => !c.dead && c.conditions?.some((cond) => cond.id === "restrained" && cond.spell === "conjure-elemental" && cond.source === caster.id))
      if (someoneHeld) return
      const dmgType = ELEMENT_DAMAGE[area.effect.choice ?? "fire"] ?? "fire"
      const dice = `${8 + Math.max(0, area.slot - 5)}d8`
      const thrown = round.save(target, "dex", caster, area.spell, ["restrained"])
      if (thrown.success) {
        round.tell(target.id, area.spell.name, `${round.verdict(target, thrown, area.spell, caster)} and evades the elemental spirit.`)
      } else {
        const lost = round.hurt(target.id, dice, dmgType)
        round.give(round.find(target.id) ?? target, "restrained", area.spell, caster, "lasting")
        round.tell(target.id, area.spell.name, `${round.verdict(target, thrown, area.spell, caster)}, taking ${lost} ${dmgType} damage and becoming Restrained.${round.standing(target.id)}`)
      }
    },
  },
  round: (round, was) => {
    const held = was.conditions?.find((c) => c.id === "restrained" && c.spell === "conjure-elemental")
    const spell = spellById.get("conjure-elemental")
    const caster = held?.source && spell ? round.holds(spell, held.source) : undefined
    const target = round.find(was.id)
    if (!held || !spell || !caster || !target || target.dead) return
    const effect = caster.spellEffects?.find((e) => e.spell === "conjure-elemental" && e.by === caster.id)
    const slot = effect?.amount ?? 5
    const dmgType = ELEMENT_DAMAGE[effect?.choice ?? "fire"] ?? "fire"
    const thrown = round.save(target, "dex", caster, spell, ["restrained"])
    if (thrown.success) {
      round.conditions.push({ target: target.id, condition: "restrained", ends: true })
      round.put(spellEnded(target, (id) => id === "conjure-elemental"))
      round.tell(target.id, spell.name, `${round.verdict(target, thrown, spell, caster)} and breaks free of Conjure Elemental.`)
    } else {
      const lost = round.hurt(target.id, `${4 + Math.max(0, slot - 5)}d8`, dmgType)
      round.tell(target.id, spell.name, `${round.verdict(target, thrown, spell, caster)} and takes ${lost} ${dmgType} damage.${round.standing(target.id)}`)
    }
  },
}

/**
 * Conjure Fey (L6, Conc 10 min): melee spell attack for 3d12 + mod (+1d12/slot) Psychic and Frightened;
 * repeatable as a Bonus Action (`castAgain`) while teleporting the spirit 30 ft.
 */
export const conjureFey: SpellRules = {
  spells: ["conjure-fey"],
  held: { byCaster: true, amount: (slot) => slot },
  again: { takes: "bonus-action", reach: 60 },
}

function batheCelestial(cast: CastContext, targetId: string): void {
  const target = cast.find(targetId)
  if (!target || target.dead) return
  const above = Math.max(0, cast.slot - 7)
  if (sameSide(cast.caster, target)) {
    const rolled = rollDamage([{ dice: `${4 + above}d12`, type: "radiant" }], cast.roll)
    const healAmt = rolled.total + cast.casting.modifier
    const healed = withHealing(target, healAmt)
    cast.put(healed)
    cast.harm.push({ target: target.id, kind: "healing", dice: rolled.parts[0]?.dice ?? [], sides: 12, bonus: cast.casting.modifier, amount: healAmt })
    cast.facts.push(`${target.name} is bathed in Conjure Celestial's Healing Light and regains ${healAmt} hit points.`)
  } else {
    const rolled = rollDamage([{ dice: `${6 + above}d12`, type: "radiant" }], cast.roll)
    const full = damageTaken(rolled, defensesOf(target))
    const thrown = cast.save(target, "dex", { damage: full - Math.floor(full / 2) })
    const dealt = cast.hurt(target.id, rolled, (taken) => damageOnSave(target, { ability: "dex", success: thrown.success, half: true }, taken).amount)
    cast.facts.push(
      `${target.name} ${thrown.success ? "SUCCEEDS on" : "FAILS"} the Dexterity save against Conjure Celestial (${thrown.total} vs DC ${thrown.dc}) and takes ${dealt?.amount ?? 0} radiant damage. ${cast.standing(cast.find(target.id) ?? target, dealt?.fate)}`.trim()
    )
  }
}

/**
 * Conjure Celestial (L7, Conc 10 min): 10-ft Cylinder pillar of Bright Light.
 * Allies heal 4d12 + mod (+1d12/slot); enemies make a DEX save for 6d12 (+1d12/slot) Radiant (half on pass).
 */
export const conjureCelestial: SpellRules = {
  spells: ["conjure-celestial"],
  savedAtCast: () => false,
  held: { byCaster: true, amount: (slot) => slot },
  again: { takes: "bonus-action", reach: 90 },
  stays: {
    area: () => ({ shape: "cylinder", size: 10 }),
    light: { bright: 10, dim: 0 },
    when: ["enter", "end"],
    oncePerTurn: true,
    touches: ({ round, area, creature }) => {
      const target = round.find(creature.id)
      const caster = round.holds(area.spell, area.by)
      if (!target || !caster || target.dead) return
      const above = Math.max(0, area.slot - 7)
      if (sameSide(caster, target)) {
        const mod = spellcastingFor(caster, area.spell.id)?.modifier ?? 0
        const rolled = rollDamage([{ dice: `${4 + above}d12`, type: "radiant" }], round.roll)
        const healAmt = rolled.total + mod
        round.put(withHealing(target, healAmt))
        round.tell(target.id, area.spell.name, `${target.name} regains ${healAmt} hit points from ${caster.name}'s Conjure Celestial.`)
      } else {
        const thrown = round.save(target, "dex", caster, area.spell)
        const lost = round.hurt(target.id, `${6 + above}d12`, "radiant", (taken) => damageOnSave(target, { ability: "dex", success: thrown.success, half: true }, taken).amount)
        round.tell(target.id, area.spell.name, `${round.verdict(target, thrown, area.spell, caster)} and takes ${lost} radiant damage.${round.standing(target.id)}`)
      }
    },
  },
  cast: (cast) => {
    for (const id of cast.targets) batheCelestial(cast, id)
  },
  usedAgain: (cast) => {
    for (const id of cast.targets) batheCelestial(cast, id)
  },
}

/**
 * Faithful Hound (L4, 8 hr): invisible phantom watchdog guarding a 5-ft bite space.
 * At the start of each turn, bites one enemy within 5 ft (DEX save or 4d8 Force); movable 30 ft via Magic action (`castAgain`).
 */
export const faithfulHound: SpellRules = {
  spells: ["faithful-hound"],
  held: { byCaster: true },
  again: { takes: "action", reach: 30 },
  stays: {
    area: () => ({ shape: "sphere", size: 5 }),
    when: ["start"],
    oncePerTurn: true,
    touches: ({ round, area, creature }) => {
      const target = round.find(creature.id)
      const caster = round.find(area.by)
      if (!target || !caster || target.dead || sameSide(caster, target)) return
      const thrown = round.save(target, "dex", caster, area.spell)
      if (thrown.success) {
        round.tell(target.id, area.spell.name, `${round.verdict(target, thrown, area.spell, caster)} and dodges the Faithful Hound's bite.`)
      } else {
        const lost = round.hurt(target.id, "4d8", "force")
        round.tell(target.id, area.spell.name, `${round.verdict(target, thrown, area.spell, caster)} and takes ${lost} force damage from the Faithful Hound.${round.standing(target.id)}`)
      }
    },
  },
}

const UNDEAD_CHOICES = ["ghoul", "ghast", "wight", "mummy"] as const

/**
 * Create Undead (L6, 1 min): animates 3 Ghouls at slot 6, 4 at slot 7, 5 Ghouls / 2 Ghasts or Wights at slot 8,
 * and 6 Ghouls / 3 Ghasts or Wights / 2 Mummies at slot 9.
 */
export const createUndead: SpellRules = {
  spells: ["create-undead"],
  choice: { values: UNDEAD_CHOICES, field: "spellChoice", words: "the Undead created by Create Undead" },
  summons: (cast): Summon[] => {
    const slot = cast.slot
    const want = cast.choice ?? "ghoul"
    let block = "ghoul"
    let count = 3
    if (want === "mummy" && slot >= 9) {
      block = "mummy"
      count = 2
    } else if ((want === "ghast" || want === "wight") && slot >= 8) {
      block = want
      count = slot >= 9 ? 3 : 2
    } else {
      block = "ghoul"
      count = slot >= 9 ? 6 : slot === 8 ? 5 : slot === 7 ? 4 : 3
    }
    const label = block[0].toUpperCase() + block.slice(1)
    return Array.from({ length: count }, (_, i) => ({ statBlock: block, name: count > 1 ? `${label} ${i + 1}` : label, initiative: "own" }))
  },
}

/**
 * Wall of Ice (L6, Conc 10 min): 100-ft solid ice wall. Initial DEX save for 10d6 (+2d6/slot) Cold (half on pass)
 * if cutting through a space; breached frigid air deals 5d6 (+1d6/slot) Cold on CON save (half on pass).
 */
export const wallOfIce: SpellRules = {
  spells: ["wall-of-ice"],
  savedAtCast: (save, again) => !again && save.ability === "dex",
  held: { byCaster: true, amount: (slot) => slot },
  stays: {
    wall: { length: 100, thickness: 1, across: "through" },
    solid: true,
    when: ["enter"],
    oncePerTurn: true,
    touches: ({ round, area, creature }) => {
      const target = round.find(creature.id)
      const caster = round.holds(area.spell, area.by)
      if (!target || !caster || target.dead) return
      const thrown = round.save(target, "con", caster, area.spell)
      const dice = `${5 + Math.max(0, area.slot - 6)}d6`
      const lost = round.hurt(target.id, dice, "cold", (taken) => damageOnSave(target, { ability: "con", success: thrown.success, half: true }, taken).amount)
      round.tell(target.id, area.spell.name, `${round.verdict(target, thrown, area.spell, caster)} and takes ${lost} cold damage from the frigid air.${round.standing(target.id)}`)
    },
  },
}

/** Wall of Stone (L5, Conc 10 min): 100-ft solid stone wall blocking movement and sight. */
export const wallOfStone: SpellRules = {
  spells: ["wall-of-stone"],
  held: { byCaster: true },
  stays: {
    wall: { length: 100, thickness: 0.5, across: "before" },
    solid: true,
    obscures: "fog",
  },
}

const PRISMATIC_LAYERS: readonly { name: string; type: DamageTypeId }[] = [
  { name: "Red", type: "fire" },
  { name: "Orange", type: "acid" },
  { name: "Yellow", type: "lightning" },
  { name: "Green", type: "poison" },
  { name: "Blue", type: "cold" },
]

/**
 * Prismatic Wall (L9, 10 min): 90-ft opaque luminous wall shedding 100-ft Bright / 100-ft Dim light.
 * Creatures crossing it suffer layered DEX saves (12d6 Fire/Acid/Lightning/Poison/Cold half, Indigo Restrained, Violet Blinded);
 * enemies starting within 20 ft make a CON save or are Blinded for 1 minute.
 */
export const prismaticWall: SpellRules = {
  spells: ["prismatic-wall"],
  held: { byCaster: true },
  stays: {
    wall: { length: 90, thickness: 0.1, across: "before" },
    obscures: "fog",
    light: { bright: 100, dim: 200 },
    when: ["enter", "start"],
    oncePerTurn: true,
    touches: ({ round, area, creature, moment }) => {
      const target = round.find(creature.id)
      const caster = round.find(area.by)
      if (!target || !caster || target.dead || sameSide(caster, target)) return
      if (moment === "start") {
        const thrown = round.save(target, "con", caster, area.spell, ["blinded"])
        if (!thrown.success) {
          round.give(target, "blinded", area.spell, caster, "lasting")
          round.tell(target.id, area.spell.name, `${round.verdict(target, thrown, area.spell, caster)} and is Blinded by Prismatic Wall's glare.`)
        }
        return
      }
      for (const layer of PRISMATIC_LAYERS) {
        const live = round.find(target.id)
        if (!live || live.dead) break
        const thrown = round.save(live, "dex", caster, area.spell)
        const lost = round.hurt(live.id, "12d6", layer.type, (taken) => damageOnSave(live, { ability: "dex", success: thrown.success, half: true }, taken).amount)
        round.tell(live.id, area.spell.name, `${live.name} passes through Prismatic Wall's ${layer.name} layer (${thrown.success ? "saved" : "failed"}) for ${lost} ${layer.type} damage.`)
      }
      const after = round.find(target.id)
      if (after && !after.dead) {
        const indigo = round.save(after, "dex", caster, area.spell, ["restrained"])
        if (!indigo.success) round.give(after, "restrained", area.spell, caster, "lasting")
        const violet = round.save(round.find(target.id) ?? after, "dex", caster, area.spell, ["blinded"])
        if (!violet.success) round.give(round.find(target.id) ?? after, "blinded", area.spell, caster, "lasting")
      }
    },
  },
}

/**
 * Resilient Sphere (L4, Conc 1 min): encloses a Large-or-smaller creature (unwilling DEX save) in an impervious force sphere.
 * Target is immune to all damage and outside spells, moves at half Speed, and cannot attack or cast outside.
 */
export const resilientSphere: SpellRules = {
  spells: ["resilient-sphere"],
  savedAtCast: () => false,
  held: {
    placed: true,
    speedMultiplier: 0.5,
    damageImmunities: [...damageTypeIds],
    barsCasting: true,
    noAttacks: true,
    blocksSpell: (_effect, holder, spell, _slot, caster, target) => {
      if (target.id !== holder.id || caster.id === holder.id || spell.id === "disintegrate") return undefined
      return `${spell.name} cannot pass through the Resilient Sphere around ${holder.name ?? "the target"}.`
    },
  },
  settles: (cast, target) => {
    const willing = sameSide(cast.caster, target)
    if (!willing) {
      const thrown = cast.save(target, "dex", {})
      if (thrown.success) {
        cast.facts.push(`${target.name} SUCCEEDS on the Dexterity save (${thrown.total} vs DC ${thrown.dc}) and avoids Resilient Sphere.`)
        return true
      }
    }
    const now = cast.find(target.id) ?? target
    cast.put(withSpellEffect(now, { spell: "resilient-sphere", by: cast.caster.id }))
    cast.facts.push(`${target.name} is enclosed inside an impervious Resilient Sphere.`)
    return true
  },
}

/**
 * Reverse Gravity (L7, Conc 1 min, 50-ft Cylinder 100 ft high):
 * Targets failing their DEX save fall upward to z = 100 ft and hover there until the spell ends, when they drop back to z = 0.
 */
export const reverseGravity: SpellRules = {
  spells: ["reverse-gravity"],
  held: { byCaster: true, hover: true },
  stays: { area: () => ({ shape: "cylinder", size: 50 }) },
  failedSave: (cast, target) => {
    const now = (cast.find(target.id) ?? target) as Castee & { position?: Point }
    const lifted: Castee & { position?: Point } = {
      ...withSpellEffect(now, { spell: "reverse-gravity", by: cast.caster.id, choice: "aloft" }),
      ...(now.position ? { position: { x: now.position.x, y: now.position.y, z: 100 } } : {}),
    }
    cast.put(lifted)
    cast.facts.push(`${target.name} falls 100 feet upward under ${cast.caster.name}'s Reverse Gravity and hovers at the top.`)
  },
  ended: (bearer, casterId) => {
    const held = bearer.spellEffects?.find((e) => e.spell === "reverse-gravity" && e.by === casterId && e.choice === "aloft")
    if (!held) return bearer
    const pos = (bearer as { position?: Point }).position
    return pos && (pos.z ?? 0) > 0 ? ({ ...bearer, position: { x: pos.x, y: pos.y } } as typeof bearer) : bearer
  },
}

/**
 * Forcecage (L7, Conc 1 hr): immobile Invisible prison (20-ft barred cage or 10-ft solid box).
 * Trapped targets cannot leave by nonmagical means (`speedZero`); a solid box also blocks spells cast into or out of it.
 */
export const forcecage: SpellRules = {
  spells: ["forcecage"],
  choice: { values: ["cage", "box"], field: "spellChoice", words: "Forcecage form: cage (20 ft bars) or box (10 ft solid)" },
  held: {
    byCaster: true,
    speedZero: (effect) => effect.choice === "trapped-cage" || effect.choice === "trapped-box",
    barsCasting: (effect) => effect.choice === "trapped-box",
    blocksSpell: (effect, holder, spell, _slot, caster, target) => {
      if (effect.choice !== "trapped-box" || target.id !== holder.id || caster.id === holder.id) return undefined
      return `${spell.name} cannot penetrate the solid Forcecage box around ${holder.name ?? "the target"}.`
    },
  },
  cast: (cast) => {
    const form = cast.choice === "box" ? "trapped-box" : "trapped-cage"
    for (const id of cast.targets) {
      const target = cast.find(id)
      if (!target || target.dead || target.id === cast.caster.id) continue
      cast.put(withSpellEffect(target, { spell: "forcecage", by: cast.caster.id, choice: form }))
      cast.facts.push(`${target.name} is trapped inside ${cast.caster.name}'s Forcecage (${cast.choice ?? "cage"}).`)
    }
  },
}

function runTelekinesis(cast: CastContext): void {
  const targetId = cast.targets[0] ?? cast.namedTargets[0]
  const target = targetId ? cast.find(targetId) : undefined
  if (!target || target.dead || target.id === cast.caster.id) return
  const thrown = cast.save(target, "str", { conditions: ["restrained"] })
  if (thrown.success) {
    cast.facts.push(`${target.name} SUCCEEDS on the Strength save (${thrown.total} vs DC ${thrown.dc}) against Telekinesis.`)
    return
  }
  cast.give(target.id, "restrained", "turn")
  const tPos = posOf(target)
  const cPos = posOf(cast.caster)
  if (tPos && cPos) {
    const dest = shovedTo(cast.floor, cast.everyone() as readonly (Castee & { position?: Point })[], tPos, cPos, 30)
    cast.put({ ...(cast.find(target.id) ?? target), position: dest } as Castee)
  }
  cast.facts.push(`${target.name} FAILS the Strength save (${thrown.total} vs DC ${thrown.dc}), is moved up to 30 feet, and is Restrained by Telekinesis until the end of ${cast.caster.name}'s next turn.`)
}

/**
 * Telekinesis (L5, Conc 10 min): on cast and as a Magic action (`castAgain`), force a STR save against one Huge-or-smaller
 * creature within 60 ft; on fail, move it up to 30 ft and Restrain it until end of your next turn.
 */
export const telekinesis: SpellRules = {
  spells: ["telekinesis"],
  savedAtCast: () => false,
  held: { byCaster: true },
  again: { takes: "action", reach: 60 },
  cast: (cast) => runTelekinesis(cast),
  usedAgain: (cast) => runTelekinesis(cast),
}

/**
 * Antipathy/Sympathy (L8, 1 hr, 10 days): choose Antipathy (Frightened, forced to flee) or Sympathy (Charmed, forced to approach).
 * A Sympathy target repeats its WIS save if damaged by the target.
 */
export const antipathySympathy: SpellRules = {
  spells: ["antipathy-sympathy"],
  choice: { values: ["antipathy", "sympathy"], field: "spellChoice", words: "whether to create antipathy (Frightened) or sympathy (Charmed)" },
  savedAtCast: () => false,
  held: { byCaster: true },
  cast: (cast) => {
    const mode = cast.choice === "sympathy" ? "sympathy" : "antipathy"
    const cond = mode === "sympathy" ? "charmed" : "frightened"
    for (const id of cast.targets) {
      const target = cast.find(id)
      if (!target || target.dead || target.id === cast.caster.id) continue
      const thrown = cast.save(target, "wis", { conditions: [cond] })
      if (thrown.success) {
        cast.facts.push(`${target.name} SUCCEEDS on the Wisdom save (${thrown.total} vs DC ${thrown.dc}) against ${mode}.`)
      } else {
        cast.give(target.id, cond, "lasting")
        const now = cast.find(target.id)
        if (now) cast.put(withSpellEffect(now, { spell: "antipathy-sympathy", by: cast.caster.id, choice: mode }))
        cast.facts.push(`${target.name} FAILS the Wisdom save (${thrown.total} vs DC ${thrown.dc}) and is overcome by ${mode}.`)
      }
    }
  },
  damaged: ({ bearer, d20, characters, by, roll }) => {
    const effect = bearer.spellEffects?.find((e) => e.spell === "antipathy-sympathy" && e.choice === "sympathy")
    const caster = effect ? characters.find((c) => c.id === effect.by) : undefined
    if (!effect || !caster || by !== caster.id || !roll) return undefined
    const dc = spellcastingFor(caster as Castee, "antipathy-sympathy")?.saveDc ?? 15
    const saved = rollSave({ target: bearer as Castee, ability: "wis", dc, d20, roll, characters: characters as readonly Castee[], against: ["charmed"], stakes: { conditions: ["charmed"] } })
    if (!saved.success) return { bearer, facts: [`${bearer.name ?? "The target"} fails the Wisdom save (${saved.total} vs DC ${dc}) and remains drawn by Sympathy.`] }
    return {
      bearer: spellEnded(bearer, (id) => id === "antipathy-sympathy"),
      facts: [`${bearer.name ?? "The target"} succeeds on the Wisdom save (${saved.total} vs DC ${dc}) and breaks free of Sympathy.`],
    }
  },
  rulesTurn: (bearer, characters) => {
    const effect = bearer.spellEffects?.find((e) => e.spell === "antipathy-sympathy" && e.by !== bearer.id)
    if (!effect) return undefined
    const source = characters.find((c) => c.id === effect.by)?.name ?? "the warded target"
    if (effect.choice === "sympathy") {
      return { name: "Sympathy", text: `${bearer.name} is drawn by Sympathy and moves as close as possible to ${source}.`, move: { toward: effect.by } }
    }
    return { name: "Antipathy", text: `${bearer.name} is repelled by Antipathy and moves as far as possible from ${source}.`, move: { away: effect.by } }
  },
}

const MAGIC_CIRCLE_TYPES = ["fiend", "undead", "celestial", "elemental", "fey"] as const

/**
 * Magic Circle (L3, 1 min, 1 hr, 10-ft Cylinder):
 * Creatures inside the circle gain protection against the chosen otherworldly type: Disadvantage on attacks from that type
 * and immunity to Charmed and Frightened from them.
 */
export const magicCircle: SpellRules = {
  spells: ["magic-circle"],
  choice: { values: MAGIC_CIRCLE_TYPES, field: "spellChoice", words: "creature type warded by Magic Circle" },
  held: {
    byCaster: true,
    attackedFrom: (attacker, effect) => {
      const t = creatureTypeOf(attacker as Castee)
      const warded = effect?.choice ?? "fiend"
      return t === warded ? "disadvantage" : undefined
    },
    shutsOut: (condition, _spell, effect, source) => {
      if (condition !== "charmed" && condition !== "frightened") return false
      const warded = effect?.choice ?? "fiend"
      return !source || creatureTypeOf(source as Castee) === warded
    },
  },
  stays: { area: () => ({ shape: "cylinder", size: 10 }) },
  cast: (cast) => {
    const area = floorAreas(cast.everyone()).find((a) => a.spell.id === "magic-circle" && a.by === cast.caster.id)
    const warded = cast.choice ?? "fiend"
    for (const other of cast.everyone()) {
      if (other.id === cast.caster.id || other.dead) continue
      const pos = posOf(other)
      const inside = area && pos ? inFloorArea(area, pos, sizeOf(other)) : sameSide(cast.caster, other) && withinFeet(cast.caster, other, 10)
      if (inside) cast.put(withSpellEffect(other, { spell: "magic-circle", by: cast.caster.id, choice: warded }))
    }
  },
}

export const toldConjuresWallsSpells: readonly SpellRules[] = [
  arcaneHand,
  conjureMinorElementals,
  conjureElemental,
  conjureFey,
  conjureCelestial,
  faithfulHound,
  createUndead,
  wallOfIce,
  wallOfStone,
  prismaticWall,
  resilientSphere,
  reverseGravity,
  forcecage,
  telekinesis,
  antipathySympathy,
  magicCircle,
]
