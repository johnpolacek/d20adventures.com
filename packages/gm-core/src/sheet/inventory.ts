import { idSchema } from "@d20/srd"
import { equipmentById } from "@d20/srd/equipment"
import { magicItemById } from "@d20/srd/magic-items"
import { poisonById } from "@d20/srd/poisons"
import { z } from "zod"
import { attacksOf } from "./attack"
import { formatCopper } from "./coins"
import { casterOf, deriveSheet } from "./derive"
import { itemGrantsArmorProficiency } from "./item-effects"
import { countOf } from "./item-use"
import { attune, attunementLimitOf, endAttunement, itemName, itemProblems } from "./items"
import {
  addPackEntries,
  normalizePackEntry,
  normalizePartyPack,
  packEntryCount,
  type PackEntryData,
  type PartyPack,
  removePackEntryAt,
} from "./party-pack"
import { resolveWeaponPoison } from "./poisons"
import type { OwnedItem, PackEntry, Sheet } from "./sheet"

export type InventoryOk = { ok: true; sheet: Sheet; summary: string; warnings?: string[] }
export type InventoryErr = { ok: false; reason: string }
export type InventoryResult = InventoryOk | InventoryErr

export type TransferOp =
  | { direction: "toParty" | "fromParty" | "toHero"; targetHeroId?: string; what: "copper"; amount: number }
  | { direction: "toParty" | "fromParty" | "toHero"; targetHeroId?: string; what: "pack"; index: number; qty?: number }
  | { direction: "toParty" | "fromParty" | "toHero"; targetHeroId?: string; what: "item"; index: number }

export type TransferResult =
  | { ok: true; from: Sheet; to?: Sheet; partyPack: PartyPack; summary: string }
  | { ok: false; reason: string }

export const transferOpSchema = z.discriminatedUnion("what", [
  z.strictObject({
    direction: z.enum(["toParty", "fromParty", "toHero"]),
    targetHeroId: z.string().min(1).max(100).optional(),
    what: z.literal("copper"),
    amount: z.number().int().min(1),
  }),
  z.strictObject({
    direction: z.enum(["toParty", "fromParty", "toHero"]),
    targetHeroId: z.string().min(1).max(100).optional(),
    what: z.literal("pack"),
    index: z.number().int().min(0),
    qty: z.number().int().min(1).optional(),
  }),
  z.strictObject({
    direction: z.enum(["toParty", "fromParty", "toHero"]),
    targetHeroId: z.string().min(1).max(100).optional(),
    what: z.literal("item"),
    index: z.number().int().min(0),
  }),
])

export const inventoryActionSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("equipArmor"), equipmentId: idSchema.nullable() }),
  z.strictObject({ kind: z.literal("toggleShield"), equip: z.boolean() }),
  z.strictObject({ kind: z.literal("equipWeapon"), equipmentId: idSchema }),
  z.strictObject({ kind: z.literal("unequipWeapon"), equipmentId: idSchema }),
  z.strictObject({ kind: z.literal("attune"), itemIndex: z.number().int().min(0) }),
  z.strictObject({ kind: z.literal("unattune"), itemIndex: z.number().int().min(0) }),
  z.strictObject({ kind: z.literal("transfer"), op: transferOpSchema }),
  z.strictObject({ kind: z.literal("coatWeapon"), weaponId: idSchema, poisonId: idSchema }),
])
export type InventoryAction = z.infer<typeof inventoryActionSchema>

function cleanPack(entries: PackEntryData[]): PackEntry[] | undefined {
  return entries.length > 0 ? (entries as PackEntry[]) : undefined
}

function withPack(sheet: Sheet, entries: PackEntryData[]): Sheet {
  const nextPack = cleanPack(entries)
  if (!nextPack) {
    const { pack: _removed, ...rest } = sheet
    return rest
  }
  return { ...sheet, pack: nextPack }
}

function findEquipmentIndex(pack: readonly PackEntryData[] | undefined, equipmentId: string): number {
  return (pack ?? []).findIndex((entry) => (entry.kind ?? "equipment") === "equipment" && entry.id === equipmentId)
}

