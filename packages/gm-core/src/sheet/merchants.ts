import { equipmentById } from "@d20/srd/equipment"
import { magicItemById } from "@d20/srd/magic-items"
import { poisonById } from "@d20/srd/poisons"
import { z } from "zod"
import { influenceRollMode, isNpcDead, type WorldState } from "../story/world-state"
import { costToCopper, formatCopper } from "./coins"
import { countOf } from "./item-use"
import { endAttunement, entryProblems, itemName, itemOf } from "./items"
import { packEntryName } from "./inventory"
import {
  addPackEntries,
  type MerchantBuybackEntry,
  type MerchantRuntimeState,
  normalizePackEntry,
  normalizePartyPack,
  packEntryCount,
  type PackEntryData,
  type PartyPack,
  removePackEntryAt,
} from "./party-pack"
import { isBasicPoisonId, resolveWeaponPoison } from "./poisons"
import type { OwnedItem, PackEntry, Sheet } from "./sheet"

export const merchantStockKindSchema = z.enum(["equipment", "poison", "magic", "custom"])
export type MerchantStockKind = z.infer<typeof merchantStockKindSchema>

export const merchantStockItemSchema = z.strictObject({
  kind: merchantStockKindSchema,
  id: z.string().min(1),
  variant: z.string().min(1).optional(),
  base: z.string().min(1).optional(),
  name: z.string().min(1).max(80).optional(),
  description: z.string().max(240).optional(),
  /** Explicit override price in copper. When omitted, auto-derived from SRD 5.2.1 tables. */
  priceCp: z.number().int().min(0).optional(),
  qty: z.number().int().min(1).default(1),
})
export type MerchantStockItem = z.infer<typeof merchantStockItemSchema>

export const merchantHaggleSchema = z.union([
  z.literal(false),
  z.strictObject({
    dc: z.number().int().min(5).max(30),
    maxDiscountPct: z.number().int().min(1).max(50),
  }),
])
export type MerchantHaggle = z.infer<typeof merchantHaggleSchema>

export const merchantDefSchema = z.strictObject({
  id: z.string().min(1),
  npcId: z.string().min(1),
  name: z.string().min(1).max(80),
  buys: z.array(merchantStockKindSchema).default(["equipment", "custom"]),
  /** Resale fraction paid to the party (SRD 5.2.1 default: 0.5). */
  buyRate: z.number().min(0).max(1).default(0.5),
  /** `false` locks & hides haggling (honors fixed-price NPC limits like Bram and Karim). */
  haggle: merchantHaggleSchema.default(false),
  stock: z.array(merchantStockItemSchema).min(1),
})
export type MerchantDef = z.infer<typeof merchantDefSchema>

export const tradeActionSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("buy"),
    merchantId: z.string().min(1).max(100),
    stockKey: z.string().min(1).max(200),
    payFrom: z.enum(["hero", "party"]),
  }),
  z.strictObject({
    kind: z.literal("sell"),
    merchantId: z.string().min(1).max(100),
    source: z.enum(["pack", "item"]),
    index: z.number().int().min(0),
  }),
  z.strictObject({
    kind: z.literal("haggle"),
    merchantId: z.string().min(1).max(100),
    /** Natural d20 rolled for the Persuasion check (1-20), plus optional second d20 for Advantage/Disadvantage. */
    d20: z.number().int().min(1).max(20),
    second: z.number().int().min(1).max(20).optional(),
  }),
])
export type TradeAction = z.infer<typeof tradeActionSchema>

/** SRD 5.2.1 magic item rarity base prices in copper (1 gp = 100 cp); halved for consumables. */
const MAGIC_RARITY_CP: Record<string, number> = {
  common: 10000, // 100 gp
  uncommon: 40000, // 400 gp
  rare: 400000, // 4,000 gp
  "very-rare": 4000000, // 40,000 gp
  legendary: 20000000, // 200,000 gp
}

/**
 * Why a merchant will not trade now, or nothing when they will. Trade needs the merchant's NPC here and alive: one
 * dead, recorded dead in the world, fled, or not in the scene does not trade. A Hostile merchant does not trade either.
 */
