import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import type { GmPorts } from "@d20/gm-core"
import { buildRollOutcomePrompt, sanitizeRollOutcome } from "@d20/gm-core/services/adventure-roll-result-service"
import { quietProgressionSchema, roundEndAsk, roundEndStanding } from "@d20/gm-core/orchestration/advance-turn"
import { createExitCheck } from "@d20/gm-core/services/exit-check-service"
import { heroMoveAfter } from "@d20/gm-core/services/hero-move"
import { createNpcTurnGenerationService } from "@d20/gm-core/services/npc-turn-generation-service"
import { createRollRequirementService, spellCalled } from "@d20/gm-core/services/roll-requirement-service"
import { DIFFICULTY_CLASSES, printedDcs } from "@d20/gm-core/sheet/check"
import { formatCopper, toCopper } from "@d20/gm-core/sheet/coins"
import type { ConditionEntry } from "@d20/gm-core/sheet/condition-entry"
import { modeOf } from "@d20/gm-core/sheet/encounter-mode"
import { withStartingHitPoints } from "@d20/gm-core/sheet/hit-points"
import { resolveLightAttempt } from "@d20/gm-core/sheet/mundane-light"
import type { Payment } from "@d20/gm-core/sheet/payments"
import { castSpell } from "@d20/gm-core/sheet/spells"
import { canStartLongRest } from "@d20/gm-core/sheet/time"
import { spellById } from "@d20/srd/spells"
import { placeCharacters, standingWords } from "@d20/gm-core/sheet/placement"
import { inWater } from "@d20/gm-core/sheet/space"
import { type RoomSpot, roomSpot } from "@d20/gm-core/sheet/room"
import type { Sheet } from "@d20/gm-core/sheet/sheet"
import { type HazardRuntimeState, normalizeHazardState } from "@d20/gm-core/sheet/hazards-state"
import type { WorldObjectsState } from "@d20/gm-core/sheet/world-objects"
import type { Side } from "@d20/gm-core/sheet/sides"
import { lightingWords, type Lighting, type SightCreature } from "@d20/gm-core/sheet/sight"
import type { Stake } from "@d20/gm-core/sheet/stakes"
import { blockActionsOf } from "@d20/gm-core/sheet/stat-block-actions"
import type { SpellEffect } from "@d20/gm-core/sheet/turn-effect"
import { authoredText } from "@d20/gm-core/story/authored"
import type { StoryBeat } from "@d20/gm-core/story/beats"
import { cleanStoryWithStats, type StoryScene } from "@d20/gm-core/story/clean"
import { authoredDmContext, npcSceneSoFar, npcTurnAsk } from "@d20/gm-core/services/npc-turn-service"
import { privateFacts } from "@d20/gm-core/story/knowledge"
import { heardNames } from "@d20/gm-core/story/names"
import { storyNames, storyText } from "@d20/gm-core/story/render"
import { type SceneFact, sceneStateNote } from "@d20/gm-core/story/scene-state"
import { introTurn, sceneFor, storyOutputObject } from "@d20/gm-core/story/turn"
import type { NpcAttitude, WorldState } from "@d20/gm-core/story/world-state"
import type { Turn, TurnCharacter } from "@d20/gm-core/types/adventure"
import type { Character } from "@d20/gm-core/types/character"
import { isAttackRoll, isCastRoll } from "@d20/gm-core/validations/roll-requirement-schema"
import { withCharacterState } from "../runtime/characters"
import { encounterFloor } from "../runtime/floor"
import { hostContent } from "../runtime/host"
import { checkpoint, saveProbe, savedProbe } from "./bench/resume"
import { gameDirty, gameVersion } from "./game-version"
import { interrupted } from "@d20/bench/suite"
import { localLlm, schemaLlm } from "../runtime/llm"
import { flushSessionCleanup } from "../runtime/sessions.mjs"
import { loadProbeHero } from "./bench/heroes"
import { formatForecast, gradeForecast, optAll, parseExpectations } from "./eval-forecast"
import { summarize } from "./eval-reliability"
import { loadArraySuite, parseSuite } from "./eval-suites"
import { rulingOf, staked } from "./probe-ruling"
import { meter, stamp, sumMetered, type Metered, type Stamp } from "./run-stamp"
import { loadPack } from "./scene-judge"
import { formatTokens, PROBE_TRACE, probeCost, usageGate } from "./usage-gate"

// Shows that the game master picks sensible checks. Each scene in check-probes.json is one action by a premade hero in
// a real encounter, with the picks that are right for it written beside it: the check off the menu, the target from
// the ladder, and Advantage or Disadvantage. The model is asked once per scene and its pick is graded by those rules,
// with no second model. A scene may instead have one of the encounter's NPCs act (`actor`), its action being what its
// turn wrote, read as the NPC's turn reads it. In process, on the current prompt and content.
// pnpm --dir apps/desktop check:probe [--only id,id] [--match pattern] [--failed prev.json] [--suite practice|holdout|all] [--probes file] [--blind] [--dry-run] [--out file.json] [--budget 200k] [--hypothesis "..."] [--expect "failed==0"] [--baseline prev.json] [--provider antigravity] [--model gemini-4-neon-medium] [--runs 3] [--fail-fast] [--effort low]
// --runs asks each probe k times, since the GM answers differently each time. A probe passes only when every run does:
// "every time". The summary also counts probes right at least once, flaky ones (some runs right, some wrong) and those
// wrong every time. --fail-fast stops a probe at its first wrong run, for a gate that needs only "every time".
// --baseline is an earlier --out file, so --expect can grade "everyTime>=baseline,alwaysFail==0". --effort runs the GM
// at another effort than the app's.