function newItemProblems(before: Sheet, after: Sheet): string[] {
  const had = new Set(itemProblems(before, casterOf(before)))
  return itemProblems(after, casterOf(after)).filter((problem) => !had.has(problem))
}

function consumableItem(owned: Pick<OwnedItem, "id">): boolean {
  return Boolean(magicItemById.get(owned.id)?.consumable)
}

function sameOwnedItem(a: Pick<OwnedItem, "id" | "variant" | "base">, b: Pick<OwnedItem, "id" | "variant" | "base">): boolean {
  return a.id === b.id && a.variant === b.variant && a.base === b.base
}

function withOwnedCount(owned: OwnedItem, count: number): OwnedItem {
  const { count: _removed, ...rest } = owned
  return count > 1 ? { ...rest, count } : rest
}

function addOwnedItem(items: readonly OwnedItem[], owned: OwnedItem): OwnedItem[] {
  const { count: _c, attuned: _a, ...one } = owned
  const existing = consumableItem(one) ? items.findIndex((entry) => sameOwnedItem(entry, one)) : -1
  if (existing >= 0) {
    return items.map((entry, idx) => (idx === existing ? withOwnedCount(entry, countOf(entry) + 1) : entry))
  }
  return [...items, one]
}

function removeOwnedItemAt(items: readonly OwnedItem[], index: number): { next: OwnedItem[]; removed?: OwnedItem } {
  const owned = items[index]
  if (!owned) return { next: [...items] }
  const count = countOf(owned)
  const { count: _c, attuned: _a, ...single } = owned
  if (count > 1) {
    return {
      next: items.map((entry, idx) => (idx === index ? withOwnedCount(entry, count - 1) : entry)),
      removed: single,
    }
  }
  return {
    next: items.filter((_, idx) => idx !== index),
    removed: single,
  }
}

/** Display name for any PackEntry (SRD equipment, SRD poison, or custom item). */
export function packEntryName(entry: PackEntryData): string {
  if (entry.name) return entry.name
  const weaponPoison = resolveWeaponPoison(entry.id)
  if (weaponPoison) return weaponPoison.name
  if (entry.kind === "poison") return poisonById.get(entry.id)?.name ?? entry.id
  return equipmentById.get(entry.id)?.name ?? entry.id
}

/**
 * Equip armor from `sheet.pack` or doff worn armor (`equipmentId === null`).
 * Per SRD 5.2.1, donning/doffing armor takes minutes (`donMinutes`/`doffMinutes` > 0) and is blocked in combat.
 * Missing armor training or Strength requirements warn without blocking, matching SRD rules.
 */
export function equipArmor(sheet: Sheet, equipmentId: string | null, ctx: { inCombat: boolean }): InventoryResult {
  if (ctx.inCombat) {
    return { ok: false, reason: "Donning or doffing armor takes minutes and cannot be done in combat." }
  }
  const pack = sheet.pack ?? []
  if (equipmentId === null) {
    if (!sheet.armor) return { ok: false, reason: "No armor is currently worn." }
    const oldEntry = equipmentById.get(sheet.armor)
    const nextPack = addPackEntries(pack, [{ id: sheet.armor, kind: "equipment" }])
    const { armor: _removed, ...rest } = sheet
    const next = withPack(rest, nextPack)
    return { ok: true, sheet: next, summary: `Doffs ${oldEntry?.name ?? sheet.armor}.` }
  }

  const armor = equipmentById.get(equipmentId)
  if (!armor || armor.kind !== "armor" || armor.category === "shield") {
    return { ok: false, reason: `"${equipmentId}" is not wearable armor.` }
  }
  if (sheet.armor === equipmentId) {
    return { ok: false, reason: `Already wearing ${armor.name}.` }
  }
  const packIdx = findEquipmentIndex(pack, equipmentId)
  if (packIdx < 0) {
    return { ok: false, reason: `${armor.name} is not in the hero's backpack.` }
  }
  let nextPack = removePackEntryAt(pack, packIdx, 1).entries
  if (sheet.armor) {
    nextPack = addPackEntries(nextPack, [{ id: sheet.armor, kind: "equipment" }])
  }
  const next = withPack({ ...sheet, armor: equipmentId }, nextPack)
  const problems = newItemProblems(sheet, next)
  if (problems.length) return { ok: false, reason: problems[0] }

  const derived = deriveSheet(next)
  const warnings: string[] = []
  if (!derived.armorTraining.includes(armor.category) && !itemGrantsArmorProficiency({ ...sheet, armor: equipmentId })) {
    warnings.push(`Not trained in ${armor.category} armor: Disadvantage on Strength and Dexterity D20 Tests, and cannot cast spells.`)
  }
  if (armor.strengthRequired && derived.abilityScores.str < armor.strengthRequired) {
    warnings.push(`Strength ${derived.abilityScores.str} is below ${armor.strengthRequired}: Speed reduced by 10 ft.`)
  }
  return {
    ok: true,
    sheet: next,
    summary: `Dons ${armor.name} (AC ${derived.armorClass}).`,
    ...(warnings.length ? { warnings } : {}),
  }
}