export function merchantRefusal(
  merchant: Pick<MerchantDef, "npcId" | "name">,
  scene: { characters: readonly { id: string; dead?: true | boolean; fled?: true | boolean }[]; worldState?: Partial<Pick<WorldState, "deadNpcs" | "attitudes">> }
): string | undefined {
  const npc = scene.characters.find((character) => character.id === merchant.npcId)
  if (npc?.dead || isNpcDead(scene.worldState, merchant.npcId)) return `${merchant.name} is dead.`
  if (!npc || npc.fled) return `${merchant.name} is not here.`
  if (scene.worldState?.attitudes?.[merchant.npcId] === "hostile") return `${merchant.name} is hostile and will not trade.`
  return undefined
}

/**
 * The d20 a haggle keeps, by the merchant's attitude (`influenceRollMode`): the higher of two with Advantage, the lower
 * with Disadvantage. A roll at Disadvantage needs both dice. A roll at Advantage given one die keeps it.
 */
export function haggleNatural(mode: ReturnType<typeof influenceRollMode>, d20: number, second?: number): { natural: number } | { reason: string } {
  if (second === undefined) {
    return mode === "disadvantage" ? { reason: "Haggling with this merchant is at Disadvantage: roll two d20s." } : { natural: d20 }
  }
  return { natural: mode === "advantage" ? Math.max(d20, second) : mode === "disadvantage" ? Math.min(d20, second) : d20 }
}

/**
 * What buying back a sold item costs: what the merchant paid for it. A magic item keeps that price on its entry. A
 * pack entry keeps its own value, so it stacks with its twins once back, and its price is worked out again from it.
 */
export function buybackPriceCp(merchant: Pick<MerchantDef, "buyRate">, entry: MerchantBuybackEntry): number {
  if (entry.kind === "magic") return entry.priceCp
  return Math.floor((basePriceCpOf({ kind: entry.kind, id: entry.id, valueCp: entry.valueCp }) ?? 0) * merchant.buyRate)
}

// A sold pack entry as it goes back to a hero. Before buyback kept an item's own value, a sold entry carried the price
// paid as its value. Only a custom item's value is read, so an old equipment or poison entry drops it, and stacks again.
function boughtBack(entry: PackEntryData): PackEntryData {
  if (entry.kind === "custom" || entry.valueCp === undefined) return entry
  const { valueCp: _paid, ...rest } = entry
  return rest
}

/** Canonical stock key (`kind:id[:variant[:base]]`) used to track remaining quantity in `MerchantRuntimeState.stock`. */
export function stockKeyOf(item: Pick<MerchantStockItem, "kind" | "id" | "variant" | "base">): string {
  return [item.kind, item.id, item.variant, item.base].filter(Boolean).join(":")
}

/** Resolve the SRD base price in copper for an equipment, poison, magic, or custom item. */
export function basePriceCpOf(item: {
  kind: MerchantStockKind
  id: string
  variant?: string
  base?: string
  priceCp?: number
  valueCp?: number
}): number | undefined {
  if (typeof item.priceCp === "number") return Math.max(0, Math.floor(item.priceCp))
  if (item.kind === "custom") {
    return typeof item.valueCp === "number" ? Math.max(0, Math.floor(item.valueCp)) : undefined
  }
  if (item.kind === "equipment") {
    const entry = equipmentById.get(item.id)
    if (!entry) return undefined
    if ("cost" in entry && entry.cost) return costToCopper(entry.cost)
    return undefined
  }
  if (item.kind === "poison") {
    if (isBasicPoisonId(item.id)) {
      const basic = equipmentById.get("poison-basic")
      return basic && "cost" in basic && basic.cost ? costToCopper(basic.cost) : 10000
    }
    const poison = poisonById.get(item.id)
    return poison ? costToCopper(poison.cost) : undefined
  }
  // kind === "magic"
  const found = itemOf({ id: item.id, ...(item.variant ? { variant: item.variant } : {}), ...(item.base ? { base: item.base } : {}) })
  if (!found) return undefined
  const rarity = found.variant?.rarity ?? found.item.rarity
  const base = MAGIC_RARITY_CP[rarity]
  if (base === undefined) return undefined
  return found.item.consumable ? Math.floor(base / 2) : base
}

