import { type AbilityId, abilityIdSchema, idSchema, type Size, type SkillId, skillIdSchema } from "@d20/srd"
import { abilities, abilityById } from "@d20/srd/abilities"
import { classById } from "@d20/srd/classes"
import { equipmentById } from "@d20/srd/equipment"
import { skillById, skills } from "@d20/srd/skills"
import { z } from "zod"
import type { Shape } from "../types/character"
import { blockOf } from "./blocks"
import type { ConditionEntry } from "./condition-entry"
import { d20Penalty, exhaustionOf } from "./conditions"
import { deriveSheet, type StatPart } from "./derive"
import type { DifficultyMode } from "./difficulty"
import { abilityModifiersWithItemEffects, itemCheckModes } from "./item-effects"
import { itemBonus, itemBonusParts } from "./items"
import { shapedModifiers, shapeOf } from "./shape"
import type { Sheet } from "./sheet"
import type { Side } from "./sides"
import { d20PenaltyFromSpells } from "./spell-effects"
import { toolAbility, toolCheckName, toolSynergyModes } from "./tools"
import type { SpellEffect } from "./turn-effect"

/** What is rolled: one of the eighteen skills, a bare ability, a saving throw, or a tool check (optionally paired with a skill). */
export const checkSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("skill"), skill: skillIdSchema }),
  z.strictObject({ kind: z.literal("ability"), ability: abilityIdSchema }),
  z.strictObject({ kind: z.literal("save"), ability: abilityIdSchema }),
  z.strictObject({ kind: z.literal("tool"), tool: idSchema, ability: abilityIdSchema.optional(), skill: skillIdSchema.optional() }),
])
export type Check = z.infer<typeof checkSchema>

/** The SRD's typical Difficulty Classes. A check's target is one of these, or a DC the scene's notes print (`printedDcs`). */
export const DIFFICULTY_CLASSES = { "very-easy": 5, easy: 10, medium: 15, hard: 20, "very-hard": 25, "nearly-impossible": 30 } as const
export type Difficulty = keyof typeof DIFFICULTY_CLASSES
export const difficulties = Object.keys(DIFFICULTY_CLASSES) as [Difficulty, ...Difficulty[]]

/**
 * Every DC an encounter's notes print, low to high, for the game master to pick from: "Stealth DC 13" gives 13, and
 * "DC 15 or 20" both. A picked one is rolled as written, and one the notes do not hold cannot be picked.
 */
export function printedDcs(notes: string): number[] {
  const found = [...notes.matchAll(/\bDCs?\s+(?:of\s+|to\s+)?(\d+(?:\s*(?:or|\/)\s*\d+)*)/gi)].flatMap((match) => match[1].split(/\D+/).map(Number))
  return [...new Set(found)].filter((dc) => dc >= 1 && dc <= 30).sort((a, b) => a - b)
}

export const rollModes = ["normal", "advantage", "disadvantage"] as const
export type RollMode = (typeof rollModes)[number]

/** Who rolls: a hero with its sheet, or an NPC with the stat block it names, and the conditions they bear. A hero may hold a Beast's shape (./shape). */
export type Roller = {
  id?: string
  name?: string
  type?: string
  /** An NPC's side in the encounter, when it is marked (./sides). */
  side?: Side
  yielded?: true
  difficulty?: DifficultyMode
  honourBoss?: true
  sheet?: Sheet
  statBlock?: string
  /** An NPC's own size, over its stat block's (../types/character). */
  size?: Size
  conditions?: readonly ConditionEntry[]
  spellEffects?: readonly SpellEffect[]
  shape?: Shape
}

/** The ability a check uses. */
export const checkAbility = (check: Check): AbilityId => {
  if (check.kind === "skill") return skillById.get(check.skill)?.ability as AbilityId
  if (check.kind === "tool") return check.ability ?? (check.skill ? (skillById.get(check.skill)?.ability as AbilityId) : undefined) ?? toolAbility(check.tool)
  return check.ability
}

/** A check's name on screen and in the story: "Stealth", "Dexterity", "Dexterity Saving Throw", "Thieves’ Tools (Sleight of Hand)". */
export function checkName(check: Check): string {
  if (check.kind === "skill") return skillById.get(check.skill)?.name ?? check.skill
  if (check.kind === "tool") return toolCheckName(check.tool, check.skill)
  const ability = abilityById.get(check.ability)?.name ?? check.ability
  return check.kind === "save" ? `${ability} Saving Throw` : ability
}

