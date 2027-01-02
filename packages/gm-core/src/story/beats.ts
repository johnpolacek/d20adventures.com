import { z } from "zod"
import { moveSegmentSchema, type MoveSegment } from "../sheet/traversal-types"

// A turn's story: the beats the GM and the authored intros write, in order. Each beat says what it is and whose it
// is, so a screen never guesses a speaker, a camera or an effect from the wording. Prose is a view of the story.

// How someone moves: a sprint is an all-out run, a hurry a run.
export const PACES = ["walk", "hurry", "sprint", "sneak"] as const
/** How a character got better: bound wounds, a stabilized or waking hero, or a rest. */
export const RECOVERY_KINDS = ["rescue", "stable", "wake", "short", "long"] as const
export const EFFECT_KINDS = ["arrow", "bolt", "beam", "burst", "aura", "sparkles", "slash", "impact", "mist", "sense", "inspect"] as const
export const ELEMENTS = ["fire", "frost", "lightning", "radiant", "nature", "shadow", "arcane"] as const
export const OBJECT_KINDS = ["scroll", "scrollcase", "letter", "map", "pouch", "coin", "key", "relic", "lantern", "torch", "blade", "bow", "potion", "book", "gem", "pack", "holy-symbol", "thieves-tools", "rope", "lute", "flute", "orb", "wand"] as const
// Sounds a beat can make that nothing on stage shows: a door, a chest's lid, someone going into water, wood split open,
// a rope cut through. The stage's SOUND_CUES, which gm-core cannot import.
export const SOUNDS = ["door-open", "door-close", "door-creak", "chest", "splash", "crack", "rope", "shriek"] as const
// A weapon a character takes in hand and keeps there, as an arrow nocked or a sword drawn, or puts away again.
export const READIES = ["bow", "blade", "away"] as const

// Visible for this beat only. No cue changes position, equipment or rules.
export const GESTURES = [
  "talk", "greet", "nod", "shake-head", "shrug", "point", "beckon", "halt",
  "present", "plead", "pray", "cheer", "surrender", "flinch", "threaten", "salute",
  "listen", "ponder", "search", "examine", "reach", "lift", "push", "pull",
] as const
export const POSTURES = ["kneel", "lean-in", "recoil", "slouch", "proud", "wary", "mourn", "bow"] as const
export type BodyCue = { gesture?: (typeof GESTURES)[number]; posture?: (typeof POSTURES)[number]; smile?: true }

export type Pace = (typeof PACES)[number]
export type EffectKind = (typeof EFFECT_KINDS)[number]
export type Element = (typeof ELEMENTS)[number]
export type ObjectKind = (typeof OBJECT_KINDS)[number]
export type StorySound = (typeof SOUNDS)[number]
export type Ready = (typeof READIES)[number]

// Which step of the game wrote a beat, and for whom: an encounter's intro, a hero's reply, a roll and its outcome, an
// NPC's turn, unprompted party banter, or the end of a round.
export type StoryStep = "intro" | "reply" | "roll" | "npc" | "round" | "banter"
export interface StoryBy {
  step: StoryStep
  character?: string
  /** In parallel exploration, the hero this NPC answer belongs to. */
  for?: string
  /** The focus moment this beat belongs to, so every player's camera and narration follow it, even on replay. */
  focus?: string
  /** Of a step taken by pointing at the scene (../services/hero-step): seen as it is made, so nobody reads it again. */
  pointed?: true
}

// An arrival from a place off stage. Where the character then stands is the engine's to say, never the story's.
export interface StoryEntrance {
  from: string
  pace?: Pace
}
export interface StoryEffect {
  kind: EffectKind
  element?: Element
}
// An object in the actor's hand, passed to someone when it has a receiver.
export interface StoryObject {
  kind: ObjectKind
  use?: boolean
  to?: string
}

