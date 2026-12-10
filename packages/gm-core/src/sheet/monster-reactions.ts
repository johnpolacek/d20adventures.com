import type { DamageTypeId, Size } from "@d20/srd"
import { hasFled, isDead, isDown, isIncapacitated } from "../utils/turn-actors"
import { attacksOf, damageTaken, defensesOf, parseDice, rollDamage, type Target } from "./attack"
import { blockOf, ownBlockOf } from "./blocks"
import { checkBonus, type CheckResult, combineModes, resolveCheck } from "./check"
import { hasCondition, withCondition } from "./conditions"
import { type DeathRules, withDamage } from "./death"
import { withFeatureUsed } from "./feature-rules"
import { hitPointsOf } from "./hit-points"
import { answeredSave } from "./save-rules"
import { areEnemies, sameSide } from "./sides"
import { feetBetween, moveToward, placedOf, type Point, sizeOf, within } from "./space"
import { rollAdds, saveBonusFor, saveModesFor } from "./spell-effects"
import { combatStatsOf } from "./stat-block"
import type { TurnEffect } from "./turn-effect"

/**
 * All 24 SRD 5.2.1 monster stat-block reactions (Parry, Protective Magic, Riposte, Redirect Attack,
 * Protection, Whirlwind of Sand, Deflect Missile, Reflexive Antennae, Split, Ink Cloud, Unnerving Gaze,
 * Pursuit, Shriek, and Burst of Ingenuity).
 *
 * Pure rules module called by ./reactions during attacks, movement, checks/saves, and turn boundaries.
 */

export const MONSTER_REACTION_IDS = [
  "parry",
  "shield",
  "riposte",
  "redirect-attack",
  "protection",
  "whirlwind-of-sand",
  "deflect-missile",
  "reflexive-antennae",
  "split",
  "ink-cloud",
  "unnerving-gaze",
  "pursuit",
  "shriek",
  "burst-of-ingenuity",
] as const
export type MonsterReactionId = (typeof MONSTER_REACTION_IDS)[number]

export type MonsterReaction =
  | { id: "parry"; name: string; bonus: number }
  | { id: "shield"; name: string; uses?: number; left?: number }
  | { id: "riposte"; name: string; bonus: number; weapon: string }
  | { id: "redirect-attack"; name: string }
  | { id: "protection"; name: string; bonus: number }
  | { id: "whirlwind-of-sand"; name: string; bonus: number; teleportFeet: number }
  | { id: "deflect-missile"; name: string; dice: string; saveDc: number }
  | { id: "reflexive-antennae"; name: string; saveDc: number }
  | { id: "split"; name: string; minHp: number; damageTypes: DamageTypeId[] }
  | { id: "ink-cloud"; name: string; radiusFeet: number; trigger: "damaged" | "turn-end"; uses: number; left: number }
  | { id: "unnerving-gaze"; name: string; dc: number; rangeFeet: number }
  | { id: "pursuit"; name: string; rangeFeet: number; landWithinFeet: number }
  | { id: "shriek"; name: string; rangeFeet: number; audibleFeet: number }
  | { id: "burst-of-ingenuity"; name: string; bonus: number; rangeFeet: number; uses: number; left: number }

export type MonsterReactor = Target & {
  id: string
  name: string
  initiative?: number
  featureUses?: Record<string, number>
  turnEffects?: readonly TurnEffect[]
  position?: Point
  dead?: true
  fled?: true
}

export type MonsterReactionEvent = { by: string; id: MonsterReactionId; name: string; text: string }

const canMonsterReact = (c: MonsterReactor): boolean =>
  !isDown(c) &&
  !isDead(c) &&
  !hasFled(c) &&
  !isIncapacitated(c) &&
  !(c.turnEffects ?? []).some((e) => e.id === "reacted" || e.id === "addled")

const spendReaction = <T extends MonsterReactor>(c: T): T => ({
  ...c,
  turnEffects: [...(c.turnEffects ?? []).filter((e) => e.id !== "reacted"), { id: "reacted", by: c.id, turns: 1 }],
})

const withTurnMark = <T extends MonsterReactor>(c: T, id: string, by: string, turns: 1 | 2 = 1): T => ({
  ...c,
  turnEffects: [...(c.turnEffects ?? []).filter((e) => !(e.id === id && e.by === by)), { id, by, turns }],
})

/**
 * Parse every SRD 5.2.1 stat-block reaction a monster carries into its typed engine representation.
 * Covers all 24 / 24 reactions across the SRD 5.2.1 monster catalog.
 */
