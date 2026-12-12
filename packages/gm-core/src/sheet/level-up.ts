import { type AbilityId, abilityIds, type ClassId, type SkillId, skillIds } from "@d20/srd"
import { classById, classes as allClasses } from "@d20/srd/classes"
import { equipment } from "@d20/srd/equipment"
import { feats } from "@d20/srd/feats"
import type { Class } from "@d20/srd/schema/classes"
import type { Feat } from "@d20/srd/schema/origins"
import { skillById } from "@d20/srd/skills"
import { spellById } from "@d20/srd/spells"
import { type ClassFeatureEntry, subclassesForClass } from "./house-subclasses"
import {
  alwaysPrepared,
  BOOK_OF_SHADOWS,
  bookOfShadowsOptions,
  cantripFits,
  cantripNeed,
  deriveSheet,
  evocationSavantSpells,
  expertiseSlots,
  featOfferable,
  featPrerequisiteProblem,
  featuresOf,
  grantsFeatByLevel,
  highestSlotLevel,
  keptOptions,
  LAND_CHOICE,
  needsFeatureChoice,
  optionCantrips,
  PACT_OF_THE_TOME,
  pickOptions,
  picksAt,
  preparedLists,
  sheetProblems,
  spellPickSlots,
  subclassLevelOf,
  takesPicks,
  trainedWith,
} from "./derive"
import {
  classLevelOf,
  classLevels,
  formatClassSummary,
  isMulticlass,
  multiclassPrerequisiteProblems,
  totalLevel,
} from "./multiclass"
import type { Advancement, ClassLevelEntry, FeaturePick, Sheet } from "./sheet"
import { toolById, toolsOfKind } from "./tools"

/**
 * Levelling a hero up by one level, as pure functions: what the next level asks the player to choose, and the sheet
 * those choices make, checked by `sheetProblems`. Hit points are the SRD's fixed average for each level, so nothing is
 * rolled.
 */

export type Named = { id: string; name: string }

/**
 * A feat a level offers, with what taking it asks for: the raises its increase allows, Magic Initiate's spell picks,
 * or Skilled's skills, sent as `featPicks.skills`. The engine holds no tool proficiencies, so Skilled gives skills.
 */
export type FeatOffer = Named & {
  summary?: string
  abilityScoreIncrease?: { from: AbilityId[]; choices: { count: number; amount: number }[]; maximum: number }
  spellPicks?: { spellLists: string[]; spellAbility: AbilityId[]; cantrips: number; spellLevel: number }
  skillPicks?: { count: number; from: (Named & { summary?: string })[] }
}

/**
 * An option of a feature's choice. One that brings cantrips (Druidic Warrior) says how many and from which spells. A
 * Circle of the Land's land names the spells it keeps prepared up to the level (`prepares`): one already prepared
 * leaves the list and is replaced.
 */
export type ChoiceOffer = Named & { summary?: string; cantrips?: { count: number; from: (Named & { summary?: string })[] }; prepares?: Named[] }

/**
 * An option of a feature that takes several (an Eldritch Invocation, a Metamagic option), with its prerequisite as
 * printed and what the engine checks of it: a class level, another option of the feature picked, and a cantrip of the
 * kind it names, from `cantrips`, which the hero must know. An option that gives a feat offers `feats`. A repeatable
 * option is picked again with another cantrip or feat. One that holds spells of its own (Pact of the Tome) offers
 * `book`: how many cantrips and level 1 spells it holds, and those it may, less those the hero already has.
 */
export type PickOffer = Named & {
  summary?: string
  /** A spell's level, for a feature whose picks are spells (Mystic Arcanum). */
  level?: number
  prerequisite?: { text: string; level?: number; option?: string }
  repeatable?: true
  cantrips?: (Named & { summary?: string })[]
  feats?: (Named & { summary?: string })[]
  book?: { cantrips: number; rituals: number; from: (Named & { level: number; summary?: string })[] }
}

/**
 * A feature that takes several options from its list: how many it holds in all at the level, the options picked so
 * far, and whether one of those may be replaced at this level (Eldritch Invocations, Metamagic). A feature whose picks
 * are spells says the spell levels each pick may be, one entry a pick (`slots`): Mystic Arcanum's [[6], [7]] at 13.
 */
export type PicksOffer = { feature: Named & { summary?: string }; count: number; picked: FeaturePick[]; replace: boolean; options: PickOffer[]; slots?: number[][] }

/** One class option at level up: continuing an existing class or branching into a new SRD class. */
export type ClassOffer = Named & {
  id: ClassId
  /** Class level reached if chosen (1 when branching into a new class). */
  nextLevel: number
  /** Current levels held in this class (0 for a new class). */
  currentLevel: number
  /** True when the hero already has at least one level in this class. */
  existing: boolean
  /** Hit Point Die size (e.g. 10 for d10). */
  hitDie: number
  /** Whether SRD 5.2.1 multiclass prerequisites are satisfied. */
  eligible: boolean
  /** Human-readable reason when `eligible` is false. */
  reason?: string
  /** Automatic SRD multiclass proficiencies gained when branching into this class at level 1. */
  proficiencies?: string[]
}