/**
 * The fixed menu the game master picks a check from, by id: a skill ("stealth"), a bare ability ("strength") or a
 * saving throw ("strength-save"). Nothing off it can be rolled.
 */
export const checkMenu: readonly { id: string; check: Check; name: string; uses: string }[] = [
  ...skills.map((skill) => ({ id: skill.id, check: { kind: "skill" as const, skill: skill.id }, name: `${skill.name} (${abilityById.get(skill.ability)?.name})`, uses: skill.exampleUses })),
  ...abilities.map((ability) => ({ id: ability.name.toLowerCase(), check: { kind: "ability" as const, ability: ability.id }, name: ability.name, uses: ability.checkExamples })),
  ...abilities.map((ability) => ({
    id: `${ability.name.toLowerCase()}-save`,
    check: { kind: "save" as const, ability: ability.id },
    name: `${ability.name} Saving Throw`,
    uses: ability.saveExamples,
  })),
]
const checkByMenuId = new Map(checkMenu.map((entry) => [entry.id, entry.check]))
export const checkMenuIds = checkMenu.map((entry) => entry.id) as [string, ...string[]]
export const checkFromMenu = (id: string): Check | undefined => checkByMenuId.get(id)

/** The bonus a character adds to the d20 for a check. A hero's comes from its sheet. An NPC's comes from the SRD stat
 * block it names, or the Commoner's when it names none: the skill bonus the block prints, or the ability's modifier.
 * Exhaustion takes 2 off for each level. Nothing is rolled for a hero with no sheet.
 */
export const checkBonus = (character: Roller, check: Check, instead?: AbilityId): number => baseBonus(character, check, instead) - d20Penalty(character)

/**
 * Named parts that sum to a hero's check or saving throw modifier, for roll-card tooltips. Returns undefined for NPC
 * stat blocks or when a rare override prevents an exact sum.
 */
function toolBaseParts(sheet: Sheet, derived: ReturnType<typeof deriveSheet>, check: Extract<Check, { kind: "tool" }>, mods: Record<AbilityId, number>, ability: AbilityId): StatPart[] {
  const name = abilityById.get(ability)?.name ?? ability.toUpperCase()
  const proficientTool = derived.toolProficiencies.includes(check.tool)
  const proficientSkill = check.skill ? derived.skills[check.skill].proficient : false
  if (check.skill && proficientSkill) {
    // Skill already carries Proficiency (and Expertise if any) + item bonuses; swap ability part only if overridden.
    const own = derived.breakdown.skills[check.skill]
    return [{ from: name, value: mods[ability] }, ...own.slice(1)]
  }
  const jack = derived.classFeatures.includes("bard-jack-of-all-trades") ? Math.floor(derived.proficiencyBonus / 2) : 0
  return [
    { from: name, value: mods[ability] },
    ...(proficientTool ? [{ from: "Proficiency", value: derived.proficiencyBonus }] : jack > 0 ? [{ from: "Jack of All Trades", value: jack }] : []),
    ...itemBonusParts(sheet, "ability-checks"),
    ...(check.skill ? itemBonusParts(sheet, `${check.skill}-checks`) : []),
  ]
}