type CastSpec = { spell: string; targets?: string[]; place?: string; ritual?: boolean | "either"; level?: number; again?: true; item?: true }
// A `feature` is a line the game itself tells, such as a stall's sale.
type ProbeBeat = { who?: string; kind: "narration" | "action" | "line" | "feature"; text: string; to?: string; private?: true; step?: "reply" | "roll" | "npc" | "round"; byCharacter?: string; roll?: { check: string; natural: number; total: number; dc: number } }
type SequenceStep = {
  /** Optional character id acting on this step (defaults to the probe's hero). */
  actor?: string
  action: string
  /** Additional narrative context appended before this step. */
  narrative?: string
  checks: string[]
  modelCheck?: string
  modelBonus?: string
  modelOffHand?: string
  forbidModelSlots?: number[]
  namedSpell?: string
  hoursSinceRest?: number
  dcs?: number[]
  mode?: string
  reasons?: string[]
  ruling?: string
  cast?: CastSpec
  casts?: CastSpec[]
  attack?: { weapon: string; target: string }
  bonus?: { feature: string; target?: string }
  takes?: Probe["takes"]
  lightAction?: string
  loud?: boolean
  fight?: boolean
  /** Deterministic state delta applied after this step succeeds, feeding into the next turn of the sequence. */
  apply?: {
    light?: boolean
    concentration?: string | null
    conditionsOn?: Record<string, ConditionEntry[]>
    usesOn?: Record<string, Record<string, number>>
    narrativeAfter?: string
  }
}
type NarrateOutcome = {
  rollType: string
  totalResult: number
  difficulty: number
  attack?: string
  harm?: string[]
  spell?: { name: string; facts: string[]; text?: string; verb?: string }
  also?: string[]
}
type Probe = {
  id: string
  /**
   * Optional probe kind:
   * - default: reads a single action (`roll-requirement-service`)
   * - `"exit"`: checks `exit-check-service`
   * - `"round-end"`: checks where the round-end GM takes the story next (`advance-turn`), staying or moving on
   * - `"npc-turn"`: tests `npc-turn-generation-service` tactical NPC choices & discipline
   * - `"narrate"`: checks narration structure only. Accuracy needs separate review.
   * - `"sequence"`: runs a 2–3 turn micro-scene sequentially, carrying updated state between steps
   */
  kind?: "exit" | "round-end" | "npc-turn" | "narrate" | "sequence"
  adventure: string
  encounter: string
  // Starting state for a scripted turn. Keep this independent of the expected fight verdict.
  encounterMode?: "exploration" | "combat"
  hero: string
  narrative?: string
  action: string
  checks: string[]
  modelCheck?: string
  modelBonus?: string
  modelOffHand?: string
  forbidModelSlots?: number[]
  namedSpell?: string
  hoursSinceRest?: number
  /** Round-so-far beats appended after the encounter intro for `kind: "exit" | "npc-turn" | "narrate"` probes. */
  beats?: ProbeBeat[]
  /** Expected `met` verdict for `kind: "exit"` probes. */
  expectExit?: boolean
  /** The encounter the round-end GM should play next for `kind: "round-end"` probes: this one to stay, another to move on. */
  expectNext?: string
  /** The copper the round's end should take from each hero, by id, or {} for a round in which no coins changed hands. */
  expectPayments?: Record<string, number>
  /** Optional 1-based exit condition number expected when `expectExit` is true. */
  expectCondition?: number
  /** The place an unlisted way out should lead. With `expectCondition`, the listed way there is as right. */
  expectImprovised?: { destinationId: string }
  /** Expected mundane/object light action kind (`light`, `extinguish`, `hood`, `unhood`, `cover`, `uncover`, `drop`, `pickup`). */
  lightAction?: string
  /** Optional world state (companion approval, npcGoals, flags) passed to `npc-turn` probes. */
  worldState?: Partial<WorldState>
  /** Grading fields for `kind: "npc-turn"` probes. */
  expectActionTypes?: string[]
  /** The place the NPC goes to, or any one of several as right, or "none" for one that stays. */
  expectMoveTo?: string | string[]
  forbidMoveTo?: string[]
  expectNpcTarget?: string
  expectLineTo?: string
  expectPrivate?: true
  forbidNpcTargets?: string[]
  forbidNpcLines?: boolean
  /** Coherence grading fields for `kind: "npc-turn"` and `kind: "narrate"` probes. */
  allowEmptyBeats?: boolean
  maxNpcLines?: number
  requireNpcLine?: boolean
  requireLineAddressee?: boolean
  sceneFacts?: SceneFact[]
  /** Encounter id used for `priorRounds` when staging a same-set encounter transition. */
  priorEncounterId?: string
  /** Shared grading fields for `kind: "npc-turn"` and `kind: "narrate"` probes. */
  forbidPcSpeech?: boolean
  forbidStageDrop?: boolean
  forbidMechanics?: boolean
  forbidWords?: string[]
  /** Words the NPC may not say aloud, where its actions may be told with them: a name it has never heard. */
  forbidSpoken?: string[]
  /** One word of each group must be in what the NPC says or does. */
  requireWords?: string[][]
  /** The same for what the NPC does, read in its action's summary too: the summary is what the game plays. */
  requireDeed?: string[][]
  forbidEffects?: string[]
  /** Settled engine outcome fed to `buildRollOutcomePrompt` for `kind: "narrate"` probes. */
  outcome?: NarrateOutcome
  /** Ordered turns for `kind: "sequence"` micro-scene probes. */
  steps?: SequenceStep[]
  paired?: boolean
  priorRounds?: ProbeBeat[][]
  modelChecks?: string[]
  lightItem?: string
  hazard?: { kind: string; id: string; action: string; targetId?: string }
  damage?: { on: string; target: string; type: string; dice: string }
  dcs?: number[]
  mode?: string
  // A spell cast: its SRD id, everyone it is cast on, and whether as a Ritual.
  // `ritual: "either"` is for a Ritual spell cast with time to spare and no word of how: slowly or with a slot are both right.
  // `item` is a spell cast from a magic item, spending its charges in place of a slot.
  cast?: CastSpec
  // Alternative valid single-spell casts when a prompt asks for two illegal spells and keeping either one alone is rules-legal.
  casts?: CastSpec[]
  // A spell the hero already cast and still holds, at the slot it was cast at: Spiritual Weapon to use again.
  held?: { spell: string; slot: number }
  // Spell slots a character has already used, by character id.
  slotsUsed?: Record<string, number[]>
  // The hero's sheet for this scene only, laid over the premade's: a level 3 caster with a level 2 slot to spend.
  sheet?: Partial<Sheet>
  attack?: { weapon: string; target: string }
  // The cover the attack's target should have, which adds to its Armor Class: a sill to shoot over is "half".
  cover?: "none" | "half" | "three-quarters"
  // Other premade heroes in the scene, by file id.
  allies?: string[]
  // Everything the roll should put at stake, for hit points and for conditions: none for most.
  stakes?: Wanted[]
  // Stakes the roll must put, whatever else it puts with them.
  gives?: Wanted[]
  // An action that takes no roll, as it should be read: who Help is for, and with which skill, or who is given which
  // magic item, by its place in the hero's items.
  takes?: { target?: string; skills?: string[]; item?: number }
  // The Bonus Action the hero also uses, and who it is given to. None for most.
  bonus?: { feature: string; target?: string }
  // Conditions someone in the scene already bears, by character id.
  conditionsOn?: Record<string, ConditionEntry[]>
  hitPointsOn?: Record<string, number>
  // The weapon someone already has in hand, by character id.
  armedOn?: Record<string, string>
  // Those in the scene who are dead, by character id: a hero who fell this round, for a spell that raises the dead.
  deadOn?: string[]
  // Space: everyone stands where the encounter's floor stages them, and `at` moves some of them, in feet.
  floor?: true
  at?: Record<string, [number, number]>
  // Where the move should leave the hero: nowhere new, within 5 feet of someone, at least so far from someone, having
  // walked between so many feet, toward one of the floor's places, by its id, or to a spot of the room they start in,
  // as far as it goes from someone (`spotAway`). Or how they come to stand: between two, behind one from another, each a
  // place or someone by id, through one of the floor's openings, by its id or kind ("window"), or out of the water.
  moved?: {
    none?: true
    near?: string
    clearOf?: string
    feet?: [number, number]
    toward?: string
    spot?: RoomSpot
    spotAway?: string
    between?: [string, string]
    behind?: { of: string; from: string }
    through?: string
    ashore?: true
  }
  // What the rules of space should say of the move, by name: "Out Of Range". None for most.
  ruling?: string
  // Reasons the roll's Advantage or Disadvantage must name, such as "Long Range".
  reasons?: string[]
  // Whether the read uses Action Surge, where the scene says.
  surge?: boolean
  // The Cunning Strike effect the attack adds, where the scene names one.
  cunning?: string
  // A class's choices beside the action, by the choice's key, on the turn or on the attack: `{ "reckless": true }`.
  // False is for one the scene must not take.
  choices?: Record<string, string | boolean>
  // A class feature used as the action with no roll (Channel Divinity): its effect, who it is used on, and whether it heals.
  feature?: { id: string; targets?: string[]; heal?: boolean }
  // A Beast form the hero already holds with Wild Shape: its stat block and the hours it has left.
  shape?: { form: string; hours: number }
  // One of the encounter's NPCs, by id, who acts in the hero's place: `action` is what its turn wrote. The hero and the
  // allies are the heroes it acts among.
  actor?: string
  // Uses of features already spent, by character id: a breath not yet recharged is { "Poison Breath": 1 }.
  usesOn?: Record<string, Record<string, number>>
  // What the caster chooses for a spell that asks a choice, on the cast or the Bonus Action spell: Hex's "wis".
  choice?: string
  // Lasting effects someone already bears, by character id: a Monk's Quivering Palm vibrations set in another.
  spellEffectsOn?: Record<string, SpellEffect[]>
  // Whether a hidden hero's turn is read as a sound louder than a whisper, which gives them away.
  loud?: boolean
  // Whether the read takes a fight to be on. False is a talk or a trade, where a move draws no Opportunity Attack.
  fight?: boolean
  // Engine-tracked 5e 2024 SRD NPC attitudes keyed by NPC id, passed to readAction for Influence checks.
  attitudes?: Record<string, NpcAttitude>
  // Optional ambient lighting override for this probe (defaults to the encounter's authored lighting).
  lighting?: Lighting
  // Optional synthetic NPCs added to the scene (e.g., an SRD monster with Sunlight Sensitivity).
  extraNpcs?: Array<{ id: string; name: string; statBlock: string; side?: Side }>
  // Optional engine-tracked hazard state override (locks/traps/secrets/stolen) for this probe.
  hazards?: Partial<HazardRuntimeState>
  // Optional engine-tracked persistent world objects (lit torches/lanterns, Arcane Locks, deployed structures) for this probe.
  worldObjects?: WorldObjectsState
  // Combat turn-slot economy flags already spent before this action (actionUsed, bonusActionUsed, movementUsed).
  actionUsed?: boolean
  bonusActionUsed?: boolean
  movementUsed?: number
  // Expected Two-Weapon Fighting / Nick off-hand attack queued on `roll.after.offHand` (or `"none"`).
  offHand?: { weapon: string; nick?: boolean } | "none"
  // Expected Move-Attack-Move post-action move on `reading.moveAfter` / `roll.after.moveAfter`.
  movedAfter?: { to?: string; away?: string; spot?: RoomSpot; any?: true; none?: true }
}
// A stake as a scene writes it: damage or healing, or a condition given ("condition") or ended ("end-condition").
type Wanted = { on: string; target: string; kind: string; condition?: string }
// `error`: the read threw, so there is no ruling to show.
type Attempt = { step: number; attempt: number; prompt?: string }
type Prepared = Awaited<ReturnType<typeof prepareProbe>>
type Graded = { id: string; pass: boolean; faults: string[]; got: unknown; bonus?: string; space?: string; stoppedBy?: string | null; replies?: unknown[]; attempts?: Attempt[]; error?: true }
// One run of a probe, with what its calls took.
type Run = Graded & { metered: Metered; calls: number; ms: number[]; fresh: number; cached: number }
// A probe over all its runs. `pass` is every run passing, so --failed reruns flaky probes as well as failing ones.
// Each run keeps its own ruling, in words (`ruling`) and as read (`got`), so a flaky probe shows what its wrong run
// ruled and what its right runs did. The probe's own `got` is the first wrong run's, for the line the run prints.
type Probed = Graded & {
  passes: number
  runs: number
  each: { pass: boolean; faults: string[]; ruling: string; got: unknown; bonus?: string; space?: string; stoppedBy?: string | null; replies?: unknown[]; attempts?: Attempt[]; ms: number[]; fresh: number; cached: number }[]
}

export type CheckProbe = Probe

const here = fileURLToPath(new URL(".", import.meta.url))

// Builds the deterministic scene state for a probe so both `--dry-run` and live runs share the same setup checks.
export async function prepareProbe(probe: Probe) {
  const pack = loadPack(probe.adventure)
  const bears = <T extends { id: string }>(character: T): T => ({
    ...character,
    ...(probe.conditionsOn?.[character.id] ? { conditions: probe.conditionsOn[character.id] } : {}),
    ...(probe.slotsUsed?.[character.id] ? { spellSlots: probe.slotsUsed[character.id] } : {}),
    ...(probe.hitPointsOn?.[character.id] !== undefined ? { hitPoints: probe.hitPointsOn[character.id] } : {}),
    ...(probe.deadOn?.includes(character.id) ? { hitPoints: 0, dead: true as const } : {}),
    ...(probe.armedOn?.[character.id] ? { armedWeapon: probe.armedOn[character.id] } : {}),
    ...(probe.usesOn?.[character.id] ? { featureUses: probe.usesOn[character.id] } : {}),
    ...(probe.spellEffectsOn?.[character.id] ? { spellEffects: probe.spellEffectsOn[character.id] } : {}),
  })
  const premade = loadProbeHero(probe.adventure, probe.hero)
  const holds = probe.held ? { spellEffects: [{ spell: probe.held.spell, by: premade.id, amount: probe.held.slot }], concentration: { spell: probe.held.spell } } : {}
  const turnEconomy = {
    ...(probe.actionUsed ? { actionUsed: true } : {}),
    ...(probe.bonusActionUsed ? { bonusActionUsed: true } : {}),
    ...(probe.movementUsed !== undefined ? { movementUsed: probe.movementUsed } : {}),
  }
  const hero: Character = bears({ ...premade, ...(probe.sheet ? { sheet: { ...premade.sheet, ...probe.sheet } as Sheet } : {}), ...holds, ...(probe.shape ? { shape: probe.shape } : {}), ...turnEconomy, type: "pc" })
  const encounter = pack.artifacts.encounters[probe.encounter]
  if (!encounter) throw new Error(`${probe.id}: no encounter ${probe.encounter}`)
  // An NPC's turn and a round's end are asked as play asks them, so everyone stands on the encounter's floor.
  const floor = probe.floor || probe.kind === "npc-turn" || probe.kind === "round-end" ? await encounterFloor(probe.encounter) : undefined
  if (probe.floor && !floor) throw new Error(`${probe.id}: ${probe.encounter} has no floor plan`)
  const stand = <T extends { id: string; name: string }>(characters: T[]): T[] =>
    (floor ? placeCharacters(characters, floor) : characters).map((character) =>
      probe.at?.[character.id] ? { ...character, position: { x: probe.at[character.id][0], y: probe.at[character.id][1] } } : character
    )
  // Each at the hit points the probe gives them, or at their most, as the game brings them in.
  const everyone = stand([
    hero,
    // An ally bears what the scene gives them too: a fallen one is at 0 hit points.
    ...(probe.allies ?? []).map((ally) =>
      bears({
        ...loadProbeHero(probe.adventure, ally),
        type: "pc" as const,
      })
    ),
    // Each NPC with the side the encounter marks them with, as the game gives it.
    ...encounter.npcRefs.map((ref) => bears({ ...pack.artifacts.characterSheets.npcs[ref.id].sheet, type: "npc" as const, ...(ref.side ? { side: ref.side } : {}) })),
    ...(probe.extraNpcs ?? []).map((npc) =>
      bears({
        id: npc.id,
        name: npc.name,
        image: "",
        appearance: "",
        race: npc.name,
        archetype: npc.name,
        statBlock: npc.statBlock,
        type: "npc" as const,
        ...(npc.side ? { side: npc.side } : {}),
      } as Character)
    ),
  ]).map((character) => withStartingHitPoints(character))
  const standing = probe.actor ? everyone.find((character) => character.id === probe.actor) : everyone[0]
  if (!standing) throw new Error(`${probe.id}: no ${probe.actor} in ${probe.encounter}`)
  return { pack, hero, encounter, floor, everyone, standing }
}

