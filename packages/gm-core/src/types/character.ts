import { sizeSchema } from "@d20/srd"
import { z } from "zod"
import { conditionEntrySchema } from "../sheet/condition-entry"
import { difficultyModeSchema } from "../sheet/difficulty"
import { sheetSchema } from "../sheet/sheet"
import { SIDES } from "../sheet/sides"
import { concentrationSchema, featureUsesSchema, inspirationSchema, positionSchema, spellEffectSchema, standingOrdersSchema, turnEffectSchema } from "../sheet/turn-effect"

// Equipment item schema and type
export const equipmentItemSchema = z.object({
  name: z.string(),
  description: z.string().optional(),
})

export type EquipmentItem = z.infer<typeof equipmentItemSchema>

// A spell an NPC is written with, by name. A hero's spells are on the sheet, by SRD id (../sheet/sheet).
export const spellSchema = z.object({
  name: z.string(),
  description: z.string().optional(),
})

export const specialAbilitySchema = z.object({
  name: z.string(),
  description: z.string().optional(),
  isUsed: z.boolean().optional(),
})

export type Spell = z.infer<typeof spellSchema>

export const attributesSchema = z.object({
  strength: z.number().min(1).max(20),
  dexterity: z.number().min(1).max(20),
  constitution: z.number().min(1).max(20),
  intelligence: z.number().min(1).max(20),
  wisdom: z.number().min(1).max(20),
  charisma: z.number().min(1).max(20),
})

export type Attributes = z.infer<typeof attributesSchema>

export const effectSchema = z.object({
  name: z.string(), // e.g. "Charmed"
  description: z.string(), // e.g. "Regards the caster as a friendly acquaintance"
  duration: z.number(), // number of turns remaining
})

export type Effect = z.infer<typeof effectSchema>

/**
 * A form a character has taken: its stat block's id, "wolf", and the whole hours it lasts yet. One a spell gave names the
 * spell and its caster, and ends with the spell (Polymorph). One with neither is Wild Shape's.
 */
export const shapeSchema = z.object({ form: z.string(), hours: z.number().int().min(1), spell: z.string().optional(), by: z.string().optional() })
export type Shape = z.infer<typeof shapeSchema>

/** Kind of summoned or bound companion carried by a character (`master.companionKind`). */
export const companionKindSchema = z.enum(["familiar", "steed", "summon", "companion"])
export type CompanionKind = z.infer<typeof companionKindSchema>

/**
 * Whom a creature acts for, by a spell: the one who called it (Summon Dragon, `summoned`) or dominates it (Dominate
 * Person), the spell, and the side that puts it on while the spell lasts (../sheet/sides). One summoned is gone when the
 * spell ends, and one dominated is its own again. Persistent companions (`persistsAcrossScenes`) travel with their
 * summoner across encounters until dismissed, killed, or expired by a Long Rest (`expiresOnLongRest`).
 */
export const masterSchema = z.object({
  id: z.string(),
  spell: z.string(),
  side: z.enum(["party", "foe", "none"]),
  summoned: z.literal(true).optional(),
  summonerId: z.string().optional(),
  companionKind: companionKindSchema.optional(),
  persistsAcrossScenes: z.boolean().optional(),
  expiresOnLongRest: z.boolean().optional(),
  dismissed: z.literal(true).optional(),
})
export type Master = z.infer<typeof masterSchema>