/** What the next level asks of a hero, and from what. A key is present only when the level asks for it. */
export type LevelUpOptions = {
  /** The total character level the hero reaches. */
  level: number
  /** The class being levelled up. */
  classId: ClassId
  /** The class level reached in `classId` (1 when branching into a new class). */
  classLevel: number
  /** Class level breakdown summary after taking this level (e.g. `"Fighter 3 / Wizard 2"`). */
  classSummary: string
  /** Every SRD class the player may consider taking for this level, with prerequisite status. */
  classes: ClassOffer[]
  /** Automatic multiclass proficiencies gained when branching into a new class (omitted when advancing an existing class). */
  multiclassProficiencies?: string[]
  /** The Hit Point maximum at that level, with the fixed hit points the level gives. */
  hitPointMaximum: number
  /** The class and subclass features gained at that level. */
  features: Named[]
  /** The subclass to choose: the class's SRD subclasses. Only at the level the class grants one. */
  subclass?: Named[]
  /** The feat an Ability Score Improvement grants: the feats the hero qualifies for, Ability Score Improvement first. */
  feat?: { feature: Named; feats: FeatOffer[] }
  /** New Expertise, for each feature that gives it: how many skills, from those the hero is proficient in without it. */
  expertise?: { feature: Named; count: number; from: Named[] }[]
  /** Skill proficiencies a feature or multiclass entry gives (College of Lore's three, Bard/Ranger/Rogue multiclass), from those the hero lacks. */
  skills?: { feature: Named; count: number; from: Named[] }
  /** Tool proficiencies a multiclass entry gives (Bard's 1 musical instrument), from those the hero lacks. */
  tools?: { feature: Named; count: number; from: Named[] }
  /** A choice a new feature keeps on the sheet (Fighting Style, Hunter's Prey): its options, and for a Fighting Style its feats. */
  featureChoices?: { feature: Named; options: ChoiceOffer[] }[]
  /** A feature that takes several options from its list, as it stands at the level: the picks to add, and one to replace. */
  featurePicks?: PicksOffer[]
  /** Cantrips to learn: how many more, from the class's list. Cantrips an option brings are on the option. */
  cantrips?: { count: number; from: Named[] }
  /**
   * Spells to prepare: how many to add, how many are prepared in all at the new level, the highest spell level the
   * hero has slots for, and the class's spells up to it that are not yet prepared. A spell now always prepared leaves
   * the list (`dropped`) and is replaced. A Wizard prepares from the spellbook, with this level's additions. A spell
   * from another class's list, which Magical Secrets allows, names that list (`list`).
   */
  spells?: { count: number; prepared: number; highestLevel: number; from: (Named & { level: number; list?: string })[]; dropped?: Named[] }
  /** Spells to add to a Wizard's spellbook: how many, of which `evocation` must be Evocation spells (Evocation Savant). */
  spellbook?: { count: number; evocation: number; highestLevel: number; from: (Named & { level: number; school: string })[] }
  /** More kinds of weapons to master, up to `count`, from the weapons the hero is trained with. */
  weaponMasteries?: { count: number; from: Named[] }
}

/** What a player chose for the next level. Lists are additions to what the sheet has. */
export type LevelUpChoices = {
  /** Which class to take this level in. Omitted defaults to `sheet.class` (primary class). */
  class?: ClassId
  subclass?: string
  /** The feat an Ability Score Improvement grants: "ability-score-improvement", or another the hero qualifies for. */
  feat?: string
  /** The scores the feat raises: `{ str: 2 }` or `{ str: 1, con: 1 }`. */
  abilities?: Partial<Record<AbilityId, number>>
  /** The feat's own picks: Magic Initiate's spells, or Skilled's skills. */
  featPicks?: Pick<Advancement, "spellList" | "spellAbility" | "cantrips" | "spell" | "skills">
  expertise?: SkillId[]
  skills?: SkillId[]
  /** Tool proficiencies chosen when multiclassing into a class that offers a tool choice (e.g. Bard's musical instrument). */
  tools?: string[]
  /** A feature's id and the option or feat taken: `{ "ranger-fighting-style": "archery" }`. */
  featureChoices?: Record<string, string>
  /** A feature's id and all its picks at the new level: those kept, those added, and the one in place of one replaced. */
  featurePicks?: Record<string, FeaturePick[]>
  cantrips?: string[]
  spells?: string[]
  spellbook?: string[]
  weaponMasteries?: string[]
}