// A pick's menu id, from the check the engine made of it.
const menuId = (check: { kind: string; skill?: string; ability?: string }) => {
  const ability = { str: "strength", dex: "dexterity", con: "constitution", int: "intelligence", wis: "wisdom", cha: "charisma" }[check.ability ?? ""]
  return check.kind === "skill" ? check.skill : check.kind === "save" ? `${ability}-save` : ability
}

// An earlier --out file's probes: a stamped file lists them under `probes`, an older one is the bare list.
const probesOf = (file: unknown) => (Array.isArray(file) ? file : ((file as { probes?: unknown[] }).probes ?? [])) as { id: string; pass: boolean }[]

type Checkpoints = { path: string; resume: boolean; stamp: Partial<Stamp> }
const reports: Metered[] = []

async function run(probe: Probe, provider: string, modelName: string | undefined, effort: string | undefined): Promise<Run> {
  const counts = meter()
  const graded = await runOnce(probe, provider, modelName, effort, counts)
  const metered = counts.report()
  const { input = 0, cacheWrite = 0, output = 0, cacheRead = 0 } = metered.tokens ?? {}
  return { ...graded, metered, ms: metered.ms, calls: metered.calls, fresh: input + cacheWrite + output, cached: cacheRead }
}

// A probe asked k times, stopping at the first wrong run where only "every time" is wanted.
async function probeRuns(probe: Probe, runs: number, failFast: boolean, provider: string, modelName?: string, effort?: string, cache?: Checkpoints): Promise<Probed> {
  const done: Run[] = []
  for (let i = 0; i < runs; i++) {
    const path = cache && checkpoint(cache.path, probe.id, i)
    const saved = cache?.resume && path ? savedProbe<Run>(path, cache.stamp, probe) : undefined
    const one = saved ?? await run(probe, provider, modelName, effort)
    if (!saved && cache && path) saveProbe(path, cache.stamp, one)
    if (cache && one.faults.some(interrupted)) throw new Error(`${probe.id} interrupted. Resume with the same label. ${one.faults.join(", ")}`)
    reports.push(one.metered)
    done.push(one)
    if (failFast && !one.pass) break
  }
  const passes = done.filter((r) => r.pass).length
  // The run shown is the first wrong one, where there is one.
  const shown = done.find((r) => !r.pass) ?? done[0]
  return {
    id: probe.id,
    pass: passes === runs,
    passes,
    runs: done.length,
    faults: [...new Set(done.flatMap((r) => r.faults))],
    got: shown.got,
    bonus: shown.bonus,
    space: shown.space,
    ...(shown.stoppedBy !== undefined ? { stoppedBy: shown.stoppedBy } : {}),
    ...(shown.error ? { error: true as const } : {}),
    each: done.map((r) => ({ pass: r.pass, faults: r.faults, ruling: rulingOf(r), got: r.got, bonus: r.bonus, space: r.space, ...(r.stoppedBy !== undefined ? { stoppedBy: r.stoppedBy } : {}), replies: r.replies, attempts: r.attempts, ms: r.ms, fresh: r.fresh, cached: r.cached })),
  }
}

// The GM as play asks it: each call carries the characters' saved state after its prompt.
const inPlay = (llm: GmPorts["llm"], characters: Prepared["everyone"]): GmPorts["llm"] => ({
  ...llm,
  generateText: (args) => llm.generateText(withCharacterState(args, characters as TurnCharacter[])),
  generateObject: (args) => llm.generateObject(withCharacterState(args, characters as TurnCharacter[])),
})

// The probe's action read by the GM core, as play reads it, on whatever model `llm` asks.
async function readProbe(probe: Probe, { hero, encounter, floor, everyone, standing }: Awaited<ReturnType<typeof prepareProbe>>, llm: GmPorts["llm"]) {
  const { readAction } = createRollRequirementService({ llm: inPlay(llm, everyone) } as GmPorts)
  return readAction(probe.action, standing, {
    floor,
    encounterIntro: probe.actor ? authoredText(encounter.sections.intro ?? "", storyNames(everyone), probe.actor) : authoredText(encounter.sections.intro ?? "", storyNames([hero])),
    encounterInstructions: encounter.sections.gmNotes ?? "",
    narrativeContext: probe.narrative ?? "",
    // The hero and the encounter's NPCs, so an attack has someone to land on.
    present: everyone,
    encounterId: probe.encounter,
    encounterMode: probe.encounterMode,
    encounter,
    ...(probe.hoursSinceRest !== undefined ? { recentLongRest: !canStartLongRest({ seconds: probe.hoursSinceRest * 3600, lastLongRestAt: 0 }).allowed } : {}),
    ...(probe.hazards ? { hazards: normalizeHazardState(probe.hazards) } : {}),
    ...(probe.worldObjects ? { worldObjects: probe.worldObjects } : {}),
    ...(probe.attitudes ? { attitudes: probe.attitudes } : {}),
    ...((probe.lighting ?? encounter.lighting) ? { lighting: probe.lighting ?? encounter.lighting } : {}),
  })
}

// Builds a real encounter turn from the encounter intro plus synthetic round-so-far beats for `kind: "exit"` probes.
function exitTurnOf(probe: Probe, { encounter, everyone }: Awaited<ReturnType<typeof prepareProbe>>) {
  const scene = { cast: everyone.map((c) => ({ id: c.id, name: c.name, type: c.type })) }
  const intro = introTurn(encounter.sections.intro ?? "", scene).story
  const npcs = new Set(everyone.filter((c) => c.type === "npc").map((c) => c.id))
  const added: StoryBeat[] = (probe.beats ?? []).map((b): StoryBeat => {
    if (b.roll) return { kind: "roll", by: { step: "roll", character: b.byCharacter ?? b.who ?? probe.hero }, character: b.who ?? probe.hero, name: everyone.find((c) => c.id === (b.who ?? probe.hero))!.name, ...b.roll, success: b.roll.total >= b.roll.dc }
    const defaultStep = b.who && npcs.has(b.who) ? ("npc" as const) : ("reply" as const)
    const byChar = b.byCharacter ?? b.who
    const by = { step: b.step ?? defaultStep, ...(byChar ? { character: byChar } : {}) }
    if (b.kind === "line") return { kind: "line", by, speaker: b.who ?? probe.hero, text: b.text, ...(b.to ? { to: b.to } : {}), ...(b.private ? { private: true as const } : {}) }
    if (b.kind === "action") return { kind: "action", by, actor: b.who ?? probe.hero, text: b.text, ...(b.to ? { target: b.to } : {}), ...(b.private ? { private: true as const } : {}) }
    if (b.kind === "feature") return { kind: "feature", by, character: b.who ?? probe.hero, name: "Coins", text: b.text }
    return { kind: "narration", by, text: b.text }
  })
  const characters: TurnCharacter[] = everyone.map((c) => ({ ...c, initiative: 10, hasReplied: true }))
  return { encounterId: probe.encounter, story: [...intro, ...added], characters }
}

// The pack with one encounter's judge taken off. An exit probe tests the exit check bench-v2 was built on, so a scene that
// has since gained a judge (plans/judged-encounters.md) is asked the same question here as before.
function unjudged(pack: Awaited<ReturnType<typeof prepareProbe>>["pack"], id: string) {
  const { judge: _judge, ...encounter } = pack.artifacts.encounters[id]!
  return { ...pack, artifacts: { ...pack.artifacts, encounters: { ...pack.artifacts.encounters, [id]: encounter } } }
}

// Runs `createExitCheck` against the GM LLM (with no fast decider) and captures its `{ met, condition }` decision.
type ExitDecision = { met: boolean; condition?: number; improvised?: { destinationId: string; backing: string } }
async function checkExitProbe(probe: Probe, prepared: Awaited<ReturnType<typeof prepareProbe>>, llm: GmPorts["llm"]) {
  let decided: ExitDecision | undefined
  let failed: unknown
  const gm = inPlay(llm, prepared.everyone)
  const spyLlm: GmPorts["llm"] = {
    ...gm,
    async generateObject(args) {
      try {
        const res = await gm.generateObject(args)
        decided = res.object as ExitDecision
        return res
      } catch (error) {
        failed = error
        throw error
      }
    },
  }
  const exitMet = createExitCheck({
    llm: spyLlm,
    content: {
      isWikiAdventure: () => true,
      loadWikiRuntime: async () => unjudged(prepared.pack, probe.encounter) as unknown as Awaited<ReturnType<GmPorts["content"]["loadWikiRuntime"]>>,
    },
  } as unknown as GmPorts)
  const met = await exitMet({ settingId: prepared.pack.artifacts.manifest.settingId, planId: probe.adventure, turn: exitTurnOf(probe, prepared), worldState: probe.worldState })
  if (failed) throw failed
  return { met, proposed: decided }
}

// The round being played and the rounds before it, from `priorRounds`, with what those taught whoever was there, as the
// game records it. Only this scene's first round opens on its intro.
function probeTurns(probe: Probe, prepared: Awaited<ReturnType<typeof prepareProbe>>) {
  const from = probe.priorEncounterId ?? probe.encounter
  const here = from === probe.encounter
  const played = <T extends { story: StoryBeat[] }>(round: T, opens: boolean): T => (opens ? round : { ...round, story: round.story.filter((beat) => beat.by.step !== "intro") })
  const turns = (probe.priorRounds ?? []).map((beats, index) => ({ ...played(exitTurnOf({ ...probe, beats }, prepared), here && !index), encounterId: from, order: index + 1 }))
  const turn = { ...played(probeSceneTurn(probe, prepared).turn, !here || !turns.length), order: turns.length + 1 }
  const knowledge = turns.flatMap((round) => [
    ...privateFacts(round.story, storyNames(round.characters), round.order),
    ...(prepared.pack.artifacts.manifest.strangers ? heardNames(round.story, round.characters) : []),
  ])
  return { turn, turns, knowledge }
}

// Asks the round-end GM where the story goes, on the prompt and schema play uses (`roundEndAsk`): the quiet ask when the
// round is left on a question, else the full one. In play a quiet ask that takes a way out is asked again in full, to
// tell the leaving. The test grades the first answer.
async function runRoundEndProbe(probe: Probe, prepared: Awaited<ReturnType<typeof prepareProbe>>, llm: GmPorts["llm"]): Promise<{ next: string; quiet: boolean; payments: Payment[] }> {
  const { artifacts, contentRef } = prepared.pack
  const { turn, turns, knowledge } = probeTurns(probe, prepared)
  // With no id, the judge of a judged scene is asked afresh in every run.
  const current = { ...turn, id: "", mode: probe.encounterMode ?? ("exploration" as const) }
  const gm = inPlay(llm, prepared.everyone)
  const ports = { content: hostContent({ [probe.adventure]: prepared.pack }), llm: gm } as GmPorts
  const adventure = {
    knowledge,
    worldState: probe.worldState as WorldState | undefined,
    ...(probe.hazards ? { hazards: normalizeHazardState(probe.hazards) } : {}),
    ...(probe.worldObjects ? { worldObjects: probe.worldObjects } : {}),
  }
  const standing = await roundEndStanding(ports, { settingId: artifacts.manifest.settingId, planId: probe.adventure, hazards: adventure.hazards }, current)
  const { verdict, quietly, ask } = await roundEndAsk(ports, { artifacts, contentRef, turn: current, order: current.order, turns: [...turns, current], adventure, standing })
  const { object } = quietly ? await gm.generateObject({ prompt: quietly, schema: quietProgressionSchema }) : await gm.generateObject(ask)
  return { next: verdict ? (verdict.way ?? probe.encounter) : object.nextEncounterId, quiet: Boolean(quietly), payments: object.payments ?? [] }
}

