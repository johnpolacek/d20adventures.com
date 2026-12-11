import type { ConditionId, DamageTypeId } from "@d20/srd"
import { isDead, isDown, isIncapacitated } from "../utils/turn-actors"
import { damageTaken, defensesOf, rollDamage } from "./attack"
import { checkBonus, resolveCheck } from "./check"
import { conditionName, hasCondition, withCondition, withoutCondition } from "./conditions"
import { afterHarm, type DeathRules, killed, withDamage } from "./death"
import { hitPointsOf, withHitPoints } from "./hit-points"
import { legendaryResistanceWords, withLegendaryResistanceSpent } from "./legendary-resistance"
import {
  addMaxHpReduction,
  closeInfernalWound,
  encodeRepeatSave,
  engulfedOf,
  infernalWoundOf,
  removeTurnEffects,
  repeatSaveEffectsOf,
  stage2EffectsOf,
  swallowedBy,
  swallowedOf,
  upsertTurnEffect,
} from "./monster-effects"
import { typesTaken } from "./monster-traits"
import { rescueWords, withRescueSpent } from "./save-rules"
import { type Castee, rollSave } from "./spells"
import type { TurnEffect } from "./turn-effect"

type MonsterRoundActor = Castee & { turnEffects?: readonly TurnEffect[]; dead?: true; fled?: true }

/**
 * Reduce a character's Hit Point maximum (Vampire Bite, Wight Life Drain, Succubus Draining Kiss, Death Dog, Otyugh).
 * Clamps current HP to the new maximum, and kills the character outright if their maximum drops to 0.
 */
export function applyMaxHpReduction<T extends MonsterRoundActor>(
  character: T,
  amount: number,
  options: { by: string; locked?: boolean; rules?: DeathRules }
): { character: T; died: boolean } {
  const drop = Math.max(0, Math.round(amount))
  if (drop === 0 || isDead(character)) return { character, died: false }
  const reduced = addMaxHpReduction(character, drop, options)
  const hp = hitPointsOf(reduced)
  if (!hp || hp.maximum <= 0) {
    return { character: killed(reduced, options.rules), died: true }
  }
  const clamped = hp.current > hp.maximum ? withHitPoints(reduced, hp.maximum) : reduced
  return { character: clamped, died: false }
}

/**
 * Close an Infernal Wound (Bearded Devil / Horned Devil) via an action Medicine check against the wound's DC.
 */
export function stanchInfernalWound<T extends MonsterRoundActor>(args: {
  characters: readonly T[]
  healerId: string
  targetId: string
  d20: () => number
}): { characters: T[]; success: boolean; fact?: string } {
  const healer = args.characters.find((c) => c.id === args.healerId)
  const target = args.characters.find((c) => c.id === args.targetId)
  const wound = target ? infernalWoundOf(target) : undefined
  if (!healer || !target || !wound) return { characters: [...args.characters], success: false }
  const bonus = checkBonus(healer, { kind: "skill", skill: "medicine" })
  const check = resolveCheck({ dice: [args.d20()], bonus, dc: wound.dc, mode: "normal" })
  if (!check.success) {
    return {
      characters: [...args.characters],
      success: false,
      fact: `${healer.name} tries to stanch ${target.name}'s infernal wound (${check.total} against DC ${wound.dc}) and fails.`,
    }
  }
  const closed = closeInfernalWound(target)
  return {
    characters: args.characters.map((c) => (c.id === target.id ? closed : c)),
    success: true,
    fact: `${healer.name} stanches ${target.name}'s infernal wound (${check.total} against DC ${wound.dc}), closing it.`,
  }
}

/**
 * Check regurgitation when a swallowed creature deals damage from inside a swallower
 * (Behir 30/DC 14, Purple Worm 30/DC 21, Remorhaz 30/DC 15, Kraken 50/DC 25, Tarrasque 60/DC 20).
 */