export const named = (entry: { id: string; name: string }): Named => ({ id: entry.id, name: entry.name })
export const skillNamed = (id: SkillId): Named => ({ id, name: skillById.get(id)?.name ?? id })
export const spellNamed = (id: string): Named => ({ id, name: spellById.get(id)?.name ?? id })

/** A feat as an offer, with what taking it asks for. Skilled's skills come from `unskilled`, those the hero lacks. */
export function featOffer(feat: Feat, unskilled: readonly SkillId[]): FeatOffer {
  const increase = feat.abilityScoreIncrease
  const picks = feat.benefits?.find((benefit) => benefit.cantrips && benefit.spellLists)
  const proficiencies = feat.proficiencyChoice
  return {
    ...named(feat),
    ...(proficiencies ? { skillPicks: { count: proficiencies.count, from: unskilled.map(skillNamed) } } : {}),
    ...(increase
      ? { abilityScoreIncrease: { from: increase.from === "any" ? [...abilityIds] : [...increase.from], choices: increase.choices.map((choice) => ({ ...choice })), maximum: increase.maximum } }
      : {}),
    ...(picks
      ? {
          spellPicks: {
            spellLists: [...(picks.spellLists ?? [])],
            spellAbility: [...(picks.spellcastingAbility ?? [])],
            cantrips: picks.cantrips ?? 0,
            spellLevel: feat.benefits?.find((benefit) => benefit.spellLevel)?.spellLevel ?? 1,
          },
        }
      : {}),
  }
}

/** The spells of a class's list from one spell level to another. */
export function listSpells(classId: string, from: number, to: number): string[] {
  return (classById.get(classId)?.spellcasting?.spellList ?? []).filter((entry) => entry.level >= from && entry.level <= to).flatMap((entry) => entry.spells)
}

/** The Wizard's spellbook size at their Wizard class level: six, two more each level after the first, and Evocation Savant's. */
export function bookSize(sheet: Sheet): number {
  for (const entry of classLevels(sheet)) {
    const cls = classById.get(entry.id)
    if (!cls?.spellcasting?.ritualFromSpellbook) continue
    const clsFeatures = featuresOf(sheet).filter((feature) => feature.class === entry.id)
    return 4 + 2 * entry.level + evocationSavantSpells(cls, clsFeatures, entry.level)
  }
  return 0
}

/** The kinds of weapons a sheet may master across all its classes. */
export function masteriesAllowed(sheet: Sheet): number {
  const allFeatures = featuresOf(sheet)
  return classLevels(sheet).reduce((total, entry) => {
    const cls = classById.get(entry.id)
    const clsFeatures = allFeatures.filter((feature) => feature.class === entry.id)
    return total + (cls?.levels[entry.level - 1]?.weaponMastery ?? clsFeatures.reduce((most, feature) => Math.max(most, feature.weaponMasteries ?? 0), 0))
  }, 0)
}

const ARMOR_LABEL: Record<string, string> = {
  light: "Light armor",
  medium: "Medium armor",
  heavy: "Heavy armor",
  shields: "Shields",
}

function describeMulticlassProficiencies(cls: Class): string[] {
  const grants: string[] = []
  for (const weapon of cls.multiclass.weapons ?? []) {
    const label = weapon.category === "martial" ? "Martial weapons" : "Simple weapons"
    grants.push(weapon.withProperty?.length ? `${label} (${weapon.withProperty.join("/")})` : label)
  }
  for (const armor of cls.multiclass.armor ?? []) grants.push(ARMOR_LABEL[armor] ?? armor)
  if (cls.multiclass.skills) {
    grants.push(`${cls.multiclass.skills.count} ${cls.multiclass.skills.from ? `${cls.name} ` : ""}skill`)
  }
  for (const tool of cls.multiclass.tools ?? []) {
    if ("tool" in tool) grants.push(toolById.get(tool.tool)?.name ?? tool.tool)
    else grants.push(`${tool.choose} musical instrument`)
  }
  return grants
}

function buildClassOffers(sheet: Sheet): ClassOffer[] {
  const entries = classLevels(sheet)
  const heldOrder = new Map(entries.map((entry, index) => [entry.id, index]))
  const offers: ClassOffer[] = allClasses.map((cls) => {
    const currentLevel = classLevelOf(sheet, cls.id)
    const existing = currentLevel > 0
    const problems = existing ? [] : multiclassPrerequisiteProblems(sheet, cls.id)
    const proficiencies = existing ? undefined : describeMulticlassProficiencies(cls)
    return {
      id: cls.id,
      name: cls.name,
      currentLevel,
      nextLevel: currentLevel + 1,
      existing,
      hitDie: cls.hitDie,
      eligible: problems.length === 0,
      ...(problems.length ? { reason: problems.join("; ") } : {}),
      ...(proficiencies?.length ? { proficiencies } : {}),
    }
  })
  return offers.sort((a, b) => {
    if (a.existing !== b.existing) return a.existing ? -1 : 1
    if (a.existing && b.existing) return (heldOrder.get(a.id) ?? 0) - (heldOrder.get(b.id) ?? 0)
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1
    return a.name.localeCompare(b.name)
  })
}