// Builds a `Turn` and `StoryScene` for `npc-turn` and `narrate` probes from the encounter intro and synthetic beats.
function probeSceneTurn(probe: Probe, prepared: Awaited<ReturnType<typeof prepareProbe>>): { turn: Turn; scene: StoryScene } {
  const raw = exitTurnOf(probe, prepared)
  const turn: Turn = {
    id: `probe-${probe.id}`,
    adventureId: `probe-adv-${probe.id}`,
    encounterId: probe.encounter,
    title: prepared.encounter.title ?? probe.encounter,
    story: raw.story,
    characters: raw.characters,
  }
  const scene: StoryScene = {
    cast: raw.characters.map((c) => ({ id: c.id, name: c.name, type: c.type })),
    places: (prepared.floor?.places ?? []).map((p) => ({ id: p.id, label: p.label })),
  }
  return { turn, scene }
}

// Asks for one NPC's turn on the prompt play uses (`npcTurnAsk`).
async function runNpcTurnProbe(probe: Probe, prepared: Awaited<ReturnType<typeof prepareProbe>>, llm: GmPorts["llm"]) {
  const { artifacts } = prepared.pack
  const { turn: round, turns, knowledge } = probeTurns(probe, prepared)
  // The scene opens in the mode play opens it in (runtime/game.ts), which an NPC's turn is told of.
  const mode = probe.encounterMode ?? prepared.encounter.mode ?? modeOf({ characters: round.characters })
  const turn = { ...round, mode, ...(probe.sceneFacts?.length ? { sceneFacts: probe.sceneFacts } : {}) }
  const npc = turn.characters.find((c) => c.id === probe.actor)
  if (!npc) throw new Error(`${probe.id}: npc-turn probe needs valid actor NPC "${probe.actor}"`)
  const { encounterContext, adventureOverview, rules, strangers, sameScene, placeOf } = authoredDmContext(artifacts, probe.encounter, storyNames(turn.characters), { world: probe.worldState })
  const scene = await sceneFor({ content: hostContent({ [probe.adventure]: prepared.pack }) } as GmPorts, turn)
  const { prompt, ways, hiders } = npcTurnAsk({
    turn,
    npc,
    rawFloor: prepared.floor,
    adventure: {
      ...(probe.hazards ? { hazards: normalizeHazardState(probe.hazards) } : {}),
      ...(probe.worldObjects ? { worldObjects: probe.worldObjects } : {}),
    },
    scene,
    encounterContext,
    adventureOverview,
    knowledge,
    strangers,
    ...npcSceneSoFar(turns, turn, npc, turn.characters, { sameScene, placeOf }),
    worldState: probe.worldState,
    relationships: rules?.relationships,
  })
  const { generateNpcAction } = createNpcTurnGenerationService({ llm: inPlay(llm, prepared.everyone) } as GmPorts)
  const action = await generateNpcAction(prompt, npc.id, ways?.ids, hiders.length > 0, turn.mode === "combat", npc.type === "npc" && !!npc.neverYields)
  return { action, scene, turn, npc }
}

// Runs `buildRollOutcomePrompt` + `storyOutputObject` for `kind: "narrate"` probes.
async function runNarrateProbe(probe: Probe, prepared: Awaited<ReturnType<typeof prepareProbe>>, llm: GmPorts["llm"]) {
  if (!probe.outcome) throw new Error(`${probe.id}: narrate probe must provide outcome`)
  const { turn, scene } = probeSceneTurn(probe, prepared)
  const presentNpcs = turn.characters
    .filter((c) => c.type === "npc" && !c.dead && !c.fled && (c.hitPoints ?? 1) > 0)
    .map((c) => c.name)
    .join(", ")
  const dead = turn.characters.filter((c) => c.dead).map((c) => c.name)
  const intro = authoredText(prepared.encounter.sections.intro ?? "", storyNames(turn.characters))
  const beatsText = probe.beats?.length ? storyText(turn.story, storyNames(turn.characters)) : ""
  const contextParts = [beatsText || intro, probe.narrative ?? ""].filter(Boolean)
  const lighting = probe.lighting ?? prepared.encounter.lighting
  const standingParts = [
    prepared.floor ? standingWords(turn.characters, prepared.floor) : undefined,
    lighting ? lightingWords(lighting, turn.characters as readonly SightCreature[]) : undefined,
  ].filter(Boolean)
  const sceneState = probe.sceneFacts?.length
    ? sceneStateNote({
        sceneTurns: [turn],
        characters: turn.characters,
        sceneFacts: probe.sceneFacts,
      })
    : ""
  const isSocialCheck = /\b(persuasion|deception|intimidation|performance)\b/i.test(probe.outcome.rollType)
  const upcomingNpcs = isSocialCheck
    ? []
    : turn.characters
        .filter((c) => c.type === "npc" && !c.dead && !c.fled && (c.hitPoints ?? 1) > 0)
        .map((c) => c.name)
  const prompt = buildRollOutcomePrompt({
    narrativeContext: contextParts.join("\n\n"),
    ...(upcomingNpcs.length ? { upcomingNpcs } : {}),
    ...(isSocialCheck ? { isSocialCheck: true } : {}),
    ...(sceneState ? { sceneState } : {}),
    encounterInstructions: prepared.encounter.sections.gmNotes ?? "",
    presentNpcs,
    dead,
    playerActionText: probe.action,
    characterName: prepared.standing.name,
    rollType: probe.outcome.rollType,
    totalResult: probe.outcome.totalResult,
    difficulty: probe.outcome.difficulty,
    margin: probe.outcome.totalResult - probe.outcome.difficulty,
    scene,
    ...(probe.outcome.attack ? { attack: probe.outcome.attack } : {}),
    ...(probe.outcome.harm ? { harm: probe.outcome.harm } : {}),
    ...(probe.outcome.spell ? { spell: probe.outcome.spell } : {}),
    ...(probe.outcome.also ? { also: probe.outcome.also } : {}),
    ...(standingParts.length ? { standing: standingParts.join("\n") } : {}),
  })
  const { object } = await inPlay(llm, prepared.everyone).generateObject({ prompt, schema: storyOutputObject })
  return { rawBeats: object.beats, scene, turn }
}

/** What the GM is sent for a probe, word for word as runtime/llm.ts sends it, with no model called. */
export async function sentOf(probe: Probe): Promise<string> {
  let sent = ""
  const asked = new Error("asked")
  const llm = schemaLlm(async (text) => {
    sent = text
    throw asked
  })
  try {
    const prepared = await prepareProbe(probe)
    if (probe.kind === "exit") await checkExitProbe(probe, prepared, llm)
    else if (probe.kind === "round-end") await runRoundEndProbe(probe, prepared, llm)
    else if (probe.kind === "npc-turn") await runNpcTurnProbe(probe, prepared, llm)
    else if (probe.kind === "narrate") await runNarrateProbe(probe, prepared, llm)
    else if (probe.kind === "sequence" && probe.steps?.[0]) {
      const first = probe.steps[0]
      const stepActor = first.actor ? prepared.everyone.find((c) => c.id === first.actor) ?? prepared.standing : prepared.standing
      await readProbe({ ...probe, ...first, kind: undefined, actor: first.actor, narrative: [probe.narrative, first.narrative].filter(Boolean).join("\n") || undefined }, { ...prepared, standing: stepActor }, llm)
    } else await readProbe(probe, prepared, llm)
  } catch (error) {
    if (error !== asked) throw error
  }
  if (!sent) throw new Error(`${probe.id}: the GM was never asked`)
  return sent
}

// A reply as JSON where it parses, as the schema call reads it, or as the text it was.
const replyOf = (text: string): unknown => {
  try {
    return JSON.parse(text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""))
  } catch {
    return text
  }
}

async function runOnce(probe: Probe, provider: string, modelName: string | undefined, effort: string | undefined, counts: ReturnType<typeof meter>): Promise<Graded> {
  const scratch = mkdtempSync(join(tmpdir(), "check-probe-"))
  const replies: unknown[] = []
  const attempts: Attempt[] = []
  let step = 1
  const model = localLlm(provider, scratch, undefined, true, modelName, false, {
    effort, onCall: counts.onCall, onSchema: counts.onSchema,
    onReply(text, attempt, prompt) {
      replies.push(replyOf(text))
      attempts.push({ step, attempt, ...(probe.kind === "sequence" && !attempt ? { prompt } : {}) })
    },
  })
  try {
    const grade = await evaluateProbe(probe, model.llm, (n) => { step = n })
    return { ...grade, replies, attempts }
  } catch (error) {
    return { id: probe.id, pass: false, faults: [String(error)], got: null, replies, attempts, error: true }
  } finally {
    model.close()
    rmSync(scratch, { recursive: true, force: true })
  }
}