export function readMonsterReactions(character: {
  type?: string
  sheet?: unknown
  statBlock?: string
  featureUses?: Record<string, number>
}): MonsterReaction[] {
  const monster = character.type === "npc" && !character.sheet ? blockOf(character as Parameters<typeof blockOf>[0]) : undefined
  if (!monster?.reactions?.length) return []
  const out: MonsterReaction[] = []
  for (const reaction of monster.reactions) {
    const text = reaction.text.replace(/\s+/g, " ")
    const name = reaction.name
    if (name === "Parry") {
      const m = /adds (\d+) to its AC against that attack/.exec(text)
      if (m && attacksOf(character as Parameters<typeof attacksOf>[0]).some((a) => a.reach !== undefined)) {
        out.push({ id: "parry", name, bonus: Number(m[1]) })
      }
      continue
    }
    if (reaction.spellcasting?.spells?.some((s) => s.id === "shield")) {
      const count = reaction.uses?.count
      if (typeof count === "number") {
        out.push({ id: "shield", name, uses: count, left: Math.max(0, count - (character.featureUses?.[name] ?? 0)) })
      } else {
        out.push({ id: "shield", name })
      }
      continue
    }
    if (name === "Riposte") {
      const m = /adds (\d+) to its AC against that attack/.exec(text)
      const w = /makes one ([A-Za-z]+) attack/.exec(text)
      if (m) out.push({ id: "riposte", name, bonus: Number(m[1]), weapon: (w?.[1] ?? "rapier").toLowerCase() })
      continue
    }
    if (name === "Redirect Attack") {
      out.push({ id: "redirect-attack", name })
      continue
    }
    if (name === "Protection") {
      const m = /\+(\d+) bonus to AC/.exec(text)
      out.push({ id: "protection", name, bonus: m ? Number(m[1]) : 5 })
      continue
    }
    if (name === "Whirlwind of Sand") {
      const ac = /adds (\d+) to its AC/.exec(text)
      const tp = /teleports up to (\d+) feet/.exec(text)
      out.push({ id: "whirlwind-of-sand", name, bonus: ac ? Number(ac[1]) : 2, teleportFeet: tp ? Number(tp[1]) : 60 })
      continue
    }
    if (name === "Deflect Missile") {
      const dice = /\((\d+d\d+(?:\s*\+\s*\d+)?)\)/.exec(text)
      const dc = /DC (\d+)/.exec(text)
      out.push({ id: "deflect-missile", name, dice: dice ? dice[1] : "1d10 + 6", saveDc: dc ? Number(dc[1]) : 17 })
      continue
    }
    if (name === "Reflexive Antennae") {
      out.push({ id: "reflexive-antennae", name, saveDc: 11 })
      continue
    }
    if (name === "Split") {
      const hp = /(\d+)\+ Hit Points/.exec(text)
      out.push({ id: "split", name, minHp: hp ? Number(hp[1]) : 10, damageTypes: ["lightning", "slashing"] })
      continue
    }
    if (name === "Ink Cloud") {
      const cube = /(\d+)-foot Cube/.exec(text)
      const count = typeof reaction.uses?.count === "number" ? reaction.uses.count : 1
      const trigger: "damaged" | "turn-end" = /takes damage/i.test(text) ? "damaged" : "turn-end"
      out.push({
        id: "ink-cloud",
        name,
        radiusFeet: cube ? Number(cube[1]) : 10,
        trigger,
        uses: count,
        left: Math.max(0, count - (character.featureUses?.[name] ?? 0)),
      })
      continue
    }
    if (name === "Unnerving Gaze") {
      const dc = /DC (\d+)/.exec(text)
      const range = /within (\d+) feet/.exec(text)
      out.push({ id: "unnerving-gaze", name, dc: dc ? Number(dc[1]) : 15, rangeFeet: range ? Number(range[1]) : 30 })
      continue
    }
    if (name === "Pursuit") {
      const range = /within (\d+) feet of the/.exec(text)
      const land = /within (\d+) feet of the triggering/.exec(text)
      out.push({ id: "pursuit", name, rangeFeet: range ? Number(range[1]) : 120, landWithinFeet: land ? Number(land[1]) : 10 })
      continue
    }
    if (name === "Shriek") {
      const range = /within (\d+) feet/.exec(text)
      const audible = /audible within (\d+) feet/.exec(text)
      out.push({ id: "shriek", name, rangeFeet: range ? Number(range[1]) : 30, audibleFeet: audible ? Number(audible[1]) : 300 })
      continue
    }
    if (name === "Burst of Ingenuity") {
      const bonus = /adds (\d+) to the roll/.exec(text)
      const range = /within (\d+) feet/.exec(text)
      const count = typeof reaction.uses?.count === "number" ? reaction.uses.count : 2
      out.push({
        id: "burst-of-ingenuity",
        name,
        bonus: bonus ? Number(bonus[1]) : 2,
        rangeFeet: range ? Number(range[1]) : 30,
        uses: count,
        left: Math.max(0, count - (character.featureUses?.[name] ?? 0)),
      })
      continue
    }
  }
  return out
}

const SMALL_OR_MEDIUM: readonly Size[] = ["Small", "Medium"]

/**
 * Goblin Boss — Redirect Attack:
 * Before the attack roll lands, swap positions with a Small or Medium ally within 5 feet so the ally becomes the target.
 */
