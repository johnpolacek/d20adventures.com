import { abilityIdSchema, abilityIds, classIdSchema, damageTypeIdSchema, idSchema, sizeSchema, skillIdSchema } from "@d20/srd"
import { z } from "zod"

const scoreSchema = z.number().int().min(1).max(30)

/** The six ability scores as they stand, with the background's increases already added. */
export const abilityScoresSchema = z.strictObject({
  str: scoreSchema,
  dex: scoreSchema,
  con: scoreSchema,
  int: scoreSchema,
  wis: scoreSchema,
  cha: scoreSchema,
})
export type AbilityScores = z.infer<typeof abilityScoresSchema>

const raiseSchema = z.number().int().min(1).max(2)

/**
 * A choice made at a level that has no other home on the sheet. Each is checked by `sheetProblems`.
 *
 * - The feat an Ability Score Improvement feature grants at `level`, and the ability scores it raised. The raises are
 *   already counted in `abilityScores`: `{ level: 4, feat: "ability-score-improvement", abilities: { str: 1, con: 1 } }`.
 * - The skills a feature of `level` gives proficiency in: College of Lore's three at level 3, `{ level: 3, skills: [...] }`.
 * - Magic Initiate's picks, for a Magic Initiate the hero has, at the level it was taken (1 for an Origin feat):
 *   `{ level: 1, feat: "magic-initiate", spellList: "wizard", spellAbility: "int", cantrips: [...], spell: "..." }`.
 */
export const advancementSchema = z.strictObject({
  /** The character level the choice was made at. */
  level: z.number().int().min(1).max(20),
  /** For a multiclass hero, the class whose level granted this choice (omitted on single-class sheets). */
  class: classIdSchema.optional(),
  feat: idSchema.optional(),
  abilities: z.strictObject({ str: raiseSchema, dex: raiseSchema, con: raiseSchema, int: raiseSchema, wis: raiseSchema, cha: raiseSchema }).partial().optional(),
  skills: z.array(skillIdSchema).optional(),
  /** Tool proficiencies chosen for a feat like Skilled (SRD equipment ids of kind "tool"). */
  tools: z.array(idSchema).optional(),
  spellList: classIdSchema.optional(),
  spellAbility: abilityIdSchema.optional(),
  cantrips: z.array(idSchema).optional(),
  spell: idSchema.optional(),
})
export type Advancement = z.infer<typeof advancementSchema>

/**
 * One option picked for a feature that takes several from its list: an Eldritch Invocation, a Metamagic option. An
 * option that names one of the hero's cantrips (Agonizing Blast) keeps it in `cantrip`, and one that grants a feat
 * (Lessons of the First Ones) keeps it in `feat`. A repeatable option is picked again with another of those. One that
 * holds spells of its own (Pact of the Tome's Book of Shadows) keeps them in `spells`.
 */
export const featurePickSchema = z.strictObject({ option: idSchema, cantrip: idSchema.optional(), feat: idSchema.optional(), spells: z.array(idSchema).optional() })
export type FeaturePick = z.infer<typeof featurePickSchema>

/**
 * A magic item the hero owns, by SRD id: `{ id: "ring-of-protection", attuned: true }`. An item that comes in several
 * versions names the one owned (`variant: "+1"`). A magic weapon, armor or Shield names the equipment it is
 * (`base: "longsword"`), and it is the one wielded or worn whenever the sheet's `weapons`, `armor` or `shield` holds that
 * equipment: a Longsword +1 and `weapons: ["longsword"]` is one magic Longsword. `attuned` is set only on an item that
 * needs Attunement, once the hero is attuned to it. Each entry is one item, or for a consumable item (a potion) as many
 * of one kind as `count` says. Checked by `sheetProblems` (./items).
 *
 * What the hero has used of it is kept on the entry too, by ./item-use: `count` falls as one is used and the entry goes
 * at none, `spent` is the charges expended, and `used` the uses spent of a spell or property that comes back at dawn,
 * by the spell's id or the property's name.
 */
