import type { DamageTypeId } from "@d20/srd"
import { spellById } from "@d20/srd/spells"
import { damageTaken, defensesOf, rollDamage } from "../attack"
import { floorAreas, inFloorArea } from "../floor-areas"
import { damageOnSave } from "../save-rules"
import { between, heightAt, inWater, type Point, sizeOf, spaceOf } from "../space"
import { endConcentration, spellEnded, withSpellEffect } from "../spell-effects"
import type { CastContext, SpellRules } from "../spell-rules"
import type { Castee } from "../spells"
import { creatureTypeOf } from "./enchantments"

/**
 * SRD 5.2.1 combat damage spells promoted from told to RUN:
 * Blight, Ice Storm, Freezing Sphere, Fire Storm, Delayed Blast Fireball,
 * Prismatic Spray, Earthquake, Tsunami, and Storm of Vengeance.
 */

/** Blight (L4): 8d8 (+1d8/slot) Necrotic CON save for half; Plant creatures automatically fail the save. */
export const blight: SpellRules = {
  spells: ["blight"],
  fails: (target) => (creatureTypeOf(target) === "plant" ? `${target.name} is a Plant creature and automatically fails the save against Blight.` : undefined),
}

/** Ice Storm (L4): 2d10 (+1d10/slot) Bludgeoning + 4d6 Cold DEX save for half; Difficult Terrain until end of next turn. */
export const iceStorm: SpellRules = {
  spells: ["ice-storm"],
  held: { byCaster: true, turns: 1 },
  stays: { area: () => ({ shape: "cylinder", size: 20 }), rough: 2 },
}

/**
 * Freezing Sphere (L6): 60-ft Sphere CON save 10d6 (+1d6/slot) Cold half on pass.
 * Creatures swimming on water in the area are trapped in frozen ice (Restrained, Athletics escape vs caster DC).
 */
export const freezingSphere: SpellRules = {
  spells: ["freezing-sphere"],
  held: { placed: true, escape: { condition: "restrained", skill: "athletics" } },
  cast: (cast) => {
    if (!cast.floor?.water?.length) return
    for (const id of cast.targets) {
      const target = cast.find(id) as (Castee & { position?: Point }) | undefined
      if (!target || target.dead || !target.position) continue
      if (inWater(cast.floor.water, target.position)) {
        cast.give(target.id, "restrained", "minute")
        cast.facts.push(`${target.name} is trapped in the frozen water by ${cast.caster.name}'s Freezing Sphere.`)
      }
    }
  },
}

/** Fire Storm (L7): up to ten contiguous 10-ft Cubes dealing 7d10 Fire on a failed DEX save (half on success). */
export const fireStorm: SpellRules = {
  spells: ["fire-storm"],
  count: 20,
}

/**
 * Delayed Blast Fireball (L7): glowing bead grows +1d6 Fire at the end of each round (starting at 12d6 + 1d6/slot above 7).
 * Detonates in a 20-ft Sphere when triggered via `castAgain` or when Concentration ends (DEX save for half).
 */
export const delayedBlastFireball: SpellRules = {
  spells: ["delayed-blast-fireball"],
  savedAtCast: () => false,
  held: { byCaster: true, amount: (slot) => 12 + Math.max(0, slot - 7) },
  again: { takes: "action" },
  stays: { area: () => ({ shape: "sphere", size: 20 }) },
  round: (round, was) => {
    const effect = was.spellEffects?.find((e) => e.spell === "delayed-blast-fireball" && e.by === was.id)
    const spell = spellById.get("delayed-blast-fireball")
    if (!effect || !spell || !round.holds(spell, was.id)) return
    const now = round.find(was.id)
    if (!now) return
    const diceCount = Math.min(22, (effect.amount ?? 12) + 1)
    round.put(withSpellEffect(now, { ...effect, amount: diceCount }))
    round.tell(was.id, spell.name, `${was.name}'s Delayed Blast Fireball bead intensifies (${diceCount}d6 Fire).`)
  },
  usedAgain: (cast) => {
    const caster = cast.find(cast.caster.id)
    const effect = caster?.spellEffects?.find((e) => e.spell === "delayed-blast-fireball" && e.by === cast.caster.id)
    const diceCount = effect?.amount ?? 12 + Math.max(0, cast.slot - 7)
    const origin = effect?.at ?? cast.at
    const rolled = rollDamage([{ dice: `${diceCount}d6`, type: "fire" }], cast.roll)
    const caught = origin
      ? cast
          .everyone()
          .filter((c) => {
            if (c.dead) return false
            const pos = (c as Castee & { position?: Point }).position
            return !!pos && between(origin, pos) <= 20 + Math.max(0, spaceOf(sizeOf(c)) - 5) / 2 + 0.5
          })
          .map((c) => c.id)
      : cast.targets
    for (const id of caught) {
      const target = cast.find(id)
      if (!target || target.dead) continue
      const full = damageTaken(rolled, defensesOf(target))
      const thrown = cast.save(target, "dex", { damage: full - Math.floor(full / 2) })
      const dealt = cast.hurt(id, rolled, (taken) => damageOnSave(target, { ability: "dex", success: thrown.success, half: true }, taken).amount)
      cast.facts.push(
        `${target.name} ${thrown.success ? "SUCCEEDS on" : "FAILS"} the saving throw against ${cast.caster.name}'s Delayed Blast Fireball (${thrown.total} against DC ${thrown.dc}) and takes ${dealt?.amount ?? 0} fire damage. ${cast.standing(cast.find(id) ?? target, dealt?.fate)}`.trim()
      )
    }
    for (const updated of endConcentration(cast.everyone(), cast.caster.id).characters) cast.put(updated)
  },
}