export function tryRedirectAttack<T extends MonsterReactor>(args: {
  characters: readonly T[]
  attackerId: string
  targetId: string
  ask: (to: string, matters: boolean, text: string) => boolean
}): { characters: T[]; targetId: string; reaction?: MonsterReactionEvent } {
  const target = args.characters.find((c) => c.id === args.targetId)
  if (!target || !canMonsterReact(target)) return { characters: [...args.characters], targetId: args.targetId }
  const rx = readMonsterReactions(target).find((r) => r.id === "redirect-attack")
  if (!rx) return { characters: [...args.characters], targetId: args.targetId }
  const targetPos = placedOf(target)
  const ally = args.characters.find((other) => {
    if (other.id === target.id || other.id === args.attackerId) return false
    if (!sameSide(other, target) || isDown(other) || isDead(other) || hasFled(other)) return false
    if (!SMALL_OR_MEDIUM.includes(sizeOf(other))) return false
    const allyPos = placedOf(other)
    if (targetPos && allyPos && !within(targetPos, allyPos, 5)) return false
    return true
  })
  if (!ally) return { characters: [...args.characters], targetId: args.targetId }
  const prompt = `${target.name} is attacked and can Redirect Attack, swapping places with ${ally.name}.`
  if (!args.ask(target.id, true, prompt)) return { characters: [...args.characters], targetId: args.targetId }
  const tPos = target.position ? { ...target.position } : undefined
  const aPos = ally.position ? { ...ally.position } : undefined
  const characters = args.characters.map((c) => {
    if (c.id === target.id) return spendReaction({ ...c, ...(aPos ? { position: aPos } : {}) })
    if (c.id === ally.id) return { ...c, ...(tPos ? { position: tPos } : {}) }
    return c
  })
  return {
    characters,
    targetId: ally.id,
    reaction: {
      by: target.id,
      id: "redirect-attack",
      name: rx.name,
      text: `${target.name} uses Redirect Attack, swapping places with ${ally.name} so ${ally.name} takes the attack instead.`,
    },
  }
}

/**
 * Shield Guardian — Protection:
 * When an ally within 5 feet is hit by an attack roll, grant +5 AC (including against the triggering attack) until the guardian's next turn.
 */
export function tryShieldGuardianProtection<T extends MonsterReactor>(args: {
  characters: readonly T[]
  targetId: string
  rollTotal: number
  armorClass: number
  natural20: boolean
  ask: (to: string, matters: boolean, text: string) => boolean
}): { characters: T[]; newArmorClass?: number; reaction?: MonsterReactionEvent } {
  const target = args.characters.find((c) => c.id === args.targetId)
  if (!target) return { characters: [...args.characters] }
  const targetPos = placedOf(target)
  const guardian = args.characters.find((other) => {
    if (other.id === target.id || !sameSide(other, target) || !canMonsterReact(other)) return false
    const rx = readMonsterReactions(other).find((r) => r.id === "protection")
    if (!rx) return false
    const gPos = placedOf(other)
    if (targetPos && gPos && !within(targetPos, gPos, 5)) return false
    return true
  })
  if (!guardian) return { characters: [...args.characters] }
  const rx = readMonsterReactions(guardian).find((r) => r.id === "protection")
  if (!rx || rx.id !== "protection") return { characters: [...args.characters] }
  const newArmorClass = args.armorClass + rx.bonus
  const matters = !args.natural20 && args.rollTotal < newArmorClass
  if (!args.ask(guardian.id, matters, `${target.name} is hit; ${guardian.name} can use Protection (+${rx.bonus} AC -> ${newArmorClass}).`)) {
    return { characters: [...args.characters] }
  }
  const characters = args.characters.map((c) => {
    if (c.id === guardian.id) return spendReaction(c)
    if (c.id === target.id) return withTurnMark(c, "protected-ac", guardian.id, 1)
    return c
  })
  return {
    characters,
    newArmorClass,
    reaction: {
      by: guardian.id,
      id: "protection",
      name: rx.name,
      text: `${guardian.name} uses Protection, raising ${target.name}'s Armor Class to ${newArmorClass} until ${guardian.name}'s next turn.`,
    },
  }
}

/**
 * Mummy Lord — Whirlwind of Sand:
 * When hit by an attack roll, +2 AC against that attack, teleports up to 60 feet away from attacker, and Blinds enemies within 5 feet of destination.
 */