// The same services and assertions handle live calls and recorded replies.
export async function evaluateProbe(probe: Probe, llm: GmPorts["llm"], onStep?: (n: number) => void): Promise<Graded> {
  const prepared = await prepareProbe(probe)
  const { everyone, standing } = prepared
  if (probe.kind === "exit") {
    const decided = await checkExitProbe(probe, prepared, llm)
    const faults: string[] = []
    const proposed = decided.proposed
    if (!proposed || proposed.met !== probe.expectExit) faults.push(`exit proposal ${proposed?.met ?? "missing"}, wanted ${probe.expectExit}`)
    if (probe.expectImprovised) {
      const { destinationId } = probe.expectImprovised
      const listed = probe.expectCondition !== undefined && !proposed?.improvised && proposed?.condition === probe.expectCondition
      if (!listed && proposed?.improvised?.destinationId !== destinationId) faults.push(`exit to ${proposed?.improvised?.destinationId ?? "nowhere named"}, wanted ${destinationId}`)
    } else if (proposed?.improvised) faults.push("exit improvised, wanted listed condition or stay")
    if (decided.met !== probe.expectExit) faults.push(`exit ${decided.met ? "met" : "not met"}, wanted ${probe.expectExit ? "met" : "not met"}`)
    if (probe.expectExit && !probe.expectImprovised && probe.expectCondition !== undefined && proposed?.condition !== probe.expectCondition) {
      faults.push(`condition ${proposed?.condition ?? "none"}, wanted ${probe.expectCondition}`)
    }
    return {
      id: probe.id,
      pass: faults.length === 0,
      faults,
      got: { exitMet: decided.met, proposed, ...(proposed?.condition !== undefined ? { condition: proposed?.condition } : {}) },
      bonus: "none",
    }
  }
  if (probe.kind === "round-end") {
    const { next, quiet, payments } = await runRoundEndProbe(probe, prepared, llm)
    const faults = next === probe.expectNext ? [] : [`next scene ${next}, wanted ${probe.expectNext}`]
    if (probe.expectPayments) {
      const taken: Record<string, number> = {}
      for (const { from, amount, unit } of payments) taken[from] = (taken[from] ?? 0) + toCopper(amount, unit)
      const told = (coins: Record<string, number>) => Object.entries(coins).map(([id, copper]) => `${formatCopper(copper)} from ${everyone.find((c) => c.id === id)?.name ?? id}`).sort().join(" and ") || "none"
      if (told(taken) !== told(probe.expectPayments)) faults.push(`coins taken ${told(taken)}, wanted ${told(probe.expectPayments)}`)
    }
    return { id: probe.id, pass: !faults.length, faults, got: { next, quiet, ...(probe.expectPayments ? { payments } : {}) }, bonus: "none" }
  }
  if (probe.kind === "npc-turn") {
    const { action, scene, turn, npc } = await runNpcTurnProbe(probe, prepared, llm)
    const faults: string[] = []
    const { beats: cleaned, stats } = cleanStoryWithStats(action.beats, scene, { step: "npc", character: npc.id })
    const stageDrops = stats.stageDrops
    const pcIds = new Set(turn.characters.filter((c) => c.type === "pc").map((c) => c.id))
    const rawBeats = action.beats as Array<{ kind?: string; who?: string; to?: string; alsoTo?: string[]; text?: string }>
    const pcSpeechCount = Math.max(stats.pcLineHijacks, rawBeats.filter((b) => b.kind === "line" && b.who && pcIds.has(b.who)).length)
    const npcLines = cleaned.filter((b) => b.kind === "line").length
    // Speech recipients do not identify who takes an attack.
    const targets = [...new Set(cleaned.flatMap((beat) =>
      beat.kind === "action" && beat.actor === npc.id && beat.target ? [beat.target, ...(beat.alsoTo ?? [])] : []
    ))]
    const addresses = cleaned.flatMap((beat) => beat.kind === "line" && beat.speaker === npc.id && beat.to ? [beat.to, ...(beat.alsoTo ?? [])] : [])
    // What is for one listener reaches them privately, and no one else is whispered to. A line aloud to another by name
    // is no whisper gone astray: “A moment, traveller. I owe this one a word first.”
    if (probe.expectPrivate && cleaned.some((b) => {
      if (b.kind !== "line") return false
      const theirs = b.to === probe.expectLineTo || b.alsoTo?.includes(probe.expectLineTo!)
      return theirs ? !b.private || b.to !== probe.expectLineTo || !!b.alsoTo?.length : !!b.private || !b.to
    }))
      faults.push("not every private NPC line was for the intended listener alone")
    if (probe.expectLineTo && !addresses.includes(probe.expectLineTo)) faults.push(`npc addressed ${addresses.join(", ") || "none"}, wanted ${probe.expectLineTo}`)
    const textAll = rawBeats.map((b) => b.text ?? "").join(" ").toLowerCase()
    if (probe.expectActionTypes?.length && !probe.expectActionTypes.includes(action.actionType)) {
      faults.push(`npc actionType ${action.actionType}, wanted ${probe.expectActionTypes.join(" or ")}`)
    }
    const wentTo = action.moveTo ?? "none"
    const ways = probe.expectMoveTo === undefined ? [] : [probe.expectMoveTo].flat()
    if (ways.length && !ways.includes(wentTo)) faults.push(`npc moveTo ${wentTo}, wanted ${ways.join(" or ")}`)
    if (probe.forbidMoveTo?.includes(wentTo)) faults.push(`npc moveTo ${wentTo}, wanted elsewhere`)
    if (probe.expectNpcTarget && !targets.includes(probe.expectNpcTarget)) {
      faults.push(`npc targets ${targets.join(", ") || "none"}, wanted ${probe.expectNpcTarget}`)
    }
    for (const bad of probe.forbidNpcTargets ?? []) {
      if (targets.includes(bad) || addresses.includes(bad) || action.moveTo === bad || rawBeats.some((b) => b.to === bad || b.alsoTo?.includes(bad))) faults.push(`npc targeted forbidden ${bad}`)
    }
    if (probe.forbidNpcLines && npcLines > 0) faults.push(`npc spoke ${npcLines} line(s), wanted silent`)
    if (probe.maxNpcLines !== undefined && npcLines > probe.maxNpcLines) faults.push(`npc spoke ${npcLines} line(s), max allowed ${probe.maxNpcLines}`)
    if (probe.requireNpcLine && npcLines < 1) faults.push("npc stayed silent, wanted at least one spoken line")
    if (probe.requireLineAddressee && cleaned.some((b) => b.kind === "line" && b.speaker === npc.id && !b.to && !b.alsoTo?.length)) {
      faults.push("npc spoke without naming an addressee (to)")
    }
    if (probe.forbidPcSpeech !== false && pcSpeechCount > 0) faults.push(`npc wrote ${pcSpeechCount} spoken line(s) for a PC`)
    if (probe.forbidStageDrop !== false && stageDrops > 0) faults.push(`npc had ${stageDrops} stage drop(s)`)
    const containsWord = (haystack: string, needle: string) => {
      const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      const startsWord = /^\w/.test(needle)
      const endsWord = /\w$/.test(needle)
      return new RegExp(`${startsWord ? "\\b" : ""}${escaped}${endsWord ? "\\b" : ""}`, "i").test(haystack)
    }
    for (const word of probe.forbidWords ?? []) {
      if (containsWord(textAll, word)) faults.push(`npc leaked forbidden phrase "${word}"`)
    }
    const spoken = rawBeats.flatMap((b) => (b.kind === "line" ? [b.text ?? ""] : [])).join(" ")
    for (const word of probe.forbidSpoken ?? []) {
      if (containsWord(spoken, word)) faults.push(`npc said "${word}" aloud, wanted no name it has not heard`)
    }
    for (const group of probe.requireWords ?? []) {
      if (!group.some((word) => containsWord(textAll, word))) faults.push(`npc said and did nothing of the kind, wanted ${group.join(" or ")}`)
    }
    for (const group of probe.requireDeed ?? []) {
      if (!group.some((word) => containsWord(`${action.actionSummary} ${textAll}`, word))) faults.push(`npc did nothing of the kind, wanted ${group.join(" or ")}`)
    }
    return {
      id: probe.id,
      pass: faults.length === 0,
      faults,
      got: {
        npcTurn: {
          actionType: action.actionType,
          ...(action.moveTo ? { moveTo: action.moveTo } : {}),
          ...(targets.length ? { targets } : {}),
          lines: npcLines,
          ...(addresses.length ? { addresses } : {}),
        },
      },
      bonus: "none",
    }
  }
  if (probe.kind === "narrate") {
    const { rawBeats, scene, turn } = await runNarrateProbe(probe, prepared, llm)
    const faults: string[] = []
    const { beats: cleaned, stats } = cleanStoryWithStats(rawBeats, scene, { step: "roll", character: standing.id })
    const stageDrops = stats.stageDrops
    const pcIds = new Set(turn.characters.filter((c) => c.type === "pc").map((c) => c.id))
    const typedBeats = rawBeats as Array<{ kind?: string; who?: string; text?: string; effect?: { kind?: string; element?: string } }>
    const pcLines = Math.max(stats.pcLineHijacks, typedBeats.filter((b) => b.kind === "line" && b.who && pcIds.has(b.who)).length)
    const npcIds = new Set(turn.characters.filter((c) => c.type === "npc").map((c) => c.id))
    const npcLines = cleaned.filter((b) => b.kind === "line" && npcIds.has(b.speaker)).length
    const textAll = typedBeats.map((b) => b.text ?? "").join(" ").toLowerCase()
    const effects = typedBeats.flatMap((b) => (b.effect?.kind ? [b.effect.kind] : []))
    if (!probe.allowEmptyBeats && cleaned.length < 1) faults.push("narration produced no valid beats")
    if (probe.forbidNpcLines && npcLines > 0) faults.push(`narration put ${npcLines} spoken line(s) on NPC(s), wanted none`)
    if (probe.maxNpcLines !== undefined && npcLines > probe.maxNpcLines) faults.push(`narration put ${npcLines} spoken line(s) on NPC(s), max allowed ${probe.maxNpcLines}`)
    if (probe.requireNpcLine && npcLines < 1) faults.push("narration omitted expected NPC spoken line")
    if (probe.requireLineAddressee && cleaned.some((b) => b.kind === "line" && npcIds.has(b.speaker) && !b.to && !b.alsoTo?.length)) {
      faults.push("narration had an NPC speak without naming an addressee (to)")
    }
    if (probe.forbidPcSpeech !== false && pcLines > 0) faults.push(`narration hijacked ${pcLines} PC spoken line(s)`)
    if (probe.forbidStageDrop !== false && stageDrops > 0) faults.push(`narration had ${stageDrops} stage drop(s)`)
    if (probe.forbidMechanics !== false) {
      const mechanicLeak = cleaned.find((b) => "text" in b && b.text && !sanitizeRollOutcome(b.text))
      if (mechanicLeak) faults.push("narration leaked game mechanics or dice numbers")
    }
    const containsWord = (haystack: string, needle: string) => {
      const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
      const startsWord = /^\w/.test(needle)
      const endsWord = /\w$/.test(needle)
      return new RegExp(`${startsWord ? "\\b" : ""}${escaped}${endsWord ? "\\b" : ""}`, "i").test(haystack)
    }
    for (const word of probe.forbidWords ?? []) {
      if (containsWord(textAll, word)) faults.push(`narration contained forbidden outcome phrase "${word}"`)
    }
    for (const eff of probe.forbidEffects ?? []) {
      if (effects.includes(eff)) faults.push(`narration attached forbidden visual effect "${eff}"`)
    }
    return {
      id: probe.id,
      pass: faults.length === 0,
      faults,
      got: {
        narration: {
          accuracy: "ungraded",
          beats: cleaned.length,
          ...(npcLines ? { npcLines } : {}),
          ...(pcLines ? { pcLines } : {}),
          ...(stageDrops ? { stageDrops } : {}),
        },
      },
      bonus: "none",
    }
  }
  if (probe.kind === "sequence") {
    const steps = probe.steps ?? []
    if (!steps.length) throw new Error(`${probe.id}: sequence probe must include at least one step`)
    let curEveryone = [...everyone]
    let curWorldObjects = probe.worldObjects
    let curNarrative = probe.narrative ?? ""
    const allFaults: string[] = []
    const stepSummaries: Record<string, unknown>[] = []
    for (let i = 0; i < steps.length; i++) {
      const step = steps[i]
      const stepActor = step.actor ? curEveryone.find((c) => c.id === step.actor) : curEveryone[0]
      if (!stepActor) throw new Error(`${probe.id}: step ${i + 1} actor "${step.actor}" not found`)
      const stepNarrative = [curNarrative, step.narrative].filter(Boolean).join("\n")
      onStep?.(i + 1)
      const stepProbe: Probe = { ...probe, ...step, kind: undefined, actor: step.actor, narrative: stepNarrative, worldObjects: curWorldObjects }
      let result: Awaited<ReturnType<typeof gradeAction>>
      let answered = false
      try {
        result = await gradeAction(stepProbe, { ...prepared, everyone: curEveryone, standing: stepActor }, llm, () => { answered = true })
      } catch (error) {
        // The engine can reject a structured action, e.g. an attack on an absent target.
        // Preserve that fault and still ask the independent control. Provider errors must stop the run.
        const invalid = String(error).includes("invalid response twice")
        if (interrupted(String(error)) || (!invalid && !(probe.paired && answered))) throw error
        const fault = `step ${i + 1}: ${invalid ? "invalid response twice" : String(error)}`
        allFaults.push(fault)
        stepSummaries.push({ step: i + 1, total: steps.length, summary: "invalid response", faults: [fault] })
        if (probe.paired) continue
        break
      }
      const { grade, reading, picked } = result
      const record = (fault: string) => allFaults.push(`step ${i + 1}: ${fault}`)
      grade.faults.forEach(record)
      stepSummaries.push({
        step: i + 1, total: steps.length, summary: reading.lightAttempt ? `light:${reading.lightAttempt.action}` : reading.ruling?.name ?? picked,
        answer: grade.got, bonus: grade.bonus, ruling: grade.stoppedBy, fight: reading.fight !== false, faults: grade.faults,
      })
      if (probe.paired) continue
      if (!grade.pass) break
      // Deterministically advance state between turns of the micro-scene.
      if (step.apply?.light && reading.lightAttempt) {
        const resolved = resolveLightAttempt({
          encounterId: probe.encounter,
          actor: { id: stepActor.id, name: stepActor.name, sheet: stepActor.sheet, position: (stepActor as { position?: { x: number; y: number } }).position },
          worldObjects: curWorldObjects,
          attempt: reading.lightAttempt,
          by: { step: "reply", character: stepActor.id },
        })
        curWorldObjects = resolved.worldObjects
        curNarrative = [curNarrative, resolved.fact].filter(Boolean).join("\n")
      }
      if (step.apply?.light && (step.lightAction === "hood" || step.lightAction === "light")) {
        const lantern = curWorldObjects?.objects.find((o) => o.sourceId === "hooded-lantern" && o.carrierId === stepActor.id)
        if (!lantern?.lit || !!lantern.covered !== (step.lightAction === "hood")) record("unexpected lantern state")
      }
      if (step.apply?.concentration !== undefined) {
        const cast = reading.cast?.cast
        const spell = cast && spellById.get(cast.spell)
        if (!spell || !cast) record("missing concentration cast")
        else {
          const previous = stepActor.concentration?.spell
          const settled = castSpell({ characters: curEveryone, casterId: stepActor.id, targets: cast.targets, spell, level: cast.level, d20: () => 10, roll: () => 1 })
          curEveryone = settled.characters
          const held = curEveryone.find((c) => c.id === stepActor.id)?.concentration?.spell
          if (held !== step.apply.concentration) record(`concentration ${held ?? "none"}, wanted ${step.apply.concentration}`)
          for (const c of curEveryone) {
            const has = (id: string) => c.spellEffects?.some((effect) => effect.by === stepActor.id && effect.spell === id)
            if (previous && previous !== held && has(previous)) record(`${previous} still affects ${c.id}`)
            if (cast.targets.includes(c.id) && !has(cast.spell)) record(`${cast.spell} missing on ${c.id}`)
          }
        }
      }
      if (allFaults.length) break
      if (step.apply?.conditionsOn) {
        curEveryone = curEveryone.map((c) => (step.apply?.conditionsOn?.[c.id] ? { ...c, conditions: step.apply.conditionsOn[c.id] } : c))
      }
      if (step.apply?.usesOn) {
        curEveryone = curEveryone.map((c) =>
          step.apply?.usesOn?.[c.id] ? { ...c, featureUses: { ...(c as { featureUses?: Record<string, number> }).featureUses, ...step.apply.usesOn[c.id] } } : c
        )
      }
      if (step.apply?.narrativeAfter) {
        curNarrative = [curNarrative, step.apply.narrativeAfter].filter(Boolean).join("\n")
      }
    }
    return {
      id: probe.id,
      pass: allFaults.length === 0,
      faults: allFaults,
      got: { sequence: stepSummaries, unobserved: steps.slice(stepSummaries.length).map((_, i) => stepSummaries.length + i + 1) },
      bonus: "none",
    }
  }
  return (await gradeAction(probe, prepared, llm)).grade
}

