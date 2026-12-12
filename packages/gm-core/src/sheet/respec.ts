import { idSchema } from "@d20/srd"
import { z } from "zod"
import {
  autoCreate,
  CREATION_CLASSES,
  type CreationClassId,
  type CreationPick,
  createSheet,
  creationChoicesSchema,
  heroRecord,
} from "./create"
import { deriveSheet, sheetProblems } from "./derive"
import { attunementLimitOf } from "./items"
import { type LevelUpChoices, levelUp } from "./level-up"
import { autoChoices, levelUpChoicesSchema } from "./milestone"
import type { OwnedItem, PackEntry, Sheet } from "./sheet"

/**
 * Rebuilding (respeccing) an existing hero mid-campaign at their current level, as pure functions.
 *
 * A rebuild lets a player change their hero's class, ability scores, skills, features, and spells (and optionally
 * background) while keeping everything earned in play: their current level, species, identity & story, gold/copper,
 * magic items, carried pack gear, and ammo stock. All level-up choices from level 2 through `currentSheet.level`
 * are validated cleanly by the rules engine.
 */

export const respecChoicesSchema = z.strictObject({
  /** The new (or same) class to rebuild into. */
  class: z.enum(CREATION_CLASSES),
  /** Optional background override; defaults to `currentSheet.background`. */
  background: idSchema.optional(),
  /** Level 1 creation choices (ability scores, score method, skills, species/class choices, spells, starting gear, languages). */
  level1: creationChoicesSchema,
  /** Level-up choices for levels 2 through `currentSheet.level`, in level order (index 0 = level 2). Required when level > 1. */
  levels: z.array(levelUpChoicesSchema).optional(),
})
export type RespecChoices = z.infer<typeof respecChoicesSchema>

function addPackItem(pack: PackEntry[], id: string) {
  const existing = pack.find((entry) => entry.kind === "equipment" && entry.id === id)
  if (existing) existing.count = (existing.count ?? 1) + 1
  else pack.push({ id, kind: "equipment" })
}

// Preserve campaign pack gear and stow any previously equipped mundane armor/shield/weapons that the new build no longer wears.
function preservedPack(current: Sheet, rebuilt: Sheet): PackEntry[] | undefined {
  const pack: PackEntry[] = (current.pack ?? []).map((entry) => ({ ...entry }))
  const newWeapons = new Set(rebuilt.weapons ?? [])
  const changedEquipment = current.class !== rebuilt.class
  if (changedEquipment) {
    if (current.armor && current.armor !== rebuilt.armor) addPackItem(pack, current.armor)
    if (current.shield && !rebuilt.shield) addPackItem(pack, "shield")
    for (const weapon of current.weapons ?? []) {
      if (!newWeapons.has(weapon)) addPackItem(pack, weapon)
    }
  }
  return pack.length ? pack : undefined
}

// Keep every owned magic item. If a class change broke an item's attunement requirement (e.g. Spellcaster -> Barbarian)
// or lowered the hero's attunement limit (e.g. Thief 13+ Use Magic Device 4 -> 3), un-attune only the incompatible or
// excess item(s) so the hero keeps their loot and the sheet remains rules-legal.
function preservedItems(current: Sheet, rebuiltBase: Sheet): OwnedItem[] | undefined {
  if (!current.items?.length) return undefined
  const items: OwnedItem[] = current.items.map((item) => structuredClone(item))
  const check = sheetProblems({ ...rebuiltBase, items })
  if (!check.length) return items
  // 1. Un-attune individual attuned items that cause attunement problems after a class change.
  const limit = attunementLimitOf(rebuiltBase)
  let attunedCount = 0
  const adjusted = items.map((item) => {
    if (!item.attuned) return item
    const singleProblems = sheetProblems({ ...rebuiltBase, items: [item] })
    if (singleProblems.length || attunedCount >= limit) {
      const { attuned: _drop, ...unattuned } = item
      return unattuned
    }
    attunedCount += 1
    return item
  })
  return adjusted
}

/**
 * Rebuild `currentSheet` to `choices` at `currentSheet.level`.
 *
 * Re-derives HP, AC, proficiencies, features, and spell slots cleanly while preserving `currentSheet.level`,
 * `species`, `copper`, `pack` (stowing replaced equipped gear on class change), `items` (magic items, un-attuning any
 * item whose class/spellcaster attunement requirement is no longer met), and `stock`.
 */
