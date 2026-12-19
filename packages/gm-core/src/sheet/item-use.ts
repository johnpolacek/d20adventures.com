import type { AbilityId, ConditionId, DamageTypeId } from "@d20/srd"
import { isDown, hasFled } from "../utils/turn-actors"
import { sameSide, type Sided } from "./sides"
import { magicItemById } from "@d20/srd/magic-items"
import type { ItemSpell, MagicItem } from "@d20/srd/schema/magic-items"
import type { Spell } from "@d20/srd/schema/spells"
import { spellById } from "@d20/srd/spells"
import type { BonusAction } from "./class-rules"
import { isActive, itemName, itemOf } from "./items"
import { canCastScroll, isSpellScroll } from "./scrolls"
import type { OwnedItem, Sheet } from "./sheet"
import { spellLabel } from "./spell-labels"

/**
 * Using a magic item, by the SRD 5.2.1, as pure functions: drinking a potion, spending an item's charges and the uses it
 * has a dawn, and casting the spells an item gives. What is used is kept on the item's entry on the sheet (./sheet):
 * `count` for a consumable, `spent` for charges and `used` for uses. The engine keeps no clock, so a Long Rest stands
 * for the dawn an item's charges and uses come back at, as it does for a feature's daily uses (./rest).
 *
 * This file reads the sheet and the item data only, so ./items may use it. What rolls dice or changes hit points is in
 * ./item-spend.
 */

/** How many of an item an entry holds: its `count`, or one. */
export const countOf = (owned: OwnedItem): number => owned.count ?? 1

/** Whether an item is used up as it is used, as the data marks it: a potion, an oil, a bead, a scroll. */
export const isConsumable = (owned: OwnedItem): boolean => !!magicItemById.get(owned.id)?.consumable

/** An entry with a field set, or left out where it is empty: a count of one, no charges spent, no uses. */
export function withField<K extends "count" | "spent" | "used">(owned: OwnedItem, key: K, value: OwnedItem[K] | undefined): OwnedItem {
  const { [key]: _, ...rest } = owned
  const empty = value === undefined || (key === "count" && value === 1) || (key === "spent" && value === 0) || (key === "used" && !Object.keys(value as object).length)
  return (empty ? rest : { ...rest, [key]: value }) as OwnedItem
}

/** The sheet with one entry changed, or taken away where `entry` is none. */
export function withEntry(sheet: Sheet, index: number, entry: OwnedItem | undefined): Sheet {
  const items = (sheet.items ?? []).flatMap((owned, at) => (at !== index ? [owned] : entry ? [entry] : []))
  const { items: _, ...rest } = sheet
  return items.length ? { ...rest, items } : rest
}

/** The sheet with one of an entry used up: its count falls by one, and at none the entry goes. */
export function withOneUsed(sheet: Sheet, index: number): Sheet {
  const owned = sheet.items?.[index]
  if (!owned) return sheet
  const left = countOf(owned) - 1
  return withEntry(sheet, index, left > 0 ? withField(owned, "count", left) : undefined)
}

export const article = (name: string) => (/^[AEIOU]/.test(name) ? "an" : "a")

/** An item's id on the read's menu, from its name: "Potion of Healing (greater)" is "potion-of-healing-greater". */
export const menuId = (owned: OwnedItem) =>
  itemName(owned)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")

// ---------------------------------------------------------------------------------------------------------------
// Potions

/**
 * What drinking a potion does, as far as the engine runs it.
 * - "healing": Potion of Healing (2d4+2 / greater / superior / supreme).
 * - "damage": Potion of Poison (4d6 Poison; save is told).
 * - "cure": Elixir of Health (ends Blinded, Deafened, Paralyzed, Poisoned) or Potion of Vitality (ends Exhaustion & Poisoned).
 * - "heroism": Potion of Heroism (10 Temporary HP + Bless for 1 hour, no Concentration).
 * - "invisibility": Potion of Invisibility (Invisible condition for 1 hour, ends on attack/damage/cast).
 * - "invulnerability": Potion of Invulnerability (Resistance to all damage for 1 minute).
 * - "resistance": Potion of Resistance (Resistance to chosen damage type for 1 hour).
 * - "speed": Potion of Speed (Haste for 1 minute, no Concentration, no lethargy).
 * - "climbing": Potion of Climbing (Climb Speed equal to Speed for 1 hour).
 * - "flying": Potion of Flying (Fly Speed equal to Speed for 1 hour).
 * - "told": the game master tells it all from its text.
 */
export type PotionEffect =
  | { kind: "healing"; dice: string }
  | { kind: "damage"; dice: string; type: DamageTypeId }
  | { kind: "poison"; dice: string; type: DamageTypeId; dc: number }
  | { kind: "cure"; conditions: ConditionId[]; clearsExhaustion?: true; maxHitDice?: true; full: boolean }
  | { kind: "heroism"; tempHp: number }
  | { kind: "invisibility" }
  | { kind: "invulnerability" }
  | { kind: "resistance"; damageType?: DamageTypeId }
  | { kind: "speed" }
  | { kind: "climbing" }
  | { kind: "flying" }
  | { kind: "size"; mode: "enlarge" | "reduce" }
  | { kind: "giant-strength"; strength: number }
  | { kind: "water-breathing" }
  | { kind: "gaseous-form" }
  | { kind: "mind-reading"; saveDc: number }
  | { kind: "clairvoyance" }
  | { kind: "love" }
  | { kind: "animal-friendship"; level: number; saveDc: number }
  | { kind: "told" }

