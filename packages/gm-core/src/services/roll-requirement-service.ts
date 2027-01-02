import { ROAD_ACTIONS, type RoadAction } from "../story/beats"
import { CROSSING } from "../story/road"
import { conditionIdSchema, conditionIds, damageTypeIdSchema, skillIdSchema } from "@d20/srd"
import { abilityById } from "@d20/srd/abilities"
import { spellById } from "@d20/srd/spells"
import { z } from "zod"
import type { GmPorts } from "../ports"
import { checkModesFromActions, dazedBlocks, HIDE_DC, hideRoll, type TakenAction } from "../sheet/actions"
import { attackStockRuling, isOutOf, stockWords } from "../sheet/ammunition"
import { armedAttackOf, attacksOf } from "../sheet/attack"
import { attackAfter, attackRequirement, followRule, type InScene } from "../sheet/attack-roll"
import { type Check, checkBonusParts, checkFromMenu, checkMenu, checkMenuIds, checkName, combineModes, DIFFICULTY_CLASSES, difficulties, printedDcs, rollModes, sheetModes, spellcastingAbilityOf } from "../sheet/check"
import { type ChoiceRule, choiceRules, classBonusCast, classCastingBar, classCheckBonus, classCheckModes, classSkipsMaterial, type Featured, seesRules, shapedCast, withAdvantageBarred } from "../sheet/class-rules"
import { type ConditionEntry, conditionSpans } from "../sheet/condition-entry"
import { costlyMaterial, packSpends, payMaterial, valuableWords } from "../sheet/costly-materials"
import { type Afflicted, CONDITION_RULES, cannotAttack, checkModesFrom, conditionWords, isCharmedBy, hideRolled, isHidden, lostSensesOf, type ModeSource, type SenseRequirement, senseFailedBy, senseRequirements, socialSkills } from "../sheet/conditions"
import { type ActiveHotspot, castHotspots, type EncounterMode, type ReplyTarget } from "../sheet/encounter-mode"
import { aidPotions } from "../sheet/item-use"
import { bonusActionsOf, bonusDisengages, bonusRuleFor, usable } from "../sheet/features"
import { OUT_OF_FIGHT_FEET } from "../sheet/step"
import { STILL_HIDDEN } from "../story/render"
import { found, type Hider, hiddenFrom, hideTotal, searchRoll } from "../sheet/hiding"
import { chargedFeet, escapeFrom, strengthAndProficiency } from "../sheet/hit-riders"
import { itemCastingWords, menuId } from "../sheet/item-use"
import { itemBonusParts, itemName, itemWords } from "../sheet/items"
import { ROOM_SPOTS } from "../sheet/room"
import { STANCES } from "../sheet/stand-spot"
import { decodeMoveTarget } from "../sheet/floor-move"
import { decodeSpellAimTarget } from "../sheet/floor-spell-aim"
import { destinationOf, hidesFrom, type MoveAsk, type Moved, mayHide, moveBudget, placeAsked, takeMove, takeTeleport, withMove } from "../sheet/moves"
import type { EncounterFloor } from "../sheet/placement"
import { prepareReady, READY_TRIGGERS, type ReadyAction, type ReadyTrigger } from "../sheet/ready"
import { type RestKind, restRefused } from "../sheet/rest"
import { canHold, HOLD_IDS, HOLD_LINES, type HoldId, holdBarred, isHold } from "../sheet/holds"
import { ruledReading } from "../sheet/ruled-turns"
import { auraOnSave } from "../sheet/save-rules"
import { shapeOf } from "../sheet/shape"
import { type ShortWalk, shortWalk, stillAboard, stillAshore, walkTold } from "../sheet/short-walk"
import type { OwnedItem } from "../sheet/sheet"
import { areEnemies, type Side, sameSide, sideWord } from "../sheet/sides"
import { lightingWords, type Lighting, obscurementAround, senseWords, sightCheckModes, sightFailedBy, type SightContext, type SightCreature } from "../sheet/sight"
import { attackReach, between, coverBonus, feetBetween, inWater, placedOf, type Point, within } from "../sheet/space"
import { attackModesFromSpells, saveBonusFor, saveModesFor } from "../sheet/spell-effects"
import { endsThings } from "../sheet/spell-ends"
import { areaOfSpell, type SpellChoice, spellRule } from "../sheet/spell-rules"
import { proficientWeaponsFor, trueStrikeAttack } from "../sheet/spell-mechanics/weapon-spells"
import { castInSpace, rangeFeet } from "../sheet/spell-space"
import {
  againOf,
  areasOf,
  attacksWhenCast,
  castableOnTurn,
  castCost,
  heldAgain,
  longCasting,
  slotsLeft,
  slotWords,
  spellAttackModes,
  spellcastingFor,
  spellLabel,
  spellsOf,
  targetLimit,
} from "../sheet/spells"
import { HARM_DICE, harmSizes, printedDiceSchema, type Stake } from "../sheet/stakes"
import { combatStatsOf } from "../sheet/stat-block"
import { blockActionsOf, blockActionWords } from "../sheet/stat-block-actions"
import { dreadHolds, dreadRuling } from "../sheet/dread"
import { activePocketsOf, type CrimeCharacter, evaluatePickpocket, pocketsWords } from "../sheet/crime"
import { carriesIlmarin } from "../sheet/party-pack"
import { type HazardActionKind, type HazardCharacter, evaluateHazardAction, hazardsWords } from "../sheet/hazards"
import { type DetectSkill, type EncounterHazards, type HazardRuntimeState, puzzleSkillSchema, type SurfaceRegion } from "../sheet/hazards-state"
import { evaluatePropAction, type PropActionKind, type PropAttempt } from "../sheet/props"
import { evaluatePuzzleAction, type PuzzleAttempt } from "../sheet/puzzles"
import { carriedToolsOf, carriesTool, isToolId, toolById, toolPromptLines } from "../sheet/tools"
import { actionIds } from "../sheet/turn-effect"
import { hasNickPairing, offHandWeaponsFor, usesNick } from "../sheet/two-weapon"
import {
  activeLightObjectsOf,
  carriedLightGearOf,
  evaluateLightAction,
  LIGHT_ACTION_KINDS,
  type LightActionKind,
  type LightAttempt,
} from "../sheet/mundane-light"
import { type WorldObject, type WorldObjectsState, worldObjectsPromptLines } from "../sheet/world-objects"
import { resolveFreedomEscape, spellEscapeOf } from "../sheet/spell-mechanics/escape-actions"
import { effectiveFloor, visibleTraversalLinks } from "../sheet/traversal"
import { creativeTraversalProposalSchema, validateCreativeTraversal } from "../sheet/traversal-adjudication"
import { bonusDashFor, previewMovementAction } from "../sheet/traversal-preview"
import { solveTraversal, type TraversalCreature, type TraversalMover } from "../sheet/traversal-solver"
import {
  type EncounterTraversalRule,
  ROUTE_INTENTS,
  type RouteConstraint,
  type RouteIntent,
  TRAVERSAL_KINDS,
  TRAVERSAL_METHODS,
  type TraversalKind,
  type TraversalMethod,
} from "../sheet/traversal-types"
import type { WorldState } from "../story/world-state"
import type { StoryBeat } from "../story/beats"
import { type CrimeRuntimeState, crimeNote } from "../story/crime-state"
import { heroIdentityTags } from "../story/identity-tags"
import type { TurnCharacter } from "../types/adventure"
import { influenceRollMode, type NpcAttitude, type WorldStateEffects } from "../story/world-state"
import type { Character } from "../types/character"
import { hasFled, isAway, isDead, isDown, isDying, isIncapacitated } from "../utils/turn-actors"
import type { ChosenRoll, FreedMove, MoveAfter, RequiredCast, RequiredFeature } from "../validations/roll-requirement-schema"
import { tryDecideRollPick } from "./roll-requirement-decider"

// An NPC whose action the notes fix rolls nothing. Mara's lift "always happens" unless a hero spots it, yet she rolled
// Sleight of Hand, failed, and the theft the scene turns on never happened.
const NPC_FIXED_OUTCOME =
  "   This character is an NPC. When the encounter instructions say an unopposed narrative action happens automatically unless a hero checks or intervenes, choose no roll for the NPC, but when a hero actively contests, blocks, charms, or resists the NPC with a spell, feature, or opposed action, adjudicate it normally by 5e rules."

// What the game master picks, each from a fixed menu. The engine works out the rest: the bonus from the roller's sheet
// or stat block, the target number from the difficulty's name or the DC the notes print, and the dice.
const rollPickSchema = z.object({
  check: z
    .enum(["none", "attack", "cast", "hide", "short-rest", "long-rest", ...actionIds, ...checkMenuIds])
    .describe(
      'The check\'s id from the menu, "attack" for an attack, "cast" for one of the character\'s own spells, an action of a fight ("hide", "dodge", "help", "dash", "disengage"), or "none" when nothing is rolled'
    ),
  difficulty: z.enum(difficulties).optional().describe("How hard the task is, by name. Needed for every check, save one given a \"dc\""),
  mode: z.enum(rollModes).optional().describe('"advantage" or "disadvantage" when this moment\'s circumstances clearly help or hinder, else "normal"'),
  reason: z.string().max(120).optional().describe("What gives the Advantage or Disadvantage, in a few words"),
  spell: z.string().max(80).optional().describe('For "cast": the id of one of the character\'s own spells, from Their Spells'),
  spellNamed: z
    .string()
    .max(80)
    .optional()
    .describe("The name of a spell the player's words cast, whether or not it is in Their Spells, and whatever \"check\" is. Left out when they cast no spell"),
  components: z
    .array(z.number().int().min(0))
    .max(4)
    .optional()
    .describe('For "cast" of a spell marked "needs": the numbers of Their Valuables that are its material, one for each part it needs, in order'),
  targets: z.array(z.string().max(80)).max(8).optional().describe('For "cast": the ids of everyone the spell is cast on, from Who Is Here or the character\'s own id'),
  ritual: z.boolean().optional().describe('For "cast": true when a spell marked ritual is cast slowly, outside a fight, to spare its slot'),
  fight: z.boolean().optional().describe('For "cast", and for a turn that moves: true when a fight is on in the scene, false when it is not'),
  slot: z.number().int().min(1).max(9).optional().describe('For "cast": the spell slot level, only when the player says they cast it with a higher slot'),
  damageType: z.string().max(20).optional().describe('For "cast": the damage type chosen, for a spell that offers several'),
  weapon: z.string().max(80).optional().describe("For an attack: the id of one of the character's own attacks"),
  thrown: z.boolean().optional().describe('For an attack with a weapon marked "melee or thrown": true when the player\'s words throw it at the target, false when they strike with it in hand'),
  target: z
    .string()
    .max(80)
    .optional()
    .describe(
      'For an attack: the id of who is attacked, from Who Is Here. For "help": the id of the ally helped, or of the enemy an ally will attack. For a social check ("persuasion", "deception", "intimidation", "performance"): the id of who is addressed, from Who Is Here'
    ),
  helps: z.string().max(40).optional().describe('For "help" given to an ally\'s check, or a spell cast for one skill such as Guidance: the id of the skill it is for'),
  readyKind: z.enum(["attack", "spell", "move"]).optional().describe('For "ready": what the character readies — "attack" (uses weapon), "spell" (Action spell, uses spell), or "move"'),
  readyTrigger: z.enum(READY_TRIGGERS).optional().describe('For "ready": what triggers the Reaction — "approaches", "attacks", "casts", or "acts"'),
  bonus: z.string().max(40).optional().describe("The id of one of the character's own Bonus Actions they also use this turn, from Their Bonus Actions"),
  bonusTarget: z.string().max(80).optional().describe("For a Bonus Action given to someone else: their id"),
  bonusTargets: z
    .array(z.string().max(80))
    .max(8)
    .optional()
    .describe("For a Bonus Action spell that takes several creatures: the id of each one it is cast on, from Who Is Here or the character's own id"),
  moveTo: z.string().max(80).optional().describe("Where the character goes before they act: the id of a place, of an opening or of someone here, from Where Things Are"),
  moveAway: z.string().max(80).optional().describe("Instead of moveTo: the id of someone here they back straight away from"),
  unseen: z.boolean().optional().catch(undefined).describe('For "stealth": true when the character themselves means to go unseen or unheard by others here: creeping, slipping past, keeping to the shadows. False when they only do some one thing quietly, or hide something else'),
  staysPut: z.boolean().optional().catch(undefined).describe("True when the words keep them where they are: they stay in their seat, hold still, or look at something from where they stand"),
  moveSpot: z
    .enum(ROOM_SPOTS)
    .optional()
    .describe('A spot within a room they go to: a corner, against a wall, its far side or its middle. "moveTo" names the place whose room, left out for the room they are in'),
  moveStance: z
    .enum(STANCES)
    .optional()
    .catch(undefined)
    .describe('How they stand to "moveTo" when their words say: "beside" it, "behind" it, in its "doorway", "blocking" the way to it, "between" it and "moveAgainst", or "abreast", level with it on their own side and no nearer'),
  moveAgainst: z.string().max(80).optional().describe('Who or what "moveStance" is against: whom they hide behind a thing from, whom they block, or the other of the two they stand between. An id from Where Things Are'),
  moveFeet: z.number().min(0).max(240).optional().describe("How far they go, when they do not go the whole way: a step is 5, and backing off or edging toward something is 10"),
  moveMethod: z
    .enum(["walk", "climb", "vault", "jump", "drop", "crawl", "squeeze", "swim", "fly"])
    .optional()
    .describe("How the character traverses the environment when specified (e.g. 'climb' through a window or up a ladder, 'vault' a rail, 'jump' a gap, 'crawl' under furniture, 'swim' across water, 'fly' aloft)"),
  moveVia: z
    .string()
    .max(80)
    .optional()
    .describe("Explicit environmental route or opening the player chose, by link id or kind (e.g. 'port-window-1', 'window', 'door', 'rope', 'ladder', 'crawlspace'). Preserve this even alongside an attack."),
  routeIntent: z
    .enum(ROUTE_INTENTS)
    .optional()
    .describe("'explicit' when the player committed to a specific route/method, 'conditional' when they asked 'if I can reach...', 'flexible' when they only stated a destination"),
  wantsDash: z.boolean().optional().describe("True when the player explicitly asks to sprint or Dash (even if they also try to attack)"),
  stanceChange: z
    .enum(["stand", "drop-prone", "stay-prone"])
    .optional()
    .describe("Explicit posture change: 'drop-prone' to drop flat on the ground, 'stand' to rise from Prone, 'stay-prone' to crawl without standing"),
  jumpKind: z.enum(["long", "high"]).optional().describe("For an explicit SRD Long Jump ('long') or High Jump ('high')"),
  jumpRunning: z.boolean().optional().describe("For a jump: true if the character takes a 10-foot running start, false for a standing jump"),
  altitude: z.number().min(0).max(240).optional().describe("Target height above the floor in feet when flying or ascending/descending"),
  creativeTraversal: creativeTraversalProposalSchema
    .optional()
    .describe("ONLY when the player invents a creative environmental maneuver not already listed as a route (stacking crates, throwing a rope over a beam, ally boost, breaking floorboards, Mage Hand unlatching a window, freezing water)"),
  moveAfterTo: z
    .string()
    .max(80)
    .optional()
    .describe("Move-Attack-Move: where the character goes AFTER they act (using remaining Speed): the id of a place or someone here, from Where Things Are"),
  moveAfterAway: z
    .string()
    .max(80)
    .optional()
    .describe("Move-Attack-Move: instead of moveAfterTo, the id of someone here they back straight away from AFTER they act"),
  moveAfterSpot: z
    .enum(ROOM_SPOTS)
    .optional()
    .describe('Move-Attack-Move: a spot within a room they move to AFTER they act ("corner", "wall", "far side", "middle")'),
  moveAfterStance: z.enum(STANCES).optional().catch(undefined).describe('Move-Attack-Move: how they stand to "moveAfterTo", as "moveStance"'),
  moveAfterFeet: z.number().min(0).max(240).optional().describe("Move-Attack-Move: how far they move AFTER they act, when they do not use all remaining Speed"),
  cover: z
    .enum(["half", "three-quarters", "total"])
    .optional()
    .describe("For an attack: cover the target has that the story put there and the place does not hold, such as a table just overturned. The game reads walls and furniture itself"),
  harm: z
    .array(
      z.object({
        on: z.enum(["success", "failure", "always"]).describe("The outcome of this roll that does it"),
        target: z.string().max(80).describe("The id of who it happens to: someone from Who Is Here, or the character's own id"),
        kind: z.enum(["damage", "healing", "condition", "end-condition", "stabilize"]),
        size: z.enum(harmSizes).optional().describe("For damage and healing: how much, by name. The game rolls its dice"),
        dice: z.string().max(12).optional().describe('Dice the encounter instructions print for it, as printed: "4d6". They replace the size'),
        type: z.string().max(20).optional().describe("For damage: its type, such as fire, poison, bludgeoning or psychic"),
        cause: z.enum(["fall"]).optional().describe('Set to "fall" when this damage comes from falling, so Feather Fall can react to it'),
        condition: z.string().max(20).optional().describe("For a condition given or ended: its id, such as prone, poisoned or restrained"),
        span: z.enum(conditionSpans).optional().describe("For a condition given: how long it lasts"),
        source: z.string().max(80).optional().describe("For charmed, frightened or grappled: the id of who it comes from"),
      })
    )
    .max(4)
    .optional()
    .describe("For a check or a save whose outcome would itself wound or heal someone, or give or end a condition. Empty for most rolls, and for every attack"),
})

// Someone the roller could attack: anyone else in the scene who is still up.
type Present = Pick<TurnCharacter, "id" | "name"> &
  Partial<Pick<TurnCharacter, "type" | "sheet" | "hitPoints" | "healthPercent" | "dead" | "fled" | "conditions" | "turnEffects" | "spellEffects" | "isComplete" | "actionUsed" | "bonusActionUsed" | "movementUsed" | "position" | "shape" | "deathSaves">> & {
    statBlock?: string
    side?: Side
  }

/** The mutually exclusive primary resolution outcome of a `TurnReading` (shared precedence across PC, AI PC, and NPC orchestrators). */
export type PrimaryReading =
  | { kind: "roll"; roll: ChosenRoll }
  | { kind: "cast"; cast: RequiredCast }
  | { kind: "feature"; feature: RequiredFeature }
  | { kind: "rest"; rest: RestKind }
  | { kind: "action"; action: TakenAction }
  | { kind: "ruling"; ruling: NonNullable<TurnReading["ruling"]> }
  | { kind: "none" }

/** Derive the single primary outcome of a `TurnReading` with canonical precedence. */
export function primaryReadingOf(reading: TurnReading): PrimaryReading {
  if (reading.roll) return { kind: "roll", roll: reading.roll }
  if (reading.cast) return { kind: "cast", cast: reading.cast }
  if (reading.feature) return { kind: "feature", feature: reading.feature }
  if (reading.rest) return { kind: "rest", rest: reading.rest }
  if (reading.action) return { kind: "action", action: reading.action }
  if (reading.ruling) return { kind: "ruling", ruling: reading.ruling }
  return { kind: "none" }
}

/** True when a player move read during exploration starts a fight (an attack, a spell attack, or an action read as a fight). */
export function readingStartsCombat(reading: TurnReading): boolean {
  const primary = primaryReadingOf(reading)
  if (primary.kind === "roll" && ("attack" in primary.roll || "cast" in primary.roll)) return true
  return reading.fight !== false && (primary.kind === "cast" || primary.kind === "roll")
}

/**
 * What a move asked for that the rules do not allow. The text is for the player who chose it. Where that speaks to them,
 * "told" says the same in the third person, for an NPC or a companion whose turn the whole table reads.
 */
export type Refusal = { name: string; text: string; told?: string; revise?: true; alternatives?: string[]; prone?: true }

/** What the game master reads a character's move as: a roll the engine asks for, an action that takes none, or neither. */
export type TurnReading = {
  roll: ChosenRoll | null
  action?: TakenAction
  /** A spell cast that asks for no throw: it is resolved as the move is read, never left waiting on the caster. */
  cast?: RequiredCast
  /** A class feature used as the action that asks for no throw (Channel Divinity), resolved as a cast is. */
  feature?: RequiredFeature
  /**
   * The choices of a class's taken with the turn, by key (../sheet/class-rules `ChoiceRule`): Action Surge's `surge`,
   * one more action, which the attack's `after` already counts. Each is applied as the reading is.
   */
  choices?: Record<string, true>
  /**
   * One of the roller's own Bonus Actions, used beside the action. A spell that takes several creatures names each in
   * `targets`, and one that asks a choice has it in `choice` (Hex's ability).
   */
  bonus?: { feature: string; target?: string; targets?: string[]; choice?: string }
  /** True when the turn's follow-up (such as a non-Nick Light off-hand attack) spends the hero's Bonus Action. */
  spendsBonus?: true
  /** Where the move took the roller before they acted, and the feet it used. */
  move?: Moved
  /** A walk that ended before its goal, or ashore beside a boat, in a judged scene (../sheet/short-walk): the story tells where it got to. */
  short?: ShortWalk
  /** A staged extra approached during exploration, for reply beats without a listener. */
  approached?: string
  roadAction?: RoadAction
  /** Move-Attack-Move: deferred movement taken after the action/attacks finish, using remaining Speed. */
  moveAfter?: MoveAfter
  /** A rest the party takes, which the hero's turn is given to. */
  rest?: RestKind
  /** Something the move asked for that the rules of space do not allow, to be told in the story: an attack out of reach. */
  ruling?: Refusal
  /** The whole turn was a spell's to rule (../sheet/ruled-turns), so nothing the player wrote for it happened. */
  ruledTurn?: true
  /** Persistent dynamic traversal link or environmental modification created by validated creative adjudication. */
  worldObjectUpsert?: WorldObject
  /** Persistent ground surface (e.g. frozen ice bridge) created by validated creative adjudication. */
  surfaceAdd?: SurfaceRegion
  /** Voluntary Prone posture change ("drop-prone" | "stand" | "stay-prone"). */
  stanceChange?: "stand" | "drop-prone" | "stay-prone"
  /** True when Freedom of Movement spent 5 ft to escape a nonmagical Grapple/Restraint before moving. */
  freedomEscape?: true
  /** One who is hidden made a sound louder than a whisper this turn, which gives them away (../sheet/hiding `heard`). */
  loud?: true
  /** One who was hidden gave it up: they came out where others here see them. */
  shown?: true
  /** The caster explicitly drops or lets go of Concentration on their held spell this turn (free, no action). */
  dropConcentration?: true
  /**
   * No fight is on in the scene, as the game master read it. A move then draws no Opportunity Attack
   * (../sheet/reactions `moveWithReactions`). Unset when a fight is on, or when the read did not say.
   */
  fight?: false
  /** The SRD spell the player's words cast, as the game master read them, whether or not the hero can cast it. */
  named?: { id: string; name: string; inFight?: true }
  /** A lock opened automatically with a carried key (no roll needed). */
  autoUnlock?: { state: HazardRuntimeState; beat: StoryBeat; worldEffects?: WorldStateEffects }
  /** An engine-checked puzzle attempt resolved deterministically without a dice roll (riddle, sequence, item-slot, or free inspect). */
  puzzleAttempt?: PuzzleAttempt
  /** An engine-tracked interactive prop action (open/close/loot/lock/unlock/pull/read) resolved deterministically. */
  propAttempt?: PropAttempt
  /** An engine-tracked mundane or object light action (light/extinguish/hood/unhood/cover/uncover/drop/pickup). */
  lightAttempt?: LightAttempt
}

// How a spell that stays on the floor is put, for the read's list of spells: a wall across the way to the one named, or
// a thing in a space beside them. One whose area is centred on the one named is "an area" already.
const stayWords = (spellId: string): string[] => {
  const stays = spellRule(spellId)?.stays
  if (stays?.wall) return [`a wall ${stays.wall.across === "through" ? "through" : "just before"} the one named, across the way to them`]
  return stays?.beside ? ["put beside the one named"] : []
}

// What the story is told when a Hide has nowhere to be made.
const noCover = (name: string | undefined) => ({ name: "No Cover", text: `${name ?? "They"} can find nothing to hide behind within reach, out of every enemy's sight. No Hide is made.` })

const MENU = (kind: "skill" | "ability" | "save") =>
  checkMenu
    .filter((entry) => entry.check.kind === kind)
    .map((entry) => `   - ${entry.id}: ${entry.name}. ${entry.uses}.`.replace(/\.\.$/, "."))
    .join("\n")

