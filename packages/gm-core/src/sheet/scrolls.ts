import type { AbilityId } from "@d20/srd"
import { classById } from "@d20/srd/classes"
import { magicItemById } from "@d20/srd/magic-items"
import type { Spell } from "@d20/srd/schema/spells"
import { spellById } from "@d20/srd/spells"
import { deriveSheet, featuresOf, highestSlotLevel as classHighestSlotLevel, onSpellList, preparedLists } from "./derive"
import { hasFeature } from "./feature-rules"
import { withOneUsed } from "./item-use"
import { classLevels, multiclassSpellSlots } from "./multiclass"
import type { OwnedItem, Sheet } from "./sheet"

export const SPELL_SCROLL_ID = "spell-scroll"

const THIEF_USE_MAGIC_DEVICE = "thief-use-magic-device"

/** True when an owned magic item entry is a Spell Scroll naming a specific SRD spell id in `variant`. */
export function isSpellScroll(owned: Pick<OwnedItem, "id" | "variant">): boolean {
  return owned.id === SPELL_SCROLL_ID && Boolean(owned.variant && spellById.has(owned.variant))
}

/** Resolve the SRD Spell Scroll variant table row (`saveDc`, `attackBonus`, `rarity`) for a given spell level. */
export function scrollTableRow(spellLevel: number): { name: string; rarity: string; saveDc: number; attackBonus: number } | undefined {
  const scrollItem = magicItemById.get(SPELL_SCROLL_ID)
  const variant = scrollItem?.variants?.find((v) => v.spellLevel === spellLevel)
  if (!variant || variant.saveDc === undefined || variant.attackBonus === undefined) return undefined
  return {
    name: variant.name,
    rarity: variant.rarity ?? "common",
    saveDc: variant.saveDc,
    attackBonus: variant.attackBonus,
  }
}

/** Resolve the spell and SRD scroll stats for an owned Spell Scroll entry. */
export function scrollSpellOf(
  owned: Pick<OwnedItem, "id" | "variant">
): { spell: Spell; saveDc: number; attackBonus: number; rarity: string } | undefined {
  if (!isSpellScroll(owned) || !owned.variant) return undefined
  const spell = spellById.get(owned.variant)
  if (!spell) return undefined
  const row = scrollTableRow(spell.level)
  if (!row) return undefined
  return { spell, saveDc: row.saveDc, attackBonus: row.attackBonus, rarity: row.rarity }
}

/** Highest spell slot level the hero currently has across all Spellcasting and Pact Magic classes (0 if none). */
export function highestSlotLevel(sheet: Sheet): number {
  const slots = multiclassSpellSlots(sheet).combined
  for (let i = slots.length - 1; i >= 0; i--) {
    if ((slots[i] ?? 0) > 0) return i + 1
  }
  return 0
}

export type ScrollCastCheck =
  | {
      ok: true
      spell: Spell
      autoSucceeds: boolean
      checkDc?: number
      ability?: AbilityId
      abilityModifier?: number
      saveDc: number
      attackBonus: number
    }
  | { ok: false; reason: string }

/**
 * SRD 5.2.1 Spell Scroll eligibility & level check:
 * - The spell must be on the hero's class spell list (or the hero has Thief's Use Magic Device).
 * - If spell level <= highest slot level the hero can cast (or cantrip): succeeds automatically (no slot consumed).
 * - If spell level > highest slot level: requires a spellcasting ability check, DC = 10 + spellLevel
 *   (Intelligence for Thief Use Magic Device if the hero has no spellcasting ability).
 */
export function canCastScroll(sheet: Sheet, owned: OwnedItem): ScrollCastCheck {
  const resolved = scrollSpellOf(owned)
  if (!resolved) return { ok: false, reason: "That item is not a valid Spell Scroll." }
  const { spell, saveDc, attackBonus } = resolved
  const useMagicDevice = hasFeature({ sheet }, THIEF_USE_MAGIC_DEVICE)
  const allFeatures = featuresOf(sheet)
  const matchingClasses = classLevels(sheet).flatMap((entry) => {
    const cls = classById.get(entry.id)
    if (!cls) return []
    const clsFeatures = allFeatures.filter((feature) => feature.class === entry.id)
    const lists = preparedLists(cls, clsFeatures)
    const onClassList = lists.some((listId) => onSpellList(listId, spell.id, 0, 9))
    return onClassList ? [{ cls, level: entry.level, maxLevel: classHighestSlotLevel(cls, entry.level) }] : []
  })
  const onList = matchingClasses.length > 0

  if (!onList && !useMagicDevice) {
    const held = classLevels(sheet)
      .map((entry) => classById.get(entry.id)?.name ?? entry.id)
      .join(" / ")
    return {
      ok: false,
      reason: `${spell.name} is not on the ${held} spell list, so the Spell Scroll is unintelligible.`,
    }
  }

  // Per SRD 5.2.1, cantrips and spells of a level the matching class can normally prepare/cast succeed automatically.
  // Thief Use Magic Device also auto-succeeds on Cantrips and Level 1 scrolls; higher spells use Intelligence DC 10 + spellLevel.
  const umdAuto = useMagicDevice && !onList && spell.level <= 1
  const canNormallyCast = matchingClasses.some((match) => spell.level <= match.maxLevel)
  const autoSucceeds = spell.level === 0 || canNormallyCast || umdAuto

  if (autoSucceeds) {
    return { ok: true, spell, autoSucceeds: true, saveDc, attackBonus }
  }

  const derived = deriveSheet(sheet)
  const abilities = matchingClasses.flatMap((match) => (match.cls.spellcasting ? [match.cls.spellcasting.ability] : []))
  const ability: AbilityId = abilities.length
    ? abilities.reduce((best, next) => (derived.abilityModifiers[next] > derived.abilityModifiers[best] ? next : best), abilities[0])
    : "int"
  return {
    ok: true,
    spell,
    autoSucceeds: false,
    checkDc: 10 + spell.level,
    ability,
    abilityModifier: derived.abilityModifiers[ability],
    saveDc,
    attackBonus,
  }
}

