import type { AbilityId, ConditionId, DamageTypeId } from "@d20/srd"
import { equipmentById } from "@d20/srd/equipment"
import { magicItemById } from "@d20/srd/magic-items"
import { damageTaken, defensesOf, parseDice, rollDamage, strike } from "./attack"
import { blockOf } from "./blocks"
import { checkBonus, combineModes, resolveCheck, type Roller } from "./check"
import { type BonusAction, type BonusActionRule, classKeepsCharges, type Featured, type FeatureUse } from "./class-rules"
import { withCondition, withoutCondition } from "./conditions"
import { withDamage, withHealing } from "./death"
import { deriveSheet } from "./derive"
import type { Harm } from "./harm"
import { hitPointsOf } from "./hit-points"
import {
  ACTIVATED_ITEM_SPECS,
  article,
  chargesData,
  chargesOf,
  type ItemCost,
  isDrunk,
  menuId,
  potionActionsOf,
  potionEffect,
  withEntry,
  withField,
  withOneUsed,
} from "./item-use"
import { isActive, itemName, itemOf, textLine } from "./items"
import type { Sheet } from "./sheet"
import { placedOf, within } from "./space"
import { saveModesFor, withSpellEffect } from "./spell-effects"

/**
 * Spending a magic item, by the SRD 5.2.1: a potion drunk or given as a Bonus Action, an item's charges and uses spent,
 * and what a rest gives back to them. What the hero holds and has spent is read by ./item-use, and kept on the item's
 * entry on the sheet.
 */

const POTION_NOTE =
  'A potion is drunk as a Bonus Action, by the character or by someone beside them they give it to: "bonusTarget" is that one\'s id, and is left out when the character drinks it themselves. Drinking or giving a potion is never a check.'

// One a potion is given to: the drinker, or one within 5 feet of them where both stand on a floor. Not the dead.
function drinkerOf(actor: Featured, characters: readonly Featured[], target: string | undefined): Featured | undefined {
  const other = characters.find((character) => character.id === (target ?? actor.id))
  if (!other || other.dead) return undefined
  const from = placedOf(actor as Parameters<typeof placedOf>[0])
  const at = placedOf(other as Parameters<typeof placedOf>[0])
  return !from || !at || other.id === actor.id || within(from, at, 5) ? other : undefined
}

const standingWords = (character: Featured) => {
  const now = hitPointsOf(character)
  return now ? `, now ${now.current} of ${now.maximum}` : ""
}

/**
 * Drink a potion, or give it to one beside the drinker: one of the entry is used up, and its effect falls on whoever
 * drinks it. A Potion of Healing heals its own dice and brings one at 0 hit points back up. A Potion of Poison deals
 * its damage, and its save is told. Any other is drunk and told from its text. One the hero does not have, or one given
 * to someone dead or out of reach, is not drunk.
 */
export function drinkPotion(args: { characters: Featured[]; actor: Featured; action: BonusAction; target?: string; roll: (sides: number) => number }): {
  characters: Featured[]
  use?: FeatureUse
} {
  const { characters, actor, action } = args
  const sheet = actor.sheet
  const index = (sheet?.items ?? []).findIndex((owned) => menuId(owned) === action.id && isDrunk(magicItemById.get(owned.id)))
  const drinker = drinkerOf(actor, characters, args.target)
  if (!sheet || index < 0 || !drinker) return { characters }
  const owned = (sheet.items ?? [])[index]
  const found = itemOf(owned)
  if (!found) return { characters }
  const name = itemName(owned)
  const giver: Featured = { ...actor, sheet: withOneUsed(sheet, index) }
  const self = drinker.id === actor.id
  let after: Featured = self ? giver : drinker
  const who = self ? `${actor.name} drinks ${article(name)} ${name}` : `${actor.name} gives ${drinker.name} ${article(name)} ${name}, and ${drinker.name} drinks it`
  const effect = potionEffect(owned)
  let harm: Harm[] | undefined
  let fact: string
  if (effect.kind === "healing") {
    const rolled = rollDamage([{ dice: effect.dice, type: "force" }], args.roll)
    const [part] = rolled.parts
    const before = hitPointsOf(after)?.current ?? 0
    after = withHealing(after, rolled.total)
    const gained = (hitPointsOf(after)?.current ?? before) - before
    harm = [{ target: drinker.id, kind: "healing", dice: part?.dice ?? [], sides: part?.sides, bonus: part?.bonus ?? 0, amount: gained }]
    fact = `${who} and regains ${gained} hit points${standingWords(after)}.`
  } else if (effect.kind === "poison") {
    const rolled = rollDamage([{ dice: effect.dice, type: effect.type }], args.roll)
    const [part] = rolled.parts
    const amount = damageTaken(rolled, defensesOf(after))
    after = withDamage(after, amount, { types: [effect.type] }).character
    harm = [{ target: drinker.id, kind: "damage", dice: part?.dice ?? [], sides: part?.sides, bonus: part?.bonus ?? 0, type: effect.type, amount }]
    // SRD 5.2.1 Potion of Poison: DC 13 Constitution saving throw or have the Poisoned condition for 1 hour.
    const modes = saveModesFor(after, { kind: "save", ability: "con" }, ["poisoned"]).map((source) => source.mode)
    const mode = modes.includes("advantage") === modes.includes("disadvantage") ? "normal" : modes.includes("advantage") ? "advantage" : "disadvantage"
    const dice = mode === "normal" ? [args.roll(20)] : [args.roll(20), args.roll(20)]
    const natural = mode === "normal" ? dice[0] : (mode === "advantage" ? Math.max : Math.min)(...dice)
    const bonus = checkBonus(after as Roller, { kind: "save", ability: "con" })
    const total = natural + bonus
    const saved = total >= effect.dc
    if (!saved) after = withCondition(after, { id: "poisoned", span: "lasting" }).character
    fact = `${who} and takes ${amount} ${effect.type} damage${standingWords(after)}. Constitution save ${total} vs DC ${effect.dc}: ${saved ? "succeeds" : "fails and becomes Poisoned for 1 hour"}.`
  } else if (effect.kind === "damage") {
    const rolled = rollDamage([{ dice: effect.dice, type: effect.type }], args.roll)
    const [part] = rolled.parts
    const amount = damageTaken(rolled, defensesOf(after))
    after = withDamage(after, amount, { types: [effect.type] }).character
    harm = [{ target: drinker.id, kind: "damage", dice: part?.dice ?? [], sides: part?.sides, bonus: part?.bonus ?? 0, type: effect.type, amount }]
    fact = `${who} and takes ${amount} ${effect.type} damage${standingWords(after)}. The game runs nothing more of it. Its text: "${textLine(found.item)}"`
  } else if (effect.kind === "cure") {
    const cleared: string[] = []
    for (const cond of effect.conditions) {
      const res = withoutCondition(after, cond)
      if (res.ended) {
        after = res.character
        cleared.push(cond)
      }
    }
    if (effect.clearsExhaustion) {
      let clearedAny = false
      for (let res = withoutCondition(after, "exhaustion"); res.ended; res = withoutCondition(after, "exhaustion")) {
        after = res.character
        clearedAny = true
      }
      if (clearedAny) cleared.push("exhaustion")
    }
    if (effect.maxHitDice) {
      after = withSpellEffect(after, { spell: "potion-of-vitality", by: after.id })
    }
    const curedText = cleared.length ? ` and ends ${cleared.join(", ")}` : " (no listed conditions were active)"
    const vitalityNote = effect.maxHitDice ? " For the next 24 hours, any Hit Point Die spent regains its maximum." : ""
    fact = effect.full ? `${who}${curedText}.${vitalityNote}` : `${who}${curedText}. Its text: "${textLine(found.item)}"`
  } else if (effect.kind === "heroism") {
    after = { ...after, tempHitPoints: Math.max(after.tempHitPoints ?? 0, effect.tempHp) }
    after = withSpellEffect(after, { spell: "bless", by: after.id })
    fact = `${who}, gaining ${effect.tempHp} Temporary Hit Points and the effect of Bless for 1 hour (no Concentration).`
  } else if (effect.kind === "invisibility") {
    after = withCondition(after, { id: "invisible", spell: "invisibility", span: "lasting" }).character
    fact = `${who} and becomes Invisible for 1 hour (ends early if they attack, deal damage, or cast a spell).`
  } else if (effect.kind === "invulnerability") {
    after = withSpellEffect(after, { spell: "potion-of-invulnerability", by: after.id, turns: 10 })
    fact = `${who} and gains Resistance to all damage for 1 minute.`
  } else if (effect.kind === "resistance") {
    if (effect.damageType) {
      after = withSpellEffect(after, { spell: "potion-of-resistance", by: after.id, choice: effect.damageType })
      fact = `${who} and gains Resistance to ${effect.damageType} damage for 1 hour.`
    } else {
      fact = `${who}. Its text: "${textLine(found.item)}"`
    }
  } else if (effect.kind === "speed") {
    after = withSpellEffect(after, { spell: "haste", by: after.id, turns: 10 })
    fact = `${who} and gains the effect of Haste for 1 minute (no Concentration, no lethargy).`
  } else if (effect.kind === "climbing") {
    after = withSpellEffect(after, { spell: "potion-of-climbing", by: after.id })
    fact = `${who} and gains a Climb Speed equal to their Speed for 1 hour.`
  } else if (effect.kind === "flying") {
    const walk = after.sheet ? deriveSheet(after.sheet).speed : 30
    after = withSpellEffect(after, { spell: "potion-of-flying", by: after.id, amount: walk })
    fact = `${who} and gains a Fly Speed of ${walk} feet for 1 hour.`
  } else if (effect.kind === "size") {
    after = withSpellEffect(after, { spell: "enlarge-reduce", by: after.id, choice: effect.mode })
    fact =
      effect.mode === "enlarge"
        ? `${who} and grows one size larger (Enlarge effect for 10 minutes, no Concentration).`
        : `${who} and shrinks one size smaller (Reduce effect for 1d4 hours, no Concentration).`
  } else if (effect.kind === "giant-strength") {
    const baseStr = after.sheet ? deriveSheet(after.sheet).abilityScores.str : 10
    if (effect.strength > baseStr) {
      after = withSpellEffect(after, { spell: "potion-of-giant-strength", by: after.id, amount: effect.strength })
      fact = `${who}, raising Strength to ${effect.strength} for 1 hour.`
    } else {
      fact = `${who}, but their Strength is already ${baseStr}, so the potion has no effect.`
    }
  } else if (effect.kind === "water-breathing") {
    after = withSpellEffect(after, { spell: "water-breathing", by: after.id })
    fact = `${who} and can breathe underwater for 24 hours.`
  } else if (effect.kind === "gaseous-form") {
    after = withSpellEffect(after, { spell: "gaseous-form", by: after.id })
    fact = `${who} and transforms into a misty cloud (Gaseous Form for 1 hour, no Concentration).`
  } else if (effect.kind === "mind-reading") {
    after = withSpellEffect(after, { spell: "detect-thoughts", by: after.id, amount: effect.saveDc })
    fact = `${who} and gains the effect of Detect Thoughts (save DC ${effect.saveDc}) for 10 minutes (no Concentration).`
  } else if (effect.kind === "clairvoyance") {
    after = withSpellEffect(after, { spell: "clairvoyance", by: after.id })
    fact = `${who} and gains the effect of Clairvoyance (no Concentration).`
  } else if (effect.kind === "love") {
    if (!self) {
      after = withCondition(after, { id: "charmed", source: actor.id, spell: "philter-of-love", span: "lasting" }).character
      fact = `${who} and becomes Charmed by ${actor.name} for 1 hour.`
    } else {
      after = withSpellEffect(after, { spell: "philter-of-love", by: after.id })
      fact = `${who}; the next creature they see within 10 minutes charms them for 1 hour.`
    }
  } else if (effect.kind === "animal-friendship") {
    after = withSpellEffect(after, { spell: "potion-of-animal-friendship", by: after.id, amount: effect.saveDc })
    fact = `${who} and can cast Animal Friendship at level ${effect.level} (save DC ${effect.saveDc}).`
  } else fact = `${who}. The game does not run it, so it changes no number. Its text: "${textLine(found.item)}"`
  const changed = self ? [after] : [after, giver]
  return {
    characters: characters.map((character) => changed.find((other) => other.id === character.id) ?? character),
    use: { feature: action.id, name, target: drinker.id, ...(harm ? { harm } : {}), fact },
  }
}