export function checkRegurgitation<T extends MonsterRoundActor>(args: {
  characters: readonly T[]
  swallowerId: string
  damageFromInside: number
  d20: () => number
  roll: (sides: number) => number
}): { characters: T[]; regurgitated: string[]; fact?: string } {
  const swallower = args.characters.find((c) => c.id === args.swallowerId)
  if (!swallower || isDead(swallower)) return { characters: [...args.characters], regurgitated: [] }
  const inside = swallowedBy(swallower.id, args.characters)
  if (!inside.length) return { characters: [...args.characters], regurgitated: [] }
  const sample = swallowedOf(inside[0])
  if (!sample || sample.regurgDmg <= 0 || args.damageFromInside < sample.regurgDmg) {
    return { characters: [...args.characters], regurgitated: [] }
  }
  const save = rollSave({
    target: swallower,
    ability: "con",
    dc: sample.regurgDc,
    d20: args.d20,
    roll: args.roll,
    characters: args.characters,
    magical: false,
  })
  if (save.success) {
    return {
      characters: [...args.characters],
      regurgitated: [],
      fact: `${swallower.name} succeeds on its DC ${sample.regurgDc} Constitution save (${save.total}) and keeps its swallowed prey down.`,
    }
  }
  const regurgitated: string[] = []
  const characters = args.characters.map((c) => {
    if (swallowedOf(c)?.by !== swallower.id) return c
    regurgitated.push(c.id)
    let freed = removeTurnEffects(c, (e) => e.id.startsWith("swallowed:"))
    freed = withoutCondition(withoutCondition(freed, "restrained").character, "blinded").character
    freed = withCondition(freed, { id: "prone", source: swallower.id }, { acted: !!freed.isComplete, present: args.characters }).character
    return freed
  })
  return {
    characters,
    regurgitated,
    fact: `${swallower.name} fails its DC ${sample.regurgDc} Constitution save (${save.total}) and regurgitates ${regurgitated.length} creature${regurgitated.length === 1 ? "" : "s"}, who land Prone.`,
  }
}

/**
 * Cloaker Attach & Animated Rug of Smothering 50/50 damage transfer:
 * When the attached/grappling monster takes damage, it takes half (rounded down) and its bound target takes the same half.
 */
export function applyDamageWithTransfer<T extends MonsterRoundActor>(args: {
  characters: readonly T[]
  targetId: string
  amount: number
  types?: readonly DamageTypeId[]
  rules?: DeathRules
}): { characters: T[]; targetDamage: number; transferredTo?: string; transferredDamage: number; fact?: string } {
  const holder = args.characters.find((c) => c.id === args.targetId)
  if (!holder || isDead(holder) || args.amount <= 0) {
    return { characters: [...args.characters], targetDamage: 0, transferredDamage: 0 }
  }
  const bound = args.characters.find((other) => other.id !== holder.id && !isDead(other) && other.turnEffects?.some((e) => e.id.startsWith("damage-transfer:") && e.by === holder.id))
  if (!bound) {
    const hurt = afterHarm(withDamage(holder, args.amount, { rules: args.rules, types: args.types }).character)
    return {
      characters: args.characters.map((c) => (c.id === holder.id ? hurt : c)),
      targetDamage: args.amount,
      transferredDamage: 0,
    }
  }
  const half = Math.floor(args.amount / 2)
  const hurtHolder = afterHarm(withDamage(holder, half, { rules: args.rules, types: args.types }).character)
  const hurtBound = afterHarm(withDamage(bound, half, { rules: args.rules, types: args.types }).character)
  const characters = args.characters.map((c) => (c.id === holder.id ? hurtHolder : c.id === bound.id ? hurtBound : c))
  return {
    characters,
    targetDamage: half,
    transferredTo: bound.id,
    transferredDamage: half,
    fact: `${holder.name} halves the ${args.amount} damage to ${half}, and ${bound.name} takes the same ${half} damage.`,
  }
}