/** Display name for a merchant stock entry. */
export function stockItemName(item: Pick<MerchantStockItem, "kind" | "id" | "variant" | "base" | "name">): string {
  if (item.name) return item.name
  if (item.kind === "magic") {
    return itemName({ id: item.id, ...(item.variant ? { variant: item.variant } : {}), ...(item.base ? { base: item.base } : {}) })
  }
  if (item.kind === "poison") {
    return resolveWeaponPoison(item.id)?.name ?? poisonById.get(item.id)?.name ?? item.id
  }
  return equipmentById.get(item.id)?.name ?? item.id
}

/** Compile-time validation for an authored encounter merchant definition. */
export function merchantProblems(merchant: MerchantDef, encounterNpcIds?: readonly string[]): string[] {
  const problems: string[] = []
  if (encounterNpcIds && !encounterNpcIds.includes(merchant.npcId)) {
    problems.push(`merchant "${merchant.id}" references npcId "${merchant.npcId}" which is not listed in this encounter's npcs`)
  }
  const seenKeys = new Set<string>()
  for (const entry of merchant.stock) {
    const key = stockKeyOf(entry)
    if (seenKeys.has(key)) {
      problems.push(`merchant "${merchant.id}" lists duplicate stock item "${key}"`)
    }
    seenKeys.add(key)

    if (entry.kind === "equipment") {
      const equip = equipmentById.get(entry.id)
      if (!equip) {
        problems.push(`merchant "${merchant.id}" stock "${entry.id}" is not SRD equipment`)
      } else if (basePriceCpOf(entry) === undefined) {
        problems.push(`merchant "${merchant.id}" stock "${entry.id}" has no SRD cost and must specify priceCp`)
      }
    } else if (entry.kind === "poison") {
      if (!isBasicPoisonId(entry.id) && !poisonById.has(entry.id)) {
        problems.push(`merchant "${merchant.id}" stock "${entry.id}" is not an SRD poison`)
      }
    } else if (entry.kind === "magic") {
      const ownedProblems = entryProblems({ id: entry.id, variant: entry.variant, base: entry.base })
      for (const p of ownedProblems) problems.push(`merchant "${merchant.id}" stock "${entry.id}": ${p}`)
      if (ownedProblems.length === 0 && basePriceCpOf(entry) === undefined) {
        problems.push(`merchant "${merchant.id}" magic stock "${entry.id}" has no rarity price and must specify priceCp`)
      }
    } else if (entry.kind === "custom") {
      if (!entry.name) problems.push(`merchant "${merchant.id}" custom stock "${entry.id}" must specify name`)
      if (entry.priceCp === undefined) problems.push(`merchant "${merchant.id}" custom stock "${entry.id}" must specify priceCp`)
    }
  }
  return problems
}

/** Apply a merchant's active haggle percentage (`-maxDiscountPct..0`) to a base copper price. */
export function effectivePriceCp(baseCp: number, hagglePct?: number): number {
  if (baseCp <= 0) return 0
  if (!hagglePct) return baseCp
  return Math.max(1, Math.round((baseCp * (100 + hagglePct)) / 100))
}

/** Normalize per-adventure runtime state for a merchant, initializing stock counts from the authored definition. */
export function normalizeMerchantState(merchant: MerchantDef, raw?: MerchantRuntimeState | null): MerchantRuntimeState {
  const stock: Record<string, number> = {}
  for (const item of merchant.stock) {
    const key = stockKeyOf(item)
    const saved = raw?.stock?.[key]
    stock[key] = typeof saved === "number" && Number.isFinite(saved) ? Math.max(0, Math.floor(saved)) : item.qty
  }
  return {
    stock,
    buyback: Array.isArray(raw?.buyback) ? raw!.buyback.map((b) => ({ ...b })) : [],
    ...(typeof raw?.hagglePct === "number" ? { hagglePct: raw.hagglePct } : {}),
  }
}

export type MerchantStockView = {
  key: string
  kind: MerchantStockKind
  name: string
  description?: string
  qtyLeft: number
  basePriceCp: number
  priceCp: number
  priceLabel: string
  buyback?: true
  affordableByHero: Record<string, boolean>
  affordableByParty: boolean
}

export type MerchantSellableView = {
  source: "pack" | "item"
  index: number
  kind: MerchantStockKind
  name: string
  count: number
  sellPriceCp: number
  sellPriceLabel: string
  blockedReason?: string
}