export function checkBonusParts(character: Roller, check: Check, extras?: { total?: number; saveBonus?: number; aura?: number }): StatPart[] | undefined {
  if (!character.sheet) return undefined
  const derived = deriveSheet(character.sheet)
  const shape = shapeOf(character)
  const penalties: StatPart[] = []
  const exhaustion = exhaustionOf(character)
  if (exhaustion > 0) penalties.push({ from: "Exhaustion", value: -2 * exhaustion })
  const spellPenalty = d20PenaltyFromSpells(character)
  if (spellPenalty > 0) penalties.push({ from: "Spell", value: -spellPenalty })
  if (extras?.saveBonus) penalties.push({ from: "Spell", value: extras.saveBonus })
  if (extras?.aura) penalties.push({ from: "Aura of Protection", value: extras.aura })

  let base: StatPart[]
  if (shape) {
    const printed = check.kind === "skill" ? shape.skills?.[check.skill] : check.kind === "save" ? shape.abilities[check.ability].save : undefined
    const own = baseBonus(character, check)
    if (printed !== undefined && printed >= own) {
      base = [{ from: shape.name, value: printed }]
    } else {
      const mods = shapedModifiers(derived.abilityModifiers, shape, character.shape)
      const ability = checkAbility(check)
      const name = abilityById.get(ability)?.name ?? ability.toUpperCase()
      const ownParts =
        check.kind === "skill"
          ? derived.breakdown.skills[check.skill]
          : check.kind === "save"
            ? derived.breakdown.saves[check.ability]
            : check.kind === "tool"
              ? toolBaseParts(character.sheet, derived, check, mods, ability)
              : [{ from: name, value: derived.abilityModifiers[ability] }, ...itemBonusParts(character.sheet, "ability-checks")]
      base = check.kind === "tool" ? [{ from: `${shape.name} (${name})`, value: mods[ability] }, ...ownParts.slice(1)] : [{ from: `${shape.name} (${name})`, value: mods[ability] }, ...ownParts.slice(1)]
    }
  } else {
    const ability = checkAbility(check)
    const name = abilityById.get(ability)?.name ?? ability.toUpperCase()
    const mods = abilityModifiersWithItemEffects(character, derived.abilityModifiers)
    const strDelta = mods[ability] - derived.abilityModifiers[ability]
    base =
      check.kind === "skill"
        ? [...derived.breakdown.skills[check.skill], ...(strDelta ? [{ from: "Potion of Giant Strength", value: strDelta }] : [])]
        : check.kind === "save"
          ? [...derived.breakdown.saves[check.ability], ...(strDelta ? [{ from: "Potion of Giant Strength", value: strDelta }] : [])]
          : check.kind === "tool"
            ? toolBaseParts(character.sheet, derived, check, mods, ability)
            : [{ from: name, value: mods[ability] }, ...itemBonusParts(character.sheet, "ability-checks")]
  }
  const parts = [...base, ...penalties]
  const sum = parts.reduce((total, part) => total + part.value, 0)
  if (extras?.total !== undefined && sum !== extras.total) return undefined
  return parts
}

function baseBonus(character: Roller, check: Check, instead?: AbilityId): number {
  if (character.sheet) {
    const derived = deriveSheet(character.sheet)
    // In a Beast's shape its Strength, Dexterity and Constitution take the place of the hero's, who keeps their
    // proficiencies, and a skill or save the stat block prints higher is used instead (./shape).
    const shape = shapeOf(character)
    const mods = abilityModifiersWithItemEffects(character, shapedModifiers(derived.abilityModifiers, shape, character.shape))
    // A skill made with another ability, where a class feature allows it (`instead`, ./class-rules `classCheckBonus`):
    // the skill's training stays, and that ability's modifier takes the place of its own.
    const own =
      check.kind === "skill"
        ? derived.skills[check.skill].bonus - derived.abilityModifiers[checkAbility(check)] + mods[instead ?? checkAbility(check)]
        : check.kind === "save"
          ? derived.savingThrows[check.ability].bonus - derived.abilityModifiers[check.ability] + mods[check.ability]
          : check.kind === "tool"
            ? toolBaseParts(character.sheet, derived, check, mods, instead ?? checkAbility(check)).reduce((sum, part) => sum + part.value, 0)
            : // A worn item's bonus to every ability check: a Stone of Good Luck's 1.
              mods[check.ability] + itemBonus(character.sheet, "ability-checks")
    const printed = !shape ? undefined : check.kind === "skill" ? shape.skills?.[check.skill] : check.kind === "save" ? shape.abilities[check.ability].save : undefined
    return Math.max(own, printed ?? own)
  }
  const monster = character.type === "npc" ? blockOf(character) : undefined
  if (!monster) throw new Error(`${character.name ?? "This character"} has no rules sheet, so nothing can be rolled for them.`)
  const line = monster.abilities[checkAbility(check)]
  if (check.kind === "skill") return monster.skills?.[check.skill] ?? line.mod
  if (check.kind === "tool") return check.skill ? (monster.skills?.[check.skill] ?? line.mod) : line.mod
  return check.kind === "save" ? line.save : line.mod
}

/** The ability a hero casts spells with, from its class. A class with no spellcasting has none. */
export const spellcastingAbilityOf = (character: Roller): AbilityId | undefined => (character.sheet ? classById.get(character.sheet.class)?.spellcasting?.ability : undefined)