/** What a potion does when drunk, by its typed data and engine rules. */
export function potionEffect(owned: OwnedItem): PotionEffect {
  const found = itemOf(owned)
  if (!found) return { kind: "told" }
  const healing = found.variant?.healing
  if (healing && !found.item.untyped?.includes("healing")) return { kind: "healing", dice: healing }
  if (found.item.id === "potion-of-poison") {
    const hurt = found.item.damage?.find((entry) => entry.role === "to-user" && entry.dice && entry.type !== "weapon")
    const dc = found.item.saves?.[0]?.dc ?? 13
    if (hurt?.dice && hurt.type !== "weapon") return { kind: "poison", dice: hurt.dice, type: hurt.type, dc }
  }
  const hurt = (found.variant?.damage ?? found.item.damage)?.find((entry) => entry.role === "to-user" && entry.dice && entry.type !== "weapon" && !entry.appliesWhen)
  if (hurt?.dice && hurt.type !== "weapon") return { kind: "damage", dice: hurt.dice, type: hurt.type }
  switch (found.item.id) {
    case "elixir-of-health":
      return { kind: "cure", conditions: ["blinded", "deafened", "paralyzed", "poisoned"], full: true }
    case "potion-of-vitality":
      return { kind: "cure", conditions: ["poisoned"], clearsExhaustion: true, maxHitDice: true, full: true }
    case "potion-of-heroism":
      return { kind: "heroism", tempHp: 10 }
    case "potion-of-invisibility":
      return { kind: "invisibility" }
    case "potion-of-invulnerability":
      return { kind: "invulnerability" }
    case "potion-of-resistance":
      return { kind: "resistance", ...(owned.damageType ? { damageType: owned.damageType } : {}) }
    case "potion-of-speed":
      return { kind: "speed" }
    case "potion-of-climbing":
      return { kind: "climbing" }
    case "potion-of-flying":
      return { kind: "flying" }
    case "potion-of-growth":
      return { kind: "size", mode: "enlarge" }
    case "potion-of-diminution":
      return { kind: "size", mode: "reduce" }
    case "potion-of-giant-strength":
      return found.variant?.strength ? { kind: "giant-strength", strength: found.variant.strength } : { kind: "told" }
    case "potion-of-water-breathing":
      return { kind: "water-breathing" }
    case "potion-of-gaseous-form":
      return { kind: "gaseous-form" }
    case "potion-of-mind-reading":
      return { kind: "mind-reading", saveDc: 13 }
    case "potion-of-clairvoyance":
      return { kind: "clairvoyance" }
    case "philter-of-love":
      return { kind: "love" }
    case "potion-of-animal-friendship":
      return { kind: "animal-friendship", level: 3, saveDc: 13 }
    default:
      return { kind: "told" }
  }
}

/**
 * Whether an item is a potion drunk as a Bonus Action: "Drinking a potion or administering it to another creature
 * requires a Bonus Action." An oil that takes minutes to apply is not.
 */
export const isDrunk = (item: MagicItem | undefined): boolean => item?.category === "potion" && !!item.activation?.includes("bonus-action")

/** How much of a potion the engine runs, by its typed data and engine rules: the label ./items gives it. */
export function potionLabel(item: MagicItem): "run" | "partly run" | "told" | undefined {
  if (item.category !== "potion") return undefined
  if (ACTIVATED_ITEM_SPECS[item.id]) return ACTIVATED_ITEM_SPECS[item.id].label
  const variants = item.variants?.length ? item.variants.map((variant) => variant.name) : [undefined]
  const effects = variants.map((variant) => potionEffect({ id: item.id, ...(variant ? { variant } : {}) }))
  const isFull = (effect: PotionEffect) =>
    effect.kind === "healing" ||
    effect.kind === "poison" ||
    effect.kind === "heroism" ||
    effect.kind === "invisibility" ||
    effect.kind === "invulnerability" ||
    effect.kind === "resistance" ||
    effect.kind === "speed" ||
    effect.kind === "climbing" ||
    effect.kind === "flying" ||
    effect.kind === "size" ||
    effect.kind === "giant-strength" ||
    effect.kind === "water-breathing" ||
    effect.kind === "gaseous-form" ||
    effect.kind === "mind-reading" ||
    effect.kind === "clairvoyance" ||
    effect.kind === "love" ||
    effect.kind === "animal-friendship" ||
    (effect.kind === "cure" && effect.full)
  if (effects.every(isFull)) return "run"
  return effects.some((effect) => effect.kind !== "told") ? "partly run" : "told"
}

/** The potions a hero has that can be drunk now, each a Bonus Action on the read's menu with how many are left. */
export function potionActionsOf(character: { sheet?: Sheet }): BonusAction[] {
  const sheet = character.sheet
  const seen = new Set<string>()
  return (sheet?.items ?? []).flatMap((owned): BonusAction[] => {
    const id = menuId(owned)
    if (!sheet || !isDrunk(magicItemById.get(owned.id)) || !isActive(sheet, owned) || seen.has(id)) return []
    seen.add(id)
    return [{ id, name: itemName(owned), uses: countOf(owned), left: countOf(owned), targeted: true }]
  })
}