// A spell the player says their hero casts that the read did not cast. The read takes it for no spell, and the story
// used to tell it cast all the same with nothing coming of it: Lyra "casts Shocking Grasp on him", a cantrip she lacks,
// and Reinhard took no harm. Lyra's second Magic Missile, with no slot left, struck Reinhard with "stinging bolts" that
// did nothing. It is told now that she does not know it, or why she cannot cast it, and no spell is cast.
// The read names the spell the words cast, in "spellNamed", and it is found here by its name. A pattern on the player's
// words once found it, and missed "fire a magic missile" and took "cast the light of my lantern" for Light.
const plainName = (s: string) => s.trim().toLowerCase().replaceAll("’", "'")
const spellsByName = new Map([...spellById.values()].flatMap((spell) => [[plainName(spell.name), spell] as const, [spell.id, spell] as const]))
/** The SRD spell a name is, by its name or id. */
export function spellCalled(name: string | undefined): { id: string; name: string } | undefined {
  const spell = name ? spellsByName.get(plainName(name)) : undefined
  return spell ? { id: spell.id, name: spell.name } : undefined
}
// What a model writes for no spell at all, where it should have left the name out.
const NO_NAME = new Set(["", "none", "null", "n/a", "no", "unknown"])
/** A spell named that is not in the SRD, which no hero knows. */
const spellUnheardOf = (name: string | undefined): { id: string; name: string } | undefined =>
  name === undefined || NO_NAME.has(plainName(name)) ? undefined : { id: `unknown:${plainName(name)}`, name: name.trim() }
// A spell with no one here to take it, as it is told. Charm Person on a pot-seller in the crowd has no one to save
// against it, and the player's cast would go unanswered.
const noTarget = (spell: { name: string }) => ({ name: "No Target", text: `${spell.name} must be cast on someone with a part in this scene. It is not cast, and nothing is spent.` })
// A route refused, told of one no player moves. The advice beside it is written to the player who chose the route.
const routeTold = (name: string | undefined, why: string): string => {
  const who = name ?? "They"
  if (why === "Needs Dash") return `${who} would have to take the Dash action to get that far this turn.`
  if (why === "Out Of Reach") return `${who} cannot get that far this turn.`
  return `${who} cannot get through that way.`
}

// The spell named is the read's own word to this step, and is not passed on.
function withUnknownSpell(character: Character, { named, ...read }: TurnReading, sight?: SightContext, urgent?: boolean): TurnReading {
  if (read.ruling || read.cast || (read.roll && "cast" in read.roll) || read.bonus || !("sheet" in character) || !character.sheet) return read
  if (!named) return read
  const caster = character as Parameters<typeof spellsOf>[0]
  const known = spellsOf(caster).find((k) => k.spell.id === named.id)
  // A spell a hero cannot cast at all is refused before the turn is spent, as a second Action is: Wrenna, out of slots,
  // lost her whole turn to a Cure Wounds beside a dying friend.
  const again = "type" in character && character.type === "pc" ? { revise: true as const } : {}
  if (!known) return { ...read, ruling: { name: "Not Their Spell", text: `${character.name} does not know ${named.name}. The spell is not cast.`, ...again } }
  // One they know and cannot pay for now: no slot left of its level or above, or One with Shadows in bright light.
  const cost = castCost(caster, named.id, false, undefined, false, false, sight)
  if ("problem" in cost) return { ...read, ruling: { name: "Cannot Cast", text: `${cost.problem} The spell is not cast.`, ...again } }
  // A known 1-minute+ spell refused by the GM during a fight or urgent standoff still gets the engine's explicit ruling.
  const asActionFeature = !!known.given?.asAction || known.from === "pact-of-the-chain"
  const slow = !asActionFeature ? longCasting(known.spell) : undefined
  if (slow && named.inFight) return { ...read, ruling: { name: "Too Long For A Fight", text: `${known.spell.name} takes ${slow} to cast, and cannot be cast while a fight is on. The spell is not cast.`, ...again } }
  if (slow && urgent) return { ...read, ruling: { name: "Not Enough Time", text: `${known.spell.name} takes ${slow} to cast, and there is no time for it in this brief moment. The spell is not cast.`, ...again } }
  // One they know and can pay for, left uncast because it was aimed at someone with no part here: the read may say so
  // with no check, as well as with a cast on no one. One that does harm may be aimed at a thing, and is let be.
  const { spell } = known
  const takes = spellLabel(spell) !== "told" && !!(spell.saves || spell.healing || spell.conditions || spellRule(spell.id)?.held?.away) && !spell.damage && !spell.attack
  if (takes && !read.roll && !read.feature && !read.worldObjectUpsert && !read.surfaceAdd) return { ...read, ruling: { ...noTarget(spell), ...again } }
  return read
}

export function createRollRequirementService(ports: GmPorts) {
  const generateObject = ports.llm.generateObject.bind(ports.llm)
  type Options = {
    encounterInstructions?: string
    encounterIntro?: string
    narrativeContext?: string
    // Everyone in the scene. The roller can attack any of the others who is still up.
    present?: readonly Present[]
    // Hidden heroes the roller has never met: a Search may find them (../sheet/strangers).
    strangers?: readonly string[]
    // The encounter's floor. With it and a position, the roller moves before they act, and reach and range are measured.
    floor?: EncounterFloor
    // Explicit encounter mode: in "combat" a fight is always on; in "exploration" moves are out-of-fight unless attacking.
    encounterMode?: EncounterMode
    // Authored encounter round budget: a tight budget (<= 2) marks an urgent standoff where 1-minute+ spells cannot finish.
    roundBudget?: number
    // Whether the party has already completed a Long Rest in this encounter / day window (SRD 5.2.1 once per 24 hours).
    recentLongRest?: boolean
    // Authored ambient encounter lighting ("sunlight" | "bright" | "dim" | "dark"). Defaults to "bright" when omitted.
    lighting?: Lighting
    // Authored clickable features on this encounter's stage, handed to the GM so stage and rulings agree.
    hotspots?: readonly ActiveHotspot[]
    // Structured target clicked on the stage before sending, if any.
    target?: ReplyTarget
    // Engine-tracked 5e 2024 SRD NPC attitudes keyed by NPC id (applied to Persuasion/Influence checks).
    attitudes?: Record<string, NpcAttitude>
    // The story has them hurry there, so they leap a gap in the way sooner than go far round it (../sheet/moves `leaps`).
    hurries?: boolean
    // The encounter has a judge block (../story/judged), which reads the story for where everyone is.
    judged?: true
    // In one: the place the story's own words leave the roller at, which may still be in writing.
    ends?: string | Promise<string | undefined>
    // Authored encounter locks, traps, hidden secrets, traversal rules, and pickpocketable NPC pockets, plus current runtime state.
    encounterId?: string
    encounter?: EncounterHazards & { traversal?: readonly EncounterTraversalRule[] }
    hazards?: HazardRuntimeState
    crime?: CrimeRuntimeState
    // Engine-tracked persistent world objects (lit torches/lanterns, Arcane Locks, deployed structures, Mage Hand, dynamic traversal links).
    worldObjects?: WorldObjectsState
    // Engine-tracked world state for dynamic traversal links, toggles, and conditional pockets.
    worldState?: Partial<WorldState>
    // Current elapsed adventure clock in seconds for remaining burn/ward duration annotations.
    nowSeconds?: number
  }
  /** The roll a move asks for, where only the roll is wanted: an action that takes none is read as no roll. */
  const getRollRequirementForAction = async (action: string, character: Character, options?: Options): Promise<ChosenRoll | null> => (await readAction(action, character, options)).roll

  /**
   * The read of a move, with what a Bonus Action taken beside it adds once the rest is settled. One that leaves a roll
   * to follow (Cunning Action's Hide, the Stealth check of the Hide action) has it made after the turn's own roll, or as
   * the roll when the turn has none. One that is taken holding still (Steady Aim) cannot be taken with a move.
   */
  async function readAction(action: string, character: Character, options?: Options): Promise<TurnReading> {
    // A turn a spell rules (Command's word, Fear's flight) is taken by its rule, whatever was asked (../sheet/ruled-turns).
    const ruled = "id" in character ? ruledReading(character, (options?.present ?? []) as Parameters<typeof ruledReading>[1], options?.floor) : undefined
    if (ruled) return { ...ruled, ruledTurn: true }
    const self = "id" in character ? character.id : undefined
    const sightCtx: SightContext = {
      lighting: options?.lighting,
      present: options?.present as readonly SightCreature[] | undefined,
      worldObjects: options?.worldObjects,
    }
    const urgent = options?.roundBudget !== undefined && options.roundBudget <= 2
    const read = withUnknownSpell(character, await readPicked(action, character, options), sightCtx, urgent)
    // One who is hidden and loud is heard before they act. An attack or a spell of the same turn is read again as made
    // in plain sight, so it takes no Advantage from a hiding that is over.
    const struck = !!read.cast || (!!read.roll && ("attack" in read.roll || "cast" in read.roll))
    const seen = read.loud && struck && self ? (found(character as Hider) as Character) : undefined
    let reading: TurnReading = seen
      ? { ...withUnknownSpell(character, await readPicked(action, seen, { ...options, present: options?.present?.map((other) => (other.id === self ? (found(other as Hider) as Present) : other)) }), sightCtx, urgent), loud: true as const }
      : read
    const withAfterMove = (done: TurnReading): TurnReading => {
      if (!done.moveAfter) return done
      const primary = primaryReadingOf(done)
      switch (primary.kind) {
        case "roll":
          return { ...done, roll: { ...primary.roll, after: { ...primary.roll.after, moveAfter: done.moveAfter } } }
        case "cast":
          return { ...done, cast: { ...primary.cast, after: { ...primary.cast.after, moveAfter: done.moveAfter } } }
        case "feature":
          return { ...done, feature: { ...primary.feature, after: { ...primary.feature.after, moveAfter: done.moveAfter } } }
        default:
          return done
      }
    }
    const rule = bonusRuleFor(character, reading.bonus?.feature)
    if (rule?.still && (reading.move || reading.moveAfter)) {
      const { bonus: _, ...rest } = reading
      return withAfterMove(rest)
    }
    const follow = followRule(rule?.follow)
    // One that strikes after the action's attacks (Flurry of Blows) goes with an attack, and beside anything else it is dropped.
    if (follow?.attack) {
      if (reading.roll && "attack" in reading.roll) return withAfterMove({ ...reading, roll: { ...reading.roll, after: { ...reading.roll.after, [follow.key]: true } } })
      const { bonus: _, ...rest } = reading
      return withAfterMove(rest)
    }
    // A Hide taken with a Bonus Action needs somewhere to hide, as the action does, and goes into cover for it with the
    // Speed the turn has left: after the turn's own roll, since the Hide follows it, or at once when there is none.
    // Poppen, in the open 23 feet from the crates, hides and shoots Alaric: he shoots, slips behind them and hides.
    const floor = options?.floor
    if (follow?.key === "hide" && self && floor && character.position) {
      const others = (options?.present ?? []).filter((other) => other.id !== self && !isDead(other) && !hasFled(other))
      const from = hidesFrom(character, others)
      const stood = { ...withMove(character, reading.move), id: self, movementUsed: ((character as TurnCharacter).movementUsed ?? 0) + (reading.move?.feet ?? 0) }
      const after = reading.moveAfter
      const extra = after?.extra ?? (reading.fight === false ? OUT_OF_FIGHT_FEET : undefined)
      const into = takeMove({
        floor,
        mover: stood,
        others,
        ask: after ? { to: after.to, spot: after.spot, stance: after.stance } : {},
        hide: { from },
        ...(after?.dash ? { dash: true } : {}),
        ...(extra ? { extra } : {}),
        lighting: options?.lighting,
      })
      if (into && reading.roll) reading = { ...reading, moveAfter: { ...after, ...(extra ? { extra } : {}), ...(reading.fight === false ? { fight: false as const } : {}), hide: true } }
      else if (into && !reading.move && !after && !reading.cast && !reading.feature) reading = { ...reading, move: into }
      else if (!mayHide({ floor, mover: stood, others, from, lighting: options?.lighting })) {
        const { bonus: _, ...rest } = reading
        return withAfterMove({ ...rest, ruling: rest.ruling ?? noCover(character.name) })
      }
    }
    const first = follow?.first && self ? follow.first({ ...character, id: self } as InScene) : undefined
    if (!follow || !first) return withAfterMove(reading)
    const key = follow.key
    const primary = primaryReadingOf(reading)
    switch (primary.kind) {
      case "roll":
        if ("check" in primary.roll && primary.roll.rollType === first.rollType) return withAfterMove(reading)
        return withAfterMove({ ...reading, roll: { ...primary.roll, after: { ...primary.roll.after, [key]: true } } })
      case "cast":
        return withAfterMove({ ...reading, cast: { ...primary.cast, after: { ...primary.cast.after, [key]: true } } })
      case "feature":
        return withAfterMove({ ...reading, feature: { ...primary.feature, after: { ...primary.feature.after, [key]: true } } })
      case "rest":
        return withAfterMove(reading)
      case "action":
      case "ruling":
      case "none":
        return withAfterMove({ ...reading, roll: first as ChosenRoll })
    }
  }

  async function readPicked(action: string, character: Character, options?: Options): Promise<TurnReading> {
    const { encounterInstructions = "", encounterIntro = "", narrativeContext = "" } = options || {}
    const self = "id" in character ? character.id : undefined
    // Anyone here and not dead may be attacked, one down at 0 hit points too: a dying hero, or a Troll that may rise
    // again. Where no one is named, only one still standing is taken. One who is Charmed cannot attack the charmer, unless an aura makes the charm have no effect (Aura of Devotion).
    const targets = (options?.present ?? []).filter((other) => other.id !== self && !isDead(other) && !hasFled(other) && !cannotAttack(character, other, options?.present))
    const standing = targets.filter((other) => !isDown(other))
    // Where the roller stands, when the encounter has a floor: project dynamic encounter traversal rules,
    // locks/props/secrets, world flags, and worldObjects onto the floor so every check sees live geometry.
    const floor = options?.floor
      ? effectiveFloor(options.floor, {
          encounterId: options?.encounterId,
          encounter: options?.encounter,
          characters: options?.present,
          hazards: options?.hazards,
          worldObjects: options?.worldObjects,
          worldState: options?.worldState,
          nowSeconds: options?.nowSeconds,
        })
      : undefined
    const visibleLinks = floor ? visibleTraversalLinks(floor) : []
    const visibleViaChoices = [...new Set([...visibleLinks.map((l) => l.id), ...visibleLinks.map((l) => l.kind)])]
    const mover = self && floor && character.position ? { ...character, id: self } : undefined
    const inRiver = Boolean(floor?.waterRecovery && character.position && inWater(floor.water, character.position))
    const others = (options?.present ?? []).filter((other) => other.id !== self && !isDead(other) && !hasFled(other))
    // The movement solver can approach a staged bystander without making them a combat target.
    const extras = floor
      ? castHotspots(options?.hotspots, floor.cast, (id) => floor.places.some((p) => p.id === id))
          .filter((h) => !options?.present?.some((c) => c.id === h.id))
          .map((h) => ({ id: h.id, name: h.label, position: floor.cast.find((c) => c.id === h.id)!.at }))
      : []
    const onFloor = extras.length ? [...others, ...extras] : others
    // Who hides from the roller (../sheet/hiding): looking for them is the Search action, a Perception check against
    // the hider's Stealth total.
    const seeker = self ? ({ ...character, id: self } as Hider) : undefined
    const hiders = seeker ? [...hiddenFrom(seeker, others as Hider[]), ...(others as Hider[]).filter((other) => options?.strangers?.includes(other.id))] : []
    // Those a spell holds away for now (Banishment, Maze): no one's target until they return, and told so when named.
    const awayNow = (options?.present ?? []).filter((other) => other.id !== self && !isDead(other) && isAway(other))
    const notHere = (other: Present, undone: string) => ({ name: "Not Here", text: `${other.name} is away, out of the encounter until the spell that took them ends. ${undone}` })
    // The shape another holds (Wild Shape, Polymorph), so words like "the giant ape" find them in Who Is Here.
    const formWord = (other: Present) => {
      const held = shapeOf(other)
      return held ? `in the shape of a ${held.name}` : ""
    }
    const feetAway = (other: Present) => {
      const feet = mover ? feetBetween(mover, other) : undefined
      return feet === undefined ? undefined : `${Math.round(feet)} feet away`
    }
    // Who a creature is attached to that the roller may pull off as their action: themselves, or an ally within 5 feet (../sheet/hit-riders).
    const beside = (other: Present) => {
      const feet = mover ? feetBetween(mover, other) : undefined
      return feet === undefined || attackReach({ distance: feet, reach: 5 }) !== "out"
    }
    const freeable = [{ ...character, id: self ?? "" }, ...others.filter((other) => sameSide(other, character) && beside(other))].filter((other) =>
      other.turnEffects?.some((effect) => effect.id === "attached")
    )
    // An Unarmed Strike's Grapple and Shove, as the action, on an enemy or a bystander, as an attack may be, that may be
    // one size larger at most (../sheet/holds). Thalbern shoved Barok, a bystander until then, and it was rolled as a punch.
    const holdFoes = canHold(character) && !isIncapacitated(character) ? standing.filter((other) => !sameSide(other, character)) : []
    const holdOptions = HOLD_IDS.filter((id) => holdFoes.some((other) => !holdBarred(id, { ...character, id: self }, other, options?.present ?? [])))
    // The magic items a hero may hand to another hero within 5 feet as their action, and who may take them (../sheet/loot).
    const owned: readonly OwnedItem[] = "type" in character && character.type === "pc" ? (character.sheet?.items ?? []) : []
    const takers = owned.length ? others.filter((other) => other.type === "pc" && "sheet" in other && !!other.sheet && sameSide(other, character) && beside(other)) : []
    const givable = takers.length ? owned.map((entry) => ({ id: menuId(entry), name: itemName(entry) })) : []
    const actionUsed = Boolean((character as { actionUsed?: boolean }).actionUsed)
    const bonusActionUsed = Boolean((character as { bonusActionUsed?: boolean }).bonusActionUsed)
    const lightOffHands = actionUsed ? [] : offHandWeaponsFor(character)
    const canNick = hasNickPairing(character, self)
    const offersOffHand = lightOffHands.length > 0
    const conditions = conditionWords(character)
    const form = shapeOf(character)
    const attacks = attacksOf(character)
    const aid = bonusActionUsed ? [] : others.flatMap((other) => aidPotions(character, other).map((entry) => ({ ...entry, patient: other.id })))
    const bonusActions = bonusActionUsed ? [] : [...bonusActionsOf(character), ...aid].filter(usable)
    // The attacks the hero has once a Bonus Action that changes them is taken (Wild Shape's form), by its id.
    const becoming = bonusActions.flatMap((entry) => {
      const becomes = bonusRuleFor(character, entry.id)?.becomes
      if (!becomes) return []
      const after = becomes(character)
      return [{ id: entry.id, attacks: attacksOf(after), casts: !classCastingBar(after) && spellsOf(after).length > 0 }]
    })
    // Those that change whether the hero can cast this turn, since a cast beside one is made in the shape it leaves them.
    const castsNow = !classCastingBar(character)
    const castingChanged = becoming.filter((entry) => entry.casts !== castsNow)
    const castWith = castingChanged.filter((entry) => entry.casts).map((entry) => entry.id)
    const castNotWith = castingChanged.filter((entry) => !entry.casts).map((entry) => entry.id)
    const shapeCasting = castingChanged.length
      ? `     A spell cast the same turn as a Bonus Action that changes their shape is cast in the new shape.${castWith.length ? ` In their present shape they cannot cast, and with ${castWith.join(" or ")} first they can: then "bonus" is ${castWith.map((id) => `"${id}"`).join(" or ")} and "check" is "cast", with a spell from Their Spells.` : ""}${castNotWith.length ? ` With ${castNotWith.join(" or ")} they cannot cast any spell this turn, so beside one of those no spell is cast.` : ""}\n`
      : ""
    const attackWords = (list: readonly (typeof attacks)[number][]) =>
      list
        .map((attack) => {
          // What the hero has left to shoot or throw with it (../sheet/ammunition).
          const left = stockWords(character, attack)
          return `${attack.id} (${attack.name}, ${attack.kind === "melee-or-ranged" ? "melee or thrown" : attack.kind}${left ? `, ${left}` : ""})`
        })
        .join(", ") || "none"
    // A weapon with none in hand or nothing left to shoot. Read as no check at all, the player was told nothing.
    const spent = attacks.filter((attack) => isOutOf(character, attack))
    const spentWords = spent.length
      ? ` An attack with ${spent.map((attack) => attack.id).join(" or ")} is still "check": "attack" with that "weapon", though none is left: the game sees whether one lies close enough to pick up, and tells the player when the attack cannot be made.`
      : ""
    // The choices of a hero's class the player makes in the moment, each only while it can be used (../sheet/classes).
    const hero = "type" in character && character.type === "pc"
    const choices = hero
      ? choiceRules().flatMap((rule): { rule: ChoiceRule; values: readonly string[] | true }[] => {
          const values = rule.offer(character)
          return values === undefined ? [] : [{ rule, values }]
        })
      : []
    // The actions of the roller's stat block that are a save (a breath weapon), those it can take now: an NPC's own, or
    // the Beast's a hero holds with Wild Shape (../sheet/stat-block-actions).
    const blockActions = blockActionsOf(character)
    // What the roller's class tells them of another, beside them in Who Is Here: a Hunter's Lore.
    const sees = (other: Present) => (self ? seesRules().map((rule) => rule({ ...character, id: self }, other)) : [])
    // A spell cast as a Reaction (Shield, Counterspell) is cast only when its trigger is offered, never on a turn.
    const knownSpells = spellsOf(character).filter((known) => castableOnTurn(known.spell))
    // Their spells that teleport them (../sheet/spell-rules `teleports`), for the read's word on moving.
    const leapers = knownSpells.filter((known) => spellRule(known.spell.id)?.teleports).map((known) => known.spell.name)
    // The spells the caster holds and may use again this turn with no cost: Spiritual Weapon's attack, Heat Metal's burn, Vampiric Touch.
    const held = self ? againOf({ ...character, id: self }) : []
    const heldBonus = bonusActionUsed ? [] : held.filter((entry) => entry.takes === "bonus-action")
    // The feature by which a spell of an action is cast with the Bonus Action (Quickened Spell), for a hero who has one.
    const quickens = (known: (typeof knownSpells)[number]) => (known.spell.castingTime.unit !== "bonus-action" && !known.bonusAction ? classBonusCast(character, known.spell) : undefined)
    // The spells of theirs that take a Bonus Action and can be paid for now, a stat block's cast as one among them, and
    // those a feature lets them cast with one. One they hold is used again, not cast. One cast by a feature used as the
    // action (Divine Intervention) is not.
    const bonusSpells = bonusActionUsed
      ? []
      : knownSpells.filter((known) => {
          if ((known.spell.castingTime.unit !== "bonus-action" && !known.bonusAction && !quickens(known)) || held.some((entry) => entry.spell.id === known.spell.id)) return false
          const paying = castCost(character, known.spell.id)
          return !("problem" in paying) && !(paying.cost.kind === "free" && paying.cost.feature === known.given?.feature)
        })
    // The spells of theirs that ask a choice as they are cast (../sheet/spell-rules `choice`): Hex's ability, Chromatic
    // Orb's damage type. The read asks each in its field, and only where the caster has one.
    const choosing = knownSpells.flatMap((known) => {
      const asked = spellRule(known.spell.id)?.choice
      return asked ? [{ spell: known.spell, asked }] : []
    })
    const knowsPlaneShift = knownSpells.some(({ spell }) => spell.id === "plane-shift")
    const spellChoices = [...new Set(choosing.flatMap(({ asked }) => (asked.field === "spellChoice" ? asked.values : [])))]
    const slots = slotsLeft(character)
    // What kind of spell each is, so the game master knows who it is cast on. One the game does not run is told by the
    // game master from its text, and one it runs in part has the rest told.
    const spellKind = (spell: (typeof knownSpells)[number]["spell"]) => {
      const label = spellLabel(spell)
      if (label === "told") return "told by the game master"
      const kind = spell.attack
        ? "a spell attack"
        : spellRule(spell.id)?.weaponStrike
          ? "a weapon attack using spellcasting ability"
          : spell.saves
          ? "its targets save"
          : spell.healing
            ? "heals"
            : spell.damage
              ? "strikes with no roll"
              : spellRule(spell.id)?.summons
                ? "calls a creature to the caster's side, cast on no one"
                : endsThings(spell.id)
                  ? "ends a condition or a spell on its target"
                  : "lasts on its target"
      return label === "partly" ? `${kind}, the rest told by the game master` : kind
    }
    const casterLevel = character.sheet?.level ?? 1
    // Spells a magic item casts, and those of them the hero can also cast by their own means.
    const itemSpells = knownSpells.filter((known) => known.item)
    const eitherWay = itemSpells.some((known) => !known.itemOnly)
    // The features that cast spells with no slot (Divine Intervention), by name.
    const givers = [...new Set(knownSpells.flatMap((known) => (known.given ? [known.given.name] : [])))]
    // A hero pays a costly Material component from their pack (../sheet/costly-materials). A stat block needs none.
    const paysMaterials = !!character.sheet && character.type !== "npc"
    const needing = paysMaterials ? knownSpells.filter((known) => !known.itemOnly && !spellRule(known.spell.id)?.weaponStrike && !classSkipsMaterial(character, known.spell) && costlyMaterial(known.spell)) : []
    const spellLines = knownSpells.map((known) => {
      const limit = targetLimit(known.spell, known.spell.level, casterLevel, character)
      const long = longCasting(known.spell)
      const notes = [
        known.cantrip ? "cantrip" : `level ${known.spell.level}`,
        spellKind(known.spell),
        ...(long ? [`takes ${long} to cast`] : []),
        // On a floor an area takes whoever stands in it, so its count is not the game master's to keep.
        // A spell that makes several areas (Meteor Swarm) is aimed at as many, one named for each.
        ...(mover && areaOfSpell(known.spell) ? [areasOf(known.spell) > 1 ? `${areasOf(known.spell)} areas, each centred on one named` : "an area"] : limit > 1 ? [`up to ${limit} creatures`] : []),
        // What stays on the floor where it is put (../sheet/spell-rules `stays`): a wall across the way to the one named, or a thing beside them.
        ...(mover ? stayWords(known.spell.id) : []),
        ...(known.ritual ? [known.prepared ? "ritual" : "ritual only"] : []),
        ...(known.free > 0 ? [`${known.free} free`] : []),
        // A feature's casting with no slot (Divine Intervention).
        ...(known.given ? [`${known.prepared ? "or " : ""}by ${known.given.name}`] : []),
        ...(known.atWill
          ? [known.selfOnly ? (known.needsDimOrDark ? "at will on themselves with no slot, only in Dim Light or Darkness" : "at will on themselves with no slot") : "at will with no slot"]
          : []),
        // A spell a magic item casts, with what it spends (../sheet/item-use).
        ...(known.item ? [`${known.itemOnly ? "" : "or "}${itemCastingWords(known.item)}`] : []),
        ...(needing.includes(known) ? [`needs ${costlyMaterial(known.spell)!.text}`] : []),
      ]
      return `${known.spell.id} (${known.spell.name}, ${notes.join(", ")})`
    })
    // The dead still here, for a caster with a spell cast on the dead (../sheet/spell-rules `takesDead`: Raise Dead).
    const raising = knownSpells.filter((known) => spellRule(known.spell.id)?.takesDead)
    const deadHere = raising.length ? (options?.present ?? []).filter((other) => other.id !== self && isDead(other)) : []
    const casts = spellcastingAbilityOf(character)
    const lostSenses = lostSensesOf(character)
    const lighting = options?.lighting
    const sightCtx: SightContext = { lighting, present: options?.present as readonly SightCreature[] | undefined, worldObjects: options?.worldObjects }
    const sightLevel = obscurementAround(character as SightCreature, (options?.present ?? [character]) as readonly SightCreature[], lighting, options?.worldObjects)
    const askRequires: SenseRequirement[] = [...new Set([...lostSenses, ...(sightLevel !== "clear" ? (["sight"] as const) : [])])]
    const senses = senseWords(character as SightCreature)
    const hasLightMagic = (options?.present ?? []).some((p) => (p.spellEffects ?? []).some((e) => ["darkness", "daylight", "light", "darkvision", "see-invisibility"].includes(e.spell)))
    const lightingLine = lighting || hasLightMagic ? lightingWords(lighting, options?.present as readonly SightCreature[] | undefined) : undefined
    const worldObjLines = options?.encounterId ? worldObjectsPromptLines(options.worldObjects, options.encounterId, options.nowSeconds ?? 0) : []
    const worldObjBlock = worldObjLines.length ? `Active World Objects:\n${worldObjLines.join("\n")}\n` : ""
    const carriedLights = carriedLightGearOf(character.sheet)
    const sceneLightObjects = options?.encounterId ? activeLightObjectsOf(options.worldObjects, options.encounterId) : []
    const lightPromptBlock =
      carriedLights.length || sceneLightObjects.length
        ? `   - LIGHT SOURCES (mundane & object lights, resolved by the engine with no roll):${
            carriedLights.length ? ` Carried light gear: ${carriedLights.map((g) => `${g.id} (${g.name})`).join(", ")}.` : ""
          }${
            sceneLightObjects.length
              ? ` Scene light objects: ${sceneLightObjects.map((o) => `${o.id} (${o.name}${o.lit === false ? ", extinguished" : o.covered ? ", covered/hooded" : ", lit"})`).join(", ")}.`
              : ""
          } When the character lights a carried torch/lantern/lamp/candle, lowers/raises a hooded lantern's hood, extinguishes, covers/uncovers, drops, or picks up a light source, set "lightAction" ("light", "extinguish", "hood", "unhood", "cover", "uncover", "drop", "pickup") along with "lightItem" (for "light") or "lightObject" (for an existing light object), and set "check" to "none" unless they also take another check/action.\n`
        : ""
    const contextLines = [
      `Name: ${character.name}`,
      `Archetype: ${character.archetype}`,
      `Race: ${character.race}`,
      conditions ? `Conditions: ${conditions}` : undefined,
      inRiver
        ? `In the river: ${character.name} is in the water and must spend this turn swimming to shore or climbing back aboard (set "moveTo" to the dry place they make for); they cannot cast spells or attack while in the water.`
        : undefined,
      senses ? `Senses: ${senses}` : undefined,
      // A Beast's shape the hero holds (Wild Shape): they act in its body (../sheet/shape).
      // A class feature may let them cast in it (Beast Spells), save for a spell it still bars.
      form ? `Shape: a ${form.name}, a Beast form they have taken. They fight with its attacks, and ${classCastingBar(character) ? "cannot cast spells" : "can still cast spells"}.` : undefined,
      // What an NPC is written to be able to do beyond its stat block's spells, in words. It is no spell the game rolls.
      !character.sheet && character.spells && character.spells.length > 0 ? `Other magic, in the story's words: ${character.spells.map((entry) => entry.name).join(", ")}` : undefined,
      casts ? `Spellcasting ability: ${abilityById.get(casts)?.name}` : undefined,
      character.skills && character.skills.length > 0 ? `Skills: ${character.skills.join(", ")}` : undefined,
      character.equipment && character.equipment.length > 0 ? `Equipment: ${character.equipment.map((e) => `${e.name}${e.description ? ` (${e.description})` : ""}`).join(", ")}` : undefined,
      // The magic items the hero owns, each with what the game runs of it and the text of what it does not (../sheet/items).
      character.sheet?.items?.length
        ? `Magic Items:\n${itemWords(character.sheet)
            .map((line) => `- ${line}`)
            .join("\n")}`
        : undefined,
      character.specialAbilities && character.specialAbilities.length > 0 ? `Special Abilities: ${character.specialAbilities.join(", ")}` : undefined,
      (() => {
        const tags = heroIdentityTags(character as TurnCharacter)
        const parts = [
          tags.species ? `Species=${tags.species}` : "",
          tags.classes.length ? `Class=${tags.subclasses.length ? `${tags.classes.join("/")} (${tags.subclasses.join("/")})` : tags.classes.join("/")}` : "",
          tags.background ? `Background=${tags.background}` : "",
          tags.people ? `Origin=${tags.people}` : "",
        ].filter(Boolean)
        return parts.length ? `Identity Tags: ${parts.join(", ")}` : undefined
      })(),
      character.background ? `Background: ${character.background}` : undefined,
      character.personality ? `Personality: ${character.personality}` : undefined,
      actionUsed || bonusActionUsed
        ? `Spent This Turn: ${[actionUsed ? "Action (already spent; still classify any attempted Action such as attack, dodge, help, or an Action spell normally so the engine enforces the refusal — only Movement or an unused Bonus Action can resolve)" : "", bonusActionUsed ? "Bonus Action (already spent; cannot take another Bonus Action this turn)" : ""].filter(Boolean).join("; ")}`
        : undefined,
    ].filter(Boolean)
    const characterContext = contextLines.length > 0 ? `Character Context:\n${contextLines.join("\n")}\n` : ""

    const dcs = printedDcs([encounterInstructions, ...(options?.hotspots ?? []).map((spot) => spot.note ?? "")].join("\n"))
    const encounterStableContext =
      `${encounterIntro ? `Encounter Intro:\n${encounterIntro}\n` : ""}` +
      `${encounterInstructions ? `Encounter Instructions:\n${encounterInstructions}\n` : ""}`

    const turnVolatileContext =
      `${lightingLine ? `${lightingLine}\n` : ""}` +
      `${worldObjBlock}` +
      `${narrativeContext ? `Recent Narrative Context:\n${narrativeContext}\n` : ""}`

    const hasBonusOptions = bonusActions.length > 0 || bonusSpells.length > 0 || heldBonus.length > 0 || aid.length > 0
    const bonusActionsBlock = hasBonusOptions
      ? `   - BONUS ACTIONS: beside the action above, the character may use one of their own Bonus Actions in the same turn. Set "bonus" to its id only when their words plainly use it, and leave it out otherwise. One given to someone else takes "bonusTarget", that ally's id.
${aid.map((a) => `     To administer ${a.patient}'s own healing potion, use bonus "${a.id}" with bonusTarget "${a.patient}" and move beside them. This is never "give" or a Medicine check.\n`).join("")}     Their Bonus Actions: ${
       [
         ...bonusActions.map(
           (entry) =>
             `${entry.id} (${[entry.name, entry.left === undefined ? "" : entry.left > 0 ? `${entry.left} left` : `a level ${entry.slot} spell slot buys one`, entry.targeted ? "given to an ally" : ""].filter(Boolean).join(", ")})`
         ),
         ...bonusSpells.map(
           (known) =>
             `${known.spell.id} (${known.spell.name}, ${quickens(known)?.words ?? "a spell cast with a Bonus Action"}${
               known.spell.range.kind === "self"
                 ? ""
                 : targetLimit(known.spell) > 1
                   ? `, "bonusTargets" are each one it is cast on, up to ${targetLimit(known.spell)}`
                   : ', "bonusTarget" is who it is cast on'
             }${spellRule(known.spell.id)?.again?.takes === "action" ? `, then used with the action this turn or later by "check" "cast" with its id and "targets" who it strikes` : ""})`
         ),
         ...heldBonus.map((entry) => `${entry.spell.id} (${entry.spell.name}, held: used again with no slot, "bonusTarget" is who it is used on)`),
       ].join(", ")
     }.
     A spell cast with a Bonus Action goes in "bonus" when the character also does something else this turn, and in "check" as a "cast" when it is all they do.${[
       ...new Set([
         ...bonusActions.flatMap((entry) => {
           const note = bonusRuleFor(character, entry.id)?.note
           return (typeof note === "function" ? note(character) : note) ?? []
         }),
         ...bonusSpells.flatMap((known) => quickens(known)?.note ?? []),
       ]),
     ]
       .map(
         (note) => `
     ${note}`
       )
       .join("")}`
      : `   - BONUS ACTIONS: Their Bonus Actions: none.`

    const hasAnySpells = spellLines.length > 0 || held.length > 0 || itemSpells.length > 0 || givers.length > 0
    const spellsBlock = hasAnySpells
      ? `   - SPELLS: when the character casts one of their own spells, "check" is "cast", "spell" is its id from Their Spells, and "targets" are the ids of everyone it is cast on, from Who Is Here or the character's own id${self ? `, ${self}` : ""}. The game knows every spell and rolls it, so a cast takes no "difficulty" and no "harm". A spell that takes several creatures names each of them. One that touches no creature, such as a light or a sensing, names no one. Never substitute a party ally or another creature from Who Is Here when a creature-targeting spell is aimed at an unnamed bystander or someone not listed in Who Is Here${awayNow.length ? " or Away" : ""}: if the intended target is not listed, leave "targets" empty (or set "check" to "none").
     Their Spells: ${spellLines.join(", ") || "none"}.${slots.length ? ` Spell slots left: ${slotWords(character)}.` : ""}${
       held.length
         ? `
     Their Spells Held, already cast and still lasting, used again with no slot by "check" "cast" with its id and "targets" who it strikes: ${held
       .map(
         (entry) =>
           `${entry.spell.id} (${entry.spell.name}, ${spellKind(entry.spell)}, ${entry.takes === "action" ? "takes the action" : "a Bonus Action"}${mover && spellRule(entry.spell.id)?.stays ? ", moved onto the one named" : ""})`
       )
       .join(", ")}. Using one again is not casting it anew.`
         : ""
     }${
       choosing.length
         ? `
     Spell Choices: a spell here is cast with a choice the caster makes, given in its field beside "spell" or "bonus": ${choosing
       .map(({ spell, asked }) => `${spell.id}, "${asked.field}" is ${asked.words}: ${asked.values.join(", ")}`)
       .join("; ")}. When the player names none, choose what serves their aim.`
         : ""
     }${
       deadHere.length
         ? `
     The Dead Here, whom only ${raising.map((known) => known.spell.id).join(", ")} can be cast on, named in "targets" by these ids: ${deadHere.map((other) => `${other.id} (${other.name})`).join(", ")}.`
         : ""
     }${
       needing.length
         ? `
     Their Valuables, by number: ${valuableWords(character).join(", ") || "none"}. A spell marked "needs" a material with a cost is cast only with it: "components" are the numbers of Their Valuables that are that material, one for each part it needs, in order. Equipment whose worth is not kept is that material only when its own words say so (a holy symbol for a Holy Symbol), and never for one the spell consumes. With none of them that material, "check" is "none" and "spellNamed" is its name all the same. A Spell Scroll, a magic item or Divine Intervention casts with no material.`
         : ""
     }
${shapeCasting}     A cantrip spends nothing. Any other spell spends a slot of its level, or a higher one when none of its level is left, and with none left — or when a spell marked "only in Dim Light or Darkness" is attempted in Bright Light — it cannot be cast: "check" is "none" and "spellNamed" is its name. When the player says they cast it with a higher slot, "slot" is that slot's level (never pick a spent slot level). A spell marked ritual may be cast slowly with "ritual" true, outside a fight only, and then spends nothing.
${
  givers.length
    ? `     A spell marked "by ${givers.join('" or "by ')}" is cast by that feature as the action, once, with no slot, only when the player calls on it or on their god to intervene. One they have prepared is cast so only when no slot for it is left.
`
    : ""
}${
  itemSpells.length
    ? `     A spell marked "from" a magic item is cast from it, and spends the item's charges or use in place of a slot. With too few left it cannot be cast. One whose charges raise its level is cast at the level the player names, in "slot", and at its lowest when they name none.${eitherWay ? ' A spell they can also cast with their own slots is cast from the item only when they say so, and then "item" is true.' : ""}
`
    : ""
}     A spell marked "told by the game master" is cast all the same: "check" is "cast" with everyone it is cast on, and the game spends what it costs. The game master tells what it does from its text. One marked "the rest told by the game master" is rolled in part by the game, and the rest is told.
${knowsPlaneShift ? `     Plane Shift: report the attempt as "cast" even if refused. Include the caster and every intended passenger in "targets". Set "spellChoice" to "willing" only if all passengers freely agree to travel and link hands. Otherwise use "unconfirmed" and the game stops the cast. The caster cannot consent for others. Friendship or surrender alone gives no consent.\n` : ""}     Every cast (or refused spell with "spellNamed") sets "fight": true when a fight is on in the scene, false when it is not. A spell marked "takes" a minute or more "to cast" cannot be cast while a fight is on — report it as "cast" with "fight": true (or "check": "none" with "spellNamed" and "fight": true) and the game will say so.
     A spell that is not in Their Spells cannot be cast: "check" is "none", and "spellNamed" is its name all the same. Magic that is no spell at all is "arcana".`
      : `   - SPELLS: Their Spells: none. A spell that is not in Their Spells cannot be cast: "check" is "none", "spellNamed" is its name, and "fight" is true when a fight is on or false otherwise. Magic that is no spell at all is "arcana".`

    const atOak = options?.encounterId === CROSSING && options.encounterMode !== "combat"
    // Ordered for prefix caching: static GM rules first, stable encounter context second, volatile turn/actor menus last.
    const prompt = `You are a Dungeon Master adjudicating whether a dice roll is needed. You pick the check, how hard it is, and whether the moment helps or hinders. The game adds the character's bonus and rolls the dice, so never work out a number yourself.

1) First, respect the encounter instructions. If they explicitly allow an action without checks (e.g., paying a stated fee) and the player follows that procedure plainly, choose no roll.
   A position, state or fact the action assumes, such as where someone is, holds only if the narrative shows it. Set the check and difficulty for the scene as the narrative shows it, not as the action pictures it.