/** Consume one copy of the Spell Scroll at `index` (decrementing `count` or removing the entry). */
export function consumeScroll(sheet: Sheet, index: number): Sheet {
  return withOneUsed(sheet, index)
}

export type ScrollCheckOutcome = {
  passed: boolean
  natural: number
  modifier: number
  total: number
  dc: number
  ability: AbilityId
  spell: Spell
  /** Sheet after the check: on failure the scroll disintegrates immediately with no effect. */
  sheet: Sheet
  fact: string
}

/**
 * Resolve the spellcasting ability check (DC 10 + spellLevel) for reading a higher-level Spell Scroll.
 * Per SRD 5.2.1, on a failed check the spell disappears from the scroll with no other effect.
 */
export function resolveScrollCheck(sheet: Sheet, index: number, d20: number): ScrollCheckOutcome | { problem: string } {
  const owned = sheet.items?.[index]
  if (!owned) return { problem: "The hero owns no such Spell Scroll." }
  const check = canCastScroll(sheet, owned)
  if (!check.ok) return { problem: check.reason }
  if (check.autoSucceeds || check.checkDc === undefined || !check.ability) {
    return {
      passed: true,
      natural: d20,
      modifier: 0,
      total: d20,
      dc: 0,
      ability: check.ability ?? "int",
      spell: check.spell,
      sheet,
      fact: `Reads the Spell Scroll (${check.spell.name}).`,
    }
  }
  const modifier = check.abilityModifier ?? 0
  const total = d20 + modifier
  const passed = total >= check.checkDc
  if (!passed) {
    return {
      passed: false,
      natural: d20,
      modifier,
      total,
      dc: check.checkDc,
      ability: check.ability,
      spell: check.spell,
      sheet: consumeScroll(sheet, index),
      fact: `Fails the DC ${check.checkDc} spellcasting check (${total}) to read the Spell Scroll (${check.spell.name}); the scroll crumbles to dust with no effect.`,
    }
  }
  return {
    passed: true,
    natural: d20,
    modifier,
    total,
    dc: check.checkDc,
    ability: check.ability,
    spell: check.spell,
    sheet,
    fact: `Succeeds on the DC ${check.checkDc} spellcasting check (${total}) to cast ${check.spell.name} from the Spell Scroll.`,
  }
}

/**
 * SRD 5.2.1 p. 244: Copy a Wizard spell from a Spell Scroll into a Wizard's spellbook.
 * Requires a DC 10 + spell.level Intelligence (Arcana) check. Whether the check succeeds or fails, the Spell Scroll is destroyed.
 */
export function copyScrollToSpellbook(sheet: Sheet, index: number, d20: number): {
  passed: boolean
  total: number
  dc: number
  sheet: Sheet
  fact: string
} | { problem: string } {
  const owned = sheet.items?.[index]
  if (!owned) return { problem: "The hero owns no such Spell Scroll." }
  const found = scrollSpellOf(owned)
  if (!found) return { problem: "That item is not a valid Spell Scroll." }
  const isWizard = classLevels(sheet).some((entry) => entry.id === "wizard")
  if (!isWizard) return { problem: "Only a Wizard can copy a Spell Scroll into a spellbook." }
  const { spell } = found
  if (spell.level === 0) return { problem: "Cantrips cannot be copied into a spellbook from a Spell Scroll." }
  if (!onSpellList("wizard", spell.id, 1, 9)) return { problem: `${spell.name} is not a Wizard spell.` }
  if ((sheet.spellbook ?? []).includes(spell.id)) return { problem: `${spell.name} is already in the spellbook.` }
  const derived = deriveSheet(sheet)
  const arcanaBonus = derived.skills.arcana.bonus
  const dc = 10 + spell.level
  const total = d20 + arcanaBonus
  const consumed = consumeScroll(sheet, index)
  if (total < dc) {
    return {
      passed: false,
      total,
      dc,
      sheet: consumed,
      fact: `Fails the DC ${dc} Intelligence (Arcana) check (${total}) to copy ${spell.name}; the Spell Scroll is destroyed.`,
    }
  }
  const nextSpellbook = [...(consumed.spellbook ?? []), spell.id]
  return {
    passed: true,
    total,
    dc,
    sheet: { ...consumed, spellbook: nextSpellbook },
    fact: `Succeeds on the DC ${dc} Intelligence (Arcana) check (${total}) and copies ${spell.name} into the spellbook (Spell Scroll consumed).`,
  }
}
