import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import type { GmPorts } from "@d20/gm-core"
import { createExitCheck } from "@d20/gm-core/services/exit-check-service"
import { createRollRequirementService } from "@d20/gm-core/services/roll-requirement-service"
import { DIFFICULTY_CLASSES } from "@d20/gm-core/sheet/check"
import type { ConditionEntry } from "@d20/gm-core/sheet/condition-entry"
import { placeCharacters } from "@d20/gm-core/sheet/placement"
import { type RoomSpot, roomSpot } from "@d20/gm-core/sheet/room"
import type { Sheet } from "@d20/gm-core/sheet/sheet"
import { type HazardRuntimeState, normalizeHazardState } from "@d20/gm-core/sheet/hazards-state"
import type { WorldObjectsState } from "@d20/gm-core/sheet/world-objects"
import type { Side } from "@d20/gm-core/sheet/sides"
import type { Lighting } from "@d20/gm-core/sheet/sight"
import type { Stake } from "@d20/gm-core/sheet/stakes"
import { blockActionsOf } from "@d20/gm-core/sheet/stat-block-actions"
import type { SpellEffect } from "@d20/gm-core/sheet/turn-effect"
import { authoredText } from "@d20/gm-core/story/authored"
import type { StoryBeat } from "@d20/gm-core/story/beats"
import { storyNames } from "@d20/gm-core/story/render"
import { introTurn } from "@d20/gm-core/story/turn"
import type { NpcAttitude } from "@d20/gm-core/story/world-state"
import type { TurnCharacter } from "@d20/gm-core/types/adventure"
import type { Character } from "@d20/gm-core/types/character"
import { isAttackRoll, isCastRoll } from "@d20/gm-core/validations/roll-requirement-schema"
import { encounterFloor } from "../runtime/floor"
import { type CallMeter, localLlm, schemaLlm } from "../runtime/llm"
import { flushSessionCleanup } from "../runtime/sessions.mjs"
import { loadProbeHero } from "./bench/heroes"
import { formatForecast, gradeForecast, optAll, parseExpectations } from "./eval-forecast"
import { summarize } from "./eval-reliability"
import { loadArraySuite, parseSuite } from "./eval-suites"
import { rulingOf, staked } from "./probe-ruling"
import { meter, stamp } from "./run-stamp"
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

type CastSpec = { spell: string; targets?: string[]; ritual?: boolean | "either"; level?: number; again?: true; item?: true }
type ProbeBeat = { who?: string; kind: "narration" | "action" | "line"; text: string; to?: string; private?: true }
type Probe = {
  id: string
  /** Optional probe kind: default reads a single action (`roll-requirement-service`); `"exit"` checks `exit-check-service`. */
  kind?: "exit"
  adventure: string
  encounter: string
  hero: string
  narrative?: string
  action: string
  checks: string[]
  /** Round-so-far beats appended after the encounter intro for `kind: "exit"` probes. */
  beats?: ProbeBeat[]
  /** Expected `met` verdict for `kind: "exit"` probes. */
  expectExit?: boolean
  /** Optional 1-based exit condition number expected when `expectExit` is true. */
  expectCondition?: number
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
  // Those in the scene who are dead, by character id: a hero who fell this round, for a spell that raises the dead.
  deadOn?: string[]
  // Space: everyone stands where the encounter's floor stages them, and `at` moves some of them, in feet.
  floor?: true
  at?: Record<string, [number, number]>
  // Where the move should leave the hero: nowhere new, within 5 feet of someone, at least so far from someone, having
  // walked between so many feet, toward one of the floor's places, by its id, or to a spot of the room they start in,
  // as far as it goes from someone (`spotAway`).
  moved?: { none?: true; near?: string; clearOf?: string; feet?: [number, number]; toward?: string; spot?: RoomSpot; spotAway?: string }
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
// `replies` is each reply the model sent, as JSON where it parses: one, or two where the first failed the schema.
type Graded = { id: string; pass: boolean; faults: string[]; got: unknown; bonus?: string; space?: string; stoppedBy?: string | null; replies?: unknown[]; error?: true }
// One run of a probe, with what its calls took.
type Run = Graded & { calls: number; ms: number[]; fresh: number; cached: number }
// A probe over all its runs. `pass` is every run passing, so --failed reruns flaky probes as well as failing ones.
// Each run keeps its own ruling, in words (`ruling`) and as read (`got`), so a flaky probe shows what its wrong run
// ruled and what its right runs did. The probe's own `got` is the first wrong run's, for the line the run prints.
type Probed = Graded & {
  passes: number
  runs: number
  each: { pass: boolean; faults: string[]; ruling: string; got: unknown; bonus?: string; space?: string; stoppedBy?: string | null; replies?: unknown[]; ms: number[]; fresh: number; cached: number }[]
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
  const floor = probe.floor ? await encounterFloor(probe.encounter) : undefined
  if (probe.floor && !floor) throw new Error(`${probe.id}: ${probe.encounter} has no floor plan`)
  const stand = <T extends { id: string; name: string }>(characters: T[]): T[] =>
    (floor ? placeCharacters(characters, floor) : characters).map((character) =>
      probe.at?.[character.id] ? { ...character, position: { x: probe.at[character.id][0], y: probe.at[character.id][1] } } : character
    )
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
  ])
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