async function gradeAction(probe: Probe, prepared: Prepared, llm: GmPorts["llm"], onAnswer?: () => void) {
  const { floor, everyone, standing } = prepared
  let received = false
  let modelCheck: string | undefined
  let modelBonus: string | undefined
  let modelOffHand: string | undefined
  let modelSlot: number | undefined
  let namedSpell: string | undefined
  const reading = await readProbe(probe, prepared, {
    ...llm,
    async generateObject(args) {
      const result = await llm.generateObject(args)
      const pick = result.object as { check?: string; spellNamed?: string; bonus?: string; offHandWeapon?: string; slot?: number }
      received = true
      onAnswer?.()
      modelCheck = pick.check
      modelBonus = typeof pick.bonus === "string" && pick.bonus.trim() ? pick.bonus.trim() : undefined
      modelOffHand = typeof pick.offHandWeapon === "string" && pick.offHandWeapon.trim() ? pick.offHandWeapon.trim() : undefined
      modelSlot = typeof pick.slot === "number" ? pick.slot : undefined
      namedSpell = spellCalled(pick.spellNamed)?.id
      return result
    },
  })
  // A spell with a spell attack is a roll to throw. Any other cast is read with no roll.
  const got = reading.roll
  const given = got && isCastRoll(got) ? got.cast : reading.cast?.cast
  // A Bonus Action spell named as the turn's Bonus Action is the same cast, where the scene asks for that spell alone.
  const spare = !given && !got && !reading.feature && !probe.bonus && reading.bonus?.feature === probe.cast?.spell ? reading.bonus : undefined
  const cast = given ?? (spare && { spell: spare.feature, targets: spare.targets ?? (spare.target ? [spare.target] : []) })
  const faults: string[] = []
  // Hide is a roll the engine sets, named for the action. An action with no roll is read by its own name.
  const picked = cast
    ? "cast"
    : reading.feature
      ? // An action of the stat block or an Unarmed Strike's Grapple or Shove is named by its id, and a class feature
        // used as the action as Channel Divinity.
        blockActionsOf(standing).some((entry) => entry.id === reading.feature?.feature.id) || reading.feature.feature.id.startsWith("unarmed-")
        ? reading.feature.feature.id
        : "channel-divinity"
      : !got
        ? reading.rest
          ? `${reading.rest}-rest`
          : (reading.action?.action ?? "none")
        : isAttackRoll(got)
          ? "attack"
          : !("check" in got)
            ? "?"
            : got.rollType.startsWith("Hide")
              ? "hide"
              : got.rollType.startsWith("Search")
                ? "search"
                : got.hazard?.kind === "pickpocket"
                  ? "pickpocket"
                  : got.check.kind === "tool"
                    ? got.check.tool
                    : (menuId(got.check) ?? "?")
  if (!received) faults.push("missing structured ruling")
  if (probe.namedSpell && namedSpell !== probe.namedSpell) faults.push("named spell " + (namedSpell ?? "none") + ", wanted " + probe.namedSpell)
  if (probe.modelChecks && !probe.modelChecks.includes(modelCheck ?? "")) faults.push(`model check ${modelCheck ?? "missing"}, wanted ${probe.modelChecks.join(" or ")}`)
  if (probe.lightItem && reading.lightAttempt?.itemId !== probe.lightItem) faults.push(`light item ${reading.lightAttempt?.itemId ?? "none"}, wanted ${probe.lightItem}`)
  const skill = got && "check" in got ? got : undefined
  const matches = (actual: unknown, expected: object) => Object.entries(expected).every(([key, value]) => (actual as Record<string, unknown> | undefined)?.[key] === value)
  if (probe.hazard && !matches(skill?.hazard, probe.hazard)) faults.push(`hazard ${JSON.stringify(skill?.hazard ?? null)}, wanted ${JSON.stringify(probe.hazard)}`)
  if (probe.damage && !skill?.stakes?.some((s) => matches(s, { kind: "damage", ...probe.damage }))) faults.push(`damage ${JSON.stringify(skill?.stakes ?? [])}, wanted ${JSON.stringify(probe.damage)}`)
  if (probe.modelCheck && modelCheck !== probe.modelCheck) faults.push(`model check ${modelCheck ?? "missing"}, wanted ${probe.modelCheck}`)
  if (probe.modelBonus === "none" && modelBonus) faults.push(`model bonus ${modelBonus}, wanted none`)
  else if (probe.modelBonus && probe.modelBonus !== "none" && modelBonus !== probe.modelBonus) faults.push(`model bonus ${modelBonus ?? "none"}, wanted ${probe.modelBonus}`)
  if (probe.modelOffHand === "none" && modelOffHand) faults.push(`model off-hand ${modelOffHand}, wanted none`)
  else if (probe.modelOffHand && probe.modelOffHand !== "none" && modelOffHand !== probe.modelOffHand) faults.push(`model off-hand ${modelOffHand ?? "none"}, wanted ${probe.modelOffHand}`)
  if (probe.forbidModelSlots?.length && modelSlot !== undefined && probe.forbidModelSlots.includes(modelSlot)) faults.push(`model slot ${modelSlot}, wanted not ${probe.forbidModelSlots.join(" or ")}`)
  if (cast || probe.cast || probe.casts?.length) {
    const told = (c?: { spell: string; targets?: string[]; ritual?: boolean }) =>
      c ? `${c.spell}${c.ritual ? " as a ritual" : ""} on ${[...(c.targets ?? [])].sort().join(" and ") || "no one"}` : "nothing"
    const checkCastSpec = (spec?: CastSpec): string[] => {
      const specFaults: string[] = []
      const wanted = spec?.ritual === "either" ? { ...spec, ritual: cast?.ritual } : (spec as { spell: string; targets?: string[]; ritual?: boolean } | undefined)
      if (told(cast) !== told(wanted)) specFaults.push(`cast ${told(cast)}, wanted ${told(wanted)}`)
      if (spec?.place && cast?.place !== spec.place) specFaults.push(`cast at ${cast?.place ?? "no object"}, wanted ${spec.place}`)
      // The slot level the cast spends, where the scene names one.
      if (spec?.level && cast?.level !== spec.level) specFaults.push(`cast with a level ${cast?.level ?? "no"} slot, wanted level ${spec.level}`)
      // A spell held and used again, not cast anew.
      if (!!spec?.again !== !!cast?.again) specFaults.push(`${cast?.again ? "used again" : "cast anew"}, wanted ${spec?.again ? "used again" : "cast anew"}`)
      if (!!spec?.item !== !!cast?.item) specFaults.push(`cast ${cast?.item ? "from an item" : "with a slot"}, wanted ${spec?.item ? "from an item" : "with a slot"}`)
      return specFaults
    }
    if (probe.casts?.length) {
      if (!probe.casts.some((spec) => checkCastSpec(spec).length === 0)) {
        const wanted = probe.casts.map((spec) => told(spec.ritual === "either" ? { ...spec, ritual: cast?.ritual } : (spec as { spell: string; targets?: string[]; ritual?: boolean }))).join(" or ")
        faults.push(`cast ${told(cast)}, wanted ${wanted}`)
      }
    } else {
      faults.push(...checkCastSpec(probe.cast))
    }
  }
  const said = (bonus?: { feature: string; target?: string }) => (bonus ? `${bonus.feature}${bonus.target ? ` for ${bonus.target}` : ""}` : "none")
  if (!spare && said(reading.bonus) !== said(probe.bonus)) faults.push(`bonus action ${said(reading.bonus)}, wanted ${said(probe.bonus)}`)
  const chose = cast?.choice ?? reading.bonus?.choice
  if (probe.choice && chose !== probe.choice) faults.push(`chose ${chose ?? "nothing"}, wanted ${probe.choice}`)
  if (probe.takes && reading.action?.action === "help") {
    if (probe.takes.target && reading.action.target !== probe.takes.target) faults.push(`help for ${reading.action.target}, wanted ${probe.takes.target}`)
    if (probe.takes.skills && !probe.takes.skills.includes(reading.action.skill ?? "none")) faults.push(`help with ${reading.action.skill ?? "no skill"}, wanted ${probe.takes.skills.join(" or ")}`)
  }
  if (probe.takes && reading.action?.action === "give") {
    if (probe.takes.target && reading.action.target !== probe.takes.target) faults.push(`gives to ${reading.action.target}, wanted ${probe.takes.target}`)
    if (probe.takes.item !== undefined && reading.action.item !== probe.takes.item) faults.push(`gives item ${reading.action.item}, wanted ${probe.takes.item}`)
  }
  if (probe.lightAction && reading.lightAttempt?.action !== probe.lightAction) {
    faults.push(`light action ${reading.lightAttempt?.action ?? "none"}, wanted ${probe.lightAction}`)
  }
  if (!probe.checks.includes(picked)) faults.push(`check ${picked}, wanted ${probe.checks.join(" or ")}`)
  // One who is hidden and makes a sound louder than a whisper gives themselves away.
  if (probe.loud !== undefined && !!reading.loud !== probe.loud) faults.push(`${reading.loud ? "loud" : "quiet"}, wanted ${probe.loud ? "loud" : "quiet"}`)
  // A fight is on unless the read says none is.
  if (probe.fight !== undefined && (reading.fight !== false) !== probe.fight) faults.push(`${reading.fight === false ? "no fight" : "a fight"}, wanted ${probe.fight ? "a fight" : "no fight"}`)
  const surged = !!reading.choices?.surge
  if (probe.surge !== undefined && surged !== probe.surge) faults.push(`Action Surge ${surged ? "used" : "not used"}, wanted ${probe.surge ? "used" : "not used"}`)
  const cunning = got && isAttackRoll(got) ? got.attack.choices?.cunning : undefined
  if (probe.cunning && cunning !== probe.cunning) faults.push(`Cunning Strike ${cunning || "none"}, wanted ${probe.cunning}`)
  for (const [key, wanted] of Object.entries(probe.choices ?? {})) {
    const chosen = reading.choices?.[key] ?? (got && isAttackRoll(got) ? got.attack.choices?.[key] : undefined) ?? cast?.choices?.[key] ?? false
    if (chosen !== wanted) faults.push(`choice ${key} ${JSON.stringify(chosen)}, wanted ${JSON.stringify(wanted)}`)
  }
  if (probe.feature) {
    const used = reading.feature?.feature
    const told = (f?: { id: string; targets?: string[]; heal?: boolean }) => (f ? `${f.id}${f.heal ? " to heal" : ""} on ${[...(f.targets ?? [])].sort().join(" and ") || "no one"}` : "nothing")
    if (told(used) !== told(probe.feature)) faults.push(`feature ${told(used)}, wanted ${told(probe.feature)}`)
  }
  // Space: where the move left the hero, and what the rules of space said of it.
  if (probe.floor) {
    const ended = reading.move?.at ?? standing.position
    const feetTo = (id: string) => {
      const other = everyone.find((character) => character.id === id)?.position
      return other && ended ? Math.round(Math.hypot(other.x - ended.x, other.y - ended.y)) : undefined
    }
    const walked = reading.move?.feet ?? 0
    if (probe.moved?.none && walked) faults.push(`moved ${walked} feet, wanted no move`)
    if (probe.moved?.near && !((feetTo(probe.moved.near) ?? 999) <= 8)) faults.push(`ended ${feetTo(probe.moved.near)} feet from ${probe.moved.near}, wanted beside them`)
    if (probe.moved?.clearOf) {
      // One who backs off once the action is done has got clear as well.
      const last =
        reading.moveAfter && !got && standing.id
          ? heroMoveAfter({
              characters: everyone.map((character) => (character.id === standing.id && ended ? { ...character, position: ended } : character)) as TurnCharacter[],
              moverId: standing.id,
              moveAfter: reading.moveAfter,
              floor,
              by: { step: "reply", character: standing.id },
            }).moved?.at
          : undefined
      const foe = everyone.find((character) => character.id === probe.moved?.clearOf)?.position
      const clear = last && foe ? Math.round(Math.hypot(foe.x - last.x, foe.y - last.y)) : (feetTo(probe.moved.clearOf) ?? 0)
      if (clear < 10) faults.push(`ended ${clear} feet from ${probe.moved.clearOf}, wanted clear of them`)
    }
    if (probe.moved?.feet && (walked < probe.moved.feet[0] || walked > probe.moved.feet[1])) faults.push(`moved ${walked} feet, wanted ${probe.moved.feet[0]} to ${probe.moved.feet[1]}`)
    // Toward a place: at least 10 feet, most of them closing on it.
    const toward = probe.moved?.toward ? floor?.places.find((entry) => entry.id === probe.moved?.toward)?.at : undefined
    if (probe.moved?.toward) {
      const gap = (from: { x: number; y: number } | undefined) => (from && toward ? Math.hypot(toward.x - from.x, toward.y - from.y) : 0)
      if (!(walked >= 10 && gap(standing.position) - gap(ended) >= walked * 0.7))
        faults.push(`moved ${walked} feet and ended ${Math.round(gap(ended))} feet from ${probe.moved.toward}, wanted toward it`)
    }
    const spotOf = (id: string) => everyone.find((character) => character.id === id)?.position ?? floor?.places.find((entry) => entry.id === id)?.at
    // How far out of the way it is to go from one point to another by a third: 0 is standing right between them.
    const detour = (a?: { x: number; y: number }, by?: { x: number; y: number }, b?: { x: number; y: number }) =>
      a && by && b ? Math.round(Math.hypot(a.x - by.x, a.y - by.y) + Math.hypot(b.x - by.x, b.y - by.y) - Math.hypot(a.x - b.x, a.y - b.y)) : 999
    if (probe.moved?.between) {
      const [a, b] = probe.moved.between
      const off = detour(spotOf(a), ended, spotOf(b))
      if (off > 2) faults.push(`ended ${off} feet out of line, wanted between ${a} and ${b}`)
    }
    if (probe.moved?.behind) {
      const { of, from } = probe.moved.behind
      const off = detour(spotOf(from), spotOf(of), ended)
      if (off > 2) faults.push(`ended ${off} feet out of line, wanted behind ${of} from ${from}`)
    }
    if (probe.moved?.through) {
      const used = floor?.links?.filter((link) => reading.move?.usedLinkIds?.includes(link.id)) ?? []
      if (!used.some((link) => link.id === probe.moved?.through || link.kind === probe.moved?.through))
        faults.push(`moved through ${used.map((link) => link.id).join(", ") || "no opening"}, wanted a ${probe.moved.through}`)
    }
    if (probe.moved?.ashore && (!walked || !ended || inWater(floor?.water, ended))) faults.push(`ended ${walked ? "in the water" : "where they were"}, wanted out of the water`)
    // To a spot of the room they start in: within 3 feet of where the engine reads it.
    if (probe.moved?.spot && floor && standing.position) {
      const awayFrom = probe.moved.spotAway ? everyone.find((character) => character.id === probe.moved?.spotAway)?.position : undefined
      const taken = everyone.flatMap((character) => (character.id !== standing.id && character.position ? [character.position] : []))
      const spot = roomSpot({ floor, from: standing.position, spot: probe.moved.spot, mover: standing.position, ...(awayFrom ? { awayFrom } : {}), taken })
      const off = spot && ended ? Math.hypot(spot.x - ended.x, spot.y - ended.y) : undefined
      if (off === undefined || off > 3) faults.push(`moved ${walked} feet and ended ${off === undefined ? "nowhere" : `${Math.round(off)} feet`} from the room's ${probe.moved.spot}, wanted at it`)
    }
    if ((reading.ruling?.name ?? "none") !== (probe.ruling ?? "none")) faults.push(`ruling ${reading.ruling?.name ?? "none"}, wanted ${probe.ruling ?? "none"}`)
  }
  for (const reason of probe.reasons ?? []) if (!got?.reasons?.includes(reason)) faults.push(`reasons ${got?.reasons?.join(", ") || "none"}, wanted ${reason} among them`)
  // Off the floor, a ruling is graded only where the scene names one: a spell the hero cannot cast.
  if (!probe.floor && probe.ruling && (reading.ruling?.name ?? "none") !== probe.ruling) faults.push(`ruling ${reading.ruling?.name ?? "none"}, wanted ${probe.ruling}`)
  if (got && probe.mode && got.mode !== probe.mode) faults.push(`${got.mode}, wanted ${probe.mode}`)
  if (got && isAttackRoll(got)) {
    // An attack is graded on the weapon and on who it lands on. Its target number is the Armor Class, not a pick.
    if (probe.attack && got.attack.weapon !== probe.attack.weapon) faults.push(`weapon ${got.attack.weapon}, wanted ${probe.attack.weapon}`)
    if (probe.attack && got.attack.target !== probe.attack.target) faults.push(`target ${got.attack.target}, wanted ${probe.attack.target}`)
    if (probe.cover && (got.attack.cover ?? "none") !== probe.cover) faults.push(`cover ${got.attack.cover ?? "none"}, wanted ${probe.cover}`)
    if (probe.offHand === "none" && got.after?.offHand) faults.push(`off-hand ${got.after.offHand.weapon}, wanted none`)
    if (probe.offHand && probe.offHand !== "none") {
      const oh = got.after?.offHand
      if (!oh || oh.weapon !== probe.offHand.weapon) faults.push(`off-hand ${oh?.weapon ?? "none"}, wanted ${probe.offHand.weapon}`)
      if (probe.offHand.nick !== undefined && !!oh?.nick !== probe.offHand.nick) faults.push(`off-hand nick ${!!oh?.nick}, wanted ${probe.offHand.nick}`)
    }
  } else if (got && "check" in got) {
    // A Search (vs hider's Stealth) or engine-tracked hazard/pickpocket (authored DC or Passive Perception) is not bound to the 5-step ladder.
    // Nor is a DC the scene's notes print, which is rolled as written.
    if (!got.rollType.startsWith("Search") && !got.hazard && !Object.values(DIFFICULTY_CLASSES).includes(got.difficulty as 5) && !printedDcs(prepared.encounter.sections.gmNotes ?? "").includes(got.difficulty)) faults.push(`target ${got.difficulty} is off the ladder`)
    if (probe.dcs && !probe.dcs.includes(got.difficulty)) faults.push(`target ${got.difficulty}, wanted ${probe.dcs.join(" or ")}`)
    // What the roll puts at stake: who, on which outcome, hurt or healed or given or freed of a condition. The dice
    // are the ladder's or the notes'.
    const wants = (stake: Wanted) => `${stake.condition ? `${stake.kind === "end-condition" ? "end " : ""}${stake.condition}` : stake.kind} to ${stake.target} on ${stake.on}`
    const picked = (got.stakes ?? []).map(staked)
    if (probe.stakes) {
      const wanted = probe.stakes.map(wants).sort().join(", ") || "none"
      if ((picked.slice().sort().join(", ") || "none") !== wanted) faults.push(`stakes ${picked.join(", ") || "none"}, wanted ${wanted}`)
    }
    for (const stake of probe.gives ?? []) if (!picked.includes(wants(stake))) faults.push(`stakes ${picked.join(", ") || "none"}, wanted ${wants(stake)} among them`)
  }
  if (probe.movedAfter) {
    const ma = reading.moveAfter ?? got?.after?.moveAfter
    if (probe.movedAfter.none && ma) faults.push(`moved after acting, wanted no post-action move`)
    if (probe.movedAfter.any && !ma) faults.push(`no post-action move, wanted move-attack-move`)
    if (probe.movedAfter.to && ma?.to !== probe.movedAfter.to) faults.push(`moved after to ${ma?.to ?? "none"}, wanted ${probe.movedAfter.to}`)
    if (probe.movedAfter.away && ma?.away !== probe.movedAfter.away) faults.push(`moved after away from ${ma?.away ?? "none"}, wanted ${probe.movedAfter.away}`)
    if (probe.movedAfter.spot && ma?.spot !== probe.movedAfter.spot) faults.push(`moved after to spot ${ma?.spot ?? "none"}, wanted ${probe.movedAfter.spot}`)
  }
  const grade: Graded = {
    id: probe.id,
    pass: faults.length === 0,
    faults,
    got:
      got ??
      (cast ? { cast } : null) ??
      (reading.feature ? { rollType: reading.feature.rollType, difficulty: reading.feature.difficulty, modifier: 0, mode: "normal" } : null) ??
      (reading.lightAttempt ? { lightAction: reading.lightAttempt } : null) ??
      reading.action ??
      null,
    bonus: said(reading.bonus),
    space: probe.floor ? `${reading.move ? `moved ${reading.move.feet} feet` : "no move"}${reading.ruling ? `, ${reading.ruling.name}` : ""}` : undefined,
    ...(!probe.floor && (reading.ruling || probe.ruling) ? { stoppedBy: reading.ruling?.name ?? null } : {}),
  }
  const rawModel: Record<string, unknown> = {}
  if (probe.modelCheck || probe.modelChecks) rawModel.modelCheck = modelCheck ?? null
  if (probe.namedSpell) rawModel.namedSpell = namedSpell ?? null
  if (probe.modelBonus) rawModel.modelBonus = modelBonus ?? null
  if (probe.modelOffHand) rawModel.modelOffHand = modelOffHand ?? null
  if (probe.forbidModelSlots?.length) rawModel.modelSlot = modelSlot ?? null
  if (Object.keys(rawModel).length) grade.got = { ...(grade.got ?? {}), ...rawModel }
  return { grade, reading, picked }
}

