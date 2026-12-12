import { type AbilityId, abilityIds, type DamageTypeId, type SkillId, skillIds } from "@d20/srd"
import { abilityById } from "@d20/srd/abilities"
import { classById, classes } from "@d20/srd/classes"
import { damageTypeById, damageTypes } from "@d20/srd/damage-types"
import { equipmentById } from "@d20/srd/equipment"
import { featById } from "@d20/srd/feats"
import { languageById } from "@d20/srd/languages"
import { monsters } from "@d20/srd/monsters"
import type { Class, FeatureOption } from "@d20/srd/schema/classes"
import type { Armor } from "@d20/srd/schema/equipment"
import type { Feat } from "@d20/srd/schema/origins"
import { skillById } from "@d20/srd/skills"
import { spellById } from "@d20/srd/spells"
import { type BackgroundEntry, backgroundById } from "./house-backgrounds"
import { grantedSkills, type SpeciesEntry, speciesById } from "./house-species"
import { type ClassFeatureEntry, classFeatureById, type SubclassEntry, subclassById, subclassesForClass } from "./house-subclasses"
import {
  itemCheckModes,
  itemGrantsArmorProficiency,
  itemHitPointParts,
  itemImmunities,
  itemIsMithralArmor,
  itemResistances,
  itemSenses,
  itemUnarmoredAcBase,
  scorePartsWithItems,
  speedsWithItems,
  walkWithItemsParts,
} from "./item-effects"
import { type Caster, itemBonusParts, itemProblems } from "./items"
import { classLevelOf, classLevels, hitDicePool, multiclassStructureProblems, proficiencyBonusForLevel, totalLevel } from "./multiclass"
import type { Advancement, ClassLevelEntry, Sheet } from "./sheet"
import { isToolId, toolProficienciesOf } from "./tools"

type ArmorTraining = "light" | "medium" | "heavy" | "shields"
type Sense = { type: "darkvision" | "blindsight" | "tremorsense" | "truesight"; range: number }

/** One part of a derived stat, so a sheet can show where a number comes from. Their values sum to the stat. */
export type StatPart = { from: string; value: number }

/** Where every derived number on the sheet comes from, each as parts that sum to it. */
export type DerivedBreakdown = {
  hitPointMaximum: StatPart[]
  armorClass: StatPart[]
  initiative: StatPart[]
  speed: StatPart[]
  passivePerception: StatPart[]
  abilities: Record<AbilityId, StatPart[]>
  saves: Record<AbilityId, StatPart[]>
  skills: Record<SkillId, StatPart[]>
}

const sumParts = (parts: readonly StatPart[]) => parts.reduce((sum, part) => sum + part.value, 0)
const abilityLabel = (id: AbilityId) => abilityById.get(id)?.name ?? id.toUpperCase()

/** Everything the rules work out from a sheet. Nothing here is stored: it is derived again whenever the sheet changes. */
export type DerivedSheet = {
  proficiencyBonus: number
  /** The ability scores as they stand with the hero's magic items: Gauntlets of Ogre Power's Strength 19. */
  abilityScores: Record<AbilityId, number>
  abilityModifiers: Record<AbilityId, number>
  hitDie: number
  /** Hit Point Dice pool grouped by die size (e.g. Fighter 3 / Wizard 2 -> [{ die: 10, count: 3 }, { die: 6, count: 2 }]). */
  hitDice: { die: number; count: number }[]
  hitPointMaximum: number
  armorClass: number
  /** What the Armor Class comes from, for the sheet to show: the armor's name, a feature's name, or "No armor". */
  armorClassFrom: string
  savingThrows: Record<AbilityId, { bonus: number; proficient: boolean }>
  skills: Record<SkillId, { bonus: number; proficient: boolean; expertise: boolean }>
  passivePerception: number
  initiative: number
  /** Feet. */
  speed: number
  /** A Swim or Climb Speed in feet, where a magic item gives one. */
  speeds: { swim?: number; climb?: number }
  senses: Sense[]
  /** Damage types the character always resists. A resistance that holds only under a condition (Rage) is not here. */
  resistances: DamageTypeId[]
  /** Damage types the character always takes none of: a Periapt of Proof against Poison's Poison. */
  immunities: DamageTypeId[]
  armorTraining: ArmorTraining[]
  weaponProficiencies: Class["weapons"]
  /** Concrete SRD tool ids the hero is proficient with (class, background, chosen, and feats). */
  toolProficiencies: string[]
  /** The worn armor gives Disadvantage on Dexterity (Stealth) checks. */
  stealthDisadvantage: boolean
  /** The background's Origin feat first, then the sheet's other feats and any feat a class feature grants. */
  feats: string[]
  /** Class feature ids the character has at its level, in class table order, each level's subclass features after the class's. */
  classFeatures: string[]
  /** Cantrips known, by spell id: the sheet's, and any the species gives at this level. */
  cantrips: string[]
  /** The cantrips the species gives at this level, by spell id: a lineage's, a Tiefling's Thaumaturgy. They are cast with `speciesSpellAbility`. */
  speciesCantrips: string[]
  /** Spells prepared, by spell id: the sheet's, and any a class feature or the subclass keeps always prepared (a Ranger's Hunter's Mark). */
  preparedSpells: string[]
  /** Those of the prepared spells a feature or the subclass keeps always prepared, which do not count against the class's number. */
  alwaysPrepared: string[]
  /** A Wizard's spellbook, by spell id. */
  spellbook: string[]
  /** Named parts that sum to each derived number on the sheet. */
  breakdown: DerivedBreakdown
}

type ClassPart = { entry: ClassLevelEntry; class: Class; subclass?: SubclassEntry; features: ClassFeatureEntry[]; primary: boolean }
type Parts = {
  class: Class
  subclass?: SubclassEntry
  classes: ClassPart[]
  totalLevel: number
  species: SpeciesEntry
  background: BackgroundEntry
  armor?: Armor
  features: ClassFeatureEntry[]
  feats: Feat[]
}

const modifier = (score: number) => Math.floor((score - 10) / 2)

/** The class level at which a class chooses its subclass: 3 for every class in the SRD and house subclasses. */
export function subclassLevelOf(cls: Class): number {
  const subs = subclassesForClass(cls.id)
  return subs.length ? Math.min(...subs.map((entry) => entry.level)) : Math.min(...cls.subclasses.map((id) => subclassById.get(id)?.level ?? 20))
}

/**
 * A class's spell slots at a level, by spell level, the first for level 1. A Warlock's Pact Magic slots are all of one
 * level, so they stand in that level's place and the levels below hold none: a level 5 Warlock has [0, 0, 2]. A class
 * with no slots has none.
 */
export function slotsAt(cls: Class, level: number): number[] {
  const row = cls.levels[level - 1]
  if (row?.pactSlots && row.slotLevel) return Array.from({ length: row.slotLevel }, (_, index) => (index + 1 === row.slotLevel ? (row.pactSlots ?? 0) : 0))
  return [...(row?.spellSlots ?? [])]
}

/** The highest spell level a class has a slot for at a level: the last filled column, or a Warlock's Pact Magic slot level. */
export function highestSlotLevel(cls: Class, level: number): number {
  return slotsAt(cls, level).reduce((top, count, index) => (count > 0 ? index + 1 : top), 0)
}

/** Whether a class's spell list holds a spell at a spell level from `from` to `to`. */
export function onSpellList(classId: string, id: string, from: number, to: number): boolean {
  return (classById.get(classId)?.spellcasting?.spellList ?? []).some((entry) => entry.level >= from && entry.level <= to && entry.spells.includes(id))
}

/**
 * A feature that grants a feat each time it is gained and lets another feat be taken in its place (Ability Score
 * Improvement, Epic Boon). Its feat is kept in `advancements`, one for each level it is gained at. A feature that grants a
 * feat of one category, once (Fighting Style), keeps it in `featureChoices`.
 */
export const grantsFeatByLevel = (feature: ClassFeatureEntry) => feature.feat?.orAnother === true

/** Circle of the Land Spells, whose land the Druid chooses: its always-prepared spells and Nature's Ward follow it. */
export const LAND_CHOICE = "circle-of-the-land-circle-of-the-land-spells"

/**
 * The options of a kept choice that its text names and the SRD data does not type as options, by feature id: Circle
 * of the Land's four lands (the lands of the subclass's spell table), Elemental Affinity's "Acid, Cold, Fire,
 * Lightning, or Poison", and Fiendish Resilience's "one damage type, other than Force". The last two are damage types
 * the hero has Resistance to. Circle of the Land Spells and Fiendish Resilience let the choice change on a rest: the
 * sheet keeps the one standing.
 */
const UNTYPED_OPTIONS: Record<string, { id: string; name: string }[]> = {
  [LAND_CHOICE]: [...new Set((subclassById.get("circle-of-the-land")?.alwaysPrepared ?? []).flatMap((entry) => (entry.land ? [entry.land] : [])))].map((id) => ({
    id,
    name: id.charAt(0).toUpperCase() + id.slice(1),
  })),
  "draconic-sorcery-elemental-affinity": ["acid", "cold", "fire", "lightning", "poison"].map((id) => ({ id, name: damageTypeById.get(id)?.name ?? id })),
  "fiend-patron-fiendish-resilience": damageTypes.filter((type) => type.id !== "force").map((type) => ({ id: type.id, name: type.name })),
}

/** Kept choices whose option is a damage type the hero has Resistance to. */
const RESISTANCE_CHOICES = ["draconic-sorcery-elemental-affinity", "fiend-patron-fiendish-resilience"]

/**
 * A later feature that strengthens the option chosen for an earlier one and takes no choice of its own: "The option
 * you chose for Blessed Strikes grows more powerful." Its option is the earlier feature's.
 */
const FOLLOWS: Record<string, string> = { "cleric-improved-blessed-strikes": "cleric-blessed-strikes", "druid-improved-elemental-fury": "druid-elemental-fury" }

/**
 * Features whose option is chosen once and kept on the sheet. Other features' options (Channel Divinity, Cunning
 * Strike, Fast Hands, Monk's Focus) are chosen each time they are used.
 */
const KEPT_OPTIONS = new Set([
  "cleric-divine-order",
  "cleric-blessed-strikes",
  "hunter-hunters-prey",
  "hunter-defensive-tactics",
  "ranger-fighting-style",
  "druid-primal-order",
  "druid-elemental-fury",
  ...Object.keys(UNTYPED_OPTIONS),
])

/** Whether the sheet must name a choice for a feature in `featureChoices`. */
export const needsFeatureChoice = (feature: ClassFeatureEntry) => KEPT_OPTIONS.has(feature.id) || (!!feature.feat && !grantsFeatByLevel(feature))

/** The options of a feature's kept choice, by id and name: its own, or those its text names (a Circle of the Land's lands). */
export const keptOptions = (feature: ClassFeatureEntry): { id: string; name: string }[] => feature.options ?? UNTYPED_OPTIONS[feature.id] ?? []

/** The option a sheet keeps for a feature: its own choice, or for a feature that follows another, that one's. */
export const keptChoiceOf = (sheet: Sheet, id: string): string | undefined => sheet.featureChoices?.[FOLLOWS[id] ?? id]

/** Wild Shape, whose known forms are picks of Beast stat blocks. */
export const WILD_SHAPE = "druid-wild-shape"

/**
 * Features that take several options from their list, and how many at a level: Eldritch Invocations by the Warlock
 * table's Invocations column, and Metamagic two at each level it is gained ("two Metamagic options ... two more at
 * Sorcerer level 10 and two more at Sorcerer level 17"), which the SRD data does not type as a count.
 */
const PICKED: Record<string, (cls: Class, level: number, feature: ClassFeatureEntry) => number> = {
  "warlock-eldritch-invocations": (cls, level) => cls.levels[level - 1]?.invocations ?? 0,
  "sorcerer-metamagic": (_, level, feature) => 2 * feature.levels.filter((at) => at <= level).length,
  // Wild Shape's known forms, by the Beast Shapes table: four at level 2, six at 4, eight at 8.
  [WILD_SHAPE]: (_, level, feature) => beastShapesAt(feature, level)?.known ?? 0,
}

/** Mystic Arcanum (Warlock, level 11), whose picks are Warlock spells of levels 6 to 9. */
export const MYSTIC_ARCANUM = "warlock-mystic-arcanum"
/** Spell Mastery (Wizard, level 18) and Signature Spells (Wizard, level 20), whose picks are spells of the spellbook. */
export const SPELL_MASTERY = "wizard-spell-mastery"
export const SIGNATURE_SPELLS = "wizard-signature-spells"

/**
 * Features whose picks are spells, by feature id: the spell lists they come from, the spell levels each pick may be at
 * a class level (one entry for each pick), and whether the hero always has them prepared. Mystic Arcanum: a Warlock
 * spell of level 6 at 11, of level 7 at 13, of 8 at 15 and of 9 at 17, cast once a Long Rest with no slot, and not
 * prepared. Magical Discoveries (College of Lore, level 6): two spells of the Cleric, Druid or Wizard list, each a
 * cantrip or of a level the Bard has slots for, always prepared. The SRD data types the Arcanum's levels, and the
 * Discoveries' lists and count are in its text. Spell Mastery (Wizard, level 18): a level 1 and a level 2 spell of the
 * spellbook with a casting time of an action, always prepared, cast at their own level with no slot as often as the
 * Wizard likes. Signature Spells (Wizard, level 20): two level 3 spells of the spellbook, always prepared, each cast once
 * at level 3 with no slot, back on a Short or Long Rest. Their levels, the book, the casting time and the casts are in
 * their text, which the data does not type. `book` takes the picks from the spellbook, `action` only spells cast with
 * an action, and `cast` lets each pick be cast with no slot: at will, or as many times as the feature's `uses` give,
 * each spell counted alone (./pickedFreeCasts).
 */
