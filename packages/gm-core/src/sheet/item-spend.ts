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
      const recharge = (found.item.uses ?? []).find((use) => use.spell === key || use.label === key)?.recharge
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

  return { characters, facts: [], problem: `No activation handler for ${name}.` }
}