export type MerchantView = {
  id: string
  npcId: string
  name: string
  buys: MerchantStockKind[]
  buyRate: number
  fixedPrice: boolean
  canHaggle: boolean
  haggleDc?: number
  maxDiscountPct?: number
  hagglePct?: number
  stock: MerchantStockView[]
  sellableByHero: Record<string, MerchantSellableView[]>
  partyCopper: number
  partyCoinLabel: string
}

/** Compute the full interactive view of a merchant for the UI: effective prices, affordability, buyback, and sellables. */
export function merchantView(
  merchant: MerchantDef,
  rawState: MerchantRuntimeState | undefined,
  heroes: readonly { id: string; sheet?: Sheet }[],
  partyPack?: Partial<PartyPack> | null
): MerchantView {
  const state = normalizeMerchantState(merchant, rawState)
  const pack = normalizePartyPack(partyPack)
  const fixedPrice = merchant.haggle === false
  const canHaggle = !fixedPrice && state.hagglePct === undefined

  const stock: MerchantStockView[] = merchant.stock.map((item) => {
    const key = stockKeyOf(item)
    const basePriceCp = basePriceCpOf(item) ?? 0
    const priceCp = effectivePriceCp(basePriceCp, state.hagglePct)
    const qtyLeft = state.stock[key] ?? 0
    const affordableByHero: Record<string, boolean> = {}
    for (const hero of heroes) {
      affordableByHero[hero.id] = (hero.sheet?.copper ?? 0) >= priceCp
    }
    return {
      key,
      kind: item.kind,
      name: stockItemName(item),
      ...(item.description ? { description: item.description } : {}),
      qtyLeft,
      basePriceCp,
      priceCp,
      priceLabel: formatCopper(priceCp),
      affordableByHero,
      affordableByParty: pack.copper >= priceCp,
    }
  })

  // Append party buyback items so anything sold during the adventure can be bought back cleanly.
  state.buyback.forEach((entry, index) => {
    const key = `buyback:${index}`
    const isMagic = entry.kind === "magic"
    const priceCp = buybackPriceCp(merchant, entry)
    const name = isMagic ? itemName(entry.item as OwnedItem) : packEntryName(entry)
    const affordableByHero: Record<string, boolean> = {}
    for (const hero of heroes) {
      affordableByHero[hero.id] = (hero.sheet?.copper ?? 0) >= priceCp
    }
    stock.push({
      key,
      kind: isMagic ? "magic" : entry.kind,
      name,
      qtyLeft: 1,
      basePriceCp: priceCp,
      priceCp,
      priceLabel: formatCopper(priceCp),
      buyback: true,
      affordableByHero,
      affordableByParty: pack.copper >= priceCp,
    })
  })

  const sellableByHero: Record<string, MerchantSellableView[]> = {}
  for (const hero of heroes) {
    const list: MerchantSellableView[] = []
    const sheet = hero.sheet
    if (sheet) {
      ;(sheet.pack ?? []).forEach((raw, index) => {
        const entry = normalizePackEntry(raw)
        if (!merchant.buys.includes(entry.kind)) return
        const base = basePriceCpOf({ kind: entry.kind, id: entry.id, valueCp: entry.valueCp })
        if (base === undefined || base <= 0) return
        const sellPriceCp = Math.floor(base * merchant.buyRate)
        if (sellPriceCp <= 0) return
        list.push({
          source: "pack",
          index,
          kind: entry.kind,
          name: packEntryName(entry),
          count: packEntryCount(entry),
          sellPriceCp,
          sellPriceLabel: formatCopper(sellPriceCp),
        })
      })
      if (merchant.buys.includes("magic")) {
        ;(sheet.items ?? []).forEach((owned, index) => {
          const base = basePriceCpOf({ kind: "magic", id: owned.id, variant: owned.variant, base: owned.base })
          if (base === undefined || base <= 0) return
          const sellPriceCp = Math.floor(base * merchant.buyRate)
          if (sellPriceCp <= 0) return
          const cursedAttuned = owned.attuned && Boolean(magicItemById.get(owned.id)?.cursed)
          list.push({
            source: "item",
            index,
            kind: "magic",
            name: itemName(owned),
            count: countOf(owned),
            sellPriceCp,
            sellPriceLabel: formatCopper(sellPriceCp),
            ...(cursedAttuned ? { blockedReason: "Cursed and attuned" } : {}),
          })
        })
      }
    }
    sellableByHero[hero.id] = list
  }

  return {
    id: merchant.id,
    npcId: merchant.npcId,
    name: merchant.name,
    buys: [...merchant.buys],
    buyRate: merchant.buyRate,
    fixedPrice,
    canHaggle,
    ...(merchant.haggle !== false ? { haggleDc: merchant.haggle.dc, maxDiscountPct: merchant.haggle.maxDiscountPct } : {}),
    ...(state.hagglePct !== undefined ? { hagglePct: state.hagglePct } : {}),
    stock,
    sellableByHero,
    partyCopper: pack.copper,
    partyCoinLabel: formatCopper(pack.copper),
  }
}