/**
 * Long Rest cleanup for monster effects:
 * - Clears unlocked `hp-max-mod:` reductions and `immune-24h:` entries.
 * - For Otyugh Poisoned (`otyugh-poison:15:1d10`): rolls DC 15 CON save — failure reduces HP max by 1d10 (locked until Poisoned ends), success ends Poisoned and restores locked HP max.
 * - For Death Dog Poisoned (`death-dog-poison:12:1d10`): HP max remains locked while Poisoned.
 */
export function monsterEffectsOnLongRest<T extends MonsterRoundActor>(
  character: T,
  args: { d20?: () => number; roll?: (sides: number) => number; rules?: DeathRules } = {}
): { character: T; facts: string[] } {
  let now = removeTurnEffects(character, (e) => e.id.startsWith("hp-max-mod:") || e.id.startsWith("immune-24h:") || e.id.startsWith("infernal-wound:"))
  const facts: string[] = []
  const otyugh = now.turnEffects?.find((e) => e.id.startsWith("otyugh-poison:"))
  if (otyugh && hasCondition(now, "poisoned")) {
    const [, dcStr, dice] = otyugh.id.split(":")
    const dc = Number(dcStr ?? "15")
    const d20 = args.d20 ?? (() => 10)
    const roll = args.roll ?? (() => 5)
    const save = rollSave({ target: now, ability: "con", dc, d20, roll, characters: [now], against: ["poisoned"], magical: false })
    if (save.success) {
      now = withoutCondition(now, "poisoned").character
      now = removeTurnEffects(now, (e) => e.id.startsWith("otyugh-poison:") || e.id.startsWith("hp-max-mod-locked:"))
      facts.push(`${now.name} succeeds on the DC ${dc} Constitution save (${save.total}) and shakes off the Otyugh's poison.`)
    } else {
      const loss = rollDamage([{ dice: dice ?? "1d10", type: "poison" }], roll).total
      const res = applyMaxHpReduction(now, loss, { by: otyugh.by, locked: true, rules: args.rules })
      now = res.character
      facts.push(`${now.name} fails the DC ${dc} Constitution save (${save.total}) after the Long Rest and loses ${loss} maximum Hit Points.`)
    }
  } else if (!hasCondition(now, "poisoned")) {
    now = removeTurnEffects(now, (e) => e.id.startsWith("hp-max-mod-locked:") || e.id.startsWith("death-dog-poison:") || e.id.startsWith("otyugh-poison:"))
  }
  return { character: now, facts }
}

/**
 * Resolve all ongoing SRD 5.2.1 monster effects at round end (called from `spell-rounds.ts` `roundTurns`):
 * - Two-stage saves (Petrifying Gaze/Breath/Bite, Sleep Breath, Paralyzing Breath)
 * - Repeating saves + ongoing damage (Chuul, Doppelganger, Quasit, Vrock Spores, Pit Fiend Bite, Gold Dragon Weakening Breath, Harpy Luring Song, Sphinx Second Roar, Djinni Whirlwind)
 * - Infernal Wounds (Bearded Devil, Horned Devil)
 * - Swallowed creatures (Acid/Fire inside, Giant Frog 1-turn auto-disgorge, corpse release on swallower death)
 * - Engulfed / Whelmed / Vortexed / Smothered creatures (damage & release on holder death/incapacitation)
 */