// `introduces` is whoever an authored paragraph presents to the players, for the camera to dwell on. It need not be the
// actor: Lyra thinks of Reinhard, and the view is of him.
export type NarrationBeat = { kind: "narration"; by: StoryBy; text: string; place?: string; introduces?: string; sound?: StorySound }
// Written only by the rules. A rescuer can be named by the intro, never by parsing the narration.
const recoverySchema = z.object({
  kind: z.enum(RECOVERY_KINDS),
  target: z.string(),
  from: z.number(),
  to: z.number(),
  gains: z.array(z.number()).optional(),
})
export type Recovery = z.infer<typeof recoverySchema>

// A private action or line is seen or heard only by its actor or speaker and whoever it is aimed at, such as a whisper
// or a hidden watcher moving unseen.
export type ActionBeat = BodyCue & {
  recovery?: Recovery
  kind: "action"
  by: StoryBy
  text: string
  actor: string
  target?: string
  alsoTo?: string[]
  introduces?: string
  enters?: StoryEntrance
  effect?: StoryEffect
  object?: StoryObject
  // A weapon they take in hand and keep there until they put it away: the stage shows it held.
  ready?: Ready
  // How they move when they move in the scene, as the story tells it: a sprint away, a sneak up. The engine's move
  // says where to, and this how (MoveBeat `pace`).
  pace?: Pace
  sound?: StorySound
  private?: true
}
// Spoken words only, with no quote marks. `spell` marks the words of a casting (./spell-words), which are talk to no one.
export type LineBeat = BodyCue & { kind: "line"; by: StoryBy; text: string; speaker: string; to?: string; alsoTo?: string[]; delivery?: string; private?: true; spell?: string }
export type RollBeat = {
  stabilized?: string[]
  kind: "roll"
  by: StoryBy
  character: string
  name: string
  check: string
  // The die that counts. With Advantage or Disadvantage `dice` holds both d20s and `mode` says which was kept.
  natural: number
  dice?: number[]
  mode?: "advantage" | "disadvantage"
  modifier?: number
  total: number
  dc: number
  success: boolean
  image?: string
  // An attack roll: who was attacked, whether a 20 made it a Critical Hit, the damage dice as they fell, and what the
  // target lost after its defenses. `dc` is then the target's Armor Class.
  attack?: { target: string; strike?: "arrow" | "slash" | "impact"; critical?: true; damage?: { type: string; dice: number[]; sides?: number; bonus: number; total: number }[]; taken?: number }
  // A try at someone's pocket, and whose. `private` when nobody caught it: only the thief knows of the roll.
  theft?: { target: string }
  private?: true
  // What a check or save hurt or healed: the dice as they fell and what each target lost or regained.
  harm?: { target: string; kind: "damage" | "healing"; dice: number[]; sides?: number; bonus: number; type?: string; amount: number; restored?: number }[]
  // The conditions a check or save gave, or ended, and for whom.
  conditions?: { target: string; condition: string; ends?: true }[]
  // A Bardic Inspiration die rolled and added to a roll that had failed. `total` includes it.
  inspired?: number
  // Dice that lasting spells added to the roll or took from it, each as it fell: Bless's d4. `total` includes them.
  adds?: { from: string; amount: number }[]
  // The spell this roll belongs to, by name: the caster's spell attack, a target's saving throw against it, or with
  // `concentration` a caster's own Constitution save to keep Concentration on it.
  spell?: string
  concentration?: true
  // A Death Saving Throw: the hero's successes and failures once it was made, and how it ended their dying, if it did.
  deathSave?: { successes: number; failures: number; fate?: "revived" | "stable" | "dead" }
}
// What Passive Perception can notice: something hidden, a trap, or someone who hides.
export const SENSED = ["secret", "trap", "hider"] as const
export type Sensed = (typeof SENSED)[number]
// Something a character used that the engine applied with no d20 of theirs: a class feature spent with a Bonus
// Action (Second Wind, Bardic Inspiration), or a spell cast that asks for no spell attack (Magic Missile, Healing
// Word, a spell its targets save against, a utility spell). `text` says it in a sentence, for every reader that knows
// no more of it. `harm` is what it hurt or healed, with the dice.
export type FeatureBeat = {
  recovery?: Recovery
  kind: "feature"
  stolenObject?: ObjectKind
  // How a theft came out, written by the rules: what the thief now has in hand, or `caught`, where `character` is the
  // one robbed and `target` the thief.
  theft?: { object: ObjectKind } | { caught: true }
  drank?: true
  // What `character` noticed with no roll, by their Passive Perception, written by the rules.
  sensed?: Sensed
  private?: true
  by: StoryBy
  character: string
  name: string
  text: string
  target?: string
  spell?: string
  place?: string
  point?: { x: number; y: number; z?: number }
  targets?: string[]
  harm?: RollBeat["harm"]
}
// The player's own words, before the GM wrote them into the story.
export const ROAD_ACTIONS = ["reading", "private-reading", "gate", "river", "row", "stay"] as const
export type RoadAction = (typeof ROAD_ACTIONS)[number]
// `pick` is the way on they clicked in a judged scene (../services/way-offer), as the scene's question and its answer.
export type WayPick = { question: string; answer: string }
export type ReplyBeat = { kind: "reply"; roadAction?: RoadAction; pick?: WayPick; by: StoryBy; character: string; text: string }
// A walk the engine made, with no words: where the character stood, then each point of the path to where they
// stopped, in the engine's feet (with optional elevation `z`). The stage walks them along this exact path and
// uses optional `segments` to play traversal transitions (climb, vault, jump, drop, swim, crawl, fly).
export type MoveBeat = {
  kind: "move"
  by: StoryBy
  character: string
  path: { x: number; y: number; z?: number }[]
  segments?: MoveSegment[]
  teleport?: true
  pace?: Pace
  /** Who or what they turn to as they stop, by id: the crate they came to look into, the guard they keep from the door. */
  faces?: string
}
export type StoryBeat = NarrationBeat | ActionBeat | LineBeat | RollBeat | ReplyBeat | FeatureBeat | MoveBeat
// The beats with words, every kind but a move.
export type TextBeat = Exclude<StoryBeat, MoveBeat>
export const hasText = (beat: StoryBeat): beat is TextBeat => beat.kind !== "move"
// The beat for a walk: where they stood, then each point reached. None for one that went nowhere.
export const moveBeats = (
  by: StoryBy,
  character: string,
  walked: readonly { x: number; y: number; z?: number }[],
  teleport?: boolean,
  pace?: Pace,
  segments?: readonly MoveSegment[],
  faces?: string
): MoveBeat[] => {
  if (walked.length <= 1 || !walked.some((at) => at.x !== walked[0].x || at.y !== walked[0].y || (at.z ?? 0) !== (walked[0].z ?? 0))) {
    return []
  }
  const clipped = segments?.filter((seg) => seg.fromIndex >= 0 && seg.toIndex < walked.length && seg.toIndex > seg.fromIndex)
  return [
    {
      kind: "move",
      by,
      character,
      path: walked.map(({ x, y, z }) => (z !== undefined && Math.abs(z) > 0.01 ? { x, y, z } : { x, y })),
      ...(clipped?.length && !teleport ? { segments: clipped } : {}),
      ...(teleport ? { teleport: true as const } : {}),
      ...(pace && !teleport ? { pace } : {}),
      ...(faces ? { faces } : {}),
    },
  ]
}