/**
 * Don or doff a Shield between `sheet.shield` and `sheet.pack`.
 * Free in exploration; requires an available Utilize action in combat per SRD 5.2.1.
 */
export function toggleShield(
  sheet: Sheet,
  equip: boolean,
  ctx: { inCombat: boolean; actionAvailable?: boolean }
): InventoryResult {
  if (ctx.inCombat && ctx.actionAvailable === false) {
    return { ok: false, reason: "Donning or doffing a Shield in combat requires the Utilize action." }
  }
  const pack = sheet.pack ?? []
  if (equip) {
    if (sheet.shield) return { ok: false, reason: "Already carrying a Shield." }
    const packIdx = findEquipmentIndex(pack, "shield")
    if (packIdx < 0) return { ok: false, reason: "No Shield in the hero's backpack." }
    const nextPack = removePackEntryAt(pack, packIdx, 1).entries
    const next = withPack({ ...sheet, shield: true }, nextPack)
    const problems = newItemProblems(sheet, next)
    if (problems.length) return { ok: false, reason: problems[0] }
    const derived = deriveSheet(next)
    const warnings: string[] = []
    if (!derived.armorTraining.includes("shields")) {
      warnings.push("Not trained with Shields: no AC bonus, Disadvantage on Strength and Dexterity D20 Tests, and cannot cast spells.")
    }
    return {
      ok: true,
      sheet: next,
      summary: `Equips Shield (AC ${derived.armorClass}).`,
      ...(warnings.length ? { warnings } : {}),
    }
  }

  if (!sheet.shield) return { ok: false, reason: "Not carrying a Shield." }
  const nextPack = addPackEntries(pack, [{ id: "shield", kind: "equipment" }])
  const { shield: _removed, ...rest } = sheet
  const next = withPack(rest, nextPack)
  const derived = deriveSheet(next)
  return {
    ok: true,
    sheet: next,
    summary: `Stows Shield (AC ${derived.armorClass}).`,
  }
}

/** Move a carried weapon from `sheet.pack` into `sheet.weapons`. Magic base bindings activate automatically. */
export function equipWeapon(sheet: Sheet, equipmentId: string): InventoryResult {
  const weapon = equipmentById.get(equipmentId)
  if (!weapon || weapon.kind !== "weapon") {
    return { ok: false, reason: `"${equipmentId}" is not a weapon.` }
  }
  if ((sheet.weapons ?? []).includes(equipmentId)) {
    return { ok: false, reason: `${weapon.name} is already equipped.` }
  }
  const pack = sheet.pack ?? []
  const packIdx = findEquipmentIndex(pack, equipmentId)
  if (packIdx < 0) {
    return { ok: false, reason: `${weapon.name} is not in the hero's backpack.` }
  }
  const nextPack = removePackEntryAt(pack, packIdx, 1).entries
  const next = withPack({ ...sheet, weapons: [...(sheet.weapons ?? []), equipmentId] }, nextPack)
  const problems = newItemProblems(sheet, next)
  if (problems.length) return { ok: false, reason: problems[0] }
  return { ok: true, sheet: next, summary: `Equips ${weapon.name}.` }
}