// The sheet one level on in `targetClass` with nothing yet chosen, and the chosen subclass (or the class's default
// SRD subclass when previewing with none specified) from the level it is granted, so its features can be read.
function nextSheet(sheet: Sheet, targetClass: ClassId = sheet.class, subclass?: string): Sheet {
  const charLevel = totalLevel(sheet) + 1
  const entries = classLevels(sheet)
  const targetIndex = entries.findIndex((entry) => entry.id === targetClass)
  const cls = classById.get(targetClass)
  const defaultSubclass = cls ? subclassesForClass(cls.id)[0]?.id : undefined

  // Single-class hero advancing in their only class: keep `classes` undefined for 100% backwards compatibility.
  if (entries.length === 1 && targetIndex === 0 && !sheet.classes) {
    const granted = cls && charLevel >= subclassLevelOf(cls) ? (subclass ?? sheet.subclass ?? defaultSubclass) : undefined
    return { ...sheet, level: charLevel, ...(granted ? { subclass: granted } : {}) }
  }

  const nextClasses: ClassLevelEntry[] = entries.map((entry) => ({ ...entry }))
  let nextPrimarySubclass = sheet.subclass
  if (targetIndex >= 0) {
    const entry = nextClasses[targetIndex]
    const nextClassLevel = entry.level + 1
    const granted = cls && nextClassLevel >= subclassLevelOf(cls) ? (subclass ?? entry.subclass ?? defaultSubclass) : undefined
    nextClasses[targetIndex] = { ...entry, level: nextClassLevel, ...(granted ? { subclass: granted } : {}) }
    if (targetIndex === 0 && granted) nextPrimarySubclass = granted
  } else {
    nextClasses.push({ id: targetClass, level: 1 })
  }

  // If the hero now has 2+ spellcasting classes and previously stored spells only at top-level, migrate the existing
  // single caster's spells onto its class entry so each class's prepared list stays independent.
  const castingAfter = nextClasses.filter((entry) => !!classById.get(entry.id)?.spellcasting)
  if (castingAfter.length > 1) {
    const prevCasters = entries.filter((entry) => !!classById.get(entry.id)?.spellcasting)
    if (prevCasters.length === 1 && prevCasters[0].spells === undefined && prevCasters[0].cantrips === undefined) {
      const idx = nextClasses.findIndex((entry) => entry.id === prevCasters[0].id)
      if (idx >= 0) {
        nextClasses[idx] = {
          ...nextClasses[idx],
          ...(sheet.cantrips ? { cantrips: [...sheet.cantrips] } : {}),
          ...(sheet.spells ? { spells: [...sheet.spells] } : {}),
        }
      }
    }
  }

  return {
    ...sheet,
    level: charLevel,
    ...(nextPrimarySubclass ? { subclass: nextPrimarySubclass } : {}),
    classes: nextClasses,
  }
}

/**
 * What the next level asks a hero to choose, and from what, by id and name. Throws for a sheet whose class,
 * species or background is unknown, as `deriveSheet` does, and for a hero already at level 20.
 * Pass `targetClass` to inspect options for taking a level in another existing class or branching into a new class,
 * and `subclass` to preview a specific subclass's options at the subclass level.
 */