/** An ally may administer a fallen hero's own healing potion to that hero only. */
export function aidPotions(actor: Sided, patient: Sided & { sheet?: Sheet; dead?: true; fled?: true; hitPoints?: number; healthPercent?: number }) {
  if (actor.id === patient.id || patient.type !== "pc" || patient.dead || hasFled(patient) || !isDown(patient) || !sameSide(actor, patient)) return []
  return potionActionsOf(patient).flatMap((action) => {
    const item = patient.sheet?.items?.find((entry) => menuId(entry) === action.id)
    return item && potionEffect(item).kind === "healing" ? [{ ...action, id: `administer-${action.id}`, potion: action.id }] : []
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Charges and uses

/** An item's typed charges: its variant's, or its own. */
export const chargesData = (owned: OwnedItem) => {
  const found = itemOf(owned)
  return found?.variant?.charges ?? found?.item.charges
}

/**
 * An owned item's charges: how many it has and how many are left. None for an item with no charges, and for one whose
 * number of charges is rolled when it is found (a Luck Blade's 1d3), which the sheet does not keep.
 */
export function chargesOf(owned: OwnedItem): { max: number; left: number } | undefined {
  const charges = chargesData(owned)
  if (!charges || typeof charges.max !== "number") return undefined
  return { max: charges.max, left: Math.max(0, charges.max - (owned.spent ?? 0)) }
}

// The limit on a spell an item casts a number of times, from the item's typed uses: how many, and what brings them back.
export const useOf = (item: MagicItem, spellId: string) => item.uses?.find((use) => use.spell === spellId)

/**
 * What is wrong with what the sheet keeps of items used: a count on an item that is not used up, two entries of one
 * consumable that one entry with a count should hold, charges spent on an item with none or more than it has, and a
 * use spent of something the item does not limit.
 */
export function itemUseProblems(sheet: Sheet): string[] {
  const problems: string[] = []
  const items = sheet.items ?? []
  for (const [index, owned] of items.entries()) {
    const found = itemOf(owned)
    if (!found) continue
    const name = itemName(owned)
    if (owned.count && !found.item.consumable) problems.push(`${name} is not used up as it is used, so an entry holds one`)
    if (found.item.consumable && items.findIndex((other) => other.id === owned.id && other.variant === owned.variant) < index)
      problems.push(`two entries hold ${name}, which one entry with a count keeps`)
    const held = chargesOf(owned)
    if (owned.spent && (!held || owned.spent > held.max))
      problems.push(held ? `${name} has ${held.max} charges, and the sheet spends ${owned.spent}` : `${name} has no charges the sheet keeps, and the sheet spends ${owned.spent}`)
    for (const key of Object.keys(owned.used ?? {})) {
      const valid =
        (found.item.uses ?? []).some((use) => use.spell === key || use.label === key || (!use.spell && !use.label && key === owned.id)) ||
        (owned.id === "rod-of-absorption" && (key === "absorbed" || key === "stored")) ||
        (owned.id === "robe-of-stars" && key === "stars") ||
        (owned.id === "ring-of-x-ray-vision" && key === "xray") ||
        (owned.id === "dust-of-dryness" && key === "pinches") ||
        (owned.id === "helm-of-brilliance" && (key === "diamonds" || key === "rubies" || key === "fire-opals" || key === "opals")) ||
        (owned.id === "necklace-of-fireballs" && key === "beads") ||
        (STAT_BOOK_ABILITY[owned.id] !== undefined && key === "studied") ||
        (owned.id === "ioun-stone" && (key === "absorbed" || key === "stored")) ||
        (owned.id === "ring-of-spell-storing" && key === "stored") ||
        (owned.id === "necklace-of-prayer-beads" && PRAYER_BEAD_MODES.has(key)) ||
        (owned.id === "wind-fan" && key === "uses") ||
        (owned.id === "candle-of-invocation" && key === "minutes") ||
        (owned.id === "dragon-orb" && key === "call-dragons") ||
        (owned.id === "ring-of-djinni-summoning" && key === "djinni") ||
        (owned.id === "horn-of-valhalla" && key === "blown") ||
        (owned.id === "figurine-of-wondrous-power" && key === "cooldown") ||
        (owned.id === "iron-flask" && key === "occupied") ||
        (owned.id === "mirror-of-life-trapping" && key === "cells") ||
        (owned.id === "efreeti-bottle" && key === "opens") ||
        (owned.id === "bag-of-beans" && key === "beans")
      if (!valid) problems.push(`${name} has no use of "${key}" to spend`)
    }
  }
  return problems
}

// ---------------------------------------------------------------------------------------------------------------
// Spells cast from an item

/**
 * A spell a hero can cast from an item they own, and how it is paid for. "charges": a set number of the item's charges
 * (a Wand of Web's 1). "upcast": its charges, and one more for each level above `level`, up to `maxCharges` (a Wand of
 * Magic Missiles: 1 charge for level 1, 3 for level 3). "per-level": 1 charge a spell level, up to `maxCharges` (a Staff
 * of Healing's Cure Wounds). "use": one of the uses the item has for it a dawn (a Circlet of Blasting's Scorching Ray).
 * "at-will": no cost (Boots of Levitation, a Staff of the Magi's Light).
 */
export type ItemCasting = {
  /** The item's place among the sheet's items, and its name. */
  index: number
  item: string
  spell: string
  cost: "charges" | "upcast" | "per-level" | "use" | "at-will" | "scroll" | "consumable"
  /** The charges a cast at `level` takes. */
  charges: number
  maxCharges?: number
  /** The level it is cast at for `charges`: the one the item names, or the spell's own. */
  level: number
  /** The charges or uses left, for a cost that has them. */
  left?: number
  /** The save DC and spell attack bonus the item states. Without them the caster's own are used (./spells `spellcastingFor`). */
  saveDc?: number
  attackBonus?: number
  /** It may be cast on the caster alone. */
  selfOnly?: true
  /** For a Spell Scroll above the caster's highest slot level: the spellcasting ability check DC (10 + spellLevel). */
  scrollCheckDc?: number
  scrollAbility?: AbilityId
}

/**
 * The spells a hero can cast from the items they own, each with what it costs, in the order owned. Only an item that
 * works now gives any: worn, and attuned where it needs Attunement. A spell is left out where the data says the item
 * casts it only under a condition the engine cannot know (`appliesWhen`, an Air spell of a Ring of Elemental Command), or
 * marks the item's spells as not fully typed. One whose number of charges is rolled when found gives none that cost
 * charges. Castable Spell Scrolls (./scrolls) are included with `cost: "scroll"`.
 */
export function itemSpellsOf(sheet: Sheet | undefined): ItemCasting[] {
  if (!sheet) return []
  return (sheet.items ?? []).flatMap((owned, index): ItemCasting[] => {
    if (isSpellScroll(owned)) {
      const check = canCastScroll(sheet, owned)
      if (!check.ok) return []
      return [
        {
          index,
          item: itemName(owned),
          spell: check.spell.id,
          cost: "scroll",
          charges: 0,
          level: check.spell.level,
          left: countOf(owned),
          saveDc: check.saveDc,
          attackBonus: check.attackBonus,
          ...(check.checkDc !== undefined ? { scrollCheckDc: check.checkDc, scrollAbility: check.ability } : {}),
        },
      ]
    }
    const found = itemOf(owned)
    const allowUntypedSpells = found?.item.id === "staff-of-charming" || found?.item.id === "cloak-of-arachnida"
    if (!found || !isActive(sheet, owned) || (found.item.untyped?.includes("spells") && !allowUntypedSpells)) return []
    if (found.item.consumable) {
      return (found.item.spells ?? []).flatMap((entry: ItemSpell): ItemCasting[] => {
        const spell = spellById.get(entry.id)
        if (!spell || entry.group || entry.appliesWhen) return []
        return [
          {
            index,
            item: itemName(owned),
            spell: spell.id,
            cost: "consumable",
            charges: 0,
            level: entry.level ?? spell.level,
            left: countOf(owned),
            ...(entry.saveDc ? { saveDc: entry.saveDc } : {}),
            ...(entry.attackBonus !== undefined ? { attackBonus: entry.attackBonus } : {}),
            ...(entry.selfOnly ? { selfOnly: true as const } : {}),
          },
        ]
      })
    }
    const held = chargesOf(owned)
    const name = itemName(owned)
    return (found.variant?.spells ?? found.item.spells ?? []).flatMap((entry: ItemSpell): ItemCasting[] => {
      const spell = spellById.get(entry.id)
      if (!spell || entry.group || entry.appliesWhen) return []
      const base = {
        index,
        item: name,
        spell: spell.id,
        ...(entry.saveDc ? { saveDc: entry.saveDc } : {}),
        ...(entry.attackBonus !== undefined ? { attackBonus: entry.attackBonus } : {}),
        ...(entry.selfOnly ? { selfOnly: true as const } : {}),
      }
      const level = entry.level ?? spell.level
      const priced = entry.chargesPerSpellLevel || (entry.charges ?? 0) > 0
      if (priced && !held) return []
      if (entry.chargesPerSpellLevel) return [{ ...base, cost: "per-level", charges: spell.level, ...(entry.maxCharges ? { maxCharges: entry.maxCharges } : {}), level: spell.level, left: held?.left }]
      if (entry.charges && entry.upcastsWithCharges)
        return [{ ...base, cost: "upcast", charges: entry.charges, ...(entry.maxCharges ? { maxCharges: entry.maxCharges } : {}), level, left: held?.left }]
      if (entry.charges) return [{ ...base, cost: "charges", charges: entry.charges, level, left: held?.left }]
      const use = useOf(found.item, spell.id)
      if (use) {
        if (use.count !== undefined && typeof use.count !== "number") return []
        return [{ ...base, cost: "use", charges: 0, level, left: Math.max(0, (use.count ?? 1) - (owned.used?.[spell.id] ?? 0)) }]
      }
      return [{ ...base, cost: "at-will", charges: 0, level }]
    })
  })
}

/** What casting a spell from an item spends: so many of its charges, one of its uses, or consuming a Spell Scroll or potion. */
export type ItemCost = { kind: "item"; index: number; charges: number; use?: string; scroll?: true; consumable?: true; level: number }

/**
 * What a casting from an item costs at the level asked for (`level`), or why it cannot be made. A level above what the
 * item allows falls to the most it allows, and one below the spell's own to the least. Too few charges or no use left
 * refuses the cast.
 */
export function itemCastCost(casting: ItemCasting, spell: Spell, level?: number): ItemCost | { problem: string } {
  if (casting.cost === "scroll") {
    if ((casting.left ?? 0) < 1) return { problem: `No ${casting.item} remains.` }
    return { kind: "item", index: casting.index, charges: 0, scroll: true, level: spell.level }
  }
  if (casting.cost === "consumable") {
    if ((casting.left ?? 0) < 1) return { problem: `No ${casting.item} remains.` }
    return { kind: "item", index: casting.index, charges: 0, consumable: true, level: casting.level }
  }
  const at = (wanted: number, least: number, most: number) => Math.min(most, Math.max(least, wanted))
  let charges = casting.charges
  let castAt = casting.level
  if (casting.cost === "upcast") {
    castAt = at(level ?? casting.level, casting.level, casting.level + (casting.maxCharges ?? casting.charges) - casting.charges)
    charges = casting.charges + castAt - casting.level
  }
  if (casting.cost === "per-level") {
    castAt = at(level ?? spell.level, spell.level, casting.maxCharges ?? 9)
    charges = castAt
  }
  const cost: ItemCost = { kind: "item", index: casting.index, charges, level: castAt, ...(casting.cost === "use" ? { use: spell.id } : {}) }
  if (casting.cost === "use" && (casting.left ?? 0) < 1) return { problem: `The ${casting.item} cannot cast ${spell.name} again until a Long Rest.` }
  if (charges > 0 && (casting.left ?? 0) < charges)
    return {
      problem: `The ${casting.item} has ${casting.left ?? 0} ${casting.left === 1 ? "charge" : "charges"} left, and ${spell.name}${castAt > spell.level ? ` at level ${castAt}` : ""} takes ${charges}.`,
    }
  return cost
}

/** How a casting from an item is paid for, in words for the read's spell list: "from the Wand of Magic Missiles, 1 charge a level up to level 3, 7 charges left". */
export function itemCastingWords(casting: ItemCasting): string {
  if (casting.cost === "scroll") {
    const check = casting.scrollCheckDc ? `, DC ${casting.scrollCheckDc} spellcasting check` : ""
    const count = (casting.left ?? 1) > 1 ? `, ${casting.left} scrolls left` : ""
    return `from ${casting.item}, no slot, consumed${check}${count}`
  }
  if (casting.cost === "consumable") {
    const count = (casting.left ?? 1) > 1 ? `, ${casting.left} left` : ""
    return `from ${casting.item}, level ${casting.level}, consumed${count}`
  }
  const left = casting.left === undefined ? "" : `, ${casting.left} ${casting.cost === "use" ? (casting.left === 1 ? "use" : "uses") : casting.left === 1 ? "charge" : "charges"} left`
  const how =
    casting.cost === "at-will"
      ? "at will"
      : casting.cost === "use"
        ? "once a dawn"
        : casting.cost === "per-level"
          ? `1 charge a spell level, up to level ${casting.maxCharges ?? 9}`
          : casting.cost === "upcast"
            ? `${casting.charges} ${casting.charges === 1 ? "charge" : "charges"} at level ${casting.level} and 1 more a level, up to level ${casting.level + (casting.maxCharges ?? casting.charges) - casting.charges}`
            : `${casting.charges} ${casting.charges === 1 ? "charge" : "charges"}${casting.level > (spellById.get(casting.spell)?.level ?? 0) ? `, at level ${casting.level}` : ""}`
  return `from the ${casting.item}, ${how}${left}${casting.selfOnly ? ", on themselves" : ""}`
}

/** An owned item's charges and how many are left, in words: "5 of 7 charges left". None for an item with none. */
export function chargeWords(owned: OwnedItem): string | undefined {
  const held = chargesOf(owned)
  return held ? `${held.left} of ${held.max} ${held.max === 1 ? "charge" : "charges"} left` : undefined
}

// ---------------------------------------------------------------------------------------------------------------
// Non-spell activated items (oils, activated boots/cloaks/rings/weapons/armor/wands/wondrous items)

export type ItemActivationSpec = {
  action: "action" | "bonus-action" | "reaction" | "minute" | "long"
  cost: "consumable" | "charges" | "use" | "at-will"
  charges?: number
  useKey?: string
  targeted?: "self" | "creature" | "weapon" | "point"
  modes?: string[]
  label: "run" | "partly run"
  /** Typed fields on MagicItem that this activation handler accounts for (defaults to all non-entry fields when label === "run"). */
  fields?: (keyof MagicItem)[]
}

export const ACTIVATED_ITEM_SPECS: Readonly<Record<string, ItemActivationSpec>> = {
  "oil-of-etherealness": { action: "long", cost: "consumable", targeted: "creature", label: "run" },
  "oil-of-sharpness": { action: "minute", cost: "consumable", targeted: "weapon", label: "run" },
  "oil-of-slipperiness": { action: "long", cost: "consumable", targeted: "creature", modes: ["creature", "ground"], label: "run" },
  "periapt-of-health": { action: "action", cost: "use", useKey: "regain 2d4 + 2 Hit Points", targeted: "self", label: "run" },
  "ring-of-mind-shielding": { action: "action", cost: "at-will", targeted: "self", label: "run" },
  "flame-tongue": { action: "bonus-action", cost: "at-will", targeted: "self", label: "run" },
  "sun-blade": { action: "bonus-action", cost: "at-will", targeted: "self", label: "run" },
  "frost-brand": { action: "action", cost: "at-will", targeted: "self", label: "run" },
  "dagger-of-venom": { action: "bonus-action", cost: "use", useKey: "coat the blade with poison", targeted: "self", label: "run" },
  defender: { action: "bonus-action", cost: "at-will", targeted: "self", modes: ["0", "1", "2", "3"], label: "run" },
  oathbow: { action: "bonus-action", cost: "at-will", targeted: "creature", label: "run" },
  "javelin-of-lightning": { action: "action", cost: "use", useKey: "Lightning Bolt", targeted: "creature", label: "run" },
  "mace-of-terror": { action: "action", cost: "charges", charges: 1, targeted: "creature", label: "run" },
  "scimitar-of-speed": { action: "bonus-action", cost: "at-will", targeted: "creature", label: "run" },
  "quarterstaff-of-the-acrobat": { action: "reaction", cost: "use", useKey: "Attack Deflection", targeted: "self", label: "run" },
  "thunderous-greatclub": { action: "action", cost: "at-will", targeted: "creature", modes: ["clap", "earthquake"], label: "run" },
  "dancing-sword": { action: "bonus-action", cost: "at-will", targeted: "creature", label: "run" },
  "trident-of-fish-command": { action: "action", cost: "charges", charges: 1, targeted: "creature", label: "run" },
  "energy-bow": { action: "action", cost: "at-will", targeted: "creature", modes: ["restraint", "transport"], label: "run" },
  "hammer-of-thunderbolts": { action: "action", cost: "charges", charges: 1, targeted: "creature", label: "run" },
  "luck-blade": { action: "reaction", cost: "use", useKey: "Luck", targeted: "self", modes: ["luck", "wish"], label: "run" },
  "animated-shield": { action: "bonus-action", cost: "at-will", targeted: "self", label: "run" },
  "armor-of-invulnerability": { action: "action", cost: "use", useKey: "Metal Shell", targeted: "self", label: "run" },
  "arrow-catching-shield": { action: "reaction", cost: "at-will", targeted: "creature", label: "run" },
  "dragon-scale-mail": { action: "action", cost: "use", useKey: "focus your senses", targeted: "self", label: "run" },
  "dwarven-plate": { action: "reaction", cost: "at-will", targeted: "self", label: "run" },
  "glamoured-studded-leather": { action: "bonus-action", cost: "at-will", targeted: "self", label: "run" },
  "plate-armor-of-etherealness": { action: "action", cost: "use", useKey: "etherealness", targeted: "self", label: "run" },
  "shield-of-the-cavalier": { action: "reaction", cost: "use", useKey: "Protective Field", targeted: "self", label: "run" },
  "wand-of-paralysis": { action: "action", cost: "charges", charges: 1, targeted: "creature", label: "run" },
  "wand-of-enemy-detection": { action: "action", cost: "charges", charges: 1, targeted: "self", label: "run" },
  "wand-of-secrets": { action: "action", cost: "charges", charges: 1, targeted: "self", label: "run" },
  "wand-of-fear": { action: "action", cost: "charges", charges: 1, targeted: "creature", modes: ["command", "fear"], label: "run" },
  "wand-of-magic-detection": { action: "action", cost: "charges", charges: 1, targeted: "self", label: "run" },
  "wand-of-wonder": { action: "action", cost: "charges", charges: 1, targeted: "creature", label: "run" },
  "staff-of-striking": { action: "action", cost: "charges", charges: 1, targeted: "creature", label: "run" },
  "staff-of-withering": { action: "action", cost: "charges", charges: 1, targeted: "creature", label: "run" },
  "staff-of-thunder-and-lightning": {
    action: "action",
    cost: "at-will",
    targeted: "creature",
    modes: ["lightning", "thunder", "thunder-and-lightning", "lightning-strike", "thunderclap"],
    label: "run",
  },
  "staff-of-charming": { action: "reaction", cost: "at-will", targeted: "self", modes: ["resist", "reflect"], label: "run" },
  "staff-of-power": { action: "action", cost: "at-will", targeted: "creature", modes: ["retributive"], label: "run" },
  "staff-of-the-magi": { action: "action", cost: "at-will", targeted: "creature", modes: ["absorb", "retributive"], label: "run" },
  "staff-of-swarming-insects": { action: "action", cost: "charges", charges: 1, targeted: "self", label: "run" },
  "staff-of-the-woodlands": { action: "action", cost: "at-will", targeted: "self", label: "run" },
  "staff-of-the-python": { action: "action", cost: "at-will", targeted: "self", label: "run" },
  "rod-of-alertness": { action: "action", cost: "use", useKey: "Protective Aura", targeted: "self", label: "run" },
  "rod-of-rulership": { action: "action", cost: "use", useKey: "rod-of-rulership", targeted: "creature", label: "run" },
  "rod-of-absorption": { action: "reaction", cost: "at-will", targeted: "self", modes: ["absorb", "slot"], label: "run" },
  "rod-of-lordly-might": {
    action: "action",
    cost: "at-will",
    targeted: "creature",
    modes: ["drain-life", "paralyze", "terrify", "button-1", "button-2", "button-3", "button-4", "button-5", "button-6"],
    label: "run",
  },
  "rod-of-security": { action: "action", cost: "at-will", targeted: "self", label: "run" },
  "boots-of-speed": { action: "bonus-action", cost: "at-will", targeted: "self", label: "run" },
  "winged-boots": { action: "action", cost: "charges", charges: 1, targeted: "self", label: "run" },
  "wings-of-flying": { action: "action", cost: "at-will", targeted: "self", label: "run" },
  "broom-of-flying": { action: "action", cost: "at-will", targeted: "self", label: "run" },
  "carpet-of-flying": { action: "action", cost: "at-will", targeted: "self", modes: ["3x5", "4x6", "5x7", "6x9"], label: "run" },
  "cloak-of-arachnida": { action: "action", cost: "use", useKey: "web", targeted: "point", label: "run" },
  "cloak-of-invisibility": { action: "action", cost: "charges", charges: 1, targeted: "self", label: "run" },
  "cloak-of-the-bat": { action: "action", cost: "at-will", targeted: "self", modes: ["fly", "polymorph"], label: "run" },
  "gloves-of-missile-snaring": { action: "reaction", cost: "at-will", targeted: "self", label: "run" },
  "ring-of-evasion": { action: "reaction", cost: "charges", charges: 1, targeted: "self", label: "run" },
  "ring-of-invisibility": { action: "action", cost: "at-will", targeted: "self", label: "run" },
  "ring-of-spell-turning": { action: "reaction", cost: "at-will", targeted: "self", label: "run" },
  "ring-of-the-ram": { action: "action", cost: "charges", charges: 1, targeted: "creature", label: "run" },
  "ring-of-x-ray-vision": { action: "action", cost: "at-will", targeted: "self", label: "run" },
  "ring-of-shooting-stars": { action: "action", cost: "charges", charges: 1, targeted: "creature", modes: ["shooting-stars", "lightning-spheres"], label: "run" },
  "robe-of-scintillating-colors": { action: "action", cost: "charges", charges: 1, targeted: "creature", label: "run" },
  "robe-of-stars": { action: "action", cost: "at-will", targeted: "creature", modes: ["star", "astral"], label: "run" },
  "scarab-of-protection": { action: "reaction", cost: "charges", charges: 1, targeted: "self", label: "run" },
  "bead-of-force": { action: "action", cost: "consumable", targeted: "creature", label: "run" },
  "bead-of-nourishment": { action: "action", cost: "consumable", targeted: "self", label: "run" },
  "decanter-of-endless-water": { action: "action", cost: "at-will", targeted: "creature", modes: ["splash", "fountain", "geyser"], label: "run" },
  "dust-of-disappearance": { action: "action", cost: "consumable", targeted: "self", label: "run" },
  "dust-of-dryness": { action: "action", cost: "at-will", targeted: "creature", modes: ["water", "pellet", "elemental"], label: "run" },
  "dust-of-sneezing-and-choking": { action: "action", cost: "consumable", targeted: "self", label: "run" },
  "gem-of-brightness": { action: "action", cost: "at-will", targeted: "creature", modes: ["light", "beam", "cone"], label: "run" },
  "gem-of-seeing": { action: "action", cost: "charges", charges: 1, targeted: "self", label: "run" },
  "helm-of-brilliance": {
    action: "action",
    cost: "at-will",
    targeted: "creature",
    modes: ["flames", "diamond-light", "daylight", "fireball", "prismatic-spray", "wall-of-fire", "explode"],
    label: "run",
  },
  "horn-of-blasting": { action: "action", cost: "at-will", targeted: "creature", modes: ["blast", "crystal"], label: "run" },
  "iron-bands": { action: "action", cost: "at-will", targeted: "creature", modes: ["throw", "release", "break"], label: "run" },
  "necklace-of-fireballs": { action: "action", cost: "at-will", targeted: "creature", label: "run" },
  "pearl-of-power": { action: "action", cost: "use", useKey: "pearl-of-power", targeted: "self", label: "run" },
  "pipes-of-haunting": { action: "action", cost: "charges", charges: 1, targeted: "creature", label: "run" },
  "rope-of-entanglement": { action: "action", cost: "at-will", targeted: "creature", modes: ["entangle", "release", "escape"], label: "run" },
  "talisman-of-pure-good": { action: "action", cost: "at-will", targeted: "creature", modes: ["rebuke", "touch"], label: "run" },
  "talisman-of-ultimate-evil": { action: "action", cost: "at-will", targeted: "creature", modes: ["end", "touch"], label: "run" },
  "manual-of-bodily-health": { action: "long", cost: "at-will", targeted: "self", label: "run" },
  "manual-of-gainful-exercise": { action: "long", cost: "at-will", targeted: "self", label: "run" },
  "manual-of-quickness-of-action": { action: "long", cost: "at-will", targeted: "self", label: "run" },
  "tome-of-clear-thought": { action: "long", cost: "at-will", targeted: "self", label: "run" },
  "tome-of-leadership-and-influence": { action: "long", cost: "at-will", targeted: "self", label: "run" },
  "tome-of-understanding": { action: "long", cost: "at-will", targeted: "self", label: "run" },
  "ioun-stone": { action: "reaction", cost: "at-will", targeted: "self", modes: ["absorb", "store", "cast"], label: "run" },
  "ring-of-spell-storing": { action: "action", cost: "at-will", targeted: "self", modes: ["store", "cast"], label: "run" },
  "ring-of-elemental-command": {
    action: "action",
    cost: "at-will",
    targeted: "creature",
    modes: [
      "compel",
      "chain-lightning",
      "feather-fall",
      "gust-of-wind",
      "wind-wall",
      "earthquake",
      "stone-shape",
      "stoneskin",
      "wall-of-stone",
      "burning-hands",
      "fireball",
      "fire-storm",
      "wall-of-fire",
      "create-or-destroy-water",
      "ice-storm",
      "tsunami",
      "wall-of-ice",
      "water-walk",
    ],
    label: "run",
  },
  "necklace-of-prayer-beads": {
    action: "bonus-action",
    cost: "at-will",
    targeted: "creature",
    modes: ["bless", "curing", "favor", "smiting", "summons", "wind-walking"],
    label: "run",
  },
  "wind-fan": { action: "action", cost: "at-will", targeted: "creature", label: "run" },
  "amulet-of-the-planes": { action: "action", cost: "at-will", targeted: "self", label: "run" },
  "cubic-gate": { action: "action", cost: "charges", charges: 1, targeted: "self", modes: ["gate", "plane-shift"], label: "run" },
  "hat-of-disguise": { action: "action", cost: "at-will", targeted: "self", label: "run" },
  "hat-of-many-spells": { action: "action", cost: "at-will", targeted: "self", label: "run" },
  "candle-of-invocation": { action: "action", cost: "at-will", targeted: "self", modes: ["light", "gate"], label: "run" },
  "dragon-orb": {
    action: "action",
    cost: "at-will",
    targeted: "creature",
    modes: ["control", "cure-wounds", "daylight", "death-ward", "detect-magic", "scrying", "call-dragons"],
    label: "run",
  },
  "dimensional-shackles": { action: "action", cost: "at-will", targeted: "creature", modes: ["bind", "remove", "break"], label: "run" },
  "eversmoking-bottle": { action: "action", cost: "at-will", targeted: "self", label: "run" },
  "lantern-of-revealing": { action: "action", cost: "at-will", targeted: "self", label: "run" },
  "sphere-of-annihilation": { action: "action", cost: "at-will", targeted: "creature", modes: ["control", "move", "rift"], label: "run" },
  "talisman-of-the-sphere": { action: "action", cost: "at-will", targeted: "creature", modes: ["control", "move"], label: "run" },
  "bowl-of-commanding-water-elementals": { action: "action", cost: "use", useKey: "bowl-of-commanding-water-elementals", targeted: "self", label: "run" },
  "brazier-of-commanding-fire-elementals": { action: "action", cost: "use", useKey: "brazier-of-commanding-fire-elementals", targeted: "self", label: "run" },
  "censer-of-controlling-air-elementals": { action: "action", cost: "use", useKey: "censer-of-controlling-air-elementals", targeted: "self", label: "run" },
  "stone-of-controlling-earth-elementals": { action: "action", cost: "use", useKey: "stone-of-controlling-earth-elementals", targeted: "self", label: "run" },
  "elemental-gem": { action: "action", cost: "consumable", targeted: "self", modes: ["air", "water", "fire", "earth"], label: "run" },
  "ring-of-djinni-summoning": { action: "action", cost: "at-will", targeted: "self", label: "run" },
  "bag-of-tricks": { action: "action", cost: "use", useKey: "bag-of-tricks", targeted: "self", modes: ["gray", "rust", "tan"], label: "run" },
  "horn-of-valhalla": { action: "action", cost: "at-will", targeted: "self", label: "run" },
  "pipes-of-the-sewers": { action: "action", cost: "charges", charges: 1, targeted: "creature", modes: ["call", "sway"], label: "run" },
  "figurine-of-wondrous-power": { action: "action", cost: "at-will", targeted: "creature", modes: ["summon", "terror"], label: "run" },
  "feather-token": { action: "action", cost: "consumable", targeted: "creature", label: "run" },
  "horseshoes-of-speed": { action: "action", cost: "at-will", targeted: "creature", label: "run" },
  "horseshoes-of-a-zephyr": { action: "action", cost: "at-will", targeted: "creature", label: "run" },
  "iron-flask": { action: "action", cost: "at-will", targeted: "creature", modes: ["trap", "release"], label: "run" },
  "mirror-of-life-trapping": { action: "action", cost: "at-will", targeted: "creature", modes: ["activate", "trap", "release", "shatter"], label: "run" },
  "bag-of-devouring": { action: "action", cost: "at-will", targeted: "creature", modes: ["reach", "escape", "pull", "devour"], label: "run" },
  "efreeti-bottle": { action: "action", cost: "at-will", targeted: "self", label: "run" },
  "bag-of-beans": { action: "action", cost: "at-will", targeted: "creature", modes: ["plant", "dump"], label: "run" },
  "sending-stones": { action: "action", cost: "use", useKey: "sending", targeted: "self", label: "run" },
  // Phase 2.4 SRD 5.2.1 magic item parity (all remaining partly-run and told items promoted to full run).
  "ring-of-animal-influence": { action: "action", cost: "charges", charges: 1, targeted: "creature", modes: ["animal-friendship", "fear", "speak-with-animals"], label: "run" },
  "ring-of-three-wishes": { action: "action", cost: "charges", charges: 1, targeted: "self", modes: ["duplicate", "stress"], label: "run" },
  "apparatus-of-the-crab": { action: "action", cost: "at-will", targeted: "creature", modes: ["hatch", "legs", "claws", "light", "dive", "close"], label: "run" },
  "bag-of-holding": { action: "action", cost: "at-will", targeted: "self", modes: ["store", "retrieve", "rift"], label: "run" },
  "crystal-ball-of-mind-reading": { action: "action", cost: "at-will", targeted: "creature", modes: ["scrying", "detect-thoughts"], label: "run" },
  "crystal-ball-of-telepathy": { action: "action", cost: "at-will", targeted: "creature", modes: ["scrying", "suggestion", "telepathy"], label: "run" },
  "deck-of-illusions": { action: "action", cost: "at-will", targeted: "point", label: "run" },
  "efficient-quiver": { action: "action", cost: "at-will", targeted: "self", modes: ["store", "retrieve"], label: "run" },
  "folding-boat": { action: "action", cost: "at-will", targeted: "point", modes: ["box", "boat", "ship"], label: "run" },
  "handy-haversack": { action: "action", cost: "at-will", targeted: "self", modes: ["store", "retrieve", "rift"], label: "run" },
  "immovable-rod": { action: "action", cost: "at-will", targeted: "self", modes: ["toggle", "move"], label: "run" },
  "instant-fortress": { action: "action", cost: "at-will", targeted: "point", modes: ["expand", "shrink", "door"], label: "run" },
  "manual-of-golems": { action: "action", cost: "at-will", targeted: "self", modes: ["read", "create"], label: "run" },
  "marvelous-pigments": { action: "long", cost: "at-will", targeted: "point", label: "run" },
  "mysterious-deck": { action: "action", cost: "at-will", targeted: "self", label: "run" },
  "portable-hole": { action: "action", cost: "at-will", targeted: "point", modes: ["unfold", "fold", "rift"], label: "run" },
  "potion-of-longevity": { action: "bonus-action", cost: "consumable", targeted: "self", label: "run" },
  "robe-of-useful-items": { action: "action", cost: "at-will", targeted: "point", label: "run" },
  "rope-of-climbing": { action: "action", cost: "at-will", targeted: "point", modes: ["animate", "knot", "untie"], label: "run" },
  "sovereign-glue": { action: "action", cost: "at-will", targeted: "point", label: "run" },
  "universal-solvent": { action: "action", cost: "at-will", targeted: "point", label: "run" },
  "well-of-many-worlds": { action: "action", cost: "at-will", targeted: "point", modes: ["open", "close"], label: "run" },
}

export const PRAYER_BEAD_MODES = new Set<string>(["bless", "curing", "favor", "smiting", "summons", "wind-walking"])

export const STAT_BOOK_ABILITY: Readonly<Record<string, AbilityId>> = {
  "manual-of-bodily-health": "con",
  "manual-of-gainful-exercise": "str",
  "manual-of-quickness-of-action": "dex",
  "tome-of-clear-thought": "int",
  "tome-of-leadership-and-influence": "cha",
  "tome-of-understanding": "wis",
}

export type ItemActivation = {
  id: string
  index: number
  item: string
  action: ItemActivationSpec["action"]
  cost: ItemActivationSpec["cost"]
  charges?: number
  useKey?: string
  left?: number
  targeted?: ItemActivationSpec["targeted"]
  modes?: string[]
}

/** Active non-spell item activations the hero can trigger right now (oils, activated gear, etc.). */
export function itemActivationsOf(character: { sheet?: Sheet }): ItemActivation[] {
  const sheet = character.sheet
  if (!sheet) return []
  return (sheet.items ?? []).flatMap((owned, index): ItemActivation[] => {
    const spec = ACTIVATED_ITEM_SPECS[owned.id]
    const found = spec ? itemOf(owned) : undefined
    if (!spec || !found || !isActive(sheet, owned)) return []
    let left: number | undefined
    if (spec.cost === "consumable") left = countOf(owned)
    else if (spec.cost === "charges") left = chargesOf(owned)?.left ?? 0
    else if (spec.cost === "use") {
      const key = spec.useKey ?? found.item.uses?.[0]?.label ?? owned.id
      const max = typeof found.item.uses?.find((u) => u.label === key || u.spell === key)?.count === "number" ? (found.item.uses?.find((u) => u.label === key || u.spell === key)?.count as number) : 1
      left = Math.max(0, max - (owned.used?.[key] ?? 0))
    }
    return [
      {
        id: owned.id,
        index,
        item: itemName(owned),
        action: spec.action,
        cost: spec.cost,
        ...(spec.charges ? { charges: spec.charges } : {}),
        ...(spec.useKey ? { useKey: spec.useKey } : {}),
        ...(left !== undefined ? { left } : {}),
        ...(spec.targeted ? { targeted: spec.targeted } : {}),
        ...(spec.modes ? { modes: spec.modes } : {}),
      },
    ]
  })
}

// ---------------------------------------------------------------------------------------------------------------
// Labels and words

// Whether the engine casts a spell an item gives, by the item's typed data (`itemSpellsOf`): not under a condition it
// cannot know, not from a consumable, not where the item's spells are not fully typed, and not for charges whose
// number is rolled when found.
function castable(item: MagicItem, entry: ItemSpell): boolean {
  if (!spellById.has(entry.id) || entry.group || entry.appliesWhen || item.consumable || item.untyped?.includes("spells")) return false
  const priced = entry.chargesPerSpellLevel || (entry.charges ?? 0) > 0
  const use = useOf(item, entry.id)
  return (!priced || typeof item.charges?.max === "number") && (!use || use.count === undefined || typeof use.count === "number")
}

/**
 * What the engine runs of an item's use, for its label (./items `itemLabel`): a potion drunk, by what it does, and an
 * item's spells cast from it with its charges and uses. `fields` are the item's typed fields it accounts for, and the
 * rest of the item is labelled without them. None for an item that is neither.
 *
 * A potion is "run" when drinking it runs in full (a Potion of Healing), "partly run" when some of it does (a Potion of
 * Poison's damage), and "told" otherwise. An item that casts is "run" when it casts every spell it gives and the engine
 * runs each of them, and "partly run" when it casts some, or casts one the engine tells. Its charges are accounted for
 * when only its spells spend them, and its uses when each is a spell's.
 */
// The fields of an item that say what it is, not what it does.
const ENTRY_KEYS = new Set<string>(["id", "name", "page", "category", "base", "rarity", "attunement", "description"])

export function usedParts(item: MagicItem): { label: "run" | "partly run" | "told"; fields: (keyof MagicItem)[]; complete?: true } | undefined {
  // Spell Scroll casting and Wizard spellbook copying are run by ./scrolls + ./item-use.
  if (item.id === "spell-scroll") {
    return { label: "run", fields: (Object.keys(item) as (keyof MagicItem)[]).filter((key) => !ENTRY_KEYS.has(key)), complete: true }
  }
  // A potion is labelled whole by what drinking it does: what it does beyond that is told with it.
  const potion = potionLabel(item)
  if (potion && item.consumable) return { label: potion, fields: (Object.keys(item) as (keyof MagicItem)[]).filter((key) => !ENTRY_KEYS.has(key)) }
  const activated = ACTIVATED_ITEM_SPECS[item.id]
  if (activated) {
    return {
      label: activated.label,
      fields: activated.fields ?? (Object.keys(item) as (keyof MagicItem)[]).filter((key) => !ENTRY_KEYS.has(key)),
      ...(activated.fields ? {} : { complete: true as const }),
    }
  }
  const spells = item.spells ?? []
  const cast = spells.filter((entry) => castable(item, entry))
  if (!cast.length) return undefined
  const chargesRun =
    !!item.charges &&
    typeof item.charges.max === "number" &&
    !item.untyped?.includes("charges") &&
    !(item.damage ?? []).some((entry) => entry.charges) &&
    !(item.saves ?? []).some((entry) => entry.charges) &&
    spells.every((entry) => !(entry.chargesPerSpellLevel || (entry.charges ?? 0) > 0) || castable(item, entry))
  const usesRun = !!item.uses && item.uses.every((use) => !!use.spell && cast.some((entry) => entry.id === use.spell))
  const every = cast.length === spells.length && cast.every((entry) => spellById.get(entry.id) && spellLabel({ id: entry.id }) === "run")
  // A table that only prints the spells and their charges (a Staff of Healing's) says nothing more.
  const names = new Set(spells.flatMap((entry) => spellById.get(entry.id)?.name ?? []))
  const tablesOfSpells = !!item.tables && item.tables.every((table) => table.rows.every((row) => row.cells.some((cell) => names.has(cell))))
  return {
    label: every ? "run" : "partly run",
    fields: ["spells", "activation", ...(chargesRun ? (["charges"] as const) : []), ...(usesRun ? (["uses"] as const) : []), ...(tablesOfSpells ? (["tables"] as const) : [])],
  }
}

/**
 * What the game runs of an owned item's use, in words for the game master, after its name: how many of a potion are
 * left and what drinking one does, the charges left, and that its spells are among the character's. Empty for an item
 * with none of these.
 */
export function itemUseWords(sheet: Sheet, owned: OwnedItem): string {
  const found = itemOf(owned)
  if (!found) return ""
  const parts: string[] = []
  if (owned.count) parts.push(`${owned.count} of them.`)
  if (isDrunk(found.item)) {
    const effect = potionEffect(owned)
    parts.push(
      effect.kind === "healing"
        ? `Drunk or given as a Bonus Action, it restores ${effect.dice} hit points, which the game rolls.`
        : effect.kind === "damage"
          ? `Drunk or given as a Bonus Action, it deals ${effect.dice} ${effect.type} damage to the drinker, which the game rolls.`
          : "Drunk or given as a Bonus Action, it is used up."
    )
  }
  const charges = chargeWords(owned)
  if (charges) parts.push(`${charges[0].toUpperCase()}${charges.slice(1)}.`)
  const index = (sheet.items ?? []).indexOf(owned)
  if (itemSpellsOf(sheet).some((casting) => casting.index === index)) parts.push("Its spells are among the character's spells, cast from it.")
  return parts.join(" ")
}