/** Move an equipped weapon from `sheet.weapons` into `sheet.pack`. */
export function unequipWeapon(sheet: Sheet, equipmentId: string): InventoryResult {
  const weapon = equipmentById.get(equipmentId)
  if (!weapon || weapon.kind !== "weapon") {
    return { ok: false, reason: `"${equipmentId}" is not a weapon.` }
  }
  const weapons = sheet.weapons ?? []
  if (!weapons.includes(equipmentId)) {
    return { ok: false, reason: `${weapon.name} is not currently equipped.` }
  }
  const nextWeapons = weapons.filter((id) => id !== equipmentId)
  const nextPack = addPackEntries(sheet.pack ?? [], [{ id: equipmentId, kind: "equipment" }])
  const base: Sheet = nextWeapons.length > 0 ? { ...sheet, weapons: nextWeapons } : (() => {
    const { weapons: _removed, ...rest } = sheet
    return rest
  })()
  // A weapon put away is wiped clean: its poison does not wait in the pack.
  const wiped: Sheet = (() => {
    if (!base.coated?.[equipmentId]) return base
    const { [equipmentId]: _wiped, ...coated } = base.coated
    if (Object.keys(coated).length) return { ...base, coated }
    const { coated: _none, ...rest } = base
    return rest
  })()
  const next = withPack(wiped, nextPack)
  return { ok: true, sheet: next, summary: `Stows ${weapon.name} in backpack.` }
}

/**
 * Attune to a magic item in `sheet.items[itemIndex]`.
 * Blocked during combat (requires Short Rest / out-of-combat downtime); checks prerequisites, attunement limit
 * (3, or 4 for Thief's Use Magic Device), and re-validates `itemProblems()`.
 */
export function attuneItem(sheet: Sheet, itemIndex: number, ctx: { inCombat: boolean }): InventoryResult {
  if (ctx.inCombat) {
    return { ok: false, reason: "Attuning to a magic item requires a Short Rest and cannot be done in combat." }
  }
  const owned = sheet.items?.[itemIndex]
  if (!owned) return { ok: false, reason: "The hero owns no such item." }
  const res = attune(sheet, itemIndex, casterOf(sheet))
  if ("problem" in res) return { ok: false, reason: res.problem }
  const problems = newItemProblems(sheet, res.sheet)
  if (problems.length) return { ok: false, reason: problems[0] }
  return { ok: true, sheet: res.sheet, summary: `Attunes to ${itemName(owned)}.` }
}

/** End Attunement on a magic item in `sheet.items[itemIndex]`. Cursed items refuse unattuning by choice. */
export function unattuneItem(sheet: Sheet, itemIndex: number): InventoryResult {
  const owned = sheet.items?.[itemIndex]
  if (!owned) return { ok: false, reason: "The hero owns no such item." }
  const res = endAttunement(sheet, itemIndex, "choice")
  if ("problem" in res) return { ok: false, reason: res.problem }
  return { ok: true, sheet: res.sheet, summary: `Ends attunement to ${itemName(owned)}.` }
}

/**
 * Transfer copper, a backpack entry, or a magic item between a hero and the shared Party Pack,
 * or between two living heroes in the same scene (`direction: "toHero"`).
 * Automatically ends Attunement on magic items transferred out (refusing cursed attuned items).
 */