// Every call of the whole run, for its stamp: the model and effort the CLI reports, tokens and first-try schema passes.
const runMeter = meter()

async function run(probe: Probe, provider: string, modelName?: string, effort?: string): Promise<Run> {
  const meter = { calls: 0, ms: [] as number[], fresh: 0, cached: 0 }
  const graded = await runOnce(probe, provider, modelName, effort, (call) => {
    runMeter.onCall(call)
    const { ms, usage } = call
    meter.calls++
    meter.ms.push(ms)
    meter.fresh += (usage?.input_tokens ?? 0) + (usage?.cache_creation_input_tokens ?? 0) + (usage?.output_tokens ?? 0)
    meter.cached += usage?.cache_read_input_tokens ?? 0
  })
  return { ...graded, ...meter }
}

// A probe asked k times, stopping at the first wrong run where only "every time" is wanted.
async function probeRuns(probe: Probe, runs: number, failFast: boolean, provider: string, modelName?: string, effort?: string): Promise<Probed> {
  const done: Run[] = []
  for (let i = 0; i < runs; i++) {
    const one = await run(probe, provider, modelName, effort)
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
    each: done.map((r) => ({ pass: r.pass, faults: r.faults, ruling: rulingOf(r), got: r.got, bonus: r.bonus, space: r.space, ...(r.stoppedBy !== undefined ? { stoppedBy: r.stoppedBy } : {}), replies: r.replies, ms: r.ms, fresh: r.fresh, cached: r.cached })),
  }
}