const SPELL_PICKS: Record<
  string,
  {
    lists: readonly string[]
    prepared: boolean
    slots: (feature: ClassFeatureEntry, level: number) => number[][]
    book?: true
    action?: true
    cast?: true
  }
> = {
  [MYSTIC_ARCANUM]: { lists: ["warlock"], prepared: false, cast: true, slots: (feature, level) => (feature.spellLevels ?? []).filter((row) => row.level <= level).map((row) => [row.spellLevel]) },
  "college-of-lore-magical-discoveries": {
    lists: ["cleric", "druid", "wizard"],
    prepared: true,
    slots: (feature, level) => {
      const cls = classById.get(feature.class)
      const levels = Array.from({ length: (cls ? highestSlotLevel(cls, level) : 0) + 1 }, (_, spellLevel) => spellLevel)
      return [levels, levels]
    },
  },
  [SPELL_MASTERY]: { lists: ["wizard"], prepared: true, book: true, action: true, cast: true, slots: () => [[1], [2]] },
  [SIGNATURE_SPELLS]: { lists: ["wizard"], prepared: true, book: true, cast: true, slots: () => [[3], [3]] },
}
for (const id of Object.keys(SPELL_PICKS)) PICKED[id] = (_, level, feature) => SPELL_PICKS[id].slots(feature, level).length

/** The spell levels each pick of a feature whose picks are spells may be at a class level, one entry a pick. None for another feature. */
export const spellPickSlots = (feature: ClassFeatureEntry, level: number): number[][] | undefined => SPELL_PICKS[feature.id]?.slots(feature, level)

/**
 * Whether spells of these levels fill a feature's slots, each in one that takes its level. Each goes to the narrowest
 * slot that takes it, which settles slots that are each of one level (Mystic Arcanum) or all alike (Magical Discoveries).
 */
export function fillsSpellSlots(slots: readonly (readonly number[])[], levels: readonly number[]): boolean {
  const free = [...slots].sort((a, b) => a.length - b.length)
  for (const level of levels) {
    const index = free.findIndex((slot) => slot.includes(level))
    if (index < 0) return false
    free.splice(index, 1)
  }
  return true
}

/**
 * Pact of the Tome, an Eldritch Invocation: the Book of Shadows holds three cantrips and two level 1 spells that have
 * the Ritual tag, from any class's spell list, none the hero already has prepared. While the book is on the Warlock
 * they are prepared and function as Warlock spells: the cantrips are known, and the two spells always prepared, so a
 * Ritual is cast as one or with a slot. They are kept on the invocation's pick, in `spells`. The counts are in its text
 * (SRD 5.2.1, page 74), which the data does not type. The book is always on the Warlock. Choosing again as it is
 * conjured anew at a rest is not offered: the picks change where the invocation may be replaced, at a level.
 */
export const PACT_OF_THE_TOME = "pact-of-the-tome"
export const BOOK_OF_SHADOWS = { cantrips: 3, rituals: 2 } as const
const INVOCATIONS = "warlock-eldritch-invocations"

/** The spells a Book of Shadows may hold: every class's cantrips and its level 1 spells with the Ritual tag, by name within each level. */
export function bookOfShadowsOptions(): { id: string; name: string; level: number }[] {
  const ids = new Set(classes.flatMap((cls) => (cls.spellcasting?.spellList ?? []).filter((entry) => entry.level <= 1).flatMap((entry) => entry.spells)))
  return [...ids]
    .flatMap((id) => {
      const spell = spellById.get(id)
      return spell && (spell.level === 0 || (spell.level === 1 && spell.ritual)) ? [{ id, name: spell.name, level: spell.level }] : []
    })
    .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name))
}

/** The spells a sheet's Book of Shadows holds, from its Pact of the Tome pick: none without one. */
const bookOf = (sheet: Sheet, parts: Parts): string[] =>
  parts.features.some((feature) => feature.id === INVOCATIONS) ? (sheet.featurePicks?.[INVOCATIONS] ?? []).flatMap((pick) => (pick.option === PACT_OF_THE_TOME ? (pick.spells ?? []) : [])) : []

/** Magical Secrets (Bard, level 10): the Bard's prepared spells may come from the Bard, Cleric, Druid and Wizard lists, by its text. */
const MAGICAL_SECRETS = "bard-magical-secrets"
const SECRET_LISTS = ["bard", "cleric", "druid", "wizard"]

/** The spell lists a class's prepared spells come from: its own, or with Magical Secrets the Bard's four. */
export const preparedLists = (cls: Class, features: readonly ClassFeatureEntry[]): string[] => (features.some((feature) => feature.id === MAGICAL_SECRETS) ? SECRET_LISTS : [cls.id])

/** Whether a feature takes several options from its list, kept in `featurePicks`. */
export const takesPicks = (feature: ClassFeatureEntry) => feature.id in PICKED

/** How many options a feature takes at a level. */
export const picksAt = (cls: Class, level: number, feature: ClassFeatureEntry): number => PICKED[feature.id]?.(cls, level, feature) ?? 0

/** The row of Wild Shape's Beast Shapes table a Druid level has reached: how many forms, the highest Challenge Rating, and whether one may fly. */
const beastShapesAt = (feature: ClassFeatureEntry, level: number) => feature.forms?.filter((row) => row.level <= level).at(-1)

// "The Rat, Riding Horse, Spider, and Wolf are recommended." Read from Wild Shape's text, which the data does not type.
const recommendedForms = (feature: ClassFeatureEntry): string[] =>
  (/The (.+?) are recommended\./.exec(feature.description)?.[1] ?? "").split(/,? and |, /).map((name) => name.toLowerCase().replace(/ /g, "-"))

/**
 * The options a feature's picks are taken from at a level: its own, or for Wild Shape every Beast stat block of the
 * Challenge Rating the Beast Shapes table allows, with no Fly Speed before the table allows one. The recommended forms
 * come first, then the strongest. A level 2 Druid may know a Wolf (1/4) and not an Ape (1/2) or a Giant Bat, which flies.
 */
export function pickOptions(feature: ClassFeatureEntry, level: number, sheet?: Sheet): { id: string; name: string; level?: number }[] {
  if (feature.options) return feature.options.map((option) => ({ id: option.id, name: option.name }))
  // A feature whose picks are spells: those of its lists at the levels its slots take, highest first. One whose picks
  // come from the spellbook takes those of the sheet's book, where a sheet is given, and one that asks for it only
  // spells cast with an action.
  const spells = SPELL_PICKS[feature.id]
  if (spells) {
    const levels = new Set(spells.slots(feature, level).flat())
    const ids = new Set(spells.lists.flatMap((list) => (classById.get(list)?.spellcasting?.spellList ?? []).filter((entry) => levels.has(entry.level)).flatMap((entry) => entry.spells)))
    return [...ids]
      .flatMap((id) => {
        const spell = spellById.get(id)
        if (spells.book && sheet && !(sheet.spellbook ?? []).includes(id)) return []
        if (spells.action && spell?.castingTime.unit !== "action") return []
        return spell ? [{ id, name: spell.name, level: spell.level }] : []
      })
      .sort((a, b) => b.level - a.level || a.name.localeCompare(b.name))
  }
  const row = feature.id === WILD_SHAPE ? beastShapesAt(feature, level) : undefined
  if (!row) return []
  const first = recommendedForms(feature)
  const rank = (id: string) => (first.includes(id) ? first.indexOf(id) : first.length)
  return monsters
    .filter((monster) => monster.type === "beast" && monster.cr <= row.maxCr && (row.flySpeed || !monster.speed.fly))
    .sort((a, b) => rank(a.id) - rank(b.id) || b.cr - a.cr || a.name.localeCompare(b.name))
    .map((monster) => ({ id: monster.id, name: monster.name }))
}

/**
 * The cantrip an option's prerequisite asks for, read from its printed words, which the SRD data does not type: "a
 * Warlock Cantrip That Deals Damage", and with "via an Attack Roll" one that makes an attack. The cantrip is the one the
 * option works with, kept on its pick.
 */
export function cantripNeed(option: FeatureOption): { spellList: string; attack: boolean } | undefined {
  const found = /an? (\w+) Cantrip That Deals Damage( via an Attack Roll)?/.exec(option.prerequisite?.text ?? "")
  return found ? { spellList: found[1].toLowerCase(), attack: !!found[2] } : undefined
}

/** Whether a cantrip fits an option's need: on its list and dealing damage, by an attack roll where it asks. */
export function cantripFits(need: { spellList: string; attack: boolean }, id: string): boolean {
  const spell = spellById.get(id)
  return !!spell && onSpellList(need.spellList, id, 0, 0) && !!spell.damage && (!need.attack || !!spell.attack)
}

/**
 * The Origin feats Lessons of the First Ones may give. Magic Initiate and Skilled are left out: the picks they ask for
 * have no home on a feat an invocation gives.
 */
export const featOfferable = (feat: Feat, category: string | undefined) => feat.category === category && !feat.proficiencyChoice && !feat.benefits?.some((benefit) => benefit.cantrips)

/** Druidic Warrior's two Druid cantrips and Blessed Warrior's two Cleric cantrips are in their text and not typed in the SRD data. */
const UNTYPED_EXTRA_CANTRIPS: Record<string, { count: number; spellList: string }> = {
  "druidic-warrior": { count: 2, spellList: "druid" },
  "blessed-warrior": { count: 2, spellList: "cleric" },
}

/** Evocation Savant adds Evocation spells to the book for free. Its text says so, and the SRD data does not type it. */
const EVOCATION_SAVANT = "evoker-evocation-savant"

/** A Bard's Jack of All Trades, which the SRD data names and does not type. */
const JACK_OF_ALL_TRADES = "bard-jack-of-all-trades"

/** All cantrips stored on the sheet, whether at top-level or per-class on `sheet.classes`. */
export function sheetCantripsOf(sheet: Sheet): string[] {
  const fromClasses = (sheet.classes ?? []).flatMap((entry) => entry.cantrips ?? [])
  if (!fromClasses.length) return [...(sheet.cantrips ?? [])]
  return [...new Set([...(sheet.cantrips ?? []), ...fromClasses])]
}

/** All prepared spells stored on the sheet, whether at top-level or per-class on `sheet.classes`. */
export function sheetSpellsOf(sheet: Sheet): string[] {
  const fromClasses = (sheet.classes ?? []).flatMap((entry) => entry.spells ?? [])
  if (!fromClasses.length) return [...(sheet.spells ?? [])]
  return [...new Set([...(sheet.spells ?? []), ...fromClasses])]
}

function lookup(sheet: Sheet): { parts?: Parts; problems: string[] } {
  const problems: string[] = [...multiclassStructureProblems(sheet)]
  const entries = classLevels(sheet)
  const species = speciesById.get(sheet.species)
  const background = backgroundById.get(sheet.background)
  if (!species) problems.push(`"${sheet.species}" is not a species`)
  if (!background) problems.push(`"${sheet.background}" is not a background`)
  let armor: Armor | undefined
  if (sheet.armor) {
    const entry = equipmentById.get(sheet.armor)
    if (entry?.kind === "armor" && entry.category !== "shield") armor = entry
    else problems.push(`"${sheet.armor}" is not armor`)
  }
  for (const weapon of sheet.weapons ?? []) if (equipmentById.get(weapon)?.kind !== "weapon") problems.push(`"${weapon}" is not a weapon`)
  if (new Set(sheet.weapons).size !== (sheet.weapons ?? []).length) problems.push("a weapon is listed twice")

  const classParts: ClassPart[] = []
  const features: ClassFeatureEntry[] = []
  const take = (id: string, into: ClassFeatureEntry[]) => {
    const feature = classFeatureById.get(id)
    if (feature && !into.includes(feature)) into.push(feature)
    if (feature && !features.includes(feature)) features.push(feature)
  }

  for (const [index, entry] of entries.entries()) {
    const cls = classById.get(entry.id)
    if (!cls) continue
    let subclass: SubclassEntry | undefined
    if (entry.subclass) {
      subclass = subclassById.get(entry.subclass)
      if (!subclass || subclass.class !== entry.id) {
        problems.push(`"${entry.subclass}" is not a ${cls.name} subclass`)
        subclass = undefined
      }
    }
    const ownFeatures: ClassFeatureEntry[] = []
    // The class table's features up to the class level, then the subclass's of each level after the class's, each once.
    for (const row of cls.levels) {
      if (row.level > entry.level) break
      for (const id of row.features ?? []) take(id, ownFeatures)
      for (const group of subclass?.features ?? []) if (group.level === row.level) for (const id of group.features) take(id, ownFeatures)
    }
    classParts.push({ entry, class: cls, subclass, features: ownFeatures, primary: index === 0 })
  }

  const primary = classParts[0]
  if (!primary || !species || !background) return { problems }
  const total = totalLevel(sheet)

  const featIds = [background.feat.id, ...(sheet.feats ?? [])].filter((id): id is string => typeof id === "string")
  for (const feature of features) {
    const chosen = sheet.featureChoices?.[feature.id]
    // Ranger's Fighting Style takes a feat or its own option, Druidic Warrior, which is no feat.
    if (feature.feat && chosen && !feature.options?.some((option) => option.id === chosen)) featIds.push(chosen)
  }
  // The feat each Ability Score Improvement / Epic Boon gave, at the levels it was gained.
  if (classParts.length === 1) {
    for (const level of featLevels(sheet, features)) {
      const taken = sheet.advancements?.find((entry) => entry.level === level && entry.feat)?.feat
      if (taken) featIds.push(taken)
    }
  } else {
    const origin = [background.feat.id, ...(sheet.feats ?? [])].filter((id): id is string => typeof id === "string")
    const originUsed = new Map<string, number>()
    for (const entry of sheet.advancements ?? []) {
      if (!entry.feat) continue
      const feat = featById.get(entry.feat)
      const isOriginPick =
        entry.level === 1 &&
        !entry.class &&
        !entry.abilities &&
        !!feat?.benefits?.some((benefit) => benefit.cantrips && benefit.spellLists) &&
        (originUsed.get(entry.feat) ?? 0) < origin.filter((id) => id === entry.feat).length
      if (isOriginPick) {
        originUsed.set(entry.feat, (originUsed.get(entry.feat) ?? 0) + 1)
        continue
      }
      featIds.push(entry.feat)
    }
  }
  // The feat a picked option gives: Lessons of the First Ones' Origin feat.
  for (const feature of features)
    for (const pick of sheet.featurePicks?.[feature.id] ?? []) if (pick.feat && feature.options?.find((option) => option.id === pick.option)?.feat) featIds.push(pick.feat)
  const feats: Feat[] = []
  for (const id of featIds) {
    const feat = featById.get(id)
    if (feat) feats.push(feat)
    else problems.push(`"${id}" is not a feat`)
  }
  return {
    parts: { class: primary.class, subclass: primary.subclass, classes: classParts, totalLevel: total, species, background, armor, features, feats },
    problems,
  }
}