/** The rule of a potion on the read's menu, by its id there: drunk, or given to one beside the drinker. */
export function potionRule(character: { sheet?: Sheet }, id: string | undefined): BonusActionRule | undefined {
  const action = id ? potionActionsOf(character).find((entry) => entry.id === id) : undefined
  if (!action) return undefined
  return { id: action.id, feature: action.id, targeted: true, note: POTION_NOTE, use: drinkPotion }
}

/**
 * The sheet with an item's charges spent, by its place among the items. "If you expend the last charge, roll 1d20. On
 * a 1, the wand crumbles into ashes and is destroyed": where the data types it, the die is rolled with `roll` when the
 * last is spent, and an item destroyed or made plain is taken off the sheet. With no `roll` the die is not rolled. The
 * sheet after, and what happened in words. Spending more than are left is refused. A class feature may keep them by a
 * die rolled with `roll` (Use Magic Device).
 */
export function withChargesSpent(sheet: Sheet, index: number, charges: number, roll?: (sides: number) => number): { sheet: Sheet; facts: string[] } {
  const owned = sheet.items?.[index]
  const held = owned && chargesOf(owned)
  if (!owned || !held) throw new Error("The hero has no such item with charges.")
  if (charges > held.left) throw new Error(`${itemName(owned)} has ${held.left} charges left, fewer than ${charges}.`)
  if (charges < 1) return { sheet, facts: [] }
  // A class feature may keep the charges by a die (Use Magic Device's d6, on a 6).
  const kept = roll ? classKeepsCharges({ sheet }, roll) : undefined
  if (kept?.kept) return { sheet, facts: [kept.text] }
  const spent = withEntry(sheet, index, withField(owned, "spent", (owned.spent ?? 0) + charges))
  const last = chargesData(owned)?.lastCharge
  if (held.left > charges || !last || !roll) return { sheet: spent, facts: [] }
  const { sides } = parseDice(last.dice)
  const die = roll(sides)
  if (!Number.isInteger(die) || die < 1 || die > sides) throw new Error(`${die} is not a d${sides} roll.`)
  const outcome = last.outcomes.find((entry) => entry.on === die)
  const name = itemName(owned)
  if (!outcome) return { sheet: spent, facts: [`The last charge of the ${name} is spent. Its d${sides} rolls ${die}, and it holds.`] }
  // Staff of Power (20 -> regains 1d8 + 2 charges) and Staff of the Magi (20 -> regains 1d12 + 1 charges) recharge on a 20!
  const regainsMatch = /regains (\d+d\d+(?: \+ \d+)?) charges/i.exec(outcome.effect)
  if (regainsMatch) {
    const back = Math.min(held.max, rollDamage([{ dice: regainsMatch[1], type: "force" }], roll).total)
    const recharged = withEntry(sheet, index, withField(owned, "spent", Math.max(0, held.max - back)))
    return {
      sheet: recharged,
      facts: [`The last charge of the ${name} is spent. Its d${sides} rolls ${die}: ${outcome.effect} (${back} of ${held.max} charges restored).`],
    }
  }
  return { sheet: withEntry(sheet, index, undefined), facts: [`The last charge of the ${name} is spent. Its d${sides} rolls ${die}: ${outcome.effect}`] }
}

const DAWN = new Set(["dawn", "long-rest", "short-or-long-rest", "initiative-or-short-or-long-rest"])
const SHORT = new Set(["short-rest", "short-or-long-rest", "initiative-or-short-or-long-rest"])

/**
 * What a rest gives back to the items a hero owns. The engine keeps no clock, so a Long Rest stands for the dawn: each
 * item regains its charges as its data says ("regains 1d6 + 1 expended charges daily at dawn"), rolled with `roll`, up
 * to its maximum, and the uses that come back at dawn or on a rest come back. A Short Rest gives back only the uses
 * that come back on one. A use with no time to come back never does (the Chime of Opening's ten). The sheet after,
 * and what came back in words.
 */
export function itemsRested(sheet: Sheet, kind: "short" | "long", roll?: (sides: number) => number): { sheet: Sheet; facts: string[] } {
  const facts: string[] = []
  let after = sheet
  for (const [index, owned] of (sheet.items ?? []).entries()) {
    const found = itemOf(owned)
    if (!found) continue
    let entry = owned
    const name = itemName(owned)
    const regains = chargesData(owned)?.regains
    const held = chargesOf(owned)
    if (kind === "long" && regains && held && owned.spent) {
      let amount = owned.spent
      if (typeof regains.amount === "number") amount = regains.amount
      else if (regains.amount !== "all") {
        if (!roll) throw new Error("A Long Rest that gives back an item's charges needs a die to roll them.")
        amount = rollDamage([{ dice: regains.amount, type: "force" }], roll).total
      }
      const back = Math.min(owned.spent, amount)
      entry = withField(entry, "spent", owned.spent - back)
      if (back > 0) facts.push(`The ${name} regains ${back} expended ${back === 1 ? "charge" : "charges"}, now ${held.left + back} of ${held.max}.`)
    }
    const used = Object.entries(owned.used ?? {}).filter(([key]) => {
      if (kind === "long" && owned.id === "ring-of-x-ray-vision" && key === "xray") return false
      if (kind === "long" && owned.id === "robe-of-stars" && key === "stars") return false
      const recharge = (found.item.uses ?? []).find((use) => use.spell === key || use.label === key || (!use.spell && !use.label && key === owned.id))?.recharge
      return !recharge || !(kind === "long" ? DAWN : SHORT).has(recharge)
    })
    if (used.length < Object.keys(owned.used ?? {}).length) {
      entry = withField(entry, "used", Object.fromEntries(used))
      facts.push(`The ${name} has its uses back.`)
    }
    if (entry !== owned) after = withEntry(after, index, entry)
  }
  return { sheet: after, facts }
}

/** The sheet with a casting from an item paid for: its charges spent, with the last charge's roll where `roll` is given, its use, or a consumed Spell Scroll or potion. */
export function withItemCastSpent(sheet: Sheet, cost: ItemCost, roll?: (sides: number) => number): { sheet: Sheet; facts: string[] } {
  const owned = sheet.items?.[cost.index]
  if (!owned) return { sheet, facts: [] }
  if (cost.scroll) return { sheet: withOneUsed(sheet, cost.index), facts: [`The ${itemName(owned)} disintegrates as the spell is cast.`] }
  if (cost.consumable) return { sheet: withOneUsed(sheet, cost.index), facts: [`The ${itemName(owned)} is consumed as the spell is cast.`] }
  if (cost.use) return { sheet: withEntry(sheet, cost.index, withField(owned, "used", { ...owned.used, [cost.use]: (owned.used?.[cost.use] ?? 0) + 1 })), facts: [] }
  if (cost.charges < 1) return { sheet, facts: [] }
  return withChargesSpent(sheet, cost.index, cost.charges, roll)
}

export type ActivateItemArgs<T extends Featured = Featured> = {
  characters: readonly T[]
  actorId: string
  /** Index into `actor.sheet.items`, or match first active entry by `itemId`. */
  itemIndex?: number
  itemId?: string
  targetId?: string
  /** Multiple target ids for area-of-effect items (Javelin of Lightning, Mace of Terror, Necklace of Fireballs, etc.). */
  targetIds?: readonly string[]
  /** Equipment id of a weapon or ammunition (e.g. Oil of Sharpness). */
  weaponId?: string
  /** Mode for multi-mode items (e.g. "creature" | "ground" for Oil of Slipperiness). */
  mode?: string
  /** Charges to expend for variable-charge items. */
  charges?: number
  /** Point on the map for area effects (e.g. Oil of Slipperiness poured on ground). */
  at?: { x: number; y: number }
  roll: (sides: number) => number
  d20?: () => number
}

// Roll a saving throw for a creature against an activated magic item's DC.
export function rollItemSave(
  target: Featured,
  ability: AbilityId,
  dc: number,
  against: readonly ConditionId[],
  roll: (sides: number) => number,
  d20?: () => number
): { success: boolean; total: number; natural: number } {
  const die = d20 ?? (() => roll(20))
  const check = { kind: "save" as const, ability }
  const modes = saveModesFor(target, check, [...against]).map((m) => m.mode)
  const mode = combineModes(modes)
  const dice = mode === "normal" ? [die()] : [die(), die()]
  const bonus = checkBonus(target as Roller, check)
  const res = resolveCheck({ dice, bonus, dc, mode })
  return { success: res.success, total: res.total, natural: res.natural }
}

export type ActivateItemResult<T extends Featured = Featured> = {
  characters: T[]
  facts: string[]
  harm?: Harm[]
  problem?: string
}

/**
 * Activate a non-spell magic item (oils, activated boots/cloaks/rings/weapons/armor/wands/wondrous items).
 * Validates ownership, Attunement/worn state, and spends consumables, charges (including last-charge crumble),
 * or daily uses cleanly per SRD 5.2.1.
 */