function addOwnedToSheet(sheet: Sheet, owned: OwnedItem): Sheet {
  const { count: _c, attuned: _a, ...single } = owned
  const items = sheet.items ?? []
  const isConsumable = Boolean(magicItemById.get(single.id)?.consumable)
  const existingIdx = isConsumable
    ? items.findIndex((e) => e.id === single.id && e.variant === single.variant && e.base === single.base)
    : -1
  if (existingIdx >= 0) {
    return {
      ...sheet,
      items: items.map((e, i) => (i === existingIdx ? { ...single, count: countOf(e) + 1 } : e)),
    }
  }
  return { ...sheet, items: [...items, single] }
}

function addPackToSheet(sheet: Sheet, entry: PackEntryData): Sheet {
  return { ...sheet, pack: addPackEntries(sheet.pack ?? [], [entry]) as PackEntry[] }
}

export type TradeResult =
  | { ok: true; hero: Sheet; partyPack: PartyPack; state: MerchantRuntimeState; summary: string }
  | { ok: false; reason: string }

/** Buy one item from a merchant's stock (or buyback list). Blocked during combat. */
export function buyItem(
  merchant: MerchantDef,
  rawState: MerchantRuntimeState | undefined,
  hero: Sheet,
  rawPartyPack: Partial<PartyPack> | null | undefined,
  stockKey: string,
  payFrom: "hero" | "party",
  ctx: { inCombat: boolean }
): TradeResult {
  if (ctx.inCombat) {
    return { ok: false, reason: "You cannot trade with a merchant while in combat." }
  }
  const state = normalizeMerchantState(merchant, rawState)
  const pack = normalizePartyPack(rawPartyPack)

  // Buyback purchase (`buyback:<index>`)
  if (stockKey.startsWith("buyback:")) {
    const idx = Number(stockKey.slice("buyback:".length))
    const entry = Number.isInteger(idx) ? state.buyback[idx] : undefined
    if (!entry) return { ok: false, reason: "That item is no longer available for buyback." }
    const priceCp = buybackPriceCp(merchant, entry)
    const available = payFrom === "hero" ? (hero.copper ?? 0) : pack.copper
    if (available < priceCp) {
      return { ok: false, reason: `Not enough coin (${formatCopper(available)} available, needs ${formatCopper(priceCp)}).` }
    }
    let nextHero = payFrom === "hero" ? { ...hero, copper: (hero.copper ?? 0) - priceCp } : { ...hero }
    const nextPack = payFrom === "party" ? { ...pack, copper: pack.copper - priceCp } : pack
    const nextBuyback = state.buyback.filter((_, i) => i !== idx)
    const itemLabel = entry.kind === "magic" ? itemName(entry.item as OwnedItem) : packEntryName(entry)
    nextHero = entry.kind === "magic" ? addOwnedToSheet(nextHero, entry.item as OwnedItem) : addPackToSheet(nextHero, boughtBack(entry))
    return {
      ok: true,
      hero: nextHero,
      partyPack: nextPack,
      state: { ...state, buyback: nextBuyback },
      summary: `buys back ${itemLabel} from ${merchant.name} for ${formatCopper(priceCp)}.`,
    }
  }

  // Catalog stock purchase
  const item = merchant.stock.find((entry) => stockKeyOf(entry) === stockKey)
  if (!item) return { ok: false, reason: `${merchant.name} does not carry that item.` }
  const qtyLeft = state.stock[stockKey] ?? 0
  if (qtyLeft < 1) return { ok: false, reason: `${stockItemName(item)} is sold out.` }

  const baseCp = basePriceCpOf(item)
  if (baseCp === undefined) return { ok: false, reason: `${stockItemName(item)} has no valid price.` }
  const priceCp = effectivePriceCp(baseCp, state.hagglePct)
  const available = payFrom === "hero" ? (hero.copper ?? 0) : pack.copper
  if (available < priceCp) {
    return { ok: false, reason: `Not enough coin (${formatCopper(available)} available, needs ${formatCopper(priceCp)}).` }
  }

  let nextHero = payFrom === "hero" ? { ...hero, copper: (hero.copper ?? 0) - priceCp } : { ...hero }
  const nextPack = payFrom === "party" ? { ...pack, copper: pack.copper - priceCp } : pack
  if (item.kind === "magic") {
    const owned: OwnedItem = {
      id: item.id,
      ...(item.variant ? { variant: item.variant } : {}),
      ...(item.base ? { base: item.base } : {}),
    }
    nextHero = addOwnedToSheet(nextHero, owned)
  } else {
    const packEntry: PackEntryData = {
      id: item.id,
      kind: item.kind,
      ...(item.name ? { name: item.name } : {}),
      ...(item.description ? { description: item.description } : {}),
      ...(item.kind === "custom" ? { valueCp: baseCp } : {}),
    }
    nextHero = addPackToSheet(nextHero, packEntry)
  }

  const nextState: MerchantRuntimeState = {
    ...state,
    stock: { ...state.stock, [stockKey]: qtyLeft - 1 },
  }
  return {
    ok: true,
    hero: nextHero,
    partyPack: nextPack,
    state: nextState,
    summary: `buys ${stockItemName(item)} from ${merchant.name} for ${formatCopper(priceCp)}.`,
  }
}