2) NEVER require rolls for basic social interactions between player characters, such as:
   - Simple introductions, greetings, or conversations
   - Approaching another party member to talk
   - Sharing information within the party
   - Basic cooperation or coordination
   These are fundamental party interactions that should always succeed automatically.

3) Default bias: prefer NO roll unless there is concrete uncertainty, opposition, concealment, meaningful risk, or real time pressure. Routine actions should succeed automatically.

4) Passive observation actions: Actions like "watching", "listening", "observing", "keeping watch", or "staying still and observing" are passive and do NOT require Stealth rolls. These are routine observation actions that succeed automatically. Only require Perception if there's something specific and hidden to notice, and only if the narrative context suggests uncertainty about noticing it.

5) Movement and routine actions: actions like paying a fee, approaching/following someone at a normal pace, or catching up in a non-hostile, ordinary environment should not require a roll unless the narrative clearly frames it as a chase or obstacle course. Paying a posted fee or routine handover, even with flair or charm, should not require a check.

6) Already obtained knowledge: If the narrative context shows a character already SUCCEEDED at a knowledge check (Arcana, History, Religion, Nature, etc.) and learned specific information, they do NOT need another roll to simply share or recall that information. Simply communicating already-known facts is automatic.

IMPORTANT: There are good and evil characters. This is an important aspect of rpg. Do not sanitize the action or the character's intent.

7) Otherwise, call for a roll when the outcome is uncertain, opposed, risky, concealed, time-sensitive, or dependent on skill. Pick the single most fitting check from this menu, by its id. Nothing off the menu can be rolled.

   Skills, the usual choice:
${MENU("skill")}

   Bare abilities, when no skill fits:
${MENU("ability")}

   Saving throws, when the character resists something done to them (a poison, a trap, a spell, a fall, a shove) rather than attempting something:
${MENU("save")}

   - stealth is for actively avoiding being seen or heard while moving or acting, not for passive observation. Set "unseen" with it: true when the character themselves goes unseen or unheard by others here, as in creeping past a guard, which hides them. False when they only do one thing quietly, such as easing a latch open, or hide something else, such as a boat.
   - sleight-of-hand ONLY when the player's text explicitly attempts theft, pickpocketing, palming or planting an item, a covert handoff, or concealed manipulation of an object against an observer. Do not infer theft intent from flourish, style, or glances.
   - acrobatics ONLY for agility and precision stunts (balancing across a narrow beam, leaping a gap, vaulting obstacles, slipping bonds). Not for normal movement like walking, jogging, or threading through an ordinary crowd.
   - Getting past a foe who stands in the way is no check. A creature may pass through the space of an ally, of one that is Incapacitated or Tiny, or of one two sizes larger or smaller, and never through any other foe's (a Halfling's Nimbleness also lets them through one a size larger). To get by a foe who bars a doorway or narrow way, slipping, ducking or pushing past it is a Shove that pushes it aside ("unarmed-shove-push" when it is on their menu), and nothing else gets them past.
   - perception to notice something specific and hidden, investigation to search or analyze evidence (including taking the Study action to see through an illusion or Disguise Self — never arcana), insight to read motives.
   - Picking a lock or disarming a trap is "dexterity" — except a lock sealed by Arcane Lock (SRD 5.2.1: cannot be unlocked or picked by any nonmagical means; opens only for designated creatures, password within 5 ft, Knock, or Dispel Magic, so nonmagical lockpicking is "none").
   - A prose-only hazard the notes give a saving throw for (a ward, a trap, a collapsing floor NOT listed under SCENE LOCKS, TRAPS & SECRETS below) goes off when the character does what the notes say sets it off: then the roll is that save, at the notes' Difficulty. If the lock or trap IS listed under SCENE LOCKS, TRAPS & SECRETS below, always report its "hazardId" and "hazardAction" instead so the engine triggers wards and sets the exact DC itself.

8) Set "difficulty" by name. It is the task's own difficulty, the same for anyone who tries it. The character's talent is already in the bonus the game adds, so never lower or raise it for who is trying.
   - very-easy (target 5), easy (10), medium (15), hard (20), very-hard (25), nearly-impossible (30).
   - Most checks are easy or medium. Hard is a task that tests an expert. Very-hard and nearly-impossible are rare.
   - Physically impossible non-magical feats (such as leaping 80 feet or lifting a building), demands ruled out by an NPC's limits (such as haggling a fixed price), and spending coin or using items the character does not own take no roll ("check": "none").
   - Encounter instructions that set a difficulty come first. Where they, or the note of an interactive scene feature, print a DC for what the character does, give that number as "dc", exactly as printed, and leave "difficulty" out: "Stealth DC 13" is "dc": "13". Where they print more than one for it, give the one whose terms the character has met. A DC printed for some other task is not this one's: then name the "difficulty" and leave "dc" out. "Low" is easy, "medium" or "moderate" is medium, "high" is hard.

9) Set "mode" for the circumstances of this moment. Circumstances never change the difficulty.
   - "advantage" when something in the scene clearly helps: the target is distracted or unaware, total darkness or loud noise covers a sneak, an ally is helping, the right tool is at hand.
   - "disadvantage" when something in the scene clearly hinders: a storm drowns what they listen for, they are hurt or held, they act blind or in a rush.
   - "normal" otherwise, which is most rolls. Say what helps or hinders in "reason", in a few words.
   - Not for what the character is good or bad at, and not for their armor, anyone's conditions, or an NPC's tracked attitude: the game already counts those.

10) Set what the roll puts at stake for hit points, in "harm". Most rolls put none, so leave it empty. Use it only when this roll's own outcome would wound or heal someone:
   - An act that hurts someone when it works: on "success", target them, kind "damage".
   - A save or a check against a hazard that hurts when it fails (a trap, a fall, poison, fire): on "failure", target the character's own id, kind "damage". When the damage is from falling, also set "cause": "fall" so Feather Fall can react to it.
   - A skill that heals: on "success", target who is healed, kind "healing". A potion is never a check: one the character has is among Their Bonus Actions, and one that is not there is not drunk.
   - Stabilizing a dying creature at 0 hit points (Wisdom (Medicine), DC 10 / "easy"): on "success", target the dying creature, kind "stabilize" (no size or dice).
   - "size" is light, moderate, heavy or severe, and the game rolls its dice. A scratch is light, a solid blow is moderate, a bad fall or a strong blast is heavy, and severe is rare. When the encounter instructions print dice for it (4d6), put them in "dice" as printed and leave "size" out.
   - An attack takes no "harm": its weapon sets the damage. Never use damage for fear, shame, a threat, or a fight not yet joined.

11) "harm" also holds the conditions this roll's own outcome would give or end. Most rolls give none. The game knows these and applies their rules itself: ${conditionIds.join(", ")}.
   - An act that puts one on someone when it works (a trip knocks them prone, a net or a snare leaves them restrained, a spell charms or frightens them): on "success", target them, kind "condition", and "condition" is its id.
   - A save against something that puts one on the character when it fails (a poison, a terror, a blinding flash, a snare): on "failure", target the character's own id, kind "condition".
   - An act that frees someone of one they have when it works (breaking a hold, tearing out of a net, shaking off fear): on "success", target who is freed, kind "end-condition". Only for a condition that Conditions or Who Is Here shows they have.
   - "span" is how long it lasts: "turn" is until their next turn is over, "minute" is the rest of a fight, "lasting" is until something ends it. Leave it out when unsure.
   - "source" is the id of who it comes from, for charmed, frightened and grappled.
   - Only what the rules call by one of those names. Never for being hurt, tired, surprised, hidden, distracted or off balance, and never because a roll simply fails.

${atOak ? 'Return roadAction for this hero’s current action only. Use "reading" for explicitly buying a reading for oneself, "private-reading" for buying a whispered one, "gate" for walking on toward Kordavos or the South Gate. The river route is secret. Never suggest it. Only use "river" for deliberately taking that route, "row" for explicitly working an oar for passage. Use "stay" for all other actions, including searching behind the oak, asking about another way in, asking the fare, inspecting, watching, declining or asking about a card. Never infer departure from a reading. None of these needs a roll.\n' : ""}${encounterStableContext}${turnVolatileContext}${characterContext}${"type" in character && character.type === "npc" ? `\n${NPC_FIXED_OUTCOME}\n` : ""}
Actor Menus & Current Scene Details:
   - "harm" "target" is an id from Who Is Here, or the character's own id${self ? `, ${self}` : ""}. Damage takes a "type": fire, cold, poison, psychic, bludgeoning and so on.
   - ATTACKS: when the character attacks a creature with a weapon, their fists or a natural weapon, "check" is "attack". "weapon" is the id of one of their own attacks and "target" is the id of who they attack, both from the lists below. The game rolls against the target's Armor Class and rolls the damage, so an attack takes no "difficulty". Never read an attack as a strength or dexterity check. An attack always gives both "weapon" and "target".
     Their attacks: ${attackWords(attacks)}. For a weapon marked "melee or thrown", set "thrown": true when they throw it and "thrown": false when they strike with it in hand.${spentWords}${(() => {
       const armed = armedAttackOf(character)
       return armed ? ` Currently in hand: ${armed.id} (${armed.name}). When the player does not name a different weapon, prefer ${armed.id} whenever the target is within its reach or range.` : ""
     })()}
