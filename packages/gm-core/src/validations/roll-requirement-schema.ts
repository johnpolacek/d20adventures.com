import { damageTypeIdSchema, skillIdSchema } from "@d20/srd"
import { z } from "zod"
import { checkSchema, rollModes } from "../sheet/check"
import { ROOM_SPOTS } from "../sheet/room"
import { STANCES } from "../sheet/stand-spot"
import { stakeSchema } from "../sheet/stakes"
import { moveSegmentSchema, traversalFailSpecSchema } from "../sheet/traversal-types"
import { surfaceRegionSchema } from "../sheet/hazards-state"
import { worldObjectSchema } from "../sheet/world-objects"

const point = z.object({ x: z.number(), y: z.number(), z: z.number().optional() })

/** Deferred post-action movement for Move-Attack-Move split movement (resolved after the final roll using remaining Speed). */
export const moveAfterSchema = z.object({
  to: z.string().optional(),
  away: z.string().optional(),
  feet: z.number().optional(),
  spot: z.enum(ROOM_SPOTS).optional(),
  stance: z.enum(STANCES).optional(),
  dash: z.literal(true).optional(),
  disengaged: z.literal(true).optional(),
  fight: z.literal(false).optional(),
  extra: z.number().optional(),
  /** Into cover, for the Hide of a Bonus Action that follows it: to the place named where it hides them, or the nearest. */
  hide: z.literal(true).optional(),
})
export type MoveAfter = z.infer<typeof moveAfterSchema>

/** Closed set of follow-up roll flags carried on `RollRequirement.after`. */
export const FOLLOW_KEYS = [
  "hide",
  "horde",
  "thirsting-blade",
  "devouring-blade",
  "martial-arts",
  "flurry",
  "flurry-again",
  "flurry-third",
  "flurry-addle",
  "flurry-addle-again",
  "flurry-addle-third",
  "flurry-topple",
  "flurry-topple-again",
  "flurry-topple-third",
  "flurry-push",
  "flurry-push-again",
  "flurry-push-third",
] as const
export type FollowKey = (typeof FOLLOW_KEYS)[number]

const followFlagFields = Object.fromEntries(FOLLOW_KEYS.map((key) => [key, z.literal(true).optional()])) as Record<FollowKey, z.ZodOptional<z.ZodLiteral<true>>>

// What every asked-for roll carries. The numbers are the engine's.
const asked = {
  // The NPC or hotspot the roll's reply was clicked on, kept so the hosted GM queues the roll on that target's lane
  // (../host/jobs.ts `jobLane`). The engine's, never the model's.
  target: z.object({ id: z.string(), kind: z.enum(["npc", "prop", "exit", "place"]), label: z.string() }).optional(),
  rollType: z.string().describe('The roll\'s name on screen and in the story: "Stealth", "Wisdom Saving Throw", "Fog Cloud (Intelligence)", "Longbow"'),
  difficulty: z.number().int().describe("The target: a check's Difficulty Class from the SRD ladder or the encounter's notes, or the Armor Class an attack is rolled against"),
  modifier: z.number().int().describe("The bonus from the roller's sheet or stat block"),
  modifierParts: z
    .array(z.object({ from: z.string(), value: z.number() }))
    .optional()
    .describe("Named parts that sum to the roll's modifier, for tooltips on the dice card"),
  mode: z.enum(rollModes),
  reasons: z.array(z.string()).optional().describe("What gives the roll Advantage or Disadvantage, each in a few words"),
  /** Teammate roll assists (Help, Guidance, Bardic Inspiration) applied right on this pending roll. */
  assists: z
    .array(
      z.object({
        id: z.string(),
        kind: z.enum(["help", "guidance", "bardic-inspiration"]),
        by: z.string(),
        byName: z.string(),
        die: z.number().int().min(4).max(12).optional(),
        bonus: z.number().int().min(1).max(12).optional(),
        source: z.enum(["held", "grant"]).optional(),
        previousMode: z.enum(rollModes).optional(),
        reason: z.string().optional(),
        actionConsumed: z.literal(true).optional(),
        bonusActionConsumed: z.literal(true).optional(),
      })
    )
    .optional(),
  // What the turn still holds once this roll is resolved, which the engine asks for next (../sheet/attack-roll.ts
  // `followingRoll`): the rest of an Attack action with Extra Attack or Action Surge, the rest of an NPC's Multiattack,
  // a Hide taken with Cunning Action, and a class's follow-ups, each true under its key (../sheet/class-rules.ts
  // `FollowRule`): Horde Breaker's "horde".
  after: z
    .object({
      attacks: z.number().int().min(1).optional().describe("Attacks of the Attack action still to make after this one, with the same weapon"),
      multiattack: z.array(z.array(z.string()).min(1)).min(1).optional().describe("The attacks of an NPC's Multiattack still to make after this one, each the ids of the attacks it may be made with"),
      offHand: z
        .object({
          weapon: z.string(),
          nick: z.literal(true).optional(),
        })
        .optional()
        .describe("A Two-Weapon Fighting extra attack with a Light weapon (part of the Attack action when Nick mastery applies, else the Bonus Action)"),
      moveAfter: moveAfterSchema.optional().describe("Move-Attack-Move: movement taken after the action/attacks finish, using remaining Speed"),
      struck: z.array(z.string()).optional().describe("Who has been attacked this turn, by id"),
      ...followFlagFields,
    })
    .optional(),
}