export function tryWhirlwindOfSand<T extends MonsterReactor>(args: {
  characters: readonly T[]
  attackerId: string
  targetId: string
  rollTotal: number
  armorClass: number
  natural20: boolean
  ask: (to: string, matters: boolean, text: string) => boolean
}): { characters: T[]; newArmorClass?: number; reaction?: MonsterReactionEvent } {
  const target = args.characters.find((c) => c.id === args.targetId)
  if (!target || !canMonsterReact(target)) return { characters: [...args.characters] }
  const rx = readMonsterReactions(target).find((r) => r.id === "whirlwind-of-sand")
  if (!rx || rx.id !== "whirlwind-of-sand") return { characters: [...args.characters] }
  const newArmorClass = args.armorClass + rx.bonus
  const matters = !args.natural20 && args.rollTotal < newArmorClass
  if (!args.ask(target.id, true, `${target.name} can dissolve into a Whirlwind of Sand (+${rx.bonus} AC, teleport up to ${rx.teleportFeet} ft).`)) {
    return { characters: [...args.characters] }
  }
  const attacker = args.characters.find((c) => c.id === args.attackerId)
  let dest = target.position ? { ...target.position } : undefined
  if (dest && attacker?.position) {
    const dx = dest.x - attacker.position.x
    const dy = dest.y - attacker.position.y
    const dist = Math.hypot(dx, dy) || 1
    const step = Math.min(rx.teleportFeet, 30)
    dest = { x: Math.round((dest.x + (dx / dist) * step) * 100) / 100, y: Math.round((dest.y + (dy / dist) * step) * 100) / 100 }
  }
  const blindedNames: string[] = []
  const characters = args.characters.map((c) => {
    if (c.id === target.id) return spendReaction({ ...c, ...(dest ? { position: dest } : {}) })
    if (dest && c.position && areEnemies(target, c) && !isDown(c) && !isDead(c) && Math.hypot(c.position.x - dest.x, c.position.y - dest.y) <= 5) {
      const gave = withCondition(c, { id: "blinded", source: target.id, span: "turn" })
      if (gave.given) blindedNames.push(c.name)
      return gave.character
    }
    return c
  })
  const blindNote = blindedNames.length ? ` ${blindedNames.join(", ")} ${blindedNames.length === 1 ? "is" : "are"} Blinded by swirling sand.` : ""
  return {
    characters,
    newArmorClass,
    reaction: {
      by: target.id,
      id: "whirlwind-of-sand",
      name: rx.name,
      text: `${target.name} becomes a Whirlwind of Sand (Armor Class ${newArmorClass} against the attack${matters ? "" : ""}) and teleports away.${blindNote}`,
    },
  }
}

/**
 * Stone Giant — Deflect Missile:
 * When hit by a ranged attack dealing Bludgeoning, Piercing, or Slashing damage, reduces damage by 1d10 + 6;
 * if reduced to 0, redirects the force at the attacker (within 60 ft): DC 17 DEX save or 1d10 + 6 Force damage.
 */
export function tryDeflectMissile<T extends MonsterReactor>(args: {
  characters: readonly T[]
  attackerId: string
  targetId: string
  ranged: boolean
  taken: number
  types: readonly DamageTypeId[]
  roll: (sides: number) => number
  rules?: DeathRules
  ask: (to: string, matters: boolean, text: string) => boolean
}): {
  taken: number
  reduced: boolean
  characters: T[]
  reaction?: MonsterReactionEvent
} {
  const target = args.characters.find((c) => c.id === args.targetId)
  if (!args.ranged || !target || !canMonsterReact(target)) return { taken: args.taken, reduced: false, characters: [...args.characters] }
  if (!args.types.some((t) => t === "bludgeoning" || t === "piercing" || t === "slashing")) {
    return { taken: args.taken, reduced: false, characters: [...args.characters] }
  }
  const rx = readMonsterReactions(target).find((r) => r.id === "deflect-missile")
  if (!rx || rx.id !== "deflect-missile") return { taken: args.taken, reduced: false, characters: [...args.characters] }
  if (!args.ask(target.id, args.taken > 0, `${target.name} can Deflect Missile to reduce ${args.taken} damage by ${rx.dice}.`)) {
    return { taken: args.taken, reduced: false, characters: [...args.characters] }
  }
  const rolled = rollDamage([{ dice: rx.dice, type: "force" }], args.roll).total
  const remaining = Math.max(0, args.taken - rolled)
  let characters = args.characters.map((c) => (c.id === target.id ? spendReaction(c) : c))
  let redirectNote = ""
  if (remaining === 0) {
    const attacker = characters.find((c) => c.id === args.attackerId)
    const dist = attacker ? feetBetween(target, attacker) : undefined
    if (attacker && !isDead(attacker) && (dist === undefined || dist <= 60)) {
      const saveDef = { kind: "save" as const, ability: "dex" as const }
      const modes = saveModesFor(attacker, saveDef, [])
      const mode = combineModes(modes.map((m) => m.mode))
      const dice = mode === "normal" ? [args.roll(20)] : [args.roll(20), args.roll(20)]
      const bonus = checkBonus(attacker, saveDef) + saveBonusFor(attacker, saveDef)
      const save = answeredSave({
        character: attacker as Parameters<typeof answeredSave>[0]["character"],
        ability: "dex",
        result: resolveCheck({ dice, bonus, dc: rx.saveDc, mode, adds: rollAdds(attacker, "saving-throws", args.roll) }),
        stakes: { damage: 11 },
        d20: () => args.roll(20),
        present: characters as Parameters<typeof answeredSave>[0]["present"],
      }).result
      if (!save.success) {
        const forceRoll = rollDamage([{ dice: rx.dice, type: "force" }], args.roll)
        const dealt = damageTaken(forceRoll, defensesOf(attacker))
        const hurt = withDamage(attacker, dealt, { rules: args.rules, types: ["force"] })
        characters = characters.map((c) => (c.id === attacker.id ? hurt.character : c))
        redirectNote = ` It hurls the force back at ${attacker.name} (failed DC ${rx.saveDc} Dexterity save: ${save.total}) for ${dealt} Force damage.`
      } else {
        redirectNote = ` It hurls the force back at ${attacker.name}, who dodges (DC ${rx.saveDc} Dexterity save: ${save.total}).`
      }
    }
  }
  return {
    taken: remaining,
    reduced: true,
    characters,
    reaction: {
      by: target.id,
      id: "deflect-missile",
      name: rx.name,
      text: `${target.name} uses Deflect Missile, reducing the damage by ${rolled} (to ${remaining}).${redirectNote}`,
    },
  }
}

