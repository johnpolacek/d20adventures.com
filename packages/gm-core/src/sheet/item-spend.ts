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
import { multiclassSpellSlots } from "./multiclass"
import { combatStatsOf } from "./stat-block"
import type { Harm } from "./harm"
import { hitPointsOf } from "./hit-points"
import {
  ACTIVATED_ITEM_SPECS,
  PRAYER_BEAD_MODES,
  STAT_BOOK_ABILITY,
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
export function drinkPotion(args: { characters: Featured[]; actor: Featured; action: BonusAction & { potion?: string }; target?: string; roll: (sides: number) => number }): {
  characters: Featured[]
  use?: FeatureUse
} {
  const { characters, actor, action } = args
  const drinker = drinkerOf(actor, characters, args.target)
  const owner = action.potion ? drinker : actor
  const sheet = owner?.sheet
  const index = (sheet?.items ?? []).findIndex((owned) => menuId(owned) === (action.potion ?? action.id) && isDrunk(magicItemById.get(owned.id)))
  if (!owner || !sheet || index < 0 || !drinker) return { characters }
  const owned = (sheet.items ?? [])[index]
  const found = itemOf(owned)
  if (!found) return { characters }
  const name = itemName(owned)
  const giver: Featured = { ...owner, sheet: withOneUsed(sheet, index) }
  const self = drinker.id === owner.id
  let after: Featured = self ? giver : drinker
  const who = action.potion ? `${actor.name} administers ${drinker.name}’s own ${name}. ${drinker.name} drinks it` : self ? `${actor.name} drinks ${article(name)} ${name}` : `${actor.name} gives ${drinker.name} ${article(name)} ${name}, and ${drinker.name} drinks it`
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
    use: { feature: action.id, name, drank: true, target: drinker.id, ...(harm ? { harm } : {}), fact },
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
      if (kind === "long" && owned.id === "necklace-of-prayer-beads" && PRAYER_BEAD_MODES.has(key)) return false
      if (kind === "long" && owned.id === "wind-fan" && key === "uses") return false
      if (kind === "long" && owned.id === "ring-of-djinni-summoning" && key === "djinni") return false
      if (owned.id === "dragon-orb" && key === "call-dragons") return false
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
    if (args.mode === "wish") {
      const wishesUsed = owned.used?.wish ?? 0
      if (wishesUsed >= 3) return { characters, facts: [], problem: `${name} has no Wish charges remaining.` }
      const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, wish: wishesUsed + 1 }))
      return {
        characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c)),
        facts: [`${actor.name} expends 1 Wish charge from ${name} to cast Wish (${3 - (wishesUsed + 1)} left).`],
      }
    }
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

  if (owned.id === "bead-of-force") {
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const targetIds = args.targetIds?.length ? args.targetIds : args.targetId ? [args.targetId] : []
    const rolled = rollDamage([{ dice: "5d4", type: "force" }], args.roll)
    const updated = new Map<string, T>([[actor.id, { ...actor, sheet: paid.sheet }]])
    const harm: Harm[] = []
    const facts = [...paid.facts, `${actor.name} throws a ${name}, detonating a 10-foot-radius Sphere of force.`]
    for (const id of targetIds) {
      const t = updated.get(id) ?? characters.find((c) => c.id === id)
      if (!t || t.dead) continue
      const save = rollItemSave(t, "dex", 15, [], args.roll, args.d20)
      if (!save.success) {
        const taken = damageTaken(rolled, defensesOf(t))
        let nextT = withDamage(t, taken, { types: ["force"] }).character
        nextT = withSpellEffect(nextT, { spell: "item:bead-of-force:enclosed", by: actor.id, turns: 10 })
        updated.set(t.id, nextT)
        harm.push({ target: t.id, kind: "damage", dice: rolled.parts[0]?.dice ?? [], sides: 4, bonus: 0, type: "force", amount: taken })
        facts.push(`${t.name} fails DC 15 Dex save (${save.total}), takes ${taken} Force damage, and is enclosed inside the force sphere for 1 minute.`)
      } else {
        facts.push(`${t.name} succeeds DC 15 Dex save (${save.total}) and is pushed outside the force sphere unharmed.`)
      }
    }
    return { characters: characters.map((c) => updated.get(c.id) ?? c), ...(harm.length ? { harm } : {}), facts }
  }

  if (owned.id === "bead-of-nourishment") {
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    return {
      characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: paid.sheet } : c)),
      facts: [...paid.facts, `${actor.name} dissolves a ${name} on their tongue, gaining nourishment equal to 1 day of Rations.`],
    }
  }

  if (owned.id === "decanter-of-endless-water") {
    const mode = args.mode ?? (target && target.id !== actor.id ? "geyser" : "splash")
    if (mode === "splash") {
      return { characters, facts: [`${actor.name} speaks "Splash" to ${name}, pouring 1 gallon of water.`] }
    }
    if (mode === "fountain") {
      return { characters, facts: [`${actor.name} speaks "Fountain" to ${name}, pouring 5 gallons of water.`] }
    }
    if (!target || target.dead || target.id === actor.id) {
      return { characters, facts: [`${actor.name} speaks "Geyser" to ${name}, unleashing 30 gallons of water in a 30-foot Line (knocking over an unattended object up to 200 lb).`] }
    }
    const save = rollItemSave(target, "str", 13, ["prone"], args.roll, args.d20)
    if (save.success) {
      return { characters, facts: [`${actor.name} aims a Geyser from ${name} at ${target.name}; ${target.name} succeeds DC 13 Strength save (${save.total}).`] }
    }
    const rolled = rollDamage([{ dice: "1d4", type: "bludgeoning" }], args.roll)
    const taken = damageTaken(rolled, defensesOf(target))
    let nextT = withDamage(target, taken, { types: ["bludgeoning"] }).character
    nextT = withCondition(nextT, { id: "prone" }).character
    return {
      characters: characters.map((c) => (c.id === target.id ? nextT : c)),
      harm: [{ target: target.id, kind: "damage", dice: rolled.parts[0]?.dice ?? [], sides: 4, bonus: 0, type: "bludgeoning", amount: taken }],
      facts: [`${actor.name} aims a Geyser from ${name} at ${target.name}; ${target.name} fails DC 13 Strength save (${save.total}), takes ${taken} Bludgeoning damage, and falls Prone.`],
    }
  }

  if (owned.id === "dust-of-disappearance") {
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const minutes = args.roll(4) + args.roll(4)
    const ids = new Set<string>([actor.id, ...(args.targetIds ?? []), ...(args.targetId ? [args.targetId] : [])])
    const updated = new Map<string, T>()
    const affectedNames: string[] = []
    for (const id of ids) {
      const c = characters.find((x) => x.id === id)
      if (!c || c.dead) continue
      const base = c.id === actor.id ? ({ ...c, sheet: paid.sheet } as T) : c
      updated.set(c.id, withCondition(base, { id: "invisible", spell: "invisibility", span: "lasting" }).character)
      affectedNames.push(c.name)
    }
    return {
      characters: characters.map((c) => updated.get(c.id) ?? c),
      facts: [...paid.facts, `${actor.name} throws ${name} into the air; ${affectedNames.join(", ")} become Invisible for ${minutes} minutes (2d4).`],
    }
  }

  if (owned.id === "dust-of-dryness") {
    const mode = args.mode ?? (target && target.id !== actor.id ? "elemental" : "water")
    if (mode === "pellet") {
      return { characters, facts: [`${actor.name} smashes a ${name} pellet, releasing the absorbed 15-foot Cube of water.`] }
    }
    const spentPinches = owned.used?.pinches ?? 0
    if (spentPinches >= 10) return { characters, facts: [], problem: `${name} has no pinches remaining.` }
    const nextPinches = spentPinches + 1
    const nextSheet =
      nextPinches >= 10
        ? withEntry(sheet, index, undefined)
        : withEntry(sheet, index, withField(owned, "used", { ...owned.used, pinches: nextPinches }))
    if (mode === "water") {
      return {
        characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c)),
        facts: [`${actor.name} sprinkles a pinch of ${name} over water, turning up to a 15-foot Cube of water into a marble-sized pellet (${10 - nextPinches} pinches left).`],
      }
    }
    if (!target || target.dead || target.id === actor.id) return { characters, facts: [], problem: "Choose a water-composed Elemental within 5 feet for Dust of Dryness." }
    const save = rollItemSave(target, "con", 13, [], args.roll, args.d20)
    const rolled = rollDamage([{ dice: "10d6", type: "necrotic" }], args.roll)
    const raw = save.success ? Math.floor(rolled.total / 2) : rolled.total
    const taken = damageTaken({ parts: [{ type: "necrotic", dice: rolled.parts[0]?.dice ?? [], bonus: 0, total: raw }], total: raw }, defensesOf(target))
    const nextT = withDamage(target, taken, { types: ["necrotic"] }).character
    return {
      characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c.id === target.id ? nextT : c)),
      harm: [{ target: target.id, kind: "damage", dice: rolled.parts[0]?.dice ?? [], sides: 6, bonus: 0, type: "necrotic", amount: taken }],
      facts: [`${actor.name} sprinkles ${name} on ${target.name}; ${target.name} ${save.success ? "succeeds" : "fails"} DC 13 Con save (${save.total}) and takes ${taken} Necrotic damage.`],
    }
  }

  if (owned.id === "dust-of-sneezing-and-choking") {
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const immuneTypes = new Set(["construct", "elemental", "ooze", "plant", "undead"])
    const ids = new Set<string>([actor.id, ...(args.targetIds ?? []), ...(args.targetId ? [args.targetId] : [])])
    const updated = new Map<string, T>([[actor.id, { ...actor, sheet: paid.sheet }]])
    const facts = [...paid.facts, `${actor.name} throws ${name} into the air (30-foot Emanation).`]
    for (const id of ids) {
      const c = updated.get(id) ?? characters.find((x) => x.id === id)
      if (!c || c.dead) continue
      const monsterType = c.type === "npc" ? blockOf(c as Roller)?.type.toLowerCase() : undefined
      if (monsterType && immuneTypes.has(monsterType)) {
        facts.push(`${c.name} (${monsterType}) succeeds automatically against ${name}.`)
        continue
      }
      const save = rollItemSave(c, "con", 15, ["incapacitated"], args.roll, args.d20)
      if (!save.success) {
        updated.set(c.id, withCondition(c, { id: "incapacitated", span: "lasting" }).character)
        facts.push(`${c.name} fails DC 15 Con save (${save.total}), becomes Incapacitated, and begins suffocating.`)
      } else {
        facts.push(`${c.name} succeeds DC 15 Con save (${save.total}) against ${name}.`)
      }
    }
    return { characters: characters.map((c) => updated.get(c.id) ?? c), facts }
  }

  if (owned.id === "gem-of-brightness") {
    const mode = args.mode ?? (args.targetIds && args.targetIds.length > 1 ? "cone" : target && target.id !== actor.id ? "beam" : "light")
    if (mode === "light") {
      const lit = actor.spellEffects?.some((e) => e.spell === "item:gem-of-brightness:light")
      const nextActor: T = lit
        ? ({ ...actor, spellEffects: (actor.spellEffects ?? []).filter((e) => e.spell !== "item:gem-of-brightness:light") } as T)
        : withSpellEffect(actor, { spell: "item:gem-of-brightness:light", by: actor.id })
      return {
        characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
        facts: [`${actor.name} uses ${name} (first command word), ${lit ? "extinguishing its light" : "shedding Bright Light 30 ft and Dim Light 30 ft beyond"}.`],
      }
    }
    const costCharges = mode === "cone" ? 5 : 1
    const held = chargesOf(owned)
    if (!held || held.left < costCharges) return { characters, facts: [], problem: `${name} has ${held?.left ?? 0} charges left, fewer than ${costCharges}.` }
    const targetIds = args.targetIds?.length ? args.targetIds : args.targetId ? [args.targetId] : []
    const targets = targetIds.map((id) => characters.find((c) => c.id === id)).filter((c): c is T => !!c && !c.dead && c.id !== actor.id)
    if (!targets.length) return { characters, facts: [], problem: `Choose at least one target for ${name} (${mode}).` }
    const nextSpent = (owned.spent ?? 0) + costCharges
    const exhausted = nextSpent >= held.max
    const nextSheet = withEntry(sheet, index, withField(owned, "spent", nextSpent))
    const nextActor: T = { ...actor, sheet: nextSheet, spellEffects: (actor.spellEffects ?? []).filter((e) => e.spell !== "item:gem-of-brightness:light") } as T
    const updated = new Map<string, T>([[actor.id, nextActor]])
    const facts = [
      `${actor.name} expends ${costCharges} ${costCharges === 1 ? "charge" : "charges"} from ${name} (${mode}; ${held.max - nextSpent} of ${held.max} left).${exhausted ? " All charges are expended — the gem becomes a nonmagical 50 GP jewel." : ""}`,
    ]
    for (const t of targets) {
      const save = rollItemSave(t, "con", 15, ["blinded"], args.roll, args.d20)
      if (!save.success) {
        updated.set(t.id, withCondition(t, { id: "blinded", span: "minute" }).character)
        facts.push(`${t.name} fails DC 15 Con save (${save.total}) and is Blinded for 1 minute.`)
      } else {
        facts.push(`${t.name} succeeds DC 15 Con save (${save.total}) against ${name}.`)
      }
    }
    return { characters: characters.map((c) => updated.get(c.id) ?? c), facts }
  }

  if (owned.id === "gem-of-seeing") {
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const nextActor: T = withSpellEffect({ ...actor, sheet: paid.sheet }, { spell: "item:gem-of-seeing:truesight", by: actor.id, turns: 100 })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [...paid.facts, `${actor.name} peers through ${name} and gains Truesight out to 120 feet for 10 minutes.`],
    }
  }

  if (owned.id === "helm-of-brilliance") {
    const mode = args.mode ?? "flames"
    const gemCaps = { diamonds: 10, rubies: 20, "fire-opals": 30, opals: 40 } as const
    const gemLeft = (k: keyof typeof gemCaps) => Math.max(0, gemCaps[k] - (owned.used?.[k] ?? 0))
    const spendGem = (k: keyof typeof gemCaps): Sheet | undefined => {
      if (gemLeft(k) < 1) return undefined
      const nextUsed = { ...owned.used, [k]: (owned.used?.[k] ?? 0) + 1 }
      return withEntry(sheet, index, withField(owned, "used", nextUsed))
    }
    if (mode === "flames") {
      const lit = actor.spellEffects?.some((e) => e.spell === "item:helm-of-brilliance:flames")
      if (!lit && gemLeft("fire-opals") < 1) return { characters, facts: [], problem: `${name} has no fire opals remaining.` }
      const nextActor: T = lit
        ? ({ ...actor, spellEffects: (actor.spellEffects ?? []).filter((e) => e.spell !== "item:helm-of-brilliance:flames") } as T)
        : withSpellEffect(actor, { spell: "item:helm-of-brilliance:flames", by: actor.id })
      return {
        characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
        facts: [`${actor.name} uses ${name} to ${lit ? "extinguish their blazing weapon" : "ignite their held weapon (+1d6 Fire damage, 10 ft Bright Light)"}.`],
      }
    }
    if (mode === "diamond-light") {
      if (gemLeft("diamonds") < 1) return { characters, facts: [], problem: `${name} has no diamonds remaining.` }
      const targetIds = args.targetIds?.length ? args.targetIds : args.targetId ? [args.targetId] : []
      const updated = new Map<string, T>()
      const harm: Harm[] = []
      const facts: string[] = []
      for (const id of targetIds) {
        const t = characters.find((c) => c.id === id)
        if (!t || t.dead) continue
        const isUndead = t.type === "npc" && blockOf(t as Roller)?.type.toLowerCase() === "undead"
        if (!isUndead) continue
        const rolled = rollDamage([{ dice: "1d6", type: "radiant" }], args.roll)
        const taken = damageTaken(rolled, defensesOf(t))
        updated.set(t.id, withDamage(t, taken, { types: ["radiant"] }).character)
        harm.push({ target: t.id, kind: "damage", dice: rolled.parts[0]?.dice ?? [], sides: 6, bonus: 0, type: "radiant", amount: taken })
        facts.push(`${t.name} starts its turn in ${name}'s Diamond Light and takes ${taken} Radiant damage.`)
      }
      if (!facts.length) facts.push(`${name}'s Diamond Light illuminates Undead within 30 feet (1d6 Radiant at start of their turns).`)
      return { characters: characters.map((c) => updated.get(c.id) ?? c), ...(harm.length ? { harm } : {}), facts }
    }
    if (mode === "daylight") {
      const nextSheet = spendGem("opals")
      if (!nextSheet) return { characters, facts: [], problem: `${name} has no opals remaining to cast Daylight.` }
      return {
        characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c)),
        facts: [`${actor.name} expends an opal from ${name} to cast Daylight (60-foot Bright Light).`],
      }
    }
    if (mode === "fireball" || mode === "wall-of-fire" || mode === "prismatic-spray") {
      const gemKey: keyof typeof gemCaps = mode === "fireball" ? "fire-opals" : mode === "wall-of-fire" ? "rubies" : "diamonds"
      const nextSheet = spendGem(gemKey)
      if (!nextSheet) return { characters, facts: [], problem: `${name} has no ${gemKey} remaining to cast ${mode}.` }
      const targetIds = args.targetIds?.length ? args.targetIds : args.targetId ? [args.targetId] : []
      const diceSpec = mode === "fireball" ? { dice: "8d6", type: "fire" as const } : mode === "wall-of-fire" ? { dice: "5d8", type: "fire" as const } : { dice: "10d6", type: "radiant" as const }
      const rolled = rollDamage([diceSpec], args.roll)
      const updated = new Map<string, T>([[actor.id, { ...actor, sheet: nextSheet }]])
      const harm: Harm[] = []
      const facts = [`${actor.name} expends a ${gemKey.replace(/s$/, "")} from ${name} to cast ${mode} (DC 18 Dex save).`]
      for (const id of targetIds) {
        const t = updated.get(id) ?? characters.find((c) => c.id === id)
        if (!t || t.dead) continue
        const save = rollItemSave(t, "dex", 18, [], args.roll, args.d20)
        const raw = save.success ? Math.floor(rolled.total / 2) : rolled.total
        const taken = damageTaken({ parts: [{ type: diceSpec.type, dice: rolled.parts[0]?.dice ?? [], bonus: 0, total: raw }], total: raw }, defensesOf(t))
        updated.set(t.id, withDamage(t, taken, { types: [diceSpec.type] }).character)
        harm.push({ target: t.id, kind: "damage", dice: rolled.parts[0]?.dice ?? [], bonus: 0, type: diceSpec.type, amount: taken })
        facts.push(`${t.name} ${save.success ? "succeeds" : "fails"} DC 18 Dex save (${save.total}) and takes ${taken} ${diceSpec.type} damage.`)
      }
      return { characters: characters.map((c) => updated.get(c.id) ?? c), ...(harm.length ? { harm } : {}), facts }
    }
    if (mode === "explode") {
      const check = (args.d20 ?? (() => args.roll(20)))()
      if (check !== 1) {
        return { characters, facts: [`${actor.name} rolls ${check} on ${name}'s Fire-damage check — the helm holds intact.`] }
      }
      const totalGems = gemLeft("diamonds") + gemLeft("rubies") + gemLeft("fire-opals") + gemLeft("opals")
      const nextSheet = withEntry(sheet, index, undefined)
      const updated = new Map<string, T>([[actor.id, { ...actor, sheet: nextSheet }]])
      const harm: Harm[] = []
      const facts = [`${actor.name} rolls a 1! ${name} erupts with ${totalGems} gems' worth of Radiant beams (60-foot Emanation) and is destroyed!`]
      const targetIds = args.targetIds?.length ? args.targetIds : args.targetId ? [args.targetId] : []
      for (const id of targetIds) {
        const t = updated.get(id) ?? characters.find((c) => c.id === id)
        if (!t || t.dead) continue
        const save = rollItemSave(t, "dex", 17, [], args.roll, args.d20)
        if (!save.success) {
          const taken = damageTaken({ parts: [{ type: "radiant", dice: [], bonus: totalGems, total: totalGems }], total: totalGems }, defensesOf(t))
          updated.set(t.id, withDamage(t, taken, { types: ["radiant"] }).character)
          harm.push({ target: t.id, kind: "damage", dice: [], bonus: totalGems, type: "radiant", amount: taken })
          facts.push(`${t.name} fails DC 17 Dex save (${save.total}) and takes ${taken} Radiant damage.`)
        } else {
          facts.push(`${t.name} succeeds DC 17 Dex save (${save.total}) and avoids the Radiant beam.`)
        }
      }
      return { characters: characters.map((c) => updated.get(c.id) ?? c), ...(harm.length ? { harm } : {}), facts }
    }
  }

  if (owned.id === "horn-of-blasting") {
    const mode = args.mode ?? "blast"
    const targetIds = args.targetIds?.length ? args.targetIds : args.targetId ? [args.targetId] : []
    const dice = mode === "crystal" ? "10d8" : "5d8"
    const rolled = rollDamage([{ dice, type: "thunder" }], args.roll)
    const updated = new Map<string, T>()
    const harm: Harm[] = []
    const facts = [`${actor.name} blows ${name} (30-foot Cone, audible out to 600 feet).`]
    for (const id of targetIds) {
      const t = characters.find((c) => c.id === id)
      if (!t || t.dead || t.id === actor.id) continue
      const save = rollItemSave(t, "con", 15, ["deafened"], args.roll, args.d20)
      const raw = save.success ? Math.floor(rolled.total / 2) : rolled.total
      const taken = damageTaken({ parts: [{ type: "thunder", dice: rolled.parts[0]?.dice ?? [], bonus: 0, total: raw }], total: raw }, defensesOf(t))
      let nextT = withDamage(t, taken, { types: ["thunder"] }).character
      if (!save.success) nextT = withCondition(nextT, { id: "deafened", span: "minute" }).character
      updated.set(t.id, nextT)
      harm.push({ target: t.id, kind: "damage", dice: rolled.parts[0]?.dice ?? [], sides: 8, bonus: 0, type: "thunder", amount: taken })
      facts.push(`${t.name} ${save.success ? "succeeds" : "fails"} DC 15 Con save (${save.total}), takes ${taken} Thunder damage${save.success ? "" : " and is Deafened for 1 minute"}.`)
    }
    const explodeRoll = args.roll(100)
    if (explodeRoll <= 20) {
      const boom = rollDamage([{ dice: "10d6", type: "force" }], args.roll)
      const taken = damageTaken(boom, defensesOf(actor))
      const nextActor: T = withDamage({ ...actor, sheet: withEntry(sheet, index, undefined) }, taken, { types: ["force"] }).character
      updated.set(actor.id, nextActor)
      harm.push({ target: actor.id, kind: "damage", dice: boom.parts[0]?.dice ?? [], sides: 6, bonus: 0, type: "force", amount: taken })
      facts.push(`${name} explodes (rolled ${explodeRoll} <= 20)! ${actor.name} takes ${taken} Force damage and the horn is destroyed!`)
    }
    return { characters: characters.map((c) => updated.get(c.id) ?? c), ...(harm.length ? { harm } : {}), facts }
  }

  if (owned.id === "iron-bands") {
    const mode = args.mode ?? "throw"
    if (mode === "release") {
      if (!target) return { characters, facts: [], problem: "Choose the Restrained creature to release from Iron Bands." }
      const freed = withoutCondition(target, "restrained").character
      return {
        characters: characters.map((c) => (c.id === target.id ? freed : c)),
        facts: [`${actor.name} commands ${name} as a Bonus Action to release ${target.name} and contract back into a sphere.`],
      }
    }
    if (mode === "break") {
      const breaker = target ?? actor
      const check = { kind: "skill" as const, skill: "athletics" as const }
      const die = (args.d20 ?? (() => args.roll(20)))()
      const bonus = checkBonus(breaker as Roller, check)
      const res = resolveCheck({ dice: [die], bonus, dc: 20, mode: "normal" })
      if (res.success) {
        const nextSheet = withEntry(sheet, index, undefined)
        const updated = new Map<string, T>([[actor.id, { ...actor, sheet: nextSheet }]])
        const curBreaker = updated.get(breaker.id) ?? breaker
        updated.set(breaker.id, withoutCondition(curBreaker, "restrained").character)
        return {
          characters: characters.map((c) => updated.get(c.id) ?? c),
          facts: [`${breaker.name} succeeds DC 20 Strength (Athletics) check (${res.total}), breaking and destroying ${name} to escape!`],
        }
      }
      return {
        characters,
        facts: [`${breaker.name} fails DC 20 Strength (Athletics) check (${res.total}) to break ${name} (cannot try again for 24 hours).`],
      }
    }
    if (!target || target.dead || target.id === actor.id) return { characters, facts: [], problem: "Choose a Huge or smaller creature within 60 feet to throw Iron Bands at." }
    if ((owned.used?.["iron-bands"] ?? 0) >= 1) return { characters, facts: [], problem: `${name} cannot be used again until the next dawn.` }
    const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, "iron-bands": 1 }))
    const derived = deriveSheet(sheet)
    const attackBonus = derived.abilityModifiers.dex + derived.proficiencyBonus
    const d20Val = (args.d20 ?? (() => args.roll(20)))()
    const total = d20Val + attackBonus
    const targetAc = target.sheet ? deriveSheet(target.sheet).armorClass : (blockOf(target as Roller)?.ac ?? 10)
    const hit = d20Val === 20 || (d20Val !== 1 && total >= targetAc)
    const nextActor: T = { ...actor, sheet: nextSheet }
    if (!hit) {
      return {
        characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
        facts: [`${actor.name} throws ${name} at ${target.name} (roll ${total} vs AC ${targetAc}) and misses; the bands contract back into a sphere.`],
      }
    }
    const restrainedTarget = withCondition(target, { id: "restrained", span: "lasting" }).character
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c.id === target.id ? restrainedTarget : c)),
      facts: [`${actor.name} hits ${target.name} with ${name} (roll ${total} vs AC ${targetAc}); ${target.name} is Restrained!`],
    }
  }

  if (owned.id === "necklace-of-fireballs") {
    const spentBeads = owned.used?.beads ?? 0
    const maxBeads = 9
    const left = Math.max(0, maxBeads - spentBeads)
    if (left < 1) return { characters, facts: [], problem: `${name} has no beads remaining.` }
    const thrown = Math.max(1, Math.min(left, args.charges ?? 1))
    const nextSpent = spentBeads + thrown
    const nextSheet =
      nextSpent >= maxBeads
        ? withEntry(sheet, index, undefined)
        : withEntry(sheet, index, withField(owned, "used", { ...owned.used, beads: nextSpent }))
    const diceCount = Math.min(12, 7 + thrown)
    const rolled = rollDamage([{ dice: `${diceCount}d6`, type: "fire" }], args.roll)
    const updated = new Map<string, T>([[actor.id, { ...actor, sheet: nextSheet }]])
    const harm: Harm[] = []
    const facts = [
      `${actor.name} hurls ${thrown} ${thrown === 1 ? "bead" : "beads"} from ${name} (${diceCount}d6 Fireball, DC 15 Dex; ${maxBeads - nextSpent} beads left).`,
    ]
    const targetIds = args.targetIds?.length ? args.targetIds : args.targetId ? [args.targetId] : []
    for (const id of targetIds) {
      const t = updated.get(id) ?? characters.find((c) => c.id === id)
      if (!t || t.dead) continue
      const save = rollItemSave(t, "dex", 15, [], args.roll, args.d20)
      const raw = save.success ? Math.floor(rolled.total / 2) : rolled.total
      const taken = damageTaken({ parts: [{ type: "fire", dice: rolled.parts[0]?.dice ?? [], bonus: 0, total: raw }], total: raw }, defensesOf(t))
      updated.set(t.id, withDamage(t, taken, { types: ["fire"] }).character)
      harm.push({ target: t.id, kind: "damage", dice: rolled.parts[0]?.dice ?? [], sides: 6, bonus: 0, type: "fire", amount: taken })
      facts.push(`${t.name} ${save.success ? "succeeds" : "fails"} DC 15 Dex save (${save.total}) and takes ${taken} Fire damage.`)
    }
    return { characters: characters.map((c) => updated.get(c.id) ?? c), ...(harm.length ? { harm } : {}), facts }
  }

  if (owned.id === "pearl-of-power") {
    const usedSlots = [...(actor.spellSlots ?? [])]
    let slotIdx = -1
    if (args.charges && args.charges >= 1 && args.charges <= 3) {
      if ((usedSlots[args.charges - 1] ?? 0) > 0) slotIdx = args.charges - 1
    } else {
      for (let i = Math.min(2, usedSlots.length - 1); i >= 0; i--) {
        if ((usedSlots[i] ?? 0) > 0) {
          slotIdx = i
          break
        }
      }
    }
    if (slotIdx < 0) return { characters, facts: [], problem: `${actor.name} has no expended spell slot of level 3 or lower to regain with ${name}.` }
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    usedSlots[slotIdx] = Math.max(0, (usedSlots[slotIdx] ?? 0) - 1)
    const { spellSlots: _, ...actorBase } = actor
    const nextActor: T = { ...actorBase, sheet: paid.sheet, ...(usedSlots.some((n) => n > 0) ? { spellSlots: usedSlots } : {}) } as T
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [...paid.facts, `${actor.name} uses ${name} and regains one expended level ${slotIdx + 1} spell slot.`],
    }
  }

  if (owned.id === "pipes-of-haunting") {
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const updated = new Map<string, T>([[actor.id, { ...actor, sheet: paid.sheet }]])
    const facts = [...paid.facts, `${actor.name} plays an eerie tune on ${name} (30-foot radius).`]
    const targetIds = args.targetIds?.length ? args.targetIds : args.targetId ? [args.targetId] : []
    for (const id of targetIds) {
      const t = characters.find((c) => c.id === id)
      if (!t || t.dead || t.id === actor.id) continue
      const save = rollItemSave(t, "wis", 15, ["frightened"], args.roll, args.d20)
      if (!save.success) {
        updated.set(t.id, withCondition(t, { id: "frightened", span: "minute" }).character)
        facts.push(`${t.name} fails DC 15 Wisdom save (${save.total}) and is Frightened for 1 minute.`)
      } else {
        facts.push(`${t.name} succeeds DC 15 Wisdom save (${save.total}) and is immune to ${name} for 24 hours.`)
      }
    }
    return { characters: characters.map((c) => updated.get(c.id) ?? c), facts }
  }

  if (owned.id === "rope-of-entanglement") {
    const mode = args.mode ?? "entangle"
    if (mode === "release") {
      if (!target) return { characters, facts: [], problem: "Choose a Restrained creature to release from Rope of Entanglement." }
      return {
        characters: characters.map((c) => (c.id === target.id ? withoutCondition(c, "restrained").character : c)),
        facts: [`${actor.name} releases ${target.name} from ${name}.`],
      }
    }
    if (mode === "escape") {
      const escaper = target ?? actor
      const ath = checkBonus(escaper as Roller, { kind: "skill", skill: "athletics" })
      const acr = checkBonus(escaper as Roller, { kind: "skill", skill: "acrobatics" })
      const best = Math.max(ath, acr)
      const skillName = ath >= acr ? "Strength (Athletics)" : "Dexterity (Acrobatics)"
      const die = (args.d20 ?? (() => args.roll(20)))()
      const res = resolveCheck({ dice: [die], bonus: best, dc: 15, mode: "normal" })
      if (res.success) {
        return {
          characters: characters.map((c) => (c.id === escaper.id ? withoutCondition(c, "restrained").character : c)),
          facts: [`${escaper.name} succeeds DC 15 ${skillName} check (${res.total}) and escapes ${name}.`],
        }
      }
      return { characters, facts: [`${escaper.name} fails DC 15 ${skillName} check (${res.total}) and remains Restrained by ${name}.`] }
    }
    if (!target || target.dead || target.id === actor.id) return { characters, facts: [], problem: "Choose a creature within 20 feet to entangle with Rope of Entanglement." }
    const save = rollItemSave(target, "dex", 15, ["restrained"], args.roll, args.d20)
    if (!save.success) {
      return {
        characters: characters.map((c) => (c.id === target.id ? withCondition(c, { id: "restrained", span: "lasting" }).character : c)),
        facts: [`${actor.name} commands ${name} at ${target.name}; ${target.name} fails DC 15 Dex save (${save.total}) and is Restrained.`],
      }
    }
    return {
      characters,
      facts: [`${actor.name} commands ${name} at ${target.name}; ${target.name} succeeds DC 15 Dex save (${save.total}) and avoids being entangled.`],
    }
  }

  if (owned.id === "talisman-of-pure-good" || owned.id === "talisman-of-ultimate-evil") {
    const isGood = owned.id === "talisman-of-pure-good"
    const mode = args.mode ?? (isGood ? "rebuke" : "end")
    if (mode === "touch") {
      if (!target || target.dead) return { characters, facts: [], problem: `Choose the creature touching ${name}.` }
      const mType = target.type === "npc" ? blockOf(target as Roller)?.type.toLowerCase() : undefined
      const isFiendOrUndead = mType === "fiend" || mType === "undead"
      const burns = isGood ? isFiendOrUndead : !isFiendOrUndead
      if (!burns) return { characters, facts: [`${target.name} touches ${name} without harm.`] }
      const dmgType: DamageTypeId = isGood ? "radiant" : "necrotic"
      const rolled = rollDamage([{ dice: "8d6", type: dmgType }], args.roll)
      const taken = damageTaken(rolled, defensesOf(target))
      const nextT = withDamage(target, taken, { types: [dmgType] }).character
      return {
        characters: characters.map((c) => (c.id === target.id ? nextT : c)),
        harm: [{ target: target.id, kind: "damage", dice: rolled.parts[0]?.dice ?? [], sides: 6, bonus: 0, type: dmgType, amount: taken }],
        facts: [`${target.name} touches ${name} and takes ${taken} ${dmgType} damage.`],
      }
    }
    if (!target || target.dead || target.id === actor.id) return { characters, facts: [], problem: `Choose a creature on the ground within 120 feet for ${name}.` }
    const held = chargesOf(owned)
    if (!held || held.left < 1) return { characters, facts: [], problem: `${name} has no charges remaining.` }
    const destroyed = held.left === 1
    const nextSheet = destroyed
      ? withEntry(sheet, index, undefined)
      : withEntry(sheet, index, withField(owned, "spent", (owned.spent ?? 0) + 1))
    const mType = target.type === "npc" ? blockOf(target as Roller)?.type.toLowerCase() : undefined
    const disadvantaged = isGood ? mType === "fiend" || mType === "undead" : mType === "celestial"
    const die = args.d20 ?? (() => args.roll(20))
    const check = { kind: "save" as const, ability: "dex" as const }
    const modes = [...saveModesFor(target, check, []).map((m) => m.mode), ...(disadvantaged ? (["disadvantage"] as const) : [])]
    const modeResolved = combineModes(modes)
    const dice = modeResolved === "normal" ? [die()] : [die(), die()]
    const res = resolveCheck({ dice, bonus: checkBonus(target as Roller, check), dc: 20, mode: modeResolved })
    const nextActor: T = { ...actor, sheet: nextSheet }
    const destroyNote = destroyed
      ? isGood
        ? " The talisman disperses into motes of golden light and is destroyed!"
        : " The talisman dissolves into foul-smelling slime and is destroyed!"
      : ` (${held.left - 1} of ${held.max} charges left.)`
    if (!res.success) {
      const slain: T = { ...target, hitPoints: 0, healthPercent: 0, dead: true }
      return {
        characters: characters.map((c) => (c.id === actor.id ? nextActor : c.id === target.id ? slain : c)),
        facts: [`${actor.name} invokes ${name} on ${target.name}; ${target.name} fails DC 20 Dex save (${res.total}), falls into the flaming fissure, and is destroyed!${destroyNote}`],
      }
    }
    const rolled = rollDamage([{ dice: "4d6", type: "psychic" }], args.roll)
    const taken = damageTaken(rolled, defensesOf(target))
    const nextT = withDamage(target, taken, { types: ["psychic"] }).character
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c.id === target.id ? nextT : c)),
      harm: [{ target: target.id, kind: "damage", dice: rolled.parts[0]?.dice ?? [], sides: 6, bonus: 0, type: "psychic", amount: taken }],
      facts: [`${actor.name} invokes ${name} on ${target.name}; ${target.name} succeeds DC 20 Dex save (${res.total}) and takes ${taken} Psychic damage from the ordeal.${destroyNote}`],
    }
  }

  const bookAbility = STAT_BOOK_ABILITY[owned.id]
  if (bookAbility) {
    if ((owned.used?.studied ?? 0) >= 1) return { characters, facts: [], problem: `${name} has lost its magic and will not regain it for a century.` }
    const before = sheet.abilityScores[bookAbility]
    const afterScore = Math.min(30, before + 2)
    const marked = withEntry(sheet, index, withField(owned, "used", { ...owned.used, studied: 1 }))
    const nextSheet: Sheet = { ...marked, abilityScores: { ...marked.abilityScores, [bookAbility]: afterScore } }
    return {
      characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c)),
      facts: [`${actor.name} completes studying ${name} (48 hours over 6 days or fewer): ${bookAbility.toUpperCase()} increases permanently from ${before} to ${afterScore} (max 30), and the book loses its magic for a century.`],
    }
  }

  if (owned.id === "ioun-stone") {
    const variant = owned.variant ?? ""
    if (variant === "Absorption" || variant === "Greater Absorption") {
      const maxSpellLevel = variant === "Greater Absorption" ? 8 : 4
      const spellLevel = Math.max(1, args.charges ?? 1)
      if (spellLevel > maxSpellLevel) return { characters, facts: [], problem: `${name} can only cancel spells of level ${maxSpellLevel} or lower.` }
      const absorbed = owned.used?.absorbed ?? 0
      const remaining = 20 - absorbed
      if (remaining < spellLevel) return { characters, facts: [], problem: `${name} only has ${remaining} spell levels of absorption left (needs ${spellLevel}).` }
      const nextAbsorbed = absorbed + spellLevel
      const burnedOut = nextAbsorbed >= 20
      const nextSheet = burnedOut
        ? withEntry(sheet, index, undefined)
        : withEntry(sheet, index, withField(owned, "used", { ...owned.used, absorbed: nextAbsorbed }))
      return {
        characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c)),
        facts: [
          `${actor.name} uses ${name} as a Reaction to cancel a level ${spellLevel} spell (${20 - nextAbsorbed} of 20 levels left).${burnedOut ? " The stone burns out, turns dull gray, and loses its magic!" : ""}`,
        ],
      }
    }
    if (variant === "Reserve") {
      const mode = args.mode ?? "store"
      const spellLevel = Math.max(1, Math.min(4, args.charges ?? 1))
      const stored = owned.used?.stored ?? 0
      if (mode === "cast") {
        if (stored < spellLevel) return { characters, facts: [], problem: `${name} only has ${stored} stored spell levels (needs ${spellLevel}).` }
        const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, stored: stored - spellLevel }))
        return {
          characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c)),
          facts: [`${actor.name} casts a stored level ${spellLevel} spell from ${name} (${stored - spellLevel} of 4 levels left stored).`],
        }
      }
      if (stored + spellLevel > 4) return { characters, facts: [], problem: `${name} can store at most 4 levels of spells (${stored} currently stored).` }
      const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, stored: stored + spellLevel }))
      return {
        characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c)),
        facts: [`${actor.name} stores a level ${spellLevel} spell in ${name} (${stored + spellLevel} of 4 levels stored).`],
      }
    }
    return { characters, facts: [`${actor.name} tosses ${name} into orbit around their head.`] }
  }

  if (owned.id === "ring-of-spell-storing") {
    const mode = args.mode ?? "store"
    const spellLevel = Math.max(1, Math.min(5, args.charges ?? 1))
    const stored = owned.used?.stored ?? 0
    if (mode === "cast") {
      if (stored < spellLevel) return { characters, facts: [], problem: `${name} only has ${stored} stored spell levels (needs ${spellLevel}).` }
      const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, stored: stored - spellLevel }))
      return {
        characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c)),
        facts: [`${actor.name} casts a stored level ${spellLevel} spell from ${name} (${stored - spellLevel} of 5 levels left stored).`],
      }
    }
    if (stored + spellLevel > 5) return { characters, facts: [], problem: `${name} can hold at most 5 levels of spells (${stored} currently stored).` }
    const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, stored: stored + spellLevel }))
    return {
      characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c)),
      facts: [`${actor.name} stores a level ${spellLevel} spell in ${name} (${stored + spellLevel} of 5 levels stored).`],
    }
  }

  if (owned.id === "ring-of-elemental-command") {
    const mode = args.mode ?? "compel"
    if (mode === "compel") {
      if (!target || target.dead || target.id === actor.id) return { characters, facts: [], problem: "Choose an Elemental within 60 feet for Elemental Compulsion." }
      const mType = target.type === "npc" ? blockOf(target as Roller)?.type.toLowerCase() : undefined
      if (mType && mType !== "elemental") return { characters, facts: [], problem: `${target.name} is not an Elemental.` }
      const save = rollItemSave(target, "wis", 18, ["charmed"], args.roll, args.d20)
      if (!save.success) {
        const charmed = withCondition(target, { id: "charmed", span: "turn" }).character
        return {
          characters: characters.map((c) => (c.id === target.id ? charmed : c)),
          facts: [`${actor.name} uses Elemental Compulsion (${name}) on ${target.name}; ${target.name} fails DC 18 Wisdom save (${save.total}) and is Charmed until start of next turn.`],
        }
      }
      return {
        characters,
        facts: [`${actor.name} uses Elemental Compulsion (${name}) on ${target.name}; ${target.name} succeeds DC 18 Wisdom save (${save.total}).`],
      }
    }
    const ringSpell = found.item.spells?.find((s) => s.id === mode)
    if (!ringSpell) return { characters, facts: [], problem: `${name} has no spell "${mode}".` }
    if (owned.variant && ringSpell.group && owned.variant.toLowerCase() !== ringSpell.group.toLowerCase()) {
      return { characters, facts: [], problem: `${name} (${owned.variant}) cannot cast ${mode} (${ringSpell.group}).` }
    }
    const cost = ringSpell.charges ?? 0
    const held = chargesOf(owned)
    if (cost > 0 && (!held || held.left < cost)) return { characters, facts: [], problem: `${name} has ${held?.left ?? 0} charges left, fewer than ${cost}.` }
    const paid = cost > 0 ? withChargesSpent(sheet, index, cost, args.roll) : { sheet, facts: [] }
    const updated = new Map<string, T>([[actor.id, { ...actor, sheet: paid.sheet }]])
    const harm: Harm[] = []
    const facts = [...paid.facts, `${actor.name} casts ${mode} from ${name} (DC 18; ${cost} ${cost === 1 ? "charge" : "charges"}).`]
    const dmgSpecs: Readonly<Record<string, { dice: string; type: DamageTypeId; ability: AbilityId }>> = {
      "chain-lightning": { dice: "10d8", type: "lightning", ability: "dex" },
      "burning-hands": { dice: "3d6", type: "fire", ability: "dex" },
      fireball: { dice: "8d6", type: "fire", ability: "dex" },
      "fire-storm": { dice: "7d10", type: "fire", ability: "dex" },
      "wall-of-fire": { dice: "5d8", type: "fire", ability: "dex" },
      "ice-storm": { dice: "2d8", type: "bludgeoning", ability: "dex" },
      "wall-of-ice": { dice: "10d6", type: "cold", ability: "dex" },
      tsunami: { dice: "6d10", type: "bludgeoning", ability: "con" },
    }
    const dmg = dmgSpecs[mode]
    const targetIds = args.targetIds?.length ? args.targetIds : args.targetId ? [args.targetId] : []
    if (dmg && targetIds.length) {
      const rolled = rollDamage([{ dice: dmg.dice, type: dmg.type }], args.roll)
      for (const id of targetIds) {
        const t = updated.get(id) ?? characters.find((c) => c.id === id)
        if (!t || t.dead) continue
        const save = rollItemSave(t, dmg.ability, 18, [], args.roll, args.d20)
        const raw = save.success ? Math.floor(rolled.total / 2) : rolled.total
        const taken = damageTaken({ parts: [{ type: dmg.type, dice: rolled.parts[0]?.dice ?? [], bonus: 0, total: raw }], total: raw }, defensesOf(t))
        updated.set(t.id, withDamage(t, taken, { types: [dmg.type] }).character)
        harm.push({ target: t.id, kind: "damage", dice: rolled.parts[0]?.dice ?? [], bonus: 0, type: dmg.type, amount: taken })
        facts.push(`${t.name} ${save.success ? "succeeds" : "fails"} DC 18 ${dmg.ability.toUpperCase()} save (${save.total}) and takes ${taken} ${dmg.type} damage.`)
      }
    }
    return { characters: characters.map((c) => updated.get(c.id) ?? c), ...(harm.length ? { harm } : {}), facts }
  }

  if (owned.id === "necklace-of-prayer-beads") {
    const mode = args.mode ?? "curing"
    if (!PRAYER_BEAD_MODES.has(mode)) return { characters, facts: [], problem: `Unknown bead "${mode}" for ${name}.` }
    if ((owned.used?.[mode] ?? 0) >= 1) return { characters, facts: [], problem: `The ${mode} bead of ${name} cannot be used again until the next dawn.` }
    const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, [mode]: 1 }))
    const updated = new Map<string, T>([[actor.id, { ...actor, sheet: nextSheet }]])
    const harm: Harm[] = []
    const recipient = target && !target.dead ? (updated.get(target.id) ?? target) : updated.get(actor.id)!
    if (mode === "curing") {
      const derived = deriveSheet(sheet)
      const mod = Math.max(derived.abilityModifiers.wis, derived.abilityModifiers.cha)
      // Level 2 Cure Wounds in SRD 5.2.1 = 4d8 + spellcasting mod!
      const rolled = rollDamage([{ dice: "4d8", type: "force" }], args.roll)
      const healAmount = Math.max(1, rolled.total + mod)
      const before = hitPointsOf(recipient)?.current ?? 0
      const healed = withHealing(recipient, healAmount)
      const gained = (hitPointsOf(healed)?.current ?? before) - before
      updated.set(recipient.id, healed)
      harm.push({ target: recipient.id, kind: "healing", dice: rolled.parts[0]?.dice ?? [], sides: 8, bonus: mod, amount: gained })
      return {
        characters: characters.map((c) => updated.get(c.id) ?? c),
        harm,
        facts: [`${actor.name} uses a Bead of Curing (${name}) as a Bonus Action on ${recipient.name}, casting level 2 Cure Wounds to restore ${gained} HP${standingWords(healed)}.`],
      }
    }
    if (mode === "bless") {
      const ids = args.targetIds?.length ? args.targetIds : [recipient.id]
      for (const id of ids) {
        const c = updated.get(id) ?? characters.find((x) => x.id === id)
        if (!c || c.dead) continue
        updated.set(c.id, withSpellEffect(c, { spell: "bless", by: actor.id, turns: 10 }))
      }
      return {
        characters: characters.map((c) => updated.get(c.id) ?? c),
        facts: [`${actor.name} uses a Bead of Blessing (${name}) as a Bonus Action to cast Bless (+1d4 to attacks & saves).`],
      }
    }
    if (mode === "favor") {
      let cured = recipient
      for (const cond of ["charmed", "petrified"] as const) cured = withoutCondition(cured, cond).character
      cured = withoutCondition(cured, "exhaustion").character
      updated.set(recipient.id, cured)
      return {
        characters: characters.map((c) => updated.get(c.id) ?? c),
        facts: [`${actor.name} uses a Bead of Favor (${name}) as a Bonus Action on ${recipient.name}, casting Greater Restoration.`],
      }
    }
    return {
      characters: characters.map((c) => updated.get(c.id) ?? c),
      facts: [`${actor.name} uses a Bead of ${mode} (${name}) as a Bonus Action.`],
    }
  }

  if (owned.id === "wind-fan") {
    const usesBefore = owned.used?.uses ?? 0
    if (usesBefore > 0) {
      const tearRoll = args.roll(100)
      if (tearRoll <= usesBefore * 20) {
        const nextSheet = withEntry(sheet, index, undefined)
        return {
          characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c)),
          facts: [`${actor.name} tries to use ${name} again before dawn (rolled ${tearRoll} <= ${usesBefore * 20}%) — it tears into useless, nonmagical tatters!`],
        }
      }
    }
    const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, uses: usesBefore + 1 }))
    const updated = new Map<string, T>([[actor.id, { ...actor, sheet: nextSheet }]])
    const facts = [`${actor.name} waves ${name}, casting Gust of Wind (60-ft Line, DC 13 Strength save).`]
    const targetIds = args.targetIds?.length ? args.targetIds : args.targetId ? [args.targetId] : []
    for (const id of targetIds) {
      const t = characters.find((c) => c.id === id)
      if (!t || t.dead || t.id === actor.id) continue
      const save = rollItemSave(t, "str", 13, [], args.roll, args.d20)
      facts.push(`${t.name} ${save.success ? "succeeds" : "fails"} DC 13 Strength save (${save.total})${save.success ? "" : " and is pushed 15 feet away"}.`)
    }
    return { characters: characters.map((c) => updated.get(c.id) ?? c), facts }
  }

  if (owned.id === "amulet-of-the-planes") {
    const check = { kind: "skill" as const, skill: "arcana" as const }
    const die = (args.d20 ?? (() => args.roll(20)))()
    const bonus = checkBonus(actor as Roller, check)
    const res = resolveCheck({ dice: [die], bonus, dc: 15, mode: "normal" })
    if (res.success) {
      return {
        characters,
        facts: [`${actor.name} succeeds DC 15 Intelligence (Arcana) check (${res.total}) with ${name} and casts Plane Shift to the named location.`],
      }
    }
    const d100 = args.roll(100)
    const dest =
      d100 <= 60
        ? "a random location on the named plane"
        : d100 <= 70
          ? ["Plane of Air", "Plane of Earth", "Plane of Fire", "Plane of Water", "Feywild", "Shadowfell"][(args.roll(6) - 1) % 6]
          : d100 <= 80
            ? ["Arborea", "Arcadia", "Beastlands", "Bytopia", "Elysium", "Mechanus", "Mount Celestia", "Ysgard"][(args.roll(8) - 1) % 8]
            : d100 <= 90
              ? ["Abyss", "Acheron", "Carceri", "Gehenna", "Hades", "Limbo", "Nine Hells", "Pandemonium"][(args.roll(8) - 1) % 8]
              : "the Astral Plane"
    return {
      characters,
      facts: [`${actor.name} fails DC 15 Intelligence (Arcana) check (${res.total}) with ${name} (d100: ${d100}) — everyone within 15 feet travels to ${dest}!`],
    }
  }

  if (owned.id === "cubic-gate") {
    const mode = args.mode ?? "gate"
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    return {
      characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: paid.sheet } : c)),
      facts: [
        ...paid.facts,
        mode === "plane-shift"
          ? `${actor.name} presses a side of ${name} twice to cast Plane Shift to the keyed plane.`
          : `${actor.name} presses a side of ${name} to cast Gate, opening a portal to the keyed plane.`,
      ],
    }
  }

  if (owned.id === "hat-of-disguise") {
    const disguised = actor.spellEffects?.some((e) => e.spell === "item:hat-of-disguise:disguised")
    const nextActor: T = disguised
      ? ({ ...actor, spellEffects: (actor.spellEffects ?? []).filter((e) => e.spell !== "item:hat-of-disguise:disguised") } as T)
      : withSpellEffect(actor, { spell: "item:hat-of-disguise:disguised", by: actor.id })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [`${actor.name} uses ${name} to ${disguised ? "drop their Disguise Self illusion" : "cast Disguise Self"}.`],
    }
  }

  if (owned.id === "hat-of-many-spells") {
    if ((owned.used?.["Unknown Spell"] ?? 0) >= 1) return { characters, facts: [], problem: `${name}'s Unknown Spell cannot be used again until a Short or Long Rest.` }
    const spellLevel = Math.max(1, Math.min(9, args.charges ?? 1))
    const dc = 10 + spellLevel
    const check = { kind: "skill" as const, skill: "arcana" as const }
    const die = (args.d20 ?? (() => args.roll(20)))()
    const res = resolveCheck({ dice: [die], bonus: checkBonus(actor as Roller, check), dc, mode: "normal" })
    if (res.success) {
      const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, "Unknown Spell": 1 }))
      return {
        characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c)),
        facts: [`${actor.name} succeeds DC ${dc} Intelligence (Arcana) check (${res.total}) with ${name} and pulls an unknown level ${spellLevel} Wizard spell from the hat!`],
      }
    }
    const d100 = args.roll(100)
    let nextActor: T = actor
    let outcome: string
    if (d100 <= 50) {
      const randomSpells = [
        "Enlarge/Reduce (enlarge)",
        "Enlarge/Reduce (reduce)",
        "Faerie Fire",
        "Fireball",
        "Gust of Wind",
        "Invisibility (self)",
        "Lightning Bolt",
        "Phantasmal Force",
        "Polymorph",
        "Stinking Cloud",
      ]
      outcome = `casts ${randomSpells[(args.roll(10) - 1) % 10]} randomly`
    } else if (d100 <= 55) {
      nextActor = withCondition(actor, { id: "stunned", span: "turn" }).character
      outcome = "is Stunned until end of next turn"
    } else if (d100 <= 60) {
      outcome = "releases a harmless swarm of butterflies in a 10-foot Cube for 1 minute"
    } else if (d100 <= 65) {
      outcome = `pulls ${["a vial of Acid", "a flask of Alchemist's Fire", "a Crowbar", "a lit Torch"][(args.roll(4) - 1) % 4]} from the hat`
    } else if (d100 <= 70) {
      nextActor = withCondition(actor, { id: "poisoned", span: "lasting" }).character
      outcome = "suffers magic sickness and is Poisoned for 1 hour"
    } else if (d100 <= 75) {
      nextActor = withCondition(actor, { id: "petrified", span: "turn" }).character
      outcome = "is Petrified until end of next turn"
    } else if (d100 <= 80) {
      outcome = `pulls ${["a Dagger", "a Rope with Grappling Hook", "a bag of Caltrops", "a 50 GP gem"][(args.roll(4) - 1) % 4]} from the hat`
    } else if (d100 <= 85) {
      outcome = `summons an uncontrolled ${["Camel", "Constrictor Snake", "Elephant", "Mule"][(args.roll(4) - 1) % 4]} for 1 hour`
    } else if (d100 <= 90) {
      outcome = "releases a Hostile Swarm of Bats that attacks them"
    } else if (d100 <= 95) {
      outcome = "opens a 10-foot two-way planar portal until end of next turn"
    } else {
      const r = args.roll(6)
      outcome = `pulls a temporary ${r <= 3 ? "Common" : r <= 5 ? "Uncommon" : "Rare"} magic item (1 hour)`
    }
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [`${actor.name} fails DC ${dc} Intelligence (Arcana) check (${res.total}) with ${name} (d100: ${d100}): ${outcome}.`],
    }
  }

  if (owned.id === "candle-of-invocation") {
    const mode = args.mode ?? "light"
    const burned = owned.used?.minutes ?? 0
    if (mode === "gate") {
      if (burned > 0) return { characters, facts: [], problem: `${name} can only cast Gate when lit for the first time.` }
      const d100 = args.roll(100)
      const plane =
        d100 <= 5 ? "Abyss" : d100 <= 10 ? "Acheron" : d100 <= 17 ? "Arborea" : d100 <= 25 ? "Arcadia" : d100 <= 33 ? "Beastlands"
          : d100 <= 41 ? "Bytopia" : d100 <= 46 ? "Carceri" : d100 <= 54 ? "Elysium" : d100 <= 59 ? "Gehenna" : d100 <= 64 ? "Hades"
            : d100 <= 69 ? "Limbo" : d100 <= 77 ? "Mechanus" : d100 <= 85 ? "Mount Celestia" : d100 <= 90 ? "Nine Hells" : d100 <= 95 ? "Pandemonium" : "Ysgard"
      const nextSheet = withEntry(sheet, index, undefined)
      return {
        characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c)),
        facts: [`${actor.name} lights ${name} for the first time to cast Gate to ${plane} (d100: ${d100}), destroying the candle.`],
      }
    }
    const lit = actor.spellEffects?.some((e) => e.spell === "item:candle-of-invocation:lit")
    if (lit) {
      const minutesUsed = Math.max(1, args.charges ?? 1)
      const nextBurned = burned + minutesUsed
      const destroyed = nextBurned >= 240
      const nextSheet = destroyed ? withEntry(sheet, index, undefined) : withEntry(sheet, index, withField(owned, "used", { ...owned.used, minutes: nextBurned }))
      const nextActor: T = { ...actor, sheet: nextSheet, spellEffects: (actor.spellEffects ?? []).filter((e) => e.spell !== "item:candle-of-invocation:lit") } as T
      return {
        characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
        facts: [`${actor.name} snuffs out ${name} (${Math.max(0, 240 - nextBurned)} of 240 burn minutes left).${destroyed ? " The candle is spent and destroyed." : ""}`],
      }
    }
    const nextActor: T = withSpellEffect(actor, { spell: "item:candle-of-invocation:lit", by: actor.id })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [`${actor.name} lights ${name} (30-ft Dim Light: Advantage on D20 Tests, and Clerics/Druids cast prepared level 1 spells without slots).`],
    }
  }

  if (owned.id === "dragon-orb") {
    const mode = args.mode ?? "control"
    const controlled = actor.spellEffects?.some((e) => e.spell === "item:dragon-orb:controlled")
    if (mode === "control") {
      const save = rollItemSave(actor, "cha", 15, ["charmed"], args.roll, args.d20)
      if (save.success) {
        const nextActor: T = withSpellEffect(actor, { spell: "item:dragon-orb:controlled", by: actor.id })
        return {
          characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
          facts: [`${actor.name} peers into ${name}, succeeds DC 15 Charisma save (${save.total}), and gains control of the orb.`],
        }
      }
      const nextActor: T = withCondition(actor, { id: "charmed", span: "lasting" }).character
      return {
        characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
        facts: [`${actor.name} peers into ${name}, fails DC 15 Charisma save (${save.total}), and is Charmed by the orb (cannot voluntarily end Attunement; subject to DC 18 Suggestion).`],
      }
    }
    if (!controlled) return { characters, facts: [], problem: `${actor.name} must control ${name} (DC 15 Charisma save) before using its powers.` }
    if (mode === "call-dragons") {
      if ((owned.used?.["call-dragons"] ?? 0) >= 1) return { characters, facts: [], problem: `${name}'s Call Dragons cannot be used again for 1 hour.` }
      const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, "call-dragons": 1 }))
      return {
        characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c)),
        facts: [`${actor.name} uses ${name} to send a 40-mile telepathic call compelling chromatic dragons toward the orb.`],
      }
    }
    const costMap: Readonly<Record<string, number>> = { "cure-wounds": 4, daylight: 1, "death-ward": 2, "detect-magic": 0, scrying: 3 }
    const cost = costMap[mode]
    if (cost === undefined) return { characters, facts: [], problem: `Unknown mode "${mode}" for ${name}.` }
    const held = chargesOf(owned)
    if (cost > 0 && (!held || held.left < cost)) return { characters, facts: [], problem: `${name} has ${held?.left ?? 0} charges left, fewer than ${cost}.` }
    const paid = cost > 0 ? withChargesSpent(sheet, index, cost, args.roll) : { sheet, facts: [] }
    const updated = new Map<string, T>([[actor.id, { ...actor, sheet: paid.sheet }]])
    const harm: Harm[] = []
    if (mode === "cure-wounds") {
      const recipient = target && !target.dead ? (updated.get(target.id) ?? target) : updated.get(actor.id)!
      const rolled = rollDamage([{ dice: "18d8", type: "force" }], args.roll)
      const before = hitPointsOf(recipient)?.current ?? 0
      const healed = withHealing(recipient, rolled.total)
      const gained = (hitPointsOf(healed)?.current ?? before) - before
      updated.set(recipient.id, healed)
      harm.push({ target: recipient.id, kind: "healing", dice: rolled.parts[0]?.dice ?? [], sides: 8, bonus: 0, amount: gained })
      return {
        characters: characters.map((c) => updated.get(c.id) ?? c),
        harm,
        facts: [...paid.facts, `${actor.name} casts level 9 Cure Wounds from ${name} on ${recipient.name}, restoring ${gained} HP${standingWords(healed)}.`],
      }
    }
    if (mode === "death-ward") {
      const recipient = target && !target.dead ? (updated.get(target.id) ?? target) : updated.get(actor.id)!
      updated.set(recipient.id, withSpellEffect(recipient, { spell: "death-ward", by: actor.id }))
      return {
        characters: characters.map((c) => updated.get(c.id) ?? c),
        facts: [...paid.facts, `${actor.name} casts Death Ward from ${name} on ${recipient.name}.`],
      }
    }
    return {
      characters: characters.map((c) => updated.get(c.id) ?? c),
      facts: [...paid.facts, `${actor.name} casts ${mode} from ${name}${mode === "scrying" ? " (DC 18)" : ""}.`],
    }
  }

  if (owned.id === "dimensional-shackles") {
    const mode = args.mode ?? "bind"
    if (mode === "remove") {
      if (!target) return { characters, facts: [], problem: "Choose the bound creature to remove Dimensional Shackles from." }
      const nextT: T = { ...target, spellEffects: (target.spellEffects ?? []).filter((e) => e.spell !== "item:dimensional-shackles:bound") } as T
      return {
        characters: characters.map((c) => (c.id === target.id ? nextT : c)),
        facts: [`${actor.name} removes ${name} from ${target.name}.`],
      }
    }
    if (mode === "break") {
      const breaker = target ?? actor
      const die = (args.d20 ?? (() => args.roll(20)))()
      const res = resolveCheck({ dice: [die], bonus: checkBonus(breaker as Roller, { kind: "skill", skill: "athletics" }), dc: 30, mode: "normal" })
      if (res.success) {
        const nextSheet = withEntry(sheet, index, undefined)
        const updated = new Map<string, T>([[actor.id, { ...actor, sheet: nextSheet }]])
        const cur = updated.get(breaker.id) ?? breaker
        updated.set(breaker.id, { ...cur, spellEffects: (cur.spellEffects ?? []).filter((e) => e.spell !== "item:dimensional-shackles:bound") } as T)
        return {
          characters: characters.map((c) => updated.get(c.id) ?? c),
          facts: [`${breaker.name} succeeds DC 30 Strength (Athletics) check (${res.total}), breaking free and destroying ${name}!`],
        }
      }
      return {
        characters,
        facts: [`${breaker.name} fails DC 30 Strength (Athletics) check (${res.total}) to break ${name} (cannot try again for 30 days).`],
      }
    }
    if (!target || target.dead) return { characters, facts: [], problem: "Choose an Incapacitated creature to bind with Dimensional Shackles." }
    const isIncap = target.conditions?.some((c) => c.id === "incapacitated" || c.id === "paralyzed" || c.id === "petrified" || c.id === "stunned" || c.id === "unconscious")
    if (!isIncap) return { characters, facts: [], problem: `${target.name} must have the Incapacitated condition to be bound with ${name}.` }
    const bound = withSpellEffect(target, { spell: "item:dimensional-shackles:bound", by: actor.id })
    return {
      characters: characters.map((c) => (c.id === target.id ? bound : c)),
      facts: [`${actor.name} locks ${name} onto ${target.name}, preventing teleportation and planar travel.`],
    }
  }

  if (owned.id === "eversmoking-bottle") {
    const open = actor.spellEffects?.some((e) => e.spell === "item:eversmoking-bottle:open")
    const nextActor: T = open
      ? ({ ...actor, spellEffects: (actor.spellEffects ?? []).filter((e) => e.spell !== "item:eversmoking-bottle:open") } as T)
      : withSpellEffect(actor, { spell: "item:eversmoking-bottle:open", by: actor.id })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [
        open
          ? `${actor.name} closes ${name}; the Heavily Obscured smoke cloud stops expanding and disperses in 10 minutes.`
          : `${actor.name} opens ${name}; thick Heavily Obscured smoke billows out in a 60-foot Emanation (+10 ft/min up to 120 ft).`,
      ],
    }
  }

  if (owned.id === "lantern-of-revealing") {
    const lit = actor.spellEffects?.some((e) => e.spell === "item:lantern-of-revealing:lit")
    const nextActor: T = lit
      ? ({ ...actor, spellEffects: (actor.spellEffects ?? []).filter((e) => e.spell !== "item:lantern-of-revealing:lit") } as T)
      : withSpellEffect(actor, { spell: "item:lantern-of-revealing:lit", by: actor.id })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [
        lit
          ? `${actor.name} lowers the hood of ${name} (Dim Light 5 ft).`
          : `${actor.name} lights ${name} (Bright Light 30 ft revealing Invisible creatures and objects, Dim Light 30 ft beyond).`,
      ],
    }
  }

  if (owned.id === "sphere-of-annihilation" || owned.id === "talisman-of-the-sphere") {
    const mode = args.mode ?? (target && target.id !== actor.id ? "move" : "control")
    const hasTalisman =
      owned.id === "talisman-of-the-sphere" ||
      (sheet.items ?? []).some((item) => item.id === "talisman-of-the-sphere" && isActive(sheet, item))
    if (mode === "rift") {
      const d100 = args.roll(100)
      const outcome =
        d100 <= 50
          ? "The Sphere of Annihilation is destroyed."
          : d100 <= 85
            ? "The sphere moves through the portal or extradimensional space."
            : "A spatial rift sends the sphere and every creature and object within 180 feet to a random plane of existence!"
      return { characters, facts: [`Sphere of Annihilation planar interaction (d100: ${d100}): ${outcome}`] }
    }
    if (mode === "control") {
      const check = { kind: "skill" as const, skill: "arcana" as const }
      const die = args.d20 ?? (() => args.roll(20))
      const dice = hasTalisman ? [die(), die()] : [die()]
      const res = resolveCheck({ dice, bonus: checkBonus(actor as Roller, check), dc: 25, mode: hasTalisman ? "advantage" : "normal" })
      if (res.success) {
        const nextActor: T = withSpellEffect(actor, { spell: "item:sphere-of-annihilation:controlled", by: actor.id, turns: 1 })
        return {
          characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
          facts: [`${actor.name} succeeds DC 25 Intelligence (Arcana) check (${res.total}${hasTalisman ? ", with Talisman Advantage" : ""}) and controls the Sphere of Annihilation until start of next turn.`],
        }
      }
      return {
        characters,
        facts: [`${actor.name} fails DC 25 Intelligence (Arcana) check (${res.total}); the Sphere of Annihilation moves 10 feet toward ${actor.name}.`],
      }
    }
    const intMod = deriveSheet(sheet).abilityModifiers.int
    const moveFeet = hasTalisman ? Math.max(10, 10 + 10 * intMod) : Math.max(5, 5 * intMod)
    const targetIds = args.targetIds?.length ? args.targetIds : args.targetId ? [args.targetId] : []
    const rolled = rollDamage([{ dice: "8d10", type: "force" }], args.roll)
    const updated = new Map<string, T>()
    const harm: Harm[] = []
    const facts = [`${actor.name} moves the Sphere of Annihilation up to ${moveFeet} feet${hasTalisman ? " (with Talisman of the Sphere)" : ""}.`]
    for (const id of targetIds) {
      const t = characters.find((c) => c.id === id)
      if (!t || t.dead) continue
      const save = rollItemSave(t, "dex", 19, [], args.roll, args.d20)
      if (!save.success) {
        const taken = damageTaken(rolled, defensesOf(t))
        let nextT = withDamage(t, taken, { types: ["force"] }).character
        const obliterated = (nextT.hitPoints ?? 0) <= 0
        if (obliterated) nextT = { ...nextT, hitPoints: 0, healthPercent: 0, dead: true }
        updated.set(t.id, nextT)
        harm.push({ target: t.id, kind: "damage", dice: rolled.parts[0]?.dice ?? [], sides: 10, bonus: 0, type: "force", amount: taken })
        facts.push(`${t.name} fails DC 19 Dex save (${save.total}) and takes ${taken} Force damage${obliterated ? " — obliterated with no physical remains!" : ""}.`)
      } else {
        facts.push(`${t.name} succeeds DC 19 Dex save (${save.total}) and evades the Sphere of Annihilation.`)
      }
    }
    return { characters: characters.map((c) => updated.get(c.id) ?? c), ...(harm.length ? { harm } : {}), facts }
  }

  const ELEMENTAL_SUMMONERS: Readonly<Record<string, string>> = {
    "bowl-of-commanding-water-elementals": "Water Elemental",
    "brazier-of-commanding-fire-elementals": "Fire Elemental",
    "censer-of-controlling-air-elementals": "Air Elemental",
    "stone-of-controlling-earth-elementals": "Earth Elemental",
  }
  if (ELEMENTAL_SUMMONERS[owned.id]) {
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const elemName = ELEMENTAL_SUMMONERS[owned.id]
    const nextActor: T = withSpellEffect({ ...actor, sheet: paid.sheet }, { spell: `item:${owned.id}:summoned`, by: actor.id, turns: 600 })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [...paid.facts, `${actor.name} uses ${name} to summon a ${elemName} (obeys commands for 1 hour, acts right after ${actor.name} on Initiative).`],
    }
  }

  if (owned.id === "elemental-gem") {
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const v = (args.mode ?? owned.variant ?? "fire").toLowerCase()
    const elemName =
      v.includes("air") || v.includes("sapphire")
        ? "Air Elemental"
        : v.includes("water") || v.includes("emerald")
          ? "Water Elemental"
          : v.includes("earth") || v.includes("diamond")
            ? "Earth Elemental"
            : "Fire Elemental"
    const nextActor: T = withSpellEffect({ ...actor, sheet: paid.sheet }, { spell: "item:elemental-gem:summoned", by: actor.id, turns: 600 })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [...paid.facts, `${actor.name} breaks the ${name}, summoning a ${elemName} for 1 hour (gem becomes nonmagical).`],
    }
  }

  if (owned.id === "ring-of-djinni-summoning") {
    if ((owned.used?.djinni ?? 0) >= 1) return { characters, facts: [], problem: `${name} cannot summon the Djinni again for 24 hours.` }
    const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, djinni: 1 }))
    const nextActor: T = withSpellEffect({ ...actor, sheet: nextSheet }, { spell: "item:ring-of-djinni-summoning:summoned", by: actor.id, turns: 600 })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [`${actor.name} activates ${name} and summons a Friendly Djinni within 120 feet (Concentration, up to 1 hour).`],
    }
  }

  if (owned.id === "bag-of-tricks") {
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const color = (args.mode ?? owned.variant ?? "gray").toLowerCase()
    const tables: Readonly<Record<string, readonly string[]>> = {
      gray: ["Weasel", "Giant Rat", "Badger", "Boar", "Panther", "Giant Badger", "Dire Wolf", "Giant Elk"],
      rust: ["Rat", "Owl", "Mastiff", "Goat", "Giant Goat", "Giant Boar", "Lion", "Brown Bear"],
      tan: ["Jackal", "Ape", "Baboon", "Axe Beak", "Black Bear", "Giant Weasel", "Giant Hyena", "Tiger"],
    }
    const list = tables[color] ?? tables.gray
    const rolled = args.roll(8)
    const creature = list[(rolled - 1) % list.length]
    const nextActor: T = withSpellEffect({ ...actor, sheet: paid.sheet }, { spell: "item:bag-of-tricks:summoned", by: actor.id })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [...paid.facts, `${actor.name} pulls a fuzzy object from the ${color} ${name} (1d8: ${rolled}), summoning a Friendly ${creature} until next dawn!`],
    }
  }

  if (owned.id === "horn-of-valhalla") {
    if ((owned.used?.blown ?? 0) >= 1) return { characters, facts: [], problem: `${name} cannot be used again until 7 days have passed.` }
    const variant = owned.variant ?? "Silver"
    const derived = deriveSheet(sheet)
    const specs: Readonly<Record<string, { count: number; met: boolean; req: string }>> = {
      Silver: { count: 2, met: true, req: "none" },
      Brass: { count: 3, met: derived.weaponProficiencies.some((w) => w.category === "simple"), req: "Simple weapons proficiency" },
      Bronze: { count: 4, met: derived.armorTraining.includes("medium"), req: "Medium armor training" },
      Iron: { count: 5, met: derived.weaponProficiencies.some((w) => w.category === "martial"), req: "Martial weapons proficiency" },
    }
    const spec = specs[variant] ?? specs.Silver
    const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, blown: 1 }))
    const nextActor: T = withSpellEffect({ ...actor, sheet: nextSheet }, { spell: "item:horn-of-valhalla:summoned", by: actor.id, turns: 600 })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [
        `${actor.name} blows ${name} (${variant}), summoning ${spec.count} Berserker spirits from Ysgard (Charmed & Frightened Immune, 1 hour). ${spec.met ? "They are Friendly and obey commands." : `${actor.name} lacks ${spec.req} — the spirits are Hostile and attack ${actor.name}!`}`,
      ],
    }
  }

  if (owned.id === "pipes-of-the-sewers") {
    const mode = args.mode ?? (target && target.id !== actor.id ? "sway" : "call")
    if (mode === "sway") {
      if (!target || target.dead || target.id === actor.id) return { characters, facts: [], problem: "Choose a Swarm of Rats within 30 feet to sway with Pipes of the Sewers." }
      const save = rollItemSave(target, "wis", 15, [], args.roll, args.d20)
      if (!save.success) {
        const swayed = withSpellEffect(target, { spell: "item:pipes-of-the-sewers:friendly", by: actor.id })
        return {
          characters: characters.map((c) => (c.id === target.id ? swayed : c)),
          facts: [`${target.name} fails DC 15 Wisdom save (${save.total}) against ${name} and becomes Friendly while ${actor.name} keeps playing.`],
        }
      }
      return {
        characters,
        facts: [`${target.name} succeeds DC 15 Wisdom save (${save.total}) against ${name} and is immune for 24 hours.`],
      }
    }
    const count = Math.max(1, Math.min(3, args.charges ?? 1))
    const held = chargesOf(owned)
    if (!held || held.left < count) return { characters, facts: [], problem: `${name} has ${held?.left ?? 0} charges left, fewer than ${count}.` }
    const paid = withChargesSpent(sheet, index, count, args.roll)
    return {
      characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: paid.sheet } : c)),
      facts: [...paid.facts, `${actor.name} plays ${name} and expends ${count} ${count === 1 ? "charge" : "charges"}, calling forth ${count} Swarm${count === 1 ? "" : "s"} of Rats.`],
    }
  }

  if (owned.id === "figurine-of-wondrous-power") {
    const variant = owned.variant ?? "Silver Raven"
    const mode = args.mode ?? "summon"
    if (variant === "Goat of Terror" && mode === "terror") {
      const targetIds = args.targetIds?.length ? args.targetIds : args.targetId ? [args.targetId] : []
      const updated = new Map<string, T>()
      const facts = [`${name} (${variant}) radiates a 30-foot Emanation of terror.`]
      for (const id of targetIds) {
        const t = characters.find((c) => c.id === id)
        if (!t || t.dead || t.id === actor.id) continue
        const save = rollItemSave(t, "wis", 15, ["frightened"], args.roll, args.d20)
        if (!save.success) {
          updated.set(t.id, withCondition(t, { id: "frightened", span: "minute" }).character)
          facts.push(`${t.name} fails DC 15 Wisdom save (${save.total}) and is Frightened for 1 minute.`)
        } else {
          facts.push(`${t.name} succeeds DC 15 Wisdom save (${save.total}) and is immune for 24 hours.`)
        }
      }
      return { characters: characters.map((c) => updated.get(c.id) ?? c), facts }
    }
    if (variant === "Goat of Traveling") {
      const hours = Math.max(1, args.charges ?? 1)
      const held = chargesOf(owned)
      if (!held || held.left < hours) return { characters, facts: [], problem: `${name} (${variant}) has ${held?.left ?? 0} of 24 hours left.` }
      const paid = withChargesSpent(sheet, index, hours, args.roll)
      return {
        characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: paid.sheet } : c)),
        facts: [...paid.facts, `${actor.name} activates ${name} (${variant}) as a Riding Horse for ${hours} hour(s) (${held.left - hours} of 24 charges left).`],
      }
    }
    if ((owned.used?.cooldown ?? 0) >= 1) return { characters, facts: [], problem: `${name} (${variant}) is on cooldown and cannot be used yet.` }
    const table: Readonly<Record<string, { form: string; hours: number; days: number; note?: string }>> = {
      "Bronze Griffon": { form: "Griffon", hours: 6, days: 5 },
      "Ebony Fly": { form: "Giant Fly", hours: 12, days: 2 },
      "Golden Lions": { form: "Lion", hours: 1, days: 7 },
      "Goat of Terror": { form: "Giant Goat (horns: +1 Lance & +2 Longsword, 30-ft DC 15 Wis Frightened aura)", hours: 3, days: 15 },
      "Goat of Travail": { form: "Giant Goat", hours: 3, days: 30 },
      "Marble Elephant": { form: "Elephant", hours: 24, days: 7 },
      "Obsidian Steed": { form: "Nightmare", hours: 24, days: 5 },
      "Onyx Dog": { form: "Mastiff (Int 8, Common, Blindsight 60 ft)", hours: 6, days: 7 },
      "Serpentine Owl": { form: "Giant Owl (telepathy any range on same plane)", hours: 8, days: 2 },
      "Silver Raven": { form: "Raven (casts Animal Messenger on it)", hours: 12, days: 2 },
    }
    const info = table[variant] ?? table["Silver Raven"]
    const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, cooldown: 1 }))
    const hades = variant === "Obsidian Steed" && args.roll(100) <= 10
    const nextActor: T = withSpellEffect({ ...actor, sheet: nextSheet }, { spell: "item:figurine-of-wondrous-power:summoned", by: actor.id })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [
        `${actor.name} throws ${name} (${variant}): becomes a ${info.form} for up to ${info.hours} hours (cooldown: ${info.days} days).${hades ? " The Nightmare ignores orders — mounting it transports rider and steed to Hades!" : ""}`,
      ],
    }
  }

  if (owned.id === "feather-token") {
    const variant = owned.variant ?? "Whip"
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const nextActor: T = { ...actor, sheet: paid.sheet }
    if (variant === "Whip") {
      if (target && !target.dead && target.id !== actor.id) {
        const d20Val = (args.d20 ?? (() => args.roll(20)))()
        const total = d20Val + 9
        const targetAc = target.sheet ? deriveSheet(target.sheet).armorClass : (blockOf(target as Roller)?.ac ?? 10)
        const hit = d20Val === 20 || (d20Val !== 1 && total >= targetAc)
        if (!hit) {
          return {
            characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
            facts: [...paid.facts, `${actor.name} throws ${name} (Whip): floating whip attacks ${target.name} (${total} vs AC ${targetAc}) and misses.`],
          }
        }
        const rolled = rollDamage([{ dice: "1d6 + 5", type: "force" }], args.roll, d20Val === 20)
        const taken = damageTaken(rolled, defensesOf(target))
        const nextT = withDamage(target, taken, { types: ["force"] }).character
        return {
          characters: characters.map((c) => (c.id === actor.id ? nextActor : c.id === target.id ? nextT : c)),
          harm: [{ target: target.id, kind: "damage", dice: rolled.parts[0]?.dice ?? [], sides: 6, bonus: 5, type: "force", amount: taken }],
          facts: [...paid.facts, `${actor.name} throws ${name} (Whip): floating whip hits ${target.name} (${total} vs AC ${targetAc}) for ${taken} Force damage (lasts 1 hour).`],
        }
      }
      return {
        characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
        facts: [...paid.facts, `${actor.name} throws ${name} (Whip), conjuring a floating whip (+9 melee spell attack, 1d6 + 5 Force, 1 hour).`],
      }
    }
    const descriptions: Readonly<Record<string, string>> = {
      Anchor: "immobilizes a boat or ship for 24 hours",
      Bird: "summons a non-attacking multicolored Roc mount (carries 500 lb at 16 mph)",
      Fan: "summons a floating fan increasing a ship's speed by 5 mph for 8 hours",
      "Swan Boat": "summons a 50-ft self-propelled Swan Boat (6 mph) for 24 hours",
      Tree: "causes a 60-ft nonmagical oak tree to spring up outdoors",
    }
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [...paid.facts, `${actor.name} uses ${name} (${variant}): ${descriptions[variant] ?? "triggers its magic"}.`],
    }
  }

  if (owned.id === "horseshoes-of-speed" || owned.id === "horseshoes-of-a-zephyr") {
    const mount = target && !target.dead ? target : actor
    const key = owned.id === "horseshoes-of-speed" ? "item:horseshoes-of-speed:affixed" : "item:horseshoes-of-a-zephyr:affixed"
    const affixed = mount.spellEffects?.some((e) => e.spell === key)
    const nextMount: T = affixed
      ? ({ ...mount, spellEffects: (mount.spellEffects ?? []).filter((e) => e.spell !== key) } as T)
      : withSpellEffect(mount, { spell: key, by: actor.id, ...(owned.id === "horseshoes-of-speed" ? { amount: 30 } : {}) })
    return {
      characters: characters.map((c) => (c.id === mount.id ? nextMount : c)),
      facts: [
        affixed
          ? `${actor.name} removes ${name} from ${mount.name}.`
          : owned.id === "horseshoes-of-speed"
            ? `${actor.name} affixes ${name} to ${mount.name}, increasing its Speed by 30 feet.`
            : `${actor.name} affixes ${name} to ${mount.name}: floats 4 inches above ground, crosses water/lava, leaves no tracks, ignores Difficult Terrain, travels 12h/day without Exhaustion.`,
      ],
    }
  }

  if (owned.id === "iron-flask") {
    const occupied = (owned.used?.occupied ?? 0) >= 1
    const mode = args.mode ?? (occupied ? "release" : "trap")
    if (mode === "release") {
      if (!occupied) return { characters, facts: [], problem: `${name} is empty.` }
      const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, occupied: 0 }))
      const updated = new Map<string, T>([[actor.id, { ...actor, sheet: nextSheet }]])
      if (target) {
        updated.set(target.id, { ...target, spellEffects: (target.spellEffects ?? []).filter((e) => e.spell !== "item:iron-flask:trapped") } as T)
      }
      return {
        characters: characters.map((c) => updated.get(c.id) ?? c),
        facts: [`${actor.name} unstoppers ${name} and releases the trapped creature${target ? ` (${target.name})` : ""}, which obeys commands for 1 hour.`],
      }
    }
    if (occupied) return { characters, facts: [], problem: `${name} already holds a creature (max 1).` }
    if (!target || target.dead || target.id === actor.id) return { characters, facts: [], problem: "Choose an extraplanar creature within 60 feet to trap in Iron Flask." }
    const save = rollItemSave(target, "wis", 17, [], args.roll, args.d20)
    if (!save.success) {
      const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, occupied: 1 }))
      const trapped = withSpellEffect(target, { spell: "item:iron-flask:trapped", by: actor.id, away: true })
      return {
        characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c.id === target.id ? trapped : c)),
        facts: [`${actor.name} opens ${name} at ${target.name}; ${target.name} fails DC 17 Wisdom save (${save.total}) and is trapped inside the flask!`],
      }
    }
    return {
      characters,
      facts: [`${actor.name} opens ${name} at ${target.name}; ${target.name} succeeds DC 17 Wisdom save (${save.total}) and resists the flask.`],
    }
  }

  if (owned.id === "mirror-of-life-trapping") {
    const mode = args.mode ?? (target && target.id !== actor.id ? "trap" : "activate")
    if (mode === "activate") {
      const on = actor.spellEffects?.some((e) => e.spell === "item:mirror-of-life-trapping:active")
      const nextActor: T = on
        ? ({ ...actor, spellEffects: (actor.spellEffects ?? []).filter((e) => e.spell !== "item:mirror-of-life-trapping:active") } as T)
        : withSpellEffect(actor, { spell: "item:mirror-of-life-trapping:active", by: actor.id })
      return {
        characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
        facts: [`${actor.name} ${on ? "deactivates" : "activates"} ${name}.`],
      }
    }
    if (mode === "release" || mode === "shatter") {
      const nextSheet =
        mode === "shatter"
          ? withEntry(sheet, index, undefined)
          : withEntry(sheet, index, withField(owned, "used", { ...owned.used, cells: Math.max(0, (owned.used?.cells ?? 0) - 1) }))
      return {
        characters: characters.map((c) => {
          const base = c.id === actor.id ? ({ ...c, sheet: nextSheet } as T) : c
          if (mode === "shatter" || (target && c.id === target.id)) {
            return { ...base, spellEffects: (base.spellEffects ?? []).filter((e) => e.spell !== "item:mirror-of-life-trapping:trapped") } as T
          }
          return base
        }),
        facts: [
          mode === "shatter"
            ? `${name} shatters and is destroyed, freeing every trapped creature!`
            : `${actor.name} speaks the release command word on ${name}, freeing ${target?.name ?? "a prisoner"}.`,
        ],
      }
    }
    if (!target || target.dead || target.id === actor.id) return { characters, facts: [], problem: "Choose a creature within 30 feet looking into Mirror of Life Trapping." }
    const isConstruct = target.type === "npc" && blockOf(target as Roller)?.type.toLowerCase() === "construct"
    if (isConstruct) {
      return { characters, facts: [`${target.name} (Construct) succeeds automatically against ${name}.`] }
    }
    const save = rollItemSave(target, "cha", 15, [], args.roll, args.d20)
    if (!save.success) {
      const cells = Math.min(12, (owned.used?.cells ?? 0) + 1)
      const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, cells }))
      const trapped = withSpellEffect(target, { spell: "item:mirror-of-life-trapping:trapped", by: actor.id, away: true })
      return {
        characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c.id === target.id ? trapped : c)),
        facts: [`${target.name} fails DC 15 Charisma save (${save.total}) and is trapped in one of ${name}'s 12 extradimensional cells (${cells}/12 occupied)!`],
      }
    }
    return {
      characters,
      facts: [`${target.name} succeeds DC 15 Charisma save (${save.total}) and avoids being trapped in ${name}.`],
    }
  }

  if (owned.id === "bag-of-devouring") {
    const mode = args.mode ?? "reach"
    const subject = target ?? actor
    if (mode === "devour") {
      if (!subject.spellEffects?.some((e) => e.spell === "item:bag-of-devouring:inside")) {
        return { characters, facts: [], problem: `${subject.name} is not inside ${name}.` }
      }
      const dead: T = { ...subject, hitPoints: 0, healthPercent: 0, dead: true }
      return {
        characters: characters.map((c) => (c.id === subject.id ? dead : c)),
        facts: [`${subject.name} starts their turn inside ${name} and is devoured, body destroyed!`],
      }
    }
    if (mode === "escape" || mode === "pull") {
      const dc = mode === "pull" ? 20 : 15
      const checker = mode === "pull" ? actor : subject
      const die = (args.d20 ?? (() => args.roll(20)))()
      const res = resolveCheck({ dice: [die], bonus: checkBonus(checker as Roller, { kind: "skill", skill: "athletics" }), dc, mode: "normal" })
      if (res.success) {
        const freed: T = { ...subject, spellEffects: (subject.spellEffects ?? []).filter((e) => e.spell !== "item:bag-of-devouring:inside") } as T
        return {
          characters: characters.map((c) => (c.id === subject.id ? freed : c)),
          facts: [`${checker.name} succeeds DC ${dc} Strength (Athletics) check (${res.total}) and frees ${subject.name} from ${name}!`],
        }
      }
      return {
        characters,
        facts: [`${checker.name} fails DC ${dc} Strength (Athletics) check (${res.total}); ${subject.name} remains trapped inside ${name}.`],
      }
    }
    const chance = args.roll(100)
    if (chance <= 50) {
      const pulled = withSpellEffect(subject, { spell: "item:bag-of-devouring:inside", by: actor.id })
      return {
        characters: characters.map((c) => (c.id === subject.id ? pulled : c)),
        facts: [`${subject.name} reaches into ${name} (rolled ${chance} <= 50%) and is pulled inside!`],
      }
    }
    return { characters, facts: [`${subject.name} reaches into ${name} (rolled ${chance} > 50%) and avoids being pulled in.`] }
  }

  if (owned.id === "efreeti-bottle") {
    const opens = owned.used?.opens ?? 0
    if (opens >= 3) {
      const nextSheet = withEntry(sheet, index, undefined)
      return {
        characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c)),
        facts: [`${actor.name} opens ${name} a fourth time — the Efreeti escapes and disappears, and the bottle loses its magic!`],
      }
    }
    const d10 = opens === 0 ? args.roll(10) : 5 // Subsequent opens repeat 2-9 obedient service
    if (d10 === 1) {
      const nextSheet = withEntry(sheet, index, undefined)
      return {
        characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c)),
        facts: [`${actor.name} opens ${name} (1d10: 1): a Hostile Efreeti emerges and attacks for 5 rounds, then disappears as the bottle loses its magic!`],
      }
    }
    if (d10 === 10) {
      const nextSheet = withEntry(sheet, index, undefined)
      return {
        characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c)),
        facts: [`${actor.name} opens ${name} (1d10: 10): an Efreeti appears and can cast Wish once for ${actor.name}, then disappears as the bottle loses its magic!`],
      }
    }
    const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, opens: opens + 1 }))
    return {
      characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c)),
      facts: [`${actor.name} opens ${name} (1d10: ${d10}): an Efreeti emerges and obeys ${actor.name} for 1 hour (open ${opens + 1} of 3).`],
    }
  }

  if (owned.id === "bag-of-beans") {
    const mode = args.mode ?? "plant"
    if (mode === "dump") {
      const nextSheet = withEntry(sheet, index, undefined)
      const rolled = rollDamage([{ dice: "5d4", type: "force" }], args.roll)
      const ids = new Set<string>([actor.id, ...(args.targetIds ?? []), ...(args.targetId ? [args.targetId] : [])])
      const updated = new Map<string, T>([[actor.id, { ...actor, sheet: nextSheet }]])
      const harm: Harm[] = []
      const facts = [`${actor.name} dumps out ${name}, triggering a 10-foot-radius Force explosion (DC 15 Dex save, half on success) and destroying the beans!`]
      for (const id of ids) {
        const t = updated.get(id) ?? characters.find((c) => c.id === id)
        if (!t || t.dead) continue
        const save = rollItemSave(t, "dex", 15, [], args.roll, args.d20)
        const raw = save.success ? Math.floor(rolled.total / 2) : rolled.total
        const taken = damageTaken({ parts: [{ type: "force", dice: rolled.parts[0]?.dice ?? [], bonus: 0, total: raw }], total: raw }, defensesOf(t))
        updated.set(t.id, withDamage(t, taken, { types: ["force"] }).character)
        harm.push({ target: t.id, kind: "damage", dice: rolled.parts[0]?.dice ?? [], sides: 4, bonus: 0, type: "force", amount: taken })
        facts.push(`${t.name} ${save.success ? "succeeds" : "fails"} DC 15 Dex save (${save.total}) and takes ${taken} Force damage.`)
      }
      return { characters: characters.map((c) => updated.get(c.id) ?? c), harm, facts }
    }
    const spentBeans = owned.used?.beans ?? 0
    if (spentBeans >= 12) return { characters, facts: [], problem: `${name} has no beans remaining.` }
    const nextBeans = spentBeans + 1
    const nextSheet =
      nextBeans >= 12
        ? withEntry(sheet, index, undefined)
        : withEntry(sheet, index, withField(owned, "used", { ...owned.used, beans: nextBeans }))
    const d100 = args.roll(100)
    const outcome =
      d100 === 1
        ? "5d4 toadstools sprout (odd: DC 15 Con or 5d6 Poison + Poisoned 1h; even: 5d6 Temp HP 1h)"
        : d100 <= 10
          ? "a geyser erupts 30 ft high for 1d4 minutes"
          : d100 <= 20
            ? "a Treant sprouts"
            : d100 <= 30
              ? "an animate stone statue in your likeness rises for 24 hours"
              : d100 <= 40
                ? "a green-flame campfire springs forth for 24 hours"
                : d100 <= 50
                  ? "three Shrieker Fungi sprout"
                  : d100 <= 60
                    ? "1d4 + 4 bright-pink toads crawl forth (transforming when touched)"
                    : d100 <= 70
                      ? "a hungry Bulette burrows up and attacks"
                      : d100 <= 80
                        ? "a magic fruit tree grows (1d10 + 20 fruit, 1d8 act as random potions)"
                        : d100 <= 90
                          ? "a nest of 1d4 + 3 rainbow eggs springs up (DC 20 Con: +1 lowest ability score or 10d6 Force)"
                          : d100 <= 95
                            ? "a 60-ft-square pyramid with a Mummy/Undead burial chamber bursts upward"
                            : "a giant beanstalk sprouts into the clouds"
    return {
      characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c)),
      facts: [`${actor.name} plants and waters a bean from ${name} (d100: ${d100}, ${12 - nextBeans} beans left): ${outcome}.`],
    }
  }

  if (owned.id === "sending-stones") {
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    return {
      characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: paid.sheet } : c)),
      facts: [...paid.facts, `${actor.name} touches one of the ${name} to cast Sending to the bearer of its paired stone (once per dawn).`],
    }
  }

  // ── Phase 2.4 SRD 5.2.1 Magic Items Parity Handlers ──

  if (owned.id === "ring-of-animal-influence") {
    const mode = args.mode ?? "speak-with-animals"
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    if (mode === "speak-with-animals") {
      const nextActor: T = withSpellEffect({ ...actor, sheet: paid.sheet }, { spell: "speak-with-animals", by: actor.id })
      return {
        characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
        facts: [...paid.facts, `${actor.name} expends 1 charge from ${name} to cast Speak with Animals.`],
      }
    }
    if (!target) return { characters, facts: [], problem: `Choose a Beast target for ${name} (${mode}).` }
    const save = rollItemSave(target, "wis", 13, mode === "fear" ? ["frightened"] : ["charmed"], args.roll, args.d20)
    const cond = mode === "fear" ? "frightened" : "charmed"
    const updatedTarget = save.success ? target : withCondition(target, { id: cond, source: actor.id, span: "minute" }).character
    return {
      characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: paid.sheet } : c.id === target.id ? updatedTarget : c)),
      facts: [
        ...paid.facts,
        `${target.name} ${save.success ? "succeeds" : "fails"} DC 13 Wisdom save (${save.total}) against ${name} (${mode}${save.success ? "" : ` — ${cond}`}).`,
      ],
    }
  }

  if (owned.id === "ring-of-three-wishes") {
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const remaining = chargesOf(paid.sheet.items?.[index] ?? owned)?.left ?? 0
    const mode = args.mode ?? "duplicate"
    return {
      characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: paid.sheet } : c)),
      facts: [
        ...paid.facts,
        `${actor.name} expends 1 charge from ${name} to cast Wish (${mode} mode; ${remaining === 0 ? "the ring becomes nonmagical" : `${remaining} charge(s) left`}).`,
      ],
    }
  }

  if (owned.id === "crystal-ball-of-mind-reading" || owned.id === "crystal-ball-of-telepathy") {
    const mode = args.mode ?? "scrying"
    if (mode === "telepathy") {
      return { characters, facts: [`${actor.name} communicates telepathically with creatures within 30 feet of ${name}'s Scrying sensor.`] }
    }
    if (!target) return { characters, facts: [`${actor.name} gazes into ${name} to cast ${mode} (save DC 17).`] }
    const save = rollItemSave(target, "wis", 17, mode === "suggestion" ? ["charmed"] : [], args.roll, args.d20)
    const updatedTarget = !save.success && mode === "suggestion" ? withCondition(target, { id: "charmed", source: actor.id, span: "lasting" }).character : target
    return {
      characters: characters.map((c) => (c.id === target.id ? updatedTarget : c)),
      facts: [`${target.name} ${save.success ? "succeeds" : "fails"} DC 17 Wisdom save (${save.total}) against ${name} (${mode}).`],
    }
  }

  if (owned.id === "instant-fortress") {
    // SRD 5.2.1 p. 227: Expands into a 20x20x30-ft two-floor adamantine tower and pushes creatures and unworn objects clear with ZERO damage.
    const mode = args.mode ?? "expand"
    const deployed = actor.spellEffects?.some((e) => e.spell === "item:instant-fortress:deployed")
    if (mode === "door") {
      return { characters, facts: [`${actor.name} issues the Bonus Action command word to open or close the ${name}'s adamantine door (immune to Knock).`] }
    }
    if (mode === "shrink" || (mode === "expand" && deployed)) {
      const nextActor: T = { ...actor, spellEffects: (actor.spellEffects ?? []).filter((e) => e.spell !== "item:instant-fortress:deployed") } as T
      return {
        characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
        facts: [`${actor.name} speaks the command word and shrinks the empty ${name} back into a 1-inch adamantine statuette.`],
      }
    }
    const nextActor: T = withSpellEffect(actor, { spell: "item:instant-fortress:deployed", by: actor.id })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [
        `${actor.name} deploys ${name}: a 20×20×30-foot two-floor adamantine tower (AC 20, HP 100, immune to non-siege BPS) rises, pushing all creatures and unworn objects clear to unoccupied spaces outside with zero damage.`,
      ],
    }
  }

  if (owned.id === "manual-of-golems") {
    // SRD 5.2.1 pp. 229-230: Requires spellcaster with at least two level-5 spell slots; unreadable reader takes 6d6 Psychic damage.
    const slots = multiclassSpellSlots(sheet).combined
    const l5Slots = slots[4] ?? 0
    if (l5Slots < 2) {
      const rolled = rollDamage([{ dice: "6d6", type: "psychic" }], args.roll)
      const taken = damageTaken(rolled, defensesOf(actor))
      const struck = withDamage(actor, taken, { types: ["psychic"] }).character
      return {
        characters: characters.map((c) => (c.id === actor.id ? struck : c)),
        harm: [{ target: actor.id, kind: "damage", dice: rolled.parts[0]?.dice ?? [], sides: 6, bonus: 0, type: "psychic", amount: taken }],
        facts: [`${actor.name} cannot decipher ${name} (requires at least two level 5 spell slots) and takes ${taken} Psychic damage!`],
      }
    }
    const d20 = args.roll(20)
    const golem = d20 <= 5 ? "Clay Golem (30 days, 65,000 GP)" : d20 <= 17 ? "Flesh Golem (60 days, 50,000 GP)" : d20 === 18 ? "Iron Golem (120 days, 100,000 GP)" : "Stone Golem (90 days, 80,000 GP)"
    return {
      characters,
      facts: [`${actor.name} deciphers ${name} (1d20: ${d20}) — blueprint for a ${golem}; once crafted, the manual burns to ash to animate the golem under ${actor.name}'s command.`],
    }
  }

  if (owned.id === "potion-of-longevity") {
    // SRD 5.2.1 p. 236: Reduces physical age by 1d6+6 years (min 13); 10% cumulative chance per subsequent dose to instead age by 1d6+6 years.
    const paid = spendCost(sheet)
    if ("problem" in paid) return { characters, facts: [], problem: paid.problem }
    const priorDrinks = actor.spellEffects?.filter((e) => e.spell === "item:potion-of-longevity:drunk").length ?? 0
    const reverseChance = priorDrinks * 10
    const pct = args.roll(100)
    const years = args.roll(6) + 6
    const reversed = reverseChance > 0 && pct <= reverseChance
    const nextActor: T = withSpellEffect({ ...actor, sheet: paid.sheet }, { spell: "item:potion-of-longevity:drunk", by: actor.id })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [
        ...paid.facts,
        reversed
          ? `${actor.name} drinks ${name} (${reverseChance}% reversal check rolled ${pct}) — their physical age INCREASES by ${years} years!`
          : `${actor.name} drinks ${name} — their physical age is reduced by ${years} years (to a minimum of 13).`,
      ],
    }
  }

  if (owned.id === "bag-of-holding" || owned.id === "handy-haversack" || owned.id === "portable-hole" || owned.id === "efficient-quiver") {
    const mode = args.mode ?? "retrieve"
    if (mode === "rift" && owned.id !== "efficient-quiver") {
      const nextSheet = withEntry(sheet, index, undefined)
      return {
        characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c)),
        facts: [`Placing an extradimensional space inside ${name} destroys both items and opens a 10-foot-radius gate pulling all creatures within 10 feet into the Astral Plane!`],
      }
    }
    return {
      characters,
      facts: [`${actor.name} uses ${name} (${mode}) — extradimensional storage keeps contents weightless outside the item's fixed weight.`],
    }
  }

  if (owned.id === "folding-boat") {
    const mode = args.mode ?? "boat"
    const desc =
      mode === "box"
        ? "a 12×6×6-inch wooden box (4 lb)"
        : mode === "ship"
          ? "a 24×8×6-foot sailing ship (holds up to 15 Medium creatures)"
          : "a 10×4×2-foot rowboat (holds up to 4 Medium creatures)"
    return { characters, facts: [`${actor.name} speaks a command word and transforms ${name} into ${desc}.`] }
  }

  if (owned.id === "immovable-rod") {
    const mode = args.mode ?? "toggle"
    if (mode === "move") {
      const die = (args.d20 ?? (() => args.roll(20)))()
      const res = resolveCheck({ dice: [die], bonus: checkBonus(actor as Roller, { kind: "skill", skill: "athletics" }), dc: 30, mode: "normal" })
      return {
        characters,
        facts: [
          res.success
            ? `${actor.name} succeeds DC 30 Strength (Athletics) (${res.total}) and forces the fixed ${name} up to 10 feet!`
            : `${actor.name} fails DC 30 Strength (Athletics) (${res.total}); ${name} does not budge (holds up to 8,000 lb).`,
        ],
      }
    }
    const fixed = actor.spellEffects?.some((e) => e.spell === "item:immovable-rod:fixed")
    const nextActor: T = fixed
      ? ({ ...actor, spellEffects: (actor.spellEffects ?? []).filter((e) => e.spell !== "item:immovable-rod:fixed") } as T)
      : withSpellEffect(actor, { spell: "item:immovable-rod:fixed", by: actor.id })
    return {
      characters: characters.map((c) => (c.id === actor.id ? nextActor : c)),
      facts: [`${actor.name} presses the button on ${name}: ${fixed ? "the rod releases and moves normally" : "the rod locks magically in place (holds up to 8,000 lb)"}.`],
    }
  }

  if (owned.id === "apparatus-of-the-crab") {
    const mode = args.mode ?? "legs"
    if (mode === "claws" && target) {
      const die = (args.d20 ?? (() => args.roll(20)))()
      const total = die + 8
      const ac = combatStatsOf(target)?.armorClass ?? 10
      if (total >= ac) {
        const rolled = rollDamage([{ dice: "2d6", type: "bludgeoning" }], args.roll)
        const taken = damageTaken(rolled, defensesOf(target))
        const hitTarget = withCondition(withDamage(target, taken, { types: ["bludgeoning"] }).character, { id: "grappled", source: actor.id }).character
        return {
          characters: characters.map((c) => (c.id === target.id ? hitTarget : c)),
          harm: [{ target: target.id, kind: "damage", dice: rolled.parts[0]?.dice ?? [], sides: 6, bonus: 0, type: "bludgeoning", amount: taken }],
          facts: [`${name}'s pincer hits ${target.name} (${total} vs AC ${ac}) for ${taken} Bludgeoning damage and Grapples them (escape DC 15)!`],
        }
      }
      return { characters, facts: [`${name}'s pincer misses ${target.name} (${total} vs AC ${ac}).`] }
    }
    return { characters, facts: [`${actor.name} pulls a lever inside ${name} (${mode}; AC 20, HP 200, 30 ft walk/swim, 10 hr airtight).`] }
  }

  if (owned.id === "deck-of-illusions") {
    const drawn = owned.used?.cards ?? 0
    if (drawn >= 34) return { characters, facts: [], problem: `${name} has no cards left.` }
    const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, cards: drawn + 1 }))
    const cardRoll = args.roll(34)
    const cards = [
      "Red Dragon", "Knight and four Guards", "Succubus or Incubus", "Druid", "Cloud Giant", "Ettin", "Bugbear", "Goblin",
      "Beholder", "Archmage and Mage Apprentice", "Night Hag", "Assassin", "Fire Giant", "Ogre Mage", "Gnoll", "Kobold",
      "Lich", "Priest and two Acolytes", "Medusa", "Veteran", "Frost Giant", "Troll", "Hobgoblin", "Goblin",
      "Iron Golem", "Bandit Captain and three Bandits", "Erinyes", "Berserker", "Hill Giant", "Ogre", "Orc", "Kobold",
      "Caster's Own Likeness", "Caster's Own Likeness",
    ]
    const figure = cards[(cardRoll - 1) % cards.length]
    return {
      characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c)),
      facts: [`${actor.name} throws a card from ${name} (${34 - (drawn + 1)} left), conjuring a major illusion of a ${figure} (Study Investigation DC 15 or physical interaction reveals it).`],
    }
  }

  if (owned.id === "mysterious-deck") {
    const d22 = args.roll(22)
    const cards = [
      "Balance", "Comet", "Donjon", "Euryale", "The Fates", "Flames", "Fool", "Gem", "Idiot", "Jester", "Key",
      "Knight", "Moon", "Rogue", "Ruin", "Skull", "Star", "Sun", "Talons", "Throne", "Vizier", "The Void",
    ]
    const card = cards[(d22 - 1) % cards.length]
    return {
      characters,
      facts: [`${actor.name} draws ${card} from the ${name} (1d22: ${d22}) — its legendary card magic takes effect immediately!`],
    }
  }

  if (owned.id === "robe-of-useful-items") {
    const usedPatches = owned.used?.patches ?? 0
    if (usedPatches >= 16) return { characters, facts: [], problem: `${name} has no patches left.` }
    const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, patches: usedPatches + 1 }))
    const d100 = args.roll(100)
    const patch =
      d100 <= 8 ? "Bag of 100 GP" : d100 <= 15 ? "Silver Coffer (500 GP)" : d100 <= 22 ? "Iron Door" : d100 <= 30 ? "10 Gems (100 GP each)"
      : d100 <= 44 ? "Wooden Ladder (24 ft)" : d100 <= 51 ? "Riding Horse with Saddlebags" : d100 <= 59 ? "Open Pit (10-ft Cube)"
      : d100 <= 68 ? "4 Potions of Healing" : d100 <= 75 ? "Rowboat (12 ft)" : d100 <= 83 ? "Spell Scroll (level 1-3)"
      : d100 <= 90 ? "2 Mastiffs" : d100 <= 96 ? "Window (2×4 ft)" : "Portable Ram"
    return {
      characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c)),
      facts: [`${actor.name} detaches a patch from ${name} (d100: ${d100}): it becomes a real ${patch}!`],
    }
  }

  if (owned.id === "rope-of-climbing") {
    const mode = args.mode ?? "animate"
    return {
      characters,
      facts: [`${actor.name} commands ${name} (${mode}; 60-ft rope, holds 3,000 lb, AC 20, HP 20, regains 1 HP every 5 minutes).`],
    }
  }

  if (owned.id === "sovereign-glue") {
    const ozUsed = owned.used?.ounces ?? 0
    if (ozUsed >= 7) return { characters, facts: [], problem: `${name} is empty.` }
    const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, ounces: ozUsed + 1 }))
    return {
      characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c)),
      facts: [`${actor.name} applies 1 ounce of ${name} (sets in 1 minute into an unbreakable bond broken only by Universal Solvent, Oil of Etherealness, or Wish).`],
    }
  }

  if (owned.id === "universal-solvent") {
    const ozUsed = owned.used?.ounces ?? 0
    if (ozUsed >= 7) return { characters, facts: [], problem: `${name} is empty.` }
    const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, ounces: ozUsed + 1 }))
    return {
      characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c)),
      facts: [`${actor.name} pours 1 ounce of ${name}, instantly dissolving any Sovereign Glue or adhesive across 1 square foot.`],
    }
  }

  if (owned.id === "marvelous-pigments") {
    const potsUsed = owned.used?.pots ?? 0
    if (potsUsed >= 4) return { characters, facts: [], problem: `${name} has no pots of pigment left.` }
    const nextSheet = withEntry(sheet, index, withField(owned, "used", { ...owned.used, pots: potsUsed + 1 }))
    return {
      characters: characters.map((c) => (c.id === actor.id ? { ...actor, sheet: nextSheet } : c)),
      facts: [`${actor.name} expends 1 pot of ${name} (10 min Concentration inside a 20-ft Cube) to paint real mundane objects/terrain (<= 25 GP each, <= 500 GP total).`],
    }
  }

  if (owned.id === "well-of-many-worlds") {
    const mode = args.mode ?? "open"
    const cooldownHours = mode === "close" ? args.roll(8) : 0
    return {
      characters,
      facts: [
        mode === "close"
          ? `${actor.name} folds ${name} shut (cannot open another planar portal for ${cooldownHours} hour(s)).`
          : `${actor.name} unfolds ${name}, opening a 6-foot-diameter two-way portal to another plane of existence!`,
      ],
    }
  }

  return { characters, facts: [], problem: `No activation handler for ${name}.` }
}