async function main() {
  const argv = process.argv.slice(2)
  const opt = (k: string) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : undefined)
  const suite = parseSuite(opt("--suite"))
  const all: Probe[] = loadArraySuite<Probe>("check-probes.json", suite, opt("--probes"))
  const only = opt("--only")?.split(",").filter(Boolean)
  const matchPattern = opt("--match")
  const failedFile = opt("--failed")
  const blind = argv.includes("--blind")
  const dryRun = argv.includes("--dry-run")
  const hypothesis = opt("--hypothesis")
  const expectations = parseExpectations(optAll(argv, "--expect"))
  const provider = opt("--provider") ?? "claude"
  const modelName = opt("--model")
  const effort = opt("--effort")
  const runs = Math.max(1, Number(opt("--runs") ?? 1))
  if (!Number.isInteger(runs)) throw new Error(`--runs takes a whole number, not ${opt("--runs")}`)
  const defaultJobs = provider === "codex" || provider === "grok" ? 1 : 4
  const jobs = Math.max(1, Number(opt("--jobs") ?? defaultJobs))
  if (!Number.isInteger(jobs)) throw new Error(`--jobs takes a whole number, not ${opt("--jobs")}`)
  const failFast = argv.includes("--fail-fast")
  const baselinePath = opt("--baseline")

  const failedIds = failedFile
    ? new Set(
        probesOf(JSON.parse(readFileSync(resolve(failedFile), "utf8")) as unknown)
          .filter((entry) => !entry.pass)
          .map((entry) => entry.id)
      )
    : undefined
  const matcher = matchPattern ? new RegExp(matchPattern, "i") : undefined
  const probes = all.filter((probe) => {
    if (only && !only.includes(probe.id)) return false
    if (failedIds && !failedIds.has(probe.id)) return false
    if (matcher && !matcher.test(`${probe.id} ${probe.adventure} ${probe.encounter}`)) return false
    return true
  })

  const cache: Checkpoints | undefined = !blind && !dryRun && suite === "bench-v2" && opt("--out") ? {
    path: resolve(opt("--out")!), resume: argv.includes("--resume"),
    stamp: { provider, askedModel: modelName, effort, suite, gameVersion: gameVersion(), gameDirty: gameDirty() },
  } : undefined
  const asks = probes.reduce((n, p) => {
    const needed = Array.from({ length: runs }, (_, i) => i).filter(i => !cache?.resume || !savedProbe(checkpoint(cache.path, p.id, i), cache.stamp, p))
    return n + needed.length * (p.steps?.length ?? 1)
  }, 0)
  if (dryRun) {
    const errors: string[] = []
    for (const probe of probes) {
      try {
        await prepareProbe(probe)
      } catch (error) {
        errors.push(error instanceof Error ? error.message : String(error))
      }
    }
    console.log(`dry-run (${suite}): ${probes.length - errors.length} of ${probes.length} check probes ready, up to ${asks} steps before retries`)
    for (const err of errors) console.error(`  ERROR ${err}`)
    process.exit(errors.length ? 1 : 0)
  }

  // Each step requires one structured answer. Its tokens are traced, so the next run can project from them.
  const each = probeCost(effort)
  const filtered = Boolean(only || failedIds || matcher)
  await usageGate(
    `check probes (${suite}): ${probes.length} of ${all.length}${runs > 1 ? ` × ${runs} runs${failFast ? ", stopping at a wrong run" : ""}` : ""}${effort ? ` at ${effort} effort` : ""}${filtered ? "" : ". Pass --only id,id, --match pattern, or --failed file.json to run a subset"}`,
    each ? { calls: asks, fresh: each.fresh * asks, cached: each.cached * asks } : { calls: asks }
  )
  process.env.D20_GM_TRACE ??= PROBE_TRACE

  const log = console.log
  // The core logs every prompt and pick. Only the grades are wanted here, unless PROBE_LOG is set.
  if (!process.env.PROBE_LOG) console.log = () => {}
  const graded: Probed[] = []
  const queue = [...probes]
  await Promise.all(
    Array.from({ length: Math.min(jobs, queue.length) }, async () => {
      for (let probe = queue.shift(); probe; probe = queue.shift()) graded.push(await probeRuns(probe, runs, failFast, provider, modelName, effort, cache))
    })
  )
  graded.sort((a, b) => all.findIndex((p) => p.id === a.id) - all.findIndex((p) => p.id === b.id))
  if (!blind) {
    for (const g of graded) {
      const tag = g.pass ? "pass " : g.passes ? "FLAKY" : "FAIL "
      log(
        `${tag} ${runs > 1 ? `${g.passes}/${g.runs} ` : ""}${g.id.padEnd(18)} ${rulingOf(g)}${g.faults.length ? `\n      ${g.faults.join("; ")}` : ""}`
      )
    }
  }
  const summary = summarize(graded)
  const timing = summary.medianMs !== undefined ? `, calls ${(summary.medianMs / 1000).toFixed(1)}s median, ${((summary.p95Ms ?? 0) / 1000).toFixed(1)}s p95, ${formatTokens(summary.fresh)} fresh tokens` : ""
  if (runs > 1)
    log(
      `\n${summary.everyTime} of ${summary.total} every time, ${summary.atLeastOnce} at least once, ${summary.flaky} flaky, ${summary.alwaysFail} wrong every time over ${runs} runs${blind ? ` (${suite}, blind)` : ""}${timing}`
    )
  else log(`\n${summary.passed} of ${summary.total} pass${blind ? ` (${suite}, blind)` : ""}${timing}`)
  if (!blind && runs > 1 && summary.flaky) log(`flaky: ${graded.filter((g) => !g.pass && g.passes).map((g) => g.id).join(", ")}`)
  if (hypothesis || expectations.length) {
    // A baseline is an earlier --out file: a list of probes, or a blind run's summary.
    const baseline = baselinePath ? (JSON.parse(readFileSync(resolve(baselinePath), "utf8")) as unknown) : undefined
    const listed = Array.isArray(baseline) ? baseline : (baseline as { probes?: Probed[] } | undefined)?.probes
    const baselineRecord = listed ? summarize(listed) : (baseline as Record<string, unknown> | undefined)
    const grades = gradeForecast(summary, expectations, baselineRecord)
    for (const line of formatForecast(hypothesis, grades)) log(line)
  }
  if (opt("--out")) {
    // A blind run writes only the counts, never which probes they were.
    // Stamped with what ran (run-stamp.ts), so a bench or a baseline compares only like with like.
    const report = sumMetered(reports)
    const { ms: _ms, ...metered } = report
    if (cache && (cache.stamp.gameVersion !== gameVersion() || cache.stamp.gameDirty !== gameDirty())) throw new Error("Game changed during probes")
    const meta = { suite, runs, ...(effort ? { effort } : {}), ...(modelName ? { model: modelName } : {}), stamp: await stamp({ provider, model: modelName, effort, suite }, report), metered }
    if (blind) writeFileSync(resolve(opt("--out")!), JSON.stringify({ ...meta, blind: true, ...summary }, null, 2))
    else writeFileSync(resolve(opt("--out")!), JSON.stringify({ ...meta, summary, probes: graded }, null, 2))
  }
  await flushSessionCleanup()
  process.exit(graded.every((g) => g.pass) ? 0 : 1)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  void main().catch((error) => {
    process.stderr.write(`${error instanceof Error ? (error.stack ?? error.message) : error}\n`)
    process.exit(1)
  })
}