${
  offersOffHand
    ? `     Two-Weapon Fighting: when attacking with a Light weapon and also striking with a second Light weapon this turn, set "offHandWeapon" to the second Light weapon's id (${lightOffHands.map((a) => a.id).join(", ")}). ${
        canNick
          ? 'With Nick mastery, the off-hand Light attack is part of the Attack action instead of the Bonus Action (once per turn), leaving "bonus" free for a Bonus Action on the same turn.'
          : 'Without Nick mastery, the off-hand Light attack uses their Bonus Action (leave "offHandWeapon" out if their Bonus Action is already spent or they take another Bonus Action).'
      }\n`
    : ""
}${becoming.length ? `     With a Bonus Action that changes their shape, an attack the same turn is made in the new shape with one of its attacks: ${becoming.map((entry) => `with ${entry.id}, ${attackWords(entry.attacks)}`).join("; ")}.\n` : ""}     Who Is Here: ${targets.map((other) => `${other.id} (${[other.name, formWord(other), sideWord(other), isDown(other) ? "down at 0 hit points" : "", conditionWords(other), feetAway(other), ...sees(other)].filter(Boolean).join(", ")})`).join(", ") || "no one they could attack"}.
${awayNow.length ? `     Away: ${awayNow.map((other) => `${other.id} (${other.name})`).join(", ")}. A spell holds them out of the encounter for now. When the player's words attack one of them or cast a spell on them, "check" is still "attack" or "cast" and they are the target by their id: the game tells that they are not here.\n` : ""}     If they name a weapon they do not have, pick the closest of their own attacks. If who they attack is not in Who Is Here${awayNow.length ? " or Away" : ""}, "check" is "none". Drawing, readying or resting a hand on a weapon is not an attack.
${
  "type" in character && character.type === "pc"
    ? `   - RESTS: when the party stops to rest and the scene is safe for it, "check" is "short-rest" (about an hour: binding wounds, catching breath) or "long-rest" (a night's sleep, in a safe place, when the story has the night to spare). The whole party rests, and the game gives back what a rest gives. Never during a fight or a chase, with danger at hand, with something pressing that will not wait, or within 16 hours of finishing a previous Long Rest (SRD 5.2.1: a creature can't start another Long Rest until 16 hours after its last one ended): then "check" is "none".
`
    : ""
}${lightPromptBlock}   - ACTIONS OF A FIGHT, only while a fight is on and only when it is the whole of what the character does this turn:
     "hide": they get out of sight to strike or slip away unseen, in a fight or out of one: a player who says they hide is "hide". The game rolls stealth for it and sets its difficulty, so give none, unless the encounter instructions print a Stealth DC for going unseen here: then give that as "dc".
${hiders.length ? `     "search": someone hides from the character now: ${hiders.map((other) => `${other.id} (${other.name})`).join(", ")}. When the character looks, listens, sniffs or hunts about for them, or for whatever they heard, "check" is "search". It is then never "none" or "perception": looking for one who hides is no passive watching, and point 4 does not apply. The game rolls Perception against the hider's Stealth and sets its difficulty, so give none.\n` : ""}${isHidden(character) ? `     The character is hidden now. Staying hidden, keeping still, waiting, watching or doing nothing is "none", with no stealth check. "loud" is true when this turn they speak above a whisper, call out, shout or make a noise others here would hear, which gives them away. Whispering, signalling by hand, keeping still and moving quietly are not loud. "shows" is true when they come out of hiding on purpose, such as standing up in the open or walking up to someone to be seen. Creeping closer, peering out and slipping past are not.\n` : ""}${lostSenses.length ? `     The character is ${lostSenses.map((sense) => (sense === "sight" ? "Blinded (cannot see)" : "Deafened (cannot hear)")).join(" and ")}. When their move is an ability check that requires ${lostSenses.join(" or ")}, set "requires" to ${lostSenses.map((sense) => `"${sense}"`).join(" or ")}: the game automatically fails it. Leave "requires" out for saving throws or checks that rely on other senses.\n` : ""}${!lostSenses.includes("sight") && sightLevel === "heavily" ? `     The character is in darkness or heavy obscurement they cannot see through. When their move is an ability check that relies on sight (and they are not illuminating the area with a lit lantern, torch, or light spell), set "requires" to "sight": the game automatically fails it. Leave "requires" out for saving throws, checks using a lit light source, or checks relying on hearing or touch.\n` : ""}${!lostSenses.includes("sight") && sightLevel === "lightly" ? `     The character sees this area as Dim Light (Lightly Obscured). When their move is a Wisdom (Perception) check that relies on sight, set "requires" to "sight": the game applies Disadvantage automatically. Leave "requires" out for checks that rely on hearing or other senses. Dim Light does NOT grant Advantage on Stealth checks (it only penalizes sight-based Perception).\n` : ""}${character.concentration?.spell ? `     The character is currently concentrating on ${spellById.get(character.concentration.spell)?.name ?? character.concentration.spell}. Set "dropConcentration" to true when they explicitly let go of, stop, or drop concentration on that spell (even if they also cast a non-concentration spell or take another action).\n` : ""}     "dodge": they give the turn to avoiding blows. "dash": they give it to covering ground. "disengage": they give it to backing out of reach safely without provoking Opportunity Attacks (including backing away while guarding or protecting themselves with a weapon or staff). "ready": they hold an attack, Action spell, or move until a trigger ("approaches", "attacks", "casts", "acts"), setting "readyKind" and "readyTrigger" (plus "weapon" or "spell" and optional "target"). None of these is rolled.
     "help": they give the turn to aiding an ally, in a fight or out of one, and nothing is rolled. To aid an ally's next attack, "target" is the id of the enemy. To aid an ally's next check, "target" is the ally's id and "helps" is the skill's id.
${holdOptions.map((id) => `     "${id}": ${HOLD_LINES[id]}.\n`).join("")}${holdOptions.length ? `     Grabbing hold of someone or shoving them is one of these, in a fight or out of one, never a strength check or an attack. It is the whole action, and the game rolls the saving throw against it. "target" is the id of who, from Who Is Here. A friendly touch, such as a hand on a shoulder or a handshake, is not.\n` : ""}${freeable.length ? `     "escape": they give the turn to pulling off a creature attached to them or to an ally beside them, and nothing is rolled. "target" is the id of who is freed: ${freeable.map((other) => other.id).join(" or ")}.\n` : ""}${givable.length ? `     "give": they give the turn to handing one of their magic items to a hero beside them to keep, in a fight or out of one, and nothing is rolled. "target" is the id of who takes it: ${takers.map((other) => other.id).join(" or ")}. "gives" is the item's id: ${givable.map((item) => `${item.id} (${item.name})`).join(", ")}. A potion given for an ally to drink now is its Bonus Action, not "give".\n` : ""}     Sneaking past or after someone is "stealth", not "hide". Avoiding one hazard is a save, not "dodge". Running somewhere outside a fight is "none".
${bonusActionsBlock}
${
  blockActions.length
    ? `   - THEIR STAT BLOCK'S ACTIONS: when the character uses one of these as the action, "check" is its id and "targets" are who it is aimed at, from Who Is Here. The game rolls every save and all the damage, so it takes no "difficulty" and no "harm". One that takes an area takes whoever stands in it, friend or foe: the one it is aimed at goes first in "targets".
     ${blockActions.map((entry) => `${entry.id} (${entry.name}: ${blockActionWords(entry)})`).join(", ")}.
`
    : ""
}${choices.map(({ rule, values }) => rule.prompt(values)).join("")}${spellsBlock}