const id = z.string().min(1).max(80)
export const wayPickSchema = z.object({ question: z.string().min(1).max(24), answer: z.string().min(1).max(80) })
const by = z.object({ step: z.enum(["intro", "reply", "roll", "npc", "round", "banter"]), character: id.optional() })
const harmSchema = z.array(
  z.object({ target: id, kind: z.enum(["damage", "healing"]), dice: z.array(z.number()), sides: z.number().optional(), bonus: z.number(), type: z.string().optional(), amount: z.number(), restored: z.number().optional() })
)
// The stored shape, for stores that check what they keep.
const bodyCue = { gesture: z.enum(GESTURES).optional(), posture: z.enum(POSTURES).optional(), smile: z.literal(true).optional() }
export const storyBeatSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("narration"), by, text: z.string(), place: id.optional(), introduces: id.optional(), sound: z.enum(SOUNDS).optional() }),
  z.object({
    ...bodyCue,
    recovery: recoverySchema.optional(),
    kind: z.literal("action"),
    by,
    text: z.string(),
    actor: id,
    target: id.optional(),
    alsoTo: z.array(id).optional(),
    introduces: id.optional(),
    enters: z.object({ from: id, pace: z.enum(PACES).optional() }).optional(),
    effect: z.object({ kind: z.enum(EFFECT_KINDS), element: z.enum(ELEMENTS).optional() }).optional(),
    object: z.object({ kind: z.enum(OBJECT_KINDS), use: z.boolean().optional(), to: id.optional() }).optional(),
    ready: z.enum(READIES).optional(),
    pace: z.enum(PACES).optional(),
    sound: z.enum(SOUNDS).optional(),
    private: z.literal(true).optional(),
  }),
  z.object({ ...bodyCue, kind: z.literal("line"), by, text: z.string(), speaker: id, to: id.optional(), alsoTo: z.array(id).optional(), delivery: z.string().max(60).optional(), private: z.literal(true).optional(), spell: z.string().optional() }),
  z.object({
    kind: z.literal("roll"),
    by,
    character: id,
    name: z.string(),
    check: z.string(),
    natural: z.number(),
    dice: z.array(z.number()).optional(),
    mode: z.enum(["advantage", "disadvantage"]).optional(),
    modifier: z.number().optional(),
    total: z.number(),
    dc: z.number(),
    success: z.boolean(),
    image: z.string().optional(),
    attack: z
      .object({
        target: id,
        strike: z.enum(["arrow", "slash", "impact"]).optional(),
        critical: z.literal(true).optional(),
        damage: z.array(z.object({ type: z.string(), dice: z.array(z.number()), sides: z.number().optional(), bonus: z.number(), total: z.number() })).optional(),
        taken: z.number().optional(),
      })
      .optional(),
    theft: z.object({ target: id }).optional(),
    private: z.literal(true).optional(),
    harm: harmSchema.optional(),
    conditions: z.array(z.object({ target: id, condition: z.string(), ends: z.literal(true).optional() })).optional(),
    inspired: z.number().optional(),
    adds: z.array(z.object({ from: z.string(), amount: z.number() })).optional(),
    spell: z.string().optional(),
    concentration: z.literal(true).optional(),
    stabilized: z.array(id).optional(),
    deathSave: z.object({ successes: z.number(), failures: z.number(), fate: z.enum(["revived", "stable", "dead"]).optional() }).optional(),
  }),
  z.object({ kind: z.literal("reply"), roadAction: z.enum(ROAD_ACTIONS).optional(), pick: wayPickSchema.optional(), by, character: id, text: z.string() }),
  z.object({
    kind: z.literal("feature"),
    stolenObject: z.enum(OBJECT_KINDS).optional(),
    theft: z.union([z.object({ object: z.enum(OBJECT_KINDS) }), z.object({ caught: z.literal(true) })]).optional(),
    drank: z.literal(true).optional(),
    sensed: z.enum(SENSED).optional(),
    recovery: recoverySchema.optional(),
    private: z.literal(true).optional(),
    by,
    character: id,
    name: z.string(),
    text: z.string(),
    target: id.optional(),
    spell: id.optional(),
    place: id.optional(),
    point: z.object({ x: z.number(), y: z.number(), z: z.number().optional() }).optional(),
    targets: z.array(id).optional(),
    harm: harmSchema.optional(),
  }),
  z.object({
    kind: z.literal("move"),
    by,
    character: id,
    path: z.array(z.object({ x: z.number(), y: z.number(), z: z.number().optional() })).min(2),
    segments: z.array(moveSegmentSchema).optional(),
    teleport: z.literal(true).optional(),
    pace: z.enum(PACES).optional(),
    faces: id.optional(),
  }),
])
export const storySchema = z.array(storyBeatSchema)