/**
 * Rust Monster — Reflexive Antennae:
 * When hit by an attack roll, uses Antennae: DC 11 DEX save or target's nonmagical metal weapon/armor corrodes (-1).
 */
export function tryReflexiveAntennae<T extends MonsterReactor>(args: {
  characters: readonly T[]
  attackerId: string
  targetId: string
  roll: (sides: number) => number
  ask: (to: string, matters: boolean, text: string) => boolean
}): { characters: T[]; reaction?: MonsterReactionEvent } {
  const target = args.characters.find((c) => c.id === args.targetId)
  const attacker = args.characters.find((c) => c.id === args.attackerId)
  if (!target || !attacker || !canMonsterReact(target)) return { characters: [...args.characters] }
  const rx = readMonsterReactions(target).find((r) => r.id === "reflexive-antennae")
  if (!rx || rx.id !== "reflexive-antennae") return { characters: [...args.characters] }
  if (!args.ask(target.id, true, `${target.name} is hit and can use Reflexive Antennae against ${attacker.name}.`)) {
    return { characters: [...args.characters] }
  }
  const saveDef = { kind: "save" as const, ability: "dex" as const }
  const modes = saveModesFor(attacker, saveDef, [])
  const mode = combineModes(modes.map((m) => m.mode))
  const dice = mode === "normal" ? [args.roll(20)] : [args.roll(20), args.roll(20)]
  const bonus = checkBonus(attacker, saveDef) + saveBonusFor(attacker, saveDef)
  const save = resolveCheck({ dice, bonus, dc: rx.saveDc, mode, adds: rollAdds(attacker, "saving-throws", args.roll) })
  const characters = args.characters.map((c) => {
    if (c.id === target.id) return spendReaction(c)
    if (c.id === attacker.id && !save.success) return withTurnMark(c, "corroded", target.id, 2)
    return c
  })
  return {
    characters,
    reaction: {
      by: target.id,
      id: "reflexive-antennae",
      name: rx.name,
      text: save.success
        ? `${target.name} lashes out with Reflexive Antennae, but ${attacker.name} pulls back in time (DC ${rx.saveDc} Dexterity save: ${save.total}).`
        : `${target.name} lashes out with Reflexive Antennae! ${attacker.name} fails the DC ${rx.saveDc} Dexterity save (${save.total}) and their nonmagical metal gear corrodes (-1 penalty).`,
    },
  }
}

/**
 * Black Pudding & Ochre Jelly — Split:
 * While Large or Medium with 10+ HP, when it becomes Bloodied or takes Lightning or Slashing damage,
 * splits into two new oozes one size smaller, each with half the current HP (rounded down) on the same Initiative.
 */