const RAY_DAMAGE: Record<number, { name: string; type: DamageTypeId }> = {
  1: { name: "Red", type: "fire" },
  2: { name: "Orange", type: "acid" },
  3: { name: "Yellow", type: "lightning" },
  4: { name: "Green", type: "poison" },
  5: { name: "Blue", type: "cold" },
}

function rollRayNumber(roll: (sides: number) => number, noEight = false): number {
  for (let i = 0; i < 12; i++) {
    const d = roll(8)
    if (!noEight || d !== 8) return d
  }
  return 1
}

/**
 * Prismatic Spray (L7): 60-ft Cone. Each target makes a DEX save and is struck by 1d8 ray (8 = two rays, rerolling 8s):
 * 1-5: 12d6 Fire/Acid/Lightning/Poison/Cold (half on pass);
 * 6 Indigo: Restrained on fail + 3-save CON tally to end or Petrified;
 * 7 Violet: Blinded on fail + next-turn WIS save or banished to another plane.
 */
export const prismaticSpray: SpellRules = {
  spells: ["prismatic-spray"],
  savedAtCast: () => false,
  held: { placed: true },
  cast: (cast) => {
    for (const id of cast.targets) {
      const target = cast.find(id)
      if (!target || target.dead) continue
      const first = rollRayNumber(cast.roll, false)
      const rays = first === 8 ? [rollRayNumber(cast.roll, true), rollRayNumber(cast.roll, true)] : [first]
      const thrown = cast.save(target, "dex", { damage: 42 })
      for (const ray of rays) {
        const live = cast.find(id)
        if (!live || live.dead) break
        const dmg = RAY_DAMAGE[ray]
        if (dmg) {
          const rolled = rollDamage([{ dice: "12d6", type: dmg.type }], cast.roll)
          const dealt = cast.hurt(id, rolled, (taken) => damageOnSave(live, { ability: "dex", success: thrown.success, half: true }, taken).amount)
          cast.facts.push(
            `${live.name} is struck by the ${dmg.name} ray of Prismatic Spray (${thrown.success ? "saved" : "failed"}, ${thrown.total} vs DC ${thrown.dc}) for ${dealt?.amount ?? 0} ${dmg.type} damage. ${cast.standing(cast.find(id) ?? live, dealt?.fate)}`.trim()
          )
        } else if (ray === 6) {
          if (!thrown.success) {
            cast.give(id, "restrained", "lasting")
            const after = cast.find(id)
            if (after) cast.put(withSpellEffect(after, { spell: "prismatic-spray", by: cast.caster.id, choice: "indigo", tally: { passed: 0, failed: 0 } }))
            cast.facts.push(`${live.name} is struck by the Indigo ray and is Restrained (3 CON saves to end or Petrified).`)
          } else {
            cast.facts.push(`${live.name} avoids the Indigo ray of Prismatic Spray.`)
          }
        } else if (ray === 7) {
          if (!thrown.success) {
            cast.give(id, "blinded", "turn")
            const after = cast.find(id)
            if (after) cast.put(withSpellEffect(after, { spell: "prismatic-spray", by: cast.caster.id, choice: "violet", turns: 2 }))
            cast.facts.push(`${live.name} is struck by the Violet ray and is Blinded (WIS save next turn or banished to another plane).`)
          } else {
            cast.facts.push(`${live.name} avoids the Violet ray of Prismatic Spray.`)
          }
        }
      }
    }
  },
  round: (round, was) => {
    const effect = was.spellEffects?.find((e) => e.spell === "prismatic-spray")
    const spell = spellById.get("prismatic-spray")
    const caster = effect ? round.find(effect.by) : undefined
    const target = round.find(was.id)
    if (!effect || !spell || !caster || !target || target.dead) return
    if (effect.choice === "indigo") {
      const before = effect.tally ?? { passed: 0, failed: 0 }
      if (before.passed >= 3 || before.failed >= 3) return
      const thrown = round.save(target, "con", caster, spell, ["restrained", "petrified"])
      const tally = thrown.success ? { ...before, passed: before.passed + 1 } : { ...before, failed: before.failed + 1 }
      const now = round.find(was.id)
      if (!now) return
      if (tally.passed >= 3) {
        round.put(spellEnded(now, (id) => id === "prismatic-spray"))
        round.conditions.push({ target: was.id, condition: "restrained", ends: true })
        round.tell(was.id, spell.name, `${now.name} succeeds 3 times against Prismatic Spray's Indigo ray and is freed.`)
      } else if (tally.failed >= 3) {
        round.put(withSpellEffect(now, { ...effect, tally }))
        round.give(round.find(was.id) ?? now, "petrified", spell, caster, "lasting")
        round.tell(was.id, spell.name, `${now.name} fails 3 times against Prismatic Spray's Indigo ray and is Petrified.`)
      } else {
        round.put(withSpellEffect(now, { ...effect, tally }))
        round.tell(was.id, spell.name, `${round.verdict(now, thrown, spell, caster)} (${tally.passed} passes, ${tally.failed} fails).`)
      }
    } else if (effect.choice === "violet") {
      const thrown = round.save(target, "wis", caster, spell, ["blinded"])
      const now = round.find(was.id)
      if (!now) return
      if (thrown.success) {
        round.put(spellEnded(now, (id) => id === "prismatic-spray"))
        round.conditions.push({ target: was.id, condition: "blinded", ends: true })
        round.tell(was.id, spell.name, `${round.verdict(now, thrown, spell, caster)}; Blinded ends and they remain on this plane.`)
      } else {
        round.put({ ...spellEnded(now, (id) => id === "prismatic-spray"), fled: true })
        round.conditions.push({ target: was.id, condition: "blinded", ends: true })
        round.tell(was.id, spell.name, `${round.verdict(now, thrown, spell, caster)} and is transported to another plane of existence!`)
      }
    }
  },
}