// What the GM writes: one flat shape for every kind, which every model fills reliably. A value off a menu is dropped
// rather than failing the turn, and cleanStory checks the ids against the scene.
const menu = <T extends readonly [string, ...string[]]>(values: T, description: string) => z.enum(values).optional().catch(undefined).describe(description)
export const storyOutputSchema = z
  .array(
    z.object({
      kind: z.enum(["narration", "action", "line"]).describe("narration: the scene or an outcome in the narrator's voice. action: one character doing something. line: words one character says aloud"),
      text: z.string().describe("narration and action: one or two sentences of prose with no spoken words. line: only the words spoken, with no quote marks"),
      who: z.string().optional().describe("action: the id of the character acting. line: the id of the character speaking"),
      to: z.string().optional().describe("Character ID only. Omit for objects and locations. For actions, the character targeted. For lines, the listener."),
      alsoTo: z.array(z.string()).optional().catch(undefined).describe("action and line: ids of any other characters also aimed at or spoken to in this same beat, when addressing two or more people at once"),
      place: z.string().optional().describe("Narration only. Use an exact listed place ID, or omit when none matches."),
      from: z.string().optional().describe("action: the id of the place the actor arrives from, only when they come into the scene"),
      pace: menu(PACES, "action: how the actor moves, when they come in or move about the scene"),
      effect: menu(EFFECT_KINDS, "action: the visible effect of an attack or spell, if any"),
      element: menu(ELEMENTS, "action with an effect: its element, if magical"),
      object: menu(OBJECT_KINDS, "action: a portable object the actor holds in hand, shows, uses, or hands over; omit for stationary scene props merely touched or items being closed/put away"),
      useObject: z.boolean().optional().catch(undefined).describe("action: true only when the actor uses the object themselves"),
      handObject: z.boolean().optional().catch(undefined).describe("action: true only when the actor hands or passes the object to \"to\""),
      gesture: menu(GESTURES, "action or line: a visible gesture already being made in this beat, if any"),
      posture: menu(POSTURES, "action or line: a visible stance for this beat, if any. Can accompany a gesture"),
      smile: z.boolean().optional().catch(undefined).describe("action or line: true only when they smile as they do or say it"),
      ready: menu(READIES, "action: a weapon the actor takes in hand and keeps ready, or away when they put it away or put away something they hold"),
      sound: menu(SOUNDS, "narration and action: a sound it makes that is not an attack or spell, only when the text says it happens: a door opening, closing or creaking, a chest's lid, someone falling into water, wood splitting, a rope cut, a monster shrieking or squawking (action with who set to that creature)"),
      delivery: z.string().optional().describe("line: how it is said, in one or two words, such as quietly or with a growl"),
      private: z.boolean().optional().catch(undefined).describe("action and line: true when only the one acting or speaking and the one it is aimed at can see or hear it"),
    })
  )
  .describe("the beats, in the order they happen")
export type StoryOutput = z.infer<typeof storyOutputSchema>
// What an author may write on top of that. The GM is never offered it.
export const authoredOutputSchema = z.array(storyOutputSchema.element.extend({ introduces: z.string().optional() }))
export type AuthoredOutput = z.infer<typeof authoredOutputSchema>

export const isSpoken = (beat: StoryBeat): beat is LineBeat => beat.kind === "line"