export function respecSheet(currentSheet: Sheet, choices: RespecChoices): { sheet: Sheet; gear: string[] } | { problems: string[] } {
  if (!Number.isInteger(currentSheet.level) || currentSheet.level < 1 || currentSheet.level > 20) {
    return { problems: [`cannot rebuild a sheet at level ${currentSheet.level}`] }
  }
  const pick: CreationPick = {
    class: choices.class,
    species: currentSheet.species,
    background: choices.background ?? currentSheet.background,
  }
  const made = createSheet(pick, choices.level1)
  if ("problems" in made) return made

  const neededLevels = currentSheet.level - 1
  const levelPicks = choices.levels ?? []
  if (levelPicks.length !== neededLevels) {
    return {
      problems: [
        `rebuilding a level ${currentSheet.level} hero requires ${neededLevels} level-up ${neededLevels === 1 ? "choice" : "choices"}, and ${levelPicks.length} ${levelPicks.length === 1 ? "was" : "were"} provided`,
      ],
    }
  }

  let sheet: Sheet = made.sheet
  for (let i = 0; i < neededLevels; i++) {
    const targetLevel = i + 2
    const next = levelUp(sheet, levelPicks[i])
    if ("problems" in next) {
      return { problems: next.problems.map((p) => `level ${targetLevel}: ${p}`) }
    }
    sheet = next.sheet
  }

  // Restore campaign-earned coin, pack gear, magic items, and ammo stock.
  const pack = preservedPack(currentSheet, sheet)
  const items = preservedItems(currentSheet, sheet)
  const copper = currentSheet.copper !== undefined ? currentSheet.copper : sheet.copper
  const stock = currentSheet.stock ? structuredClone(currentSheet.stock) : sheet.stock
  const activeWeapons = new Set(sheet.weapons ?? [])
  const coated = currentSheet.coated
    ? Object.fromEntries(Object.entries(currentSheet.coated).filter(([id]) => activeWeapons.has(id) || Boolean(stock?.carried?.[id])))
    : undefined

  const finalSheet: Sheet = {
    ...sheet,
    ...(copper !== undefined && copper > 0 ? { copper } : {}),
    ...(pack ? { pack } : {}),
    ...(items ? { items } : {}),
    ...(stock ? { stock } : {}),
    ...(coated && Object.keys(coated).length ? { coated } : {}),
  }
  if (currentSheet.copper === 0) delete finalSheet.copper
  if (!pack) delete finalSheet.pack

  const faults = sheetProblems(finalSheet)
  return faults.length ? { problems: faults } : { sheet: finalSheet, gear: made.gear }
}

/**
 * Generates a complete, rules-legal `RespecChoices` for rebuilding `currentSheet` into `newClass` (and optional
 * `newBackground`) at `currentSheet.level`, using `autoCreate` for level 1 and `autoChoices` for levels 2..N.
 */
export function autoRespec(currentSheet: Sheet, newClass: CreationClassId = currentSheet.class as CreationClassId, newBackground?: string, newSubclass?: string): RespecChoices {
  const pick: CreationPick = {
    class: newClass,
    species: currentSheet.species,
    background: newBackground ?? currentSheet.background,
  }
  const level1 = autoCreate(pick)
  const made = createSheet(pick, level1)
  if ("problems" in made) throw new Error(`autoRespec failed at level 1: ${made.problems.join("; ")}`)

  let sheet = made.sheet
  const levels: LevelUpChoices[] = []
  for (let lvl = 2; lvl <= currentSheet.level; lvl++) {
    const nextChoices = autoChoices(sheet, undefined, newSubclass)
    const raised = levelUp(sheet, nextChoices)
    if ("problems" in raised) throw new Error(`autoRespec failed at level ${lvl}: ${raised.problems.join("; ")}`)
    levels.push(nextChoices)
    sheet = raised.sheet
  }
  return {
    class: newClass,
    ...(newBackground && newBackground !== currentSheet.background ? { background: newBackground } : {}),
    level1,
    ...(levels.length ? { levels } : {}),
  }
}

export type RespecTarget = {
  sheet?: Sheet
  archetype?: string
  attributes?: { strength?: number; dexterity?: number; constitution?: number; intelligence?: number; wisdom?: number; charisma?: number }
  skills?: string[]
  hitPoints?: number
  healthPercent?: number
  spellSlots?: number[]
  featureUses?: Record<string, number>
}

/**
 * Rebuilds a character record in place (immutably), updating their sheet, derived archetype/attributes/skills,
 * and proportional Hit Points while preserving story, identity, and non-class campaign state.
 */
export function respecCharacter<T extends RespecTarget>(hero: T, choices: RespecChoices): { character: T & { sheet: Sheet }; gear: string[] } | { problems: string[] } {
  if (!hero.sheet) return { problems: ["the hero has no rules sheet to rebuild"] }
  const oldDerived = deriveSheet(hero.sheet)
  const rebuilt = respecSheet(hero.sheet, choices)
  if ("problems" in rebuilt) return rebuilt

  const newDerived = deriveSheet(rebuilt.sheet)
  const record = heroRecord(rebuilt.sheet, rebuilt.gear)
  const oldMax = oldDerived.hitPointMaximum
  const newMax = newDerived.hitPointMaximum
  const oldHp = hero.hitPoints ?? oldMax
  let nextHp: number
  if (oldHp <= 0) nextHp = 0
  else if (oldHp >= oldMax) nextHp = newMax
  else nextHp = Math.min(newMax, Math.max(1, Math.round((oldHp / Math.max(1, oldMax)) * newMax)))
  const nextHealthPercent = newMax > 0 ? Math.max(0, Math.min(100, Math.round((nextHp / newMax) * 100))) : 0

  const next = {
    ...hero,
    sheet: rebuilt.sheet,
    archetype: record.archetype,
    attributes: record.attributes,
    skills: record.skills,
    hitPoints: nextHp,
    healthPercent: nextHealthPercent,
  }
  // Old class spell slots and feature uses no longer apply after rebuilding.
  delete (next as RespecTarget).spellSlots
  delete (next as RespecTarget).featureUses

  return { character: next as T & { sheet: Sheet }, gear: rebuilt.gear }
}