export const ownedItemSchema = z.strictObject({
  id: idSchema,
  variant: z.string().min(1).optional(),
  base: idSchema.optional(),
  attuned: z.literal(true).optional(),
  /** The damage type the GM chose for an item that resists one: a Ring of Resistance's `"fire"` (./item-effects). */
  damageType: damageTypeIdSchema.optional(),
  /** The creature type the GM chose for an item that targets one: Ammunition of Slaying's `"dragon"` (./items). */
  creatureType: z.string().min(1).optional(),
  /** How many of a consumable item the entry holds, where more than one. */
  count: z.number().int().min(2).optional(),
  /** The charges expended, where any are. */
  spent: z.number().int().min(1).optional(),
  /** Uses spent of what the item allows so many times a dawn, by spell id or property name. */
  used: z.record(z.string(), z.number().int().min(1)).optional(),
})
export type OwnedItem = z.infer<typeof ownedItemSchema>

/**
 * What the hero holds of their ammunition and thrown weapons, by SRD id, once they have spent any (./ammunition).
 * `carried` is how many of each they have now: `{ arrows: 17, dagger: 1 }`. One not listed is counted from the
 * character's equipment, so a sheet saved before any was spent reads as it did. `loose` is each thrown weapon lying
 * where it fell, at the point it fell, until it is picked up. `shot` is the ammunition spent in the fight, half of
 * which is gathered after it.
 */
export const stockSchema = z.strictObject({
  carried: z.record(idSchema, z.number().int().min(0)).optional(),
  loose: z.array(z.strictObject({ id: idSchema, at: z.strictObject({ x: z.number(), y: z.number() }).optional() })).optional(),
  shot: z.record(idSchema, z.number().int().min(1)).optional(),
})
export type Stock = z.infer<typeof stockSchema>

/** One carried mundane item, poison, tool, or custom valuable stored in a hero's pack or the Party Pack. */
export const packEntrySchema = z.strictObject({
  /** SRD equipment id ("chain-shirt", "longsword", "thieves-tools") or poison id ("basic-poison"). */
  id: idSchema,
  kind: z.enum(["equipment", "poison", "custom"]).default("equipment"),
  /** Count when > 1 (omitted for 1). */
  count: z.number().int().min(2).optional(),
  /** Only for kind: "custom" (e.g. a non-SRD festival trinket or Asterian sapphire). */
  name: z.string().min(1).max(80).optional(),
  description: z.string().max(240).optional(),
  valueCp: z.number().int().min(0).optional(),
})
export type PackEntry = z.infer<typeof packEntrySchema>

/** Active poison coating on an equipped weapon or bundle of ammunition. */
export const weaponCoatingSchema = z.strictObject({
  poisonId: idSchema,
  /** Remaining coated strikes (1 for standard injury poison; 3 pieces of ammo for Basic Poison). */
  hitsLeft: z.number().int().min(1),
  /** Turn order when the 1-minute coating dries out (Basic Poison). */
  expiresAtOrder: z.number().int().min(1).optional(),
})
export type WeaponCoating = z.infer<typeof weaponCoatingSchema>

/** Shared party purse, spare gear, and overflow magic items kept per adventure. */
export const partyPackSchema = z.strictObject({
  copper: z.number().int().min(0),
  gear: z.array(packEntrySchema),
  items: z.array(ownedItemSchema),
})
export type SheetPartyPack = z.infer<typeof partyPackSchema>

/** One class held by a multiclass hero, with its class level and optional subclass and class-attributed spells. */
export const classLevelEntrySchema = z.strictObject({
  id: classIdSchema,
  level: z.number().int().min(1).max(20),
  subclass: idSchema.optional(),
  cantrips: z.array(idSchema).optional(),
  spells: z.array(idSchema).optional(),
})
export type ClassLevelEntry = z.infer<typeof classLevelEntrySchema>

/**
 * What a player chooses for a character. Everything else on a character sheet (hit points, Armor Class, saves, skill
 * bonuses) is worked out from this and the SRD data by `deriveSheet`, so no bonus is ever stored.
 */