/**
 * Advantage and Disadvantage the sheet itself settles, each with what it comes from. No model is asked: armor that
 * hinders Stealth gives Disadvantage on Dexterity (Stealth) checks. A class's own follow them (./class-rules
 * `classCheckModes`): a Champion's Remarkable Athlete gives Advantage on Strength (Athletics) checks. A worn magic
 * item gives its own (./item-effects): a Cloak of Elvenkind's Advantage on Dexterity (Stealth) checks. Other typed
 * sources join here as they are needed.
 */
export function sheetModes(character: Roller, check: Check): { mode: "advantage" | "disadvantage"; from: string }[] {
  const sheet = character.sheet
  if (!sheet) return []
  const found: { mode: "advantage" | "disadvantage"; from: string }[] = []
  const derived = deriveSheet(sheet)
  if (check.kind === "skill" && check.skill === "stealth" && sheet.armor && derived.stealthDisadvantage) {
    found.push({ mode: "disadvantage", from: equipmentById.get(sheet.armor)?.name ?? "Armor" })
  }
  if (check.kind === "tool") {
    const skillProficient = check.skill ? derived.skills[check.skill].proficient : false
    found.push(...toolSynergyModes(derived.toolProficiencies, skillProficient, check.tool, check.skill))
    if (check.skill) found.push(...itemCheckModes(sheet, { kind: "skill", skill: check.skill }))
  }
  found.push(...itemCheckModes(sheet, check))
  return found
}

/** Advantage and Disadvantage together make a plain roll, however many of each there are. */
export function combineModes(modes: readonly RollMode[]): RollMode {
  const advantage = modes.includes("advantage")
  const disadvantage = modes.includes("disadvantage")
  if (advantage === disadvantage) return "normal"
  return advantage ? "advantage" : "disadvantage"
}

export type CheckResult = {
  /** Every d20 rolled: one, or two with Advantage or Disadvantage. */
  dice: number[]
  /** The die that counts. */
  natural: number
  bonus: number
  total: number
  dc: number
  success: boolean
  mode: RollMode
  /** A Bardic Inspiration die rolled and added to a roll that had failed (./features). `total` includes it. */
  inspired?: number
  /** Dice that lasting spells added or took away, each as it fell (./spell-effects). `total` includes them. */
  adds?: { from: string; amount: number }[]
}

export const checkSucceeds = (total: number, dc: number, fails = false) => !fails && total >= dc

/**
 * Resolve a check: the d20 plus the bonus against the target. Advantage keeps the higher of two dice and Disadvantage
 * the lower. A 20 or a 1 on the die has no special effect on a check or a save: only the total counts. `fails` is a
 * saving throw a condition makes the roller fail outright, whatever the dice show. `adds` are dice a lasting spell
 * adds or takes away, already rolled: Bless's d4. `least` is the least the die that counts may be, where a feature
 * raises it (Reliable Talent's 10): `natural` is then that, and `dice` keeps what fell. `leastTotal` is the least the
 * total may be, where a feature lets a score stand in for it (Indomitable Might's Strength score).
 */
export function resolveCheck(args: {
  dice: readonly number[]
  bonus: number
  dc: number
  mode?: RollMode
  fails?: boolean
  adds?: readonly { from: string; amount: number }[]
  least?: number
  leastTotal?: number
}): CheckResult {
  const mode = args.mode ?? "normal"
  const needed = mode === "normal" ? 1 : 2
  const dice = args.dice.slice(0, needed)
  if (dice.length < needed) throw new Error(`A roll with ${mode === "normal" ? "no Advantage or Disadvantage" : mode} takes ${needed} d20, and ${dice.length} came.`)
  for (const die of dice) if (!Number.isInteger(die) || die < 1 || die > 20) throw new Error(`${die} is not a d20 roll.`)
  const natural = Math.max(args.least ?? 1, mode === "advantage" ? Math.max(...dice) : mode === "disadvantage" ? Math.min(...dice) : dice[0])
  const total = Math.max(args.leastTotal ?? 0, natural + args.bonus + (args.adds ?? []).reduce((sum, add) => sum + add.amount, 0))
  return { dice, natural, bonus: args.bonus, total, dc: args.dc, success: checkSucceeds(total, args.dc, args.fails), mode, ...(args.adds?.length ? { adds: [...args.adds] } : {}) }
}

export type { SkillId }