/** The levels, up to the sheet's, at which a feature grants a feat kept in `advancements`. */
function featLevels(sheet: Sheet, features: readonly ClassFeatureEntry[]): number[] {
  return features.filter(grantsFeatByLevel).flatMap((feature) => feature.levels.filter((level) => level <= classLevelOf(sheet, feature.class)))
}

/** The cantrips a sheet's species gives at its level: its traits' own (Otherworldly Presence) and its chosen options' (a lineage's). */
function speciesCantripsOf(sheet: Sheet, parts: Parts): string[] {
  const given = [...parts.species.traits, ...chosenOptions(sheet, parts).species].flatMap((source) => source.spells ?? [])
  return [...new Set(given.filter((spell) => spell.cantrip && spell.level <= parts.totalLevel).map((spell) => spell.spell))]
}

/**
 * The options a sheet has taken, as plain records of their mechanics: from species traits, from class features' kept
 * choices (a following feature's being its leader's), and from the picks of a feature that takes several, one for each.
 */
function chosenOptions(sheet: Sheet, parts: Parts) {
  const species = parts.species.traits.flatMap((trait) => {
    if (!trait.choice) return []
    const taken = sheet.speciesChoices?.[trait.choice.id]
    return trait.choice.options.filter((option) => option.id === taken)
  })
  const features = parts.features.flatMap((feature) => (feature.options ?? []).filter((option) => option.id === keptChoiceOf(sheet, feature.id)))
  const picked = parts.features.flatMap((feature) => (sheet.featurePicks?.[feature.id] ?? []).flatMap((pick) => feature.options?.filter((option) => option.id === pick.option) ?? []))
  return { species, features, picked }
}

/** The standing mechanics a sheet's class features and its options give: each feature, kept option and picked option. */
const standingOf = (sheet: Sheet, parts: Parts) => {
  const chosen = chosenOptions(sheet, parts)
  return [...parts.features, ...chosen.features, ...chosen.picked]
}

/**
 * The standing conditions a sheet can judge, in the SRD data's words. A value under any other condition (raging, in
 * an aura, in Dim Light) holds only in play, so the sheet leaves it out.
 */
const JUDGED_WHILE: Record<string, (sheet: Sheet, parts: Parts) => boolean> = { "no-heavy-armor": (_, parts) => parts.armor?.category !== "heavy" }
const JUDGED_WHEN: Record<string, (sheet: Sheet, parts: Parts) => boolean> = {
  "while you aren’t wearing armor or wielding a Shield": (sheet, parts) => !parts.armor && !sheet.shield,
}

/** Whether a standing value holds on the sheet as it stands: no condition, or one the sheet can judge and that holds. */
function holdsOnSheet(value: { while?: string; appliesWhen?: string; unless?: string }, sheet: Sheet, parts: Parts): boolean {
  if (value.unless) return false
  if (value.while && !JUDGED_WHILE[value.while]?.(sheet, parts)) return false
  if (value.appliesWhen && !JUDGED_WHEN[value.appliesWhen]?.(sheet, parts)) return false
  return true
}

/** The words of every condition the sheet can judge, for a check that the data names no other on a Speed bonus. */
export const JUDGED_CONDITIONS = [...Object.keys(JUDGED_WHILE), ...Object.keys(JUDGED_WHEN)]

/**
 * Feet a sheet's features and options add to Speed while their condition holds, each with the feature or option name:
 * Fast Movement's 10 out of Heavy armor, Unarmored Movement's 10 to 30 by the Monk table out of armor and with no Shield.
 */
function speedBonusPartsOf(sheet: Sheet, parts: Parts): StatPart[] {
  return standingOf(sheet, parts).flatMap((source) => {
    const bonus = source.speedBonus
    if (!bonus || !holdsOnSheet(bonus, sheet, parts)) return []
    const clsLevel = "class" in source ? classLevelOf(sheet, source.class) : parts.totalLevel
    const feet = source.speedBonusByLevel?.filter((step) => step.level <= clsLevel).at(-1)?.feet ?? bonus.feet
    return feet !== 0 ? [{ from: source.name, value: feet }] : []
  })
}

// Speeds a class feature gives equal to the hero's Speed, which the data leaves untyped and the text says: Roving's
// "You also have a Climb Speed and a Swim Speed equal to your Speed" (Ranger, level 6).
const FEATURE_SPEEDS: Record<string, readonly ("swim" | "climb")[]> = { "ranger-roving": ["climb", "swim"] }

/** The Swim and Climb Speeds of a sheet's items (`items`) with those its features give, each its Speed. The higher counts. */
function featureSpeedsOf(parts: Parts, speed: number, items: { swim?: number; climb?: number }): { swim?: number; climb?: number } {
  const speeds = { ...items }
  for (const feature of parts.features) for (const mode of FEATURE_SPEEDS[feature.id] ?? []) speeds[mode] = Math.max(speeds[mode] ?? 0, speed)
  return speeds
}

function armorTrainingOf(sheet: Sheet, parts: Parts): ArmorTraining[] {
  const training = new Set<ArmorTraining>(parts.class.armor ?? [])
  // Added classes grant only their SRD 5.2.1 multiclass armor training, not full starting proficiencies.
  for (const part of parts.classes.slice(1)) {
    for (const kind of part.class.multiclass.armor ?? []) training.add(kind)
  }
  for (const source of standingOf(sheet, parts)) for (const kind of source.armorTraining ?? []) training.add(kind)
  return (["light", "medium", "heavy", "shields"] as const).filter((kind) => training.has(kind))
}

function weaponProficienciesOf(sheet: Sheet, parts: Parts): Class["weapons"] {
  const raw: Class["weapons"] = [
    ...parts.class.weapons,
    ...parts.classes.slice(1).flatMap((part) => part.class.multiclass.weapons ?? []),
    ...standingOf(sheet, parts).flatMap((source) => source.weaponProficiencies ?? []),
  ]
  const seen = new Set<string>()
  const out: Class["weapons"] = []
  for (const entry of raw) {
    const key = `${entry.category}:${(entry.withProperty ?? []).join(",")}`
    if (!seen.has(key)) {
      seen.add(key)
      out.push(entry)
    }
  }
  return out
}

function armorClassOf(sheet: Sheet, parts: Parts, mods: Record<AbilityId, number>): { armorClass: number; from: string; parts: StatPart[] } {
  const shieldParts: StatPart[] = sheet.shield ? [{ from: "Shield", value: 2 }] : []
  if (parts.armor) {
    const armor = parts.armor
    const dex = armor.addsDexModifier ? Math.min(mods.dex, armor.dexModifierCap ?? Number.POSITIVE_INFINITY) : 0
    const dexLabel = armor.dexModifierCap !== undefined && mods.dex > armor.dexModifierCap ? `Dexterity (max ${armor.dexModifierCap})` : "Dexterity"
    const styleParts: StatPart[] = parts.feats.flatMap((feat) => (feat.armorClassBonus?.armor.some((kind) => kind === armor.category) ? [{ from: feat.name, value: feat.armorClassBonus.bonus }] : []))
    const acParts: StatPart[] = [{ from: armor.name, value: armor.baseAc ?? 10 }, ...(armor.addsDexModifier && dex !== 0 ? [{ from: dexLabel, value: dex }] : []), ...shieldParts, ...styleParts]
    return { armorClass: sumParts(acParts), from: armor.name, parts: acParts }
  }
  const baseParts: StatPart[] = [{ from: "No armor", value: 10 }, ...(mods.dex !== 0 ? [{ from: "Dexterity", value: mods.dex }] : []), ...shieldParts]
  let best = { armorClass: sumParts(baseParts), from: "No armor", parts: baseParts }
  // SRD 5.2.1 p. 25: Multiple AC calculation features (Unarmored Defense, Draconic Resilience) never stack — pick the best single formula.
  for (const feature of parts.features) {
    const formula = feature.armorClass
    if (!formula) continue
    if (sheet.shield && formula.shield === false) continue
    const acParts: StatPart[] = [
      { from: feature.name, value: formula.base },
      ...formula.abilities.filter((ability) => mods[ability] !== 0).map((ability) => ({ from: abilityLabel(ability), value: mods[ability] })),
      ...shieldParts,
    ]
    const armorClass = sumParts(acParts)
    if (armorClass > best.armorClass) best = { armorClass, from: feature.name, parts: acParts }
  }
  for (const itemBase of itemUnarmoredAcBase(sheet)) {
    const acParts: StatPart[] = [{ from: itemBase.from, value: itemBase.base }, ...(mods.dex !== 0 ? [{ from: "Dexterity", value: mods.dex }] : []), ...shieldParts]
    const armorClass = sumParts(acParts)
    if (armorClass > best.armorClass) best = { armorClass, from: itemBase.from, parts: acParts }
  }
  return best
}

function hitPointMaximumOf(sheet: Sheet, parts: Parts, con: number): { total: number; parts: StatPart[] } {
  const hpParts: StatPart[] = []
  if (parts.classes.length === 1) {
    const level1 = parts.class.hitDie + con
    const later = parts.class.hitDie / 2 + 1 + con
    const perLaterLevel = Math.max(1, later)
    const fromLevels = Math.max(1, level1) + perLaterLevel * (parts.totalLevel - 1)
    if (level1 >= 1 && (parts.totalLevel === 1 || later >= 1)) {
      hpParts.push(
        { from: `${parts.class.name} d${parts.class.hitDie}`, value: parts.class.hitDie + (parts.class.hitDie / 2 + 1) * (parts.totalLevel - 1) },
        ...(con !== 0 ? [{ from: "Constitution", value: con * parts.totalLevel }] : [])
      )
    } else {
      hpParts.push({ from: `${parts.class.name} (Levels 1–${parts.totalLevel})`, value: fromLevels })
    }
  } else {
    // SRD 5.2.1 p. 25: Max Hit Die only at character level 1 (primary class); every subsequent level of any class uses fixed average.
    const primary = parts.classes[0]
    const unclamped =
      primary.class.hitDie + con >= 1 &&
      parts.classes.every((part, index) => (index === 0 && part.entry.level === 1) || part.class.hitDie / 2 + 1 + con >= 1)
    if (unclamped) {
      for (const [index, part] of parts.classes.entries()) {
        const avg = part.class.hitDie / 2 + 1
        const base = index === 0 ? part.class.hitDie + avg * (part.entry.level - 1) : avg * part.entry.level
        hpParts.push({ from: `${part.class.name} d${part.class.hitDie} (Level ${part.entry.level})`, value: base })
      }
      if (con !== 0) hpParts.push({ from: "Constitution", value: con * parts.totalLevel })
    } else {
      for (const [index, part] of parts.classes.entries()) {
        const perLater = Math.max(1, part.class.hitDie / 2 + 1 + con)
        const value = index === 0 ? Math.max(1, part.class.hitDie + con) + perLater * (part.entry.level - 1) : perLater * part.entry.level
        hpParts.push({ from: `${part.class.name} (Level ${part.entry.level})`, value })
      }
    }
  }
  for (const trait of parts.species.traits) {
    if (trait.hitPointMaximum) {
      const value = trait.hitPointMaximum.increase + trait.hitPointMaximum.perLevel * (parts.totalLevel - 1)
      if (value !== 0) hpParts.push({ from: trait.name, value })
    }
  }
  // A feature's rise counts from the class level it is gained: Draconic Resilience's 3 at Sorcerer level 3, and 1 more
  // at each Sorcerer level after.
  for (const feature of parts.features) {
    if (feature.hitPointMaximum) {
      const classLevel = classLevelOf(sheet, feature.class)
      const value = feature.hitPointMaximum.increase + feature.hitPointMaximum.perLevel * Math.max(0, classLevel - feature.level)
      if (value !== 0) hpParts.push({ from: feature.name, value })
    }
  }
  hpParts.push(...itemHitPointParts(sheet))
  return { total: sumParts(hpParts), parts: hpParts }
}