export const sheetSchema = z.strictObject({
  class: classIdSchema,
  level: z.number().int().min(1).max(20),
  /** The SRD subclass id, from the level the class grants one (3 for every class): "life-domain". */
  subclass: idSchema.optional(),
  /**
   * Optional multiclass breakdown: the hero's classes in the order first taken (index 0 is the starting class at level 1).
   * Absent on single-class sheets. When present, `classes[0].id` matches `class` and the levels sum to `level`.
   */
  classes: z.array(classLevelEntrySchema).min(1).optional(),
  /** A species id from the SRD data: "elf". */
  species: idSchema,
  /** A background id from the SRD data: "soldier". It brings its two skills, its tool and its Origin feat. */
  background: idSchema,
  /** The size chosen, for a species that offers two (a Human is Medium or Small). Absent means the species' first. */
  size: sizeSchema.optional(),
  /**
   * The ability a species trait's spells are cast with, where the trait lets the player pick it: Elven Lineage, Gnomish
   * Lineage, Fiendish Legacy, and the Thaumaturgy of a Tiefling's Otherworldly Presence. Absent, they use the class's.
   */
  speciesSpellAbility: abilityIdSchema.optional(),
  /**
   * The languages chosen, by SRD id, beside Common, which every hero knows, and a Rogue's Thieves' Cant: two from the
   * Standard Languages table, and a Rogue's one more from either table.
   */
  languages: z.array(idSchema).optional(),
  abilityScores: abilityScoresSchema,
  /** The skills chosen from the class's list. The background's two skills are not repeated here. */
  classSkills: z.array(skillIdSchema),
  /** Skills from anywhere else: a Human's Skillful, an Elf's Keen Senses, the Skilled feat taken as an Origin feat. */
  otherSkills: z.array(skillIdSchema).optional(),
  /** Skills with Expertise (a Rogue's two at level 1). */
  expertise: z.array(skillIdSchema).optional(),
  /** Chosen or extra tool proficiencies, by SRD equipment id ("thieves-tools", "dice-set", "lute"). Fixed class/background tools are derived automatically. */
  toolProficiencies: z.array(idSchema).optional(),
  /** A species trait's choice id and the option taken: `{ "elven-lineage": "drow" }`. */
  speciesChoices: z.record(idSchema, idSchema).optional(),
  /**
   * A class feature's id and what was chosen for it: an option id (`{ "cleric-divine-order": "protector" }`) or a
   * feat id (`{ "fighter-fighting-style": "defense" }`).
   */
  featureChoices: z.record(idSchema, idSchema).optional(),
  /**
   * A class feature's id and the options picked for it, where it takes several from its list:
   * `{ "warlock-eldritch-invocations": [{ option: "pact-of-the-tome" }] }`. Each pick is checked by `sheetProblems`.
   */
  featurePicks: z.record(idSchema, z.array(featurePickSchema)).optional(),
  /** Feats beyond the background's Origin feat (a Human's Versatile). */
  feats: z.array(idSchema).optional(),
  /** The armor worn, by equipment id: "chain-mail". Absent means no armor. */
  armor: idSchema.optional(),
  /** Carrying a Shield. */
  shield: z.boolean().optional(),
  /** The weapons carried, by equipment id: "longbow". Every character can also make an Unarmed Strike. */
  weapons: z.array(idSchema).optional(),
  /** The cantrips known, by spell id, from the class's list: "ray-of-frost". */
  cantrips: z.array(idSchema).optional(),
  /** The spells prepared, by spell id, from the class's list. A feature's always-prepared spells are not listed here. */
  spells: z.array(idSchema).optional(),
  /** A Wizard's spellbook, by spell id. The prepared spells are chosen from it, and its Ritual spells need no preparing. */
  spellbook: z.array(idSchema).optional(),
  /** The kinds of weapons whose mastery property the hero can use, by equipment id, from their Weapon Mastery feature. */
  weaponMasteries: z.array(idSchema).optional(),
  /** The choices of each level that have no other home: an Ability Score Improvement's feat and raises, and the like. */
  advancements: z.array(advancementSchema).optional(),
  /** The magic items the hero owns, in the order they were gained. */
  items: z.array(ownedItemSchema).optional(),
  /** The ammunition and thrown weapons the hero has used, kept once the first is spent (./ammunition). */
  stock: stockSchema.optional(),
  /** The hero's purse in integer copper pieces (1 gp = 100 cp, 1 sp = 10 cp). */
  copper: z.number().int().min(0).optional(),
  /** Unequipped carried mundane gear, poisons, tools, and custom valuables. */
  pack: z.array(packEntrySchema).optional(),
  /** Active poison coatings keyed by weapon or ammunition equipment id. */
  coated: z.record(idSchema, weaponCoatingSchema).optional(),
})
export type Sheet = z.infer<typeof sheetSchema>

export { abilityIds }