export function levelUpOptions(sheet: Sheet, targetClass?: ClassId, subclass?: string): LevelUpOptions {
  const clsId = targetClass ?? sheet.class
  const cls = classById.get(clsId)
  if (!cls) throw new Error(`"${clsId}" is not a class`)
  if (totalLevel(sheet) >= 20) throw new Error("The hero is already level 20")

  const prevClassLevel = classLevelOf(sheet, clsId)
  const isNewClass = prevClassLevel === 0
  const next = nextSheet(sheet, clsId, subclass)
  const level = next.level
  const nextClassLevel = prevClassLevel + 1
  const before = new Set(featuresOf(sheet).map((feature) => feature.id))
  const gained = featuresOf(next).filter((feature) => !before.has(feature.id) || (feature.class === clsId && feature.levels.includes(nextClassLevel) && feature.level < nextClassLevel))
  const derived = deriveSheet(next)
  const classOffers = buildClassOffers(sheet)
  const multiclassProficiencies = isNewClass ? describeMulticlassProficiencies(cls) : undefined
  const options: LevelUpOptions = {
    level,
    classId: clsId,
    classLevel: nextClassLevel,
    classSummary: formatClassSummary(next),
    classes: classOffers,
    ...(multiclassProficiencies?.length ? { multiclassProficiencies } : {}),
    hitPointMaximum: derived.hitPointMaximum,
    features: gained.map(named),
  }

  if (nextClassLevel === subclassLevelOf(cls)) options.subclass = subclassesForClass(cls.id).map(named)

  // Feats: an Ability Score Improvement or an Epic Boon gained at this class level offers every feat the hero qualifies for,
  // the feature's own feat or its recommended one first, then the rest of its category.
  const granting = gained.find((feature) => grantsFeatByLevel(feature) && feature.class === clsId && feature.levels.includes(nextClassLevel))
  if (granting) {
    const held = new Set(derived.feats)
    const hasAnySpellcasting = classLevels(next).some((entry) => !!classById.get(entry.id)?.spellcasting)
    const offered = feats.filter((feat) => (!held.has(feat.id) || feat.repeatable) && !featPrerequisiteProblem(feat, level, sheet.abilityScores, featuresOf(next), hasAnySpellcasting))
    const rank = (feat: Feat) => (feat.id === (granting.feat?.id ?? granting.feat?.recommended) ? 0 : feat.category === granting.feat?.category ? 1 : 2)
    offered.sort((a, b) => rank(a) - rank(b))
    options.feat = {
      feature: named(granting),
      feats: offered.map((feat) =>
        featOffer(
          feat,
          skillIds.filter((skill) => !derived.skills[skill].proficient)
        )
      ),
    }
  }

  // Expertise: the slots the new level adds, for each feature, from the skills the hero has without Expertise.
  const proficient = skillIds.filter((skill) => derived.skills[skill].proficient && !derived.skills[skill].expertise)
  const now = expertiseSlots(featuresOf(sheet), sheet)
  const then = expertiseSlots(featuresOf(next), next)
  const expertise = [...new Set(then.map((slot) => slot.feature))].flatMap((feature) => {
    const count = then.filter((slot) => slot.feature === feature).length - now.filter((slot) => slot.feature === feature).length
    const from = proficient.filter((skill) => !feature.expertise?.from || feature.expertise.from.includes(skill))
    return count > 0 ? [{ feature: named(feature), count, from: from.map(skillNamed) }] : []
  })
  if (expertise.length) options.expertise = expertise

  const skilled = gained.find((feature) => feature.skillProficiencies && feature.class === clsId && feature.levels.includes(nextClassLevel))
  if (skilled?.skillProficiencies) {
    const from = skillIds.filter((skill) => !derived.skills[skill].proficient && (!skilled.skillProficiencies?.from || skilled.skillProficiencies.from.includes(skill)))
    options.skills = { feature: named(skilled), count: skilled.skillProficiencies.count, from: from.map(skillNamed) }
  } else if (isNewClass && cls.multiclass.skills) {
    const mcSkills = cls.multiclass.skills
    const from = skillIds.filter((skill) => !derived.skills[skill].proficient && (!mcSkills.from || mcSkills.from.includes(skill)))
    options.skills = {
      feature: { id: `${cls.id}-multiclass`, name: `${cls.name} Multiclass` },
      count: mcSkills.count,
      from: from.map(skillNamed),
    }
  }

  // Multiclass tool proficiency choice (e.g. Bard's 1 musical instrument).
  if (isNewClass && cls.multiclass.tools) {
    const choiceGrant = cls.multiclass.tools.find((grant): grant is { choose: number; from: string[] } => "choose" in grant)
    if (choiceGrant) {
      const heldTools = new Set(derived.toolProficiencies)
      const from = [...new Set(choiceGrant.from.flatMap((kind) => toolsOfKind(kind)))]
        .filter((tool) => !heldTools.has(tool.id))
        .map(named)
      if (from.length) {
        options.tools = {
          feature: { id: `${cls.id}-multiclass-tools`, name: `${cls.name} Multiclass` },
          count: choiceGrant.choose,
          from,
        }
      }
    }
  }

  // A choice a new feature keeps: its options, and for a feature that grants a feat of a category, those feats.
  const choosing = gained.filter((feature) => needsFeatureChoice(feature) && !sheet.featureChoices?.[feature.id])
  if (choosing.length) options.featureChoices = choosing.map((feature) => ({ feature: named(feature), options: choiceOffers(feature, derived.feats, derived.cantrips, next) }))

  // A feature of the levelled class that takes several options: offered at every level of that class, for the picks
  // a level adds and the one it may replace.
  const picking = featuresOf(next).filter((feature) => feature.class === clsId && takesPicks(feature))
  if (picking.length) options.featurePicks = picking.map((feature) => picksOffer(feature, next, before.has(feature.id) ? (sheet.featurePicks?.[feature.id] ?? []) : [], before.has(feature.id)))

  if (cls.spellcasting) {
    const highest = highestSlotLevel(cls, nextClassLevel)
    const prevCantrips = prevClassLevel > 0 ? (cls.levels[prevClassLevel - 1]?.cantrips ?? 0) : 0
    const nextCantrips = cls.levels[nextClassLevel - 1]?.cantrips ?? 0
    const cantrips = nextCantrips - prevCantrips
    const existingClassEntry = classLevels(next).find((entry) => entry.id === clsId)
    const multiCaster = classLevels(next).filter((entry) => !!classById.get(entry.id)?.spellcasting).length > 1
    const knownCantrips = multiCaster ? (existingClassEntry?.cantrips ?? []) : derived.cantrips
    if (cantrips > 0)
      options.cantrips = {
        count: cantrips,
        from: listSpells(cls.id, 0, 0)
          .filter((id) => !knownCantrips.includes(id))
          .map(spellNamed),
      }
    const always = alwaysPrepared(next)
    const prevSpells = isNewClass ? [] : multiCaster ? (existingClassEntry?.spells ?? []) : (sheet.spells ?? [])
    const kept = prevSpells.filter((id) => !always.includes(id))
    const prepared = cls.levels[nextClassLevel - 1]?.preparedSpells ?? 0
    const dropped = prevSpells.filter((id) => always.includes(id))
    // The class's own list first, then the lists Magical Secrets adds, each spell once.
    const clsFeatures = featuresOf(next).filter((feature) => feature.class === clsId)
    const lists = preparedLists(cls, clsFeatures)
    const listed = new Map<string, string>()
    for (const list of lists) for (const id of listSpells(list, 1, highest)) if (!listed.has(id)) listed.set(id, list)
    if (prepared > kept.length)
      options.spells = {
        count: prepared - kept.length,
        prepared,
        highestLevel: highest,
        from: [...listed]
          .filter(([id]) => !kept.includes(id) && !always.includes(id))
          .map(([id, list]) => ({ ...spellNamed(id), level: spellById.get(id)?.level ?? 1, ...(list !== cls.id ? { list } : {}) })),
        ...(dropped.length ? { dropped: dropped.map(spellNamed) } : {}),
      }
    if (cls.spellcasting.ritualFromSpellbook) {
      const pages = bookSize(next) - bookSize(sheet)
      if (pages > 0) {
        const prevClsFeatures = featuresOf(sheet).filter((feature) => feature.class === clsId)
        const savant = evocationSavantSpells(cls, clsFeatures, nextClassLevel) - (prevClassLevel > 0 ? evocationSavantSpells(cls, prevClsFeatures, prevClassLevel) : 0)
        options.spellbook = {
          count: pages,
          evocation: savant,
          highestLevel: highest,
          from: listSpells(cls.id, 1, highest)
            .filter((id) => !(sheet.spellbook ?? []).includes(id))
            .map((id) => ({ ...spellNamed(id), level: spellById.get(id)?.level ?? 1, school: spellById.get(id)?.school ?? "" })),
        }
      }
    }
  }

  const masteries = masteriesAllowed(next) - (sheet.weaponMasteries?.length ?? 0)
  if (masteries > 0 && masteriesAllowed(next) > masteriesAllowed(sheet))
    options.weaponMasteries = {
      count: masteries,
      from: equipment.filter((entry) => entry.kind === "weapon" && trainedWith(derived.weaponProficiencies, entry) && !(sheet.weaponMasteries ?? []).includes(entry.id)).map(named),
    }
  return options
}