function sensesOf(sheet: Sheet, parts: Parts): Sense[] {
  const best = new Map<Sense["type"], number>()
  const take = (senses: readonly Sense[] | undefined) => {
    for (const sense of senses ?? []) best.set(sense.type, Math.max(best.get(sense.type) ?? 0, sense.range))
  }
  const standing = (senses: readonly (Sense & { appliesWhen?: string; unless?: string })[] | undefined) => take(senses?.filter((sense) => holdsOnSheet(sense, sheet, parts)))
  // A sense a trait gives for a time after it is used (a Dwarf's Stonecunning) is not standing.
  for (const trait of parts.species.traits) if ((trait.level ?? 1) <= parts.totalLevel && !trait.durationMinutes) standing(trait.senses)
  for (const option of chosenOptions(sheet, parts).species) standing(option.senses)
  // A class feature's, an option's (Witch Sight) and a feat's (Boon of Truesight).
  for (const source of standingOf(sheet, parts)) standing(source.senses)
  for (const feat of parts.feats) for (const benefit of feat.benefits ?? []) standing(benefit.senses)
  // A worn magic item's: Goggles of Night lengthen a Darkvision the hero has by 60 feet, or give one of 60.
  const owned = new Map(best)
  for (const sense of itemSenses(sheet)) {
    const had = owned.get(sense.type)
    best.set(sense.type, Math.max(best.get(sense.type) ?? 0, had && sense.lengthens ? had + sense.lengthens : sense.range))
  }
  return [...best].map(([type, range]) => ({ type, range }))
}

function resistancesOf(sheet: Sheet, parts: Parts): DamageTypeId[] {
  const found = new Set<DamageTypeId>()
  const options = chosenOptions(sheet, parts).species
  const take = (resistances: { damageTypes?: readonly DamageTypeId[]; while?: unknown; appliesWhen?: string } | undefined) => {
    if (!resistances || resistances.while || resistances.appliesWhen) return
    for (const type of resistances.damageTypes ?? []) found.add(type)
  }
  for (const trait of parts.species.traits) {
    if ((trait.level ?? 1) > parts.totalLevel) continue
    take(trait.resistances)
    // "Damage Resistance" of a Dragonborn: the type is the one its ancestry names.
    if (trait.name === "Damage Resistance" && trait.damageTypeFromChoice) {
      const taken = sheet.speciesChoices?.[trait.damageTypeFromChoice]
      const source = parts.species.traits.find((other) => other.choice?.id === trait.damageTypeFromChoice)
      const type = source?.choice?.options.find((option) => option.id === taken)?.damageType
      if (type) found.add(type)
    }
  }
  for (const option of options) take(option.resistances)
  for (const source of standingOf(sheet, parts)) take(source.resistances)
  for (const feat of parts.feats) for (const benefit of feat.benefits ?? []) take(benefit.resistances)
  // A worn magic item's: a Brooch of Shielding's Force, a Ring of Resistance's chosen type.
  for (const type of itemResistances(sheet)) found.add(type)
  // A kept choice of a damage type (Elemental Affinity, Fiendish Resilience), and Nature's Ward's by the land chosen.
  const held = new Set(parts.features.map((feature) => feature.id))
  for (const id of RESISTANCE_CHOICES) {
    const type = held.has(id) ? sheet.featureChoices?.[id] : undefined
    if (type && damageTypeById.get(type)) found.add(type as DamageTypeId)
  }
  const land = sheet.featureChoices?.[LAND_CHOICE]
  for (const feature of parts.features) {
    const type = feature.landResistances?.find((entry) => entry.land === land)?.damageType
    if (type) found.add(type)
  }
  return [...found].sort()
}

/** The cantrips a feature option adds, from its own spell list: a Thaumaturge's Cleric cantrip, Druidic Warrior's two Druid ones. */
export const optionCantrips = (option: FeatureOption): { count: number; spellList: string } | undefined => option.extraCantrips ?? UNTYPED_EXTRA_CANTRIPS[option.id]

/** The cantrips a sheet's chosen options add, each from its own spell list. */
function extraCantripsOf(sheet: Sheet, parts: Parts): { count: number; spellList: string }[] {
  return chosenOptions(sheet, parts).features.flatMap((option) => {
    const extra = optionCantrips(option)
    return extra ? [extra] : []
  })
}

/** How many cantrips a sheet knows by its class table(s) and its chosen options. */
export function cantripsAllowed(sheet: Sheet): number {
  const { parts } = lookup(sheet)
  if (!parts) return 0
  const fromClasses = parts.classes.reduce((sum, part) => sum + (part.class.levels[part.entry.level - 1]?.cantrips ?? 0), 0)
  return fromClasses + extraCantripsOf(sheet, parts).reduce((sum, extra) => sum + extra.count, 0)
}

/** The spells each subclass keeps always prepared up to its class level: Circle of the Land's, those of the land the sheet keeps. */
function subclassPrepared(sheet: Sheet, parts: Parts): string[] {
  const land = sheet.featureChoices?.[LAND_CHOICE]
  return parts.classes.flatMap((part) =>
    (part.subclass?.alwaysPrepared ?? []).filter((entry) => entry.level <= part.entry.level && (!entry.land || entry.land === land)).flatMap((entry) => entry.spells)
  )
}

/** Whether a spell id is a cantrip. A land's set holds one (Arid's Fire Bolt): it is known, not prepared. */
const isCantrip = (id: string) => spellById.get(id)?.level === 0

/** Every spell a feature or the subclass keeps always prepared at the sheet's level. They are not listed on the sheet. */
export function alwaysPrepared(sheet: Sheet): string[] {
  const { parts } = lookup(sheet)
  return parts ? alwaysPreparedOf(sheet, parts) : []
}

/**
 * The spells the options a sheet has picked let the hero cast with no spell slot, each with the option it comes from:
 * Armor of Shadows' Mage Armor on themselves, at will, and Gift of the Depths' Water Breathing once a Long Rest, by its
 * `uses`. Pact of the Chain's Find Familiar is one. A spell picked for a feature whose picks are cast with no slot
 * (Spell Mastery at will, Signature Spells once a rest each) is one too, counted under "<feature>:<spell>".
 */
export function pickedFreeCasts(sheet: Sheet): { spell: string; option: string; feature: string; selfOnly?: true; usableWhen?: string; uses?: FeatureOption["uses"] }[] {
  const { parts } = lookup(sheet)
  if (!parts) return []
  return parts.features.flatMap((feature) =>
    (sheet.featurePicks?.[feature.id] ?? []).flatMap((pick) => {
      if (SPELL_PICKS[feature.id]?.cast) {
        const count = feature.uses?.count
        const uses = typeof count === "number" && feature.uses ? { uses: { count, recharge: feature.uses.recharge } } : {}
        return [{ spell: pick.option, option: `${feature.id}:${pick.option}`, feature: feature.id, ...uses }]
      }
      const option = feature.options?.find((entry) => entry.id === pick.option)
      return (option?.freeCast ?? []).map((cast) => ({
        spell: cast.spell,
        option: option?.id ?? pick.option,
        feature: feature.id,
        ...(cast.selfOnly ? { selfOnly: true as const } : {}),
        ...(cast.usableWhen ? { usableWhen: cast.usableWhen } : {}),
        ...(option?.uses ? { uses: option.uses } : {}),
      }))
    })
  )
}

/** The class and subclass features a sheet has at its level, in table order. */
export function featuresOf(sheet: Sheet): ClassFeatureEntry[] {
  return lookup(sheet).parts?.features ?? []
}

/** The spells a sheet picked for a feature that keeps them always prepared: Magical Discoveries'. */
const pickedPrepared = (sheet: Sheet, parts: Parts): string[] =>
  parts.features.flatMap((feature) => (SPELL_PICKS[feature.id]?.prepared ? (sheet.featurePicks?.[feature.id] ?? []).map((pick) => pick.option) : []))

/** As `alwaysPrepared`, from parts already looked up. A cantrip among them is known, so it is in `alwaysKnownOf`. */
function alwaysPreparedOf(sheet: Sheet, parts: Parts): string[] {
  return [
    ...new Set([...parts.features.flatMap((feature) => feature.alwaysPrepared ?? []), ...subclassPrepared(sheet, parts), ...pickedPrepared(sheet, parts), ...bookOf(sheet, parts)]),
  ].filter((id) => !isCantrip(id))
}

/** The cantrips a feature or the subclass gives with its always-prepared spells: a land's, a cantrip of Magical Discoveries, and a Book of Shadows'. They are not listed on the sheet. */
function alwaysKnownOf(sheet: Sheet, parts: Parts): string[] {
  return [
    ...new Set([...parts.features.flatMap((feature) => feature.alwaysPrepared ?? []), ...subclassPrepared(sheet, parts), ...pickedPrepared(sheet, parts), ...bookOf(sheet, parts)]),
  ].filter(isCantrip)
}

/**
 * How many spells Evocation Savant adds to a spellbook by a level: two as it is gained, and one each time a new level of
 * spell slots comes after. Zero without it.
 */
export function evocationSavantSpells(cls: Class, features: readonly ClassFeatureEntry[], level: number): number {
  const savant = features.find((feature) => feature.id === EVOCATION_SAVANT)
  if (!savant) return 0
  let count = 2
  for (let at = savant.level + 1; at <= level; at++) if (highestSlotLevel(cls, at) > highestSlotLevel(cls, at - 1)) count++
  return count
}

/**
 * Exact bipartite matching: whether `spells` can be assigned one-to-one into class/extra buckets without exceeding
 * any bucket's `capacity`, where each spell can only enter a bucket whose `allows(id)` returns true.
 */
function canAssignSpells(spells: readonly string[], buckets: readonly { capacity: number; allows: (id: string) => boolean }[]): boolean {
  const slots: number[] = []
  for (let b = 0; b < buckets.length; b++) {
    for (let k = 0; k < buckets[b].capacity; k++) slots.push(b)
  }
  if (spells.length > slots.length) return false
  const owner = new Array<number>(slots.length).fill(-1)
  const augment = (spellIndex: number, visited: boolean[]): boolean => {
    const id = spells[spellIndex]
    for (let s = 0; s < slots.length; s++) {
      if (visited[s] || !buckets[slots[s]].allows(id)) continue
      visited[s] = true
      if (owner[s] === -1 || augment(owner[s], visited)) {
        owner[s] = spellIndex
        return true
      }
    }
    return false
  }
  for (let i = 0; i < spells.length; i++) {
    if (!augment(i, new Array<boolean>(slots.length).fill(false))) return false
  }
  return true
}

/**
 * Faults in a sheet's spells. A class with the Spellcasting feature knows as many cantrips as its table gives, and any
 * a chosen option adds from that option's list, and prepares as many spells as its table gives, each from its own list
 * and of a level it has slots for. A spell a feature or the subclass keeps always prepared is not listed and does not
 * count. A Wizard prepares from the spellbook, which holds six level 1 spells and two more for each level after the
 * first, and an Evoker's Evocation Savant spells beside them. A class with no Spellcasting has none of the three.
 *
 * For a multiclass hero (SRD 5.2.1 p. 25), cantrips, prepared spells, and the highest preparable spell level are
 * determined for each spellcasting class individually at that class's own level.
 */
