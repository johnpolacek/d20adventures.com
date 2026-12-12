import type { AbilityId, ClassId } from "@d20/srd"
import { abilityById } from "@d20/srd/abilities"
import { classById } from "@d20/srd/classes"
import type { AbilityScores, ClassLevelEntry, Sheet } from "./sheet"

/**
 * Pure SRD 5.2.1 Multiclassing rules (pp. 24–26): class level breakdown, ability score prerequisites (>= 13 in the
 * primary ability of all current classes and the new class), Hit Point Dice pools by die size, Proficiency Bonus by
 * total character level, and the Multiclass Spellcaster slot table alongside Pact Magic.
 *
 * Keeps single-class sheets (`classes` omitted) 100% backwards-compatible.
 */

export const MULTICLASS_ABILITY_MINIMUM = 13

/**
 * SRD 5.2.1 Multiclass Spellcaster: Spell Slots per Spell Level (p. 26).
 * Indexed by effective caster level (index 0 = level 1, index 19 = level 20); each row has 9 entries (spell levels 1–9).
 */
export const MULTICLASS_SPELL_SLOTS: readonly (readonly number[])[] = [
  [2, 0, 0, 0, 0, 0, 0, 0, 0], // 1
  [3, 0, 0, 0, 0, 0, 0, 0, 0], // 2
  [4, 2, 0, 0, 0, 0, 0, 0, 0], // 3
  [4, 3, 0, 0, 0, 0, 0, 0, 0], // 4
  [4, 3, 2, 0, 0, 0, 0, 0, 0], // 5
  [4, 3, 3, 0, 0, 0, 0, 0, 0], // 6
  [4, 3, 3, 1, 0, 0, 0, 0, 0], // 7
  [4, 3, 3, 2, 0, 0, 0, 0, 0], // 8
  [4, 3, 3, 3, 1, 0, 0, 0, 0], // 9
  [4, 3, 3, 3, 2, 0, 0, 0, 0], // 10
  [4, 3, 3, 3, 2, 1, 0, 0, 0], // 11
  [4, 3, 3, 3, 2, 1, 0, 0, 0], // 12
  [4, 3, 3, 3, 2, 1, 1, 0, 0], // 13
  [4, 3, 3, 3, 2, 1, 1, 0, 0], // 14
  [4, 3, 3, 3, 2, 1, 1, 1, 0], // 15
  [4, 3, 3, 3, 2, 1, 1, 1, 0], // 16
  [4, 3, 3, 3, 2, 1, 1, 1, 1], // 17
  [4, 3, 3, 3, 3, 1, 1, 1, 1], // 18
  [4, 3, 3, 3, 3, 2, 1, 1, 1], // 19
  [4, 3, 3, 3, 3, 2, 2, 1, 1], // 20
] as const

type ClassHolder = Pick<Sheet, "class" | "level" | "subclass" | "classes">

/**
 * Every class held by the sheet, in the order first taken (index 0 is the starting class at level 1).
 * For a single-class sheet with no `classes` array, synthesizes a single entry from `class`, `level`, and `subclass`.
 */
export function classLevels(sheet: ClassHolder): ClassLevelEntry[] {
  if (sheet.classes?.length) {
    return sheet.classes.map((entry, index) => ({
      ...entry,
      ...(index === 0 && !entry.subclass && sheet.subclass && entry.id === sheet.class ? { subclass: sheet.subclass } : {}),
    }))
  }
  return [{ id: sheet.class, level: sheet.level, ...(sheet.subclass ? { subclass: sheet.subclass } : {}) }]
}

/** True when the sheet holds levels in more than one class. */
export function isMulticlass(sheet: ClassHolder): boolean {
  return classLevels(sheet).length > 1
}

/** Levels held in `id`, or `0` if the hero has no levels in that class. */
export function classLevelOf(sheet: ClassHolder, id: ClassId): number {
  return classLevels(sheet).find((entry) => entry.id === id)?.level ?? 0
}

/** Total character level across all classes (equals `sheet.level` for any valid sheet). */
export function totalLevel(sheet: ClassHolder): number {
  return classLevels(sheet).reduce((sum, entry) => sum + entry.level, 0)
}

/** The hero's starting (level 1) class entry. */
export function primaryClassOf(sheet: ClassHolder): ClassLevelEntry {
  return classLevels(sheet)[0]
}

/** The subclass id held for a specific class, if any. */
export function subclassOfClass(sheet: ClassHolder, id: ClassId): string | undefined {
  return classLevels(sheet).find((entry) => entry.id === id)?.subclass
}

