import { skills } from "@d20/srd/skills"
import { lockStatusOf, type HazardRuntimeState } from "@d20/gm-core/sheet/hazards-state"
import { checkSucceeds } from "@d20/gm-core/sheet/check"
import { rollInitiative } from "@d20/gm-core/sheet/initiative"
import { sideOf } from "@d20/gm-core/sheet/sides"
import { type Floor, inWater } from "@d20/gm-core/sheet/space"
import { spellById } from "@d20/gm-core/sheet/spells"
import { hasFled, isDown } from "@d20/gm-core/utils/turn-actors"
import { DEAD_CONTINUES_PER_ENCOUNTER, deadContinuesLimit, MAX_DEAD_CONTINUES } from "@d20/bench/suite"
import type { TurnRecord } from "@d20/gm-core"
import { formatCopper } from "@d20/gm-core/sheet/coins"
import { normalizeWorldState, type NpcAttitude, type WorldState } from "@d20/gm-core/story/world-state"

export { DEAD_CONTINUES_PER_ENCOUNTER, deadContinuesLimit, MAX_DEAD_CONTINUES }

export type FoeLine = { foes: string[]; say: string; otherwise: string }

// Send only the selected action. Mentioning absent targets even conditionally led to attacks on allies.
export function lineForFoe(line: FoeLine, characters: TurnRecord["characters"]) {
  for (const id of line.foes) {
    const foe = characters.find(c => c.id === id && c.type === "npc")
    if (foe && sideOf(foe) === "foe" && !isDown(foe) && !hasFled(foe)) return line.say.replaceAll("{foe}", foe.name)
  }
  return line.otherwise
}

/** What a hero in the water does in place of their next line, which they keep for after. The script cannot know who goes in. */
export function lineInWater(lines: Record<string, string> | undefined, hero: TurnRecord["characters"][number], floor: Pick<Floor, "water"> | undefined) {
  const line = lines?.[hero.id]
  return line && hero.position && inWater(floor?.water, hero.position) ? line : undefined
}

// Only on a new scripted start. In the Sanctum the rogue can open the exit before the bard gets a turn.
export function setOpeningInitiative(turn: Pick<TurnRecord, "characters">, rolls: Record<string, number>) {
  for (const [id, die] of Object.entries(rolls)) {
    const hero = turn.characters.find(c => c.id === id && c.type === "pc")
    if (!hero || !Number.isInteger(die) || die < 1 || die > 20) throw new Error(`Invalid opening initiative roll for ${id}: ${die}`)
    hero.initiative = rollInitiative(hero, die)
  }
  turn.characters.sort((a, b) => (b.initiative ?? 0) - (a.initiative ?? 0))
}

// How often an eval case holds over repeated runs. The GM answers differently each time, so one run's pass can be luck:
// a case is right every time, at least once, flaky (some runs right, some wrong), or wrong every time.

// What a set of probed results comes to. A probe cut short by --fail-fast counts as wrong in at least one run.
export function summarize(entries: { pass: boolean; passes?: number; runs?: number; each?: { ms: number[]; fresh: number; cached: number }[] }[]) {
  const passesOf = (e: (typeof entries)[number]) => e.passes ?? (e.pass ? 1 : 0)
  const everyTime = entries.filter((e) => e.pass).length
  const atLeastOnce = entries.filter((e) => passesOf(e) > 0).length
  const alwaysFail = entries.filter((e) => passesOf(e) === 0).length
  const flaky = atLeastOnce - everyTime
  const ms = entries.flatMap((e) => e.each?.flatMap((r) => r.ms) ?? []).sort((a, b) => a - b)
  const at = (q: number) => (ms.length ? ms[Math.min(ms.length - 1, Math.floor(q * ms.length))] : undefined)
  const total = entries.length
  return {
    total,
    everyTime,
    atLeastOnce,
    flaky,
    alwaysFail,
    // The old names, kept so earlier forecasts still grade: a pass is a pass every time.
    passed: everyTime,
    failed: total - everyTime,
    passRate: total ? Math.round((everyTime / total) * 1000) / 1000 : 1,
    calls: ms.length,
    fresh: entries.reduce((sum, e) => sum + (e.each?.reduce((s, r) => s + r.fresh, 0) ?? 0), 0),
    cached: entries.reduce((sum, e) => sum + (e.each?.reduce((s, r) => s + r.cached, 0) ?? 0), 0),
    ...(ms.length ? { medianMs: at(0.5), p95Ms: at(0.95) } : {}),
  }
}