function spellProblems(sheet: Sheet, parts: Parts): string[] {
  const problems: string[] = []
  if (parts.classes.length === 1) {
    const cls = parts.class
    const cantrips = sheet.cantrips ?? []
    const prepared = sheet.spells ?? []
    const book = sheet.spellbook ?? []
    const extras = extraCantripsOf(sheet, parts)
    const extraCount = extras.reduce((sum, extra) => sum + extra.count, 0)
    if (!cls.spellcasting) return cantrips.length || prepared.length || book.length ? [`${cls.name} has no Spellcasting at level ${sheet.level}, and the sheet lists spells`] : []
    const row = cls.levels[sheet.level - 1]
    const highest = highestSlotLevel(cls, sheet.level)
    const onList = (id: string, from: number, to: number) => onSpellList(cls.id, id, from, to)
    const cantripsAllowed = (row?.cantrips ?? 0) + extraCount
    if (cantrips.length !== cantripsAllowed) problems.push(`${cls.name} knows ${cantripsAllowed} cantrips at level ${sheet.level}, and the sheet has ${cantrips.length}`)
    for (const id of cantrips) if (!onList(id, 0, 0) && !extras.some((extra) => onSpellList(extra.spellList, id, 0, 0))) problems.push(`"${id}" is not a ${cls.name} cantrip`)
    const preparedAllowed = row?.preparedSpells ?? 0
    if (prepared.length !== preparedAllowed) problems.push(`${cls.name} prepares ${preparedAllowed} spells at level ${sheet.level}, and the sheet has ${prepared.length}`)
    // Magical Secrets lets a Bard prepare from three more lists.
    const lists = preparedLists(cls, parts.features)
    for (const id of prepared)
      if (!lists.some((list) => onSpellList(list, id, 1, highest)))
        problems.push(`"${id}" is not a ${lists.map((list) => classById.get(list)?.name ?? list).join(" or ")} spell of a level the sheet has slots for`)
    // A spell a Book of Shadows holds that the hero already has is the book's fault, named in ./pickProblems.
    const shadows = bookOf(sheet, parts)
    const always = alwaysPreparedOf(sheet, parts).filter((id) => !shadows.includes(id))
    for (const id of prepared) if (always.includes(id)) problems.push(`"${id}" is always prepared, so it is not listed among the prepared spells`)
    for (const id of cantrips) if (alwaysKnownOf(sheet, parts).includes(id) && !shadows.includes(id)) problems.push(`"${id}" is always known, so it is not listed among the cantrips`)
    for (const [name, ids] of [
      ["cantrip", cantrips],
      ["prepared spell", prepared],
      ["spellbook spell", book],
    ] as const)
      if (new Set(ids).size !== ids.length) problems.push(`a ${name} is listed twice`)
    if (cls.spellcasting.ritualFromSpellbook) {
      const savant = evocationSavantSpells(cls, parts.features, sheet.level)
      const pages = 4 + 2 * sheet.level + savant
      if (book.length !== pages) problems.push(`a ${cls.name}'s spellbook holds ${pages} spells at level ${sheet.level}, and the sheet has ${book.length}`)
      for (const id of book) if (!onList(id, 1, highest)) problems.push(`"${id}" is not a ${cls.name} spell of a level the sheet has slots for`)
      for (const id of prepared) if (!book.includes(id)) problems.push(`"${id}" is prepared and is not in the spellbook`)
      // The book is one list, so the Savant's free spells are checked as Evocation spells enough to cover them.
      const evocations = book.filter((id) => spellById.get(id)?.school === "evocation").length
      if (evocations < savant) problems.push(`Evocation Savant adds ${savant} Evocation spells to the spellbook by level ${sheet.level}, and the book has ${evocations}`)
    } else if (book.length) problems.push(`${cls.name} keeps no spellbook`)
    return problems
  }

  // Multiclass spell validation: each spellcasting class prepares and learns cantrips at its own class level.
  const castingParts = parts.classes.filter((part) => !!part.class.spellcasting)
  const book = sheet.spellbook ?? []
  const extras = extraCantripsOf(sheet, parts)
  const extraCount = extras.reduce((sum, extra) => sum + extra.count, 0)
  const flatCantrips = sheet.cantrips ?? []
  const flatPrepared = sheet.spells ?? []
  const perClassCantrips = castingParts.some((part) => part.entry.cantrips !== undefined)
  const perClassPrepared = castingParts.some((part) => part.entry.spells !== undefined)

  if (!castingParts.length) {
    const anyListed = flatCantrips.length || flatPrepared.length || book.length || parts.classes.some((part) => part.entry.cantrips?.length || part.entry.spells?.length)
    return anyListed ? ["no class on the sheet has Spellcasting, and the sheet lists spells"] : []
  }

  const shadows = bookOf(sheet, parts)
  const always = alwaysPreparedOf(sheet, parts).filter((id) => !shadows.includes(id))
  const alwaysKnown = alwaysKnownOf(sheet, parts).filter((id) => !shadows.includes(id))

  // Validate Wizard spellbook at Wizard class level.
  const bookPart = castingParts.find((part) => part.class.spellcasting?.ritualFromSpellbook)
  if (bookPart) {
    const wizardLevel = bookPart.entry.level
    const highest = highestSlotLevel(bookPart.class, wizardLevel)
    const savant = evocationSavantSpells(bookPart.class, bookPart.features, wizardLevel)
    const pages = 4 + 2 * wizardLevel + savant
    if (new Set(book).size !== book.length) problems.push("a spellbook spell is listed twice")
    if (book.length !== pages) problems.push(`a ${bookPart.class.name}'s spellbook holds ${pages} spells at level ${wizardLevel}, and the sheet has ${book.length}`)
    for (const id of book) if (!onSpellList(bookPart.class.id, id, 1, highest)) problems.push(`"${id}" is not a ${bookPart.class.name} spell of a level the sheet has slots for`)
    const evocations = book.filter((id) => spellById.get(id)?.school === "evocation").length
    if (evocations < savant) problems.push(`Evocation Savant adds ${savant} Evocation spells to the spellbook by level ${wizardLevel}, and the book has ${evocations}`)
  } else if (book.length) {
    problems.push("no class on the sheet keeps a spellbook")
  }

  // Cantrips validation (per-class if entries specify cantrips, otherwise flat with exact bucket matching).
  if (perClassCantrips) {
    const extraByClass = new Map<string, { count: number; spellList: string }[]>()
    for (const part of castingParts) {
      const partExtras = part.features
        .flatMap((feature) => (feature.options ?? []).filter((option) => option.id === keptChoiceOf(sheet, feature.id)))
        .flatMap((option) => {
          const extra = optionCantrips(option)
          return extra ? [extra] : []
        })
      extraByClass.set(part.class.id, partExtras)
      const list = part.entry.cantrips ?? []
      const allowed = (part.class.levels[part.entry.level - 1]?.cantrips ?? 0) + partExtras.reduce((sum, extra) => sum + extra.count, 0)
      if (list.length !== allowed) problems.push(`${part.class.name} knows ${allowed} cantrips at level ${part.entry.level}, and the sheet has ${list.length}`)
      if (new Set(list).size !== list.length) problems.push(`a ${part.class.name} cantrip is listed twice`)
      for (const id of list) {
        if (!onSpellList(part.class.id, id, 0, 0) && !partExtras.some((extra) => onSpellList(extra.spellList, id, 0, 0))) {
          problems.push(`"${id}" is not a ${part.class.name} cantrip`)
        }
        if (alwaysKnown.includes(id)) problems.push(`"${id}" is always known, so it is not listed among the cantrips`)
      }
    }
  } else {
    const cantripsTotal = castingParts.reduce((sum, part) => sum + (part.class.levels[part.entry.level - 1]?.cantrips ?? 0), 0) + extraCount
    if (flatCantrips.length !== cantripsTotal) problems.push(`the sheet's classes know ${cantripsTotal} cantrips in all, and the sheet has ${flatCantrips.length}`)
    if (new Set(flatCantrips).size !== flatCantrips.length) problems.push("a cantrip is listed twice")
    const cantripBuckets = [
      ...castingParts.map((part) => ({
        capacity: part.class.levels[part.entry.level - 1]?.cantrips ?? 0,
        allows: (id: string) => onSpellList(part.class.id, id, 0, 0),
      })),
      ...extras.map((extra) => ({ capacity: extra.count, allows: (id: string) => onSpellList(extra.spellList, id, 0, 0) })),
    ]
    for (const id of flatCantrips) {
      if (!cantripBuckets.some((bucket) => bucket.allows(id))) problems.push(`"${id}" is not a cantrip of any class on the sheet`)
      if (alwaysKnown.includes(id)) problems.push(`"${id}" is always known, so it is not listed among the cantrips`)
    }
    if (flatCantrips.length === cantripsTotal && !canAssignSpells(flatCantrips, cantripBuckets)) {
      problems.push("the sheet's cantrips do not fit each class's cantrip count and spell list")
    }
  }

  // Prepared spells validation (per-class if entries specify spells, otherwise flat with exact bucket matching).
  if (perClassPrepared) {
    for (const part of castingParts) {
      const list = part.entry.spells ?? []
      const allowed = part.class.levels[part.entry.level - 1]?.preparedSpells ?? 0
      const highest = highestSlotLevel(part.class, part.entry.level)
      const lists = preparedLists(part.class, part.features)
      if (list.length !== allowed) problems.push(`${part.class.name} prepares ${allowed} spells at level ${part.entry.level}, and the sheet has ${list.length}`)
      if (new Set(list).size !== list.length) problems.push(`a ${part.class.name} prepared spell is listed twice`)
      for (const id of list) {
        if (!lists.some((spellList) => onSpellList(spellList, id, 1, highest))) {
          problems.push(`"${id}" is not a ${part.class.name} spell of a level ${part.class.name} ${part.entry.level} can prepare`)
        }
        if (always.includes(id)) problems.push(`"${id}" is always prepared, so it is not listed among the prepared spells`)
        if (part.class.spellcasting?.ritualFromSpellbook && !book.includes(id)) problems.push(`"${id}" is prepared and is not in the spellbook`)
      }
    }
  } else {
    const preparedTotal = castingParts.reduce((sum, part) => sum + (part.class.levels[part.entry.level - 1]?.preparedSpells ?? 0), 0)
    if (flatPrepared.length !== preparedTotal) problems.push(`the sheet's classes prepare ${preparedTotal} spells in all, and the sheet has ${flatPrepared.length}`)
    if (new Set(flatPrepared).size !== flatPrepared.length) problems.push("a prepared spell is listed twice")
    const preparedBuckets = castingParts.map((part) => {
      const highest = highestSlotLevel(part.class, part.entry.level)
      const lists = preparedLists(part.class, part.features)
      const needsBook = !!part.class.spellcasting?.ritualFromSpellbook
      return {
        capacity: part.class.levels[part.entry.level - 1]?.preparedSpells ?? 0,
        allows: (id: string) => lists.some((spellList) => onSpellList(spellList, id, 1, highest)) && (!needsBook || book.includes(id)),
      }
    })
    for (const id of flatPrepared) {
      const onAnyList = castingParts.some((part) => preparedLists(part.class, part.features).some((spellList) => onSpellList(spellList, id, 1, highestSlotLevel(part.class, part.entry.level))))
      if (!onAnyList) {
        problems.push(`"${id}" is not a spell any class on the sheet can prepare at its class level`)
      } else if (castingParts.length === 1 && bookPart && !book.includes(id)) {
        problems.push(`"${id}" is prepared and is not in the spellbook`)
      }
      if (always.includes(id)) problems.push(`"${id}" is always prepared, so it is not listed among the prepared spells`)
    }
    if (flatPrepared.length === preparedTotal && !canAssignSpells(flatPrepared, preparedBuckets)) {
      problems.push("the sheet's prepared spells do not fit each class's prepared count, spell list, and max spell level")
    }
  }

  return problems
}

/** Whether weapon training covers a weapon: its category, and any property the training is limited to. */
export function trainedWith(training: Class["weapons"], weapon: { category: string; properties?: readonly string[] }): boolean {
  return training.some((entry) => entry.category === weapon.category && (!entry.withProperty || entry.withProperty.some((property) => (weapon.properties ?? []).includes(property))))
}

/** The skill proficiencies a sheet has: the background's, the species' own, the class's, any others, and those a level's choice gave. */
function proficientSkills(sheet: Sheet, parts: Parts): Set<SkillId> {
  return new Set<SkillId>([
    ...parts.background.skills,
    ...grantedSkills(parts.species),
    ...sheet.classSkills,
    ...(sheet.otherSkills ?? []),
    ...(sheet.advancements ?? []).flatMap((entry) => entry.skills ?? []),
  ])
}

/** The Expertise a sheet's features give: one entry for each skill, with the skills it must come from where a feature limits them. */
export function expertiseSlots(features: readonly ClassFeatureEntry[], levelOrSheet: number | Sheet): { feature: ClassFeatureEntry; from?: readonly SkillId[] }[] {
  return features.flatMap((feature) => {
    const level = typeof levelOrSheet === "number" ? levelOrSheet : classLevelOf(levelOrSheet, feature.class)
    return feature.expertise ? Array.from({ length: feature.expertise.count * feature.levels.filter((at) => at <= level).length }, () => ({ feature, from: feature.expertise?.from })) : []
  })
}

/** Whether a sheet qualifies for a feat at a level, with its scores as they stood then. The fault in words, or nothing. */
export function featPrerequisiteProblem(feat: Feat, level: number, scores: Record<AbilityId, number>, features: readonly ClassFeatureEntry[], spellcasting: boolean): string | undefined {
  const need = feat.prerequisite
  if (!need) return undefined
  if (need.level && level < need.level) return `${feat.name} needs level ${need.level}, and it was taken at level ${level}`
  if (need.abilityMinimum && !need.abilityMinimum.abilities.some((ability) => scores[ability] >= need.abilityMinimum!.minimum))
    return `${feat.name} needs ${need.abilityMinimum.abilities.join(" or ")} of ${need.abilityMinimum.minimum} or more`
  for (const kind of need.features ?? []) {
    const has = kind === "spellcasting" ? spellcasting : features.some((feature) => feature.id.endsWith(`-${kind}`) && feature.level <= level)
    if (!has) return `${feat.name} needs the ${kind === "spellcasting" ? "Spellcasting" : "Fighting Style"} feature`
  }
  return undefined
}

/** Whether ability raises fit a feat's increase: one of its ways to spend it, on abilities it allows. The fault in words, or nothing. */
export function raiseProblem(feat: Feat, abilities: Partial<Record<AbilityId, number>>): string | undefined {
  const increase = feat.abilityScoreIncrease
  const raises = Object.entries(abilities) as [AbilityId, number][]
  if (!increase) return raises.length ? `${feat.name} raises no ability scores` : undefined
  if (!raises.length) return `${feat.name} raises ability scores, and none are named`
  const off = raises.find(([ability]) => increase.from !== "any" && !increase.from.includes(ability))
  if (off) return `${feat.name} cannot raise ${off[0]}`
  const amounts = raises.map(([, amount]) => amount).sort()
  const fits = increase.choices.some((choice) => choice.count === amounts.length && amounts.every((amount) => amount === choice.amount))
  return fits ? undefined : `${feat.name} raises ${increase.choices.map((choice) => `${choice.count === 1 ? "one score" : `${choice.count} scores`} by ${choice.amount}`).join(" or ")}`
}