export const baseCharacterSchema = z.object({
  id: z.string(),
  name: z.string(),
  image: z.string(),
  archetype: z.string(),
  race: z.string(),
  gender: z.string().optional(),
  // Optional voice id authored on an NPC/premade or chosen for a hero: a Kokoro voice (e.g. "bf_isabella", "am_fenrir"),
  // one mixed from several (e.g. "mx_captain"), or for an NPC one altered after it speaks (e.g. "fx_masked"). All are in packages/ui/src/sound/voices.ts.
  voice: z.string().optional(),
  // The people of Myr a hero comes from, by id (../character/peoples): "valkaran". Flavor only.
  people: z.string().optional(),
  appearance: z.string(),
  personality: z.string().optional(),
  background: z.string().optional(),
  motivation: z.string().optional(),
  behavior: z.string().optional(),
  // What the card says while the GM plays this character's turn, such as "Garlan strokes his beard, weighing his duty…".
  thinking: z.string().optional(),
  // Current hit points, 0 to the maximum from the sheet or stat block. A character enters play at its maximum, and
  // only the engine changes them, through withHitPoints in ../sheet/hit-points. Authored content has none.
  hitPoints: z.number().int().min(0).optional(),
  // 0-100, a copy of the hit points that withHitPoints writes, for the screens and prompts that read it.
  healthPercent: z.number().min(0).max(100).optional(),
  // A hero at 0 hit points who is not dead: their Death Saving Throws so far, and whether they are Stable. Only the
  // engine writes them, through ../sheet/death.
  deathSaves: z.object({ successes: z.number().int().min(0).max(3), failures: z.number().int().min(0).max(3), stable: z.literal(true).optional(), wakeAtSeconds: z.number().nonnegative().optional() }).optional(),
  // The SRD conditions the character bears. Only the engine writes them, through ../sheet/conditions.
  conditions: z.array(conditionEntrySchema).optional(),
  // What an action of a turn has left on the character: Dodging, or an ally's Help. Only the engine writes it,
  // through ../sheet/actions.
  turnEffects: z.array(turnEffectSchema).optional(),
  // How many times each class feature with a number of uses has been used, and a Bardic Inspiration die held. Only
  // the engine writes them, through ../sheet/features.
  featureUses: featureUsesSchema.optional(),
  inspiration: inspirationSchema.optional(),
  // Heroic Inspiration: a hero has it or does not, and expends it to reroll a die. Only the engine writes it, through
  // ../sheet/heroic-inspiration.
  heroicInspiration: z.literal(true).optional(),
  // Spell slots used, by spell level, the first for level 1. Only the engine writes them, through ../sheet/spells.
  spellSlots: z.array(z.number().int().min(0)).optional(),
  // The weapon id currently in hand (e.g. "shortsword", "longbow"). Only the engine writes it when a character attacks
  // with a weapon or readies/puts one away.
  armedWeapon: z.string().optional(),
  // Hit Point Dice spent, a count. A hero has as many as their level, and a Long Rest gives them all back. Only the
  // engine writes it, through ../sheet/rest.
  hitDiceUsed: z.number().int().min(0).optional(),
  // Spells that last on the character, the one spell they concentrate on, and Temporary Hit Points, which are lost
  // before hit points are. Only the engine writes them, through ../sheet/spell-effects.
  spellEffects: z.array(spellEffectSchema).optional(),
  concentration: concentrationSchema.optional(),
  tempHitPoints: z.number().int().min(1).optional(),
  // The Beast form a hero has taken with Wild Shape, by its SRD stat block, and the hours it has left. While it holds,
  // the stat block's attacks, Armor Class, Speed, size, Strength, Dexterity and Constitution are the hero's. Only the
  // engine writes it, through ../sheet/shape.
  shape: shapeSchema.optional(),
  // Whom the character acts for while a spell binds them: who summoned or dominates them. Only the engine writes it,
  // through ../sheet/spell-mechanics.
  master: masterSchema.optional(),
  // How a hero takes each reaction when their player does not answer the offer in time. One left out follows the
  // default (../sheet/reactions). The player sets them.
  standingOrders: standingOrdersSchema.optional(),
  // The level due to a hero who is below it: the level their adventure is played at, or the one the next is, once
  // this one is finished. Only the engine writes it, through ../sheet/milestone.
  levelDue: z.number().int().min(1).max(20).optional(),
  // Where the character stands on the encounter's floor, in feet. Only the engine writes it, through ../sheet/placement
  // as an encounter opens and as the character moves. One in an encounter with no floor plan has none.
  position: positionSchema.optional(),
  // Dead, or gone from the encounter for good. Neither is a condition, and only the engine sets them.
  dead: z.literal(true).optional(),
  fled: z.literal(true).optional(),
  // An NPC who surrendered on its turn, where its notes let it: out of the fight and no one's foe (../sheet/sides).
  yielded: z.literal(true).optional(),
  equipment: z.array(equipmentItemSchema).optional(),
  skills: z.array(z.string()).optional(),
  spells: z.array(spellSchema).optional(),
  specialAbilities: z.array(z.string()).optional(),
  effects: z.array(effectSchema).optional(),
  // The rules sheet: class, species, background, scores. Hit points and every bonus are derived from it (see ../sheet).
  sheet: sheetSchema.optional(),
})