export type PlanEnd = { until?: string; then?: string }
// Where a plan should end: the first `until` along its chain, or the last adventure completed.
export function expectedEnd(plan: string, plans: Record<string, PlanEnd>): string {
  for (let at: string | undefined = plan, n = 0; at && n < 6; at = plans[at]?.then, n++) if (plans[at]?.until) return `reached ${plans[at].until}`
  return "completed"
}

export { runPassed } from "@d20/bench/suite"

export type ExpectWorldFlag = boolean | string | number
export type ExpectWorld = {
  visited?: string[]
  reply?: { encounter: string; actor: string }
  ruling?: { encounter: string; actor: string; name: string }
  // A spell the hero must be seen to cast there, so a refusal that wrongly spent the slot or the turn shows. One a foe
  // counters was cast all the same.
  cast?: { encounter: string; actor: string; spell: string }
  defeatOrUnlock?: { encounter: string; npc?: string; lock: string }
  // The least copper each hero's purse must lose over the encounter: coins the story says they paid.
  paid?: { encounter: string; copper: Record<string, number> }
  deadNpcs?: string[]
  flags?: Record<string, ExpectWorldFlag | ExpectWorldFlag[]>
  factions?: Record<string, { min?: number; max?: number }>
  attitudes?: Record<string, NpcAttitude[]>
}

export type DeadNpcViolation = {
  npcId: string
  turn: number
  encounterId: string
  kind: "alive" | "beat"
  detail: string
}

export type RepeatFault = { speaker: string; text: string; turns: number[] }