/** Faults in a feat's spell picks (Magic Initiate): a list it offers, an ability, its cantrips and its spell from that list. */
function featPickProblems(feat: Feat, entry: Advancement, lists?: readonly string[]): string[] {
  const picks = feat.benefits?.find((benefit) => benefit.cantrips && benefit.spellLists)
  const spellLevel = feat.benefits?.find((benefit) => benefit.spellLevel)?.spellLevel
  const named = entry.spellList || entry.spellAbility || entry.cantrips || entry.spell
  if (!picks) return named ? [`${feat.name} takes no spell picks`] : []
  const problems: string[] = []
  const allowed = lists ?? picks.spellLists ?? []
  if (!entry.spellList || !allowed.includes(entry.spellList)) problems.push(`${feat.name} picks its spells from the ${allowed.join(", ")} list, and the sheet names ${entry.spellList ?? "none"}`)
  if (!entry.spellAbility || !picks.spellcastingAbility?.includes(entry.spellAbility))
    problems.push(`${feat.name} casts with ${picks.spellcastingAbility?.join(", ")}, and the sheet names ${entry.spellAbility ?? "none"}`)
  const cantrips = entry.cantrips ?? []
  if (cantrips.length !== picks.cantrips || new Set(cantrips).size !== cantrips.length) problems.push(`${feat.name} learns ${picks.cantrips} cantrips, and the sheet has ${cantrips.length}`)
  if (entry.spellList) {
    for (const id of cantrips) if (!onSpellList(entry.spellList, id, 0, 0)) problems.push(`"${id}" is not a cantrip of the ${entry.spellList} list`)
    if (!entry.spell || !onSpellList(entry.spellList, entry.spell, spellLevel ?? 1, spellLevel ?? 1))
      problems.push(`${feat.name} takes one level ${spellLevel ?? 1} spell of the ${entry.spellList} list, and the sheet has ${entry.spell ?? "none"}`)
  }
  return problems
}

/**
 * Faults in the choices of each level kept in `advancements`: a feat for each Ability Score Improvement gained, one the
 * hero qualified for when it was taken, with raises its typed increase allows and no score raised past its maximum;
 * the skills a feature gives (College of Lore's three); and a feat's spell picks (Magic Initiate). The stored scores
 * hold the raises, so the scores before them are the stored ones less every raise, and each raise is walked in level
 * order from there.
 */
function advancementProblems(sheet: Sheet, parts: Parts): string[] {
  const problems: string[] = []
  const entries = [...(sheet.advancements ?? [])].sort((a, b) => a.level - b.level)
  const multiclass = parts.classes.length > 1
  const grants = parts.classes.flatMap((part) =>
    part.features.filter(grantsFeatByLevel).flatMap((feature) => feature.levels.filter((level) => level <= part.entry.level).map((level) => ({ level, feature, classId: part.class.id })))
  )
  const skillGrants = parts.classes.flatMap((part) =>
    part.features.flatMap((feature) => (feature.skillProficiencies ? feature.levels.filter((level) => level <= part.entry.level).map((level) => ({ level, feature, classId: part.class.id })) : []))
  )
  // Added classes' SRD 5.2.1 multiclass skill/tool grants (Bard: 1 skill + 1 instrument, Ranger: 1 skill, Rogue: 1 skill).
  const multiclassSkillGrants = parts.classes
    .slice(1)
    .flatMap((part) => (part.class.multiclass.skills ? [{ class: part.class, skills: part.class.multiclass.skills }] : []))
  const multiclassToolChoices = parts.classes
    .slice(1)
    .flatMap((part) =>
      (part.class.multiclass.tools ?? []).flatMap((grant) => ("choose" in grant ? [{ class: part.class, choose: grant.choose, from: grant.from }] : []))
    )

  for (const entry of entries) if (entry.level > parts.totalLevel) problems.push(`a choice of level ${entry.level} is on a level ${parts.totalLevel} sheet`)

  const origin = [parts.background.feat.id, ...(sheet.feats ?? [])].filter((id): id is string => !!id)
  const isOriginPickEntry = (entry: Advancement, used: Map<string, number>) => {
    if (!entry.feat) return false
    const feat = featById.get(entry.feat)
    return (
      !grants.some((grant) => !multiclass && grant.level === entry.level) &&
      entry.level === 1 &&
      !entry.class &&
      !entry.abilities &&
      !!feat?.benefits?.some((benefit) => benefit.cantrips && benefit.spellLists) &&
      (used.get(entry.feat) ?? 0) < origin.filter((id) => id === entry.feat).length
    )
  }

  if (!multiclass) {
    for (const { level, feature } of grants) {
      const named = entries.filter((entry) => entry.level === level && entry.feat).length
      if (named !== 1) problems.push(`${feature.name} gives one feat at level ${level}, and the sheet names ${named}`)
    }
  } else {
    const used = new Map<string, number>()
    const featEntries = entries.filter((entry) => {
      if (!entry.feat) return false
      if (isOriginPickEntry(entry, used)) {
        used.set(entry.feat, (used.get(entry.feat) ?? 0) + 1)
        return false
      }
      return true
    })
    if (featEntries.length !== grants.length) {
      problems.push(`the sheet's classes grant ${grants.length} ${grants.length === 1 ? "feat" : "feats"}, and the sheet names ${featEntries.length}`)
    }
  }

  const proficient = new Set<SkillId>([...parts.background.skills, ...grantedSkills(parts.species), ...sheet.classSkills, ...(sheet.otherSkills ?? [])])
  const usedSkillEntries = new Set<Advancement>()
  for (const { level, feature, classId } of skillGrants) {
    const wanted = feature.skillProficiencies?.count ?? 0
    const matched = entries.find((entry) => !usedSkillEntries.has(entry) && entry.skills && (!multiclass ? entry.level === level : !entry.class || entry.class === classId))
    if (matched) usedSkillEntries.add(matched)
    const skills = matched?.skills ?? []
    if (skills.length !== wanted) problems.push(`${feature.name} gives ${wanted} skill proficiencies at level ${level}, and the sheet has ${skills.length}`)
    for (const skill of skills) {
      if (feature.skillProficiencies?.from && !feature.skillProficiencies.from.includes(skill)) problems.push(`${skill} is not one of ${feature.name}'s skills`)
      if (proficient.has(skill)) problems.push(`${skill} is already a proficiency, so ${feature.name} cannot give it`)
      proficient.add(skill)
    }
  }
  for (const grant of multiclassSkillGrants) {
    const matched = entries.find((entry) => !usedSkillEntries.has(entry) && !entry.feat && entry.skills && (!entry.class || entry.class === grant.class.id))
    if (!matched?.skills) continue
    usedSkillEntries.add(matched)
    if (matched.skills.length !== grant.skills.count) {
      problems.push(`multiclassing into ${grant.class.name} gives ${grant.skills.count} skill proficiency, and the sheet has ${matched.skills.length}`)
    }
    for (const skill of matched.skills) {
      if (grant.skills.from && !grant.skills.from.includes(skill)) problems.push(`${skill} is not one of ${grant.class.name}'s skills`)
      if (proficient.has(skill)) problems.push(`${skill} is already a proficiency, so ${grant.class.name} cannot give it`)
      proficient.add(skill)
    }
  }
  // A feat that gives skill or tool proficiencies (Skilled), taken at a level: its picks are kept on its entry.
  const knownTools = new Set<string>(toolProficienciesOf({ ...sheet, advancements: undefined }))
  const usedToolEntries = new Set<Advancement>()
  const isFeatGrantEntry = (entry: Advancement) => (multiclass ? !!entry.feat && !(entry.level === 1 && !entry.class && !entry.abilities) : grants.some((grant) => grant.level === entry.level))
  for (const entry of entries) {
    const choice = entry.feat ? featById.get(entry.feat)?.proficiencyChoice : undefined
    if (!choice || !isFeatGrantEntry(entry)) continue
    usedSkillEntries.add(entry)
    usedToolEntries.add(entry)
    const skills = entry.skills ?? []
    const tools = entry.tools ?? []
    if (skills.length + tools.length !== choice.count)
      problems.push(`${featById.get(entry.feat ?? "")?.name} gives ${choice.count} ${tools.length ? "skill or tool" : "skill"} proficiencies at level ${entry.level}, and the sheet has ${skills.length + tools.length}`)
    for (const skill of skills) {
      if (proficient.has(skill)) problems.push(`${skill} is already a proficiency, so ${featById.get(entry.feat ?? "")?.name} cannot give it`)
      proficient.add(skill)
    }
    for (const tool of tools) {
      if (!isToolId(tool)) problems.push(`"${tool}" is not an SRD tool proficiency`)
      else if (knownTools.has(tool)) problems.push(`${tool} is already a tool proficiency, so ${featById.get(entry.feat ?? "")?.name} cannot give it`)
      else knownTools.add(tool)
    }
  }
  for (const grant of multiclassToolChoices) {
    const matched = entries.find((entry) => !usedToolEntries.has(entry) && !entry.feat && entry.tools && (!entry.class || entry.class === grant.class.id))
    if (!matched?.tools) continue
    usedToolEntries.add(matched)
    if (matched.tools.length !== grant.choose) {
      problems.push(`multiclassing into ${grant.class.name} gives ${grant.choose} tool proficiency, and the sheet has ${matched.tools.length}`)
    }
    for (const tool of matched.tools) {
      if (!isToolId(tool)) problems.push(`"${tool}" is not an SRD tool proficiency`)
      else knownTools.add(tool)
    }
  }
  for (const entry of entries) {
    const byFeat = !!entry.feat && !!featById.get(entry.feat)?.proficiencyChoice && isFeatGrantEntry(entry)
    if (entry.skills && !byFeat && !usedSkillEntries.has(entry)) problems.push(`no feature of level ${entry.level} gives skill proficiencies`)
    if (entry.tools && !byFeat && !usedToolEntries.has(entry)) problems.push(`no feature of level ${entry.level} gives tool proficiencies`)
  }

  // The scores before any raise, then each raise in level order.
  const scores = { ...sheet.abilityScores }
  for (const entry of entries) for (const [ability, amount] of Object.entries(entry.abilities ?? {}) as [AbilityId, number][]) scores[ability] -= amount
  const carried = new Map<string, number>()
  const listsTaken = new Map<string, string[]>()
  const spellcasting = parts.classes.some((part) => !!part.class.spellcasting)
  const originUsed = new Map<string, number>()
  for (const entry of entries) {
    if (!entry.feat) {
      if (entry.abilities) problems.push(`the ability raises of level ${entry.level} name no feat`)
      if (entry.spellList || entry.spellAbility || entry.cantrips || entry.spell) problems.push(`the spell picks of level ${entry.level} name no feat`)
      continue
    }
    const feat = featById.get(entry.feat)
    if (!feat) {
      problems.push(`"${entry.feat}" is not a feat`)
      continue
    }
    const isGrant = multiclass ? !isOriginPickEntry(entry, originUsed) : !!grants.find((each) => each.level === entry.level)
    if (multiclass && !isGrant) originUsed.set(entry.feat, (originUsed.get(entry.feat) ?? 0) + 1)
    let lists: readonly string[] | undefined
    if (isGrant) {
      const before = featPrerequisiteProblem(feat, entry.level, scores, parts.features, spellcasting)
      if (before) problems.push(before)
      const raise = raiseProblem(feat, entry.abilities ?? {})
      if (raise) problems.push(`${raise}, at level ${entry.level}`)
    } else {
      // Picks for a feat the hero holds from its origin. A background that names the list sets it, when the feat is held once.
      const held = origin.filter((id) => id === feat.id).length
      const count = (carried.get(feat.id) ?? 0) + 1
      carried.set(feat.id, count)
      if (count > held) problems.push(`the sheet keeps picks for ${feat.name} at level ${entry.level}, and the hero has no ${feat.name} to keep them for`)
      if (parts.background.feat.id === feat.id && parts.background.feat.spellList && held === 1) lists = [parts.background.feat.spellList]
      if (entry.abilities) problems.push(`${feat.name}, held from the hero's origin, raises no ability scores`)
      if (!feat.benefits?.some((benefit) => benefit.cantrips && benefit.spellLists)) problems.push(`${feat.name} takes no picks to keep`)
    }
    problems.push(...featPickProblems(feat, entry, lists))
    if (entry.spellList) {
      const taken = listsTaken.get(feat.id) ?? []
      if (taken.includes(entry.spellList) && feat.repeatable?.differentSpellList) problems.push(`${feat.name} is taken twice with the ${entry.spellList} list`)
      listsTaken.set(feat.id, [...taken, entry.spellList])
    }
    const maximum = feat.abilityScoreIncrease?.maximum ?? 20
    for (const [ability, amount] of Object.entries(entry.abilities ?? {}) as [AbilityId, number][]) {
      scores[ability] += amount
      if (scores[ability] > maximum) problems.push(`${feat.name} at level ${entry.level} raises ${ability} to ${scores[ability]}, past its maximum of ${maximum}`)
    }
  }
  // A feat that is not repeatable is held once.
  const seen = new Set<string>()
  for (const feat of parts.feats) {
    if (seen.has(feat.id) && !feat.repeatable) problems.push(`${feat.name} is taken twice, and it is not repeatable`)
    seen.add(feat.id)
  }
  return problems
}

/** A Rogue's Thieves' Cant gives that language and one more, by its text. The SRD data names it and does not type it. */
const THIEVES_CANT = "rogue-thieves-cant"

/**
 * Faults in the origin choices a sheet names: a size its species does not offer, a species spell ability no trait
 * lets it pick, and languages that are not two from the Standard Languages table, with a Rogue's one more from
 * either. Common is known by every hero and Thieves' Cant by every Rogue, so neither is listed. Each is checked only
 * when the sheet names it.
 */