/**
 * What a feature that takes several options offers on a sheet at its class level: the count it holds there, the picks
 * kept from before, whether one may be replaced, and each option with its prerequisite, the cantrips of its class's list
 * that meet one that names a cantrip, and the feats one that gives a feat may give.
 */
export function picksOffer(feature: ClassFeatureEntry, sheet: Sheet, picked: readonly FeaturePick[], replace: boolean): PicksOffer {
  const cls = classById.get(feature.class) ?? classById.get(sheet.class)
  const featureLevel = classLevelOf(sheet, feature.class) || sheet.level
  const slots = spellPickSlots(feature, featureLevel)
  // A Book of Shadows may hold what the hero does not already have, its own spells kept from before among them.
  const bookOffer = () => {
    const kept = picked.flatMap((pick) => (pick.option === PACT_OF_THE_TOME ? (pick.spells ?? []) : []))
    const derived = deriveSheet(sheet)
    const held = new Set([...derived.cantrips, ...derived.preparedSpells].filter((id) => !kept.includes(id)))
    return { ...BOOK_OF_SHADOWS, from: bookOfShadowsOptions().filter((spell) => !held.has(spell.id)) }
  }
  return {
    feature: named(feature),
    count: cls ? picksAt(cls, featureLevel, feature) : 0,
    picked: picked.map((pick) => ({ ...pick })),
    replace,
    ...(slots ? { slots } : {}),
    // Options from elsewhere are offered by name, with nothing more to them: Wild Shape's Beast forms, and a spell with its level.
    options: !feature.options
      ? pickOptions(feature, featureLevel, sheet).map((option) => ({ ...named(option), ...(option.level !== undefined ? { level: option.level } : {}) }))
      : feature.options.map((option): PickOffer => {
          const need = cantripNeed(option)
          const grant = option.feat
          return {
            ...named(option),
            ...(option.prerequisite
              ? {
                  prerequisite: {
                    text: option.prerequisite.text,
                    ...(option.prerequisite.level ? { level: option.prerequisite.level } : {}),
                    ...(option.prerequisite.invocation ? { option: option.prerequisite.invocation } : {}),
                  },
                }
              : {}),
            ...(option.repeatable ? { repeatable: true as const } : {}),
            ...(need
              ? {
                  cantrips: listSpells(need.spellList, 0, 0)
                    .filter((id) => cantripFits(need, id))
                    .map(spellNamed),
                }
              : {}),
            ...(grant ? { feats: feats.filter((feat) => featOfferable(feat, grant.category)).map(named) } : {}),
            ...(option.id === PACT_OF_THE_TOME ? { book: bookOffer() } : {}),
          }
        }),
  }
}