export function tryMonsterSplit<T extends MonsterReactor>(args: {
  characters: readonly T[]
  targetId: string
  beforeHp: number
  damageTypes: readonly DamageTypeId[]
  ask: (to: string, matters: boolean, text: string) => boolean
}): { characters: T[]; reaction?: MonsterReactionEvent } {
  const target = args.characters.find((c) => c.id === args.targetId)
  if (!target || !canMonsterReact(target)) return { characters: [...args.characters] }
  const rx = readMonsterReactions(target).find((r) => r.id === "split")
  if (!rx || rx.id !== "split") return { characters: [...args.characters] }
  const hpNow = hitPointsOf(target)
  const currentHp = hpNow?.current ?? target.hitPoints ?? 0
  const maxHp = hpNow?.maximum ?? currentHp
  if (currentHp < rx.minHp) return { characters: [...args.characters] }
  // Size check: original stat block is Large (Black Pudding / Ochre Jelly); a second split is Medium -> Small; Small cannot split.
  const splitDepth = (target.turnEffects ?? []).filter((e) => e.id === "split-size").length
  const baseSize = sizeOf(target)
  const canSplitSize = (baseSize === "Large" && splitDepth < 2) || (baseSize === "Medium" && splitDepth < 1)
  if (!canSplitSize) return { characters: [...args.characters] }
  const becameBloodied = args.beforeHp * 2 > maxHp && currentHp * 2 <= maxHp
  const triggeredByType = args.damageTypes.some((t) => rx.damageTypes.includes(t))
  if (!becameBloodied && !triggeredByType) return { characters: [...args.characters] }
  if (!args.ask(target.id, true, `${target.name} can Split into two smaller oozes (${Math.floor(currentHp / 2)} HP each).`)) {
    return { characters: [...args.characters] }
  }
  const halfHp = Math.floor(currentHp / 2)
  const nextPct = maxHp > 0 ? Math.max(1, Math.round((halfHp / maxHp) * 100)) : 50
  const splitIdx = args.characters.filter((c) => c.id.startsWith(`${target.id}-split`)).length + 1
  const sizeMark: TurnEffect = { id: "split-size", by: target.id, turns: 2 }
  const updatedOriginal: T = spendReaction({
    ...target,
    hitPoints: halfHp,
    healthPercent: nextPct,
    turnEffects: [...(target.turnEffects ?? []), sizeMark],
  })
  const siblingPos = target.position ? { x: target.position.x + 5, y: target.position.y } : undefined
  const sibling: T = {
    ...target,
    id: `${target.id}-split-${splitIdx}`,
    name: `${target.name} (Split)`,
    hitPoints: halfHp,
    healthPercent: nextPct,
    ...(siblingPos ? { position: siblingPos } : {}),
    turnEffects: [...(target.turnEffects ?? []).filter((e) => e.id !== "reacted"), sizeMark],
  }
  const characters = [...args.characters.map((c) => (c.id === target.id ? updatedOriginal : c)), sibling]
  return {
    characters,
    reaction: {
      by: target.id,
      id: "split",
      name: rx.name,
      text: `${target.name} Splits into two smaller oozes, each with ${halfHp} Hit Points!`,
    },
  }
}

/**
 * Giant Octopus (damaged underwater) & Octopus (enemy ends turn within 5 ft underwater) — Ink Cloud:
 * Spends 1/Long Rest use + Reaction, creates a Heavily Obscured ink cloud, and swims away up to its Swim Speed.
 */
export function tryInkCloud<T extends MonsterReactor>(args: {
  characters: readonly T[]
  monsterId: string
  trigger: "damaged" | "turn-end"
  threatId?: string
  underwater?: boolean
  ask: (to: string, matters: boolean, text: string) => boolean
}): { characters: T[]; reaction?: MonsterReactionEvent } {
  if (!args.underwater) return { characters: [...args.characters] }
  const monster = args.characters.find((c) => c.id === args.monsterId)
  if (!monster || !canMonsterReact(monster)) return { characters: [...args.characters] }
  const rx = readMonsterReactions(monster).find((r) => r.id === "ink-cloud")
  if (!rx || rx.id !== "ink-cloud" || rx.trigger !== args.trigger || rx.left < 1) return { characters: [...args.characters] }
  const threat = args.threatId ? args.characters.find((c) => c.id === args.threatId) : undefined
  if (args.trigger === "turn-end" && threat) {
    const dist = feetBetween(monster, threat)
    if (dist !== undefined && dist > 5) return { characters: [...args.characters] }
  }
  if (!args.ask(monster.id, true, `${monster.name} can release an Ink Cloud (${rx.radiusFeet}-ft Cube) and swim away.`)) {
    return { characters: [...args.characters] }
  }
  const swimSpeed = blockOf(monster)?.speed.swim ?? 30
  let dest = monster.position ? { ...monster.position } : undefined
  if (dest && threat?.position) {
    const dx = dest.x - threat.position.x
    const dy = dest.y - threat.position.y
    const dist = Math.hypot(dx, dy) || 1
    dest = { x: Math.round((dest.x + (dx / dist) * swimSpeed) * 100) / 100, y: Math.round((dest.y + (dy / dist) * swimSpeed) * 100) / 100 }
  }
  const spent = withFeatureUsed(spendReaction(monster), rx.name)
  const moved: T = withTurnMark({ ...spent, ...(dest ? { position: dest } : {}) }, "ink-cloud", monster.id, 2)
  const characters = args.characters.map((c) => (c.id === monster.id ? moved : c))
  return {
    characters,
    reaction: {
      by: monster.id,
      id: "ink-cloud",
      name: rx.name,
      text: `${monster.name} releases a ${rx.radiusFeet}-foot Heavily Obscured Ink Cloud and swims up to ${swimSpeed} feet away.`,
    },
  }
}

/**
 * Movement-triggered monster reactions:
 * - Nalfeshnee (Pursuit): teleports within 10 feet of a creature that ends its move within 120 feet.
 * - Shrieker Fungus (Shriek): emits a 300-foot shriek when a creature moves within 30 feet.
 */