/**
 * A roll the engine has asked for. The game master picks what is rolled from fixed menus
 * (services/roll-requirement-service.ts): a check with its difficulty, or an attack with one of the roller's own
 * weapons on someone present. Every number here is the engine's.
 */
export const rollRequirementSchema = z.union([
  z.object({
    check: checkSchema,
    ...asked,
    stakes: z.array(stakeSchema).optional().describe("Who the roll hurts or heals, by which dice, on which outcome"),
    /** Engine-tracked lock, trap, secret, puzzle, or pickpocket target tied to this check (../sheet/hazards, ../sheet/puzzles, ../sheet/crime). */
    hazard: z
      .object({
        kind: z.enum(["lock", "trap", "secret", "trap-spring", "pickpocket", "puzzle"]),
        id: z.string(),
        action: z.string(),
        targetId: z.string().optional(),
      })
      .optional(),
    // Escaping a grapple is the action, and the roller's movement is still theirs (SRD 5.2.1, Grappled): held at Speed
    // 0 they could not move before the check, so the move their words asked for is made once it breaks the grapple.
    free: z
      .object({
        move: z.object({
          at: point,
          feet: z.number(),
          path: z.array(point),
          segments: z.array(moveSegmentSchema).optional(),
          dash: z.literal(true).optional(),
        }),
        fight: z.literal(false).optional().describe("No fight is on, as the game master read the scene: the move draws no Opportunity Attack"),
        disengaged: z.literal(true).optional().describe("A Bonus Action let the roller move without drawing Opportunity Attacks: Cunning Action's Disengage"),
      })
      .optional()
      .describe("Where the roller goes once the check frees them of the grapple on them, and how"),
    /**
     * Risky environmental traversal check (authored link DC or GM-adjudicated creative traversal):
     * - On success: executes `move`, persists any `worldObject` / `surface` mutation, and records `fact`.
     * - On failure: spends attempted movement (`attemptFeet`), stops at `entryAt` (if `onFail.stopBefore !== false`),
     *   and applies legitimate failure consequences (`prone`, `fallFeet`, `intoWater`).
     */
    traversal: z
      .object({
        label: z.string(),
        linkId: z.string().optional(),
        move: z
          .object({
            at: point,
            feet: z.number(),
            path: z.array(point),
            segments: z.array(moveSegmentSchema).optional(),
            dash: z.literal(true).optional(),
            squeezing: z.boolean().optional(),
            jumpSpell: z.literal(true).optional(),
          })
          .optional(),
        entryAt: point.optional(),
        attemptFeet: z.number().nonnegative().optional(),
        fight: z.literal(false).optional(),
        disengaged: z.literal(true).optional(),
        onFail: traversalFailSpecSchema.optional(),
        worldObject: worldObjectSchema.optional(),
        surface: surfaceRegionSchema.optional(),
        fact: z.string().optional(),
      })
      .optional(),
  }),
  z.object({
    attack: z.object({
      weapon: z.string().describe("The id of one of the roller's own attacks"),
      target: z.string().describe("The id of the character attacked"),
      cover: z.enum(["half", "three-quarters"]).optional().describe("The cover the target has from the attacker. The difficulty already counts it"),
      choices: z
        .record(z.string(), z.string())
        .optional()
        .describe("What class features the attacker chose for this attack, by the key of each choice (../sheet/class-rules.ts): a Cunning Strike's cunning"),
      charge: z.number().optional().describe("Feet the attacker moved straight toward the target immediately before this attack, for a stat block's charge"),
      thrown: z.literal(true).optional().describe("A Thrown weapon thrown, not held: it leaves the hand and lands by the target (../sheet/ammunition.ts)"),
      offHand: z.literal(true).optional().describe("Two-Weapon Fighting extra attack with a Light weapon (omits positive ability modifier on damage unless Two-Weapon Fighting feat)"),
      nick: z.literal(true).optional().describe("Nick weapon mastery used for this Light off-hand attack (counts as part of the Attack action, once per turn)"),
      cleave: z.literal(true).optional().describe("Cleave weapon mastery extra melee attack against a second creature within 5 feet of the first (omits positive ability modifier on damage, once per turn)"),
    }),
    ...asked,
  }),
  // A spell cast, by its SRD id, on the targets named. One with a spell attack is thrown by the caster: `difficulty`
  // is then the first target's Armor Class and `modifier` the spell attack bonus. Any other asks for no throw and is
  // resolved as it is read, so it is never left waiting on a character.
  z.object({
    cast: z.object({
      spell: z.string().describe("The spell's SRD id"),
      place: z.string().min(1).max(80).optional(),
      targets: z.array(z.string()).describe("The ids of who it is cast on"),
      ritual: z.literal(true).optional().describe("Cast slowly as a Ritual, which spends no slot"),
      damageType: damageTypeIdSchema.optional().describe("For a spell that deals one of several damage types, the one chosen"),
      skill: skillIdSchema.optional().describe("For a spell cast for one skill (Guidance), the skill"),
      choice: z.string().optional().describe("For a spell that asks its caster a choice, what they chose: Hex's ability, Protection from Energy's damage type (../sheet/spell-rules.ts)"),
      level: z.number().int().min(1).max(9).optional().describe("The slot level it is cast at: the slot a hero spends, the level an NPC's stat block prints, or the level a magic item casts it at"),
      item: z.literal(true).optional().describe("Cast from a magic item the hero owns, which spends the item's charges or use in place of a slot"),
      called: z.literal(true).optional().describe("Cast by a feature the player called on (Divine Intervention), which spends its use in place of a slot"),
      cover: z
        .record(z.string(), z.enum(["half", "three-quarters"]))
        .optional()
        .describe("The cover each target has from where the spell comes, by id"),
      measured: z.literal(true).optional().describe("An area was measured on the floor, so the spell takes everyone named, however many"),
      at: z.object({ x: z.number(), y: z.number() }).optional().describe("Where a spell whose area stays on the floor is put, in feet: its point, or a wall's one end (../sheet/spell-space.ts)"),
      aim: z.object({ x: z.number(), y: z.number() }).optional().describe("Centre of the visual effect in feet"),
      to: z.object({ x: z.number(), y: z.number() }).optional().describe("A wall's other end, in feet"),
      again: z.literal(true).optional().describe("A spell the caster holds, used again on a later turn with no cost: Spiritual Weapon's attack, Heat Metal's burn"),
      choices: z
        .record(z.string(), z.union([z.string(), z.literal(true)]))
        .optional()
        .describe("What class features the caster chose for this cast, by the key of each choice (../sheet/class-rules.ts): Metamagic's metamagic"),
      materials: z
        .array(z.object({ index: z.number().int().min(0), count: z.number().int().min(1) }))
        .optional()
        .describe("The valuables in the caster's pack the spell consumes as its costly Material component, by place and how many (../sheet/costly-materials.ts)"),
      weapon: z.string().optional().describe("For a weapon-attack cantrip (True Strike): the proficient weapon id used in the casting"),
    }),
    ...asked,
  }),
  // A class feature used as the turn's action that the engine resolves with no throw of the hero's, as it resolves a
  // spell that asks for none: a Cleric's Channel Divinity (../sheet/classes/cleric.ts), or an action of a stat block
  // that is a save, a breath weapon's (../sheet/stat-block-actions.ts). `difficulty` is the save DC.
  z.object({
    feature: z.object({
      id: z.string().describe("The effect, by the id its class feature resolves it under: Channel Divinity's turn-undead"),
      targets: z.array(z.string()).describe("The ids of who it is used on"),
      heal: z.literal(true).optional().describe("Divine Spark restores hit points in place of harming"),
      damageType: z.enum(["necrotic", "radiant"]).optional().describe("Divine Spark's damage type"),
      cover: z
        .record(z.string(), z.enum(["half", "three-quarters"]))
        .optional()
        .describe("For a stat block's action over an area: the cover each target has from where it comes, by id"),
    }),
    ...asked,
  }),
  // A dying hero's Death Saving Throw, which the engine asks for itself as the round begins (../sheet/death.ts).
  z.object({
    deathSave: z.literal(true),
    ...asked,
  }),
  z.null(),
])