export type BaseCharacter = z.infer<typeof baseCharacterSchema>

// Player Character (PC) schema and type
export const pcSchema = baseCharacterSchema.extend({
  type: z.literal("pc"),
  userId: z.string(), // Clerk user id
  // "ai" marks an AI-controlled companion; userId is the adventure owner's.
  controlledBy: z.literal("ai").optional(),
  attributes: attributesSchema,
})

export type PC = z.infer<typeof pcSchema>

// Non-Player Character (NPC) schema and type
export const npcSchema = baseCharacterSchema.extend({
  type: z.literal("npc"),
  attributes: attributesSchema.partial().optional(),
  // The SRD stat block the NPC uses for hit points and Armor Class: "guard", "owlbear". None means a Commoner.
  statBlock: z.string().optional(),
  // A size the stat block does not print, for a creature grown from it: the Forest Drake fights as a Green Dragon
  // Wyrmling, a Medium one, and stands as a Large young drake. It takes that size's space (../sheet/space).
  size: sizeSchema.optional(),
  // Which side the encounter puts them on: "party" fights beside the heroes, "none" is a bystander. None is a foe.
  // The encounter's mark gives it as the NPC enters, and it holds for that encounter only (../sheet/sides).
  side: z.enum(SIDES).optional(),
  // True when the encounter marks this NPC as never speaking aloud. Code drops any dialogue beat given to them.
  silent: z.literal(true).optional(),
  // True when the encounter has this NPC never surrender. Code takes no surrender from them (`yielded`), whoever tells it.
  neverYields: z.literal(true).optional(),
  // The SRD species id, where a rule asks it of an NPC: an elf does not sleep (../sheet/spell-mechanics/sleep). `race` is
  // the story's word for it.
  species: z.string().optional(),
  // True when the encounter has this NPC wait to be addressed before it takes a turn (../services/npc-turn-service).
  waits: z.literal(true).optional(),
  // True when this NPC acts on its own during exploration even when unaddressed (e.g. a sentry or ticking clock).
  proactive: z.literal(true).optional(),
  // Explicit hard limits set by the encounter for this NPC, passed directly to prompts (../story/limits).
  limits: z.array(z.string()).optional(),
  // Active adventure difficulty stamped by the engine on foes when non-balanced (../sheet/difficulty).
  difficulty: difficultyModeSchema.optional(),
  // Set by the engine in Honour Mode when this boss/major foe gains deterministic Legendary Actions & Resistance.
  honourBoss: z.literal(true).optional(),
  retreatOnDefeat: z.literal(true).optional(),
})

export type NPC = z.infer<typeof npcSchema>

// Pre-rolled Player Character template schema and type (no userId)
export const pcTemplateSchema = baseCharacterSchema.extend({
  type: z.literal("pc"),
  controlledBy: z.literal("ai").optional(),
  attributes: attributesSchema,
})

export type PCTemplate = z.infer<typeof pcTemplateSchema>

// Union schema and type for all characters
export const characterSchema = z.union([pcSchema, npcSchema])
export type Character = z.infer<typeof characterSchema>

// Generation schemas (without id and image for AI generation, and without what only the engine writes)
export const baseCharacterGenerationSchema = baseCharacterSchema.omit({
  id: true,
  image: true,
  voice: true,
  sheet: true,
  hitPoints: true,
  deathSaves: true,
  conditions: true,
  turnEffects: true,
  featureUses: true,
  inspiration: true,
  heroicInspiration: true,
  spellSlots: true,
  armedWeapon: true,
  hitDiceUsed: true,
  spellEffects: true,
  concentration: true,
  tempHitPoints: true,
  shape: true,
  master: true,
  position: true,
  standingOrders: true,
  levelDue: true,
  dead: true,
  fled: true,
  yielded: true,
})

export const npcGenerationSchema = baseCharacterGenerationSchema.extend({
  type: z.literal("npc"),
  attributes: attributesSchema.partial().optional(),
})

export const pcTemplateGenerationSchema = baseCharacterGenerationSchema.extend({
  type: z.literal("pc"),
  attributes: attributesSchema,
})

export const characterGenerationSchema = z.union([npcGenerationSchema, pcTemplateGenerationSchema])