/** Proficiency Bonus by total character level per SRD 5.2.1 Character Advancement table (+2 at 1–4 up to +6 at 17–20). */
export function proficiencyBonusForLevel(level: number): number {
  const clamped = Math.max(1, Math.min(20, Math.floor(level)))
  return Math.floor((clamped - 1) / 4) + 2
}

/** Class level summary in standard tabletop form: `"Fighter 3 / Wizard 2"` or `"Fighter 3"`. */
export function formatClassSummary(sheet: ClassHolder): string {
  return classLevels(sheet)
    .map((entry) => `${classById.get(entry.id)?.name ?? entry.id} ${entry.level}`)
    .join(" / ")
}

/** Display class name for `SheetView`: `"Fighter"` for single-class (backwards-compatible), `"Fighter 3 / Wizard 2"` for multiclass. */
export function formatClassName(sheet: ClassHolder): string {
  const entries = classLevels(sheet)
  if (entries.length === 1) return classById.get(entries[0].id)?.name ?? entries[0].id
  return formatClassSummary(sheet)
}

const abilityName = (id: AbilityId): string => abilityById.get(id)?.name ?? id.toUpperCase()

/** Human-readable multiclass ability score prerequisite for a class (e.g. `"Strength 13+ or Dexterity 13+"`). */
export function classPrerequisiteText(classId: ClassId): string {
  const cls = classById.get(classId)
  if (!cls) return ""
  const primary = cls.primaryAbility
  if ("all" in primary) return primary.all.map((id) => `${abilityName(id)} ${MULTICLASS_ABILITY_MINIMUM}+`).join(" and ")
  return primary.any.map((id) => `${abilityName(id)} ${MULTICLASS_ABILITY_MINIMUM}+`).join(" or ")
}

/** Whether `abilityScores` satisfy the SRD 5.2.1 primary ability score (>= 13) requirement of `classId`. */
export function meetsClassPrerequisite(abilityScores: AbilityScores, classId: ClassId): boolean {
  const cls = classById.get(classId)
  if (!cls) return false
  const primary = cls.primaryAbility
  if ("all" in primary) return primary.all.every((id) => abilityScores[id] >= MULTICLASS_ABILITY_MINIMUM)
  return primary.any.some((id) => abilityScores[id] >= MULTICLASS_ABILITY_MINIMUM)
}

/**
 * Unmet SRD 5.2.1 multiclassing prerequisites for taking a level in `nextClass`.
 * - Advancing in a class the hero already holds requires no multiclass prerequisite check.
 * - Branching into a new class requires a score of at least 13 in the primary ability of ALL current classes AND `nextClass`.
 */
export function multiclassPrerequisiteProblems(sheet: ClassHolder & Pick<Sheet, "abilityScores">, nextClass: ClassId): string[] {
  const next = classById.get(nextClass)
  if (!next) return [`"${nextClass}" is not a class`]
  if (classLevelOf(sheet, nextClass) > 0) return []
  const problems: string[] = []
  const seen = new Set<ClassId>()
  const check = (id: ClassId) => {
    if (seen.has(id)) return
    seen.add(id)
    const cls = classById.get(id)
    if (!cls || meetsClassPrerequisite(sheet.abilityScores, id)) return
    problems.push(`${cls.name} requires ${classPrerequisiteText(id)}`)
  }
  for (const entry of classLevels(sheet)) check(entry.id)
  check(nextClass)
  return problems
}

/**
 * True when `sheet` satisfies SRD 5.2.1 multiclassing prerequisites to take a level in `nextClass`:
 * always true for an existing class of the hero, and requires >= 13 in the primary ability of all current classes
 * and `nextClass` when branching into a new class.
 */
export function meetsMulticlassPrerequisites(sheet: ClassHolder & Pick<Sheet, "abilityScores">, nextClass: ClassId): boolean {
  return multiclassPrerequisiteProblems(sheet, nextClass).length === 0
}

/**
 * Hit Point Dice pool grouped by die size in the order classes were taken (SRD 5.2.1 p. 25):
 * e.g. Fighter 5 / Paladin 5 -> `[{ die: 10, count: 10 }]`; Cleric 5 / Paladin 5 -> `[{ die: 8, count: 5 }, { die: 10, count: 5 }]`.
 */
export function hitDicePool(sheet: ClassHolder): { die: number; count: number }[] {
  const pool: { die: number; count: number }[] = []
  for (const entry of classLevels(sheet)) {
    const cls = classById.get(entry.id)
    if (!cls) continue
    const existing = pool.find((bucket) => bucket.die === cls.hitDie)
    if (existing) existing.count += entry.level
    else pool.push({ die: cls.hitDie, count: entry.level })
  }
  return pool
}