export function activateItem<T extends Featured = Featured>(args: ActivateItemArgs<T>): ActivateItemResult<T> {
  const characters = [...args.characters]
  const actor = characters.find((c) => c.id === args.actorId)
  const sheet = actor?.sheet
  if (!actor || !sheet) return { characters, facts: [], problem: "The actor has no sheet." }
  const items = sheet.items ?? []
  const index = args.itemIndex ?? items.findIndex((owned) => owned.id === args.itemId && isActive(sheet, owned))
  const owned = items[index]
  const found = owned ? itemOf(owned) : undefined
  const spec = owned ? ACTIVATED_ITEM_SPECS[owned.id] : undefined
  if (!owned || !found || !spec) return { characters, facts: [], problem: "The hero has no such activatable item." }
  if (!isActive(sheet, owned)) return { characters, facts: [], problem: `${itemName(owned)} is not active (must be worn/wielded and attuned if required).` }

  const name = itemName(owned)
  const spendCost = (currentSheet: Sheet): { sheet: Sheet; facts: string[] } | { problem: string } => {
    if (spec.cost === "consumable") return { sheet: withOneUsed(currentSheet, index), facts: [] }
    if (spec.cost === "charges") {
      const need = args.charges ?? spec.charges ?? 1
      const held = chargesOf(owned)
      if (!held || held.left < need) return { problem: `${name} has ${held?.left ?? 0} charges left, fewer than ${need}.` }
      return withChargesSpent(currentSheet, index, need, args.roll)
    }
    if (spec.cost === "use") {
      const key = spec.useKey ?? found.item.uses?.[0]?.label ?? owned.id
      const useDef = found.item.uses?.find((u) => u.label === key || u.spell === key)
      const max = typeof useDef?.count === "number" ? useDef.count : 1
      const usedNow = owned.used?.[key] ?? 0
      if (usedNow >= max) return { problem: `${name} cannot be used again until it recharges.` }
      return { sheet: withEntry(currentSheet, index, withField(owned, "used", { ...owned.used, [key]: usedNow + 1 })), facts: [] }
    }
    return { sheet: currentSheet, facts: [] }
  }

  const target = characters.find((c) => c.id === (args.targetId ?? actor.id))

  if (owned.id === "oil-of-etherealness") {
    if (!target || target.dead) return { characters, facts: [], problem: "No living target to apply Oil of Etherealness to." }
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const nextActor: T = { ...actor, sheet: paid.sheet }
    const recipient = target.id === actor.id ? nextActor : target
    const updatedTarget = withSpellEffect(recipient, { spell: "etherealness", by: recipient.id, away: true })
    const changed = target.id === actor.id ? [updatedTarget] : [nextActor, updatedTarget]
    return {
      characters: characters.map((c) => changed.find((x) => x.id === c.id) ?? c),
      facts: [...paid.facts, `${actor.name} applies ${name} to ${target.name}; ${target.name} gains the effect of Etherealness for 1 hour.`],
    }
  }

  if (owned.id === "oil-of-sharpness") {
    const weaponId = args.weaponId ?? sheet.weapons?.[0]
    const eq = weaponId ? equipmentById.get(weaponId) : undefined
    if (!eq) return { characters, facts: [], problem: "Choose a Melee weapon or ammunition to coat with Oil of Sharpness." }
    const validWeapon =
      eq.kind === "weapon" && eq.attackType === "melee" && (eq.damage.type === "slashing" || eq.damage.type === "piercing") && (sheet.weapons ?? []).includes(eq.id)
    const validAmmo = eq.kind === "ammunition"
    if (!validWeapon && !validAmmo) {
      return { characters, facts: [], problem: "Oil of Sharpness coats only a nonmagical Melee weapon dealing Slashing or Piercing damage, or 20 pieces of ammunition." }
    }
    if (validWeapon && items.some((entry) => entry.base === eq.id && entry.id !== "oil-of-sharpness")) {
      return { characters, facts: [], problem: `${eq.name} is already magical, so Oil of Sharpness has no effect.` }
    }
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const upgraded = validWeapon
      ? ({ id: "weapon-1-2-or-3", variant: "+3", base: eq.id } as const)
      : ({ id: "ammunition-1-2-or-3", variant: "+3", base: eq.id, count: 20 } as const)
    const nextSheet: Sheet = { ...paid.sheet, items: [...(paid.sheet.items ?? []), upgraded] }
    const nextActor: T = { ...actor, sheet: nextSheet }
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [
        ...paid.facts,
        validWeapon
          ? `${actor.name} coats their ${eq.name} with ${name}, turning it into a ${eq.name} +3.`
          : `${actor.name} coats 20 ${eq.name} with ${name}, turning them into +3 Ammunition.`,
      ],
    }
  }

  if (owned.id === "oil-of-slipperiness") {
    const mode = args.mode ?? "creature"
    if (mode === "ground") {
      const paid = spendCost(sheet)
      if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
      const nextActor: T = withSpellEffect({ ...actor, sheet: paid.sheet }, { spell: "grease", by: actor.id, ...(args.at ? { at: args.at } : {}) })
      return {
        characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
        facts: [...paid.facts, `${actor.name} pours ${name} on the ground, duplicating Grease in a 10-foot square for 8 hours.`],
      }
    }
    if (!target || target.dead) return { characters, facts: [], problem: "No living target to apply Oil of Slipperiness to." }
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const nextActor: T = { ...actor, sheet: paid.sheet }
    const recipient = target.id === actor.id ? nextActor : target
    const updatedTarget = withSpellEffect(recipient, { spell: "freedom-of-movement", by: recipient.id })
    const changed = target.id === actor.id ? [updatedTarget] : [nextActor, updatedTarget]
    return {
      characters: characters.map((c) => changed.find((x) => x.id === c.id) ?? c),
      facts: [...paid.facts, `${actor.name} applies ${name} to ${target.name}; ${target.name} gains the effect of Freedom of Movement for 8 hours.`],
    }
  }

  if (owned.id === "periapt-of-health") {
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const rolled = rollDamage([{ dice: "2d4 + 2", type: "force" }], args.roll)
    const [part] = rolled.parts
    const before = hitPointsOf(actor)?.current ?? 0
    const healed = withHealing({ ...actor, sheet: paid.sheet }, rolled.total)
    const gained = (hitPointsOf(healed)?.current ?? before) - before
    return {
      characters: characters.map((c) => (c.id === actor.id ? healed : c)),
      harm: [{ target: actor.id, kind: "healing", dice: part?.dice ?? [], sides: part?.sides, bonus: part?.bonus ?? 0, amount: gained }],
      facts: [...paid.facts, `${actor.name} uses ${name} and regains ${gained} hit points${standingWords(healed)}.`],
    }
  }

  if (owned.id === "ring-of-mind-shielding") {
    const hidden = actor.spellEffects?.some((e) => e.spell === "item:ring-of-mind-shielding:invisible")
    const nextActor: T = hidden
      ? ({ ...actor, spellEffects: (actor.spellEffects ?? []).filter((e) => e.spell !== "item:ring-of-mind-shielding:invisible") } as T)
      : withSpellEffect(actor, { spell: "item:ring-of-mind-shielding:invisible", by: actor.id })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [`${actor.name} uses ${name}, making the ring ${hidden ? "perceptible again" : "imperceptible"}.`],
    }
  }

  if (owned.id === "flame-tongue") {
    const lit = actor.spellEffects?.some((e) => e.spell === "item:flame-tongue:ablaze")
    const nextActor: T = lit
      ? ({ ...actor, spellEffects: (actor.spellEffects ?? []).filter((e) => e.spell !== "item:flame-tongue:ablaze") } as T)
      : withSpellEffect(actor, { spell: "item:flame-tongue:ablaze", by: actor.id })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [`${actor.name} speaks the command word for ${name}, ${lit ? "extinguishing its flames" : "engulfing the weapon in flames (+2d6 Fire damage, 40 ft Bright Light)"}.`],
    }
  }

  if (owned.id === "sun-blade") {
    const off = actor.spellEffects?.some((e) => e.spell === "item:sun-blade:off")
    const nextActor: T = off
      ? ({ ...actor, spellEffects: (actor.spellEffects ?? []).filter((e) => e.spell !== "item:sun-blade:off") } as T)
      : withSpellEffect(actor, { spell: "item:sun-blade:off", by: actor.id })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [`${actor.name} ${off ? "ignites" : "dismisses"} the radiant blade of ${name}.`],
    }
  }

  if (owned.id === "frost-brand") {
    if (actor.spellEffects?.some((e) => e.spell === "item:frost-brand:extinguished")) {
      return { characters, facts: [], problem: `${name} cannot extinguish flames again for 1 hour.` }
    }
    const nextActor: T = withSpellEffect(actor, { spell: "item:frost-brand:extinguished", by: actor.id })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [`${actor.name} draws ${name} and extinguishes all nonmagical flames within 30 feet.`],
    }
  }

  if (owned.id === "dagger-of-venom") {
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const nextActor: T = withSpellEffect({ ...actor, sheet: paid.sheet }, { spell: "item:dagger-of-venom:coated", by: actor.id, turns: 10 })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [...paid.facts, `${actor.name} coats ${name} with thick black poison (1 minute or until next hit, DC 15 Con save or 2d10 Poison + Poisoned).`],
    }
  }

  if (owned.id === "defender") {
    const shift = Math.max(0, Math.min(3, Number(args.mode ?? "3")))
    if (!Number.isInteger(shift)) return { characters, facts: [], problem: "Defender shift must be 0, 1, 2, or 3." }
    const prevTurns = ((actor as { turnEffects?: readonly { id: string; by: string; turns: number }[] }).turnEffects ?? []).filter((e) => !e.id.startsWith("ac-mod:"))
    const nextTurnEffects = shift > 0 ? [...prevTurns, { id: `ac-mod:+${shift}`, by: actor.id, turns: 1 }] : prevTurns
    let nextActor: T = { ...actor, ...(nextTurnEffects.length ? { turnEffects: nextTurnEffects } : {}) } as T
    nextActor =
      shift > 0
        ? withSpellEffect(nextActor, { spell: "item:defender:ac", by: actor.id, amount: shift, turns: 1 })
        : ({ ...nextActor, spellEffects: (nextActor.spellEffects ?? []).filter((e) => e.spell !== "item:defender:ac") } as T)
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [`${actor.name} shifts +${shift} from ${name} to Armor Class until the start of their next turn (weapon bonus +${3 - shift}).`],
    }
  }

  if (owned.id === "oathbow") {
    if (!target || target.dead || target.id === actor.id) return { characters, facts: [], problem: "Choose a living enemy to swear as your Oathbow sworn enemy." }
    const nextActor: T = withSpellEffect(actor, { spell: "item:oathbow:sworn", by: actor.id, choice: target.id })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [`${actor.name} names ${target.name} as their sworn enemy with ${name} (Advantage, ignore cover, +3d6 Piercing).`],
    }
  }

  if (owned.id === "javelin-of-lightning") {
    const targetIds = args.targetIds?.length ? args.targetIds : args.targetId ? [args.targetId] : []
    const targets = targetIds.map((id) => characters.find((c) => c.id === id)).filter((c): c is T => !!c && !c.dead && c.id !== actor.id)
    if (!targets.length) return { characters, facts: [], problem: "Choose at least one target in the 5-foot Line for Javelin of Lightning." }
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const rolled = rollDamage([{ dice: "4d6", type: "lightning" }], args.roll)
    const [part] = rolled.parts
    const updated = new Map<string, T>([[actor.id, { ...actor, sheet: paid.sheet }]])
    const harm: Harm[] = []
    const facts = [...paid.facts]
    for (const t of targets) {
      const save = rollItemSave(t, "dex", 13, [], args.roll, args.d20)
      const raw = save.success ? Math.floor(rolled.total / 2) : rolled.total
      const taken = damageTaken({ parts: [{ type: "lightning", dice: part?.dice ?? [], bonus: 0, total: raw }], total: raw }, defensesOf(t))
      const afterT = withDamage(t, taken, { types: ["lightning"] }).character
      updated.set(t.id, afterT)
      harm.push({ target: t.id, kind: "damage", dice: part?.dice ?? [], sides: 6, bonus: 0, type: "lightning", amount: taken })
      facts.push(`${t.name} ${save.success ? "succeeds" : "fails"} DC 13 Dexterity save (${save.total}) against ${name} and takes ${taken} Lightning damage.`)
    }
    return { characters: characters.map((c) => updated.get(c.id) ?? c), harm, facts }
  }

  if (owned.id === "mace-of-terror") {
    const targetIds = args.targetIds?.length ? args.targetIds : args.targetId ? [args.targetId] : []
    const targets = targetIds.map((id) => characters.find((c) => c.id === id)).filter((c): c is T => !!c && !c.dead && c.id !== actor.id)
    if (!targets.length) return { characters, facts: [], problem: "Choose at least one target within 30 feet for Mace of Terror." }
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const updated = new Map<string, T>([[actor.id, { ...actor, sheet: paid.sheet }]])
    const facts = [...paid.facts]
    for (const t of targets) {
      const save = rollItemSave(t, "wis", 15, ["frightened"], args.roll, args.d20)
      if (!save.success) {
        const afterT = withCondition(t, { id: "frightened", source: actor.id, span: "lasting" }).character
        updated.set(t.id, afterT)
        facts.push(`${t.name} fails DC 15 Wisdom save (${save.total}) and is Frightened for 1 minute.`)
      } else {
        facts.push(`${t.name} succeeds DC 15 Wisdom save (${save.total}) against ${name}.`)
      }
    }
    return { characters: characters.map((c) => updated.get(c.id) ?? c), facts }
  }

  if (owned.id === "scimitar-of-speed") {
    if (!target || target.dead || target.id === actor.id) return { characters, facts: [], problem: "Choose a living target for Scimitar of Speed's Bonus Action attack." }
    const die = (args.d20 ?? (() => args.roll(20)))()
    const hit = strike({ attacker: actor, target: target as Parameters<typeof strike>[0]["target"], weapon: owned.base ?? "scimitar", dice: [die], roll: args.roll })
    return {
      characters: characters.map((c) => (c.id === target.id ? (hit.target as T) : c)),
      facts: [`${actor.name} makes a Bonus Action attack with ${name} against ${target.name}: ${hit.roll.hit ? `hits for ${hit.taken} damage` : "misses"}.`],
    }
  }

  if (owned.id === "quarterstaff-of-the-acrobat") {
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const prevTurns = (actor as { turnEffects?: readonly { id: string; by: string; turns: number }[] }).turnEffects ?? []
    const nextActor: T = { ...actor, sheet: paid.sheet, turnEffects: [...prevTurns, { id: "ac-mod:+5", by: actor.id, turns: 1 }] } as T
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [...paid.facts, `${actor.name} twirls ${name} (Attack Deflection), gaining +5 to Armor Class against the triggering attack.`],
    }
  }

  if (owned.id === "thunderous-greatclub") {
    const mode = args.mode ?? "clap"
    const targetIds = args.targetIds?.length ? args.targetIds : args.targetId ? [args.targetId] : []
    const targets = targetIds.map((id) => characters.find((c) => c.id === id)).filter((c): c is T => !!c && !c.dead && c.id !== actor.id)
    if (!targets.length) return { characters, facts: [], problem: `Choose at least one target for ${name} (${mode}).` }
    let nextSheet = sheet
    const facts: string[] = []
    if (mode === "earthquake") {
      const key = "Earthquake"
      if ((owned.used?.[key] ?? 0) >= 1) return { characters, facts: [], problem: `${name}'s Earthquake cannot be used again until the next dawn.` }
      nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, [key]: 1 }))
    }
    const dc = mode === "earthquake" ? 20 : 15
    const ability: AbilityId = mode === "earthquake" ? "dex" : "str"
    const updated = new Map<string, T>([[actor.id, { ...actor, sheet: nextSheet }]])
    for (const t of targets) {
      const save = rollItemSave(t, ability, dc, ["prone"], args.roll, args.d20)
      if (!save.success) {
        const afterT = withCondition(t, { id: "prone" }).character
        updated.set(t.id, afterT)
        facts.push(`${t.name} fails DC ${dc} ${ability.toUpperCase()} save (${save.total}) against ${name} (${mode}) and falls Prone.`)
      } else {
        facts.push(`${t.name} succeeds DC ${dc} ${ability.toUpperCase()} save (${save.total}) against ${name} (${mode}).`)
      }
    }
    return { characters: characters.map((c) => updated.get(c.id) ?? c), facts }
  }

  if (owned.id === "dancing-sword") {
    if (!target || target.dead || target.id === actor.id) return { characters, facts: [], problem: "Choose a living target for Dancing Sword." }
    const existing = actor.spellEffects?.find((e) => e.spell === "item:dancing-sword:hovering")
    const leftBefore = existing?.amount ?? 4
    const die = (args.d20 ?? (() => args.roll(20)))()
    const hit = strike({ attacker: actor, target: target as Parameters<typeof strike>[0]["target"], weapon: owned.base ?? "longsword", dice: [die], roll: args.roll })
    const leftAfter = leftBefore - 1
    const nextActor: T =
      leftAfter > 0
        ? withSpellEffect(actor, { spell: "item:dancing-sword:hovering", by: actor.id, amount: leftAfter })
        : ({ ...actor, spellEffects: (actor.spellEffects ?? []).filter((e) => e.spell !== "item:dancing-sword:hovering") } as T)
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c.id === target.id ? (hit.target as T) : c)),
      facts: [
        `${actor.name}'s hovering ${name} attacks ${target.name}: ${hit.roll.hit ? `hits for ${hit.taken} damage` : "misses"}. ${leftAfter > 0 ? `${leftAfter} attacks remain before it returns.` : "After its fourth attack, it flies back to hand."}`,
      ],
    }
  }

  if (owned.id === "trident-of-fish-command") {
    if (!target || target.dead || target.id === actor.id) return { characters, facts: [], problem: "Choose a Beast with a Swim Speed for Trident of Fish Command." }
    const block = target.type === "npc" ? blockOf(target as Roller) : undefined
    if (!block || block.type.toLowerCase() !== "beast" || !block.speed?.swim) {
      return { characters, facts: [], problem: `${target.name} is not a Beast with a Swim Speed.` }
    }
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const save = rollItemSave(target, "wis", 15, ["charmed"], args.roll, args.d20)
    const afterTarget = save.success ? target : withCondition(target, { id: "charmed", source: actor.id, spell: "dominate-beast", span: "lasting" }).character
    const nextActor: T = { ...actor, sheet: paid.sheet }
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c.id === target.id ? afterTarget : c)),
      facts: [
        ...paid.facts,
        `${actor.name} casts Dominate Beast (DC 15) from ${name} on ${target.name}: ${save.success ? `succeeds (${save.total})` : `fails (${save.total}) and is Charmed`}.`,
      ],
    }
  }

  if (owned.id === "energy-bow") {
    const mode = args.mode ?? "restraint"
    if (!target || target.dead) return { characters, facts: [], problem: `Choose a target for ${name} (${mode}).` }
    if (mode === "transport") {
      const dest = args.at ?? placedOf(actor as Parameters<typeof placedOf>[0])
      const moved: T = dest ? ({ ...target, position: dest } as T) : target
      return {
        characters: characters.map((c) => (c.id === target.id ? moved : c)),
        facts: [`${actor.name} fires an Arrow of Transport from ${name}, teleporting ${target.name} within 10 feet.`],
      }
    }
    const save = rollItemSave(target, "str", 15, ["restrained"], args.roll, args.d20)
    const afterTarget = save.success ? target : withCondition(target, { id: "restrained", source: actor.id, span: "lasting" }).character
    return {
      characters: characters.map((c) => (c.id === target.id ? afterTarget : c)),
      facts: [`${actor.name} fires an Arrow of Restraint from ${name} at ${target.name}: ${save.success ? `succeeds DC 15 Str save (${save.total})` : `fails DC 15 Str save (${save.total}) and is Restrained for 1 minute`}.`],
    }
  }

  if (owned.id === "hammer-of-thunderbolts") {
    const targetIds = args.targetIds?.length ? args.targetIds : args.targetId ? [args.targetId] : []
    const targets = targetIds.map((id) => characters.find((c) => c.id === id)).filter((c): c is T => !!c && !c.dead && c.id !== actor.id)
    if (!targets.length) return { characters, facts: [], problem: "Choose at least one target for Hammer of Thunderbolts' thunderclap." }
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const updated = new Map<string, T>([[actor.id, { ...actor, sheet: paid.sheet }]])
    const facts = [...paid.facts]
    for (const t of targets) {
      const save = rollItemSave(t, "con", 17, ["stunned"], args.roll, args.d20)
      if (!save.success) {
        updated.set(t.id, withCondition(t, { id: "stunned", span: "turn" }).character)
        facts.push(`${t.name} fails DC 17 Constitution save (${save.total}) against ${name}'s thunderclap and is Stunned until the end of ${actor.name}'s next turn.`)
      } else {
        facts.push(`${t.name} succeeds DC 17 Constitution save (${save.total}) against ${name}'s thunderclap.`)
      }
    }
    return { characters: characters.map((c) => updated.get(c.id) ?? c), facts }
  }

  if (owned.id === "luck-blade") {
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const reroll = (args.d20 ?? (() => args.roll(20)))()
    const nextActor: T = { ...actor, sheet: paid.sheet }
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [...paid.facts, `${actor.name} calls on ${name}'s Luck and rerolls the failed D20 Test: rolls ${reroll}.`],
    }
  }

  if (owned.id === "animated-shield") {
    const active = actor.spellEffects?.some((e) => e.spell === "item:animated-shield:active")
    const prevTurns = ((actor as { turnEffects?: readonly { id: string; by: string; turns: number }[] }).turnEffects ?? []).filter((e) => e.id !== "ac-mod:+2")
    if (active) {
      const nextActor: T = {
        ...actor,
        spellEffects: (actor.spellEffects ?? []).filter((e) => e.spell !== "item:animated-shield:active"),
        ...(prevTurns.length ? { turnEffects: prevTurns } : {}),
      } as T
      return {
        characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
        facts: [`${actor.name} ends ${name}'s animation, catching the Shield.`],
      }
    }
    const nextActor: T = withSpellEffect(
      { ...actor, ...(!sheet.shield ? { turnEffects: [...prevTurns, { id: "ac-mod:+2", by: actor.id, turns: 10 }] } : {}) } as T,
      { spell: "item:animated-shield:active", by: actor.id, turns: 10 }
    )
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [`${actor.name} animates ${name}; it hovers in their space for 1 minute, granting Shield protection hands-free.`],
    }
  }

  if (owned.id === "armor-of-invulnerability") {
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const nextActor: T = withSpellEffect({ ...actor, sheet: paid.sheet }, { spell: "item:armor-of-invulnerability", by: actor.id })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [...paid.facts, `${actor.name} activates ${name}'s Metal Shell, gaining Immunity to Bludgeoning, Piercing, and Slashing damage for 10 minutes.`],
    }
  }

  if (owned.id === "arrow-catching-shield") {
    return {
      characters,
      facts: [`${actor.name} raises ${name} as a Reaction to become the target of the ranged attack aimed within 5 feet.`],
    }
  }

  if (owned.id === "dragon-scale-mail") {
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const nextActor: T = { ...actor, sheet: paid.sheet }
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [...paid.facts, `${actor.name} focuses their senses through ${name}, discerning the distance and direction to the closest dragon of that type within 30 miles.`],
    }
  }

  if (owned.id === "dwarven-plate") {
    return {
      characters,
      facts: [`${actor.name} braces in ${name} as a Reaction, reducing forced movement along the ground by up to 10 feet.`],
    }
  }

  if (owned.id === "glamoured-studded-leather") {
    const disguised = actor.spellEffects?.some((e) => e.spell === "item:glamoured-studded-leather:disguised")
    const nextActor: T = disguised
      ? ({ ...actor, spellEffects: (actor.spellEffects ?? []).filter((e) => e.spell !== "item:glamoured-studded-leather:disguised") } as T)
      : withSpellEffect(actor, { spell: "item:glamoured-studded-leather:disguised", by: actor.id, ...(args.mode ? { choice: args.mode } : {}) })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [`${actor.name} reshapes the illusory appearance of ${name}${args.mode ? ` to look like ${args.mode}` : ""}.`],
    }
  }

  if (owned.id === "plate-armor-of-etherealness") {
    const active = actor.spellEffects?.some((e) => e.spell === "etherealness" && e.away)
    if (active) {
      const nextActor: T = { ...actor, spellEffects: (actor.spellEffects ?? []).filter((e) => e.spell !== "etherealness") } as T
      return {
        characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
        facts: [`${actor.name} repeats the command word on ${name}, ending Etherealness and returning to the Material Plane.`],
      }
    }
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const nextActor: T = withSpellEffect({ ...actor, sheet: paid.sheet }, { spell: "etherealness", by: actor.id, away: true })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [...paid.facts, `${actor.name} activates ${name} and steps into the Border Ethereal (Etherealness).`],
    }
  }

  if (owned.id === "shield-of-the-cavalier") {
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const nextActor: T = withSpellEffect({ ...actor, sheet: paid.sheet }, { spell: "item:shield-of-the-cavalier:field", by: actor.id, turns: 10 })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [...paid.facts, `${actor.name} raises ${name}'s Protective Field as a Reaction (5-ft immobile Emanation blocking the triggering attack/AoE, Concentration up to 1 minute).`],
    }
  }

  if (owned.id === "wand-of-paralysis") {
    if (!target || target.dead || target.id === actor.id) return { characters, facts: [], problem: "Choose a living target within 60 feet for Wand of Paralysis." }
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const save = rollItemSave(target, "con", 15, ["paralyzed"], args.roll, args.d20)
    const afterTarget = save.success ? target : withCondition(target, { id: "paralyzed", span: "minute" }).character
    const nextActor: T = { ...actor, sheet: paid.sheet }
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c.id === target.id ? afterTarget : c)),
      facts: [
        ...paid.facts,
        `${actor.name} fires a blue ray from ${name} at ${target.name}: ${save.success ? `succeeds DC 15 Con save (${save.total})` : `fails DC 15 Con save (${save.total}) and is Paralyzed for 1 minute`}.`,
      ],
    }
  }

  if (owned.id === "wand-of-enemy-detection") {
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const nextActor: T = withSpellEffect({ ...actor, sheet: paid.sheet }, { spell: "item:wand-of-enemy-detection:active", by: actor.id, turns: 10 })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [...paid.facts, `${actor.name} activates ${name}, sensing the direction of the nearest Hostile creature within 60 feet for 1 minute.`],
    }
  }

  if (owned.id === "wand-of-secrets") {
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const nextActor: T = { ...actor, sheet: paid.sheet }
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [...paid.facts, `${actor.name} activates ${name}, pulsing toward the nearest secret door or trap within 60 feet.`],
    }
  }

  if (owned.id === "wand-of-magic-detection") {
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const nextActor: T = withSpellEffect({ ...actor, sheet: paid.sheet }, { spell: "detect-magic", by: actor.id })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [...paid.facts, `${actor.name} expends 1 charge from ${name} to cast Detect Magic.`],
    }
  }

  if (owned.id === "wand-of-fear") {
    const mode = args.mode ?? "command"
    const costCharges = mode === "fear" ? 3 : 1
    const targetIds = args.targetIds?.length ? args.targetIds : args.targetId ? [args.targetId] : []
    const targets = targetIds.map((id) => characters.find((c) => c.id === id)).filter((c): c is T => !!c && !c.dead && c.id !== actor.id)
    if (!targets.length) return { characters, facts: [], problem: `Choose at least one target for ${name} (${mode}).` }
    const held = chargesOf(owned)
    if (!held || held.left < costCharges) return { characters, facts: [], problem: `${name} has ${held?.left ?? 0} charges left, fewer than ${costCharges}.` }
    const paid = withChargesSpent(sheet, index, costCharges, args.roll)
    const updated = new Map<string, T>([[actor.id, { ...actor, sheet: paid.sheet }]])
    const facts = [...paid.facts]
    for (const t of targets) {
      const save = rollItemSave(t, "wis", 15, mode === "fear" ? ["frightened"] : [], args.roll, args.d20)
      if (!save.success) {
        if (mode === "fear") updated.set(t.id, withCondition(t, { id: "frightened", source: actor.id, span: "minute" }).character)
        else updated.set(t.id, withCondition(t, { id: "prone" }).character)
        facts.push(`${t.name} fails DC 15 Wisdom save (${save.total}) against ${name} (${mode === "fear" ? "Frightened for 1 minute" : "Command: flee/grovel"}).`)
      } else {
        facts.push(`${t.name} succeeds DC 15 Wisdom save (${save.total}) against ${name} (${mode}).`)
      }
    }
    return { characters: characters.map((c) => updated.get(c.id) ?? c), facts }
  }

  if (owned.id === "wand-of-wonder") {
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const d100 = args.roll(100)
    const row = found.item.tables?.[0]?.rows.find((r) => r.roll && d100 >= r.roll.min && d100 <= r.roll.max)
    const effectText = row?.cells[0] ?? `Roll ${d100}`
    let nextActor: T = { ...actor, sheet: paid.sheet }
    const updated = new Map<string, T>([[actor.id, nextActor]])
    const harm: Harm[] = []
    if (d100 >= 69 && d100 <= 72) {
      nextActor = withSpellEffect(nextActor, { spell: "enlarge-reduce", by: actor.id, choice: "reduce", turns: 10 })
      updated.set(actor.id, nextActor)
    } else if (d100 >= 83 && d100 <= 87) {
      nextActor = withCondition(nextActor, { id: "invisible", spell: "invisibility", span: "lasting" }).character
      updated.set(actor.id, nextActor)
    } else if (d100 >= 50 && d100 <= 53 && target && !target.dead) {
      // Fireball (8d6 Fire, DC 15 Dex half)
      const fb = rollDamage([{ dice: "8d6", type: "fire" }], args.roll)
      const save = rollItemSave(target, "dex", 15, [], args.roll, args.d20)
      const raw = save.success ? Math.floor(fb.total / 2) : fb.total
      const taken = damageTaken({ parts: [{ type: "fire", dice: fb.parts[0]?.dice ?? [], bonus: 0, total: raw }], total: raw }, defensesOf(target))
      updated.set(target.id, withDamage(target, taken, { types: ["fire"] }).character)
      harm.push({ target: target.id, kind: "damage", dice: fb.parts[0]?.dice ?? [], sides: 6, bonus: 0, type: "fire", amount: taken })
    } else if (d100 >= 54 && d100 <= 58 && target && !target.dead) {
      // Lightning Bolt (8d6 Lightning, DC 15 Dex half)
      const lb = rollDamage([{ dice: "8d6", type: "lightning" }], args.roll)
      const save = rollItemSave(target, "dex", 15, [], args.roll, args.d20)
      const raw = save.success ? Math.floor(lb.total / 2) : lb.total
      const taken = damageTaken({ parts: [{ type: "lightning", dice: lb.parts[0]?.dice ?? [], bonus: 0, total: raw }], total: raw }, defensesOf(target))
      updated.set(target.id, withDamage(target, taken, { types: ["lightning"] }).character)
      harm.push({ target: target.id, kind: "damage", dice: lb.parts[0]?.dice ?? [], sides: 6, bonus: 0, type: "lightning", amount: taken })
    }
    return {
      characters: characters.map((c) => updated.get(c.id) ?? c),
      ...(harm.length ? { harm } : {}),
      facts: [...paid.facts, `${actor.name} activates ${name} (d100 = ${d100}): ${effectText}`],
    }
  }

  if (owned.id === "staff-of-striking") {
    if (!target || target.dead || target.id === actor.id) return { characters, facts: [], problem: "Choose a living target hit by Staff of Striking." }
    const count = Math.max(1, Math.min(3, args.charges ?? 1))
    const held = chargesOf(owned)
    if (!held || held.left < count) return { characters, facts: [], problem: `${name} has ${held?.left ?? 0} charges left, fewer than ${count}.` }
    const paid = withChargesSpent(sheet, index, count, args.roll)
    const rolled = rollDamage([{ dice: `${count}d6`, type: "force" }], args.roll)
    const [part] = rolled.parts
    const taken = damageTaken(rolled, defensesOf(target))
    const afterTarget = withDamage(target, taken, { types: ["force"] }).character
    const nextActor: T = { ...actor, sheet: paid.sheet }
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c.id === target.id ? afterTarget : c)),
      harm: [{ target: target.id, kind: "damage", dice: part?.dice ?? [], sides: 6, bonus: 0, type: "force", amount: taken }],
      facts: [...paid.facts, `${actor.name} expends ${count} ${count === 1 ? "charge" : "charges"} from ${name}, dealing an extra ${taken} Force damage to ${target.name}.`],
    }
  }

  if (owned.id === "staff-of-withering") {
    if (!target || target.dead || target.id === actor.id) return { characters, facts: [], problem: "Choose a living target hit by Staff of Withering." }
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const rolled = rollDamage([{ dice: "2d10", type: "necrotic" }], args.roll)
    const [part] = rolled.parts
    const taken = damageTaken(rolled, defensesOf(target))
    let afterTarget = withDamage(target, taken, { types: ["necrotic"] }).character
    const save = rollItemSave(afterTarget, "con", 15, [], args.roll, args.d20)
    if (!save.success && !afterTarget.dead) {
      afterTarget = withSpellEffect(afterTarget, { spell: "item:staff-of-withering:withered", by: actor.id })
    }
    const nextActor: T = { ...actor, sheet: paid.sheet }
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c.id === target.id ? afterTarget : c)),
      harm: [{ target: target.id, kind: "damage", dice: part?.dice ?? [], sides: 10, bonus: 0, type: "necrotic", amount: taken }],
      facts: [
        ...paid.facts,
        `${actor.name} expends 1 charge from ${name}: ${target.name} takes ${taken} Necrotic damage and ${save.success ? `succeeds DC 15 Con save (${save.total})` : `fails DC 15 Con save (${save.total}), suffering Disadvantage on Strength and Constitution checks and saves for 1 hour`}.`,
      ],
    }
  }

  if (owned.id === "staff-of-thunder-and-lightning") {
    const mode = args.mode ?? "lightning"
    const keyMap: Record<string, string> = {
      lightning: "Lightning",
      thunder: "Thunder",
      "thunder-and-lightning": "Thunder and Lightning",
      "lightning-strike": "Lightning Strike",
      thunderclap: "Thunderclap",
    }
    const key = keyMap[mode]
    if (!key) return { characters, facts: [], problem: `Unknown Staff of Thunder and Lightning mode "${mode}".` }
    if ((owned.used?.[key] ?? 0) >= 1) return { characters, facts: [], problem: `${name}'s ${key} cannot be used again until the next dawn.` }
    const targetIds = args.targetIds?.length ? args.targetIds : args.targetId ? [args.targetId] : []
    const targets = targetIds.map((id) => characters.find((c) => c.id === id)).filter((c): c is T => !!c && !c.dead && c.id !== actor.id)
    if (!targets.length) return { characters, facts: [], problem: `Choose at least one target for ${name} (${key}).` }
    const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, [key]: 1 }))
    const updated = new Map<string, T>([[actor.id, { ...actor, sheet: nextSheet }]])
    const harm: Harm[] = []
    const facts: string[] = []
    if (mode === "lightning" || mode === "thunder-and-lightning") {
      const t = targets[0]
      const rolled = rollDamage([{ dice: "2d6", type: "lightning" }], args.roll)
      const taken = damageTaken(rolled, defensesOf(t))
      updated.set(t.id, withDamage(t, taken, { types: ["lightning"] }).character)
      harm.push({ target: t.id, kind: "damage", dice: rolled.parts[0]?.dice ?? [], sides: 6, bonus: 0, type: "lightning", amount: taken })
      facts.push(`${t.name} takes an extra ${taken} Lightning damage from ${name}.`)
    }
    if (mode === "thunder" || mode === "thunder-and-lightning") {
      const t = updated.get(targets[0].id) ?? targets[0]
      const save = rollItemSave(t, "con", 17, ["stunned"], args.roll, args.d20)
      if (!save.success && !t.dead) {
        updated.set(t.id, withCondition(t, { id: "stunned", span: "turn" }).character)
        facts.push(`${t.name} fails DC 17 Con save (${save.total}) and is Stunned until the end of ${actor.name}'s next turn.`)
      } else {
        facts.push(`${t.name} succeeds DC 17 Con save (${save.total}) against ${name}'s Thunder.`)
      }
    }
    if (mode === "lightning-strike") {
      const rolled = rollDamage([{ dice: "9d6", type: "lightning" }], args.roll)
      for (const t of targets) {
        const save = rollItemSave(t, "dex", 17, [], args.roll, args.d20)
        const raw = save.success ? Math.floor(rolled.total / 2) : rolled.total
        const taken = damageTaken({ parts: [{ type: "lightning", dice: rolled.parts[0]?.dice ?? [], bonus: 0, total: raw }], total: raw }, defensesOf(t))
        updated.set(t.id, withDamage(t, taken, { types: ["lightning"] }).character)
        harm.push({ target: t.id, kind: "damage", dice: rolled.parts[0]?.dice ?? [], sides: 6, bonus: 0, type: "lightning", amount: taken })
        facts.push(`${t.name} ${save.success ? "succeeds" : "fails"} DC 17 Dex save (${save.total}) against Lightning Strike and takes ${taken} Lightning damage.`)
      }
    }
    if (mode === "thunderclap") {
      const rolled = rollDamage([{ dice: "2d6", type: "thunder" }], args.roll)
      for (const t of targets) {
        const save = rollItemSave(t, "con", 17, ["deafened"], args.roll, args.d20)
        const raw = save.success ? Math.floor(rolled.total / 2) : rolled.total
        const taken = damageTaken({ parts: [{ type: "thunder", dice: rolled.parts[0]?.dice ?? [], bonus: 0, total: raw }], total: raw }, defensesOf(t))
        let afterT = withDamage(t, taken, { types: ["thunder"] }).character
        if (!save.success && !afterT.dead) afterT = withCondition(afterT, { id: "deafened", span: "minute" }).character
        updated.set(t.id, afterT)
        harm.push({ target: t.id, kind: "damage", dice: rolled.parts[0]?.dice ?? [], sides: 6, bonus: 0, type: "thunder", amount: taken })
        facts.push(`${t.name} ${save.success ? "succeeds" : "fails"} DC 17 Con save (${save.total}) against Thunderclap and takes ${taken} Thunder damage${save.success ? "" : " and is Deafened"}.`)
      }
    }
    return { characters: characters.map((c) => updated.get(c.id) ?? c), ...(harm.length ? { harm } : {}), facts }
  }

  if (owned.id === "staff-of-charming") {
    const mode = args.mode ?? "resist"
    if (mode === "reflect") {
      const held = chargesOf(owned)
      if (!held || held.left < 1) return { characters, facts: [], problem: `${name} has no charges left.` }
      const paid = withChargesSpent(sheet, index, 1, args.roll)
      return {
        characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: paid.sheet } : c)),
        facts: [...paid.facts, `${actor.name} expends 1 charge from ${name} as a Reaction to reflect the Enchantment spell back on its caster.`],
      }
    }
    const key = "Resist Enchantment"
    if ((owned.used?.[key] ?? 0) >= 1) return { characters, facts: [], problem: `${name}'s Resist Enchantment cannot be used again until the next dawn.` }
    const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, [key]: 1 }))
    return {
      characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c)),
      facts: [`${actor.name} uses ${name}'s Resist Enchantment to turn their failed saving throw against the Enchantment spell into a success.`],
    }
  }

  if (owned.id === "staff-of-power" || owned.id === "staff-of-the-magi") {
    const mode = args.mode ?? (owned.id === "staff-of-the-magi" ? "absorb" : "retributive")
    const held = chargesOf(owned)!
    const runRetributive = (chargesInStaff: number, currentSheet: Sheet): ActivateItemResult<T> => {
      const brokenSheet = withEntry(currentSheet, index, undefined)
      const escapeRoll = args.roll(100)
      const escaped = escapeRoll <= 50
      let nextActor: T = { ...actor, sheet: brokenSheet }
      const harm: Harm[] = []
      const facts: string[] = [`${actor.name} breaks ${name} in a Retributive Strike (${chargesInStaff} charges)!`]
      if (escaped) {
        nextActor = withSpellEffect(nextActor, { spell: "item:retributive-strike:escaped", by: actor.id, away: true })
        facts.push(`${actor.name} escapes to a random plane of existence (d100 = ${escapeRoll}).`)
      } else {
        const selfRaw = 16 * chargesInStaff
        const selfTaken = damageTaken({ parts: [{ type: "force", dice: [], bonus: selfRaw, total: selfRaw }], total: selfRaw }, defensesOf(nextActor))
        nextActor = withDamage(nextActor, selfTaken, { types: ["force"] }).character
        harm.push({ target: actor.id, kind: "damage", dice: [], bonus: selfRaw, type: "force", amount: selfTaken })
        facts.push(`${actor.name} fails to escape (d100 = ${escapeRoll}) and takes ${selfTaken} Force damage.`)
      }
      const updated = new Map<string, T>([[actor.id, nextActor]])
      const mult = owned.id === "staff-of-the-magi" ? 6 : 4
      const targetIds = args.targetIds?.length ? args.targetIds : args.targetId ? [args.targetId] : []
      for (const id of targetIds) {
        const t = characters.find((c) => c.id === id)
        if (!t || t.dead || t.id === actor.id) continue
        const save = rollItemSave(t, "dex", 17, [], args.roll, args.d20)
        const raw = save.success ? Math.floor((mult * chargesInStaff) / 2) : mult * chargesInStaff
        const taken = damageTaken({ parts: [{ type: "force", dice: [], bonus: raw, total: raw }], total: raw }, defensesOf(t))
        updated.set(t.id, withDamage(t, taken, { types: ["force"] }).character)
        harm.push({ target: t.id, kind: "damage", dice: [], bonus: raw, type: "force", amount: taken })
        facts.push(`${t.name} ${save.success ? "succeeds" : "fails"} DC 17 Dex save (${save.total}) and takes ${taken} Force damage.`)
      }
      return { characters: characters.map((c) => updated.get(c.id) ?? c), harm, facts }
    }
    if (mode === "absorb" && owned.id === "staff-of-the-magi") {
      const spellLevel = Math.max(1, args.charges ?? 1)
      const afterLeft = held.left + spellLevel
      if (afterLeft > held.max) return runRetributive(held.max, sheet)
      const nextSheet = withEntry(sheet, index, withField(owned, "spent", Math.max(0, (owned.spent ?? 0) - spellLevel)))
      return {
        characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c)),
        facts: [`${actor.name} uses ${name} as a Reaction to absorb a level ${spellLevel} spell, restoring ${spellLevel} charges (now ${afterLeft} of ${held.max}).`],
      }
    }
    return runRetributive(held.left, sheet)
  }

  if (owned.id === "staff-of-swarming-insects") {
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const nextActor: T = withSpellEffect({ ...actor, sheet: paid.sheet }, { spell: "item:staff-of-swarming-insects:cloud", by: actor.id })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [...paid.facts, `${actor.name} expends 1 charge from ${name}, creating a 30-foot Heavily Obscured Insect Cloud for 10 minutes.`],
    }
  }

  if (owned.id === "staff-of-the-woodlands") {
    const planted = actor.spellEffects?.some((e) => e.spell === "item:staff-of-the-woodlands:tree")
    const nextActor: T = planted
      ? ({ ...actor, spellEffects: (actor.spellEffects ?? []).filter((e) => e.spell !== "item:staff-of-the-woodlands:tree") } as T)
      : withSpellEffect(actor, { spell: "item:staff-of-the-woodlands:tree", by: actor.id })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [`${actor.name} ${planted ? "returns the Tree Form back into" : "plants"} ${name}${planted ? "." : ", transforming it into a 60-foot-tall tree."}`],
    }
  }

  if (owned.id === "staff-of-the-python") {
    const snake = actor.spellEffects?.some((e) => e.spell === "item:staff-of-the-python:snake")
    const nextActor: T = snake
      ? ({ ...actor, spellEffects: (actor.spellEffects ?? []).filter((e) => e.spell !== "item:staff-of-the-python:snake") } as T)
      : withSpellEffect(actor, { spell: "item:staff-of-the-python:snake", by: actor.id })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [`${actor.name} ${snake ? "commands the Giant Constrictor Snake to revert into" : "throws"} ${name}${snake ? " (regaining all HP)." : ", transforming it into a controlled Giant Constrictor Snake."}`],
    }
  }

  if (owned.id === "rod-of-alertness") {
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const prevTurns = (actor as { turnEffects?: readonly { id: string; by: string; turns: number }[] }).turnEffects ?? []
    const nextActor: T = withSpellEffect(
      { ...actor, sheet: paid.sheet, turnEffects: [...prevTurns, { id: "ac-mod:+1", by: actor.id, turns: 100 }] } as T,
      { spell: "item:rod-of-alertness:aura", by: actor.id }
    )
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [...paid.facts, `${actor.name} plants ${name}'s Protective Aura (60-ft Bright Light: +1 AC, +1 saves, senses Invisible creatures for 10 minutes).`],
    }
  }

  if (owned.id === "rod-of-rulership") {
    const targetIds = args.targetIds?.length ? args.targetIds : args.targetId ? [args.targetId] : []
    const targets = targetIds.map((id) => characters.find((c) => c.id === id)).filter((c): c is T => !!c && !c.dead && c.id !== actor.id)
    if (!targets.length) return { characters, facts: [], problem: "Choose at least one creature within 120 feet for Rod of Rulership." }
    const key = "rod-of-rulership"
    if ((owned.used?.[key] ?? 0) >= 1) return { characters, facts: [], problem: `${name} cannot be used again until the next dawn.` }
    const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, [key]: 1 }))
    const updated = new Map<string, T>([[actor.id, { ...actor, sheet: nextSheet }]])
    const facts: string[] = []
    for (const t of targets) {
      const save = rollItemSave(t, "wis", 15, ["charmed"], args.roll, args.d20)
      if (!save.success) {
        updated.set(t.id, withCondition(t, { id: "charmed", source: actor.id, span: "lasting" }).character)
        facts.push(`${t.name} fails DC 15 Wisdom save (${save.total}) against ${name} and is Charmed for 8 hours.`)
      } else {
        facts.push(`${t.name} succeeds DC 15 Wisdom save (${save.total}) against ${name}.`)
      }
    }
    return { characters: characters.map((c) => updated.get(c.id) ?? c), facts }
  }

  if (owned.id === "rod-of-absorption") {
    const mode = args.mode ?? "absorb"
    const level = Math.max(1, args.charges ?? 1)
    const absorbedTotal = owned.used?.absorbed ?? 0
    const stored = owned.used?.stored ?? 0
    if (mode === "absorb") {
      if (absorbedTotal + level > 50) return { characters, facts: [], problem: `${name} cannot absorb a level ${level} spell (${50 - absorbedTotal} of 50 lifetime levels left).` }
      const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, absorbed: absorbedTotal + level, stored: stored + level }))
      return {
        characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c)),
        facts: [`${actor.name} uses ${name} as a Reaction to absorb a level ${level} spell (${stored + level} levels stored, ${absorbedTotal + level}/50 lifetime).`],
      }
    }
    if (level > 5) return { characters, facts: [], problem: `${name} can convert stored energy only into spell slots of level 5 or lower.` }
    if (stored < level) return { characters, facts: [], problem: `${name} has only ${stored} stored spell levels, fewer than ${level}.` }
    const nextUsed: Record<string, number> = { ...owned.used, stored: stored - level }
    if (nextUsed.stored === 0) delete nextUsed.stored
    const nextSheet = withEntry(sheet, index, withField(owned, "used", nextUsed))
    return {
      characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c)),
      facts: [`${actor.name} converts ${level} stored energy levels from ${name} into a level ${level} spell slot (${stored - level} stored left).`],
    }
  }

  if (owned.id === "rod-of-lordly-might") {
    const mode = args.mode ?? "drain-life"
    if (mode.startsWith("button-")) {
      const nextActor: T = withSpellEffect(actor, { spell: "item:rod-of-lordly-might:form", by: actor.id, choice: mode })
      return {
        characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
        facts: [`${actor.name} presses ${mode} on ${name}, shifting its form.`],
      }
    }
    const keyMap: Record<string, string> = { "drain-life": "Drain Life", paralyze: "Paralyze", terrify: "Terrify" }
    const key = keyMap[mode]
    if (!key) return { characters, facts: [], problem: `Unknown Rod of Lordly Might mode "${mode}".` }
    if ((owned.used?.[key] ?? 0) >= 1) return { characters, facts: [], problem: `${name}'s ${key} cannot be used again until the next dawn.` }
    const targetIds = args.targetIds?.length ? args.targetIds : args.targetId ? [args.targetId] : []
    const targets = targetIds.map((id) => characters.find((c) => c.id === id)).filter((c): c is T => !!c && !c.dead && c.id !== actor.id)
    if (!targets.length) return { characters, facts: [], problem: `Choose at least one target for ${name}'s ${key}.` }
    const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, [key]: 1 }))
    const updated = new Map<string, T>([[actor.id, { ...actor, sheet: nextSheet }]])
    const harm: Harm[] = []
    const facts: string[] = []
    if (mode === "drain-life") {
      const t = targets[0]
      const save = rollItemSave(t, "con", 17, [], args.roll, args.d20)
      if (!save.success) {
        const rolled = rollDamage([{ dice: "4d6", type: "necrotic" }], args.roll)
        const taken = damageTaken(rolled, defensesOf(t))
        updated.set(t.id, withDamage(t, taken, { types: ["necrotic"] }).character)
        const healed = Math.floor(taken / 2)
        updated.set(actor.id, withHealing({ ...actor, sheet: nextSheet }, healed))
        harm.push({ target: t.id, kind: "damage", dice: rolled.parts[0]?.dice ?? [], sides: 6, bonus: 0, type: "necrotic", amount: taken })
        facts.push(`${t.name} fails DC 17 Con save (${save.total}) against Drain Life, taking ${taken} Necrotic damage while ${actor.name} regains ${healed} HP.`)
      } else {
        facts.push(`${t.name} succeeds DC 17 Con save (${save.total}) against Drain Life.`)
      }
    } else if (mode === "paralyze") {
      const t = targets[0]
      const save = rollItemSave(t, "con", 17, ["paralyzed"], args.roll, args.d20)
      if (!save.success) updated.set(t.id, withCondition(t, { id: "paralyzed", span: "minute" }).character)
      facts.push(`${t.name} ${save.success ? "succeeds" : "fails"} DC 17 Con save (${save.total}) against Paralyze${save.success ? "" : " and is Paralyzed for 1 minute"}.`)
    } else if (mode === "terrify") {
      for (const t of targets) {
        const save = rollItemSave(t, "wis", 17, ["frightened"], args.roll, args.d20)
        if (!save.success) updated.set(t.id, withCondition(t, { id: "frightened", source: actor.id, span: "minute" }).character)
        facts.push(`${t.name} ${save.success ? "succeeds" : "fails"} DC 17 Wis save (${save.total}) against Terrify${save.success ? "" : " and is Frightened for 1 minute"}.`)
      }
    }
    return { characters: characters.map((c) => updated.get(c.id) ?? c), ...(harm.length ? { harm } : {}), facts }
  }

  if (owned.id === "rod-of-security") {
    const active = actor.spellEffects?.some((e) => e.spell === "item:rod-of-security:demiplane")
    const nextActor: T = active
      ? ({ ...actor, spellEffects: (actor.spellEffects ?? []).filter((e) => e.spell !== "item:rod-of-security:demiplane") } as T)
      : withSpellEffect(actor, { spell: "item:rod-of-security:demiplane", by: actor.id, away: true })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [`${actor.name} activates ${name}, ${active ? "returning everyone from the demiplane" : "transporting up to 200 willing creatures to a safe demiplane (10-day cooldown)"}.`],
    }
  }

  if (owned.id === "boots-of-speed") {
    const active = actor.spellEffects?.some((e) => e.spell === "item:boots-of-speed:active")
    if (active) {
      const nextActor: T = { ...actor, spellEffects: (actor.spellEffects ?? []).filter((e) => e.spell !== "item:boots-of-speed:active") } as T
      return {
        characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
        facts: [`${actor.name} clicks ${name}'s heels together, ending the doubled Speed.`],
      }
    }
    const usedMin = owned.used?.["boots-of-speed"] ?? 0
    if (usedMin >= 10) return { characters, facts: [], problem: `${name} has used all 10 minutes today and recharges on a Long Rest.` }
    const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, "boots-of-speed": usedMin + 1 }))
    const nextActor: T = withSpellEffect({ ...actor, sheet: nextSheet }, { spell: "item:boots-of-speed:active", by: actor.id, turns: 10 })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [`${actor.name} clicks ${name}'s heels together, doubling their Speed and imposing Disadvantage on Opportunity Attacks against them.`],
    }
  }

  if (owned.id === "winged-boots") {
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const nextActor: T = withSpellEffect({ ...actor, sheet: paid.sheet }, { spell: "item:fly", by: actor.id, amount: 30 })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [...paid.facts, `${actor.name} expends 1 charge from ${name}, gaining a Fly Speed of 30 feet for 1 hour.`],
    }
  }

  if (owned.id === "wings-of-flying") {
    const active = actor.spellEffects?.some((e) => e.spell === "item:fly" && e.choice === "wings-of-flying")
    if (active) {
      const nextActor: T = { ...actor, spellEffects: (actor.spellEffects ?? []).filter((e) => !(e.spell === "item:fly" && e.choice === "wings-of-flying")) } as T
      return {
        characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
        facts: [`${actor.name} dismisses ${name} (recharges in 1d12 hours).`],
      }
    }
    const nextActor: T = withSpellEffect(actor, { spell: "item:fly", by: actor.id, amount: 60, choice: "wings-of-flying" })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [`${actor.name} unfurls ${name}, gaining a Fly Speed of 60 feet for 1 hour.`],
    }
  }

  if (owned.id === "broom-of-flying") {
    const active = actor.spellEffects?.some((e) => e.spell === "item:fly" && e.choice === "broom-of-flying")
    if (active) {
      const nextActor: T = { ...actor, spellEffects: (actor.spellEffects ?? []).filter((e) => !(e.spell === "item:fly" && e.choice === "broom-of-flying")) } as T
      return {
        characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
        facts: [`${actor.name} lands and dismounts ${name}.`],
      }
    }
    const speed = args.mode === "heavy" ? 30 : 50
    const nextActor: T = withSpellEffect(actor, { spell: "item:fly", by: actor.id, amount: speed, choice: "broom-of-flying" })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [`${actor.name} mounts ${name}, gaining a Fly Speed of ${speed} feet.`],
    }
  }

  if (owned.id === "carpet-of-flying") {
    const speedBySize: Record<string, number> = { "3x5": 80, "4x6": 60, "5x7": 40, "6x9": 30 }
    const speed = speedBySize[args.mode ?? "4x6"] ?? 60
    const nextActor: T = withSpellEffect(actor, { spell: "item:fly", by: actor.id, amount: speed, choice: "carpet-of-flying" })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [`${actor.name} speaks the command word for ${name}, gaining a Fly Speed of ${speed} feet.`],
    }
  }

  if (owned.id === "cloak-of-arachnida") {
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const nextActor: T = withSpellEffect({ ...actor, sheet: paid.sheet }, { spell: "web", by: actor.id, amount: 13, ...(args.at ? { at: args.at } : {}) })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [...paid.facts, `${actor.name} casts Web (DC 13, double area) from ${name}.`],
    }
  }

  if (owned.id === "cloak-of-invisibility") {
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const nextActor: T = withCondition({ ...actor, sheet: paid.sheet }, { id: "invisible", spell: "invisibility", span: "lasting" }).character
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [...paid.facts, `${actor.name} pulls up the hood of ${name} (1 charge) and becomes Invisible for 1 hour.`],
    }
  }

  if (owned.id === "cloak-of-the-bat") {
    const mode = args.mode ?? "fly"
    if (mode === "polymorph") {
      if ((owned.used?.polymorph ?? 0) >= 1) return { characters, facts: [], problem: `${name} cannot cast Polymorph again until the next dawn.` }
      const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, polymorph: 1 }))
      const nextActor: T = { ...actor, sheet: nextSheet, shape: { form: "bat", hours: 1, spell: "polymorph" } } as T
      return {
        characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
        facts: [`${actor.name} uses ${name} in dim light/darkness to Polymorph into a Bat (retaining Int, Wis, Cha).`],
      }
    }
    const nextActor: T = withSpellEffect(actor, { spell: "item:fly", by: actor.id, amount: 40, choice: "cloak-of-the-bat" })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [`${actor.name} grips ${name} in dim light/darkness, gaining a Fly Speed of 40 feet.`],
    }
  }

  if (owned.id === "gloves-of-missile-snaring") {
    const dexMod = deriveSheet(sheet).abilityModifiers.dex
    const die = args.roll(10)
    const reduction = Math.max(0, die + dexMod)
    return {
      characters,
      facts: [`${actor.name} takes a Reaction with ${name}, reducing incoming Ranged/Thrown weapon damage by ${reduction} (1d10 [${die}] + ${dexMod} Dex).`],
    }
  }

  if (owned.id === "ring-of-evasion") {
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    return {
      characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: paid.sheet } : c)),
      facts: [...paid.facts, `${actor.name} expends 1 charge from ${name} as a Reaction to turn their failed Dexterity saving throw into a success.`],
    }
  }

  if (owned.id === "ring-of-invisibility") {
    const inv = actor.conditions?.some((c) => c.id === "invisible")
    if (inv) {
      const nextActor = withoutCondition(actor, "invisible").character
      return {
        characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
        facts: [`${actor.name} uses a Bonus Action on ${name} to become visible again.`],
      }
    }
    const nextActor = withCondition(actor, { id: "invisible", spell: "invisibility", span: "lasting" }).character
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [`${actor.name} activates ${name} and becomes Invisible.`],
    }
  }

  if (owned.id === "ring-of-spell-turning") {
    return {
      characters,
      facts: [`${actor.name} uses ${name} as a Reaction after rolling a 20 on the save, reflecting the level 7 or lower single-target spell back on its caster.`],
    }
  }

  if (owned.id === "ring-of-the-ram") {
    if (!target || target.dead || target.id === actor.id) return { characters, facts: [], problem: "Choose a living target within 60 feet for Ring of the Ram." }
    const count = Math.max(1, Math.min(3, args.charges ?? 1))
    const held = chargesOf(owned)
    if (!held || held.left < count) return { characters, facts: [], problem: `${name} has ${held?.left ?? 0} charges left, fewer than ${count}.` }
    const paid = withChargesSpent(sheet, index, count, args.roll)
    const d20Val = (args.d20 ?? (() => args.roll(20)))()
    const total = d20Val + 7
    const targetAc = target.sheet ? deriveSheet(target.sheet).armorClass : (blockOf(target as Roller)?.ac ?? 10)
    const hit = d20Val === 20 || (d20Val !== 1 && total >= targetAc)
    const nextActor: T = { ...actor, sheet: paid.sheet }
    if (!hit) {
      return {
        characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
        facts: [...paid.facts, `${actor.name} fires ${name} (${count} ${count === 1 ? "charge" : "charges"}): rolls ${total} vs AC ${targetAc} and misses.`],
      }
    }
    const rolled = rollDamage([{ dice: `${count * 2}d10`, type: "force" }], args.roll, d20Val === 20)
    const taken = damageTaken(rolled, defensesOf(target))
    const afterTarget = withDamage(target, taken, { types: ["force"] }).character
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c.id === target.id ? afterTarget : c)),
      harm: [{ target: target.id, kind: "damage", dice: rolled.parts[0]?.dice ?? [], sides: 10, bonus: 0, type: "force", amount: taken }],
      facts: [...paid.facts, `${actor.name} hits ${target.name} with ${name} (${count} charges, roll ${total}): deals ${taken} Force damage and pushes ${target.name} ${count * 5} feet away.`],
    }
  }

  if (owned.id === "ring-of-x-ray-vision") {
    const usedBefore = (owned.used?.xray ?? 0) > 0
    const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, xray: (owned.used?.xray ?? 0) + 1 }))
    let nextActor: T = withSpellEffect({ ...actor, sheet: nextSheet }, { spell: "item:ring-of-x-ray-vision:active", by: actor.id, turns: 10 })
    const facts = [`${actor.name} activates ${name} (30-ft X-ray vision for 1 minute).`]
    if (usedBefore) {
      const save = rollItemSave(nextActor, "con", 15, ["exhaustion"], args.roll, args.d20)
      if (!save.success) {
        nextActor = withCondition(nextActor, { id: "exhaustion" }).character
        facts.push(`${actor.name} fails DC 15 Constitution save (${save.total}) from repeated use and gains 1 Exhaustion level.`)
      } else {
        facts.push(`${actor.name} succeeds DC 15 Constitution save (${save.total}) from repeated use.`)
      }
    }
    return { characters: characters.map((c) => (c.id === actor.id ? nextActor : c)), facts }
  }

  if (owned.id === "ring-of-shooting-stars") {
    const mode = args.mode ?? "shooting-stars"
    const targetIds = args.targetIds?.length ? args.targetIds : args.targetId ? [args.targetId] : []
    const targets = targetIds.map((id) => characters.find((c) => c.id === id)).filter((c): c is T => !!c && !c.dead && c.id !== actor.id)
    if (!targets.length) return { characters, facts: [], problem: `Choose at least one target for ${name} (${mode}).` }
    const costCharges = mode === "lightning-spheres" ? 2 : Math.max(1, Math.min(3, args.charges ?? 1))
    const held = chargesOf(owned)
    if (!held || held.left < costCharges) return { characters, facts: [], problem: `${name} has ${held?.left ?? 0} charges left, fewer than ${costCharges}.` }
    const paid = withChargesSpent(sheet, index, costCharges, args.roll)
    const diceFormula = mode === "lightning-spheres" ? "4d12" : `${costCharges * 5}d4`
    const dmgType: DamageTypeId = mode === "lightning-spheres" ? "lightning" : "radiant"
    const rolled = rollDamage([{ dice: diceFormula, type: dmgType }], args.roll)
    const updated = new Map<string, T>([[actor.id, { ...actor, sheet: paid.sheet }]])
    const harm: Harm[] = []
    const facts = [...paid.facts]
    for (const t of targets) {
      const save = rollItemSave(t, "dex", 15, [], args.roll, args.d20)
      const raw = save.success ? Math.floor(rolled.total / 2) : rolled.total
      const taken = damageTaken({ parts: [{ type: dmgType, dice: rolled.parts[0]?.dice ?? [], bonus: 0, total: raw }], total: raw }, defensesOf(t))
      updated.set(t.id, withDamage(t, taken, { types: [dmgType] }).character)
      harm.push({ target: t.id, kind: "damage", dice: rolled.parts[0]?.dice ?? [], bonus: 0, type: dmgType, amount: taken })
      facts.push(`${t.name} ${save.success ? "succeeds" : "fails"} DC 15 Dex save (${save.total}) against ${name} (${mode}) and takes ${taken} ${dmgType} damage.`)
    }
    return { characters: characters.map((c) => updated.get(c.id) ?? c), harm, facts }
  }

  if (owned.id === "robe-of-scintillating-colors") {
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const nextActor: T = withSpellEffect({ ...actor, sheet: paid.sheet }, { spell: "item:robe-of-scintillating-colors:active", by: actor.id, turns: 2 })
    const updated = new Map<string, T>([[actor.id, nextActor]])
    const facts = [...paid.facts, `${actor.name} activates ${name} (Bright Light 30 ft, Disadvantage on attacks against them until end of next turn).`]
    const targetIds = args.targetIds?.length ? args.targetIds : args.targetId ? [args.targetId] : []
    for (const id of targetIds) {
      const t = characters.find((c) => c.id === id)
      if (!t || t.dead || t.id === actor.id) continue
      const save = rollItemSave(t, "wis", 15, ["stunned"], args.roll, args.d20)
      if (!save.success) {
        updated.set(t.id, withCondition(t, { id: "stunned", span: "turn" }).character)
        facts.push(`${t.name} fails DC 15 Wisdom save (${save.total}) and is Stunned until the robe's effect ends.`)
      } else {
        facts.push(`${t.name} succeeds DC 15 Wisdom save (${save.total}) against ${name}.`)
      }
    }
    return { characters: characters.map((c) => updated.get(c.id) ?? c), facts }
  }

  if (owned.id === "robe-of-stars") {
    const mode = args.mode ?? "star"
    if (mode === "astral") {
      const away = actor.spellEffects?.some((e) => e.spell === "item:robe-of-stars:astral")
      const nextActor: T = away
        ? ({ ...actor, spellEffects: (actor.spellEffects ?? []).filter((e) => e.spell !== "item:robe-of-stars:astral") } as T)
        : withSpellEffect(actor, { spell: "item:robe-of-stars:astral", by: actor.id, away: true })
      return {
        characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
        facts: [`${actor.name} uses ${name} to ${away ? "return from the Astral Plane" : "enter the Astral Plane"}.`],
      }
    }
    if (!target || target.dead || target.id === actor.id) return { characters, facts: [], problem: "Choose a target for Robe of Stars' level 5 Magic Missile." }
    const spentStars = owned.used?.stars ?? 0
    if (spentStars >= 6) return { characters, facts: [], problem: `${name} has no stars remaining until dusk.` }
    const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, stars: spentStars + 1 }))
    // Level 5 Magic Missile = 7 darts of 1d4 + 1 Force!
    const rolled = rollDamage([{ dice: "7d4 + 7", type: "force" }], args.roll)
    const taken = damageTaken(rolled, defensesOf(target))
    const afterTarget = withDamage(target, taken, { types: ["force"] }).character
    return {
      characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c.id === target.id ? afterTarget : c)),
      harm: [{ target: target.id, kind: "damage", dice: rolled.parts[0]?.dice ?? [], sides: 4, bonus: 7, type: "force", amount: taken }],
      facts: [`${actor.name} plucks a star from ${name} (${5 - spentStars} of 6 left) to cast level 5 Magic Missile at ${target.name} for ${taken} Force damage.`],
    }
  }

  if (owned.id === "scarab-of-protection") {
    const held = chargesOf(owned)
    if (!held || held.left < 1) return { characters, facts: [], problem: `${name} has no charges remaining.` }
    const destroyed = held.left === 1
    const nextSheet = destroyed
      ? withEntry(sheet, index, undefined)
      : withEntry(sheet, index, withField(owned, "spent", (owned.spent ?? 0) + 1))
    return {
      characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c)),
      facts: [
        `${actor.name} expends 1 charge from ${name} as a Reaction to turn the failed Necromancy/Undead saving throw into a success.${destroyed ? " The scarab crumbles into powder and is destroyed!" : ` (${held.left - 1} of 12 charges left.)`}`,
      ],
    }
  }

  return { characters, facts: [], problem: `No activation handler for ${name}.` }
}