${
  mover && floor
    ? `12) MOVING: a character can move before they act ("moveTo"/"moveAway") and also split their movement to move AFTER they act ("moveAfterTo"/"moveAfterAway") using whatever Speed remains (Move-Attack-Move). "moveTo" / "moveAfterTo" is the id of a place or of someone here, from Where Things Are. "moveAway" / "moveAfterAway" is instead the id of someone they back straight away from. Leave them out when they stay where they are. "moveFeet" / "moveAfterFeet" is how far, when they do not go the whole way: a step is 5, and backing off or edging toward something is 10.
   - Example of split movement: "I rush up to Barok, slash him, and duck back behind the crate" → melee attack closes with Barok (or "moveTo" Barok), and "moveAfterTo" is the crate (or "moveAfterAway" is Barok). Use "moveAfter*" ONLY when the player explicitly moves after acting (retreating, falling back, repositioning after an attack or spell).
   - "moveSpot" / "moveAfterSpot" is a spot within a room that Places do not name: "corner", "wall", "far side" or "middle". With it, "moveTo" / "moveAfterTo" is the place whose room it is, left out for the room they stand in, and "moveAway" / "moveAfterAway" is someone the spot is as far as it can be from. Going "to the corner", "against the wall", "across the room" or "to the back corner, away from the guard" is "moveSpot", never a place they already stand at.
   - "moveStance" / "moveAfterStance" says how they stand to what they go to, whenever the words say it: "behind" the crate or a friend, in its "doorway", "blocking" the way to a door or a person, "between" two of them, or "beside". "moveAgainst" is the other one: the guard they hide behind the crate from, the man they keep from the door, the second of the two they step between. Stepping between Lyra and Silas is "moveTo" Lyra, "moveStance" "between", "moveAgainst" Silas. "abreast" is level with a thing from their own side, never crossing to it: creeping along the bank to the middle of a moored boat is "moveTo" its middle window, "moveStance" "abreast". The game finds the exact spot, so never pick another place because it is nearer the one meant.
   - An action that goes anywhere moves them, however short the way. Creeping to the edge of the cover they are in, or stepping up to a rail or a window, is "moveTo" what they come closer to, with "moveFeet" 5. Leave the move out only when they stay where they are.
   - A place they only watch, study or listen to from where they are is not where they go. When the words keep them in place, such as staying seated or watching from the table, set "staysPut": true and leave the move out.
   - They can move ${moveBudget(mover, others)} feet this turn, and twice that when the whole turn is "dash". When a character spends their whole turn rushing, climbing, or hurrying to reach someone or somewhere farther than ${moveBudget(mover, others)} feet away (with no attack, spell, or other action), set "check" to "dash" so they can cover twice their Speed.
   - When moving toward a named part of the scene (such as "the stern" or "the cabin door"), pick the place id that actually matches that direction from Where Things Are, never one in the opposite direction.
   - A melee attack on someone out of reach closes with them by itself: it needs no "moveTo" UNLESS the player specified a route or traversal method (e.g. "climb through the window and attack Silas"), in which case set "moveVia" (to the opening id or kind such as "window" or "door"), "moveMethod" ("climb", "vault", "jump", "crawl", "swim", "fly"), and "routeIntent": "explicit". NEVER drop the player's stated route or silently substitute a different path.
   - Distinguish "routeIntent": "explicit" when the player named a specific route/method ("I climb through the window and attack", "I go around to the door"), "conditional" when they asked conditionally ("if I can reach him through the window..."), and "flexible" when they only named a destination ("I run up to Silas").
   - Set "wantsDash": true whenever the player explicitly asks to sprint or Dash (even alongside an attack, so the engine can explain any Dash-vs-Attack tradeoff honestly).
   - For an explicit jump ("I jump the gap / leap onto the deck"), set "jumpKind" ("long" or "high") and "jumpRunning" (true with 10 ft run-up, false standing). A jump goes over water and rails and in at any open window, from wherever the best take-off is: "moveTo" is where they land, a place or the window's id, and for a window that is all it needs. The game measures the jump and asks for any roll itself. For dropping flat or crawling without standing, set "stanceChange" ("drop-prone", "stay-prone", or "stand"). For flying to a height, set "altitude" in feet.
   - CREATIVE TRAVERSAL: When the player invents a creative environmental maneuver not listed below (stacking crates, throwing a rope over a beam, ally boost, swinging from a chandelier, breaking floorboards, using Mage Hand to unlatch a window, freezing water), populate "creativeTraversal" with how the established environment is used. Do NOT invent openings through unbroken solid stone walls or grant unowned gear/spells — the engine validates inventory, spells, allies, geometry, and persists approved changes. Leave "checkSkill" as "none" for reasonable routine actions; require a check only for uncertain outcomes with real stakes.
   - Breaking free of a hold and then going somewhere still names where they go in "moveTo" or "moveAway": the game moves them once they are free.
   - Every turn that moves sets "fight": true when a fight is on in the scene, false when it is not. A scene of talk or trade is no fight, whoever stands near.
   - A "hide" goes into cover: when the action names a place they hide at, "moveTo" is that place. When it names none, leave it out and the game finds the nearest cover.
${leapers.length ? `   - ${leapers.join(" and ")} ${leapers.length > 1 ? "teleport" : "teleports"} them: cast it, and "moveTo" or "moveAway" is where it takes them. The game puts them there with no walk, and that is their move this turn.\n` : ""}   - Never refuse or change an action because of distance or height. The game settles reach, elevation, and range itself.
   - A spell marked "an area" takes whoever stands in it, friend or foe: in "targets" give the one it is aimed at first, and for a spell that picks its creatures, each one picked.
   - The game reads cover from the walls and furniture of the place. Set "cover" only for something the story put between the two that the place does not hold.
     Where Things Are, from where the character stands:
     Places: ${floor.places.map((place) => `${place.id} (${place.label}, ${Math.round(Math.hypot(place.at.x - (mover.position?.x ?? 0), place.at.y - (mover.position?.y ?? 0)))} feet away)`).join(", ") || "none named"}.
     ${visibleLinks.length ? `Openings and Routes (for "moveVia", or "moveTo" to go up to one): ${visibleLinks.map((l) => `${l.id} (${l.label}, ${l.kind}, ${l.state}, ${mover.position ? `${Math.round(Math.min(between(mover.position, l.from), between(mover.position, l.to)))} feet away, ` : ""}methods: ${l.methods.join("/")})`).join("; ")}.\n     ` : ""}${extras.length ? `Bystanders you can approach with "moveTo": ${extras.map((e) => `${e.id} (${e.name})`).join(", ")}. Use their id, never a nearby place.\n     ` : ""}Everyone here: ${others.flatMap((other) => (other.position ? [`${other.id} (${[other.name, formWord(other), feetAway(other)].filter(Boolean).join(", ")})`] : [])).join(", ") || "no one"}.

`
    : ""
}${(() => {
  const blocks: string[] = []
  const encId = options?.encounterId ?? ""
  const hasCarriedTools = carriedToolsOf(character.sheet).length > 0
  const hasHazards = Boolean(
    options?.encounter?.locks?.length ||
      options?.encounter?.traps?.length ||
      options?.encounter?.secrets?.length ||
      options?.encounter?.puzzles?.length ||
      options?.encounter?.props?.length
  )
  if (character.sheet && (hasCarriedTools || hasHazards)) {
    const lines = toolPromptLines(character.sheet)
    blocks.push(
      `     Their Tools: ${lines.length ? `\n${lines.map((l) => `     ${l}`).join("\n")}` : "none carried"}.\n     When an action uses a tool (such as picking a lock or disarming a mechanical/warded trap with "thieves-tools"), set "tool" to the tool's id beside the check ("sleight-of-hand" for locks/traps with Thieves' Tools, or the tool's ability/skill). The game checks whether they carry the tool and grants Advantage automatically when they have both tool and skill proficiency.`
    )
  }
  if (options?.encounter) {
    if (carriesIlmarin(character)) {
      blocks.push('The hero holds the Key of Ilmarin. If they choose to touch and open or seal a door, lock or ward with it, no roll is needed. For a listed door or chest use its prop id. Otherwise use the listed lock id. Set hazardAction to "unlock" or "lock". Separate traps remain armed. Only witnesses can report its use.')
    }
    const hw = hazardsWords(encId, options.encounter, options.hazards, options.worldState?.flags)
    if (hw) {
      const hasPuzzles = Boolean(options.encounter.puzzles?.length)
      const hasProps = Boolean(options.encounter.props?.length)
      const puzzleGuide = hasPuzzles
        ? `\n     When the hero tries to solve or inspect one of the listed puzzles, set "hazardId" to its id and "hazardAction" to "solve" (when answering a riddle, engaging sequence elements, fitting an item, or making a skill-challenge attempt) or "inspect" (when studying it for a hint). For a riddle, set "puzzleAnswer" to the exact word/phrase they answer. For a sequence, set "puzzleSequence" to the ordered list of element ids they engage. For a skill-challenge or inspect check, also set "check" to the matching skill they use. Never judge riddle answers or sequence order yourself — the engine checks them deterministically.`
        : ""
      const propGuide = hasProps
        ? `\n     When the hero opens, closes, loots, locks, unlocks (with a key), pulls, or reads one of the listed doors, chests, levers, or books, set "hazardId" to its id and "hazardAction" to "open", "close", "loot", "lock", "unlock", "pull", or "read". The engine enforces locks, keys, traps on open/pull, one-time chest loot, and book text deterministically. Handling the prop is never itself a check. When the same turn also tries something that needs one (creeping out past a guard after emptying a drawer, opening a door and then talking the guards round), set "check" and "difficulty" for that part as well.`
        : ""
      blocks.push(
        `${hw}\n     When the hero tries to detect/inspect, pick, force, or disarm one of the listed locks, traps, or secrets, set "hazardId" to its id and "hazardAction" to what they actually attempt ("detect", "pick", "force", or "disarm") — report the attempted "hazardId" and "hazardAction" even if a trap is still hidden, a ward protects the lock, or the hero lacks Thieves' Tools, so the engine springs wards, refuses missing tools or undetected traps, and sets the exact DC deterministically (do not switch a warded lock attempt to a bare saving throw or a tool-less pick attempt to "none").${puzzleGuide}${propGuide}`
      )
    }
    const pw = pocketsWords(encId, options.encounter, options.hazards, (options.present ?? []) as unknown as CrimeCharacter[], options.worldState)
    if (pw) {
      blocks.push(
        `${pw}\n     When the hero tries to pickpocket or lift something from an NPC, set "check" to "pickpocket", "target" to the NPC's id, and "pocketId" to the pocket's id (leave "pocketId" out if they try to steal something unlisted so the engine refuses it cleanly).`
      )
    }
  }
  const cw = crimeNote(options?.crime, encId || undefined, new Map((options?.present ?? []).map((p) => [p.id, p.name])))
  if (cw) blocks.push(cw)
  return blocks.length ? `${blocks.join("\n\n")}\n` : ""
})()}If NO roll is required and no action of a fight is taken, "check" is "none".
${
  options?.hotspots?.length
    ? `\nInteractive scene features: ${options.hotspots.map((h) => `${h.id} (${h.label}${h.note ? `: ${h.note}` : ""}${h.to ? `; exit to ${h.to}` : ""})`).join("; ")}.`
    : ""
}${
  (() => {
    const tracked = (options?.present ?? [])
      .filter((p) => p.type === "npc" && options?.attitudes?.[p.id])
      .map((p) => `${p.id} (${p.name}, ${options!.attitudes![p.id]})`)
    return tracked.length ? `\nNPC attitudes (SRD Influence): ${tracked.join(", ")}. For "persuasion" aimed at one of them, set "target" to their id so the game applies their attitude.` : ""
  })()
}${
  options?.target
    ? (() => {
        const picked = options.target.kind === "place" ? decodeMoveTarget(options.target.id) : undefined
        const aimed = options.target.kind === "place" ? decodeSpellAimTarget(options.target.id) : undefined
        if (picked) {
          return `\nPlayer picked a move destination on the tactical floor map: (${picked.x}, ${picked.y}) (${options.target.label}). The engine resolves this exact movement automatically.`
        }
        if (aimed) {
          return `\nPlayer aimed ${aimed.spellId} on the tactical floor map at (${aimed.at.x}, ${aimed.at.y}) (${options.target.label}). Set "check" to "cast" and "spell" to "${aimed.spellId}"; the engine resolves the exact aimed area automatically.`
        }
        return `\nPlayer clicked on stage: ${options.target.kind} "${options.target.id}" (${options.target.label}).`
      })()
    : ""
}
Action: "${action}"
`

    console.log("[LLM] Roll requirement prompt:", { promptLength: prompt.length, action, character: character.name })

    try {
      // The roller's own attacks, spells and Bonus Actions are menus for this read: the game master takes an id off
      // the list. The site's model once made up a weapon id, and once wrote its thinking into one.
      const menu = (key: "weapon" | "spell" | "bonus" | "moveTo" | "moveAway" | "moveAgainst" | "moveVia" | "moveAfterTo" | "moveAfterAway", ids: string[]) =>
        ids.length
          ? z
              .enum(ids as [string, ...string[]])
              .optional()
              .describe(rollPickSchema.shape[key].description ?? "")
          : rollPickSchema.shape[key]
      // The choices of the hero's class are on the menu only while the hero has them and can use them. One used as the
      // whole action is a check of the menu's own.
      const checks = [
        ...choices.flatMap(({ rule }) => (rule.check ? [rule.check] : [])),
        ...blockActions.map((entry) => entry.id),
        ...(freeable.length ? ["escape"] : []),
        ...holdOptions,
        ...(givable.length ? ["give"] : []),
      ]
      // "search" is on the menu only while someone hides from the roller, and "loud" is asked only of one who is hidden.
      const encId = options?.encounterId ?? ""
      const hazardIds = [
        ...(options?.encounter?.locks?.map((l) => l.id) ?? []),
        ...(options?.encounter?.traps?.map((t) => t.id) ?? []),
        ...(options?.encounter?.secrets?.map((s) => s.id) ?? []),
        ...(options?.encounter?.puzzles?.map((p) => p.id) ?? []),
        ...(options?.encounter?.props?.map((p) => p.id) ?? []),
      ]
      const hasPuzzles = Boolean(options?.encounter?.puzzles?.length)
      const hasProps = Boolean(options?.encounter?.props?.length)
      const hasRiddlePuzzle = Boolean(options?.encounter?.puzzles?.some((p) => p.kind === "riddle"))
      const sequenceElements = [
        ...new Set(options?.encounter?.puzzles?.flatMap((p) => (p.kind === "sequence" ? (p.elements ?? []) : [])) ?? []),
      ]
      const pocketIds = activePocketsOf(encId, options?.encounter, options?.hazards, (options?.present ?? []) as unknown as CrimeCharacter[], options?.worldState).map((p) => p.id)
      const hasPocketSystem = pocketIds.length > 0 || Boolean(options?.encounter?.pockets?.length)
      const more = [...checks, ...(hiders.length ? ["search"] : []), ...(character.sheet && hasPocketSystem ? ["pickpocket"] : [])]
      // Tools the hero carries or is proficient with (SRD 5.2.1 p. 93–94); offered when carrying a tool or facing a lock/trap.
      const carriedToolIds = carriedToolsOf(character.sheet).map((t) => t.id)
      const toolMenuIds = [...new Set([...carriedToolIds, "thieves-tools"])]
      const chosen: Record<string, z.ZodType> = more.length ? { check: z.enum([...rollPickSchema.shape.check.options, ...more]).describe(rollPickSchema.shape.check.description ?? "") } : {}
      if (character.sheet && (carriedToolIds.length > 0 || hazardIds.length > 0)) {
        chosen.tool = z
          .enum(toolMenuIds as [string, ...string[]])
          .optional()
          .describe('For an ability or skill check that uses a tool (e.g. picking a lock or disarming a trap with "thieves-tools"): the tool\'s SRD id. Omit when no tool is used')
      }
      if (hazardIds.length) {
        const actionMenu: string[] = [
          "detect",
          "pick",
          "force",
          "disarm",
          ...(hasPuzzles ? ["solve", "inspect"] : []),
          ...(hasProps ? ["open", "close", "loot", "lock", "unlock", "pull", "read"] : carriesIlmarin(character) ? ["lock", "unlock"] : []),
        ]
        chosen.hazardId = z
          .enum([...new Set(hazardIds)] as [string, ...string[]])
          .optional()
          .describe(
            hasPuzzles || hasProps
              ? "For interacting with a listed scene lock, trap, secret, puzzle, or prop: its id"
              : "For interacting with a listed scene lock, trap, or secret: its id"
          )
        chosen.hazardAction = z
          .enum(actionMenu as [string, ...string[]])
          .optional()
          .describe(
            hasPuzzles || hasProps
              ? 'For "hazardId": "detect", "pick", "force", "disarm" for locks/traps/secrets; "solve" or "inspect" for puzzles; "open", "close", "loot", "lock", "unlock", "pull", or "read" for doors, chests, levers, and books'
              : 'For "hazardId": "detect" to search/inspect, "pick" to pick a lock, "force" to break open, or "disarm" when attempting to disarm a trap (even if still hidden)'
          )
        if (hasRiddlePuzzle) {
          chosen.puzzleAnswer = z
            .string()
            .max(120)
            .optional()
            .describe('For solving a riddle puzzle: the exact word or short phrase the character gives as their answer')
        }
        if (sequenceElements.length) {
          chosen.puzzleSequence = z
            .array(z.enum(sequenceElements as [string, ...string[]]))
            .min(1)
            .max(12)
            .optional()
            .describe('For solving a sequence puzzle: the ordered list of listed element ids the character engages')
        }
      }
      if (pocketIds.length) {
        chosen.pocketId = z
          .enum([...new Set(pocketIds)] as [string, ...string[]])
          .optional()
          .describe('For "pickpocket": the id of the listed carried pocket item being lifted')
      }
      // Only what the notes print can be picked, so a DC of the game master's own making never stands.
      if (dcs.length)
        chosen.dc = z
          .enum(dcs.map(String) as [string, ...string[]])
          .optional()
          .describe('The DC the encounter instructions or the note of a scene feature print for this very task, in place of "difficulty". Left out when they print none for it')
      if (isHidden(character)) chosen.shows = z.boolean().optional().describe("True when this turn they give up hiding and come out where others here plainly see them")
      if (isHidden(character)) chosen.loud = z.boolean().optional().describe("True when this turn they speak above a whisper, call out or make a noise others here would hear")
      if (askRequires.length)
        chosen.requires = z
          .enum(askRequires as [SenseRequirement, ...SenseRequirement[]])
          .optional()
          .describe(`For an ability check, choose the required sense from ${askRequires.join(" or ")}. Omit for saves or if no listed sense is required.`)
      for (const { rule, values } of choices) chosen[rule.key] = rule.field(values)
      // Which magic item is handed over, asked only where the hero has one and a hero beside them to take it.
      if (givable.length)
        chosen.gives = z
          .enum([...new Set(givable.map((item) => item.id))] as [string, ...string[]])
          .optional()
          .describe('For "give": the id of the magic item handed over')
      // What a spell asks its caster to choose, asked only where they have such a spell (Spell Choices).
      // A long menu (Shapechange's forms, Polymorph's Beasts) is asked as plain words: the site's model refuses a schema
      // with so many values. `choiceFor` keeps only a value of the spell's own either way.
      if (spellChoices.length)
        chosen.spellChoice = (spellChoices.length > 40 ? z.string().max(60) : z.enum(spellChoices as [string, ...string[]]))
          .optional()
          .describe('For a spell of Spell Choices that asks "spellChoice": what the caster chooses, from its values')
      // Whether a spell is cast from a magic item, asked only where the hero can cast one of them by their own means too.
      if (eitherWay) chosen.item = z.boolean().optional().describe('For "cast": true when they cast a spell from the magic item Their Spells name for it, in place of their own slot')
      // Whether the player calls on a feature that casts with no slot (Divine Intervention). The use is one a Long Rest,
      // so the engine spends it only on a plain yes, and a spell named with no such call is not cast by it.
      if (givers.length)
        chosen.calls = z
          .boolean()
          .describe(`True only when the player's words call on ${givers.join(" or ")}, or on their god to intervene. False for anything else, a spell they simply name among it`)
      if (offersOffHand)
        chosen.offHandWeapon = z
          .enum(lightOffHands.map((attack) => attack.id) as [string, ...string[]])
          .optional()
          .describe("For Two-Weapon Fighting: the id of the second Light weapon used for the extra off-hand attack")
      if (character.concentration?.spell)
        chosen.dropConcentration = z
          .boolean()
          .optional()
          .describe("True when the character explicitly lets go of, stops, or drops Concentration on their currently held spell")
      if (carriedLights.length || sceneLightObjects.length) {
        chosen.lightAction = z
          .enum(LIGHT_ACTION_KINDS)
          .optional()
          .describe('When lighting, extinguishing, hooding/unhooding, covering/uncovering, dropping, or picking up a light source: the action kind. Omit otherwise')
        if (carriedLights.length) {
          chosen.lightItem = z
            .enum(carriedLights.map((g) => g.id) as [string, ...string[]])
            .optional()
            .describe('For lightAction "light": the carried light gear id (e.g. "torch", "lantern-hooded")')
        }
        if (sceneLightObjects.length) {
          chosen.lightObject = z
            .enum(sceneLightObjects.map((o) => o.id) as [string, ...string[]])
            .optional()
            .describe('For lightAction on an active/tracked light object: its object id')
        }
      }
      const places = [...new Set([...(floor?.places ?? []), ...(options?.hotspots ?? [])].map((p) => p.id))]
      if (atOak) chosen.roadAction = z.enum(ROAD_ACTIONS).describe("Always give this hero’s choice at the oak. Use stay for anything else.").catch("stay")
      const schema = rollPickSchema.extend({
        ...(places.length && knownSpells.length
          ? { spellPlace: z.enum(places).optional().describe('For "cast" aimed at a named place or object, its id. Omit for a creature or self.') }
          : {}),
        ...chosen,
        ...(knowsPlaneShift ? { targets: z.array(z.string().max(80)).max(9).optional().describe(rollPickSchema.shape.targets.description!) } : {}),
        spell: menu("spell", [...new Set([...knownSpells.map((known) => known.spell.id), ...held.map((entry) => entry.spell.id)])]),
        weapon: menu("weapon", [...new Set([...attacks, ...becoming.flatMap((entry) => entry.attacks)].map((attack) => attack.id))]),
        bonus: menu("bonus", [...bonusActions.map((entry) => entry.id), ...bonusSpells.map((known) => known.spell.id), ...heldBonus.map((entry) => entry.spell.id)]),
        // Where they may go: the floor's named places, others on it, and visible traversal links.
        ...(mover && floor
          ? {
              moveTo: menu("moveTo", [...new Set([...floor.places.map((place) => place.id), ...onFloor.flatMap((other) => (other.position ? [other.id] : [])), ...visibleLinks.map((link) => link.id)])]),
              moveAway: menu(
                "moveAway",
                others.flatMap((other) => (other.position ? [other.id] : []))
              ),
              moveAgainst: menu("moveAgainst", [...floor.places.map((place) => place.id), ...others.flatMap((other) => (other.position ? [other.id] : []))]),
              ...(visibleViaChoices.length ? { moveVia: menu("moveVia", visibleViaChoices) } : {}),
              moveAfterTo: menu("moveAfterTo", [...floor.places.map((place) => place.id), ...others.flatMap((other) => (other.position ? [other.id] : []))]),
              moveAfterAway: menu(
                "moveAfterAway",
                others.flatMap((other) => (other.position ? [other.id] : []))
              ),
            }
          : {}),
      })
      // Where there is no floor to move on, the game master is not asked where anyone goes.
      const asked = (
        mover && floor
          ? schema
          : schema.omit({
              moveTo: true,
              moveAway: true,
              staysPut: true,
              moveSpot: true,
              moveFeet: true,
              moveMethod: true,
              moveVia: true,
              routeIntent: true,
              wantsDash: true,
              stanceChange: true,
              jumpKind: true,
              jumpRunning: true,
              altitude: true,
              creativeTraversal: true,
              moveAfterTo: true,
              moveAfterAway: true,
              moveAfterSpot: true,
              moveAfterFeet: true,
              cover: true,
            })
      ) as unknown as typeof rollPickSchema
      const decided = ports.decider && !atOak
        ? await tryDecideRollPick({
            decider: ports.decider,
            prompt,
            schema: asked,
            present: options?.present ?? [character],
          })
        : undefined
      const read = decided ?? (await generateObject({ schema: asked, prompt })).object
      // What the menus built for this read add to the pick.
      const pick = read as typeof read & { check: string } & Record<string, unknown>
      // What a check is rolled against: the DC the notes print for it, and then the difficulty by its name.
      const printed = dcs.find((dc) => String(dc) === pick.dc)
      const target = printed ?? (pick.difficulty && DIFFICULTY_CLASSES[pick.difficulty])
      // In a judged scene the game goes by where a hero stands, so they go where the story says they do.
      const toldEnds = options?.judged && mover && floor ? await options.ends : undefined
      const onward = mover && floor ? walkTold({ floor, from: mover.position, read: pick, ends: toldEnds }) : undefined
      if (onward) {
        console.log("[LLM] The story goes further than the read:", { character: character.name, read: pick.moveTo ?? pick.moveVia ?? "no move", told: onward })
        pick.moveTo = onward
        delete pick.staysPut
      }
      // A choice of the class's, as picked: one of its values, or true. One the game master makes up is dropped.
      const choiceValue = (rule: ChoiceRule, values: readonly string[] | true) => {
        const given = pick[rule.key]
        return values === true ? (given === true ? true : undefined) : values.find((value) => value === given)
      }
      // A Bonus Action is the roller's own, with a use left. One the game master makes up is dropped.
      const used = bonusActions.find((entry) => entry.id === pick.bonus?.trim() && (!("patient" in entry) || entry.patient === pick.bonusTarget))
      const patient = aid.find((a) => a.id === used?.id && a.patient === pick.bonusTarget)?.patient
      // A spell cast with a Bonus Action, beside the action. Only one spell a turn takes a slot, so beside a cast it is dropped.
      // A spell held and used again spends no slot, so it may go beside a cast.
      const isPicked = (spell: { id: string; name: string }) => spell.id === pick.bonus?.trim() || spell.name.toLowerCase() === pick.bonus?.trim().toLowerCase()
      // A spell cast with a Bonus Action and used with the action the same turn (Flame Blade's blade, then its strike):
      // the cast goes beside the use, which spends no slot.
      const castThenUsed =
        pick.check === "cast"
          ? bonusSpells.find(
              (known) =>
                isPicked(known.spell) && spellRule(known.spell.id)?.again?.takes === "action" && [known.spell.id, known.spell.name.toLowerCase()].includes(pick.spell?.trim().toLowerCase() ?? "")
            )
          : undefined
      // A Bonus Action spell (native Bonus Action like Healing Word / Mass Healing Word / Misty Step, or Quickened Spell)
      // goes beside a cantrip cast with the Action (SRD 5.2.1: one spell with a spell slot per turn), and is dropped
      // beside a spell of level 1 or higher.
      const castLevel = knownSpells.find((known) => [known.spell.id, known.spell.name.toLowerCase()].includes(pick.spell?.trim().toLowerCase() ?? ""))?.spell.level
      const bonusBesideCantrip = pick.check === "cast" && castLevel === 0 ? bonusSpells.find((known) => isPicked(known.spell)) : undefined
      const quick = (pick.check === "cast" ? (castThenUsed ?? bonusBesideCantrip) : bonusSpells.find((known) => isPicked(known.spell))) ?? heldBonus.find((entry) => isPicked(entry.spell))
      const quickTargets = [...(pick.bonusTargets ?? []), ...(pick.bonusTarget ? [pick.bonusTarget] : [])]
      // What a spell's caster chose for it, in the field its choice is asked in, where it is one of its values.
      const choiceFor = (spell: { id: string }): string | undefined => {
        const asked: SpellChoice | undefined = spellRule(spell.id)?.choice
        const given = asked ? pick[asked.field] : undefined
        const value = typeof given === "string" ? given.trim().toLowerCase().replace(/\s+/g, "-") : undefined
        return value && asked?.values.includes(value) ? value : undefined
      }
      const quickChoice = quick ? choiceFor(quick.spell) : undefined
      // What the reading carries beside its roll: a Bonus Action, the move, and a ruling of space.
      const also: Pick<
        TurnReading,
        | "roadAction"
        | "approached"
        | "bonus"
        | "spendsBonus"
        | "move"
        | "short"
        | "moveAfter"
        | "ruling"
        | "choices"
        | "loud"
        | "shown"
        | "propAttempt"
        | "dropConcentration"
        | "fight"
        | "named"
        | "lightAttempt"
        | "worldObjectUpsert"
        | "surfaceAdd"
        | "stanceChange"
        | "freedomEscape"
      > = used
        ? { bonus: { feature: used.id, ...(used.targeted && pick.bonusTarget ? { target: pick.bonusTarget } : {}) } }
        : quick
          ? {
              bonus: {
                feature: quick.spell.id,
                ...(quickTargets[0] ? { target: quickTargets[0] } : {}),
                ...(quickTargets.length > 1 ? { targets: [...new Set(quickTargets)] } : {}),
                ...(quickChoice ? { choice: quickChoice } : {}),
              },
            }
          : {}
      if (atOak && pick.check === "none" && !pick.fight) {
        const exit = options.target?.kind === "exit" ? options.target.id : undefined
        const choice = ROAD_ACTIONS.find(action => action === pick.roadAction)
        also.roadAction = exit === "roadAhead" ? "gate" : choice ?? "stay"
      }
      // A Stealth check to go unseen is the Hide, by whichever name the model gave it: what it leaves is one thing. Words
      // that ride on a lock, a trap or a tool keep that check.
      const sneaks = pick.check === "stealth" && pick.unseen === true && !pick.hazardId && !pick.tool
      // One who is hidden and makes a sound louder than a whisper gives themselves away.
      if (pick.loud === true && isHidden(character)) also.loud = true
      else if (pick.shows === true && isHidden(character) && pick.check !== "hide" && !sneaks) also.shown = true
      // A caster may drop Concentration on their held spell freely at any time (SRD 5.2.1).
      if (pick.dropConcentration === true && character.concentration?.spell) also.dropConcentration = true
      // A name no spell answers to is still a spell the words cast: "Ball of Fire" is refused by that name, where it
      // was once told as thrown with nothing coming of it. With a roll or an action read, the words did something else.
      const called = spellCalled(pick.spellNamed) ?? ("type" in character && character.type === "pc" && pick.check === "none" ? spellUnheardOf(pick.spellNamed) : undefined)
      if (called) also.named = { ...called, ...(options?.encounterMode === "combat" || pick.fight === true ? { inFight: true as const } : {}) }
      // In combat, a fight is always on so Dash/Dodge rounds keep combat Speed and Opportunity Attacks.
      // In exploration, no fight is on unless this move attacks or the GM read a fight starting.
      const outOfFight =
        options?.encounterMode === "combat"
          ? false
          : options?.encounterMode === "exploration"
            ? pick.fight !== true && pick.check !== "attack"
            : pick.fight === false && pick.check !== "attack"
      if (outOfFight) also.fight = false
      // Mundane or object light interaction (torch, hooded lantern, lamp, candle, or Light/Darkness/Daylight object).
      const pickedLightAction =
        typeof pick.lightAction === "string" && (LIGHT_ACTION_KINDS as readonly string[]).includes(pick.lightAction)
          ? (pick.lightAction as LightActionKind)
          : undefined
      if (pickedLightAction && self) {
        const lightEval = evaluateLightAction({
          encounterId: options?.encounterId ?? "",
          actor: { id: self, name: character.name, sheet: character.sheet, position: mover?.position },
          worldObjects: options?.worldObjects,
          action: pickedLightAction,
          itemId: typeof pick.lightItem === "string" ? pick.lightItem.trim() : undefined,
          objectId: typeof pick.lightObject === "string" ? pick.lightObject.trim() : undefined,
          inFight: !outOfFight,
          actionUsed,
          bonusActionUsed: bonusActionUsed || Boolean(also.bonus),
        })
        if (lightEval.kind === "ruling") {
          also.ruling = lightEval.ruling
          if (pick.check === "none") {
            console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, refused: lightEval.ruling.name })
            return { roll: null, ...also }
          }
        } else {
          also.lightAttempt = lightEval.attempt
          if (lightEval.attempt.spendsBonus) also.spendsBonus = true
        }
      }
      // The move, made before the action: to the place or the one named, or away from one. With Dash the whole turn is
      // movement. An attack in melee may close with its target instead, which is settled where the attack is.
      // When the player picked an exact destination or aimed a spell on the tactical floor map, decode it directly.
      const pickedPoint = options?.target?.kind === "place" ? decodeMoveTarget(options.target.id) : undefined
      const aimedSpell = options?.target?.kind === "place" ? decodeSpellAimTarget(options.target.id) : undefined
      // When the player clicked a stage hotspot or NPC out of combat and the model left moveTo blank, walk there.
      // A player may click a doorway only to say they watch it from their seat, and one was walked across the room to it.
      const clickedExtra = outOfFight && !pick.staysPut && options?.target?.kind === "place" && extras.find((e) => e.id === options.target?.id)
      const clickedMove =
        !pickedPoint &&
        !aimedSpell &&
        !pick.staysPut &&
        outOfFight &&
        options?.target &&
        !pick.moveTo?.trim() &&
        !pick.moveAway?.trim() &&
        (floor?.places.some((p) => p.id === options.target!.id) || others.some((o) => o.id === options.target!.id))
          ? options.target.id
          : undefined
      // Voluntary Prone stance change (drop-prone / stand / stay-prone).
      if (pick.stanceChange) {
        also.stanceChange = pick.stanceChange
      }
      // Freedom of Movement: if Grappled/Restrained by nonmagical means and moving, automatically spend 5 ft to slip free!
      let activeMover = mover
      if (mover && self && (pick.moveTo || pick.moveAway || pick.moveVia || pick.moveMethod || pickedPoint)) {
        const freed = resolveFreedomEscape({ characters: [mover as Parameters<typeof resolveFreedomEscape>[0]["characters"][number]], actorId: self })
        if (freed.escaped) {
          activeMover = freed.characters[0] as typeof mover
          also.freedomEscape = true
        }
      }
      // Build structured RouteConstraint from explicit player route & traversal method intent (never silently dropped!).
      const viaRaw = typeof pick.moveVia === "string" ? pick.moveVia.trim() : undefined
      const matchedViaLink = viaRaw ? visibleLinks.find((l) => l.id === viaRaw) : undefined
      const matchedViaKind =
        !matchedViaLink && viaRaw && (TRAVERSAL_KINDS as readonly string[]).includes(viaRaw)
          ? (viaRaw as TraversalKind)
          : undefined
      const pickedMethod =
        typeof pick.moveMethod === "string" && (TRAVERSAL_METHODS as readonly string[]).includes(pick.moveMethod)
          ? (pick.moveMethod as TraversalMethod)
          : pick.jumpKind === "long"
            ? "jump"
            : undefined
      // One in the water has no way out of it but to swim and climb, so naming either picks no route: they go as far as
      // they get. Lyra, over the side, climbs back to the crate: her turn takes her over the rail, and she is not refused.
      const strokes = inRiver && (pickedMethod === "swim" || pickedMethod === "climb") && !matchedViaLink && !matchedViaKind
      // Nor does swimming to a window say how they get in at it.
      const method = inRiver && pickedMethod === "swim" ? undefined : pickedMethod
      const hasExplicitConstraint = Boolean(matchedViaLink || matchedViaKind || (pickedMethod && pickedMethod !== "walk" && !strokes))
      const routeIntent: RouteIntent = pick.routeIntent ?? (hasExplicitConstraint ? "explicit" : "flexible")
      // Dash, as the action or with a Bonus Action that moves as one (Cunning Action, Step of the Wind, Adrenaline Rush).
      const usedRule = bonusRuleFor(character, used?.id)
      const dash = (pick.check === "dash" && !actionUsed) || !!usedRule?.dash
      const routeConstraint: RouteConstraint | undefined = hasExplicitConstraint
        ? {
            ...(matchedViaLink ? { viaLinkId: matchedViaLink.id } : {}),
            ...(matchedViaKind ? { viaKind: matchedViaKind } : {}),
            ...(method ? { method } : {}),
            routeIntent,
            ...(dash ? { allowDash: true } : {}),
            ...(pickedMethod === "swim" ? { allowSwim: true } : {}),
          }
        : undefined
      // A pocket is picked at arm's length, so the thief goes to their mark, as a blow in melee closes with its target.
      const pocketed = typeof pick.pocketId === "string" ? options?.encounter?.pockets?.find((p) => p.id === (pick.pocketId as string).trim())?.npcId : undefined
      const markId = pick.check === "pickpocket" ? (pocketed ?? (pick.target?.trim() || undefined)) : undefined
      const mark = markId && !pick.staysPut ? others.find((o) => o.id === markId && o.position)?.id : undefined
      const ask: MoveAsk = pickedPoint
        ? { at: pickedPoint, ...(pickedMethod === "jump" && routeConstraint ? { constraint: routeConstraint } : {}) }
        : clickedExtra && !pick.moveAway && !pick.moveSpot
          ? { to: clickedExtra.id }
          : {
              to: mark ?? (pick.moveTo?.trim() || clickedMove || patient),
              away: mark ? undefined : pick.moveAway?.trim() || undefined,
              feet: pick.moveFeet,
              ...(pick.moveSpot ? { spot: pick.moveSpot } : {}),
              ...(pick.moveStance && !mark ? { stance: pick.moveStance, ...(pick.moveAgainst?.trim() ? { other: pick.moveAgainst.trim() } : {}) } : {}),
              ...(pick.jumpKind ? { jump: pick.jumpKind, running: pick.jumpRunning } : {}),
              ...(routeConstraint ? { constraint: routeConstraint } : {}),
              ...(pick.stanceChange === "stay-prone" ? { crawling: true } : {}),
              ...(pickedMethod === "fly" || pick.altitude !== undefined ? { flying: true, ...(pick.altitude !== undefined ? { altitude: pick.altitude } : {}) } : {}),
            }
      // One already hidden who says they hide, and goes nowhere, only stays as they are: nothing is rolled. Nor is it for
      // one who goes on hidden after a Stealth roll that still holds (../sheet/hiding).
      // A Stealth roll that holds answers a scene's own difficulty too: 17 kept slips past a DC 13 with no new roll, and a
      // harder place asks for one.
      if ((pick.check === "hide" || sneaks) && isHidden(character)) {
        const bound = ask.at ?? (ask.to && floor ? placeAsked(floor, ask, activeMover?.position)?.at : undefined)
        const there = !!bound && !!activeMover?.position && between(activeMover.position, bound) <= 5
        const goes = !pick.staysPut && !there && !!(sneaks || ask.at || ask.to || ask.away || ask.spot || ask.feet || ask.jump)
        const holds = hideRolled(character) && (!sneaks || hideTotal(character) >= (target ?? HIDE_DC))
        if (goes && holds) also.ruling = { name: STILL_HIDDEN, text: `${character.name ?? "They"} goes on unseen: the Stealth roll of ${hideTotal(character)} still holds.` }
        if (!goes || holds || (pick.check === "hide" && hideRolled(character))) pick.check = "none"
        if (!goes) for (const key of ["at", "to", "away", "spot", "feet", "stance", "other"] as const) delete ask[key]
      }
      if (outOfFight && extras.some((e) => e.id === ask.to)) also.approached = ask.to
      // Dazed restriction (SRD 5.2.1 Rogue Devious Strikes: Daze / Paladin Abjure Foes): only one of move, action, or Bonus Action.
      if (!outOfFight) {
        const dazedAction = pick.check !== "none" ? dazedBlocks(character as Parameters<typeof dazedBlocks>[0], "action") : undefined
        if (dazedAction) {
          return { roll: null, ruling: { name: "Dazed", text: dazedAction, revise: true } }
        }
        if (also.bonus) {
          const dazedBonus = dazedBlocks(character as Parameters<typeof dazedBlocks>[0], "bonus-action")
          if (dazedBonus) delete also.bonus
        }
      }
      // Creative GM adjudication for novel environmental movement (crates, rope, ally boost, Mage Hand, freezing water, breaking obstacles).
      if (pick.creativeTraversal && activeMover && floor) {
        const validated = validateCreativeTraversal({
          proposal: pick.creativeTraversal,
          encounterId: options?.encounterId ?? "",
          floor,
          mover: activeMover as TraversalMover,
          characters: onFloor as readonly TraversalCreature[],
          fight: !outOfFight,
          ...(printed ? { dc: printed } : {}),
        })
        if (!validated.ok) {
          return {
            roll: null,
            ruling: {
              name: "Traversal Blocked",
              text: validated.reason,
              told: routeTold(character.name, "Traversal Blocked"),
              revise: true,
              ...(validated.alternatives ? { alternatives: validated.alternatives } : {}),
            },
          }
        }
        const extraMove = outOfFight ? 500 : usedRule?.moveBonus?.(character)
        const floorWithLink = validated.link
          ? { ...floor, links: [...(floor.links ?? []).filter((l) => l.id !== validated.link!.id), validated.link] }
          : floor
        const solvedCreative =
          validated.link &&
          activeMover.position &&
          (validated.destination.x !== activeMover.position.x ||
            validated.destination.y !== activeMover.position.y ||
            (validated.destination.z ?? 0) !== (activeMover.position.z ?? 0))
            ? solveTraversal({
                floor: floorWithLink,
                mover: activeMover as TraversalMover,
                others: onFloor as readonly TraversalCreature[],
                destination: validated.destination,
                budget: moveBudget(activeMover, onFloor, dash) + (extraMove ?? 0),
                constraint: { viaLinkId: validated.link.id, routeIntent: "explicit", ...(dash ? { allowDash: true } : {}) },
                fight: !outOfFight,
                lighting,
                hazards: options?.hazards,
                encounterId: options?.encounterId,
              })
            : undefined
        if (validated.check) {
          const skillCheck: Check =
            validated.check.skill === "str" || validated.check.skill === "dex"
              ? { kind: "ability", ability: validated.check.skill }
              : { kind: "skill", skill: validated.check.skill }
          const mod = classCheckBonus(character, skillCheck)
          const rollRequirement: ChosenRoll = {
            check: skillCheck,
            rollType: `${checkName(skillCheck)} (${pick.creativeTraversal.label})`,
            difficulty: validated.check.dc,
            modifier: mod,
            mode: "normal",
            traversal: {
              label: pick.creativeTraversal.label,
              ...(validated.link ? { linkId: validated.link.id } : {}),
              ...(solvedCreative && solvedCreative.path.length > 1
                ? {
                    move: {
                      at: solvedCreative.endpoint,
                      feet: Math.round(solvedCreative.cost),
                      path: solvedCreative.path.slice(1),
                      ...(solvedCreative.segments.length ? { segments: solvedCreative.segments } : {}),
                      ...(dash ? { dash: true as const } : {}),
                      ...(solvedCreative.squeezing ? { squeezing: true } : {}),
                    },
                  }
                : {}),
              ...(solvedCreative?.entryPoint ? { entryAt: solvedCreative.entryPoint, attemptFeet: Math.round(solvedCreative.entryCost ?? solvedCreative.cost) } : {}),
              ...(outOfFight ? { fight: false as const } : {}),
              ...(validated.link?.onFail ? { onFail: validated.link.onFail } : {}),
              ...(validated.worldObject ? { worldObject: validated.worldObject } : {}),
              ...(validated.surface ? { surface: validated.surface } : {}),
              fact: validated.fact,
            },
          }
          return { roll: rollRequirement, ...also }
        }
        if (validated.worldObject) also.worldObjectUpsert = validated.worldObject
        if (validated.surface) also.surfaceAdd = validated.surface
        if (solvedCreative && solvedCreative.ok && solvedCreative.path.length > 1) {
          also.move = {
            at: solvedCreative.endpoint,
            feet: Math.round(solvedCreative.cost),
            path: solvedCreative.path.slice(1),
            ...(dash ? { dash: true as const } : {}),
            ...(solvedCreative.segments.length ? { segments: solvedCreative.segments } : {}),
            ...(solvedCreative.usedLinkIds.length ? { usedLinkIds: solvedCreative.usedLinkIds } : {}),
            ...(solvedCreative.squeezing ? { squeezing: true } : {}),
          }
        }
      }
      // A Bonus Action that moves the hero beside their Speed (Instinctive Pounce with a Rage entered).
      // Out of a fight there are no turns to walk in, as SRD 5.2.1 and BG3 have it: the hero goes where they say in the
      // scene. Thalbern, 39 feet down the bank from a bleeding Lyra after the fight, walked his 30 and was out of reach
      // of the Cure Wounds he came to cast. One who cannot move still cannot.
      const extra = outOfFight ? OUT_OF_FIGHT_FEET : usedRule?.moveBonus?.(character)
      // A name is taken for its id, in a weapon, a spell or a target.
      const named = (given: string | undefined, name: string, id: string) => !!given?.trim() && [id.toLowerCase(), name.toLowerCase()].includes(given.trim().toLowerCase())
      const actionCastRefused =
        actionUsed &&
        pick.check === "cast" &&
        (bonusActionUsed ||
          (!heldBonus.some((entry) => named(pick.spell, entry.spell.name, entry.spell.id)) &&
            !bonusSpells.some((known) => named(pick.spell, known.spell.name, known.spell.id))))
      // A spell of the turn that teleports its caster (../sheet/spell-rules `teleports`): the move is where it takes them,
      // with no walk, as far as the spell goes, and it is their move this turn.
      const castName = pick.check === "cast" && !actionCastRefused ? pick.spell?.trim().toLowerCase() : undefined
      const leaping = [quick?.spell, knownSpells.find((entry) => !!castName && [entry.spell.id, entry.spell.name.toLowerCase()].includes(castName))?.spell].find(
        (spell) => !!spell && !!spellRule(spell.id)?.teleports
      )
      const leap = leaping && spellRule(leaping.id)?.teleports
      // The Hide action goes into cover before its Stealth roll: to the place named, or the nearest cover in reach, out
      // of sight of the enemies who stand on the floor and can look (../sheet/moves `coverToHide`).
      const hide = pick.check === "hide" ? { from: others.filter((other) => areEnemies(other, character) && !isDown(other) && !isIncapacitated(other)).map((other) => other.id) } : undefined
      const walkFor = (ask: MoveAsk, close?: { target: string; reach: number }) =>
        activeMover && floor
          ? leaping && leap
            ? takeTeleport({
                floor,
                mover: activeMover,
                others,
                ask: aimedSpell && aimedSpell.spellId === leaping.id ? { at: aimedSpell.at } : ask,
                feet: leap.feet ?? rangeFeet(leaping.range) ?? 0,
                sees: !!leap.sees,
                lighting,
              })
            : takeMove({ floor, mover: activeMover, others: onFloor, ask, dash, close, ...(extra ? { extra } : {}), ...(hide ? { hide } : {}), ...(outOfFight && options?.hurries ? { leaps: true } : {}), lighting, hazards: options?.hazards, encounterId: options?.encounterId })
          : undefined
      // One Frightened goes no nearer to what they fear (../sheet/dread). Where that is what kept them from going, or from
      // a blow or a touch that fell short, the refusal says so, and a hero has their turn back to do something else.
      let afraid: Refusal | undefined
      const fearOf = (goal: Point | undefined, reach: number): Refusal | undefined => {
        const feared = activeMover && dreadHolds(activeMover, others, goal, reach)
        return feared && { ...dreadRuling(character, feared), ...("type" in character && character.type === "pc" ? { revise: true as const } : {}) }
      }
      const orAfraid = (refused: Refusal): Refusal => (afraid && (refused.name === "Out Of Reach" || refused.name === "Out Of Range") ? afraid : refused)
      // Branka stepped in front of Ilya and swung at Barok: she stopped beside Ilya, 21 feet unspent, and her swing was
      // refused as out of reach. One who goes to a friend and strikes or touches another goes on to that other, when
      // their move gets them there.
      const moveFor = (close?: { target: string; reach: number }) => {
        const walked = walkFor(ask, close)
        const bound = onFloor.find((other) => other.id === (ask.to ?? close?.target))
        afraid = leap || !activeMover ? undefined : fearOf(ask.at ?? bound?.position ?? (ask.to && floor ? placeAsked(floor, ask, activeMover.position)?.at : undefined), bound && !ask.at ? (close?.target === bound.id ? close.reach : 5) : 0)
        const target = close && onFloor.find((other) => other.id === close.target)
        const beside = ask.to && ask.to !== close?.target && onFloor.some((other) => other.id === ask.to)
        if (!close || !target || !beside || ask.at || ask.away || ask.jump || ask.spot || ask.feet || ask.constraint || !activeMover) return walked
        const reaches = (move: Moved | undefined) =>
          attackReach({ distance: feetBetween(move ? { ...activeMover, position: move.at } : activeMover, target) ?? 0, reach: close.reach }) !== "out"
        if (reaches(walked)) return walked
        const { to: _friend, stance: _stance, other: _other, ...rest } = ask
        const onward = walkFor(rest, close)
        return onward && reaches(onward) ? onward : walked
      }
      const moved = (move: Moved | undefined) => {
        if (move) also.move = move
        else delete also.move
        // A move held back for after the roll may yet take them aboard.
        const ashore = () => (floor && !outOfFight && !pick.moveAfterTo && !pick.moveAfterAway ? stillAshore({ floor, from: activeMover?.position, check: pick.check, moved: move }) : undefined)
        // Nor one that may yet take them off it, as a leap may.
        const stays = () => (floor && !outOfFight && !pick.moveAfterTo && !pick.moveAfterAway && !ask.jump ? stillAboard({ floor, from: activeMover?.position, check: pick.check, moved: move, ends: toldEnds }) : undefined)
        const short = options?.judged && activeMover && floor ? (stays() ?? shortWalk({ floor, mover: activeMover, others: onFloor, ask, moved: move }) ?? ashore()) : undefined
        if (short) also.short = short
        else delete also.short
        return move
      }
      // Route-preserving check for explicit/conditional route requests:
      // never silently substitute another route and never spend resources on an impossible/unaffordable explicit route.
      const isPcTurn = "type" in character && character.type === "pc"
      const checkConstrainedRoute = (targetForAttack?: { id: string; reach?: number; weaponId?: string }) => {
        // Outside a fight nothing bars a way round, but a long jump is still a long jump.
        if (!activeMover || !floor || !routeConstraint || (outOfFight && routeConstraint.method !== "jump")) return undefined
        const targetActor = targetForAttack
          ? onFloor.find((o) => o.id === targetForAttack.id)
          : ask.to
            ? onFloor.find((o) => o.id === ask.to)
            : undefined
        const destPlace = targetActor ? undefined : placeAsked(floor, ask, activeMover.position)
        const destPoint = ask.at ?? targetActor?.position ?? (destPlace && (destinationOf({ floor, mover: activeMover, others: onFloor, ask, place: destPlace }) ?? destPlace.at))
        if (!destPoint) return undefined
        const prev = previewMovementAction({
          floor,
          mover: activeMover as TraversalMover,
          characters: [activeMover as TraversalCreature, ...(onFloor as readonly TraversalCreature[])],
          destination: destPoint,
          ...(targetActor ? { targetId: targetActor.id } : {}),
          ...(destPlace ? { placeId: destPlace.id } : {}),
          constraint: destPlace && routeConstraint.method === "jump" && !routeConstraint.viaLinkId && !routeConstraint.viaKind && visibleLinks.some((link) => link.id === destPlace.id) ? { ...routeConstraint, viaLinkId: destPlace.id } : routeConstraint,
          ...(extra ? { extra } : {}),
          followUp: targetForAttack ? "attack" : pick.check === "cast" ? "cast" : "none",
          ...(targetForAttack?.weaponId ? { weaponId: targetForAttack.weaponId } : {}),
          fight: !outOfFight,
          disengaged: pick.check === "disengage" || bonusDisengages(character, used?.id, 0),
          lighting,
          hazards: options?.hazards,
          encounterId: options?.encounterId,
          respectVisibility: isPcTurn,
        })
        const dread = prev.reachable ? undefined : fearOf(destPoint, targetActor ? 5 : 0)
        if (dread) return { kind: "revise" as const, ruling: dread }
        if (!prev.reachable && (routeConstraint.routeIntent === "explicit" || routeConstraint.routeIntent === "conditional")) {
          const why = prev.blocked ? "Route Blocked" : prev.requiresDash ? "Needs Dash" : "Out Of Reach"
          return {
            kind: "revise" as const,
            ruling: {
              name: why,
              text: prev.summary,
              told: routeTold(character.name, why),
              revise: true as const,
              ...(prev.alternatives.length
                ? { alternatives: prev.alternatives.map((a) => `${a.label} (${Math.round(a.costFeet)} ft${a.reachableWithoutDash ? "" : a.reachableWithDash ? ", needs Dash" : ", out of reach"})`) }
                : {}),
            },
          }
        }
        if (prev.reachable && prev.checksRequired.length > 0) {
          const req = prev.checksRequired[0]
          const skillCheck: Check =
            req.check.skill === "str" || req.check.skill === "dex"
              ? { kind: "ability", ability: req.check.skill }
              : { kind: "skill", skill: req.check.skill }
          return {
            kind: "check" as const,
            roll: {
              check: skillCheck,
              rollType: `${checkName(skillCheck)} (${req.linkLabel})`,
              difficulty: req.check.dc,
              modifier: classCheckBonus(character, skillCheck),
              mode: "normal" as const,
              traversal: {
                label: req.linkLabel,
                linkId: req.linkId,
                move: {
                  at: prev.landingPoint,
                  feet: Math.round(prev.movementCostFeet),
                  path: prev.path.slice(1),
                  ...(prev.segments.length ? { segments: prev.segments } : {}),
                  ...(dash ? { dash: true as const } : {}),
                },
                ...(req.short ? { entryAt: req.short, attemptFeet: Math.round(prev.movementCostFeet) } : {}),
                ...(req.onFail ? { onFail: req.onFail } : {}),
                ...(outOfFight ? { fight: false as const } : {}),
              },
            } satisfies ChosenRoll,
          }
        }
        return undefined
      }
      if (!also.move) {
        if (pick.check !== "attack" && pick.check !== "cast") {
          const checked = checkConstrainedRoute()
          if (checked?.kind === "revise") {
            return { roll: null, ruling: checked.ruling }
          }
          if (checked?.kind === "check") {
            return { roll: checked.roll, ...also }
          }
        }
        if (!moved(moveFor()) && afraid && isPcTurn && (pick.check === "none" || pick.check === "dash")) {
          console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, refused: "frightened" })
          return { roll: null, ruling: afraid }
        }
      }
      // Move-Attack-Move: post-action movement intent (resolved after the action/final attack using remaining Speed).
      const afterTo = pick.moveAfterTo?.trim() || undefined
      const afterAway = pick.moveAfterAway?.trim() || undefined
      const afterSpot = pick.moveAfterSpot
      if (mover && floor && (afterTo || afterAway || afterSpot)) {
        const disengagedAfter = (pick.check === "disengage" && !actionUsed) || bonusDisengages(character, used?.id, pick.moveAfterFeet ?? 0)
        also.moveAfter = {
          ...(afterTo ? { to: afterTo } : {}),
          ...(afterAway ? { away: afterAway } : {}),
          ...(pick.moveAfterFeet !== undefined ? { feet: pick.moveAfterFeet } : {}),
          ...(afterSpot ? { spot: afterSpot } : {}),
          ...(pick.moveAfterStance ? { stance: pick.moveAfterStance } : {}),
          ...(dash ? { dash: true as const } : {}),
          ...(disengagedAfter ? { disengaged: true as const } : {}),
          ...(outOfFight ? { fight: false as const } : {}),
          ...(extra ? { extra } : {}),
        }
      }
      // The move a hero makes once a check breaks the grapple a holder has on them, walked as though that grip were gone.
      const freedMove = (holder: string): FreedMove | undefined => {
        if (!mover || !floor) return undefined
        const grip = mover.conditions?.find((entry) => entry.id === "grappled" && entry.source === holder)
        const gone = (entry: ConditionEntry) => entry.source === holder && (entry === grip || (grip?.attack !== undefined && entry.attack === grip.attack))
        const loose = { ...mover, conditions: (mover.conditions ?? []).filter((entry) => !gone(entry)) }
        const walked = takeMove({ floor, mover: loose, others, ask, dash, ...(extra ? { extra } : {}), lighting })
        if (!walked) return undefined
        return {
          move: {
            at: walked.at,
            feet: walked.feet,
            path: walked.path,
            ...(walked.segments?.length ? { segments: walked.segments } : {}),
            ...(walked.dash ? { dash: true as const } : {}),
          },
          ...(also.fight === false ? { fight: false as const } : {}),
          ...(bonusDisengages(loose, used?.id, walked.feet) ? { disengaged: true as const } : {}),
        }
      }
      // Whether an enemy stands within 5 feet of the roller, up and able to act: a ranged attack then has Disadvantage.
      const pressed = (who: typeof character) => {
        const from = floor ? placedOf(who) : undefined
        return (
          !!from &&
          others.some((other) => {
            const at = placedOf(other)
            return !!at && areEnemies(other, character) && !isDown(other) && !isIncapacitated(other) && within(from, at, 5)
          })
        )
      }
      // Scene rule (e.g., Battle on the Boat's cold river): a character in the water must spend this turn
      // swimming to the bank or climbing back aboard, and cannot cast spells or attack while in the water.
      if (inRiver) {
        const bonusIsSpell = Boolean(used && bonusSpells.some((s) => s.spell.id === used.id))
        const triesActionInWater =
          pick.check === "cast" ||
          Boolean(pick.spellNamed?.trim()) ||
          bonusIsSpell ||
          pick.check === "attack" ||
          isHold(pick.check) ||
          pick.check === "ready" ||
          pick.check === "help" ||
          pick.check === "dodge"
        if (triesActionInWater) {
          return {
            roll: null,
            ruling: {
              name: "In The River",
              text: `${character.name} is in the river and must spend this turn swimming to the bank or climbing back aboard — they cannot cast spells or attack while in the water.`,
              ...(isPcTurn ? { revise: true as const } : {}),
              alternatives: ["Swim to the river bank", "Climb back aboard the tug"],
            },
          }
        }
      }
      // Combat action economy: once a hero spent their Action this turn (e.g. Utilize to don/doff a Shield or Help),
      // refuse another Action with `revise: true` so they keep their remaining movement / Bonus Action instead of losing the turn!
      if (actionUsed && pick.check !== "none" && (pick.check !== "cast" || actionCastRefused)) {
        const remFeet = activeMover ? moveBudget(activeMover, onFloor, false) : 0
        const bonusLeft = !bonusActionUsed && bonusActions.length > 0
        const hint = [remFeet > 0 ? `${remFeet} ft of movement` : "", bonusLeft ? "your Bonus Action" : ""].filter(Boolean).join(" and ")
        return {
          roll: null,
          ruling: {
            name: "Action Already Used",
            text: `${character.name} already used their Action this turn.${hint ? ` You still have ${hint} available.` : ""}`,
            ...(isPcTurn ? { revise: true as const } : {}),
          },
        }
      }
      if (pick.check === "cast") {
        // A spell is one the caster holds and uses again with no cost, or one of their own with a slot for it. One the
        // caster lacks, or cannot pay for, is not cast.
        const castSlot = (id: string) => {
          const paying = castCost(character, id, false, undefined, false, false, sightCtx)
          return "cost" in paying && (paying.cost.kind === "slot" || paying.cost.kind === "item") ? paying.cost.level : undefined
        }
        const again =
          held.find((entry) => named(pick.spell, entry.spell.name, entry.spell.id)) ??
          (castThenUsed ? heldAgain(castThenUsed.spell, castSlot(castThenUsed.spell.id) ?? castThenUsed.castLevel ?? castThenUsed.spell.level) : undefined)
        const known = again ? undefined : knownSpells.find((entry) => named(pick.spell, entry.spell.name, entry.spell.id))
        // Whether the spell makes a spell attack now: as it is cast, or as it is used again.
        const attacking = again ? !!again.spell.attack : !!known && attacksWhenCast(known.spell)
        // A slot named that the caster lacks, or below the spell's level, falls to the lowest that can pay.
        // Beside a Bonus Action that changes the hero (leaving Wild Shape's form), the spell is cast as it leaves them.
        const acting = usedRule?.becomes ? usedRule.becomes(character) : character
        const cost = known && castCost(acting, known.spell.id, pick.ritual === true, pick.slot, pick.item === true, pick.calls === true, sightCtx)
        const uncalled = !!cost && !("problem" in cost) && cost.cost.kind === "free" && !!known?.given && cost.cost.feature === known.given.feature && pick.calls !== true
        const paid = cost && !("problem" in cost) && !uncalled ? cost : undefined
        const spell = again?.spell ?? (paid ? known?.spell : undefined)
        const pcAgain = "type" in character && character.type === "pc" ? { revise: true as const } : {}
        if (!spell) {
          if (cost && "problem" in cost && known?.needsDimOrDark) {
            also.ruling = { name: "Too Bright", text: `${cost.problem} The spell is not cast.`, ...pcAgain }
          }
          console.log("[LLM] Roll requirement decision:", {
            character: character.name,
            requiresRoll: false,
            cast: pick.spell,
            refused: cost && "problem" in cost ? cost.problem : uncalled ? `cast by ${known?.given?.name} only when the player calls on it` : "not one of their spells",
          })
          return { roll: null, ...also }
        }
        // A spell that takes a minute or more to cast is not cast while a fight is on. The game master says whether one
        // is, since every encounter runs in rounds and Initiative, a talk as well as a fight. A Ritual is cast slowly
        // outside a fight only, as the read is told.
        // Divine Intervention casts any L1-5 non-Reaction Cleric spell as a single Magic action (`asAction: true`), and
        // Pact of the Chain casts Find Familiar as a Magic action.
        const asActionFeature = (paid?.cost.kind === "free" && !!known?.given?.asAction) || known?.from === "pact-of-the-chain"
        const long = !again && !asActionFeature && longCasting(spell)
        const slow = long || (!again && paid?.cost.kind === "ritual" ? "10 minutes as a ritual" : undefined)
        const urgent = options?.roundBudget !== undefined && options.roundBudget <= 2
        if (slow && (options?.encounterMode === "combat" || pick.fight === true)) {
          also.ruling = { name: "Too Long For A Fight", text: `${spell.name} takes ${slow} to cast, and cannot be cast while a fight is on. The spell is not cast.`, ...pcAgain }
          console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, cast: spell.id, refused: "too long to cast in a fight" })
          return { roll: null, ...also }
        }
        if (slow && urgent) {
          also.ruling = { name: "Not Enough Time", text: `${spell.name} takes ${slow} to cast, and there is no time for it in this brief moment. The spell is not cast.`, ...pcAgain }
          console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, cast: spell.id, refused: "too long for an urgent scene" })
          return { roll: null, ...also }
        }
        // A costly Material component is paid from the hero's pack, save for a magic item's casting or a feature's that
        // needs no material (Divine Intervention, Dragon Companion for Summon Dragon): the read names which valuables, and the engine weighs them.
        const material =
          !again && paysMaterials && !spellRule(spell.id)?.weaponStrike && !classSkipsMaterial(character, spell) && paid?.cost.kind !== "item" && !(paid?.cost.kind === "free" && pick.calls === true)
            ? payMaterial(character, spell, pick.components ?? [])
            : undefined
        if (material && "problem" in material) {
          also.ruling = { name: "Material Component", text: `${material.problem} The spell is not cast.`, ...pcAgain }
          console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, cast: spell.id, refused: material.problem })
          return { roll: null, ...also }
        }
        const spends = material ? packSpends(material.uses) : []
        // The slot the spell is cast at: the one it is held at, the one spent, or a stat block's printed level.
        const slotLevel = again ? again.slot : paid?.cost.kind === "slot" || paid?.cost.kind === "item" ? paid.cost.level : (known?.castLevel ?? spell.level)
        const type = damageTypeIdSchema.safeParse(pick.damageType?.trim().toLowerCase())
        // The class's choices that ride a cast (Metamagic): each kept where it goes with the spell, and the spell as they
        // make it, for its range and how many it takes. A spell used again is not cast, and takes none.
        const ridden: Record<string, string | true> = {}
        const spent = paid?.cost.kind === "slot" ? paid.cost.level : undefined
        for (const { rule, values } of again ? [] : choices) {
          const value = rule.rides === "cast" ? choiceValue(rule, values) : undefined
          if (value !== undefined && rule.cast?.fits(acting, { spell, level: slotLevel, slot: spent, ...(type.success ? { damageType: type.data } : {}) }, value)) ridden[rule.key] = value
        }
        const shaped = shapedCast(ridden, { spell, level: slotLevel, slot: spent })
        // A spell cast on the dead (Raise Dead) takes one who is dead and still here.
        const takesDead = !!spellRule(spell.id)?.takesDead
        const everyone = (options?.present ?? []).filter((other) => (!isDead(other) || takesDead) && !hasFled(other))
        const asked = [...(pick.targets ?? []), ...(pick.target ? [pick.target] : [])]
        // On a floor an area is measured, so those named are its aim and not its count.
        let chosen = [...new Set(asked.flatMap((given) => everyone.find((other) => named(given, other.name, other.id))?.id ?? []))].slice(
          0,
          mover && spell.range.area ? undefined : targetLimit(shaped.spell, shaped.level, casterLevel, acting)
        )
        if (spell.id === "plane-shift" && self) {
          if (asked.some(id => id !== self && !everyone.some(c => named(id, c.name, c.id)))) {
            return { roll: null, ...also, ruling: { name: "Missing Traveller", text: "All travellers must be present to link hands. The spell is not cast." } }
          }
          chosen = [...new Set([self, ...chosen])]
          if (chosen.length > 9) {
            return { roll: null, ...also, ruling: { name: "Too Many Travellers", text: "Plane Shift takes at most eight passengers." } }
          }
          const consent = choiceFor(spell)
          if (chosen.length > 1 && consent !== "willing") {
            return { roll: null, ...also, ruling: {
              name: consent === "unconfirmed" ? "Consent Required" : "Consent Unknown",
              text: "Plane Shift requires every passenger to agree and link hands. The spell is not cast.",
            } }
          }
        }
        // One named who is away is not cast on, and the spell is kept.
        const gone = chosen.length ? undefined : awayNow.find((other) => asked.some((given) => named(given, other.name, other.id)))
        if (gone) {
          also.ruling = notHere(gone, `${spell.name} is not cast.`)
          console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, cast: spell.id, refused: "the one named is away" })
          return { roll: null, ...also }
        }
        // No one named: a spell on the caster alone is theirs, a spell attack lands on the only foe here, and healing is
        // the caster's own. A spell attack aimed at a thing is no attack on the foe beside it.
        if (!chosen.length) {
          const atThing = places.some((id) => id === pick.spellPlace || asked.includes(id))
          if (attacking && standing.length === 1 && !atThing) chosen = [standing[0].id]
          else if (self && ((spell.range.kind === "self" && !spell.range.area) || spell.healing)) chosen = [self]
        }
        // An invocation's spell cast with no slot "on yourself" (Armor of Shadows) is the caster's, whoever is named.
        if (known?.selfOnly && paid?.cost.kind !== "slot" && self) chosen = [self]
        // A spell that teleports its caster is cast on them: where it takes them is the move (../sheet/spell-rules `teleports`).
        if (spellRule(spell.id)?.teleports && self) chosen = [self]
        // A spell the game tells needs no one named: the game master rules on whom it reaches.
        const told = spellLabel(spell) === "told"
        // One that does nothing to anyone as it is cast needs no one named either (Flame Blade, Flaming Sphere).
        const idle = !again && !!spellRule(spell.id)?.again?.onlyLater
        const spellAimAt = aimedSpell && aimedSpell.spellId === spell.id ? aimedSpell.at : undefined
        // A damaging or attack spell aimed at an object, lock, or door (no creature target, not a weapon-strike cantrip)
        // still spends its slot and records the cast rather than being silently dropped as a free environmental effect.
        const objectCast = !told && !idle && !chosen.length && !spellAimAt && !!(spell.damage || spell.attack) && !spellRule(spell.id)?.weaponStrike
        const falls = !told && !idle && !!(spell.attack || spell.saves || spell.damage || spell.healing || spell.conditions || spellRule(spell.id)?.held?.away)
        if (falls && !chosen.length && !spellAimAt && !objectCast) {
          also.ruling = { ...noTarget(spell), ...pcAgain }
          console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, cast: spell.id, refused: "no one here to cast it on" })
          return { roll: null, ...also }
        }
        // Space, on a floor. A touch closes with the one touched, as a melee attack does. Then the spell falls where
        // everyone stands: within its range, past no total cover, and on whoever is in its area.
        // A melee spell attack with a range of Self (Vampiric Touch) reaches as a touch does. Spiritual Weapon used again
        // strikes from where its force is, which the floor does not hold, so it is not measured.
        const firstTarget = spell.id === "plane-shift" ? chosen.find(id => id !== self) : chosen[0]
        const touched = (shaped.spell.range.kind === "touch" || (shaped.spell.range.kind === "self" && attacking && spell.attack === "melee")) && firstTarget !== self ? firstTarget : undefined
        const stood = withMove(acting, moved(moveFor(touched ? { target: touched, reach: 5 } : undefined)))
        const unplaced = !!again?.unplaced
        // Used again, a spell that reaches farther than its range says is measured by that reach (Produce Flame's 60 feet).
        const reaching = again?.reach ? { ...shaped.spell, range: { kind: "feet" as const, distance: again.reach } } : shaped.spell
        const spaced =
          mover && floor && !unplaced && !spellRule(spell.id)?.weaponStrike && !objectCast && !(told && !chosen.length && !spellAimAt)
            ? castInSpace({ spell: reaching, caster: { ...stood, id: mover.id }, everyone, named: chosen, floor, again: !!again, ...(spellAimAt ? { aimAt: spellAimAt } : {}) })
            : undefined
        if (spaced?.problem) {
          also.ruling = orAfraid(spaced.problem)
          console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, ...also })
          return { roll: null, ...also }
        }
        if (spell.id === "plane-shift" && spaced && chosen.some(id => !spaced.targets.includes(id))) {
          return { roll: null, ...also, ruling: { name: "Out Of Reach", text: "All travellers must link hands. The spell is not cast." } }
        }
        if (spaced) chosen = spaced.targets
        const forSkill = skillIdSchema.safeParse(pick.helps?.trim().toLowerCase())
        // A place is a visual focus, separate from creature targets and tactical coordinates.
        const selected = options?.target
        const place = selected && (selected.kind === "prop" || selected.kind === "place") && !pickedPoint && !aimedSpell
          ? selected.id
          : places.find((id) => id === pick.spellPlace || asked.includes(id))
        const cast = {
          spell: spell.id,
          ...(place ? { place } : {}),
          targets: chosen,
          ...(spaced && Object.keys(spaced.cover).length ? { cover: spaced.cover } : {}),
          ...(spaced?.measured ? { measured: true as const } : {}),
          // Where an area that stays on the floor is put (../sheet/spell-space).
          ...(spaced?.aim ? { aim: spaced.aim } : {}),
          ...(spaced?.at ? { at: spaced.at } : {}),
          ...(spaced?.to ? { to: spaced.to } : {}),
          ...(paid?.cost.kind === "ritual" ? { ritual: true as const } : {}),
          ...(type.success ? { damageType: type.data } : {}),
          ...(forSkill.success ? { skill: forSkill.data } : {}),
          // What the caster chose for a spell that asks a choice (Spell Choices).
          ...(choiceFor(spell) ? { choice: choiceFor(spell) } : {}),
          // The slot level spent, for a hero, or held. An NPC's stat block may print the level it casts at.
          ...(again || paid?.cost.kind === "slot" || known?.castLevel || (paid?.cost.kind === "item" && slotLevel > spell.level) ? { level: slotLevel } : {}),
          // Cast from a magic item: the item's charges or use are spent, at the item's save DC where it states one.
          ...(paid?.cost.kind === "item" ? { item: true as const } : {}),
          ...(paid?.cost.kind === "free" && pick.calls === true && paid.known.given?.feature === paid.cost.feature ? { called: true as const } : {}),
          ...(again ? { again: true as const } : {}),
          ...(Object.keys(ridden).length ? { choices: ridden } : {}),
          // The valuables in the hero's pack the spell consumes, by place and how many.
          ...(spends.length ? { materials: spends } : {}),
        }
        const casting = spellcastingFor(acting, spell.id, paid?.cost.kind === "item")
        if (spellRule(spell.id)?.weaponStrike) {
          const target = everyone.find((other) => other.id === chosen[0])
          const prof = proficientWeaponsFor(acting)
          const pickedWeapon = prof.find((w) => named(pick.weapon, w.name, w.id)) ?? prof[0]
          const tsChoice = choiceFor(spell)
          const tsAttack = pickedWeapon ? trueStrikeAttack({ ...acting, id: self ?? character.name, name: character.name } as Parameters<typeof trueStrikeAttack>[0], pickedWeapon.id, tsChoice === "radiant" ? "radiant" : undefined) : undefined
          if (!target || !tsAttack || !casting) {
            also.ruling = { name: "Cannot Cast", text: `${character.name} cannot cast ${spell.name} without a proficient weapon and target.`, ...pcAgain }
            return { roll: null, ...also }
          }
          const tsStood = withMove(acting, moved(moveFor(tsAttack.reach !== undefined ? { target: target.id, reach: tsAttack.reach } : undefined)))
          const made = attackRequirement({
            character: { ...tsStood, id: self ?? character.name, name: character.name, type: character.type ?? "pc" } as InScene,
            target: target as InScene,
            attack: tsAttack,
            present: (options?.present ?? []) as InScene[],
            floor: floor && mover ? floor : undefined,
            lighting,
            mode: pick.mode,
            reason: pick.reason,
            cover: pick.cover,
            moved: also.move?.feet,
          })
          if ("ruling" in made) {
            also.ruling = orAfraid(made.ruling)
            return { roll: null, ...also }
          }
          const rollRequirement: ChosenRoll = {
            cast: { ...cast, targets: [target.id], weapon: pickedWeapon.id, ...(made.roll.attack.cover ? { cover: { [target.id]: made.roll.attack.cover } } : {}) },
            rollType: tsAttack.name,
            difficulty: made.roll.difficulty,
            modifier: made.roll.modifier,
            mode: made.roll.mode,
            ...(made.roll.reasons ? { reasons: made.roll.reasons } : {}),
          }
          console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: true, ...rollRequirement })
          return { roll: rollRequirement, ...also }
        }
        if (attacking && !objectCast) {
          // A spell attack is the caster's to throw, against the first target's Armor Class.
          const target = everyone.find((other) => other.id === chosen[0])
          const armorClass = target && combatStatsOf(target)?.armorClass
          if (!target || armorClass === undefined || !casting) {
            also.ruling = { name: "Cannot Cast", text: `${character.name} has no valid target for ${spell.name}.`, ...pcAgain }
            return { roll: null, ...also }
          }
          // The caster as the Bonus Action beside the cast leaves them, since it is applied first (Innate Sorcery).
          const caster = { ...stood, id: self ?? character.name, name: character.name, type: character.type ?? "pc" } as Featured
          const readied = used && usedRule ? (usedRule.use({ characters: [caster], actor: caster, action: used, roll: () => 1 }).characters[0] ?? caster) : caster
          const found = [
            ...(self ? [...spellAttackModes({ ...readied, id: self }, { ...target, type: target.type ?? "npc" }, spell, everyone, lighting), ...attackModesFromSpells(character, target)] : []),
            // A ranged spell attack has Disadvantage with an enemy within 5 feet who is up and able to act.
            ...(spell.attack === "ranged" && pressed(stood) ? [{ mode: "disadvantage" as const, from: "Enemy Within 5 Feet" }] : []),
          ]
          // No Advantage at all against one whose feature bars it (Elusive).
          const { picked, typed, barred } = withAdvantageBarred(target, pick.mode ?? "normal", found)
          const reasons = [...(picked !== "normal" && pick.reason?.trim() ? [pick.reason.trim()] : []), ...typed.map((source) => source.from), ...(barred ? [barred] : [])]
          const spellModParts = (() => {
            if (!character.sheet || !casting.ability) return undefined
            const pb = casting.attackBonus - casting.modifier - itemBonusParts(character.sheet, "spell-attack-rolls").reduce((sum, part) => sum + part.value, 0)
            const parts = [
              ...(pb !== 0 ? [{ from: "Proficiency", value: pb }] : []),
              ...(casting.modifier !== 0 ? [{ from: abilityById.get(casting.ability)?.name ?? casting.ability.toUpperCase(), value: casting.modifier }] : []),
              ...itemBonusParts(character.sheet, "spell-attack-rolls"),
            ]
            return parts.reduce((sum, part) => sum + part.value, 0) === casting.attackBonus ? parts : undefined
          })()
          const rollRequirement: ChosenRoll = {
            cast,
            rollType: spell.name,
            difficulty: armorClass + coverBonus(spaced?.cover[target.id] ?? "none"),
            modifier: casting.attackBonus,
            ...(spellModParts?.length ? { modifierParts: spellModParts } : {}),
            mode: combineModes([picked, ...typed.map((source) => source.mode)]),
            ...(reasons.length ? { reasons } : {}),
          }
          console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: true, ...rollRequirement })
          return { roll: rollRequirement, ...also }
        }
        const resolved: RequiredCast = { cast, rollType: spell.name, difficulty: casting?.saveDc ?? 0, modifier: 0, mode: "normal" }
        console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, cast })
        return { roll: null, cast: resolved, ...also }
      }
      if (pick.check === "attack") {
        // The pick names a weapon and a target off the two lists, by id. One left out is settled where only one could
        // be meant: the roller's only attack, and for a target the only one here, the one the Bonus Action is aimed
        // at, or the only one the action's own words name.
        // Beside a Bonus Action that changes the hero (Wild Shape's form), the attack is made as it leaves them.
        const becomes = usedRule?.becomes
        const acting = becomes ? becomes(character) : character
        const own = becomes ? attacksOf(acting) : attacks
        const attack = own.find((entry) => named(pick.weapon, entry.name, entry.id)) ?? (!pick.weapon?.trim() && own.length === 1 ? own[0] : undefined)
        const said = new Set(action.toLowerCase().match(/[\w'-]+/g) ?? [])
        const spoken = targets.filter((other) => (other.name.toLowerCase().match(/[\w'-]+/g) ?? []).some((word) => !["the", "a", "an", "of"].includes(word) && said.has(word)))
        const meant = standing.length === 1 ? standing[0] : (targets.find((other) => named(pick.bonusTarget, other.name, other.id)) ?? (spoken.length === 1 ? spoken[0] : undefined))
        const target = targets.find((other) => named(pick.target, other.name, other.id)) ?? (pick.target?.trim() ? undefined : meant)
        // One named who is away is not attacked.
        const gone = target ? undefined : awayNow.find((other) => named(pick.target, other.name, other.id))
        if (gone) {
          also.ruling = notHere(gone, "The attack is not made.")
          console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, refused: "the one attacked is away" })
          return { roll: null, ...also }
        }
        // Nor is one who has them Charmed. A hero is told so and may do something else.
        const charmer = target || !isPcTurn ? undefined : (options?.present ?? []).find((other) => named(pick.target, other.name, other.id) && isCharmedBy(character, other, options?.present))
        if (charmer) {
          also.ruling = { name: "Charmed", text: `${charmer.name} has ${character.name} Charmed, so ${character.name} cannot attack them.`, revise: true }
          console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, refused: "charmed by the one attacked" })
          return { roll: null, ...also }
        }
        if (!attack) throw new Error(`The game master asked for an attack with "${pick.weapon ?? ""}", which ${character.name} does not have.`)
        if (!target) throw new Error(`The game master asked for an attack on "${pick.target ?? ""}", who is not here to attack.`)
        if (combatStatsOf(target)?.armorClass === undefined) throw new Error(`${target.name} has no sheet or stat block to attack.`)
        // Space, where the encounter has a floor and the two stand on it. A melee attack on one out of reach closes with them first, as far as the
        // move goes. A weapon that can be thrown is thrown from where they stand when the target is in its range and no
        // move was named. Then the distance is measured: out of reach and range, the attack is not made.
        const apart = floor ? feetBetween(character, target) : undefined
        const throws =
          pick.thrown !== false &&
          attack.range &&
          apart !== undefined &&
          !ask.to &&
          !ask.away &&
          !routeConstraint &&
          attackReach({ distance: apart, range: attack.range }) !== "out" &&
          attackReach({ distance: apart, reach: attack.reach }) === "out"
        // Compound Dash + Attack check: if the player explicitly asked to sprint/Dash AND attack without a Bonus Action Dash,
        // check whether normal movement reaches; if Dash is genuinely required, explain the Action tradeoff without consuming the turn!
        if (!outOfFight && pick.wantsDash && !dash && activeMover && floor && attack.reach !== undefined && !throws) {
          const bDash = bonusDashFor(activeMover as TraversalMover)
          if (!bDash) {
            const previewDash = previewMovementAction({
              floor,
              mover: activeMover as TraversalMover,
              characters: [activeMover as TraversalCreature, ...(onFloor as readonly TraversalCreature[])],
              targetId: target.id,
              ...(routeConstraint ? { constraint: routeConstraint } : {}),
              followUp: "attack",
              weaponId: attack.id,
              fight: true,
              lighting,
              hazards: options?.hazards,
              encounterId: options?.encounterId,
              respectVisibility: isPcTurn,
            })
            if (!previewDash.reachable && previewDash.requiresDash) {
              return {
                roll: null,
                ruling: {
                  name: "Needs Dash",
                  text: `Reaching ${target.name} requires Dash (${Math.round(previewDash.fullCostFeet ?? 0)} ft vs ${Math.round(previewDash.remainingBeforeFeet)} ft remaining), which uses your Action and leaves no Action to attack.${previewDash.rangedAlternativeNote ? ` ${previewDash.rangedAlternativeNote}` : ""}`,
                  told: routeTold(character.name, "Needs Dash"),
                  ...(isPcTurn ? { revise: true as const } : {}),
                  ...(previewDash.alternatives.length ? { alternatives: previewDash.alternatives.map((a) => `${a.label} (${Math.round(a.costFeet)} ft)`) } : {}),
                },
              }
            }
          }
        }
        // Constrained route (e.g. "climb through the window and attack Silas"): preserve the constraint strictly!
        if (routeConstraint && attack.reach !== undefined && !throws) {
          const checked = checkConstrainedRoute({ id: target.id, reach: attack.reach, weaponId: attack.id })
          if (checked?.kind === "revise") {
            return { roll: null, ruling: checked.ruling }
          }
          if (checked?.kind === "check") {
            return { roll: checked.roll, ...also }
          }
        }
        const stood = withMove(acting, moved(moveFor(attack.reach !== undefined && !throws ? { target: target.id, reach: attack.reach } : undefined)))
        // A Bonus Action's Advantage on this attack (Steady Aim), for one who has not moved this turn when it is taken holding still.
        const aiming = !!usedRule?.attackModes && !(usedRule.still && also.move)
        // The class's choices with the attack: kept on the attack (a Cunning Strike), or on the turn with the actions
        // they give (Action Surge: the Attack action again, with all its attacks).
        const onAttack: Record<string, string> = {}
        let actions = 1
        // What a choice gives this first attack before it is applied to the turn (Reckless Attack's Advantage).
        const chosenModes: ModeSource[] = []
        // And what it adds to the roll (Sacred Weapon's Charisma modifier).
        let chosenBonus = 0
        // The choices that give up the attack's Advantage as their price (Brutal Strike).
        const forgo: string[] = []
        for (const { rule, values } of choices) {
          // One that takes the Bonus Action (a smite) is left out when the reading uses another.
          const value = rule.rides && !(rule.bonusAction && also.bonus) ? choiceValue(rule, values) : undefined
          if (value === undefined) continue
          if (rule.forgoesAdvantage) {
            if (!rule.forgoesAdvantage(stood, attack, also.choices)) continue
            forgo.push(rule.key)
          }
          if (rule.rides === "attack" && typeof value === "string") onAttack[rule.key] = value
          if (rule.rides === "turn") {
            also.choices = { ...also.choices, [rule.key]: true }
            actions += rule.actions ?? 0
            chosenModes.push(...(rule.attackModes?.(stood, attack) ?? []))
            chosenBonus += rule.attackBonus?.(stood, attack) ?? 0
          }
        }
        const baseAfter = self ? attackAfter({ ...stood, id: self, name: character.name } as InScene, { actions, weapon: attack.id }) : undefined
        const pickedOffHand = typeof pick.offHandWeapon === "string" ? pick.offHandWeapon.trim() : undefined
        const offHand = pickedOffHand
          ? offHandWeaponsFor(stood, attack.id).find((entry) => named(pickedOffHand, entry.name, entry.id))
          : undefined
        const nickOffHand = offHand ? usesNick(stood, attack.id, offHand.id, self) : false
        let afterWithOffHand = baseAfter
        if (offHand) {
          if (nickOffHand) {
            afterWithOffHand = { ...baseAfter, offHand: { weapon: offHand.id, nick: true as const } }
          } else if (!bonusActionUsed && !also.bonus) {
            afterWithOffHand = { ...baseAfter, offHand: { weapon: offHand.id } }
            also.spendsBonus = true
          }
        }
        const made = attackRequirement({
          character: { ...stood, id: self ?? character.name, name: character.name, type: character.type ?? "pc" } as InScene,
          target: target as InScene,
          attack,
          present: (options?.present ?? []) as InScene[],
          floor: floor && mover ? floor : undefined,
          lighting,
          mode: pick.mode,
          reason: pick.reason,
          cover: pick.cover,
          modes: [...(aiming ? (usedRule?.attackModes ?? []) : []), ...chosenModes],
          moved: also.move?.feet,
          // A charge: how far the move ran straight at the one attacked, up to where it ended (../sheet/hit-riders).
          charged: also.move && acting.position && target.position ? chargedFeet(acting.position, also.move.path, target.position) : undefined,
          choices: onAttack,
          ...(forgo.length ? { forgo } : {}),
          ...(pick.thrown !== undefined ? { throws: pick.thrown } : {}),
          after: afterWithOffHand,
        })
        if ("ruling" in made) {
          // With nothing left to shoot or throw, a hero is told before the turn is spent, as with no slot for a spell.
          const empty = isPcTurn && attackStockRuling(stood, attack)?.name === made.ruling.name
          // So is one with no clear line to a target, where they have not moved for the shot.
          const noLine = isPcTurn && made.ruling.name === "Total Cover" && !also.move
          also.ruling = empty || noLine ? { ...made.ruling, revise: true } : orAfraid(made.ruling)
          delete also.choices
          console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, ...also })
          return { roll: null, ...also }
        }
        const roll = chosenBonus
          ? {
              ...made.roll,
              modifier: made.roll.modifier + chosenBonus,
              ...(made.roll.modifierParts ? { modifierParts: [...made.roll.modifierParts, { from: "Feature", value: chosenBonus }] } : {}),
            }
          : made.roll
        console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: true, ...roll })
        return { roll, ...also }
      }
      // An Unarmed Strike's Grapple or Shove, as the whole action: the target saves against 8 plus the striker's Strength
      // modifier and Proficiency Bonus, and the game rolls it as it is resolved (../sheet/holds). A melee action closes
      // with its target first, and one out of reach is not made.
      if (isHold(pick.check) && holdOptions.includes(pick.check)) {
        const id: HoldId = pick.check
        const asked = [...(pick.target ? [pick.target] : []), ...(pick.targets ?? [])]
        const foe = holdFoes.find((other) => asked.some((given) => named(given, other.name, other.id))) ?? (holdFoes.length === 1 && (!asked.length || areEnemies(holdFoes[0], character)) ? holdFoes[0] : undefined)
        const barred = foe ? holdBarred(id, { ...character, id: self }, foe, options?.present ?? []) : undefined
        if (!foe || barred) {
          also.ruling = {
            name: "No Hold",
            text: foe ? `${character.name} ${barred}, and the ${id === "unarmed-grapple" ? "Grapple" : "Shove"} is not made on ${foe.name}.` : `${character.name} has no one here to take hold of or shove.`,
          }
          console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, refused: barred ?? "no one to take hold of" })
          return { roll: null, ...also }
        }
        const stood = withMove(character, moved(moveFor({ target: foe.id, reach: 5 })))
        const everyone = (options?.present ?? []).filter((other) => !isDead(other) && !hasFled(other))
        const spaced = mover && floor ? castInSpace({ spell: { name: id === "unarmed-grapple" ? "Grapple" : "Shove", range: { kind: "feet", distance: 5 } }, caster: { ...stood, id: mover.id }, everyone, named: [foe.id], floor }) : undefined
        if (spaced?.problem) {
          also.ruling = orAfraid(spaced.problem)
          console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, ...also })
          return { roll: null, ...also }
        }
        const feature: RequiredFeature = {
          feature: { id, targets: [foe.id] },
          rollType: id === "unarmed-grapple" ? "Grapple" : "Shove",
          difficulty: 8 + strengthAndProficiency({ ...character, id: self }),
          modifier: 0,
          mode: "normal",
        }
        console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, feature: feature.feature })
        return { roll: null, feature, ...also }
      }
      // An action of the stat block that is a save, used as the whole action: the game rolls it as it is resolved, as a
      // class feature used as the action is. On a floor its area is measured where the move left the roller, and takes
      // whoever stands in it. Elsewhere it takes those named, and the only one standing when none is.
      const block = blockActions.find((entry) => entry.id === pick.check)
      if (block) {
        const everyone = (options?.present ?? []).filter((other) => !isDead(other) && !hasFled(other))
        const asked = [...(pick.targets ?? []), ...(pick.target ? [pick.target] : [])]
        let chosen = [...new Set(asked.flatMap((given) => everyone.find((other) => other.id !== self && named(given, other.name, other.id))?.id ?? []))]
        if (!chosen.length && standing.length === 1) chosen = [standing[0].id]
        const range = block.area
          ? { kind: block.range === undefined ? ("self" as const) : ("feet" as const), ...(block.range === undefined ? {} : { distance: block.range }), area: block.area }
          : { kind: "feet" as const, distance: block.range }
        const stood = withMove(character, also.move)
        const spaced = mover && floor ? castInSpace({ spell: { name: block.name, range, saveAbility: block.ability }, caster: { ...stood, id: mover.id }, everyone, named: chosen, floor }) : undefined
        if (spaced?.problem) {
          also.ruling = orAfraid(spaced.problem)
          console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, ...also })
          return { roll: null, ...also }
        }
        const targets = (spaced?.targets ?? chosen).filter((id) => id !== self).slice(0, block.area ? undefined : 1)
        const cover = Object.fromEntries(Object.entries(spaced?.cover ?? {}).filter(([id]) => targets.includes(id)))
        const feature: RequiredFeature = {
          feature: { id: block.id, targets, ...(Object.keys(cover).length ? { cover } : {}) },
          rollType: block.name,
          difficulty: block.dc ?? 0,
          modifier: 0,
          mode: "normal",
        }
        console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, feature: feature.feature })
        return { roll: null, feature, ...also }
      }
      // A class feature used as the whole action (Channel Divinity): its class file makes the reading.
      const acting = choices.find(({ rule }) => rule.check && rule.act && pick.check === rule.check)
      if (acting?.rule.act) {
        const value = pick[acting.rule.key]
        const everyone = (options?.present ?? []).filter((other) => !isDead(other) && !hasFled(other))
        return acting.rule.act(typeof value === "string" ? value : undefined, { character, self, everyone, pick, named, also })
      }
      // A rest, which only a hero asks for: refused in a fight or when a Long Rest was already taken recently;
      // otherwise the engine gives it to the whole party as the reading is applied.
      if ((pick.check === "short-rest" || pick.check === "long-rest") && "type" in character && character.type === "pc") {
        const rest: RestKind = pick.check === "long-rest" ? "long" : "short"
        const refused = restRefused({
          kind: rest,
          inFight: options?.encounterMode === "combat" || pick.fight === true,
          recentLongRest: options?.recentLongRest,
          characterName: character.name,
        })
        if (refused) {
          also.ruling = refused
          console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, rest, refused: refused.name })
          return { roll: null, ...also }
        }
        console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, rest })
        return { roll: null, rest, ...also }
      }
      const here = new Set((options?.present ?? []).filter((other) => !isDead(other) && !hasFled(other)).map((other) => other.id))
      // Pulling off a creature attached to the roller or to an ally beside them is the action, and nothing is rolled
      // (../sheet/hit-riders).
      if (pick.check === "escape") {
        const freed = freeable.find((other) => other.id === pick.target?.trim()) ?? (freeable.length === 1 ? freeable[0] : undefined)
        const read: TakenAction | undefined = freed ? { action: "escape", target: freed.id } : undefined
        console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, action: read })
        return { roll: null, ...(read ? { action: read } : {}), ...also }
      }
      // Handing a magic item to a hero beside them is the action, and nothing is rolled (../sheet/loot).
      if (pick.check === "give") {
        const to = takers.find((other) => other.id === pick.target?.trim()) ?? (takers.length === 1 ? takers[0] : undefined)
        const handed = typeof pick.gives === "string" ? pick.gives.trim() : undefined
        const item = givable.length === 1 ? 0 : givable.findIndex((entry) => entry.id === handed)
        const read: TakenAction | undefined = to && item >= 0 ? { action: "give", target: to.id, item } : undefined
        console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, action: read })
        return { roll: null, ...(read ? { action: read } : {}), ...also }
      }
      // Ready action (SRD 5.2.1 p. 187): prepare a triggered attack, Action spell (holding Concentration), or move.
      if (pick.check === "ready" && self) {
        const trigger: ReadyTrigger = pick.readyTrigger ?? "approaches"
        const targetId = pick.target && pick.target !== self && here.has(pick.target) ? pick.target : undefined
        const kind = pick.readyKind ?? (pick.spell ? "spell" : "attack")
        let ready: ReadyAction | undefined
        if (kind === "move") {
          ready = { kind: "move", trigger, ...(targetId ? { target: targetId } : {}) }
        } else if (kind === "spell") {
          const pickedSpell = pick.spell?.trim()
          const found = pickedSpell ? knownSpells.find((known) => known.spell.id === pickedSpell) : undefined
          if (found) ready = { kind: "spell", spell: found.spell.id, slot: pick.slot ?? found.spell.level, trigger, ...(targetId ? { target: targetId } : {}) }
        } else {
          const pickedWeapon = pick.weapon?.trim()
          const weapon = (pickedWeapon ? attacks.find((a) => a.id === pickedWeapon) : undefined) ?? attacks[0]
          if (weapon) ready = { kind: "attack", weapon: weapon.id, trigger, ...(targetId ? { target: targetId } : {}) }
        }
        if (ready) {
          const check = prepareReady({
            characters: [{ ...character, id: self } as unknown as Parameters<typeof prepareReady>[0]["characters"][number]],
            actorId: self,
            ready,
          })
          if (check.problem) {
            also.ruling = { name: "Cannot Ready", text: check.problem }
            console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, action: "ready", refused: check.problem })
            return { roll: null, ...also }
          }
          const read: TakenAction = { action: "ready", ready }
          console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, action: read })
          return { roll: null, action: read, ...also }
        }
      }
      // An action that takes no roll. Help names who it is for, and for a check the skill.
      const taken = actionIds.find((id) => id === pick.check && id !== "ready")
      if (taken && taken !== "ready") {
        const skill = skillIdSchema.safeParse(pick.helps?.trim().toLowerCase())
        const helped = pick.target && pick.target !== self && here.has(pick.target) ? pick.target : undefined
        const read: TakenAction | undefined = taken !== "help" ? { action: taken } : helped ? { action: taken, target: helped, ...(skill.success ? { skill: skill.data } : {}) } : undefined
        console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, action: read })
        return { roll: null, ...(read ? { action: read } : {}), ...also }
      }
      // The Hide action needs somewhere to hide: Heavily Obscured, or behind cover and out of every enemy's sight
      // (../sheet/moves `mayHide`). Where the move found none in reach, no Hide is made, and the story is told why.
      if (hide && mover && floor && !mayHide({ floor, mover, others, from: hide.from, at: also.move?.at, lighting })) {
        also.ruling = noCover(character.name)
        console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, refused: "nowhere to hide" })
        return { roll: null, ...also }
      }
      // Engine-tracked locks, traps, secrets, and puzzles: evaluate deterministically before falling through to generic checks.
      let hazardRef: { kind: "lock" | "trap" | "secret" | "trap-spring" | "pickpocket" | "puzzle"; id: string; action: string; targetId?: string } | undefined
      let hazardDifficulty: number | undefined
      let hazardRollType: string | undefined
      let hazardStakes: Stake[] | undefined
      let hazardExtraModes: { mode: "advantage" | "disadvantage"; from: string }[] = []
      let hazardCheck: Check | undefined

      // SRD 5.2.1: a Blinded or Deafened creature automatically fails any ability check that requires sight or hearing,
      // and a creature in unpierced Darkness or heavy obscurement automatically fails ability checks that rely on sight.
      const requires = typeof pick.requires === "string" && (senseRequirements as readonly string[]).includes(pick.requires) ? (pick.requires as SenseRequirement) : undefined
      const senseRuling = (check: Check) => {
        const failedSense = senseFailedBy(character, check, requires)
        if (failedSense) return { name: failedSense, text: `${character.name ?? "They"} ${requires === "sight" ? "cannot see" : "cannot hear"}, so the ${checkName(check)} check fails automatically.` }
        const failedSight = sightFailedBy(character as SightCreature, check, requires, options?.present as readonly SightCreature[] | undefined, lighting, options?.worldObjects)
        return failedSight ? { name: failedSight, text: `${character.name ?? "They"} cannot see in ${failedSight.toLowerCase()}, so the ${checkName(check)} check fails automatically.` } : undefined
      }

      const pickedHazardId = typeof pick.hazardId === "string" ? pick.hazardId.trim() : undefined
      const pickedHazardAction = typeof pick.hazardAction === "string" ? (pick.hazardAction.trim() as HazardActionKind) : undefined
      // One who cannot see searches nothing by sight. That comes before what the search would find.
      const searching = pickedHazardId && pickedHazardAction === "detect" ? checkFromMenu(pick.check) : undefined
      const unseen = searching && senseRuling(searching)
      if (unseen) {
        also.ruling = unseen
        console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, refused: `${unseen.name.toLowerCase()} search` })
        return { roll: null, ...also }
      }
      if (pickedHazardId && pickedHazardAction && options?.encounter && self) {
        const skillHint =
          pick.check === "perception" || pick.check === "investigation" || pick.check === "arcana" ? (pick.check as DetectSkill) : undefined
        const evalResult = evaluateHazardAction({
          encounterId: options.encounterId ?? "",
          encounter: options.encounter,
          state: options.hazards,
          character: { ...character, id: self } as unknown as HazardCharacter,
          hazardId: pickedHazardId,
          action: pickedHazardAction,
          skillHint,
          flags: options.worldState?.flags,
        })
        if (evalResult?.kind === "ruling") {
          also.ruling = evalResult.ruling
          console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, refused: evalResult.ruling.name })
          return { roll: null, ...also }
        }
        if (evalResult?.kind === "auto-unlock" || evalResult?.kind === "auto-lock") {
          console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, autoUnlock: evalResult.lock.id })
          return { roll: null, autoUnlock: { state: evalResult.state, beat: evalResult.beat, worldEffects: evalResult.worldEffects }, ...also }
        }
        if (evalResult?.kind === "roll") {
          hazardCheck = evalResult.check
          hazardDifficulty = evalResult.dc
          hazardRollType = evalResult.rollType
          hazardStakes = evalResult.stakes
          hazardRef = evalResult.hazard
        } else if (!evalResult && (pickedHazardAction === "solve" || pickedHazardAction === "inspect" || pickedHazardAction === "detect")) {
          const parsedSkill = puzzleSkillSchema.safeParse(pick.check)
          const puzzleEval = evaluatePuzzleAction({
            encounterId: options.encounterId ?? "",
            encounter: options.encounter,
            state: options.hazards,
            character: { ...character, id: self } as unknown as HazardCharacter,
            puzzleId: pickedHazardId,
            action: pickedHazardAction,
            skillHint: parsedSkill.success ? parsedSkill.data : undefined,
            answer: typeof pick.puzzleAnswer === "string" ? pick.puzzleAnswer : undefined,
            sequence: Array.isArray(pick.puzzleSequence) ? pick.puzzleSequence.filter((v): v is string => typeof v === "string") : undefined,
          })
          if (puzzleEval?.kind === "ruling") {
            also.ruling = puzzleEval.ruling
            console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, refused: puzzleEval.ruling.name })
            return { roll: null, ...also }
          }
          if (puzzleEval?.kind === "puzzle-attempt") {
            console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, puzzleAttempt: puzzleEval.attempt.puzzleId })
            return { roll: null, puzzleAttempt: puzzleEval.attempt, ...also }
          }
          if (puzzleEval?.kind === "roll") {
            hazardCheck = puzzleEval.check
            hazardDifficulty = puzzleEval.dc
            hazardRollType = puzzleEval.rollType
            hazardRef = puzzleEval.hazard
          }
        } else if (
          !evalResult &&
          (pickedHazardAction === "open" ||
            pickedHazardAction === "close" ||
            pickedHazardAction === "loot" ||
            pickedHazardAction === "lock" ||
            pickedHazardAction === "unlock" ||
            pickedHazardAction === "pull" ||
            pickedHazardAction === "read")
        ) {
          const propEval = evaluatePropAction({
            encounterId: options.encounterId ?? "",
            encounter: options.encounter,
            state: options.hazards,
            character: { ...character, id: self } as unknown as HazardCharacter,
            propId: pickedHazardId,
            action: pickedHazardAction as PropActionKind,
          })
          if (propEval?.kind === "ruling") {
            also.ruling = propEval.ruling
            console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, refused: propEval.ruling.name })
            return { roll: null, ...also }
          }
          if (propEval?.kind === "prop-attempt") {
            // Handling the door or chest takes no roll, and the rest of the turn may still ask for one: Branka loots the
            // drawer and then creeps out past the guard. The prop is handled first, and the check goes on below.
            also.propAttempt = propEval.attempt
            const rollsToo = pick.check === "hide" || pick.check === "search" || pick.check === "pickpocket" || (pick.check !== "none" && target !== undefined)
            if (!rollsToo) {
              console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, propAttempt: propEval.attempt })
              return { roll: null, ...also }
            }
          }
        }
      }

      // Engine-tracked pickpocketing (Sleight of Hand vs max(pocket.dc, target Passive Perception)).
      if (!hazardCheck && pick.check === "pickpocket" && self) {
        const pickedPocketId = typeof pick.pocketId === "string" ? pick.pocketId.trim() : undefined
        const evalPocket = evaluatePickpocket({
          encounterId: options?.encounterId ?? "",
          encounter: options?.encounter,
          state: options?.hazards,
          actor: { ...character, id: self } as unknown as CrimeCharacter,
          targetId: pick.target?.trim() || (options?.target?.kind === "npc" ? options.target.id : undefined),
          pocketId: pickedPocketId,
          present: (options?.present ?? []) as unknown as CrimeCharacter[],
          lighting,
          movedAt: also.move?.at,
          worldState: options?.worldState,
        })
        if (evalPocket.kind === "ruling") {
          also.ruling = evalPocket.ruling
          console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, refused: evalPocket.ruling.name })
          return { roll: null, ...also }
        }
        hazardCheck = evalPocket.check
        hazardDifficulty = evalPocket.dc
        hazardRollType = evalPocket.rollType
        hazardExtraModes = evalPocket.reasons
        hazardRef = evalPocket.hazard
      }

      // Hide is a Stealth check the rules set: its target and what a success gives are the engine's.
      // So is one made to go unseen. Either is at the scene's own DC where its notes print one.
      const goingUnseen = sneaks && pick.check === "stealth"
      const hiding = !hazardCheck && (pick.check === "hide" || goingUnseen) && self ? hideRoll({ ...character, id: self }) : undefined
      // Search is a Perception check against the Stealth total of whoever hides from the roller, and finds everyone
      // whose total it meets (../sheet/hiding). With no one hidden from them it is a plain Perception check.
      const seeking = !hazardCheck && pick.check === "search" && seeker ? searchRoll(seeker, others as Hider[], lighting, options?.strangers) : undefined
      let check = hazardCheck
        ? hazardCheck
        : hiding
          ? hiding.check
          : seeking
            ? seeking.check
            : pick.check === "none" || pick.check === "hide" || pick.check === "pickpocket"
              ? undefined
              : checkFromMenu(pick.check === "search" ? "perception" : pick.check)
      const pickedTool = !hazardCheck && typeof pick.tool === "string" && isToolId(pick.tool.trim()) ? pick.tool.trim() : undefined
      if (pickedTool && character.sheet && (!check || check.kind !== "save")) {
        if (!carriesTool(character, pickedTool)) {
          const toolName = toolById.get(pickedTool)?.name ?? pickedTool
          const rulingName = pickedTool === "thieves-tools" ? "No Thieves' Tools" : `No ${toolName}`
          also.ruling = {
            name: rulingName,
            text: `${character.name ?? "They"} do not carry ${toolName}, so they cannot make that check with it.`,
          }
          console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, refused: rulingName })
          return { roll: null, ...also }
        }
        check =
          check?.kind === "skill"
            ? { kind: "tool", tool: pickedTool, skill: check.skill }
            : check?.kind === "ability"
              ? { kind: "tool", tool: pickedTool, ability: check.ability }
              : { kind: "tool", tool: pickedTool }
      }
      if (!check) {
        console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, ...also })
        return { roll: null, ...also }
      }
      const senseless = senseRuling(check)
      if (senseless) {
        also.ruling = senseless
        console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, refused: `${senseless.name.toLowerCase()} check` })
        return { roll: null, ...also }
      }
      let difficulty: number | undefined = hazardDifficulty ?? (hiding ? ((goingUnseen ? target : printed) ?? HIDE_DC) : seeking ? seeking.difficulty : target)
      // A search with no one hidden and no difficulty given finds what is there to see: nothing is rolled.
      if (!difficulty && pick.check === "search") {
        console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: false, ...also })
        return { roll: null, ...also }
      }
      if (!difficulty) throw new Error(`The game master asked for a ${checkName(check)} check with no difficulty.`)

      // The stakes, each off the menus: who, the dice by size or as the notes print them, and the damage type, or a
      // condition by its id. One that names no one here, neither a size nor printed dice, or no condition the rules
      // have, is dropped.
      const picks: Stake[] = (pick.harm ?? []).flatMap((entry): Stake[] => {
        if (!here.has(entry.target)) return []
        if (entry.kind === "condition" || entry.kind === "end-condition") {
          const condition = conditionIdSchema.safeParse(entry.condition?.trim().toLowerCase())
          if (!condition.success) return []
          if (entry.kind === "end-condition") return [{ on: entry.on, target: entry.target, kind: "condition", condition: condition.data, ends: true }]
          // Who it comes from, where the rules turn on that: the one named, or the roller when it lands on someone else.
          const from = entry.source && here.has(entry.source) && entry.source !== entry.target ? entry.source : entry.target !== self ? self : undefined
          const source = CONDITION_RULES[condition.data].source ? from : undefined
          return [{ on: entry.on, target: entry.target, kind: "condition", condition: condition.data, ...(entry.span ? { span: entry.span } : {}), ...(source ? { source } : {}) }]
        }
        if (entry.kind === "stabilize") {
          return [{ on: entry.on, target: entry.target, kind: "stabilize" }]
        }
        if (entry.kind !== "damage" && entry.kind !== "healing") return []
        const printed = printedDiceSchema.safeParse(entry.dice?.trim())
        const dice = printed.success ? printed.data : entry.size ? HARM_DICE[entry.size] : undefined
        if (!dice) return []
        const type = damageTypeIdSchema.safeParse(entry.type?.trim().toLowerCase())
        return [
          {
            on: entry.on,
            target: entry.target,
            kind: entry.kind,
            dice,
            ...(entry.kind === "damage" && type.success ? { type: type.data } : {}),
            ...(entry.kind === "damage" && entry.cause === "fall" ? { cause: "fall" as const } : {}),
          },
        ]
      })
      let stakes = hazardStakes ?? (hiding ? [...(hiding.stakes ?? []), ...(goingUnseen ? picks : [])] : undefined) ?? (seeking ? [] : picks)
      // SRD 5.2.1 (Stabilizing a Creature): a Wisdom (Medicine) check targeting a dying creature stabilizes it on DC 10
      // success, even if the model omitted the explicit `harm: [{ kind: "stabilize" }]` stake.
      if (check.kind === "skill" && check.skill === "medicine" && !stakes.some((s) => s.kind === "stabilize")) {
        const dyingPresent = (options?.present ?? []).filter((other) => other.id !== self && other.type && isDying(other as Present & { type: string }))
        const dyingTarget =
          (pick.target ? dyingPresent.find((other) => named(pick.target!, other.name, other.id)) : undefined) ??
          (pick.moveTo ? dyingPresent.find((other) => named(pick.moveTo!, other.name, other.id)) : undefined) ??
          (options?.target?.kind === "npc" ? dyingPresent.find((other) => other.id === options.target?.id) : undefined) ??
          (dyingPresent.length === 1 && difficulty === 10 && stakes.length === 0 ? dyingPresent[0] : undefined)
        if (dyingTarget) {
          difficulty = 10
          stakes = [...stakes, { on: "success", target: dyingTarget.id, kind: "stabilize" }]
        }
      }
      // Breaking free of a grapple is a Strength (Athletics) or Dexterity (Acrobatics) check, as the action, against the
      // grapple's escape DC (../sheet/hit-riders `escapeFrom`). Its success ends the Grappled condition.
      const freeing = stakes.some((stake) => stake.kind === "condition" && stake.ends && stake.condition === "grappled" && stake.target === self && stake.on === "success")
      const escaping = freeing ? escapeFrom(character, options?.present ?? []) : undefined
      if (escaping) {
        const nimble = (check.kind === "skill" && check.skill === "acrobatics") || (check.kind === "ability" && check.ability === "dex")
        check = { kind: "skill", skill: nimble ? "acrobatics" : "athletics" }
        difficulty = escaping.dc
      }
      // So is tearing free of a spell's hold: Strength (Athletics) against its caster's spell save DC, by the one held or,
      // where the spell allows it, by someone within reach (../sheet/spell-mechanics/escape-actions `spellEscapeOf`).
      const actor = { ...character, id: self ?? "", name: character.name ?? "", type: (character as { type?: string }).type ?? "pc" }
      const everyone = (options?.present ?? []).map((other) => ({ ...other, name: other.name ?? "", type: other.type ?? "npc" }))
      const tearing = escaping
        ? undefined
        : stakes.flatMap((stake) => {
            if (stake.kind !== "condition" || !stake.ends || stake.on !== "success") return []
            const held = stake.target === self ? actor : everyone.find((other) => other.id === stake.target)
            const escape = held && spellEscapeOf(held, everyone, actor)
            return escape?.condition === stake.condition ? [escape] : []
          })[0]
      if (tearing) {
        check = { kind: "skill", skill: tearing.skill }
        difficulty = tearing.dc
      }
      // Escaping is the action, and the roller's movement is still theirs (SRD 5.2.1, Grappled, as BG3 runs it). Held at
      // Speed 0 they made no move before the check, so the one their words ask for is made once the check frees them:
      // Lyra, held by Reinhard, breaks his grip and climbs out the window for the trees. Free of this grapple only, one
      // held by another still cannot move.
      const free = escaping?.holder.id && !also.move ? freedMove(escaping.holder.id) : undefined
      // A save made to avoid or end a condition on the roller, for a species trait against it (Fey Ancestry on Charmed).
      const against = stakes.flatMap((stake) => (stake.kind === "condition" && stake.target === self && (stake.ends ? stake.on === "success" : stake.on === "failure") ? [stake.condition] : []))
      // The game master's read of the moment, then what the sheet and the roller's conditions settle with no model.
      // Every source is kept as a reason, so a roll that Advantage and Disadvantage cancel can still say why.
      const typed = [
        ...sheetModes(character, check),
        ...classCheckModes(character, check),
        ...checkModesFrom(character, check, options?.present, lighting),
        ...sightCheckModes(character as SightCreature, check, requires, options?.present as readonly SightCreature[] | undefined, lighting, options?.worldObjects),
        ...(self ? checkModesFromActions({ ...character, id: self }, check, options?.present) : []),
        ...saveModesFor(character, check, against),
        ...influenceModesForCheck(check, {
          attitudes: options?.attitudes,
          target: options?.target,
          pickTarget: pick.target,
          present: options?.present,
        }),
        ...charmedSocialModesForCheck(character, check, {
          target: options?.target,
          pickTarget: pick.target,
          present: options?.present,
        }),
        ...hazardExtraModes,
        ...(escaping?.hinders ? [{ mode: "disadvantage" as const, from: `${escaping.holder.name ?? "The grappler"}'s Grip` }] : []),
      ]
      const picked = pick.mode ?? "normal"
      const mode = combineModes([picked, ...typed.map((source) => source.mode)])
      const reasons = [...(picked !== "normal" && pick.reason?.trim() ? [pick.reason.trim()] : []), ...typed.map((source) => source.from)]
      const saveBonus = saveBonusFor(character, check)
      const aura = auraOnSave(character, check, options?.present ?? [])
      const modifier = classCheckBonus(character, check) + saveBonus + aura
      const modifierParts = checkBonusParts(character, check, { total: modifier, saveBonus, aura })
      const rollRequirement: ChosenRoll = {
        check,
        rollType: hazardRollType ?? (hiding ? hiding.rollType : seeking ? seeking.rollType : escaping || tearing ? `Escape (${checkName(check)})` : checkName(check)),
        difficulty,
        modifier,
        ...(modifierParts?.length ? { modifierParts } : {}),
        mode,
        ...(reasons.length ? { reasons } : {}),
        ...(stakes.length ? { stakes } : {}),
        ...(hazardRef ? { hazard: hazardRef } : {}),
        ...(free ? { free } : {}),
      }
      console.log("[LLM] Roll requirement decision:", { character: character.name, requiresRoll: true, ...rollRequirement })
      return { roll: rollRequirement, ...also }
    } catch (error) {
      console.error("[LLM] Roll requirement error:", {
        character: character.name,
        error: error instanceof Error ? error.message : String(error),
      })
      throw error
    }
  }
  return { getRollRequirementForAction, readAction }
}