/**
 * The options of a feature's kept choice: its own options, or those its text names (a Circle of the Land's lands),
 * with the cantrips any of them brings and the spells a land keeps prepared on `sheet`, and the feats of the category
 * it grants that the hero does not hold.
 */
export function choiceOffers(feature: ClassFeatureEntry, held: readonly string[], cantrips: readonly string[], sheet?: Sheet): ChoiceOffer[] {
  const own = keptOptions(feature).map((entry): ChoiceOffer => {
    const option = feature.options?.find((each) => each.id === entry.id)
    const extra = option && optionCantrips(option)
    const prepares =
      feature.id === LAND_CHOICE && sheet ? alwaysPrepared({ ...sheet, featureChoices: { ...sheet.featureChoices, [LAND_CHOICE]: entry.id } }).filter((id) => !alwaysPrepared(sheet).includes(id)) : []
    return {
      ...named(entry),
      ...(prepares.length ? { prepares: prepares.map(spellNamed) } : {}),
      ...(extra
        ? {
            cantrips: {
              count: extra.count,
              from: listSpells(extra.spellList, 0, 0)
                .filter((id) => !cantrips.includes(id))
                .map(spellNamed),
            },
          }
        : {}),
    }
  })
  const grant = feature.feat
  const category = grant && "category" in grant ? grant.category : undefined
  const offered = category ? feats.filter((feat) => feat.category === category && (!held.includes(feat.id) || feat.repeatable)).map(named) : []
  return [...offered, ...own]
}

/** Whether two picks are the same option with the same cantrip and feat. */
export const samePick = (a: FeaturePick, b: FeaturePick) => a.option === b.option && a.cantrip === b.cantrip && a.feat === b.feat

/**
 * The sheet one level on, with the player's choices for it, or the problems that keep it from being legal: a choice
 * the level does not ask for, and every fault `sheetProblems` finds in the sheet it would make. Hit points are the
 * fixed average, worked out from the level. A spell the new level keeps always prepared leaves the prepared list.
 */