export function transferBetweenHeroAndPack(
  hero: Sheet,
  partyPack: Partial<PartyPack> | null | undefined,
  op: TransferOp,
  otherHero?: Sheet
): TransferResult {
  const pack = normalizePartyPack(partyPack)

  if (op.direction === "toHero" && !otherHero) {
    return { ok: false, reason: "Target hero is not available for transfer." }
  }

  if (op.what === "copper") {
    const amount = Math.floor(op.amount)
    if (!Number.isInteger(amount) || amount <= 0) {
      return { ok: false, reason: "Transfer amount must be at least 1 cp." }
    }
    if (op.direction === "toParty") {
      const have = hero.copper ?? 0
      if (have < amount) return { ok: false, reason: `Not enough coin (have ${formatCopper(have)}).` }
      return {
        ok: true,
        from: { ...hero, copper: have - amount },
        partyPack: { ...pack, copper: pack.copper + amount },
        summary: `Deposits ${formatCopper(amount)} into the Party Pack.`,
      }
    }
    if (op.direction === "fromParty") {
      if (pack.copper < amount) return { ok: false, reason: `Not enough coin in Party Pack (have ${formatCopper(pack.copper)}).` }
      return {
        ok: true,
        from: { ...hero, copper: (hero.copper ?? 0) + amount },
        partyPack: { ...pack, copper: pack.copper - amount },
        summary: `Takes ${formatCopper(amount)} from the Party Pack.`,
      }
    }
    // toHero
    const have = hero.copper ?? 0
    if (have < amount) return { ok: false, reason: `Not enough coin (have ${formatCopper(have)}).` }
    return {
      ok: true,
      from: { ...hero, copper: have - amount },
      to: { ...otherHero!, copper: (otherHero!.copper ?? 0) + amount },
      partyPack: pack,
      summary: `Gives ${formatCopper(amount)}.`,
    }
  }

  if (op.what === "pack") {
    const qty = op.qty ?? 1
    if (op.direction === "toParty") {
      const { entries, removed } = removePackEntryAt(hero.pack ?? [], op.index, qty)
      if (!removed) return { ok: false, reason: "That item is not in the hero's backpack." }
      const nextPack = { ...pack, gear: addPackEntries(pack.gear, [removed]) }
      const label = packEntryCount(removed) > 1 ? `${packEntryCount(removed)}× ${packEntryName(removed)}` : packEntryName(removed)
      return { ok: true, from: withPack(hero, entries), partyPack: nextPack, summary: `Deposits ${label} into the Party Pack.` }
    }
    if (op.direction === "fromParty") {
      const { entries, removed } = removePackEntryAt(pack.gear, op.index, qty)
      if (!removed) return { ok: false, reason: "That item is not in the Party Pack." }
      const nextHero = withPack(hero, addPackEntries(hero.pack ?? [], [removed]))
      const label = packEntryCount(removed) > 1 ? `${packEntryCount(removed)}× ${packEntryName(removed)}` : packEntryName(removed)
      return { ok: true, from: nextHero, partyPack: { ...pack, gear: entries }, summary: `Takes ${label} from the Party Pack.` }
    }
    // toHero
    const { entries, removed } = removePackEntryAt(hero.pack ?? [], op.index, qty)
    if (!removed) return { ok: false, reason: "That item is not in the hero's backpack." }
    const nextOther = withPack(otherHero!, addPackEntries(otherHero!.pack ?? [], [removed]))
    const label = packEntryCount(removed) > 1 ? `${packEntryCount(removed)}× ${packEntryName(removed)}` : packEntryName(removed)
    return { ok: true, from: withPack(hero, entries), to: nextOther, partyPack: pack, summary: `Hands over ${label}.` }
  }

  // op.what === "item" (magic items)
  if (op.direction === "fromParty") {
    const { next, removed } = removeOwnedItemAt(pack.items as OwnedItem[], op.index)
    if (!removed) return { ok: false, reason: "That magic item is not in the Party Pack." }
    const nextHero: Sheet = { ...hero, items: addOwnedItem(hero.items ?? [], removed) }
    return {
      ok: true,
      from: nextHero,
      partyPack: { ...pack, items: next },
      summary: `Takes ${itemName(removed)} from the Party Pack.`,
    }
  }

  // Moving OUT of hero (toParty or toHero): clear Attunement first, blocking cursed attuned items.
  const owned = hero.items?.[op.index]
  if (!owned) return { ok: false, reason: "The hero owns no such magic item." }
  const released = owned.attuned ? endAttunement(hero, op.index, "choice") : { sheet: hero }
  if ("problem" in released) return { ok: false, reason: released.problem }
  const { next: remainingItems, removed } = removeOwnedItemAt(released.sheet.items ?? [], op.index)
  if (!removed) return { ok: false, reason: "The hero owns no such magic item." }
  const nextHero: Sheet =
    remainingItems.length > 0
      ? { ...released.sheet, items: remainingItems }
      : (() => {
          const { items: _removed, ...rest } = released.sheet
          return rest
        })()

  if (op.direction === "toParty") {
    return {
      ok: true,
      from: nextHero,
      partyPack: { ...pack, items: addOwnedItem(pack.items as OwnedItem[], removed) },
      summary: `Deposits ${itemName(removed)} into the Party Pack.`,
    }
  }

  // toHero
  const nextOther: Sheet = { ...otherHero!, items: addOwnedItem(otherHero!.items ?? [], removed) }
  return {
    ok: true,
    from: nextHero,
    to: nextOther,
    partyPack: pack,
    summary: `Hands ${itemName(removed)} over.`,
  }
}