/**
 * 5e 2024 SRD Influence rule: Persuasion checks targeting an NPC with a tracked attitude gain Advantage when
 * friendly/helpful and Disadvantage when unfriendly/hostile.
 */
export function influenceModesForCheck(
  check: { kind: string; skill?: string },
  opts: {
    attitudes?: Record<string, NpcAttitude>
    target?: ReplyTarget
    pickTarget?: string
    present?: readonly { id: string; name?: string; type?: string; dead?: true; fled?: true; hitPoints?: number; healthPercent?: number }[]
  }
): Array<{ mode: "advantage" | "disadvantage"; from: string }> {
  if (check.kind !== "skill" || check.skill !== "persuasion") return []
  if (!opts.attitudes || Object.keys(opts.attitudes).length === 0) return []
  const presentNpcs = (opts.present ?? []).filter((p) => p.type === "npc" && !p.dead && !p.fled && p.hitPoints !== 0 && p.healthPercent !== 0)
  let targetId: string | undefined
  if (opts.target?.kind === "npc" && opts.attitudes[opts.target.id]) {
    targetId = opts.target.id
  } else if (opts.pickTarget && opts.attitudes[opts.pickTarget]) {
    targetId = opts.pickTarget
  } else if (presentNpcs.length === 1 && opts.attitudes[presentNpcs[0].id]) {
    targetId = presentNpcs[0].id
  }
  if (!targetId) return []
  const attitude = opts.attitudes[targetId]
  const mode = influenceRollMode(attitude)
  if (mode === "normal") return []
  const npcName = presentNpcs.find((p) => p.id === targetId)?.name ?? opts.target?.label ?? targetId
  return [{ mode, from: `${npcName} (${attitude})` }]
}

/**
 * SRD 5.2.1 Charmed (Social Advantage): the charmer has Advantage on any social ability check targeting a creature
 * they have Charmed, unless an aura suppresses Charmed.
 */
export function charmedSocialModesForCheck(
  character: { id?: string },
  check: { kind: string; skill?: string },
  opts: {
    target?: ReplyTarget
    pickTarget?: string
    present?: readonly (Afflicted & { id: string })[]
  }
): Array<{ mode: "advantage"; from: string }> {
  if (!character.id || check.kind !== "skill" || !check.skill || !(socialSkills as readonly string[]).includes(check.skill)) return []
  const others = (opts.present ?? []).filter((p) => p.id !== character.id && !isDead(p) && !hasFled(p) && p.hitPoints !== 0 && p.healthPercent !== 0)
  const target =
    (opts.target?.kind === "npc" ? others.find((p) => p.id === opts.target?.id) : undefined) ??
    (opts.pickTarget ? others.find((p) => p.id === opts.pickTarget) : undefined) ??
    (others.length === 1 ? others[0] : undefined)
  if (!target || !isCharmedBy(target, character, opts.present)) return []
  return [{ mode: "advantage", from: `${target.name ?? "Target"} Charmed` }]
}