/** Sell one carried item from a hero's backpack or magic items to a merchant, crediting coin and adding to buyback. */
export function sellItem(
  merchant: MerchantDef,
  rawState: MerchantRuntimeState | undefined,
  hero: Sheet,
  rawPartyPack: Partial<PartyPack> | null | undefined,
  itemRef: { source: "pack" | "item"; index: number },
  ctx: { inCombat: boolean }
): TradeResult {
  if (ctx.inCombat) {
    return { ok: false, reason: "You cannot trade with a merchant while in combat." }
  }
  const state = normalizeMerchantState(merchant, rawState)
  const pack = normalizePartyPack(rawPartyPack)

  if (itemRef.source === "pack") {
    const raw = hero.pack?.[itemRef.index]
    if (!raw) return { ok: false, reason: "That item is not in the hero's backpack." }
    const entry = normalizePackEntry(raw)
    if (!merchant.buys.includes(entry.kind)) {
      return { ok: false, reason: `${merchant.name} does not buy that kind of item.` }
    }
    const baseCp = basePriceCpOf({ kind: entry.kind, id: entry.id, valueCp: entry.valueCp })
    if (baseCp === undefined || baseCp <= 0) {
      return { ok: false, reason: `${packEntryName(entry)} has no resale value.` }
    }
    const sellPriceCp = Math.floor(baseCp * merchant.buyRate)
    if (sellPriceCp <= 0) {
      return { ok: false, reason: `${merchant.name} will not pay for ${packEntryName(entry)}.` }
    }
    const { entries: nextPackEntries, removed } = removePackEntryAt(hero.pack ?? [], itemRef.index, 1)
    if (!removed) return { ok: false, reason: "That item is not in the hero's backpack." }
    const nextHeroBase: Sheet =
      nextPackEntries.length > 0
        ? { ...hero, pack: nextPackEntries as PackEntry[], copper: (hero.copper ?? 0) + sellPriceCp }
        : (() => {
            const { pack: _removed, ...rest } = hero
            return { ...rest, copper: (rest.copper ?? 0) + sellPriceCp }
          })()
    const buybackEntry: MerchantBuybackEntry = removed
    return {
      ok: true,
      hero: nextHeroBase,
      partyPack: pack,
      state: { ...state, buyback: [...state.buyback, buybackEntry] },
      summary: `sells ${packEntryName(entry)} to ${merchant.name} for ${formatCopper(sellPriceCp)}.`,
    }
  }

  // source === "item" (magic item)
  if (!merchant.buys.includes("magic")) {
    return { ok: false, reason: `${merchant.name} does not buy magic items.` }
  }
  const owned = hero.items?.[itemRef.index]
  if (!owned) return { ok: false, reason: "The hero owns no such magic item." }
  const released = owned.attuned ? endAttunement(hero, itemRef.index, "choice") : { sheet: hero }
  if ("problem" in released) return { ok: false, reason: released.problem }

  const baseCp = basePriceCpOf({ kind: "magic", id: owned.id, variant: owned.variant, base: owned.base })
  if (baseCp === undefined || baseCp <= 0) {
    return { ok: false, reason: `${itemName(owned)} cannot be priced for sale.` }
  }
  const sellPriceCp = Math.floor(baseCp * merchant.buyRate)
  if (sellPriceCp <= 0) {
    return { ok: false, reason: `${merchant.name} will not pay for ${itemName(owned)}.` }
  }

  const currentItems = released.sheet.items ?? []
  const count = countOf(owned)
  const { count: _c, attuned: _a, ...single } = owned
  const nextItems =
    count > 1
      ? currentItems.map((entry, idx) => (idx === itemRef.index ? (count - 1 > 1 ? { ...single, count: count - 1 } : single) : entry))
      : currentItems.filter((_, idx) => idx !== itemRef.index)

  const nextHero: Sheet =
    nextItems.length > 0
      ? { ...released.sheet, items: nextItems, copper: (released.sheet.copper ?? 0) + sellPriceCp }
      : (() => {
          const { items: _removed, ...rest } = released.sheet
          return { ...rest, copper: (rest.copper ?? 0) + sellPriceCp }
        })()

  const buybackEntry: MerchantBuybackEntry = { kind: "magic", item: single, priceCp: sellPriceCp }
  return {
    ok: true,
    hero: nextHero,
    partyPack: pack,
    state: { ...state, buyback: [...state.buyback, buybackEntry] },
    summary: `sells ${itemName(owned)} to ${merchant.name} for ${formatCopper(sellPriceCp)}.`,
  }
}