export function levelUp(sheet: Sheet, choices: LevelUpChoices): { sheet: Sheet } | { problems: string[] } {
  if (totalLevel(sheet) >= 20) return { problems: ["the hero is already level 20"] }
  const targetClass = choices.class ?? sheet.class
  const prereqProblems = multiclassPrerequisiteProblems(sheet, targetClass)
  if (prereqProblems.length) return { problems: prereqProblems }

  const options = levelUpOptions(sheet, targetClass, choices.subclass)
  const level = options.level
  const problems: string[] = []
  if (choices.subclass && !options.subclass) problems.push(`level ${level} grants no subclass`)
  if ((choices.feat || choices.abilities || choices.featPicks) && !options.feat) problems.push(`level ${level} grants no feat`)
  if (choices.skills?.length && !options.skills) problems.push(`level ${level} gives no skill proficiencies`)
  if (choices.tools?.length && !options.tools) problems.push(`level ${level} gives no tool proficiencies`)
  if (choices.expertise?.length && !options.expertise) problems.push(`level ${level} gives no Expertise`)
  for (const id of Object.keys(choices.featureChoices ?? {})) if (!options.featureChoices?.some((entry) => entry.feature.id === id)) problems.push(`"${id}" asks for no choice at level ${level}`)
  // Picks: those kept from before stay, but for one a level may replace.
  for (const [id, picks] of Object.entries(choices.featurePicks ?? {})) {
    const offer = options.featurePicks?.find((entry) => entry.feature.id === id)
    if (!offer) {
      problems.push(`"${id}" takes no picks at level ${level}`)
      continue
    }
    const left = [...picks]
    const dropped = offer.picked.filter((pick) => {
      const index = left.findIndex((each) => samePick(each, pick))
      if (index < 0) return true
      left.splice(index, 1)
      return false
    })
    if (dropped.length > (offer.replace ? 1 : 0))
      problems.push(`${offer.feature.name} may replace ${offer.replace ? "one option" : "no option"} at level ${level}, and the choices replace ${dropped.length}`)
  }
  if (problems.length) return { problems }

  const next = nextSheet(sheet, targetClass, choices.subclass)
  if (options.subclass && !choices.subclass) {
    if (next.classes) {
      const idx = next.classes.findIndex((entry) => entry.id === targetClass)
      if (idx >= 0) delete next.classes[idx].subclass
      if (idx === 0) delete next.subclass
    } else {
      delete next.subclass
    }
  }
  const abilityScores = { ...sheet.abilityScores }
  for (const [ability, amount] of Object.entries(choices.abilities ?? {}) as [AbilityId, number][]) abilityScores[ability] += amount
  // A choice or pick made now (a Circle of the Land's land, Spell Mastery, Signature Spells) may keep more spells prepared.
  const always = alwaysPrepared({
    ...next,
    featureChoices: { ...sheet.featureChoices, ...choices.featureChoices },
    featurePicks: { ...sheet.featurePicks, ...choices.featurePicks },
  })
  const add = <T>(have: readonly T[] | undefined, more: readonly T[] | undefined): T[] | undefined => {
    const all = [...(have ?? []), ...(more ?? [])]
    return all.length ? all : undefined
  }
  const multiclassAfter = isMulticlass(next)
  const entry: Advancement = {
    level,
    ...(multiclassAfter ? { class: targetClass } : {}),
    ...(choices.feat ? { feat: choices.feat } : {}),
    ...(choices.abilities && Object.keys(choices.abilities).length ? { abilities: { ...choices.abilities } } : {}),
    ...(choices.skills?.length ? { skills: [...choices.skills] } : {}),
    ...(choices.tools?.length ? { tools: [...choices.tools] } : {}),
    ...(choices.featPicks ?? {}),
  }
  const hasAdvancementContent = Object.keys(entry).some((key) => key !== "level" && key !== "class")

  // For multi-caster sheets (2+ spellcasting classes), record each class's cantrips and prepared spells on its own
  // class entry AND mirror the deduplicated union on top-level `cantrips`/`spells`.
  let classesOut = next.classes
  let cantripsOut = add(sheet.cantrips, choices.cantrips)
  let spellsOut = add(
    (sheet.spells ?? []).filter((id) => !always.includes(id)),
    choices.spells
  )
  const multiCaster = classesOut ? classesOut.filter((entry) => !!classById.get(entry.id)?.spellcasting).length > 1 : false
  if (multiCaster && classesOut) {
    classesOut = classesOut.map((clsEntry) => {
      if (clsEntry.id !== targetClass) return clsEntry
      const updatedCantrips = add(clsEntry.cantrips, choices.cantrips)
      const updatedSpells = add(
        (clsEntry.spells ?? []).filter((id) => !always.includes(id)),
        choices.spells
      )
      return {
        ...clsEntry,
        ...(updatedCantrips ? { cantrips: updatedCantrips } : {}),
        ...(updatedSpells ? { spells: updatedSpells } : {}),
      }
    })
    const allCantrips = [...new Set(classesOut.flatMap((clsEntry) => clsEntry.cantrips ?? []))]
    const allSpells = [...new Set(classesOut.flatMap((clsEntry) => clsEntry.spells ?? []))]
    cantripsOut = allCantrips.length ? allCantrips : undefined
    spellsOut = allSpells.length ? allSpells : undefined
  }

  const built: Sheet = {
    ...next,
    ...(classesOut ? { classes: classesOut } : {}),
    abilityScores,
    expertise: add(sheet.expertise, choices.expertise),
    featureChoices: choices.featureChoices || sheet.featureChoices ? { ...sheet.featureChoices, ...choices.featureChoices } : undefined,
    featurePicks: choices.featurePicks || sheet.featurePicks ? { ...sheet.featurePicks, ...choices.featurePicks } : undefined,
    cantrips: cantripsOut,
    spells: spellsOut,
    spellbook: add(sheet.spellbook, choices.spellbook),
    weaponMasteries: add(sheet.weaponMasteries, choices.weaponMasteries),
    advancements: add(sheet.advancements, hasAdvancementContent ? [entry] : []),
  }
  // Keys with nothing in them are left off, as a sheet written by hand would leave them.
  for (const key of Object.keys(built) as (keyof Sheet)[]) if (built[key] === undefined) delete built[key]
  const faults = sheetProblems(built)
  return faults.length ? { problems: faults } : { sheet: built }
}

/** Alias for `levelUp`. */
export const applyLevelUp = levelUp