function originProblems(sheet: Sheet, parts: Parts): string[] {
  const problems: string[] = []
  const species = parts.species
  if (sheet.size && !species.sizes.some((entry) => entry.size === sheet.size)) problems.push(`a ${species.name} is not ${sheet.size}`)
  if (sheet.speciesSpellAbility && !species.traits.some((trait) => trait.spellcastingAbility?.includes(sheet.speciesSpellAbility as AbilityId)))
    problems.push(`no ${species.name} trait casts its spells with ${sheet.speciesSpellAbility}`)
  if (sheet.languages) {
    const known = ["common", ...(parts.features.some((feature) => feature.id === THIEVES_CANT) ? ["thieves-cant"] : [])]
    const extra = known.length - 1
    const wanted = 2 + extra
    const named = sheet.languages
    if (named.length !== wanted) problems.push(`the hero chooses ${wanted} languages beside ${known.map((id) => languageById.get(id)?.name ?? id).join(" and ")}, and the sheet has ${named.length}`)
    if (new Set(named).size !== named.length) problems.push("a language is listed twice")
    for (const id of named) {
      if (!languageById.get(id)) problems.push(`"${id}" is not a language`)
      else if (known.includes(id)) problems.push(`${languageById.get(id)?.name} is already known, so it is not chosen`)
    }
    const standard = named.filter((id) => languageById.get(id)?.rarity === "standard" && !known.includes(id)).length
    if (standard < 2) problems.push(`two of the hero's languages come from the Standard Languages table, and the sheet has ${standard}`)
  }
  return problems
}

/**
 * Faults in a Book of Shadows' spells: three cantrips and two level 1 spells with the Ritual tag, five in all, each
 * once, from any class's list, and none the hero already has by another way: the sheet's cantrips and prepared spells,
 * the species', those a feature, the subclass or a feat gives.
 */
function bookProblems(sheet: Sheet, parts: Parts, spells: readonly string[]): string[] {
  const problems: string[] = []
  const from = bookOfShadowsOptions()
  const levelOf = (id: string) => from.find((option) => option.id === id)?.level
  const cantrips = spells.filter((id) => levelOf(id) === 0).length
  const rituals = spells.filter((id) => levelOf(id) === 1).length
  for (const id of spells)
    if (levelOf(id) === undefined) problems.push(`${spellById.get(id)?.name ?? `"${id}"`} is neither a cantrip nor a level 1 Ritual spell, so the Book of Shadows cannot hold it`)
  if (new Set(spells).size !== spells.length) problems.push("the Book of Shadows holds a spell twice")
  if (cantrips !== BOOK_OF_SHADOWS.cantrips || rituals !== BOOK_OF_SHADOWS.rituals || spells.length !== BOOK_OF_SHADOWS.cantrips + BOOK_OF_SHADOWS.rituals)
    problems.push(`the Book of Shadows holds ${BOOK_OF_SHADOWS.cantrips} cantrips and ${BOOK_OF_SHADOWS.rituals} level 1 Ritual spells, and the pick has ${cantrips} and ${rituals}`)
  const feats = (sheet.advancements ?? []).flatMap((entry) => [...(entry.cantrips ?? []), ...(entry.spell ? [entry.spell] : [])])
  const held = new Set([
    ...sheetCantripsOf(sheet),
    ...sheetSpellsOf(sheet),
    ...speciesCantripsOf(sheet, parts),
    ...parts.features.flatMap((feature) => feature.alwaysPrepared ?? []),
    ...subclassPrepared(sheet, parts),
    ...pickedPrepared(sheet, parts),
    ...feats,
  ])
  for (const id of spells) if (held.has(id)) problems.push(`the hero already has ${spellById.get(id)?.name ?? id}, so the Book of Shadows cannot hold it`)
  return problems
}

/**
 * Faults in the options picked for features that take several (`featurePicks`): as many as the feature takes at the
 * level, each an option of the feature whose prerequisite the hero meets (the class level, another option picked, a
 * cantrip of the kind it names, which the pick keeps and the hero knows), none taken twice unless it is repeatable and
 * then with another cantrip or feat each time, and a feat an option gives of its category (Lessons of the First Ones'
 * Origin feat). A feature the hero lacks, or one that takes no picks, has none.
 */
function pickProblems(sheet: Sheet, parts: Parts): string[] {
  const problems: string[] = []
  for (const [featureId, picks] of Object.entries(sheet.featurePicks ?? {})) {
    const feature = parts.features.find((entry) => entry.id === featureId)
    if (!feature) problems.push(`"${featureId}" is not a ${parts.class.name} feature at level ${sheet.level}`)
    else if (!takesPicks(feature)) problems.push(`${feature.name} takes no picks`)
    else if (!picks.length) problems.push(`${feature.name} lists no picks`)
  }
  for (const feature of parts.features.filter(takesPicks)) {
    const featureCls = classById.get(feature.class) ?? parts.class
    const featureLevel = classLevelOf(sheet, feature.class)
    const picks = sheet.featurePicks?.[feature.id] ?? []
    const wanted = picksAt(featureCls, featureLevel, feature)
    if (picks.length !== wanted) problems.push(`${feature.name} takes ${wanted} options at level ${featureLevel}, and the sheet has ${picks.length}`)
    const taken = new Set(picks.map((pick) => pick.option))
    // Picks of spells (Mystic Arcanum) are each a spell of the feature's lists, taken once, that fill its slots.
    const slots = spellPickSlots(feature, featureLevel)
    if (slots) {
      const from = pickOptions(feature, featureLevel, sheet)
      const levels = picks.flatMap((pick) => from.find((option) => option.id === pick.option)?.level ?? [])
      for (const pick of picks) if (!from.some((option) => option.id === pick.option)) problems.push(`"${pick.option}" is not a spell ${feature.name} may take at level ${featureLevel}`)
      if (taken.size < picks.length) problems.push(`${feature.name} takes a spell twice`)
      if (levels.length === picks.length && picks.length === slots.length && !fillsSpellSlots(slots, levels))
        problems.push(`${feature.name} takes spells of levels ${slots.map((slot) => (slot.length > 1 ? `0 to ${Math.max(...slot)}` : slot[0])).join(", ")} at level ${featureLevel}`)
      for (const pick of picks) if (pick.cantrip || pick.feat || pick.spells) problems.push(`${feature.name} takes a spell, and the pick names a cantrip, feat or spells beside it`)
      continue
    }
    // Picks of options from elsewhere (Wild Shape's Beast forms) are each one of those, taken once.
    if (!feature.options) {
      const from = pickOptions(feature, featureLevel)
      for (const pick of picks) if (!from.some((option) => option.id === pick.option)) problems.push(`"${pick.option}" is not a form ${feature.name} may know at level ${featureLevel}`)
      if (taken.size < picks.length) problems.push(`${feature.name} knows a form twice`)
      continue
    }
    const seen = new Map<string, string[]>()
    const knownCantrips = sheetCantripsOf(sheet)
    for (const pick of picks) {
      const option = feature.options?.find((entry) => entry.id === pick.option)
      if (!option) {
        problems.push(`"${pick.option}" is not an option of ${feature.name}`)
        continue
      }
      const need = option.prerequisite
      if (need?.level && featureLevel < need.level) problems.push(`${option.name} needs level ${need.level}, and the sheet is level ${featureLevel}`)
      if (need?.invocation && !taken.has(need.invocation))
        problems.push(`${option.name} needs ${feature.options?.find((entry) => entry.id === need.invocation)?.name ?? need.invocation}, and the sheet has not picked it`)
      const cantrip = cantripNeed(option)
      if (cantrip && !pick.cantrip) problems.push(`${option.name} works with one of the hero's cantrips, and the pick names none`)
      if (!cantrip && pick.cantrip) problems.push(`${option.name} takes no cantrip`)
      if (cantrip && pick.cantrip) {
        if (!knownCantrips.includes(pick.cantrip)) problems.push(`${option.name} works with ${spellById.get(pick.cantrip)?.name ?? pick.cantrip}, which the hero does not know`)
        else if (!cantripFits(cantrip, pick.cantrip)) problems.push(`${spellById.get(pick.cantrip)?.name ?? pick.cantrip} does not meet ${option.name}'s prerequisite: ${need?.text}`)
      }
      const grant = option.feat
      if (grant && !pick.feat) problems.push(`${option.name} gives a feat, and the pick names none`)
      if (!grant && pick.feat) problems.push(`${option.name} gives no feat`)
      if (grant && pick.feat) {
        const feat = featById.get(pick.feat)
        if (!feat || feat.category !== grant.category) problems.push(`${option.name} gives ${grant.category ?? "a"} feat, and "${pick.feat}" is not one`)
        else if (!featOfferable(feat, grant.category)) problems.push(`${feat.name} asks for picks that have no home when ${option.name} gives it`)
      }
      if (option.id === PACT_OF_THE_TOME) problems.push(...bookProblems(sheet, parts, pick.spells ?? []))
      else if (pick.spells) problems.push(`${option.name} takes no spells`)
      const again = seen.get(option.id)
      const mark = pick.cantrip ?? pick.feat ?? ""
      if (again && !option.repeatable) problems.push(`${option.name} is picked twice, and it is not repeatable`)
      else if (again?.includes(mark)) problems.push(`${option.name} is picked twice with the same ${pick.feat ? "feat" : "cantrip"}`)
      seen.set(option.id, [...(again ?? []), mark])
    }
  }
  return problems
}

/**
 * Faults in a sheet's choices, at any level: an id the SRD data lacks, a skill outside the class's list, armor the class
 * is not trained in, a subclass missing from the level the class grants one or present before it, Expertise in more or
 * fewer skills than the features give or off a feature's list, a feature's choice left out, a feat or ability raise a
 * level does not allow, spells against the class table, and a size, species spell ability or languages the origin does
 * not allow. Pure and cheap, so any host can run it as a sheet loads or saves.
 */
export function sheetProblems(sheet: Sheet): string[] {
  const { parts, problems } = lookup(sheet)
  if (!parts) return problems
  const { class: cls, background } = parts

  for (const part of parts.classes) {
    const subclassLevel = subclassLevelOf(part.class)
    if (part.entry.level >= subclassLevel && !part.entry.subclass) problems.push(`${part.class.name} chooses a subclass at level ${subclassLevel}, and the sheet has none`)
    if (part.entry.subclass && part.entry.level < subclassLevel) problems.push(`${part.class.name} chooses a subclass at level ${subclassLevel}, and the sheet is level ${part.entry.level}`)
  }

  const wanted = cls.skills.count
  if (sheet.classSkills.length !== wanted) problems.push(`${cls.name} chooses ${wanted} skills, and the sheet has ${sheet.classSkills.length}`)
  if (new Set(sheet.classSkills).size !== sheet.classSkills.length) problems.push("a class skill is listed twice")
  for (const skill of sheet.classSkills) {
    if (cls.skills.from && !cls.skills.from.includes(skill)) problems.push(`${skill} is not on the ${cls.name} skill list`)
    if (background.skills.includes(skill)) problems.push(`${skill} already comes from the ${background.name} background`)
  }

  // Expertise: as many skills as the features give, each one the hero is proficient in. A feature with its own list
  // (a Wizard's Scholar) takes one of those, matched first since the others take any.
  const proficient = proficientSkills(sheet, parts)
  const expertise = sheet.expertise ?? []
  for (const skill of expertise) if (!proficient.has(skill)) problems.push(`Expertise in ${skill} needs proficiency in it`)
  if (new Set(expertise).size !== expertise.length) problems.push("a skill with Expertise is listed twice")
  const slots = expertiseSlots(parts.features, sheet)
  if (expertise.length !== slots.length) problems.push(`the sheet has Expertise in ${expertise.length} skills, and its class features allow ${slots.length}`)
  const spare = [...expertise]
  for (const slot of slots.filter((each) => each.from)) {
    const index = spare.findIndex((skill) => slot.from?.includes(skill))
    if (index < 0) problems.push(`${slot.feature.name} gives Expertise in one of ${slot.from?.join(", ")}, and the sheet has none of them`)
    else spare.splice(index, 1)
  }

  // Weapon Mastery: as many kinds of weapons as the class(es)'s tables or features give, each one the hero is trained in.
  const weaponTraining = weaponProficienciesOf(sheet, parts)
  const masteriesAllowed = parts.classes.reduce(
    (total, part) => total + (part.class.levels[part.entry.level - 1]?.weaponMastery ?? part.features.reduce((most, feature) => Math.max(most, feature.weaponMasteries ?? 0), 0)),
    0
  )
  const masteries = sheet.weaponMasteries ?? []
  if (masteries.length > masteriesAllowed) problems.push(`the sheet has mastery of ${masteries.length} kinds of weapons, and ${cls.name} allows ${masteriesAllowed} at level ${sheet.level}`)
  if (new Set(masteries).size !== masteries.length) problems.push("a weapon mastery is listed twice")
  for (const id of masteries) {
    const weapon = equipmentById.get(id)
    if (weapon?.kind !== "weapon") problems.push(`"${id}" is not a weapon to master`)
    else if (!trainedWith(weaponTraining, weapon)) problems.push(`${cls.name} is not trained with the ${weapon.name}, so cannot master it`)
  }

  const toolPicks = sheet.toolProficiencies ?? []
  if (new Set(toolPicks).size !== toolPicks.length) problems.push("a tool proficiency is listed twice")
  for (const id of toolPicks) {
    if (!isToolId(id)) problems.push(`"${id}" is not an SRD tool proficiency`)
  }

  problems.push(...spellProblems(sheet, parts))
  problems.push(...advancementProblems(sheet, parts))

  const training = armorTrainingOf(sheet, parts)
  if (parts.armor && !training.some((kind) => kind === parts.armor?.category) && !itemGrantsArmorProficiency(sheet))
    problems.push(`${cls.name} has no training with ${parts.armor.category} armor`)
  if (sheet.shield && !training.includes("shields")) problems.push(`${cls.name} has no training with Shields`)

  problems.push(...originProblems(sheet, parts))
  problems.push(...itemProblems(sheet, casterOf(sheet, parts)))

  for (const trait of parts.species.traits) {
    if (!trait.choice) continue
    const taken = sheet.speciesChoices?.[trait.choice.id]
    if (taken && !trait.choice.options.some((option) => option.id === taken)) problems.push(`"${taken}" is not an option of ${trait.name}`)
  }
  for (const feature of parts.features) if (needsFeatureChoice(feature) && !sheet.featureChoices?.[feature.id]) problems.push(`${feature.name} needs a choice, and the sheet has none`)
  problems.push(...pickProblems(sheet, parts))
  for (const [featureId, chosen] of Object.entries(sheet.featureChoices ?? {})) {
    const feature = parts.features.find((entry) => entry.id === featureId)
    if (!feature) {
      problems.push(`"${featureId}" is not a ${cls.name} feature at level ${sheet.level}`)
      continue
    }
    if (grantsFeatByLevel(feature)) {
      problems.push(`${feature.name}'s feat is kept in the sheet's advancements, by level`)
      continue
    }
    if (FOLLOWS[feature.id]) {
      problems.push(`${feature.name} keeps the option chosen for ${classFeatureById.get(FOLLOWS[feature.id])?.name}, and takes none of its own`)
      continue
    }
    const offered = keptOptions(feature)
    const option = offered.some((entry) => entry.id === chosen)
    if (!option && !feature.feat) problems.push(offered.length ? `"${chosen}" is not an option of ${feature.name}` : `${feature.name} takes no choice`)
    if (!option && feature.feat) {
      const feat = featById.get(chosen)
      if (feat && "category" in feature.feat && feature.feat.category && feat.category !== feature.feat.category)
        problems.push(`${feat.name} is not a ${feature.feat.category} feat, which ${feature.name} needs`)
    }
  }
  return problems
}

