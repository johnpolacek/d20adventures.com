// Pure ES2021 types & helpers for PackEntry, PartyPack, and per-adventure MerchantRuntimeState.
// Zero @d20/srd/Next/Clerk/Convex imports so convex/ can bundle this cleanly alongside world-state.ts and knowledge.ts.

export type PackEntryKind = "equipment" | "poison" | "custom"

export type PackEntryData = {
  /** SRD equipment id ("chain-shirt", "longsword", "thieves-tools") or poison id ("basic-poison"). */
  id: string
  kind: PackEntryKind
  /** Count when > 1 (omitted for 1). */
  count?: number
  /** Only for kind: "custom" (e.g. a non-SRD festival trinket or Asterian sapphire). */
  name?: string
  description?: string
  valueCp?: number
}

/** The one bearer can open or seal any lock, including a ward with no matching mundane key. */
export function carriesIlmarin(character: { sheet?: { pack?: readonly PackEntryData[] } }): boolean {
  return character.sheet?.pack?.some(entry => entry.kind === "custom" && entry.id === "key-of-ilmarin" && packEntryCount(entry) > 0) ?? false
}

export type OwnedItemData = {
  id: string
  variant?: string
  base?: string
  attuned?: true
  damageType?: string
  count?: number
  spent?: number
  used?: Record<string, number>
}

export type PartyPack = {
  copper: number
  gear: PackEntryData[]
  items: OwnedItemData[]
}

export type MerchantBuybackEntry =
  | PackEntryData
  | {
      kind: "magic"
      item: OwnedItemData
      priceCp: number
    }

export type MerchantRuntimeState = {
  /** Remaining stock count by stock entry key (`kind:id[:variant[:base]]`). */
  stock: Record<string, number>
  /** Items sold by the party, available for buyback during the adventure. */
  buyback: MerchantBuybackEntry[]
  /** Percentage price adjustment from a completed haggle roll (-maxDiscountPct..0), locked after one attempt. */
  hagglePct?: number
}

export const emptyPartyPack = (): PartyPack => ({
  copper: 0,
  gear: [],
  items: [],
})

export function normalizePackEntry(entry: PackEntryData): PackEntryData {
  const kind: PackEntryKind = entry.kind ?? "equipment"
  const count = typeof entry.count === "number" && entry.count > 1 ? Math.floor(entry.count) : undefined
  return {
    id: entry.id,
    kind,
    ...(count ? { count } : {}),
    ...(entry.name ? { name: entry.name } : {}),
    ...(entry.description ? { description: entry.description } : {}),
    ...(typeof entry.valueCp === "number" ? { valueCp: Math.max(0, Math.floor(entry.valueCp)) } : {}),
  }
}

export function normalizePartyPack(raw?: Partial<PartyPack> | null): PartyPack {
  if (!raw || typeof raw !== "object") return emptyPartyPack()
  return {
    copper: typeof raw.copper === "number" && Number.isFinite(raw.copper) ? Math.max(0, Math.floor(raw.copper)) : 0,
    gear: Array.isArray(raw.gear) ? raw.gear.map((entry) => normalizePackEntry(entry)) : [],
    items: Array.isArray(raw.items) ? raw.items.map((item) => ({ ...item, ...(item.used ? { used: { ...item.used } } : {}) })) : [],
  }
}

export function isPartyPackEmpty(pack?: Partial<PartyPack> | null): boolean {
  if (!pack) return true
  return (pack.copper ?? 0) <= 0 && (pack.gear?.length ?? 0) === 0 && (pack.items?.length ?? 0) === 0
}

export function packEntryCount(entry: Pick<PackEntryData, "count">): number {
  return entry.count ?? 1
}

export function withPackCount(entry: PackEntryData, count: number): PackEntryData {
  const { count: _removed, ...rest } = entry
  return count > 1 ? { ...rest, count: Math.floor(count) } : rest
}

export function samePackEntry(a: PackEntryData, b: PackEntryData): boolean {
  return (
    a.id === b.id &&
    (a.kind ?? "equipment") === (b.kind ?? "equipment") &&
    a.name === b.name &&
    a.description === b.description &&
    a.valueCp === b.valueCp
  )
}

/** Add one or more pack entries, stacking identical entries by count. */
export function addPackEntries(base: readonly PackEntryData[], added: readonly PackEntryData[]): PackEntryData[] {
  const result = base.map((entry) => normalizePackEntry(entry))
  for (const raw of added) {
    const entry = normalizePackEntry(raw)
    const idx = result.findIndex((existing) => samePackEntry(existing, entry))
    if (idx >= 0) {
      result[idx] = withPackCount(result[idx], packEntryCount(result[idx]) + packEntryCount(entry))
    } else {
      result.push(entry)
    }
  }
  return result
}

/** Remove `qty` units of the pack entry at `index`, dropping the slot at 0. */
export function removePackEntryAt(base: readonly PackEntryData[], index: number, qty = 1): { entries: PackEntryData[]; removed?: PackEntryData } {
  const entry = base[index]
  if (!entry || qty <= 0) return { entries: base.map((e) => normalizePackEntry(e)) }
  const have = packEntryCount(entry)
  if (qty > have) return { entries: base.map((e) => normalizePackEntry(e)) }
  const next = base.map((e) => normalizePackEntry(e))
  const removed = withPackCount(normalizePackEntry(entry), qty)
  if (qty === have) {
    next.splice(index, 1)
  } else {
    next[index] = withPackCount(next[index], have - qty)
  }
  return { entries: next, removed }
}

/** Carry a pack forward cleanly, cloning every nested field. */
export function clonePartyPack(pack?: Partial<PartyPack> | null): PartyPack {
  return normalizePartyPack(pack)
}

/** Pure fallback coin formatter for environments without @d20/srd (1 gp = 100 cp, 1 sp = 10 cp). */
export function formatCopperPlain(cp: number): string {
  const total = Math.max(0, Math.floor(cp))
  if (total === 0) return "0 cp"
  const gp = Math.floor(total / 100)
  const sp = Math.floor((total % 100) / 10)
  const rem = total % 10
  const parts: string[] = []
  if (gp > 0) parts.push(`${gp} gp`)
  if (sp > 0) parts.push(`${sp} sp`)
  if (rem > 0) parts.push(`${rem} cp`)
  return parts.join(" ")
}