/**
 * Combined caster level for the SRD 5.2.1 Multiclass Spellcaster table (p. 25):
 * - All levels in classes with `multiclassLevels: "all"` (Bard, Cleric, Druid, Sorcerer, Wizard)
 * - Half your levels (round up) in classes with `multiclassLevels: "half-round-up"` (Paladin, Ranger)
 * Warlock Pact Magic does not contribute to this level and keeps its own separate slots.
 */
export function multiclassSpellcasterLevel(sheet: ClassHolder): number {
  let full = 0
  let half = 0
  for (const entry of classLevels(sheet)) {
    const mode = classById.get(entry.id)?.spellcasting?.multiclassLevels
    if (mode === "all") full += entry.level
    else if (mode === "half-round-up") half += entry.level
  }
  return full + Math.ceil(half / 2)
}

export type MulticlassSlots = {
  /** Shared Spellcasting slots by spell level (index 0 = level 1), restored on a Long Rest. Empty if the hero has no Spellcasting classes. */
  spellcasting: number[]
  /** Separate Warlock Pact Magic slots, restored on a Short or Long Rest. Present only when the hero has Warlock levels. */
  pact?: { count: number; level: number }
  /** Combined usable slots by spell level (Spellcasting + Pact Magic), since either pool can cast any prepared spell. */
  combined: number[]
}

/**
 * Compute Spellcasting slots and Pact Magic slots per SRD 5.2.1 pp. 25–26:
 * - One Spellcasting class: uses that class's own table at its class level.
 * - Multiple Spellcasting classes: uses the SRD 5.2.1 Multiclass Spellcaster table at `multiclassSpellcasterLevel(sheet)`.
 * - Warlock Pact Magic: tracked separately (Short or Long Rest) and also summed into `combined` since Pact slots can
 *   cast Spellcasting spells and Spellcasting slots can cast Warlock spells.
 */
export function multiclassSpellSlots(sheet: ClassHolder): MulticlassSlots {
  const entries = classLevels(sheet)
  const castingEntries = entries.filter((entry) => !!classById.get(entry.id)?.spellcasting?.multiclassLevels)
  let spellcasting: number[] = []
  if (castingEntries.length === 1) {
    const only = castingEntries[0]
    const cls = classById.get(only.id)
    spellcasting = [...(cls?.levels[only.level - 1]?.spellSlots ?? [])]
  } else if (castingEntries.length > 1) {
    const level = Math.min(20, multiclassSpellcasterLevel(sheet))
    spellcasting = level > 0 ? [...MULTICLASS_SPELL_SLOTS[level - 1]] : []
  }

  let pact: { count: number; level: number } | undefined
  for (const entry of entries) {
    const cls = classById.get(entry.id)
    const row = cls?.levels[entry.level - 1]
    if (row?.pactSlots && row.slotLevel) {
      pact = { count: row.pactSlots, level: row.slotLevel }
    }
  }

  const maxLen = Math.max(spellcasting.length, pact?.level ?? 0)
  const combined = Array.from({ length: maxLen }, (_, index) => (spellcasting[index] ?? 0) + (pact && index + 1 === pact.level ? pact.count : 0))
  return { spellcasting, ...(pact ? { pact } : {}), combined }
}

/** Structural validation of `sheet.classes` when present. Returns no problems for single-class sheets without `classes`. */
export function multiclassStructureProblems(sheet: ClassHolder): string[] {
  if (!sheet.classes) return []
  const problems: string[] = []
  if (sheet.classes.length === 0) {
    problems.push("classes must list at least one class")
    return problems
  }
  const seen = new Set<ClassId>()
  let sum = 0
  for (const entry of sheet.classes) {
    if (seen.has(entry.id)) problems.push(`${entry.id} is listed twice in classes`)
    seen.add(entry.id)
    if (!classById.get(entry.id)) problems.push(`"${entry.id}" is not a class`)
    sum += entry.level
  }
  if (sheet.classes[0].id !== sheet.class) {
    problems.push(`primary class "${sheet.classes[0].id}" in classes does not match sheet class "${sheet.class}"`)
  }
  if (sum !== sheet.level) {
    problems.push(`class levels sum to ${sum}, and the sheet level is ${sheet.level}`)
  }
  if (sum > 20) {
    problems.push(`total level ${sum} exceeds the level cap of 20`)
  }
  return problems
}
