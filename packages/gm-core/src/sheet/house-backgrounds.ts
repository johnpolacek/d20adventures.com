import { backgrounds as srdBackgrounds } from "@d20/srd/backgrounds"
import type { Background } from "@d20/srd/schema/origins"

/**
 * The game's own backgrounds, kept apart from `@d20/srd` (which holds the SRD 5.2.1's four backgrounds alone).
 * Every house background takes the exact shape of an SRD 5.2.1 background: three ability scores, one SRD Origin feat,
 * two skill proficiencies, one tool proficiency, and two starting equipment options (Option A gear + coin, Option B 50 gp).
 * Having no page in the SRD, they carry none.
 */
export type BackgroundEntry = Omit<Background, "page"> & { page?: number }

export const HOUSE_BACKGROUNDS: readonly BackgroundEntry[] = [
  {
    id: "artisan",
    name: "Artisan",
    abilityScores: ["str", "dex", "int"],
    feat: { id: "skilled" },
    skills: ["investigation", "persuasion"],
    toolProficiency: { oneOfKind: "artisans-tools" },
    equipment: [
      {
        option: "A",
        items: [
          { chooseFrom: ["artisans-tools"], quantity: 1 },
          { item: "pouch", quantity: 2 },
          { item: "clothes-travelers", quantity: 1 },
        ],
        money: { amount: 32, unit: "gp" },
      },
      { option: "B", money: { amount: 50, unit: "gp" } },
    ],
  },
  {
    id: "entertainer",
    name: "Entertainer",
    abilityScores: ["str", "dex", "cha"],
    feat: { id: "skilled" },
    skills: ["acrobatics", "performance"],
    toolProficiency: { oneOfKind: "musical-instrument" },
    equipment: [
      {
        option: "A",
        items: [
          { chooseFrom: ["musical-instrument"], quantity: 1 },
          { item: "costume", quantity: 2 },
          { item: "mirror", quantity: 1 },
          { item: "perfume", quantity: 1 },
          { item: "clothes-travelers", quantity: 1 },
        ],
        money: { amount: 11, unit: "gp" },
      },
      { option: "B", money: { amount: 50, unit: "gp" } },
    ],
  },
  {
    id: "guard",
    name: "Guard",
    abilityScores: ["str", "int", "wis"],
    feat: { id: "alert" },
    skills: ["athletics", "perception"],
    toolProficiency: { oneOfKind: "gaming-set" },
    equipment: [
      {
        option: "A",
        items: [
          { item: "spear", quantity: 1 },
          { item: "light-crossbow", quantity: 1 },
          { item: "bolts", quantity: 20, unit: "single" },
          { chooseFrom: ["gaming-set"], quantity: 1, note: "same as above" },
          { item: "lantern-hooded", quantity: 1 },
          { item: "manacles", quantity: 1 },
          { item: "quiver", quantity: 1 },
          { item: "clothes-travelers", quantity: 1 },
        ],
        money: { amount: 12, unit: "gp" },
      },
      { option: "B", money: { amount: 50, unit: "gp" } },
    ],
  },
  {
    id: "guide",
    name: "Guide",
    abilityScores: ["dex", "con", "wis"],
    feat: { id: "magic-initiate", spellList: "druid" },
    skills: ["stealth", "survival"],
    toolProficiency: { tool: "cartographers-tools" },
    equipment: [
      {
        option: "A",
        items: [
          { item: "shortbow", quantity: 1 },
          { item: "arrows", quantity: 20, unit: "single" },
          { item: "cartographers-tools", quantity: 1 },
          { item: "bedroll", quantity: 1 },
          { item: "quiver", quantity: 1 },
          { item: "tent", quantity: 1 },
          { item: "clothes-travelers", quantity: 1 },
        ],
        money: { amount: 3, unit: "gp" },
      },
      { option: "B", money: { amount: 50, unit: "gp" } },
    ],
  },
  {
    id: "hermit",
    name: "Hermit",
    abilityScores: ["con", "wis", "cha"],
    feat: { id: "magic-initiate", spellList: "druid" },
    skills: ["medicine", "religion"],
    toolProficiency: { tool: "herbalism-kit" },
    equipment: [
      {
        option: "A",
        items: [
          { item: "quarterstaff", quantity: 1 },
          { item: "herbalism-kit", quantity: 1 },
          { item: "bedroll", quantity: 1 },
          { item: "book", quantity: 1, note: "philosophy" },
          { item: "lamp", quantity: 1 },
          { item: "oil", quantity: 3 },
          { item: "clothes-travelers", quantity: 1 },
        ],
        money: { amount: 16, unit: "gp" },
      },
      { option: "B", money: { amount: 50, unit: "gp" } },
    ],
  },
  {
    id: "merchant",
    name: "Merchant",
    abilityScores: ["con", "int", "cha"],
    feat: { id: "skilled" },
    skills: ["animal-handling", "persuasion"],
    toolProficiency: { tool: "navigators-tools" },
    equipment: [
      {
        option: "A",
        items: [
          { item: "navigators-tools", quantity: 1 },
          { item: "pouch", quantity: 2 },
          { item: "clothes-travelers", quantity: 1 },
        ],
        money: { amount: 22, unit: "gp" },
      },
      { option: "B", money: { amount: 50, unit: "gp" } },
    ],
  },
  {
    id: "noble",
    name: "Noble",
    abilityScores: ["str", "int", "cha"],
    feat: { id: "skilled" },
    skills: ["history", "persuasion"],
    toolProficiency: { oneOfKind: "gaming-set" },
    equipment: [
      {
        option: "A",
        items: [
          { chooseFrom: ["gaming-set"], quantity: 1 },
          { item: "clothes-fine", quantity: 1 },
          { item: "perfume", quantity: 1 },
        ],
        money: { amount: 29, unit: "gp" },
      },
      { option: "B", money: { amount: 50, unit: "gp" } },
    ],
  },
  {
    id: "sailor",
    name: "Sailor",
    abilityScores: ["str", "dex", "wis"],
    feat: { id: "savage-attacker" },
    skills: ["acrobatics", "perception"],
    toolProficiency: { tool: "navigators-tools" },
    equipment: [
      {
        option: "A",
        items: [
          { item: "dagger", quantity: 1 },
          { item: "navigators-tools", quantity: 1 },
          { item: "rope", quantity: 1 },
          { item: "clothes-travelers", quantity: 1 },
        ],
        money: { amount: 20, unit: "gp" },
      },
      { option: "B", money: { amount: 50, unit: "gp" } },
    ],
  },
  {
    id: "scribe",
    name: "Scribe",
    abilityScores: ["dex", "int", "wis"],
    feat: { id: "skilled" },
    skills: ["investigation", "perception"],
    toolProficiency: { tool: "calligraphers-supplies" },
    equipment: [
      {
        option: "A",
        items: [
          { item: "calligraphers-supplies", quantity: 1 },
          { item: "clothes-fine", quantity: 1 },
          { item: "lamp", quantity: 1 },
          { item: "oil", quantity: 3 },
          { item: "parchment", quantity: 12, note: "sheets" },
        ],
        money: { amount: 23, unit: "gp" },
      },
      { option: "B", money: { amount: 50, unit: "gp" } },
    ],
  },
  {
    id: "wayfarer",
    name: "Wayfarer",
    abilityScores: ["dex", "wis", "cha"],
    feat: { id: "alert" },
    skills: ["insight", "stealth"],
    toolProficiency: { tool: "thieves-tools" },
    equipment: [
      {
        option: "A",
        items: [
          { item: "dagger", quantity: 2 },
          { item: "thieves-tools", quantity: 1 },
          { chooseFrom: ["gaming-set"], quantity: 1 },
          { item: "bedroll", quantity: 1 },
          { item: "pouch", quantity: 2 },
          { item: "clothes-travelers", quantity: 1 },
        ],
        money: { amount: 16, unit: "gp" },
      },
      { option: "B", money: { amount: 50, unit: "gp" } },
    ],
  },
]

/** Every background a hero can have: the SRD's four, then the game's own. */
export const allBackgrounds: readonly BackgroundEntry[] = [...srdBackgrounds, ...HOUSE_BACKGROUNDS]

/** The one lookup the engine reads a background through, the SRD's and the game's own alike. */
export const backgroundById: ReadonlyMap<string, BackgroundEntry> = new Map(allBackgrounds.map((entry) => [entry.id, entry]))