export type RollRequirement = z.infer<typeof rollRequirementSchema>
export type RequiredRoll = NonNullable<RollRequirement>
export type RequiredAttack = Extract<RequiredRoll, { attack: unknown }>
export type RequiredDeathSave = Extract<RequiredRoll, { deathSave: true }>
export type RequiredCast = Extract<RequiredRoll, { cast: unknown }>
export type RequiredFeature = Extract<RequiredRoll, { feature: unknown }>
/** The move a roller makes once their check breaks a grapple on them. */
export type FreedMove = NonNullable<Extract<RequiredRoll, { check: unknown }>["free"]>
/** A roll the game master picks from its menus: a check or an attack, never a Death Saving Throw. */
export type ChosenRoll = Exclude<RequiredRoll, RequiredDeathSave | RequiredFeature>
export const isAttackRoll = (roll: RequiredRoll): roll is RequiredAttack => "attack" in roll
export const isCastRoll = (roll: RequiredRoll | null | undefined): roll is RequiredCast => !!roll && "cast" in roll
export const isFeatureRoll = (roll: RequiredRoll | null | undefined): roll is RequiredFeature => !!roll && "feature" in roll
export const isDeathSaveRoll = (roll: RequiredRoll | null | undefined): roll is RequiredDeathSave => !!roll && "deathSave" in roll

/** The Death Saving Throw a dying hero makes on their turn: a d20 with no bonus against 10. */
export const DEATH_SAVE: RequiredDeathSave = { deathSave: true, rollType: "Death Saving Throw", difficulty: 10, modifier: 0, mode: "normal" }