export type HaggleResult =
  | { ok: true; state: MerchantRuntimeState; discountPct: number; summary: string }
  | { ok: false; reason: string }

/**
 * Apply a Persuasion haggle roll against a merchant.
 * - Enforces `merchant.haggle === false` (fixed-price merchants refuse haggling).
 * - Locks after one attempt per merchant (`state.hagglePct` is set once and never overwritten).
 * - Scales discount from 50% of `maxDiscountPct` at exact DC up to `maxDiscountPct` at DC + 5.
 */
export function applyHaggleRoll(
  merchant: MerchantDef,
  rawState: MerchantRuntimeState | undefined,
  rollTotal: number,
  ctx: { inCombat: boolean }
): HaggleResult {
  if (ctx.inCombat) {
    return { ok: false, reason: "You cannot haggle during combat." }
  }
  if (merchant.haggle === false) {
    return { ok: false, reason: `${merchant.name} keeps fixed prices and never haggles.` }
  }
  const state = normalizeMerchantState(merchant, rawState)
  if (state.hagglePct !== undefined) {
    return { ok: false, reason: `Prices with ${merchant.name} are already settled.` }
  }
  const { dc, maxDiscountPct } = merchant.haggle
  if (rollTotal < dc) {
    return {
      ok: true,
      state: { ...state, hagglePct: 0 },
      discountPct: 0,
      summary: `fails to haggle with ${merchant.name} (${rollTotal} vs DC ${dc}); prices remain firm.`,
    }
  }
  const margin = Math.min(5, rollTotal - dc)
  const discountPct = Math.min(maxDiscountPct, Math.max(Math.ceil(maxDiscountPct / 2), Math.round(maxDiscountPct * (0.5 + margin / 10))))
  return {
    ok: true,
    state: { ...state, hagglePct: -discountPct },
    discountPct,
    summary: `haggles ${merchant.name} down by ${discountPct}% (${rollTotal} vs DC ${dc}).`,
  }
}