export function monsterReactionsOnMove<T extends MonsterReactor>(args: {
  characters: readonly T[]
  moverId: string
  ask: (id: MonsterReactionId, to: string, from: string, matters: boolean, text: string) => boolean
}): { characters: T[]; reactions: MonsterReactionEvent[] } {
  let characters = [...args.characters]
  const reactions: MonsterReactionEvent[] = []
  const mover = characters.find((c) => c.id === args.moverId)
  if (!mover || isDown(mover) || isDead(mover)) return { characters, reactions }
  for (const other of [...characters]) {
    if (other.id === mover.id || !canMonsterReact(other)) continue
    const rxList = readMonsterReactions(other)
    const dist = feetBetween(other, mover)
    // Nalfeshnee — Pursuit
    const pursuit = rxList.find((r) => r.id === "pursuit")
    if (pursuit && pursuit.id === "pursuit" && areEnemies(other, mover) && (dist === undefined || (dist <= pursuit.rangeFeet && dist > pursuit.landWithinFeet))) {
      if (args.ask("pursuit", other.id, mover.id, true, `${mover.name} ends their move within ${pursuit.rangeFeet} ft; ${other.name} can use Pursuit to teleport beside them.`)) {
        const dest = other.position && mover.position ? moveToward(other.position, mover.position, Math.max(0, (dist ?? 15) - 5)).at : other.position
        characters = characters.map((c) => (c.id === other.id ? spendReaction({ ...c, ...(dest ? { position: dest } : {}) }) : c))
        reactions.push({
          by: other.id,
          id: "pursuit",
          name: pursuit.name,
          text: `${other.name} uses Pursuit and teleports right beside ${mover.name}!`,
        })
        continue
      }
    }
    // Shrieker Fungus — Shriek
    const shriek = rxList.find((r) => r.id === "shriek")
    if (shriek && shriek.id === "shriek" && (dist === undefined || dist <= shriek.rangeFeet)) {
      if (args.ask("shriek", other.id, mover.id, true, `${mover.name} moves within ${shriek.rangeFeet} ft of ${other.name}, triggering Shriek.`)) {
        characters = characters.map((c) => (c.id === other.id ? withTurnMark(spendReaction(c), "shrieking", other.id, 2) : c))
        reactions.push({
          by: other.id,
          id: "shriek",
          name: shriek.name,
          text: `${other.name} emits a piercing Shriek audible within ${shriek.audibleFeet} feet!`,
        })
      }
    }
  }
  return { characters, reactions }
}

/**
 * Turn-start monster reactions:
 * - Chain Devil (Unnerving Gaze): enemy starts turn within 30 ft -> DC 15 WIS save or Frightened until end of turn; success = immune 24h.
 */
export function monsterReactionsOnTurnStart<T extends MonsterReactor>(args: {
  characters: readonly T[]
  actorId: string
  d20: () => number
  roll: (sides: number) => number
  ask: (id: MonsterReactionId, to: string, from: string, matters: boolean, text: string) => boolean
}): { characters: T[]; reactions: MonsterReactionEvent[] } {
  let characters = [...args.characters]
  const reactions: MonsterReactionEvent[] = []
  const actor = characters.find((c) => c.id === args.actorId)
  if (!actor || isDown(actor) || isDead(actor)) return { characters, reactions }
  for (const other of [...characters]) {
    if (other.id === actor.id || !areEnemies(other, actor) || !canMonsterReact(other)) continue
    const gaze = readMonsterReactions(other).find((r) => r.id === "unnerving-gaze")
    if (!gaze || gaze.id !== "unnerving-gaze") continue
    const immuneKey = `gaze-immune:${other.id}`
    if ((actor.turnEffects ?? []).some((e) => e.id === immuneKey)) continue
    const dist = feetBetween(other, actor)
    if (dist !== undefined && dist > gaze.rangeFeet) continue
    if (!args.ask("unnerving-gaze", other.id, actor.id, true, `${actor.name} starts their turn within ${gaze.rangeFeet} ft of ${other.name} (Unnerving Gaze, DC ${gaze.dc} WIS).`)) {
      continue
    }
    const liveActor = characters.find((c) => c.id === actor.id) as T
    const saveDef = { kind: "save" as const, ability: "wis" as const }
    const modes = saveModesFor(liveActor, saveDef, ["frightened"])
    const mode = combineModes(modes.map((m) => m.mode))
    const dice = mode === "normal" ? [args.d20()] : [args.d20(), args.d20()]
    const bonus = checkBonus(liveActor, saveDef) + saveBonusFor(liveActor, saveDef)
    const save = answeredSave({
      character: liveActor as Parameters<typeof answeredSave>[0]["character"],
      ability: "wis",
      result: resolveCheck({ dice, bonus, dc: gaze.dc, mode, adds: rollAdds(liveActor, "saving-throws", args.roll) }),
      stakes: { conditions: ["frightened"] },
      d20: args.d20,
      present: characters as Parameters<typeof answeredSave>[0]["present"],
    }).result
    characters = characters.map((c) => {
      if (c.id === other.id) return spendReaction(c)
      if (c.id === actor.id) {
        if (save.success) return withTurnMark(c, immuneKey, other.id, 2)
        return withCondition(c, { id: "frightened", source: other.id, span: "turn" }).character
      }
      return c
    })
    reactions.push({
      by: other.id,
      id: "unnerving-gaze",
      name: gaze.name,
      text: save.success
        ? `${other.name} fixes ${actor.name} with an Unnerving Gaze, but ${actor.name} resists (DC ${gaze.dc} Wisdom save: ${save.total}) and is immune for 24 hours.`
        : `${other.name} fixes ${actor.name} with an Unnerving Gaze! ${actor.name} fails the DC ${gaze.dc} Wisdom save (${save.total}) and is Frightened until the end of their turn.`,
    })
  }
  return { characters, reactions }
}