/**
 * Whether a sheet's hero is a Spellcaster, for an item's Attunement: one who casts a spell by their traits or
 * features, a class's Spellcasting or Pact Magic, a species' cantrip, or a feat's spells. A magic item's spells do not count.
 */
export function casterOf(sheet: Sheet, known?: Parts): Caster {
  const parts = known ?? lookup(sheet).parts
  if (!parts) return { spellcaster: false }
  const spellcaster =
    parts.classes.some((part) => !!part.class.spellcasting) ||
    sheetCantripsOf(sheet).length > 0 ||
    speciesCantripsOf(sheet, parts).length > 0 ||
    (sheet.advancements ?? []).some((entry) => !!entry.cantrips?.length || !!entry.spell)
  return { spellcaster }
}

/**
 * The scores as a hero's features raise them past those the sheet keeps: Primal Champion raises Strength and
 * Constitution by 4, and Body and Mind Dexterity and Wisdom, each to a maximum of 25. A score already above the
 * maximum stays. The sheet keeps the scores its choices make, which an Ability Score Improvement reads.
 */
function raisedScoreParts(sheet: Sheet, parts: Parts): Record<AbilityId, { score: number; parts: StatPart[] }> {
  const out = Object.fromEntries(
    abilityIds.map((ability) => [ability, { score: sheet.abilityScores[ability], parts: [{ from: "Score", value: sheet.abilityScores[ability] }] }])
  ) as Record<AbilityId, { score: number; parts: StatPart[] }>
  for (const feature of parts.features) {
    const raise = feature.abilityIncrease
    if (!raise) continue
    for (const ability of raise.abilities) {
      const entry = out[ability]
      const next = Math.max(entry.score, Math.min(raise.maximum, entry.score + raise.amount))
      if (next > entry.score) {
        entry.parts.push({ from: feature.name, value: next - entry.score })
        entry.score = next
      }
    }
  }
  return out
}

/** Work out the whole sheet from the choices on it. Throws when the class, species or background is unknown. */
export function deriveSheet(sheet: Sheet): DerivedSheet {
  const { parts, problems } = lookup(sheet)
  if (!parts) throw new Error(`The sheet cannot be derived: ${problems.join(", ")}`)
  // SRD 5.2.1 p. 25: Proficiency Bonus is based on total character level, not any single class level.
  const proficiencyBonus = proficiencyBonusForLevel(parts.totalLevel) + sumParts(itemBonusParts(sheet, "proficiency-bonus"))

  // The scores with the hero's own features, and then their magic items, which every modifier follows: Gauntlets of
  // Ogre Power's Strength 19.
  const scored = scorePartsWithItems(sheet, raisedScoreParts(sheet, parts))
  const abilityScores = Object.fromEntries(abilityIds.map((ability) => [ability, scored[ability].score])) as Record<AbilityId, number>
  const abilityScoreParts = Object.fromEntries(abilityIds.map((ability) => [ability, scored[ability].parts])) as Record<AbilityId, StatPart[]>
  const abilityModifiers = Object.fromEntries(abilityIds.map((ability) => [ability, modifier(abilityScores[ability])])) as Record<AbilityId, number>
  const standing = standingOf(sheet, parts)

  // A worn item's bonus to every saving throw: a Ring of Protection's 1.
  const saveItemParts = itemBonusParts(sheet, "saving-throws")
  const saveParts = {} as Record<AbilityId, StatPart[]>
  const savingThrows = Object.fromEntries(
    abilityIds.map((ability) => {
      const proficient = parts.class.savingThrows.includes(ability) || standing.some((source) => source.savingThrowProficiencies?.includes(ability))
      const entryParts: StatPart[] = [{ from: abilityLabel(ability), value: abilityModifiers[ability] }, ...(proficient ? [{ from: "Proficiency", value: proficiencyBonus }] : []), ...saveItemParts]
      saveParts[ability] = entryParts
      return [ability, { bonus: sumParts(entryParts), proficient }]
    })
  ) as DerivedSheet["savingThrows"]

  const proficient = proficientSkills(sheet, parts)
  const expertSkills = new Set<SkillId>(sheet.expertise ?? [])
  // Jack of All Trades: half the Proficiency Bonus, rounded down, on a check with a skill the Bard lacks.
  const jack = parts.features.some((feature) => feature.id === JACK_OF_ALL_TRADES) ? Math.floor(proficiencyBonus / 2) : 0
  // A kept option's bonus to a skill's checks: a Magician's Wisdom modifier, at least 1, on Arcana and Nature checks,
  // and a Thaumaturge's on Arcana and Religion checks.
  const chosen = chosenOptions(sheet, parts)
  const optionBonusParts = (skill: SkillId): StatPart[] =>
    standing.flatMap((source) => {
      const bonus = source.rollBonus
      if (!bonus || !(bonus.to as readonly string[]).includes(`${skill}-checks`)) return []
      const value = Math.max(bonus.minimum ?? Number.NEGATIVE_INFINITY, abilityModifiers[bonus.plusModifierOf])
      return value !== 0 ? [{ from: source.name, value }] : []
    })
  const checkItemParts = itemBonusParts(sheet, "ability-checks")
  const skillParts = {} as Record<SkillId, StatPart[]>
  const skills = Object.fromEntries(
    skillIds.map((skill) => {
      const ability = skillById.get(skill)?.ability as AbilityId
      const has = proficient.has(skill)
      const expertise = has && expertSkills.has(skill)
      // A worn item's bonus to ability checks, or to this skill's: a Stone of Good Luck's 1, the Gloves of Thievery's 5.
      const entryParts: StatPart[] = [
        { from: abilityLabel(ability), value: abilityModifiers[ability] },
        ...(has ? [{ from: "Proficiency", value: proficiencyBonus }] : jack > 0 ? [{ from: "Jack of All Trades", value: jack }] : []),
        ...(expertise ? [{ from: "Expertise", value: proficiencyBonus }] : []),
        ...optionBonusParts(skill),
        ...checkItemParts,
        ...itemBonusParts(sheet, `${skill}-checks`),
      ]
      skillParts[skill] = entryParts
      return [skill, { bonus: sumParts(entryParts), proficient: has, expertise }]
    })
  ) as DerivedSheet["skills"]

  // Worn magic items add to the Armor Class: magic armor's and a magic Shield's bonus, a Ring of Protection's 1.
  const { from, parts: wornAcParts } = armorClassOf(sheet, parts, abilityModifiers)
  const armorClassParts: StatPart[] = [...wornAcParts, ...itemBonusParts(sheet, "armor-class")]
  const armorClass = sumParts(armorClassParts)
  const hp = hitPointMaximumOf(sheet, parts, abilityModifiers.con)
  const initiativeFeat = parts.feats.find((feat) => feat.benefits?.some((benefit) => benefit.initiativeBonus === "proficiency-bonus"))
  const initiativeFeatureParts: StatPart[] = standing.flatMap((source) => {
    const bonus = source.rollBonus
    if (!bonus || !(bonus.to as readonly string[]).includes("initiative")) return []
    const value = Math.max(bonus.minimum ?? Number.NEGATIVE_INFINITY, abilityModifiers[bonus.plusModifierOf])
    return value !== 0 ? [{ from: source.name, value }] : []
  })
  // Initiative is a Dexterity check, so an item's bonus to ability checks counts as well as one to Initiative.
  const initiativeParts: StatPart[] = [
    { from: "Dexterity", value: abilityModifiers.dex },
    ...(initiativeFeat ? [{ from: initiativeFeat.name, value: proficiencyBonus }] : []),
    ...initiativeFeatureParts,
    ...itemBonusParts(sheet, "initiative"),
    ...checkItemParts,
  ]
  const initiative = sumParts(initiativeParts)
  const perceptionModes = itemCheckModes(sheet, { kind: "skill", skill: "perception" })
  // Advantage on Wisdom (Perception) checks adds 5 to Passive Perception: a Sentinel Shield's.
  const passivePerceptionParts: StatPart[] = [
    { from: "Base", value: 10 },
    ...(skills.perception.bonus !== 0 ? [{ from: "Perception", value: skills.perception.bonus }] : []),
    ...(perceptionModes.length ? [{ from: perceptionModes[0].from, value: 5 }] : []),
  ]
  const passivePerception = sumParts(passivePerceptionParts)
  const tooHeavy = parts.armor?.strengthRequired !== undefined && abilityScores.str < parts.armor.strengthRequired && !itemIsMithralArmor(sheet)
  const options = chosen.features
  // A Wood Elf's lineage sets its Speed to 35 feet.
  const fasterLineage = chosen.species.reduce<{ name: string; speed: number } | undefined>(
    (best, option) => (option.speed !== undefined && option.speed > (best?.speed ?? parts.species.speed) ? { name: option.name, speed: option.speed } : best),
    undefined
  )
  const baseSpeedPart: StatPart = fasterLineage ? { from: fasterLineage.name, value: fasterLineage.speed } : { from: parts.species.name, value: parts.species.speed }
  // Boots of Striding and Springing make it 30 unless it is higher, and spare the hero the slowing of Heavy Armor.
  const { speed, parts: speedParts } = walkWithItemsParts(sheet, [baseSpeedPart, ...speedBonusPartsOf(sheet, parts)], tooHeavy ? 10 : 0)

  return {
    proficiencyBonus,
    abilityScores,
    abilityModifiers,
    hitDie: parts.class.hitDie,
    hitDice: hitDicePool(sheet),
    hitPointMaximum: hp.total,
    armorClass,
    armorClassFrom: from,
    savingThrows,
    skills,
    passivePerception,
    initiative,
    speed,
    speeds: featureSpeedsOf(parts, speed, speedsWithItems(sheet, speed)),
    senses: sensesOf(sheet, parts),
    resistances: resistancesOf(sheet, parts),
    immunities: [...new Set(itemImmunities(sheet))].sort(),
    armorTraining: armorTrainingOf(sheet, parts),
    weaponProficiencies: weaponProficienciesOf(sheet, parts),
    toolProficiencies: toolProficienciesOf(sheet),
    stealthDisadvantage: parts.armor?.stealthDisadvantage === true && !itemIsMithralArmor(sheet),
    feats: parts.feats.map((feat) => feat.id),
    classFeatures: parts.features.map((feature) => feature.id),
    cantrips: [...new Set([...sheetCantripsOf(sheet), ...speciesCantripsOf(sheet, parts), ...alwaysKnownOf(sheet, parts)])],
    speciesCantrips: speciesCantripsOf(sheet, parts),
    preparedSpells: [...new Set([...sheetSpellsOf(sheet), ...alwaysPreparedOf(sheet, parts)])],
    alwaysPrepared: alwaysPreparedOf(sheet, parts),
    spellbook: [...(sheet.spellbook ?? [])],
    breakdown: {
      hitPointMaximum: hp.parts,
      armorClass: armorClassParts,
      initiative: initiativeParts,
      speed: speedParts,
      passivePerception: passivePerceptionParts,
      abilities: abilityScoreParts,
      saves: saveParts,
      skills: skillParts,
    },
  }
}