/**
 * Earthquake (L8): 100-ft-radius circle of Difficult Terrain. On cast and at the end of each turn, grounded creatures
 * make a DEX save or fall Prone and lose Concentration.
 */
export const earthquake: SpellRules = {
  spells: ["earthquake"],
  held: { byCaster: true },
  savedAtCast: (save, again) => !again && !save.label && save.when === "initial",
  passes: (target) => (heightAt((target as Castee & { position?: Point }).position) > 0 ? `${target.name} is aloft and unaffected by Earthquake.` : undefined),
  failedSave: (cast, target) => {
    const now = cast.find(target.id)
    if (!now?.concentration) return
    const ended = endConcentration(cast.everyone(), now.id)
    for (const updated of ended.characters) cast.put(updated)
    if (ended.ended) cast.facts.push(`${now.name} loses Concentration on ${ended.ended} from the Earthquake.`)
  },
  stays: {
    area: () => ({ shape: "sphere", size: 100 }),
    rough: 2,
    when: ["end"],
    touches: ({ round, area, creature }) => {
      const target = round.find(creature.id)
      const caster = round.holds(area.spell, area.by)
      if (!target || !caster || target.dead || heightAt(target.position) > 0) return
      const thrown = round.save(target, "dex", caster, area.spell, ["prone"])
      round.tell(target.id, area.spell.name, `${round.verdict(target, thrown, area.spell, caster)}.`)
      if (!thrown.success) {
        round.give(target, "prone", area.spell, caster, "turn")
        if (round.find(target.id)?.concentration) {
          const ended = endConcentration(round.everyone(), target.id)
          round.replace(ended.characters)
          if (ended.ended) round.tell(target.id, area.spell.name, `${target.name} loses Concentration on ${ended.ended}.`)
        }
      }
    },
  },
}

/**
 * Tsunami (L8): 300x50 wall of water; 6d10 Bludgeoning STR save for half on cast. Each turn it moves 50 ft away and
 * deals 5d10 -> 4d10 -> 3d10 -> 2d10 -> 1d10 Bludgeoning on failed STR saves, ending after 6 rounds.
 */