/** Plain UI view of a hero's equipped gear, attunement slots, backpack, and coin. */
export type SheetGearView = {
  copper: number
  coinLabel: string
  armor?: { id: string; name: string; category: string }
  shield: boolean
  weapons: Array<{
    id: string
    name: string
    bonus: number
    damage: string
    coatable?: boolean
    coated?: { poisonId: string; poisonName: string; hitsLeft: number }
  }>
  attunement: { used: number; limit: number }
  pack: Array<{
    index: number
    id: string
    kind: PackEntryData["kind"]
    name: string
    count: number
    description?: string
    valueCp?: number
    equippable?: "armor" | "shield" | "weapon"
    coatablePoison?: boolean
  }>
}

/** Build the Gear section view for CharacterCard from a hero's rules Sheet. */
export function gearViewOf(sheet: Sheet): SheetGearView {
  const copper = sheet.copper ?? 0
  const armorEntry = sheet.armor ? equipmentById.get(sheet.armor) : undefined
  const attacks = attacksOf({ type: "pc", sheet })
  const weapons = (sheet.weapons ?? []).map((id) => {
    const entry = equipmentById.get(id)
    const attack = attacks.find((a) => a.id === id)
    const damage = attack
      ? attack.damage.map((d) => `${d.dice ?? String(d.amount ?? 0)} ${d.type}`).join(" + ")
      : ""
    const coating = sheet.coated?.[id]
    const coatable = entry?.kind === "weapon" && (entry.damage.type === "piercing" || entry.damage.type === "slashing")
    return {
      id,
      name: attack?.name ?? entry?.name ?? id,
      bonus: attack?.bonus ?? 0,
      damage,
      ...(coatable ? { coatable: true } : {}),
      ...(coating
        ? {
            coated: {
              poisonId: coating.poisonId,
              poisonName: resolveWeaponPoison(coating.poisonId)?.name ?? poisonById.get(coating.poisonId)?.name ?? coating.poisonId,
              hitsLeft: coating.hitsLeft,
            },
          }
        : {}),
    }
  })

  const pack = (sheet.pack ?? []).map((raw, index) => {
    const entry = normalizePackEntry(raw)
    const srdEquip = entry.kind === "equipment" ? equipmentById.get(entry.id) : undefined
    const equippable: "armor" | "shield" | "weapon" | undefined =
      srdEquip?.kind === "weapon"
        ? "weapon"
        : srdEquip?.kind === "armor"
          ? srdEquip.category === "shield"
            ? "shield"
            : "armor"
          : undefined
    const coatablePoison = (entry.kind === "poison" || entry.kind === "equipment") && Boolean(resolveWeaponPoison(entry.id))
    return {
      index,
      id: entry.id,
      kind: entry.kind,
      name: packEntryName(entry),
      count: packEntryCount(entry),
      ...(entry.description ? { description: entry.description } : {}),
      ...(entry.valueCp !== undefined ? { valueCp: entry.valueCp } : {}),
      ...(equippable ? { equippable } : {}),
      ...(coatablePoison ? { coatablePoison: true } : {}),
    }
  })

  return {
    copper,
    coinLabel: formatCopper(copper),
    ...(armorEntry && armorEntry.kind === "armor" ? { armor: { id: armorEntry.id, name: armorEntry.name, category: armorEntry.category } } : {}),
    shield: Boolean(sheet.shield),
    weapons,
    attunement: {
      used: (sheet.items ?? []).filter((item) => item.attuned).length,
      limit: attunementLimitOf(sheet),
    },
    pack,
  }
}