/**
 * Turn-end monster reactions:
 * - Octopus (Ink Cloud): enemy ends its turn within 5 feet while underwater -> 5-ft Heavily Obscured ink cloud + swims away.
 */
export function monsterReactionsOnTurnEnd<T extends MonsterReactor>(args: {
  characters: readonly T[]
  actorId: string
  underwater?: boolean
  ask: (id: MonsterReactionId, to: string, from: string, matters: boolean, text: string) => boolean
}): { characters: T[]; reactions: MonsterReactionEvent[] } {
  let characters = [...args.characters]
  const reactions: MonsterReactionEvent[] = []
  if (!args.underwater) return { characters, reactions }
  const actor = characters.find((c) => c.id === args.actorId)
  if (!actor) return { characters, reactions }
  for (const other of [...characters]) {
    if (other.id === actor.id || !areEnemies(other, actor)) continue
    const inked = tryInkCloud({
      characters,
      monsterId: other.id,
      trigger: "turn-end",
      threatId: actor.id,
      underwater: args.underwater,
      ask: (to, matters, text) => args.ask("ink-cloud", to, actor.id, matters, text),
    })
    if (inked.reaction) {
      characters = inked.characters
      reactions.push(inked.reaction)
    }
  }
  return { characters, reactions }
}

/**
 * Sphinx of Wonder — Burst of Ingenuity (2/Long Rest):
 * When the sphinx or an ally within 30 feet makes an ability check or saving throw, adds +2 to the roll.
 */
export function tryBurstOfIngenuity<T extends MonsterReactor>(args: {
  characters: readonly T[]
  rollerId: string
  result: CheckResult
  ask: (to: string, matters: boolean, text: string) => boolean
}): { characters: T[]; result: CheckResult; reaction?: MonsterReactionEvent } {
  const roller = args.characters.find((c) => c.id === args.rollerId)
  if (!roller || args.result.success) return { characters: [...args.characters], result: args.result }
  const sphinx = args.characters.find((other) => {
    if (!sameSide(other, roller) || !canMonsterReact(other)) return false
    const rx = readMonsterReactions(other).find((r) => r.id === "burst-of-ingenuity")
    if (!rx || rx.id !== "burst-of-ingenuity" || rx.left < 1) return false
    const dist = other.id === roller.id ? 0 : feetBetween(other, roller)
    if (dist !== undefined && dist > rx.rangeFeet) return false
    return true
  })
  if (!sphinx) return { characters: [...args.characters], result: args.result }
  const rx = readMonsterReactions(sphinx).find((r) => r.id === "burst-of-ingenuity")
  if (!rx || rx.id !== "burst-of-ingenuity") return { characters: [...args.characters], result: args.result }
  const liftedTotal = args.result.total + rx.bonus
  const matters = liftedTotal >= args.result.dc
  if (!args.ask(sphinx.id, matters, `${roller.name} rolled ${args.result.total} against DC ${args.result.dc}; ${sphinx.name} can add +${rx.bonus} with Burst of Ingenuity.`)) {
    return { characters: [...args.characters], result: args.result }
  }
  const spent = withFeatureUsed(spendReaction(sphinx), rx.name)
  const characters = args.characters.map((c) => (c.id === sphinx.id ? spent : c))
  const nextResult: CheckResult = {
    ...args.result,
    total: liftedTotal,
    success: liftedTotal >= args.result.dc,
    adds: [...(args.result.adds ?? []), { from: rx.name, amount: rx.bonus }],
  }
  return {
    characters,
    result: nextResult,
    reaction: {
      by: sphinx.id,
      id: "burst-of-ingenuity",
      name: rx.name,
      text: `${sphinx.name} uses Burst of Ingenuity (+${rx.bonus}) for ${roller.name}: total ${liftedTotal} vs DC ${args.result.dc} (${nextResult.success ? "success" : "still short"}).`,
    },
  }
}

export { parseDice, hasCondition }