export function monsterEffectsAtRoundEnd<T extends MonsterRoundActor>(args: {
  characters: readonly T[]
  d20: () => number
  roll: (sides: number) => number
  rules?: DeathRules
}): { characters: T[]; told: { character: string; spell: string; text: string }[] } {
  let characters = [...args.characters]
  const told: { character: string; spell: string; text: string }[] = []
  const find = (id: string) => characters.find((c) => c.id === id)
  const put = (after: T) => {
    characters = characters.map((c) => (c.id === after.id ? after : c))
  }

  for (const snapshot of args.characters) {
    let target = find(snapshot.id)
    if (!target || isDead(target)) continue

    // 1. Two-stage saves (Restrained -> Petrified; Incapacitated -> Unconscious / Paralyzed)
    for (const s2 of stage2EffectsOf(target)) {
      target = find(snapshot.id)!
      if (isDead(target)) break
      // Cockatrice/Gorgon/Basilisk/Medusa: only repeats if still bearing stage1Condition (Restrained/Incapacitated).
      const stillInStage1 = hasCondition(target, s2.stage1Condition)
      target = removeTurnEffects(target, (e) => e.id.startsWith(`stage2:${s2.ability}:${s2.dc}:${s2.finalCondition}:`) && e.by === s2.by)
      put(target)
      if (!stillInStage1) continue
      const save = rollSave({
        target,
        ability: s2.ability,
        dc: s2.dc,
        d20: args.d20,
        roll: args.roll,
        characters,
        against: [s2.finalCondition],
        stakes: { conditions: [s2.finalCondition] },
        magical: false,
      })
      if (save.legendary) {
        const spent = withLegendaryResistanceSpent(target)
        put(spent)
        target = spent
        told.push({ character: target.id, spell: "Monster Save", text: legendaryResistanceWords(target.name, spent) })
      }
      if (save.rescued) {
        const rescuer = find(save.rescued.by ?? target.id) ?? target
        put(withRescueSpent(rescuer, save.rescued))
        target = find(target.id)!
        told.push({ character: target.id, spell: "Monster Save", text: rescueWords(target.name, save.rescued, save) })
      }
      if (save.success) {
        target = withoutCondition(target, s2.stage1Condition).character
        put(target)
        told.push({
          character: target.id,
          spell: "Monster Save",
          text: `${target.name} SUCCEEDS on the repeat ${s2.ability.toUpperCase()} saving throw (${save.total} against DC ${s2.dc}), ending the ${conditionName(s2.stage1Condition)} condition.`,
        })
      } else {
        target = withoutCondition(target, s2.stage1Condition).character
        const span = s2.flags.includes("24H") ? "lasting" : s2.flags.includes("R") ? "minute" : "lasting"
        const given = withCondition(target, { id: s2.finalCondition, source: s2.by, span }, { acted: !!target.isComplete, present: characters })
        target = afterHarm(given.character)
        if (s2.flags.includes("D")) {
          target = upsertTurnEffect(target, { id: `break-on-damage:${s2.finalCondition}`, by: s2.by, turns: 2 })
        }
        if (s2.flags.includes("R")) {
          target = upsertTurnEffect(target, {
            id: encodeRepeatSave({ ability: s2.ability, dc: s2.dc, conditions: [s2.finalCondition], rounds: 10, damage: [], flags: "" }),
            by: s2.by,
            turns: 2,
          })
        }
        put(target)
        told.push({
          character: target.id,
          spell: "Monster Save",
          text: `${target.name} FAILS the second ${s2.ability.toUpperCase()} saving throw (${save.total} against DC ${s2.dc}) and is now ${conditionName(s2.finalCondition)}.`,
        })
      }
    }

    // 2. Repeating saves + ongoing damage (Vrock Spores, Pit Fiend Bite, Chuul, Doppelganger, Quasit, Gold Dragon Weakening, Harpy, Sphinx, Djinni Whirlwind)
    for (const rep of repeatSaveEffectsOf(find(snapshot.id)!)) {
      target = find(snapshot.id)!
      if (isDead(target)) break
      // Ongoing damage at start of turn while afflicted
      if (rep.damage.length) {
        const rolled = rollDamage(rep.damage, args.roll)
        const defenses = defensesOf(target)
        const amount = damageTaken(rolled, defenses)
        const struck = withDamage(target, amount, { rules: args.rules, types: typesTaken(rolled, defenses) })
        target = afterHarm(struck.character)
        put(target)
        told.push({
          character: target.id,
          spell: "Ongoing Monster Effect",
          text: `${target.name} takes ${amount} ${rep.damage.map((d) => d.type).join("/")} damage from the ongoing effect.`,
        })
        if (isDead(target)) continue
      }
      // Repeat save at end of turn
      const save = rollSave({
        target,
        ability: rep.ability,
        dc: rep.dc,
        d20: args.d20,
        roll: args.roll,
        characters,
        against: rep.conditions,
        stakes: { conditions: rep.conditions },
        magical: false,
      })
      const nextRounds = rep.rounds - 1
      if (save.success || nextRounds <= 0) {
        for (const c of rep.conditions) target = withoutCondition(target, c).character
        target = removeTurnEffects(target, (e) => e.id === rep.id && e.by === rep.by)
        if (rep.flags.includes("H")) target = removeTurnEffects(target, (e) => e.id === "no-healing-while-poisoned" && e.by === rep.by)
        if (rep.flags.includes("W")) target = removeTurnEffects(target, (e) => e.id.startsWith("weakening-breath:") && e.by === rep.by)
        put(target)
        told.push({
          character: target.id,
          spell: "Monster Save",
          text: save.success
            ? `${target.name} SUCCEEDS on the repeat ${rep.ability.toUpperCase()} saving throw (${save.total} against DC ${rep.dc}), ending the effect.`
            : `${target.name}'s ongoing monster effect expires after 1 minute.`,
        })
      } else {
        const updated = encodeRepeatSave({ ability: rep.ability, dc: rep.dc, conditions: rep.conditions, rounds: nextRounds, damage: rep.damage, flags: rep.flags })
        target = upsertTurnEffect(target, { id: updated, by: rep.by, turns: 2 }, (e) => e.id === rep.id && e.by === rep.by)
        put(target)
        told.push({
          character: target.id,
          spell: "Monster Save",
          text: `${target.name} FAILS the repeat ${rep.ability.toUpperCase()} saving throw (${save.total} against DC ${rep.dc}) and remains affected.`,
        })
      }
    }

    // 3. Infernal Wound (Bearded Devil / Horned Devil): start-of-turn HP loss, closes after 1 minute (10 rounds)
    const wound = infernalWoundOf(find(snapshot.id)!)
    if (wound) {
      target = find(snapshot.id)!
      if (!isDead(target)) {
        const loss = rollDamage([{ dice: wound.dice, type: "necrotic" }], args.roll).total
        // SRD: "loses X Hit Points" (untyped HP loss, not resisted)
        const struck = withDamage(target, loss, { rules: args.rules })
        target = afterHarm(struck.character)
        const left = wound.rounds - 1
        target =
          left <= 0
            ? closeInfernalWound(target)
            : upsertTurnEffect(target, { id: `infernal-wound:${wound.dice}:${wound.dc}:${left}`, by: wound.by, turns: 2 }, (e) => e.id.startsWith("infernal-wound:"))
        put(target)
        told.push({
          character: target.id,
          spell: "Infernal Wound",
          text: `${target.name} loses ${loss} Hit Points from its infernal wound${left <= 0 ? ", which then closes" : ""}.`,
        })
      }
    }

    // 4. Swallowed creatures
    const swal = swallowedOf(find(snapshot.id)!)
    if (swal) {
      target = find(snapshot.id)!
      const swallower = find(swal.by)
      if (!swallower || isDead(swallower)) {
        target = removeTurnEffects(target, (e) => e.id.startsWith("swallowed:"))
        target = withoutCondition(withoutCondition(target, "restrained").character, "blinded").character
        target = withCondition(target, { id: "prone" }, { acted: !!target.isComplete, present: characters }).character
        put(target)
        told.push({
          character: target.id,
          spell: "Swallow",
          text: `${target.name} is freed from ${swallower?.name ?? "its swallower"}'s corpse and exits Prone.`,
        })
      } else if (!isDead(target)) {
        if (swal.damage.length) {
          const rolled = rollDamage(swal.damage, args.roll)
          const defenses = defensesOf(target)
          const amount = damageTaken(rolled, defenses)
          const struck = withDamage(target, amount, { rules: args.rules, types: typesTaken(rolled, defenses) })
          target = afterHarm(struck.character)
          put(target)
          told.push({
            character: target.id,
            spell: "Swallow",
            text: `${target.name} takes ${amount} ${swal.damage.map((d) => d.type).join(" and ")} damage inside ${swallower.name}.`,
          })
        }
        // Giant Frog disgorges at end of next turn if the Acid damage didn't kill it
        if (swal.disgorgeAfterOne && !isDead(target)) {
          target = removeTurnEffects(target, (e) => e.id.startsWith("swallowed:"))
          target = withoutCondition(withoutCondition(target, "restrained").character, "blinded").character
          target = withCondition(target, { id: "prone", source: swallower.id }, { acted: !!target.isComplete, present: characters }).character
          put(target)
          told.push({
            character: target.id,
            spell: "Swallow",
            text: `${swallower.name} disgorges ${target.name}, who exits Prone.`,
          })
        }
      }
    }

    // 5. Engulfed / Whelmed / Vortexed creatures
    const eng = engulfedOf(find(snapshot.id)!)
    if (eng) {
      target = find(snapshot.id)!
      const holder = find(eng.by)
      if (!holder || isDead(holder) || isDown(holder) || isIncapacitated(holder)) {
        target = removeTurnEffects(target, (e) => e.id.startsWith("engulfed:"))
        target = withoutCondition(withoutCondition(withoutCondition(target, "restrained").character, "blinded").character, "grappled").character
        put(target)
        told.push({ character: target.id, spell: "Engulf", text: `${target.name} is freed from ${holder?.name ?? "its captor"}.` })
      } else if (!isDead(target) && eng.damage.length) {
        const rolled = rollDamage(eng.damage, args.roll)
        const defenses = defensesOf(target)
        const amount = damageTaken(rolled, defenses)
        const struck = withDamage(target, amount, { rules: args.rules, types: typesTaken(rolled, defenses) })
        target = afterHarm(struck.character)
        put(target)
        told.push({
          character: target.id,
          spell: "Engulf",
          text: `${target.name} takes ${amount} ${eng.damage.map((d) => d.type).join(" and ")} damage while engulfed by ${holder.name}.`,
        })
      }
    }

    // 6. Smothered by Animated Rug of Smothering
    const smother = find(snapshot.id)?.turnEffects?.find((e) => e.id.startsWith("smothered:"))
    if (smother) {
      target = find(snapshot.id)!
      const rug = find(smother.by)
      if (!rug || isDead(rug) || !hasCondition(target, "grappled")) {
        target = removeTurnEffects(target, (e) => e.id.startsWith("smothered:") || (e.id.startsWith("damage-transfer:") && e.by === smother.by))
        put(target)
      } else if (!isDead(target)) {
        const [, dice, type] = smother.id.split(":")
        const rolled = rollDamage([{ dice: dice ?? "2d6 + 3", type: (type ?? "bludgeoning") as DamageTypeId }], args.roll)
        const defenses = defensesOf(target)
        const amount = damageTaken(rolled, defenses)
        const struck = withDamage(target, amount, { rules: args.rules, types: typesTaken(rolled, defenses) })
        target = afterHarm(struck.character)
        put(target)
        told.push({
          character: target.id,
          spell: "Smother",
          text: `${target.name} takes ${amount} ${type ?? "bludgeoning"} damage while smothered by ${rug.name}.`,
        })
      }
    }

    // 7. Clean up Cloaker/Darkmantle transfer & attach effects if holder died or dropped
    for (const effect of find(snapshot.id)?.turnEffects ?? []) {
      if (!effect.id.startsWith("damage-transfer:") && !effect.id.startsWith("darkmantle-attach:")) continue
      const holder = find(effect.by)
      if (!holder || isDead(holder) || isDown(holder) || isIncapacitated(holder)) {
        target = find(snapshot.id)!
        target = removeTurnEffects(target, (e) => e.by === effect.by && (e.id.startsWith("damage-transfer:") || e.id.startsWith("darkmantle-attach:")))
        target = withoutCondition(target, "blinded").character
        put(target)
        told.push({ character: target.id, spell: "Released", text: `${holder?.name ?? "The creature"} is no longer attached to ${target.name}.` })
      }
    }
  }

  return { characters, told }
}