export const tsunami: SpellRules = {
  spells: ["tsunami"],
  held: { byCaster: true, amount: () => 5 },
  stays: {
    wall: { length: 300, thickness: 50, across: "through" },
    drifts: 50,
    when: ["moved", "start"],
    oncePerTurn: true,
    touches: ({ round, area, creature }) => {
      const target = round.find(creature.id)
      const caster = round.holds(area.spell, area.by)
      const diceCount = area.effect.amount ?? 5
      if (!target || !caster || target.dead || diceCount <= 0) return
      const thrown = round.save(target, "str", caster, area.spell)
      if (thrown.success) {
        round.tell(target.id, area.spell.name, `${round.verdict(target, thrown, area.spell, caster)} and takes no damage from the Tsunami.`)
      } else {
        const lost = round.hurt(target.id, `${diceCount}d10`, "bludgeoning")
        round.tell(target.id, area.spell.name, `${round.verdict(target, thrown, area.spell, caster)} and takes ${lost} bludgeoning damage.${round.standing(target.id)}`)
      }
    },
  },
  round: (round, was) => {
    const effect = was.spellEffects?.find((e) => e.spell === "tsunami" && e.by === was.id)
    const spell = spellById.get("tsunami")
    if (!effect || !spell || !round.holds(spell, was.id)) return
    const nextDice = (effect.amount ?? 5) - 1
    const now = round.find(was.id)
    if (!now) return
    if (nextDice <= 0) {
      round.replace(endConcentration(round.everyone(), was.id).characters)
      round.tell(was.id, spell.name, `${was.name}'s Tsunami subsides and ends.`)
    } else {
      round.put(withSpellEffect(now, { ...effect, amount: nextDice }))
    }
  },
}

/**
 * Storm of Vengeance (L9): 300-ft-radius storm cloud.
 * Turn 1 (cast): CON save or 2d6 Thunder + Deafened;
 * Turn 2: 4d6 Acid; Turn 3: up to 6 lightning bolts (10d6 Lightning, DEX save half);
 * Turn 4: 2d6 Bludgeoning hail; Turns 5-10: 1d6 Cold + Difficult Terrain & Heavily Obscured.
 */
export const stormOfVengeance: SpellRules = {
  spells: ["storm-of-vengeance"],
  held: { byCaster: true, amount: () => 2 },
  stays: { area: () => ({ shape: "sphere", size: 300 }), rough: 2 },
  round: (round, was) => {
    const effect = was.spellEffects?.find((e) => e.spell === "storm-of-vengeance" && e.by === was.id)
    const spell = spellById.get("storm-of-vengeance")
    const caster = spell && effect ? round.holds(spell, was.id) : undefined
    if (!effect || !spell || !caster) return
    const turn = effect.amount ?? 2
    const area = floorAreas(round.everyone()).find((a) => a.spell.id === "storm-of-vengeance" && a.by === was.id)
    const under = round.everyone().filter((c) => {
      if (c.dead || c.id === caster.id) return false
      if (!area || !c.position) return true
      return inFloorArea(area, c.position, sizeOf(c))
    })
    if (turn === 2) {
      for (const target of under) {
        const lost = round.hurt(target.id, "4d6", "acid")
        round.tell(target.id, spell.name, `Acidic rain from ${caster.name}'s Storm of Vengeance deals ${target.name} ${lost} acid damage.${round.standing(target.id)}`)
      }
    } else if (turn === 3) {
      for (const target of under.slice(0, 6)) {
        const thrown = round.save(target, "dex", caster, spell)
        const lost = round.hurt(target.id, "10d6", "lightning", (taken) => damageOnSave(target, { ability: "dex", success: thrown.success, half: true }, taken).amount)
        round.tell(target.id, spell.name, `${round.verdict(target, thrown, spell, caster)} and takes ${lost} lightning damage.${round.standing(target.id)}`)
      }
    } else if (turn === 4) {
      for (const target of under) {
        const lost = round.hurt(target.id, "2d6", "bludgeoning")
        round.tell(target.id, spell.name, `Hail from ${caster.name}'s Storm of Vengeance deals ${target.name} ${lost} bludgeoning damage.${round.standing(target.id)}`)
      }
    } else if (turn >= 5 && turn <= 10) {
      for (const target of under) {
        const lost = round.hurt(target.id, "1d6", "cold")
        round.tell(target.id, spell.name, `Freezing rain from ${caster.name}'s Storm of Vengeance deals ${target.name} ${lost} cold damage.${round.standing(target.id)}`)
      }
    }
    const now = round.find(was.id)
    if (!now) return
    if (turn >= 10) {
      round.replace(endConcentration(round.everyone(), was.id).characters)
      round.tell(was.id, spell.name, `${caster.name}'s Storm of Vengeance ends.`)
    } else {
      round.put(withSpellEffect(now, { ...effect, amount: turn + 1 }))
    }
  },
}

export const toldDamageSpells: readonly SpellRules[] = [
  blight,
  iceStorm,
  freezingSphere,
  fireStorm,
  delayedBlastFireball,
  prismaticSpray,
  earthquake,
  tsunami,
  stormOfVengeance,
]