// The probe's action read by the GM core, as play reads it, on whatever model `llm` asks.
async function readProbe(probe: Probe, { hero, encounter, floor, everyone, standing }: Awaited<ReturnType<typeof prepareProbe>>, llm: GmPorts["llm"]) {
  const { readAction } = createRollRequirementService({ llm } as GmPorts)
  return readAction(probe.action, standing, {
    floor,
    encounterIntro: probe.actor ? authoredText(encounter.sections.intro ?? "", storyNames(everyone), probe.actor) : authoredText(encounter.sections.intro ?? "", storyNames([hero])),
    encounterInstructions: encounter.sections.gmNotes ?? "",
    narrativeContext: probe.narrative ?? "",
    // The hero and the encounter's NPCs, so an attack has someone to land on.
    present: everyone,
    encounterId: probe.encounter,
    encounter,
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
  const added: StoryBeat[] = (probe.beats ?? []).map((b) => {
    const by = { step: b.who && npcs.has(b.who) ? ("npc" as const) : ("reply" as const), ...(b.who ? { character: b.who } : {}) }
    if (b.kind === "line") return { kind: "line", by, speaker: b.who ?? probe.hero, text: b.text, ...(b.to ? { to: b.to } : {}), ...(b.private ? { private: true as const } : {}) }
    if (b.kind === "action") return { kind: "action", by, actor: b.who ?? probe.hero, text: b.text, ...(b.to ? { target: b.to } : {}), ...(b.private ? { private: true as const } : {}) }
    return { kind: "narration", by, text: b.text }
  })
  const characters: TurnCharacter[] = everyone.map((c) => ({ ...c, initiative: 10, hitPoints: c.hitPoints ?? 10, healthPercent: 100, hasReplied: true }))
  return { encounterId: probe.encounter, story: [...intro, ...added], characters }
}

// Runs `createExitCheck` against the GM LLM (with no fast decider) and captures its `{ met, condition }` decision.
async function checkExitProbe(probe: Probe, prepared: Awaited<ReturnType<typeof prepareProbe>>, llm: GmPorts["llm"]): Promise<{ met: boolean; condition?: number }> {
  let decided: { met: boolean; condition?: number } | undefined
  let failed: unknown
  const spyLlm: GmPorts["llm"] = {
    ...llm,
    async generateObject(args) {
      try {
        const res = await llm.generateObject(args)
        decided = res.object as { met: boolean; condition?: number }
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
      loadWikiRuntime: async () => prepared.pack as unknown as Awaited<ReturnType<GmPorts["content"]["loadWikiRuntime"]>>,
    },
  } as unknown as GmPorts)
  const met = await exitMet({ settingId: prepared.pack.artifacts.manifest.settingId, planId: probe.adventure, turn: exitTurnOf(probe, prepared) })
  if (failed) throw failed
  return decided ?? { met }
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
    else await readProbe(probe, prepared, llm)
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

async function runOnce(probe: Probe, provider: string, modelName: string | undefined, effort: string | undefined, onCall: CallMeter): Promise<Graded> {
  const prepared = await prepareProbe(probe)
  const { floor, everyone, standing } = prepared
  const scratch = mkdtempSync(join(tmpdir(), "check-probe-"))
  const replies: unknown[] = []
  const model = localLlm(provider, scratch, undefined, true, modelName, false, { effort, onCall, onSchema: runMeter.onSchema, onReply: (text) => replies.push(replyOf(text)) })
  try {
    if (probe.kind === "exit") {
      const decided = await checkExitProbe(probe, prepared, model.llm)
      const faults: string[] = []
      if (decided.met !== probe.expectExit) faults.push(`exit ${decided.met ? "met" : "not met"}, wanted ${probe.expectExit ? "met" : "not met"}`)
      if (probe.expectExit && probe.expectCondition !== undefined && decided.condition !== probe.expectCondition) {
        faults.push(`condition ${decided.condition ?? "none"}, wanted ${probe.expectCondition}`)
      }
      return {
        id: probe.id,
        pass: faults.length === 0,
        faults,
        got: { exitMet: decided.met, ...(decided.condition !== undefined ? { condition: decided.condition } : {}) },
        bonus: "none",
        replies,
      }
    }
    const reading = await readProbe(probe, prepared, model.llm)
    // A spell with a spell attack is a roll to throw. Any other cast is read with no roll.
    const got = reading.roll
    const cast = got && isCastRoll(got) ? got.cast : reading.cast?.cast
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
    if (cast || probe.cast || probe.casts?.length) {
      const told = (c?: { spell: string; targets?: string[]; ritual?: boolean }) =>
        c ? `${c.spell}${c.ritual ? " as a ritual" : ""} on ${[...(c.targets ?? [])].sort().join(" and ") || "no one"}` : "nothing"
      const checkCastSpec = (spec?: CastSpec): string[] => {
        const specFaults: string[] = []
        const wanted = spec?.ritual === "either" ? { ...spec, ritual: cast?.ritual } : (spec as { spell: string; targets?: string[]; ritual?: boolean } | undefined)
        if (told(cast) !== told(wanted)) specFaults.push(`cast ${told(cast)}, wanted ${told(wanted)}`)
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
    if (said(reading.bonus) !== said(probe.bonus)) faults.push(`bonus action ${said(reading.bonus)}, wanted ${said(probe.bonus)}`)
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
      if (probe.moved?.clearOf && !((feetTo(probe.moved.clearOf) ?? 0) >= 10)) faults.push(`ended ${feetTo(probe.moved.clearOf)} feet from ${probe.moved.clearOf}, wanted clear of them`)
      if (probe.moved?.feet && (walked < probe.moved.feet[0] || walked > probe.moved.feet[1])) faults.push(`moved ${walked} feet, wanted ${probe.moved.feet[0]} to ${probe.moved.feet[1]}`)
      // Toward a place: at least 10 feet, most of them closing on it.
      const toward = probe.moved?.toward ? floor?.places.find((entry) => entry.id === probe.moved?.toward)?.at : undefined
      if (probe.moved?.toward) {
        const gap = (from: { x: number; y: number } | undefined) => (from && toward ? Math.hypot(toward.x - from.x, toward.y - from.y) : 0)
        if (!(walked >= 10 && gap(standing.position) - gap(ended) >= walked * 0.7))
          faults.push(`moved ${walked} feet and ended ${Math.round(gap(ended))} feet from ${probe.moved.toward}, wanted toward it`)
      }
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
      if (!got.rollType.startsWith("Search") && !got.hazard && !Object.values(DIFFICULTY_CLASSES).includes(got.difficulty as 5)) faults.push(`target ${got.difficulty} is off the ladder`)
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
    return {
      id: probe.id,
      pass: faults.length === 0,
      faults,
      got:
        got ??
        (cast ? { cast } : null) ??
        (reading.feature ? { rollType: reading.feature.rollType, difficulty: reading.feature.difficulty, modifier: 0, mode: "normal" } : null) ??
        reading.action ??
        null,
      bonus: said(reading.bonus),
      replies,
      space: probe.floor ? `${reading.move ? `moved ${reading.move.feet} feet` : "no move"}${reading.ruling ? `, ${reading.ruling.name}` : ""}` : undefined,
      ...(!probe.floor && (reading.ruling || probe.ruling) ? { stoppedBy: reading.ruling?.name ?? null } : {}),
    }
  } catch (error) {
    return { id: probe.id, pass: false, faults: [String(error)], got: null, ...(replies.length ? { replies } : {}), error: true }
  } finally {
    model.close()
    rmSync(scratch, { recursive: true, force: true })
  }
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

  if (dryRun) {
    const errors: string[] = []
    for (const probe of probes) {
      try {
        await prepareProbe(probe)
      } catch (error) {
        errors.push(error instanceof Error ? error.message : String(error))
      }
    }
    console.log(`dry-run (${suite}): ${probes.length - errors.length} of ${probes.length} check probes ready`)
    for (const err of errors) console.error(`  ERROR ${err}`)
    process.exit(errors.length ? 1 : 0)
  }

  // Each run of a probe is about one call. Its tokens are traced, so the next run can project from them.
  const each = probeCost(effort)
  const filtered = Boolean(only || failedIds || matcher)
  const asks = probes.length * runs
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
    Array.from({ length: 4 }, async () => {
      for (let probe = queue.shift(); probe; probe = queue.shift()) graded.push(await probeRuns(probe, runs, failFast, provider, modelName, effort))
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
    const { ms: _ms, ...metered } = runMeter.report()
    const meta = { suite, runs, ...(effort ? { effort } : {}), ...(modelName ? { model: modelName } : {}), stamp: await stamp({ provider, model: modelName, effort, suite }, runMeter.report()), metered }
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