// Words of a line, for telling a repeat in other words: two lines share most of their longer words.
const repeatWords = (s: string) => new Set(s.toLowerCase().match(/[a-z']{4,}/g) ?? [])
const repeatOverlap = (a: Set<string>, b: Set<string>) => {
  if (!a.size || !b.size) return 0
  let n = 0
  for (const w of a) if (b.has(w)) n++
  return n / Math.min(a.size, b.size)
}

/**
 * Flags NPC dialogue lines said twice verbatim (>= 20 chars) or paraphrased (>= 80% word overlap when both lines
 * carry at least 5 four-letter words). Authored intro and player reply lines are excluded.
 */
export function repeatsOf(turns: readonly TurnRecord[]): RepeatFault[] {
  const said: { speaker: string; text: string; turn: number; w: Set<string> }[] = []
  for (const t of turns)
    for (const b of t.story as { kind: string; speaker?: string; text?: string; by?: { step?: string } }[]) {
      if (b.kind !== "line" || !b.speaker || !b.text || b.by?.step === "intro" || b.by?.step === "reply") continue
      said.push({ speaker: b.speaker, text: b.text, turn: t.order ?? 0, w: repeatWords(b.text) })
    }
  const out: RepeatFault[] = []
  for (let i = 0; i < said.length; i++)
    for (let j = i + 1; j < said.length; j++) {
      const a = said[i]
      const b = said[j]
      if (a.speaker !== b.speaker) continue
      // A short line said again word for word is a repeat too: Silas's "Someone's out there. Get her over the side, now!"
      if ((a.text === b.text && a.text.length >= 20) || (a.w.size >= 5 && b.w.size >= 5 && repeatOverlap(a.w, b.w) >= 0.8))
        out.push({ speaker: a.speaker, text: a.text === b.text ? a.text.slice(0, 120) : `${a.text.slice(0, 80)} / ${b.text.slice(0, 80)}`, turns: [a.turn, b.turn] })
    }
  return out
}

type CharacterLike = TurnRecord["characters"][number] & {
  dead?: boolean
  hitPoints?: number
  master?: { summoned?: boolean }
}

/**
 * Flags any non-summoned NPC that dies on an earlier turn and then appears alive in a later turn (`!dead` and
 * `hitPoints > 0` or unset) or acts/speaks in a later turn's story. Dead NPCs remaining in `turn.characters` with
 * `dead: true` or `hitPoints <= 0` are valid and not flagged.
 */
export function deadNpcViolationsOf(turns: readonly TurnRecord[]): DeadNpcViolation[] {
  const dead = new Set<string>()
  const violations: DeadNpcViolation[] = []
  for (const turn of turns) {
    const order = turn.order ?? 0
    for (const raw of turn.characters) {
      const c = raw as CharacterLike
      if (c.type !== "npc" || !dead.has(c.id)) continue
      if (!c.dead && (c.hitPoints === undefined || c.hitPoints > 0)) {
        violations.push({
          npcId: c.id,
          turn: order,
          encounterId: turn.encounterId,
          kind: "alive",
          detail: `${c.name} appeared alive in ${turn.encounterId}`,
        })
      }
    }
    for (const beat of turn.story as { kind: string; actor?: string; speaker?: string; text?: string }[]) {
      if (beat.kind === "action" && beat.actor && dead.has(beat.actor)) {
        violations.push({
          npcId: beat.actor,
          turn: order,
          encounterId: turn.encounterId,
          kind: "beat",
          detail: `action by dead NPC ${beat.actor}: ${(beat.text ?? "").slice(0, 100)}`,
        })
      } else if (beat.kind === "line" && beat.speaker && dead.has(beat.speaker)) {
        violations.push({
          npcId: beat.speaker,
          turn: order,
          encounterId: turn.encounterId,
          kind: "beat",
          detail: `line by dead NPC ${beat.speaker}: ${(beat.text ?? "").slice(0, 100)}`,
        })
      }
    }
    for (const raw of turn.characters) {
      const c = raw as CharacterLike
      if (c.type !== "npc" || c.master?.summoned) continue
      if (c.dead === true || (typeof c.hitPoints === "number" && c.hitPoints <= 0)) dead.add(c.id)
    }
  }
  return violations
}

/** Checks end-of-run `worldState` against a playtest plan's declared `expectWorld` assertions. */
export function checkExpectWorld(worldState: Partial<WorldState> | undefined, expect?: ExpectWorld, turns: readonly (Pick<TurnRecord, "encounterId"> & Partial<Pick<TurnRecord, "story" | "characters">>)[] = [], hazards?: Partial<HazardRuntimeState>): string[] {
  if (!expect) return []
  const ws = normalizeWorldState(worldState)
  const faults: string[] = []
  const reply = expect.reply
  const acted = !reply || turns.some(t => t.encounterId === reply.encounter &&
    t.story?.some(b => b.kind === "reply" && b.character === reply.actor))
  if (reply && !acted) faults.push(`missing scripted reply by ${reply.actor} in ${reply.encounter}`)
  const ruling = expect.ruling
  if (ruling && !turns.some(t => t.encounterId === ruling.encounter && t.story?.some(b =>
    b.kind === "feature" && b.by.step === "reply" && b.character === ruling.actor && b.name === ruling.name)))
    faults.push(`missing ${ruling.name} for ${ruling.actor} in ${ruling.encounter}`)
  const cast = expect.cast
  const countered = cast && `and ${spellById.get(cast.spell)?.name} dissipates`
  if (cast && !turns.some(t => t.encounterId === cast.encounter && t.story?.some(b => b.kind === "feature" &&
    ((b.character === cast.actor && b.spell === cast.spell) || (b.by.character === cast.actor && b.spell === "counterspell" && b.text.includes(countered!))))))
    faults.push(`${cast.actor} never cast ${cast.spell} in ${cast.encounter}`)
  const goal = expect.defeatOrUnlock
  if (goal && !(goal.npc && ws.deadNpcs[goal.npc]) && lockStatusOf(hazards, goal.encounter, goal.lock) === "locked")
    faults.push(goal.npc ? `neither defeated ${goal.npc} nor opened ${goal.lock}` : `never opened ${goal.lock}`)
  if (expect.paid) {
    // From the encounter's first round to the turn after its last, since a round's end takes what the round paid.
    const { encounter, copper } = expect.paid
    const purse = (at: number, id: string) => turns[at]?.characters?.find((c) => c.id === id)?.sheet?.copper ?? 0
    const last = turns.findLastIndex((t) => t.encounterId === encounter)
    for (const [id, least] of Object.entries(copper)) {
      const paid = last < 0 ? 0 : purse(turns.findIndex((t) => t.encounterId === encounter), id) - purse(Math.min(last + 1, turns.length - 1), id)
      if (paid < least) faults.push(`${id} paid ${formatCopper(paid)} in ${encounter}, expected at least ${formatCopper(least)}`)
    }
  }
  for (const id of expect.visited ?? []) {
    if (!turns.some((t) => t.encounterId === id)) faults.push(`skipped required encounter "${id}"`)
  }
  for (const npcId of expect.deadNpcs ?? []) {
    if (!ws.deadNpcs[npcId]) faults.push(`deadNpc "${npcId}" not recorded in worldState.deadNpcs`)
  }
  for (const [key, want] of Object.entries(expect.flags ?? {})) {
    const allowed = Array.isArray(want) ? want : [want]
    if (!allowed.includes(ws.flags[key] as ExpectWorldFlag)) {
      faults.push(
        allowed.length === 1
          ? `flag "${key}" was ${JSON.stringify(ws.flags[key])}, expected ${JSON.stringify(allowed[0])}`
          : `flag "${key}" was ${JSON.stringify(ws.flags[key])}, expected one of [${allowed.map((v) => JSON.stringify(v)).join(", ")}]`
      )
    }
  }
  for (const [factionId, range] of Object.entries(expect.factions ?? {})) {
    const score = ws.factions[factionId] ?? 0
    if (range.min !== undefined && score < range.min) faults.push(`faction "${factionId}" was ${score}, expected >= ${range.min}`)
    if (range.max !== undefined && score > range.max) faults.push(`faction "${factionId}" was ${score}, expected <= ${range.max}`)
  }
  // Do not attribute a missing provocation to the NPCs.
  if (!acted) return faults
  for (const [npcId, allowed] of Object.entries(expect.attitudes ?? {})) {
    const got = ws.attitudes[npcId] ?? "indifferent"
    if (!allowed.includes(got)) faults.push(`attitude of "${npcId}" was "${got}", expected one of [${allowed.join(", ")}]`)
  }
  return faults
}

/**
 * Explicit Zero-Ruling-Fault Playtest Adjudication (Phase 5.2):
 * Deterministically inspects every turn, roll, and beat of a recorded playthrough to verify
 * zero engine/GM ruling faults (invalid d20 ranges, actions/lines by dead actors, dead NPC
 * resurrections, unapplied PC line hijacks, or world-state expectation faults).
 */
export type RulingFaultKind =
  | "incorrect-check-outcome"
  | "invalid-roll-range"
  | "action-after-death"
  | "dead-npc-resurrection"
  | "pc-line-hijack"
  | "world-fault"
  | "stage-drop"

export type RulingFault = {
  kind: RulingFaultKind
  turn: number
  encounterId: string
  detail: string
}

export type PlaytestAdjudication = {
  passed: boolean
  rulingFaultCount: number
  rulingFaults: RulingFault[]
  checkedTurns: number
  checkedRolls: number
  checkedOutcomes: number
  missingEvidence: number
  checkedEncounters: number
}

export function rulingFaultsOf(
  turns: readonly TurnRecord[],
  extras: { worldFaults?: readonly string[]; pcLineHijacks?: number; stageDrops?: number; gateStageDrops?: boolean } = {}
): { faults: RulingFault[]; checkedRolls: number; checkedOutcomes: number; missingEvidence: number; checkedEncounters: number } {
  const faults: RulingFault[] = []
  let checkedRolls = 0
  let checkedOutcomes = 0
  let missingEvidence = 0
  const encounters = new Set<string>()
  const deadPcs = new Set<string>()

  // 1. Dead NPC resurrections / post-death beats
  for (const v of deadNpcViolationsOf(turns)) {
    faults.push({
      kind: "dead-npc-resurrection",
      turn: v.turn,
      encounterId: v.encounterId,
      detail: v.detail,
    })
  }

  // 2. Per-turn roll integrity & dead-PC action checks
  for (const turn of turns) {
    const order = turn.order ?? 0
    encounters.add(turn.encounterId)
    for (const rawBeat of turn.story as Array<{
      kind: string
      character?: string
      actor?: string
      speaker?: string
      name?: string
      check?: string
      attack?: unknown
      spell?: string
      success?: boolean
      natural?: number
      total?: number
      dc?: number
      text?: string
    }>) {
      if (rawBeat.kind === "roll") {
        checkedRolls++
        const ordinary = !rawBeat.attack && !rawBeat.spell && skills.some(skill => skill.name === rawBeat.check)
        if (rawBeat.natural == null || (ordinary && (rawBeat.total == null || rawBeat.dc == null || rawBeat.success == null))) missingEvidence++
        else if (ordinary && Number.isInteger(rawBeat.natural) && rawBeat.natural >= 1 && rawBeat.natural <= 20) {
          // Hold the recorded total fixed. Inspiration and minimum totals may change it.
          const success = checkSucceeds(rawBeat.total!, rawBeat.dc!)
          checkedOutcomes++
          if (success !== rawBeat.success) faults.push({
            kind: "incorrect-check-outcome", turn: order, encounterId: turn.encounterId,
            detail: `${rawBeat.check} recorded ${rawBeat.total} against DC ${rawBeat.dc} as a ${rawBeat.success ? "success" : "failure"}.`,
          })
        }
        if (typeof rawBeat.natural === "number" && (!Number.isInteger(rawBeat.natural) || rawBeat.natural < 1 || rawBeat.natural > 20)) {
          faults.push({
            kind: "invalid-roll-range",
            turn: order,
            encounterId: turn.encounterId,
            detail: `Roll "${rawBeat.check ?? "check"}" by ${rawBeat.character ?? "unknown"} recorded impossible d20 natural ${rawBeat.natural}.`,
          })
        }
        if (rawBeat.character && deadPcs.has(rawBeat.character)) {
          faults.push({
            kind: "action-after-death",
            turn: order,
            encounterId: turn.encounterId,
            detail: `Dead hero ${rawBeat.character} rolled "${rawBeat.check ?? "check"}".`,
          })
        }
      } else if (rawBeat.kind === "action" && rawBeat.actor && deadPcs.has(rawBeat.actor)) {
        faults.push({
          kind: "action-after-death",
          turn: order,
          encounterId: turn.encounterId,
          detail: `Dead hero ${rawBeat.actor} acted: ${(rawBeat.text ?? "").slice(0, 80)}`,
        })
      } else if (rawBeat.kind === "line" && rawBeat.speaker && deadPcs.has(rawBeat.speaker)) {
        faults.push({
          kind: "action-after-death",
          turn: order,
          encounterId: turn.encounterId,
          detail: `Dead hero ${rawBeat.speaker} spoke: ${(rawBeat.text ?? "").slice(0, 80)}`,
        })
      }
    }

    // Track permanently dead PCs after the turn settles (cleared if later revived)
    for (const raw of turn.characters) {
      const c = raw as CharacterLike
      if (c.type !== "pc") continue
      if (c.dead) deadPcs.add(c.id)
      else deadPcs.delete(c.id)
    }
  }

  // 3. Recorded GM boundary & world-state faults
  const lastTurn = turns[turns.length - 1]
  const lastOrder = lastTurn?.order ?? 0
  const lastEnc = lastTurn?.encounterId ?? "unknown"
  if ((extras.pcLineHijacks ?? 0) > 0) {
    faults.push({
      kind: "pc-line-hijack",
      turn: lastOrder,
      encounterId: lastEnc,
      detail: `GM wrote ${extras.pcLineHijacks} unauthorized player-character spoken line(s).`,
    })
  }
  for (const wf of extras.worldFaults ?? []) {
    faults.push({
      kind: "world-fault",
      turn: lastOrder,
      encounterId: lastEnc,
      detail: wf,
    })
  }
  if (extras.gateStageDrops && (extras.stageDrops ?? 0) > 0) {
    faults.push({
      kind: "stage-drop",
      turn: lastOrder,
      encounterId: lastEnc,
      detail: `${extras.stageDrops} stage beat field(s) dropped for invalid ids or unknown speakers.`,
    })
  }

  return { faults, checkedRolls, checkedOutcomes, missingEvidence, checkedEncounters: encounters.size }
}

/** Produce a structured recorded adjudication summary for a playtest run. */
export function adjudicatePlaytest(
  turns: readonly TurnRecord[],
  extras: { worldFaults?: readonly string[]; pcLineHijacks?: number; stageDrops?: number; gateStageDrops?: boolean } = {}
): PlaytestAdjudication {
  const { faults, checkedRolls, checkedOutcomes, missingEvidence, checkedEncounters } = rulingFaultsOf(turns, extras)
  return {
    passed: faults.length === 0,
    rulingFaultCount: faults.length,
    rulingFaults: faults,
    checkedTurns: turns.length,
    checkedRolls, checkedOutcomes, missingEvidence,
    checkedEncounters,
  }
}

export type NpcCoherenceDetail = {
  turn: number
  encounterId: string
  npcId: string
  npcName: string
  steps: string[]
  rollLines: number
  npcTurnLines: number
}

export type NpcCoherenceMetrics = {
  /** Total distinct hero roll-outcome groups observed across the run. */
  rollOutcomes: number
  /** NPC spoken lines emitted inside `step === "roll"` outcomes. */
  rollNpcLines: number
  /** NPC action beats emitted inside `step === "roll"` outcomes. */
  rollNpcActions: number
  /** Count of (turn, npc) pairs where the same NPC spoke/acted in BOTH a roll outcome and its own NPC turn. */
  sameNpcRollAndTurn: number
  /** Count of (turn, npc) pairs where a single NPC spoke/acted across 3+ distinct call origins in one round. */
  npcMultiCallTurns: number
  /** NPC turns (`step === "npc"`) that produced zero spoken lines (restraint / physical-only turns). */
  silentNpcTurns: number
  /** Total NPC turns observed in `story`. */
  npcTurnsTotal: number
  /** NPC spoken lines missing `to` when 2+ other living characters were present (clarity signal, not auto-fail). */
  unaddressedMultiPartyLines: number
  /** Bounded sample of multi-call or roll+turn overlap instances for scorecard inspection. */
  details: NpcCoherenceDetail[]
}

/**
 * Deterministic NPC behavioral coherence telemetry computed purely from structured StoryBeat fields
 * (zero LLM calls, zero prose heuristics). Tracks split-ownership overlap, multi-call pile-ups,
 * restraint (silent/physical NPC turns), and addressee clarity across a playthrough.
 */
export function coherenceMetricsOf(turns: readonly TurnRecord[]): NpcCoherenceMetrics {
  let rollOutcomes = 0
  let rollNpcLines = 0
  let rollNpcActions = 0
  let sameNpcRollAndTurn = 0
  let npcMultiCallTurns = 0
  let silentNpcTurns = 0
  let npcTurnsTotal = 0
  let unaddressedMultiPartyLines = 0
  const details: NpcCoherenceDetail[] = []

  for (const turn of turns) {
    const order = turn.order ?? 0
    const chars = turn.characters as Array<{ id: string; name?: string; type?: string; dead?: boolean; fled?: boolean; hitPoints?: number }>
    const npcNames = new Map<string, string>(chars.filter((c) => c.type === "npc").map((c) => [c.id, c.name ?? c.id]))
    const livingOthers = (speakerId: string) => chars.filter((c) => c.id !== speakerId && !c.dead && !c.fled && (c.hitPoints === undefined || c.hitPoints > 0)).length
    const rollKeys = new Set<string>()
    const npcTurnSpoke = new Map<string, boolean>()
    const npcOrigins = new Map<string, { origins: string[]; steps: Set<string>; rollLines: number; npcTurnLines: number }>()
    const track = (npcId: string, step: string, trigger: string, kind: "line" | "action") => {
      let entry = npcOrigins.get(npcId)
      if (!entry) {
        entry = { origins: [], steps: new Set(), rollLines: 0, npcTurnLines: 0 }
        npcOrigins.set(npcId, entry)
      }
      const key = `${step}:${trigger}`
      if (entry.origins.at(-1) !== key) entry.origins.push(key)
      entry.steps.add(step)
      if (kind === "line") {
        if (step === "roll") entry.rollLines++
        else if (step === "npc") entry.npcTurnLines++
      }
    }

    for (const raw of turn.story as Array<{
      kind: string
      by?: { step?: string; character?: string }
      speaker?: string
      actor?: string
      to?: string
      alsoTo?: string[]
    }>) {
      const step = raw.by?.step ?? ""
      const trigger = raw.by?.character ?? ""
      if (step === "intro" || raw.kind === "move") continue
      if (step === "roll" && trigger) rollKeys.add(trigger)
      if (step === "npc" && trigger && npcNames.has(trigger)) {
        if (!npcTurnSpoke.has(trigger)) npcTurnSpoke.set(trigger, false)
        if (raw.kind === "line" && raw.speaker === trigger) npcTurnSpoke.set(trigger, true)
      }
      if (raw.kind === "line" && raw.speaker && npcNames.has(raw.speaker)) {
        if (step === "roll") rollNpcLines++
        if (!raw.to && !raw.alsoTo?.length && livingOthers(raw.speaker) >= 2) unaddressedMultiPartyLines++
        track(raw.speaker, step, trigger, "line")
      } else if (raw.kind === "action" && raw.actor && npcNames.has(raw.actor)) {
        if (step === "roll") rollNpcActions++
        track(raw.actor, step, trigger, "action")
      }
    }

    rollOutcomes += rollKeys.size
    for (const spoke of npcTurnSpoke.values()) {
      npcTurnsTotal++
      if (!spoke) silentNpcTurns++
    }
    for (const [npcId, entry] of npcOrigins) {
      const bothRollAndNpc = entry.steps.has("roll") && entry.steps.has("npc")
      const multiCall = entry.origins.length >= 3
      if (bothRollAndNpc) sameNpcRollAndTurn++
      if (multiCall) npcMultiCallTurns++
      if ((bothRollAndNpc || multiCall) && details.length < 25) {
        details.push({
          turn: order,
          encounterId: turn.encounterId,
          npcId,
          npcName: npcNames.get(npcId) ?? npcId,
          steps: entry.origins,
          rollLines: entry.rollLines,
          npcTurnLines: entry.npcTurnLines,
        })
      }
    }
  }

  return {
    rollOutcomes,
    rollNpcLines,
    rollNpcActions,
    sameNpcRollAndTurn,
    npcMultiCallTurns,
    silentNpcTurns,
    npcTurnsTotal,
    unaddressedMultiPartyLines,
    details,
  }
}
