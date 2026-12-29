import type { WeaponId } from "@d20/stage/figures/armory"
import { spellDirection, spellSignature } from "@d20/gm-core/story/spell-visual"
import { cannotMove, isHidden } from "@d20/gm-core/sheet/conditions"
import { inCombat } from "@d20/gm-core/sheet/encounter-mode"
import { metres } from "@d20/gm-core/sheet/space"
import type { BodyCue, ObjectKind, Ready, StoryBeat } from "@d20/gm-core/story/beats"
import type { MoveSegment } from "@d20/gm-core/sheet/traversal-types"
import { isDead, isDown } from "@d20/gm-core/utils/turn-actors"
import type { Element, SoundCue, Stage } from "@d20/stage"
import { compose, speakerShot, type ComposeContext, type Take } from "@d20/stage/director"

type PlannedTake = Parameters<typeof compose>[0]
import type { StagingShot } from "@d20/stage/spec/staging"
import { BODY } from "@d20/stage/spec/walk"
import { type Follow, partyFollow, type StageTraversalLeg } from "@d20/stage/traversal-motion"
import { FOLLOW_OVER, type FormationStep, followFormation, type Ground, type Standing } from "./formation"
import { castIdFor } from "./scenes"
import { type CastFacingGoal, conversationalActorShot, facingGoalKey, MAX_ACTION_LISTEN_DIST, resolveCastFacings } from "./stage-facing"

// Explicit stage choreography controller owned per Stage instance.
// Consolidates entrances, exits/falls, hero-down falls, weapons/props/FX/sounds,
// strolls, engine walks, and camera framing behind explicit CameraPhase and
// per-cast ActorChoreographyState machines with AbortController cancellation.

export const PACE = { walk: 1.2, hurry: 2.4, sprint: 4.5, sneak: 0.5 } as const
export const STROLL = 0.6
export const PROWL = 0.5
export const REVEAL_BEAT = 1400
export const FALL_DELAY = 1500
export const ESTABLISH_HOLD = 2500
/** Minimum duration (ms) for the slow cinematic transition out of an encounter's wide opening shot. */
export const OPENING_TRANSITION_MS = 4500
/** How long a focus moment's shot keeps the camera before the paragraph may frame again: the length of its move. */
export const FOCUS_HOLD = 2600
/** Brief human reaction lag before a listener turns to face a speaker during live reading. */
export const LISTEN_LAG = 180
const SETTLE = { push: 0.07, rise: 0.12, seconds: 9 }

export type Aim = { pair: [string, string] } | { place: string } | { subject: string }
export type View = Aim | null

export type CameraPhase =
  | { phase: "unframed" }
  | { phase: "preview" }
  | { phase: "establish_hold"; at: string; until: number }
  | { phase: "paragraph"; turnId: string | undefined; paragraph: number; sig: string | null }
  | { phase: "actor"; actorId: string }
  | { phase: "manual"; targetId: string | null }
  // A focus moment drew every player's camera to one shot (plans/parallel-exploration.md).
  // It holds the paragraph it started on `until` its move ends, so the narrator's progress does not cut it short.
  | { phase: "focus"; focusKey: string; at: string; until: number }

export type ActorChoreographyState =
  | { kind: "idle"; atKey: string | null }
  | { kind: "entering"; key: string; atKey: string | null; abort: AbortController }
  | { kind: "strolling"; atKey: string | null; abort: AbortController }
  | { kind: "walking"; atKey: string; abort: AbortController }
  | { kind: "exiting"; atKey: string | null; abort: AbortController }
  | { kind: "falling"; atKey: string | null; abort: AbortController }

export type EntranceCue = {
  via?: (string | [number, number])[]
  cast: string
  from: string | [number, number]
  when?: string
  shot?: string
  speed: number
  sneak: boolean
  here: boolean
  at: number
  s: number
}

export type ExitCue = {
  run: boolean
  to?: string | [number, number]
  via?: (string | [number, number])[]
  lands?: string | [number, number]
  shot?: string
  speed: number
  sneak?: boolean
  at: number
  s: number
}

export type WalkCue = {
  cast: string
  from: string | [number, number]
  via?: (string | [number, number])[]
  speed: number
  sneak: boolean
  at: number
  s: number
}

export type SpotWaypoint = {
  x: number
  z: number
  y?: number
}

export type SpotInfo = {
  character: string
  at: [number, number]
  /** Target elevation in metres when off the ground floor. */
  y?: number
  /** Full engine-resolved 3D waypoints in metres for the latest reached MoveBeat. */
  path?: readonly SpotWaypoint[]
  /** Per-leg traversal metadata (`climb`, `vault`, `jump`, `drop`, `swim`, `crawl`, `fly`) matching `path`. */
  segments?: readonly MoveSegment[]
  walked?: true
  teleport?: true
  pace?: keyof typeof PACE
}

export type StagedEffectEntry = {
  place?: string
  point?: [number, number]
  victims?: string[]
  targets?: string[]
  spell?: string
  darts?: string[]
  key: string
  beat: Extract<StoryBeat, { kind: "action" }>
  effect: boolean
  miss: boolean
  outcome?: "crit" | "fumble"
  using?: string
  s: number
}

export type SoundedEntry = {
  key: string
  cue: SoundCue
  actor?: string
  s: number
}

export type ChoreographyCharacter = {
  id: string
  name: string
  type: "pc" | "npc"
  sheet?: { shield?: boolean }
  spellEffects?: readonly { spell: string }[]
  hitPoints?: number
  maxHitPoints?: number
  dead?: boolean
  fled?: boolean
  conditions?: readonly unknown[]
  position?: { x: number; y: number; z?: number }
  rollRequired?: { rollType?: string } | null
  deathSaves?: { successes: number; failures: number }
}

export type ChoreographyParagraph = {
  text: string
  beats: StoryBeat[]
}

export type ChoreographySnapshot = {
  turnId: string | undefined
  shown: { adventureId: string; encounterId: string; mode?: "exploration" | "combat"; characters: ChoreographyCharacter[] } | undefined
  isSameTurnAsShown: boolean
  priorCharacters: ChoreographyCharacter[] | undefined
  reading: boolean
  paragraph: number
  started: boolean
  heard: number
  holding: boolean
  actorId: string | undefined
  actorCastId: string | undefined
  ringedCastId: string | null
  openingAt: number
  heroes: string[]
  text: string[]
  paragraphs: ChoreographyParagraph[]
  /** Earlier turns' beats in the same encounter, for deterministic facing across rounds. */
  earlierBeats?: readonly StoryBeat[]
  /** Resolves the sentence index of a beat's text within its paragraph, for beat-timed turning. */
  sentenceAt?: (paragraphText: string, beatText: string) => number
  beatsView: View
  lead: string | undefined
  plan: PlannedTake | null
  spots: Map<string, SpotInfo>
  cues: EntranceCue[]
  arriving: EntranceCue | undefined
  exits: Map<string, ExitCue>
  departing: ExitCue | undefined
  walks: WalkCue[]
  staged: Map<number, StagedEffectEntry[]>
  sounded: Map<number, SoundedEntry[]>
  readied: string
  // The cast members standing ready for a fight, by id, as JSON.
  guarding: string
  inHand: string
  castOf: (characterId: string | undefined) => string | undefined
  // The focus moment going, as every player's camera frames it: `key` is the turn's and the moment's ids, so it frames
  // once each, the same on every screen. Unset or null with none.
  focus?: { key: string; aim: Aim } | null
}

export type ChoreographerCallbacks = {
  onProwlingChange: (key: string, active: boolean) => void
  onHandedOver: () => void
  onActiveShotChange: (shot: string | null) => void
  onCombatContact?: (event: {
    effectKey: string
    castId?: string
    miss: boolean
    blocked?: boolean | "ward"
    outcome?: "crit" | "fumble"
  }) => void
  onError: (message: string) => void
  logShot?: (turnId: string | undefined, paragraph: number, label: string, cut: boolean) => void
  traceLine?: (line: string) => void
  traceShot?: (
    stage: ChoreographerStage,
    paragraph: number,
    which: unknown,
    take: Take | null,
    cast: readonly { id: string; x: number; z: number; height: number }[],
    words?: string
  ) => void
}

/** Narrow structural interface over `Stage` so `StageChoreographer` is testable without WebGL. */
export type ChoreographerStage = Pick<
  Stage,
  | "activeShot"
  | "cast"
  | "loops"
  | "set"
  | "staging"
  | "shots"
  | "castAt"
  | "circleOn"
  | "clearEffects"
  | "setStaffLights"
  | "effect"
  | "faceCast"
  | "lookCast"
  | "sameRoom"
  | "isDown"
  | "isLow"
  | "isOnStage"
  | "keepObject"
  | "moveCast"
  | "onShotChange"
  | "placeCast"
  | "point"
  | "prop"
  | "handTo"
  | "reach"
  | "bodyCue"
  | "readyWeapon"
  | "guard"
  | "route"
  | "sees"
  | "setDown"
  | "setLow"
  | "setOnStage"
  | "setTurn"
  | "shot"
  | "shotSettled"
  | "sound"
  | "react"
> &
  Partial<Pick<Stage, "floorHeight">>

// How near a thief stands to the pocket they pick, in metres.
const CREEP = 0.6

export function entrancePace(pace: "prowl" | "stroll" | keyof typeof PACE | undefined): number | undefined {
  return pace === "prowl" ? PROWL : pace === "stroll" ? STROLL : pace ? PACE[pace] : undefined
}

// A place on a walk, and how the leg to it is gone over when it is not walked.
type WalkPoint = { x: number; y?: number; z: number; traversal?: StageTraversalLeg }

// Whether a leg is gone over on foot, so anyone can come along behind.
const onFoot = (leg: { method?: string; animation?: string } | undefined) => ["walk", "open", "door"].includes(leg?.animation ?? leg?.method ?? "walk")

// How far the floor may rise or fall from one step to the next, in metres, and how far apart the steps are looked at.
const RISE = 0.45
const TREAD = 0.3

// A hero who sets off on the engine's own walk, as the companions who may follow see it.
type Leader = { id: string; character: string; from: { x: number; y: number; z: number }; to: [number, number]; y?: number; path?: readonly SpotWaypoint[]; segments?: readonly MoveSegment[]; pace?: keyof typeof PACE }
type Following = FormationStep & { way: WalkPoint[]; pace?: keyof typeof PACE; paragraph: number }

export type TrailMove = {
  at: number
  from: { x: number; y: number; z?: number }
  to: { x: number; y: number; z?: number }
  /** Full engine-resolved path in feet (preserving 3D `z` elevation and intermediate waypoints). */
  path: readonly { x: number; y: number; z?: number }[]
  /** Per-leg traversal segments from the rules engine. */
  segments?: readonly MoveSegment[]
  teleport: boolean
  pace?: keyof typeof PACE
}

/**
 * The walks the engine made this turn, by character, each at the paragraph it plays on and its pace.
 *
 * A hero's reply appends its MoveBeat after the reply's narrative beats, so storyParagraphs attaches it to the last
 * paragraph of the reply — often a trailing stillness beat ("He holds still..."). Bind a reply's MoveBeat to the first
 * paced action beat (or else the first action beat) in that contiguous reply block, since movement happens before the
 * rest of the action.
 */
export function moveTrails(paragraphs: readonly ChoreographyParagraph[]): Map<string, TrailMove[]> {
  const out = new Map<string, TrailMove[]>()
  const pacedAction = (beats: readonly StoryBeat[], move: { character: string; by: { step: string } }) =>
    beats.find((b) => b.kind === "action" && b.actor === move.character && b.by.step === move.by.step && b.pace)
  const anyAction = (beats: readonly StoryBeat[], move: { character: string; by: { step: string } }) =>
    beats.find((b) => b.kind === "action" && b.actor === move.character && b.by.step === move.by.step)
  paragraphs.forEach((p, at) => {
    for (const b of p.beats) {
      if (b.kind !== "move") continue
      let moveAt = at
      let said: StoryBeat | undefined
      if (b.by.step === "reply") {
        let start = at
        while (start > 0) {
          const prev = paragraphs[start - 1].beats
          const first = prev[0]
          if (!first || first.kind === "reply" || first.by.step !== "reply" || first.by.character !== b.by.character) break
          if (prev.some((x) => x.kind === "move" && x.character === b.character)) break
          start--
        }
        let pacedIdx = -1
        let actionIdx = -1
        for (let i = start; i <= at; i++) {
          const pBeat = pacedAction(paragraphs[i].beats, b)
          if (pBeat && pacedIdx < 0) {
            pacedIdx = i
            said = pBeat
          }
          if (actionIdx < 0 && anyAction(paragraphs[i].beats, b)) actionIdx = i
        }
        if (pacedIdx >= 0) moveAt = pacedIdx
        else if (actionIdx >= 0) moveAt = actionIdx
      } else {
        said = pacedAction(p.beats, b) ?? paragraphs.map((q) => pacedAction(q.beats, b)).find(Boolean)
      }
      const story = said?.kind === "action" ? said.pace : undefined
      const pace = story && story !== "walk" ? story : (b.pace ?? story)
      out.set(b.character, [
        ...(out.get(b.character) ?? []),
        {
          at: moveAt,
          from: b.path[0],
          to: b.path[b.path.length - 1],
          path: b.path,
          ...(b.segments?.length ? { segments: b.segments } : {}),
          teleport: !!b.teleport,
          ...(pace ? { pace } : {}),
        },
      ])
    }
  })
  return out
}

const keptLow = (c: ChoreographyCharacter) => isHidden(c as never) || c.rollRequired?.rollType === "Hide (Stealth)"

function alive(shot: StagingShot | string, turn: number): StagingShot | string {
  if (typeof shot === "string" || "orbit" in shot) return shot
  const way = turn % 2 ? -1 : 1
  return { ...shot, orbit: way * 2.5, sweep: 10 }
}

/** A way off for someone who leaves with no exit of their own. */
export function wayOff(stage: ChoreographerStage, id: string, heroes: string[]): [number, number] | null {
  const me = stage.castAt(id)
  const party = heroes.filter((h) => h !== id && stage.isOnStage(h)).map((h) => stage.castAt(h))
  const cx = party.reduce((n, c) => n + c.x, 0) / Math.max(1, party.length)
  const cz = party.reduce((n, c) => n + c.z, 0) / Math.max(1, party.length)
  const away = party.length && Math.hypot(me.x - cx, me.z - cz) > 0.1 ? Math.atan2(me.x - cx, me.z - cz) : me.ry
  for (const off of [0, 30, -30, 60, -60, 90, -90, 135, -135]) {
    const a = away + (off * Math.PI) / 180
    const hit = stage.reach(id, { x: me.x + Math.sin(a) * 10, z: me.z + Math.cos(a) * 10 }, 10)
    if (hit.distance >= 6) return [hit.x, hit.z]
  }
  return null
}

/** The shot for an aim, framed on where everyone stands now. */
export function shotFor(stage: ChoreographerStage, aim: Aim, heroes: string[]): StagingShot | string | null {
  const on = (id: string, shot: { distance: number; angle: number; height: number; lookHeight: number; fov: number }) => {
    const c = stage.cast.find((m) => m.id === id)
    return c ? speakerShot(c, shot) : { subject: id, ...shot }
  }
  if ("subject" in aim) return on(aim.subject, { distance: 4.5, angle: 18, height: 1.7, lookHeight: 1.1, fov: 45 })
  if ("pair" in aim) {
    const [actor, target] = aim.pair
    const both = Object.entries(stage.staging?.shots ?? {}).find(([, shot]) => "subjects" in shot && shot.subjects.includes(actor) && shot.subjects.includes(target))
    if (both) return both[0]
    const a = stage.castAt(actor)
    const b = stage.castAt(target)
    const d = Math.hypot(b.x - a.x, b.z - a.z)
    const dx = (b.x - a.x) / Math.max(d, 0.001)
    const dz = (b.z - a.z) / Math.max(d, 0.001)
    const cam = { x: a.x - dx * 2.4 + dz * 0.9, z: a.z - dz * 2.4 - dx * 0.9 }
    if (d > 0.3 && d < 14 && a.height <= 2.2 && !stage.reach(actor, cam, 4).short)
      return { position: [cam.x, a.y + 1.9, cam.z], target: [a.x + dx * d * 0.6, a.y + (b.y - a.y) * 0.6 + 1.2, a.z + dz * d * 0.6], fov: 48 }
    return on(target, { distance: 6, angle: 25, height: 1.8, lookHeight: 1.2, fov: 48 })
  }
  const mark = stage.set.marks[aim.place]
  if (!mark) return null
  const onStage = stage.cast.filter((c) => stage.isOnStage(c.id))
  const party = onStage.some((c) => heroes.includes(c.id)) ? onStage.filter((c) => heroes.includes(c.id)) : onStage
  const px = party.reduce((n, c) => n + c.x, 0) / Math.max(1, party.length)
  const pz = party.reduce((n, c) => n + c.z, 0) / Math.max(1, party.length)
  const [mx, mz] = mark.at
  const d = Math.hypot(px - mx, pz - mz) || 1
  if (d < 2.5 && party.some((c) => heroes.includes(c.id))) {
    const ids = party.map((c) => c.id)
    const authored = Object.entries(stage.staging?.shots ?? {}).find(([, shot]) => "subjects" in shot && ids.every((id) => shot.subjects.includes(id)))
    return authored ? authored[0] : { subjects: ids, offset: [0, 1.7, 4.5], target: [0, 1.1, 0], relative: "facing", fov: 46 }
  }
  const cam = { x: px + ((px - mx) / d) * 3, z: pz + ((pz - mz) / d) * 3 }
  const hero = party[0]
  if (!hero || !stage.reach(hero.id, cam, 6).short) return { position: [cam.x, 2, cam.z], target: [mx, 1, mz], fov: 50 }
  const near = Object.entries(stage.shots).sort(([, p], [, q]) => Math.hypot(p.target[0] - mx, p.target[2] - mz) - Math.hypot(q.target[0] - mx, q.target[2] - mz))[0]
  return near?.[0] ?? null
}

function waitAbortable(ms: number, signal: AbortSignal): Promise<boolean> {
  if (signal.aborted) return Promise.resolve(false)
  return new Promise((resolve) => {
    const onAbort = () => {
      clearTimeout(timer)
      resolve(false)
    }
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort)
      resolve(true)
    }, Math.max(0, ms))
    signal.addEventListener("abort", onAbort, { once: true })
  })
}

export class StageChoreographer {
  private disposed = false
  private cameraPhase: CameraPhase = { phase: "unframed" }
  private hasFramedLive = false
  private lastShotSig: string | null = null
  private lastActorFrameKey: string | null = null
  private lastFocusKey: string | null = null
  private establishAbort: AbortController | null = null
  private unsubShot: () => void

  private actors = new Map<string, ActorChoreographyState>()
  private entered = new Set<string>()
  private ran = new Set<string>()
  private strolled = new Set<string>()
  private heroFalls = new Map<string, AbortController>()
  // Entrances that hold the story while their figure prowls in. Each is told ended once, however it ends.
  private prowling = new Set<string>()

  private encounterKey: string | null = null
  private pendingJump: { turnId: string; where: "start" | "end" } | null = null
  private pendingReframeTurnId: string | null = null
  private pendingReplayTurnId: string | null = null
  private replayOpeningTurnId: string | null = null
  private openingFramedAt: string | null = null
  private lastPositionTurnId: string | null = null
  private lastPositionParagraph = -1

  // Companions who stand where the formation took them, and not where the engine has them. The rules never hear of it.
  private strayed = new Set<string>()
  // Each time one came along in the turn being read, and where they stood before, for stepping back.
  private followed: { id: string; turnId: string | undefined; paragraph: number; from: { x: number; y: number; z: number; ry: number } }[] = []

  private played = new Set<string>()
  private handedOver = new WeakSet<StoryBeat>()
  private bodyKeys = new Map<string, string>()
  private showingKey = ""
  private showingTurnId = ""
  private showingParagraph = -1
  private fxAbort: AbortController | null = null

  private lastReadied: string | null = null
  private lastGuarding: string | null = null
  private lastInHand: string | null = null
  private lastTurnRing: string | null | undefined = undefined

  private desiredFacings = new Map<string, CastFacingGoal>()
  private appliedFacingKeys = new Map<string, string>()
  private storyFacedIds = new Set<string>()
  private facingTimers = new Map<string, AbortController>()
  private facingEncounterKey: string | null = null
  private lastFacingTurnId: string | undefined = undefined
  private lastFacingParagraph = -1
  private forceInstantFacing = false

  private latest: ChoreographySnapshot | null = null
  private customEstablishMs: boolean
  private timers: { establishMs: number; revealMs: number; fallMs: number; fxSettleMs: number; focusMs: number; listenLagMs: number }

  constructor(
    private readonly stage: ChoreographerStage,
    private readonly callbacks: ChoreographerCallbacks,
    opts?: { initialTurnId?: string; timers?: Partial<{ establishMs: number; revealMs: number; fallMs: number; fxSettleMs: number; focusMs: number; listenLagMs: number }> }
  ) {
    this.customEstablishMs = opts?.timers?.establishMs !== undefined
    this.timers = {
      establishMs: opts?.timers?.establishMs ?? ESTABLISH_HOLD,
      revealMs: opts?.timers?.revealMs ?? REVEAL_BEAT,
      fallMs: opts?.timers?.fallMs ?? FALL_DELAY,
      fxSettleMs: opts?.timers?.fxSettleMs ?? 2600,
      focusMs: opts?.timers?.focusMs ?? FOCUS_HOLD,
      listenLagMs: opts?.timers?.listenLagMs ?? LISTEN_LAG,
    }
    for (const loop of stage.loops.values()) loop.paused = true
    const initialShot = stage.staging?.opening?.from ?? stage.staging?.shot
    callbacks.logShot?.(opts?.initialTurnId, -1, `new stage, opening ${initialShot ?? "none"}`, true)
    if (initialShot) stage.shot(initialShot, { instant: true })
    callbacks.onActiveShotChange(stage.activeShot)
    this.unsubShot = stage.onShotChange((shot) => {
      if (!this.disposed) callbacks.onActiveShotChange(shot)
    })
  }

  get camera(): CameraPhase {
    return this.cameraPhase
  }

  actorState(castId: string): ActorChoreographyState {
    return this.actors.get(castId) ?? { kind: "idle", atKey: null }
  }

  hasHandedOver(beat: StoryBeat): boolean {
    return this.handedOver.has(beat)
  }

  /** Marks a round jump so the next sync places actors immediately and reframes unframed paragraphs. */
  requestRoundJump(turnId: string, where: "start" | "end") {
    this.pendingJump = { turnId, where }
    this.pendingReframeTurnId = turnId
    this.cancelEstablishHold()
    this.openingFramedAt = null
    this.replayOpeningTurnId = where === "start" ? turnId : null
    this.resetFacings()
  }

  /** Clears the cached paragraph shot signature so replaying the turn plays its opening take again. */
  clearReplayShot() {
    this.lastShotSig = null
    this.openingFramedAt = null
  }

  /** Resets shot deduplication, in-flight effects, and played effects/sounds for `turnId` so replay runs them again. */
  replayTurn(turnId: string) {
    this.lastShotSig = null
    this.cancelEstablishHold()
    this.openingFramedAt = null
    this.pendingReplayTurnId = turnId
    this.replayOpeningTurnId = turnId
    this.resetFacings()
    const prefix = `${turnId}:`
    for (const key of this.played) if (key.startsWith(prefix)) this.played.delete(key)
    this.syncBodyCues()
    this.stage.setStaffLights(new Map())
    this.handedOver = new WeakSet<StoryBeat>()
    this.fxAbort?.abort()
    this.fxAbort = null
    if (this.showingKey) this.stage.clearEffects()
    this.showingKey = ""
    this.showingTurnId = ""
    this.showingParagraph = -1
  }

  /**
   * Focuses a clicked character on stage.
   * Returns `true` when the camera moved to focus them, or `false` if they were already focused (caller opens their sheet).
   */
  focusCharacter(characterId: string, castId: string | null | undefined): boolean {
    if (this.disposed || !castId) return false
    if (this.cameraPhase.phase === "manual" && this.cameraPhase.targetId === characterId) return false
    this.cancelEstablishHold()
    const member = this.stage.cast.find((c) => c.id === castId)
    const shot = { distance: 4, angle: 18, height: 1.6, lookHeight: 1.1, fov: 40 }
    this.stage.shot(member ? speakerShot(member, shot) : { subject: castId, ...shot })
    this.cameraPhase = { phase: "manual", targetId: characterId }
    return true
  }

  /** Switches to a named view manually (toolbar or number hotkey). */
  selectShot(viewId: string) {
    if (this.disposed) return
    this.cancelEstablishHold()
    this.stage.shot(viewId)
    this.cameraPhase = { phase: "manual", targetId: null }
  }

  /** Synchronizes every stage choreography subsystem from the current render snapshot. */
  sync(snap: ChoreographySnapshot) {
    if (this.disposed) return
    this.latest = snap

    this.syncTurnRing(snap.ringedCastId)
    this.syncEquipment(snap.readied, snap.guarding, snap.inHand)
    this.syncEntrances(snap)
    this.syncExits(snap)
    this.syncHeroDown(snap)
    this.syncStrolls(snap)
    this.syncPositions(snap)
    this.syncFacing(snap)
    this.syncBodyCues(snap)
    this.syncTheft(snap)
    this.syncCamera(snap)
    this.syncEffects(snap)
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.stage.setStaffLights(new Map())
    this.syncBodyCues()
    this.unsubShot()
    this.cancelEstablishHold()
    this.fxAbort?.abort()
    this.fxAbort = null
    for (const abort of this.facingTimers.values()) abort.abort()
    this.facingTimers.clear()
    this.desiredFacings.clear()
    this.appliedFacingKeys.clear()
    this.storyFacedIds.clear()
    for (const state of this.actors.values()) {
      if (state.kind !== "idle") state.abort.abort()
    }
    this.actors.clear()
    for (const abort of this.heroFalls.values()) abort.abort()
    this.heroFalls.clear()
    this.entered.clear()
    this.ran.clear()
    this.strolled.clear()
    this.strayed.clear()
    this.followed = []
    this.played.clear()
    this.showingKey = ""
    this.showingTurnId = ""
    this.showingParagraph = -1
  }

  private atKeyOf(castId: string): string | null {
    return this.actors.get(castId)?.atKey ?? null
  }

  private setActor(castId: string, next: ActorChoreographyState) {
    const prev = this.actors.get(castId)
    if (prev && prev.kind !== "idle" && (next.kind === "idle" || prev.abort !== next.abort)) {
      prev.abort.abort()
    }
    this.actors.set(castId, next)
  }

  private abortActor(castId: string, nextAtKey?: string | null) {
    const prev = this.actors.get(castId)
    const atKey = nextAtKey !== undefined ? nextAtKey : (prev?.atKey ?? null)
    if (prev && prev.kind !== "idle") prev.abort.abort()
    this.actors.set(castId, { kind: "idle", atKey })
  }

  private endProwl(key: string) {
    if (this.prowling.delete(key)) this.callbacks.onProwlingChange(key, false)
  }

  private cancelEstablishHold() {
    this.establishAbort?.abort()
    this.establishAbort = null
  }

  private reached(snap: ChoreographySnapshot, at: number, s: number): boolean {
    return snap.reading && snap.paragraph === at && snap.heard >= s
  }

  private toCome(snap: ChoreographySnapshot, at: number, s: number): boolean {
    return snap.reading && at >= 0 && (snap.paragraph < at || (snap.paragraph === at && snap.heard < s))
  }

  private syncTurnRing(ringedCastId: string | null) {
    if (this.lastTurnRing === ringedCastId) return
    this.lastTurnRing = ringedCastId
    this.stage.setTurn(ringedCastId)
  }

  private syncEquipment(readied: string, guarding: string, inHand: string) {
    if (this.lastReadied !== readied) {
      this.lastReadied = readied
      const kept = new Map<string, Ready | WeaponId>(readied ? JSON.parse(readied) : [])
      for (const c of this.stage.cast) {
        const what = kept.get(c.id) ?? c.holds
        this.stage.readyWeapon(c.id, what && what !== "away" ? what : null)
      }
    }
    if (this.lastGuarding !== guarding) {
      this.lastGuarding = guarding
      const ready = new Set<string>(guarding ? JSON.parse(guarding) : [])
      for (const c of this.stage.cast) this.stage.guard(c.id, ready.has(c.id))
    }
    if (this.lastInHand !== inHand) {
      this.lastInHand = inHand
      const hands = new Map<string, ObjectKind>(inHand ? JSON.parse(inHand) : [])
      for (const c of this.stage.cast) this.stage.keepObject(c.id, hands.get(c.id) ?? null)
    }
  }

  private syncEntrances(snap: ChoreographySnapshot) {
    const spot = (at: string | number[] | undefined) => (typeof at === "string" ? this.stage.set.marks[at]?.at : at) as [number, number] | undefined
    for (const e of snap.cues) {
      const home = this.stage.staging?.cast.find((c) => c.id === e.cast)
      const to = snap.spots.get(e.cast)?.at ?? spot(home?.at)
      const from = spot(e.from)
      if (!home || !to || !from) continue
      // An absent actor can enter and leave again without changing sets.
      if (!snap.exits.has(e.cast)) this.ran.delete(e.cast)
      const key = `${e.cast}:${e.at}`
      if (this.toCome(snap, e.at, e.s)) {
        this.entered.delete(key)
        const cur = this.actors.get(e.cast)
        if (cur?.kind === "entering" && cur.key === key) this.abortActor(e.cast)
        this.endProwl(key)
        this.stage.placeCast(e.cast, from, e.here ? home.facing : undefined)
        this.stage.setOnStage(e.cast, e.here)
      } else if (this.reached(snap, e.at, e.s) && !this.entered.has(key)) {
        this.entered.add(key)
        const abort = new AbortController()
        this.setActor(e.cast, { kind: "entering", key, atKey: this.atKeyOf(e.cast), abort })
        this.stage.placeCast(e.cast, from, to)
        this.stage.setOnStage(e.cast, true)
        const prowl = e.speed <= PROWL
        if (prowl) {
          this.prowling.add(key)
          this.callbacks.onProwlingChange(key, true)
          // Cut off however it is, by a step back, a fall, a walk or the stage going, the story moves on again.
          abort.signal.addEventListener("abort", () => this.endProwl(key), { once: true })
          const seconds = Math.hypot(to[0] - from[0], to[1] - from[1]) / e.speed + this.timers.revealMs / 1000 + 3
          void waitAbortable(seconds * 1000, abort.signal).then((ok) => {
            if (ok && !this.disposed) this.endProwl(key)
          })
        }
        void (async () => {
          if (e.shot || prowl) {
            const ok = await waitAbortable(this.timers.revealMs, abort.signal)
            if (!ok || this.disposed) {
              this.endProwl(key)
              return
            }
          }
          if (abort.signal.aborted || this.disposed || !this.entered.has(key)) {
            this.endProwl(key)
            return
          }
          const way = [...(e.via ?? []), to].map(spot)
          const lost = way.findIndex((p) => !p)
          const points = way.slice(0, lost < 0 ? undefined : lost).map((p) => ({ x: p![0], z: p![1] }))
          const arrived = await this.walkThrough(e.cast, points, { speed: e.speed, pace: e.sneak ? "sneak" : undefined }, () => !abort.signal.aborted)
          if (!arrived || lost >= 0) return
          const desired = this.desiredFacings.get(e.cast)
          if (desired?.fromStory) this.applyFacingGoal(e.cast, desired, facingGoalKey(desired))
          else {
            this.stage.faceCast(e.cast, home.facing)
            this.stage.lookCast(e.cast, null)
          }
          this.endProwl(key)
          if (this.actors.get(e.cast)?.kind === "entering") {
            this.actors.set(e.cast, { kind: "idle", atKey: this.atKeyOf(e.cast) })
          }
        })()
      } else if (!this.stage.isOnStage(e.cast)) {
        this.stage.setOnStage(e.cast, true)
        this.stage.placeCast(e.cast, to, home.facing)
      }
    }
  }

  // A landing can resolve the fall before the fallback timer. The timer still
  // handles off-screen deaths, missing clips and paragraphs without an attack.
  private fallDelay(snap: ChoreographySnapshot, id: string) {
    // A longbow's draw alone can take 1.5 s, before the arrow flies.
    const attack = snap.staged.get(snap.paragraph)?.some(e => !e.miss && e.effect &&
      [e.beat.target, ...(e.victims ?? []), ...(e.darts ?? [])].some(who => who && snap.castOf(who) === id))
    return attack ? this.timers.fallMs + this.timers.fxSettleMs + 1800 : this.timers.fallMs
  }

  private fallOnContact(id: string, snap: ChoreographySnapshot) {
    const state = this.actors.get(id)
    if (state?.kind === "falling") {
      state.abort.abort()
      this.stage.setDown(id, true, false, snap.exits.get(id)?.lands)
      this.actors.set(id, { kind: "idle", atKey: this.atKeyOf(id) })
    }
    if (this.heroFalls.has(id)) {
      this.heroFalls.get(id)?.abort()
      this.heroFalls.delete(id)
      this.stage.setDown(id, true)
    }
  }

  private syncExits(snap: ChoreographySnapshot) {
    // Cancel any falling timer for cast members no longer in exits.
    for (const [id, state] of this.actors) {
      if (state.kind === "falling" && !snap.exits.has(id)) this.abortActor(id)
    }
    for (const [id, e] of snap.exits) {
      const home = this.stage.staging?.cast.find((c) => c.id === id)
      if (this.toCome(snap, e.at, e.s)) {
        const at = snap.spots.get(id)?.at ?? home?.at
        const cur = this.actors.get(id)
        if (cur && (cur.kind === "exiting" || cur.kind === "falling")) this.abortActor(id)
        if ((this.ran.delete(id) || this.stage.isDown(id)) && at) this.stage.placeCast(id, at, home?.facing)
        this.stage.setOnStage(id, true)
        this.stage.setDown(id, false)
      } else if (!e.run) {
        if (!this.reached(snap, e.at, e.s)) {
          if (this.actors.get(id)?.kind === "falling") this.abortActor(id)
          this.stage.setDown(id, true, true, e.lands)
        } else if (!this.stage.isDown(id) && this.actors.get(id)?.kind !== "falling") {
          const abort = new AbortController()
          this.setActor(id, { kind: "falling", atKey: this.atKeyOf(id), abort })
          void waitAbortable(this.fallDelay(snap, id), abort.signal).then((ok) => {
            if (!ok || this.disposed) return
            this.stage.setDown(id, true, false, e.lands)
            if (this.actors.get(id)?.kind === "falling") {
              this.actors.set(id, { kind: "idle", atKey: this.atKeyOf(id) })
            }
          })
        }
      } else if (this.stage.isOnStage(id) && !this.ran.has(id)) {
        this.ran.add(id)
        const to = e.to ?? (this.reached(snap, e.at, e.s) ? wayOff(this.stage, id, snap.heroes) : null)
        if (!(this.reached(snap, e.at, e.s) && to)) {
          this.stage.setOnStage(id, false)
        } else {
          if (!e.sneak && e.speed >= PACE.hurry && home?.voice) this.stage.react(id, "retreat")
          const legs = [...(e.via ?? []), to].map((leg) => this.stage.point(leg))
          const abort = new AbortController()
          this.setActor(id, { kind: "exiting", atKey: this.atKeyOf(id), abort })
          void (async () => {
            this.stage.setLow(id, false)
            const gone = await this.walkThrough(id, this.wayOver(id, legs, 40), { speed: e.speed, pace: e.sneak ? "sneak" : undefined }, () => !abort.signal.aborted && this.ran.has(id))
            if (gone) {
              this.stage.setOnStage(id, false)
              if (this.actors.get(id)?.kind === "exiting") {
                this.actors.set(id, { kind: "idle", atKey: this.atKeyOf(id) })
              }
            }
          })()
        }
      }
    }
  }

  private syncHeroDown(snap: ChoreographySnapshot) {
    if (!snap.shown) return
    const activeHeroFalls = new Set<string>()
    for (const c of snap.shown.characters) {
      const id = c.type === "pc" ? castIdFor(this.stage.cast, c) : undefined
      if (!id || snap.exits.has(id) || !this.stage.isOnStage(id)) continue
      // The rules have already revived the hero. Hold the fall through the
      // binding, even when replaying just this encounter with no previous turn.
      const rescue = snap.paragraphs.findIndex(p => p.beats.some(b =>
        (b.kind === "action" || b.kind === "feature") && b.recovery?.kind === "rescue" && b.recovery.target === c.id))
      if (snap.reading && rescue >= snap.paragraph && rescue >= 0 && !isDead(c as never)) {
        if (!this.stage.isDown(id)) this.stage.setDown(id, true, true)
        continue
      }
      if (!isDown(c as never) || isDead(c as never)) {
        this.heroFalls.get(id)?.abort()
        this.heroFalls.delete(id)
        if (this.stage.isDown(id)) this.stage.setDown(id, false)
        continue
      }
      const at = snap.paragraphs.findLastIndex((p) =>
        p.beats.some(
          (b) =>
            (b.kind === "roll" && (b.attack?.target === c.id || b.harm?.some((h) => h.target === c.id && h.kind === "damage"))) ||
            (b.kind === "feature" && b.harm?.some((h) => h.target === c.id && h.kind === "damage"))
        )
      )
      if (at >= 0 && this.toCome(snap, at, 0)) {
        this.heroFalls.get(id)?.abort()
        this.heroFalls.delete(id)
        if (this.stage.isDown(id)) this.stage.setDown(id, false)
      } else if (!this.stage.isDown(id)) {
        if (at >= 0 && this.reached(snap, at, 0)) {
          activeHeroFalls.add(id)
          if (!this.heroFalls.has(id)) {
            const abort = new AbortController()
            this.heroFalls.set(id, abort)
            void waitAbortable(this.fallDelay(snap, id), abort.signal).then((ok) => {
              if (this.heroFalls.get(id) === abort) this.heroFalls.delete(id)
              if (ok && !this.disposed) this.stage.setDown(id, true)
            })
          }
        } else {
          this.heroFalls.get(id)?.abort()
          this.heroFalls.delete(id)
          this.stage.setDown(id, true, true)
        }
      }
    }
    for (const [id, abort] of this.heroFalls) {
      if (!activeHeroFalls.has(id)) {
        abort.abort()
        this.heroFalls.delete(id)
      }
    }
  }

  private syncStrolls(snap: ChoreographySnapshot) {
    if (!snap.reading) return
    for (const w of snap.walks) {
      const home = this.stage.staging?.cast.find((c) => c.id === w.cast)
      const spot = snap.spots.get(w.cast)?.at ?? home?.at
      if (!spot || !this.stage.isOnStage(w.cast)) continue
      const legs = [...(w.via ?? []), spot].map((leg) => this.stage.point(leg))
      if (this.toCome(snap, w.at, w.s)) {
        this.strolled.delete(w.cast)
        if (this.actors.get(w.cast)?.kind === "strolling") this.abortActor(w.cast)
        this.stage.placeCast(w.cast, w.from, [legs[0].x, legs[0].z])
      } else if (this.reached(snap, w.at, w.s) && !this.strolled.has(w.cast)) {
        this.strolled.add(w.cast)
        const abort = new AbortController()
        this.setActor(w.cast, { kind: "strolling", atKey: this.atKeyOf(w.cast), abort })
        this.stage.placeCast(w.cast, w.from, [legs[0].x, legs[0].z])
        void (async () => {
          const arrived = await this.walkThrough(w.cast, this.wayOver(w.cast, legs, 60), { speed: w.speed, pace: w.sneak ? "sneak" : undefined }, () => !abort.signal.aborted)
          if (arrived && this.actors.get(w.cast)?.kind === "strolling") {
            this.actors.set(w.cast, { kind: "idle", atKey: this.atKeyOf(w.cast) })
            this.applyDesiredFacing(w.cast)
          }
        })()
      } else if (!this.strolled.has(w.cast)) {
        this.strolled.add(w.cast)
        this.stage.placeCast(w.cast, spot)
      }
    }
  }

  private syncPositions(snap: ChoreographySnapshot) {
    if (!snap.shown) return
    const encounter = `${snap.shown.adventureId}:${snap.shown.encounterId}`
    const fresh = this.encounterKey !== encounter
    if (fresh) {
      this.encounterKey = encounter
      this.lastPositionTurnId = null
      this.lastPositionParagraph = -1
      for (const [id, state] of this.actors) {
        if (state.kind === "walking") this.abortActor(id, null)
        else this.actors.set(id, { ...state, atKey: null })
      }
      this.strayed.clear()
      this.followed = []
    }
    const jump = this.pendingJump?.turnId === snap.turnId && snap.isSameTurnAsShown ? this.pendingJump : null
    if (jump) this.pendingJump = null
    const replaying = this.pendingReplayTurnId !== null && this.pendingReplayTurnId === snap.turnId
    if (replaying) this.pendingReplayTurnId = null
    const rewound =
      replaying ||
      (snap.reading &&
        snap.turnId !== undefined &&
        snap.turnId === this.lastPositionTurnId &&
        snap.paragraph < this.lastPositionParagraph)
    if (snap.reading && snap.turnId !== undefined) {
      this.lastPositionTurnId = snap.turnId
      this.lastPositionParagraph = snap.paragraph
    }

    if (jump) {
      this.strayed.clear()
      this.followed = []
    } else if (rewound) this.unfollow(snap)

    const setOff: { id: string; leader: Leader; go: (follow?: Follow, behind?: string) => void }[] = []
    for (const [id, { character, at: to, y, path, segments, walked, teleport, pace }] of snap.spots) {
      if (jump) {
        const was = jump.where === "start" ? snap.priorCharacters?.find((c) => c.id === character)?.position : undefined
        const from: [number, number] = was ? [metres(was.x), metres(was.y)] : to
        const fromY = was ? (was.z !== undefined ? metres(was.z) : undefined) : y
        const fromKey = fromY !== undefined ? `${from[0]},${from[1]},${fromY}` : from.join()
        this.abortActor(id, fromKey)
        const cued = snap.cues.some((e) => e.cast === id && e.here && (this.toCome(snap, e.at, e.s) || this.reached(snap, e.at, e.s)))
        if (!cued && this.stage.isOnStage(id)) this.stage.placeCast(id, from, undefined, fromY)
        continue
      }
      const key = y !== undefined ? `${to[0]},${to[1]},${y}` : to.join()
      if (this.atKeyOf(id) === key) continue
      const cued = snap.cues.some((e) => e.cast === id && e.here && (this.toCome(snap, e.at, e.s) || this.reached(snap, e.at, e.s)))
      if (fresh || !this.stage.isOnStage(id) || cued) {
        const cur = this.actors.get(id)
        this.actors.set(id, cur ? { ...cur, atKey: key } : { kind: "idle", atKey: key })
        if (cued) continue
        if (this.stage.isOnStage(id) && !(snap.reading && snap.walks.some((w) => w.cast === id))) this.stage.placeCast(id, to, undefined, y)
        continue
      }
      if (rewound) {
        this.strayed.delete(id)
        this.abortActor(id, key)
        if (this.stage.isOnStage(id) && !(snap.reading && snap.walks.some((w) => w.cast === id))) this.stage.placeCast(id, to, undefined, y)
        continue
      }
      let from = walked ? -1 : snap.paragraphs.findLastIndex((p) => p.beats[0]?.by.character === character)
      while (
        from > 0 &&
        snap.paragraphs[from - 1].beats[0]?.by.character === character &&
        snap.paragraphs[from - 1].beats[0]?.by.step === snap.paragraphs[from].beats[0]?.by.step
      )
        from--
      if (this.toCome(snap, from, 0)) continue
      const strayed = this.strayed.delete(id)

      if (teleport) {
        this.abortActor(id, key)
        this.stage.placeCast(id, to, undefined, y)
        continue
      }

      // A MoveBeat's rounded starting point can differ from the unrounded floor position by a few millimetres:
      // treat sub-2cm differences (horizontally and vertically) as already there instead of launching a walk.
      const curNow = { ...this.stage.castAt(id) }
      const sameVert = y === undefined || Math.abs(y - (curNow.y ?? 0)) < 0.02
      if (Math.hypot(to[0] - curNow.x, to[1] - curNow.z) < 0.02 && sameVert) {
        if (this.actors.get(id)?.kind === "walking") {
          this.abortActor(id, key)
          this.stage.placeCast(id, to, undefined, y)
        } else {
          const cur = this.actors.get(id)
          this.actors.set(id, cur ? { ...cur, atKey: key } : { kind: "idle", atKey: key })
        }
        continue
      }

      this.strolled.add(id)
      const abort = new AbortController()
      this.setActor(id, { kind: "walking", atKey: key, abort })
      const go = async (follow?: Follow, behind?: string) => {
        // Follow the rules engine's resolved 3D waypoints and traversal segments verbatim —
        // never re-route through Stage.route() or silently detour around a climbed window/obstacle.
        const steps: WalkPoint[] =
          path && path.length >= 2
            ? path.slice(1).map((p, i) => {
                const seg = segments?.find((s) => s.fromIndex <= i && s.toIndex >= i + 1)
                return {
                  ...p,
                  ...(seg
                    ? { traversal: { method: seg.method, ...(seg.animation ? { animation: seg.animation } : {}), ...(seg.peakZ !== undefined ? { peakY: metres(seg.peakZ) } : {}) } }
                    : {}),
                }
              })
            : this.stage.route(id, { x: to[0], z: to[1] }, Number.POSITIVE_INFINITY).map((p) => ({ ...p, ...(y !== undefined ? { y } : {}) }))
        // One the formation had drawn off joins the engine's way where they can, since they do not stand at its start.
        const points = strayed && path && path.length >= 2 ? this.joinWay(id, path[0], steps) : steps
        // The camera frames whoever goes first by the way they are about to go. The stage turns their body there.
        const first = points.find((p) => Math.hypot(p.x - curNow.x, p.z - curNow.z) > 0.05)
        if (first && !follow?.delay) this.stage.faceCast(id, [first.x, first.z])
        const arrived = await this.walkThrough(
          id,
          points,
          { ...(pace ? { speed: PACE[pace], pace: pace === "sneak" ? "sneak" : undefined } : {}), ...(follow?.delay ? follow : {}) },
          () => !abort.signal.aborted
        )
        if (!arrived) return
        const now = this.stage.castAt(id)
        const offVert = y !== undefined && Math.abs(y - (now.y ?? 0)) > 0.05
        if (Math.hypot(to[0] - now.x, to[1] - now.z) > 0.05 || offVert) this.stage.placeCast(id, to, undefined, y)
        const latest = this.latest
        const view = latest?.reading ? latest.beatsView : null
        if (view && (("subject" in view && view.subject === id) || ("pair" in view && view.pair.includes(id)))) {
          const shot = shotFor(this.stage, view, latest?.heroes ?? [])
          if (shot) this.stage.shot(shot, { follow: "pair" in view ? view.pair : [] })
        }
        if (this.actors.get(id)?.kind === "walking") {
          this.actors.set(id, { kind: "idle", atKey: key })
          if (!this.applyDesiredFacing(id) && behind) this.faceWith(id, behind)
        }
      }
      const leader: Leader = { id, character, from: { x: curNow.x, y: curNow.y ?? 0, z: curNow.z }, to, y, path, segments, pace }
      setOff.push({ id, leader, go: (follow, behind) => void go(follow, behind).catch((error) => this.callbacks.onError(`Could not draw the move: ${String(error)}`)) })
    }
    // A party that goes somewhere together outside a fight does not march in step: whoever is acting leads, and the
    // rest come a moment behind and turn to what the leader turns to.
    const party = snap.guarding && snap.guarding !== "[]" ? [] : setOff.filter((s) => snap.heroes.includes(s.id))
    party.sort((a, b) => Number(b.id === snap.actorCastId) - Number(a.id === snap.actorCastId))
    const follows = party.length > 1 ? partyFollow(party.map((s) => s.id)) : []
    // One who goes alone has the idle rest of the party come along behind. Worked out before anyone has moved.
    const combat = (!!snap.guarding && snap.guarding !== "[]") || inCombat(snap.shown as never)
    const followers = !combat && party.length === 1 ? this.followersOf(snap, party[0].leader, new Set(setOff.map((s) => s.id))) : []
    for (const s of setOff) {
      const i = follows.length ? party.indexOf(s) : -1
      s.go(follows[i], i >= 0 ? party[0].id : undefined)
    }
    for (const f of followers) this.follow(snap, f, party[0].id)
    if (combat) this.returnStrayed(snap)

    for (const c of snap.shown.characters) {
      const id = castIdFor(this.stage.cast, c)
      if (!id) continue
      const spot = snap.spots.get(id)
      const spotKey = spot ? (spot.y !== undefined ? `${spot.at[0]},${spot.at[1]},${spot.y}` : spot.at.join()) : undefined
      const low = keptLow(c) && (!spot || this.atKeyOf(id) === spotKey)
      if (low !== this.stage.isLow(id)) this.stage.setLow(id, low, fresh)
    }
  }

  // Which companions come along behind a hero who walks off alone outside a fight, and the way each goes. None for a
  // short walk, one made in hiding, or one that climbs, jumps or swims.
  private followersOf(snap: ChoreographySnapshot, leader: Leader, moving: ReadonlySet<string>): Following[] {
    const [x, z] = leader.to
    const to = { x, z }
    if (Math.hypot(x - leader.from.x, z - leader.from.z) <= FOLLOW_OVER) return []
    if (leader.pace === "sneak" || leader.segments?.some((s) => !onFoot(s))) return []
    const characters = snap.shown?.characters ?? []
    const led = characters.find((c) => c.id === leader.character)
    if (!led || keptLow(led)) return []

    // The story's own walks this turn. Two heroes who each have one in the same paragraph have settled who goes where.
    const trails = snap.isSameTurnAsShown ? moveTrails(snap.paragraphs) : new Map<string, TrailMove[]>()
    const now = snap.reading ? snap.paragraph : Number.POSITIVE_INFINITY
    const at = trails.get(leader.character)?.findLast((m) => m.at <= now)?.at ?? now
    const alsoMoves = (c: ChoreographyCharacter) => c.id !== leader.character && c.type === "pc" && trails.get(c.id)?.some((m) => m.at === at)
    if (characters.some(alsoMoves)) return []

    const companions: Standing[] = []
    for (const c of characters) {
      const id = castIdFor(this.stage.cast, c)
      if (!id || id === leader.id || !snap.heroes.includes(id) || moving.has(id)) continue
      if (this.mayFollow(snap, c, id, at, trails.get(c.id))) companions.push({ id, x: this.stage.castAt(id).x, z: this.stage.castAt(id).z })
    }
    if (!companions.length) return []

    // Someone still walking is counted where they are going.
    const occupied: Standing[] = this.stage.cast
      .filter((c) => c.id !== leader.id && this.stage.isOnStage(c.id) && !companions.some((m) => m.id === c.id))
      .map((c) => {
        const going = moving.has(c.id) || this.actorState(c.id).kind !== "idle" ? snap.spots.get(c.id)?.at : undefined
        return { id: c.id, x: going?.[0] ?? c.x, z: going?.[1] ?? c.z }
      })

    // The leader's way, and the floor at its end. A set whose floor cannot be read there is taken as level.
    const trail: WalkPoint[] = [leader.from, ...(leader.path && leader.path.length >= 2 ? leader.path.slice(1) : this.stage.route(leader.id, to, Number.POSITIVE_INFINITY))]
    let floor = leader.from.y
    trail.slice(1).forEach((p, i) => (floor = this.heightFrom({ ...trail[i], y: floor }, p)))
    floor = leader.y ?? floor
    const level = !this.floorNear(to, floor)
    const from = trail.findLast((p) => Math.hypot(p.x - x, p.z - z) >= 1) ?? leader.from

    const isClear = (px: number, pz: number) => {
      const p = { x: px, z: pz }
      if (!this.straight(leader.id, to, p) || !(level || this.floorNear(p, floor))) return false
      // Room for a body all round, so no one stands in a wall or half off a pier.
      for (let i = 0; i < 8; i++) {
        const edge = { x: px + Math.sin((i * Math.PI) / 4) * BODY, z: pz + Math.cos((i * Math.PI) / 4) * BODY }
        if (!this.straight(leader.id, p, edge) || !(level || this.floorNear(edge, floor))) return false
      }
      return true
    }

    // One who cannot get to their place stays where they are, and the rest are placed again round them.
    for (;;) {
      const steps = followFormation({ leaderId: leader.id, leaderFrom: from, leaderTo: to, companions, occupied, isClear })
      const out: Following[] = []
      const cut = steps.find((s) => {
        const way = this.wayBehind(s.id, { x: s.to[0], z: s.to[1] }, trail, level)
        if (way) out.push({ ...s, way, pace: leader.pace, paragraph: at })
        return !way
      })
      if (!cut) return out
      occupied.push(...companions.splice(companions.findIndex((c) => c.id === cut.id), 1))
    }
  }

  // Whether a companion is free to come along: up, in plain sight, on their feet, and with nothing of their own to do
  // here or walk of their own still to come this turn.
  private mayFollow(snap: ChoreographySnapshot, c: ChoreographyCharacter, id: string, at: number, trail: readonly TrailMove[] | undefined): boolean {
    if (!this.stage.isOnStage(id) || this.stage.isDown(id) || this.stage.isLow(id)) return false
    if (isDead(c as never) || c.fled || keptLow(c) || c.rollRequired || cannotMove(c as never)) return false
    const state = this.actorState(id)
    if (!state.atKey || (state.kind !== "idle" && !(state.kind === "walking" && this.strayed.has(id)))) return false
    if (snap.exits.has(id) || snap.cues.some((e) => e.cast === id && e.at >= at) || (snap.reading && snap.walks.some((w) => w.cast === id && w.at >= at))) return false
    if (trail?.some((m) => m.at >= at)) return false
    if (snap.paragraphs[at]?.beats.some((b) => b.kind === "action" && b.actor === c.id)) return false
    // A walk leaves the seat behind, so one still at their first place is still in it.
    const home = this.stage.staging?.cast.find((m) => m.id === id)
    if (home?.seated) {
      const seat = this.stage.point(home.at)
      const me = this.stage.castAt(id)
      if (Math.hypot(me.x - seat.x, me.z - seat.z) < 0.1) return false
    }
    return true
  }

  // Walks a companion to their place behind the leader. Nothing waits on it: the story goes on meanwhile.
  private follow(snap: ChoreographySnapshot, f: Following, leader: string) {
    const { x, y, z, ry } = this.stage.castAt(f.id)
    this.followed = this.followed.filter((e) => e.turnId === snap.turnId)
    this.followed.push({ id: f.id, turnId: snap.turnId, paragraph: f.paragraph, from: { x, y, z, ry } })
    this.strayed.add(f.id)
    this.walkStrayed(f.id, f.way, { ...(f.pace ? { speed: PACE[f.pace] } : {}), delay: f.delay, tempo: f.tempo }, () => {
      if (!this.applyDesiredFacing(f.id) && !this.faceWith(f.id, leader)) this.stage.faceCast(f.id, f.face)
    })
  }

  // A fight is measured from where the engine has everyone, so whoever the formation drew off goes back there.
  private returnStrayed(snap: ChoreographySnapshot) {
    for (const id of this.strayed) {
      const spot = snap.spots.get(id)
      if (!spot || snap.exits.has(id) || !this.stage.isOnStage(id) || this.stage.isDown(id)) continue
      this.strayed.delete(id)
      const to = { x: spot.at[0], z: spot.at[1] }
      const way = this.stage.route(id, to, Number.POSITIVE_INFINITY)
      const end = way.at(-1)
      if (!end || Math.hypot(end.x - to.x, end.z - to.z) > 0.05) {
        this.abortActor(id)
        this.stage.placeCast(id, spot.at, undefined, spot.y)
      } else this.walkStrayed(id, way, { speed: PACE.hurry }, () => {
        if (spot.y !== undefined) this.stage.placeCast(id, spot.at, undefined, spot.y)
        this.applyDesiredFacing(id)
      })
    }
  }

  private walkStrayed(id: string, way: readonly WalkPoint[], how: { speed?: number; delay?: number; tempo?: number }, arrive: () => void) {
    const abort = new AbortController()
    // The engine has not moved them, so what it last said of them stands.
    this.setActor(id, { kind: "walking", atKey: this.atKeyOf(id) ?? "", abort })
    void this.walkThrough(id, way, how, () => !abort.signal.aborted)
      .then((arrived) => {
        if (!arrived) return
        this.actors.set(id, { kind: "idle", atKey: this.atKeyOf(id) })
        arrive()
      })
      .catch((error) => this.callbacks.onError(`Could not draw the move: ${String(error)}`))
  }

  // Stepping back in a turn puts whoever came along after the paragraph now on screen back where they stood.
  private unfollow(snap: ChoreographySnapshot) {
    const undone = this.followed.filter((e) => e.turnId === snap.turnId && e.paragraph > snap.paragraph)
    this.followed = this.followed.filter((e) => !undone.includes(e))
    // The latest first, so the earliest place is the one they end on.
    for (const { id, from } of undone.reverse()) {
      if (!this.stage.isOnStage(id)) continue
      this.abortActor(id)
      this.stage.placeCast(id, [from.x, from.z], (from.ry * 180) / Math.PI, from.y)
      const spot = snap.spots.get(id)?.at
      if (spot && Math.hypot(spot[0] - from.x, spot[1] - from.z) < 0.05) this.strayed.delete(id)
      else this.strayed.add(id)
    }
  }

  // Whether nothing solid lies between two points.
  private straight(id: string, from: Ground, to: Ground): boolean {
    const way = this.stage.route(id, to, Number.POSITIVE_INFINITY, from)
    return way.length === 1 && Math.hypot(way[0].x - to.x, way[0].z - to.z) < 0.02
  }

  private heightFrom(from: { x: number; y: number; z: number }, to: Ground): number {
    return this.stage.floorHeight?.(from, to) ?? from.y
  }

  // Whether there is a floor at a point, near a height. The stage gives back the height it was asked from where it finds
  // none, as over water, so it is asked from three, which between them reach RISE either way.
  private floorNear(p: Ground, y: number): boolean {
    return [0, 0.2, -0.2].some((off) => {
      const found = this.heightFrom({ ...p, y: y + off }, p)
      return found !== y + off && Math.abs(found - y) <= RISE
    })
  }

  // Whether there is a floor all along a way. A gap of one tread is stepped over.
  private floored(from: { x: number; y?: number; z: number }, way: readonly Ground[]): boolean {
    let at = { x: from.x, y: from.y ?? 0, z: from.z }
    let missed = 0
    for (const p of way) {
      const start = at
      const treads = Math.ceil(Math.hypot(p.x - start.x, p.z - start.z) / TREAD)
      for (let i = 1; i <= treads; i++) {
        const next = { x: start.x + ((p.x - start.x) * i) / treads, z: start.z + ((p.z - start.z) * i) / treads }
        missed = this.floorNear(next, at.y) ? 0 : missed + 1
        if (missed > 1) return false
        at = { ...next, y: this.heightFrom(at, next) }
      }
    }
    return true
  }

  // A companion's way to their place: straight there or through a door, else round by the way the leader went. Null when
  // neither gets there. `level` is for a set whose floor cannot be read.
  private wayBehind(id: string, to: Ground, trail: readonly WalkPoint[], level: boolean): WalkPoint[] | null {
    const me = this.stage.castAt(id)
    const wayTo = (p: Ground) => {
      const way = this.stage.route(id, p, Number.POSITIVE_INFINITY)
      const end = way.at(-1)
      return end && Math.hypot(end.x - p.x, end.z - p.z) < 0.02 ? way : null
    }
    const dry = (way: WalkPoint[]) => level || this.floored(me, way)
    const direct = wayTo(to)
    if (direct && dry(direct)) return direct
    const ground = trail.map(({ x, z }) => ({ x, z }))
    for (let i = ground.length - 2; i >= 0; i--) {
      const head = wayTo(ground[i])
      if (!head) continue
      // Off the leader's way before its end where that is open, so they do not walk through the leader.
      const last = ground[ground.length - 2]
      const way = [...head, ...ground.slice(i + 1, this.straight(id, last, to) ? -1 : undefined), to]
      if (dry(way)) return way
    }
    return null
  }

  // The engine's way for one who does not stand at its start: from the furthest point of it they can walk straight to,
  // short of any climb or jump, else from its start.
  private joinWay(id: string, start: SpotWaypoint, steps: WalkPoint[]): WalkPoint[] {
    const leap = steps.findIndex((p) => !onFoot(p.traversal))
    const me = this.stage.castAt(id)
    const level = !this.floorNear(me, me.y ?? 0)
    for (let i = (leap < 0 ? steps.length : leap) - 1; i >= 0; i--) {
      if (!this.stage.reach(id, steps[i], Number.POSITIVE_INFINITY).blocked && (level || this.floored(me, [steps[i]]))) return steps.slice(i)
    }
    return [...this.wayOver(id, [start], Number.POSITIVE_INFINITY), ...steps]
  }

  private resetFacings() {
    for (const abort of this.facingTimers.values()) abort.abort()
    this.facingTimers.clear()
    for (const id of this.storyFacedIds) this.appliedFacingKeys.delete(id)
    this.forceInstantFacing = true
  }

  private cancelFacingTimer(id: string) {
    const prev = this.facingTimers.get(id)
    if (prev) {
      prev.abort()
      this.facingTimers.delete(id)
    }
  }

  private applyFacingGoal(id: string, goal: CastFacingGoal, key: string) {
    this.cancelFacingTimer(id)
    this.appliedFacingKeys.set(id, key)
    if (goal.fromStory) this.storyFacedIds.add(id)
    else this.storyFacedIds.delete(id)
    if (goal.body !== null) this.stage.faceCast(id, goal.body)
    this.stage.lookCast(id, goal.gaze)
  }

  private applyDesiredFacing(id: string): boolean {
    if (this.disposed || !this.stage.isOnStage(id) || this.stage.isDown(id)) return false
    const goal = this.desiredFacings.get(id)
    if (!goal || !goal.fromStory) return false
    this.applyFacingGoal(id, goal, facingGoalKey(goal))
    return true
  }

  // Turns one of a party, come to a place with nothing of their own to face there, to what the leader attends to: whom
  // or what the story turns the leader to, else the nearest person there who is not one of the party. With neither, they
  // look the way they came in. False when there was nothing to turn to.
  private faceWith(id: string, leader: string): boolean {
    if (this.disposed || !this.stage.isOnStage(id) || this.stage.isDown(id)) return false
    const led = this.desiredFacings.get(leader)
    const told = led?.fromStory ? (led.gaze ?? led.body) : null
    const me = this.stage.castAt(id)
    const heroes = this.latest?.heroes ?? []
    const near = this.stage.cast
      .filter((c) => c.id !== id && !heroes.includes(c.id) && this.stage.isOnStage(c.id) && !this.stage.isDown(c.id) && !this.stage.isLow(c.id) && this.stage.sameRoom(id, c.id))
      .map((c) => ({ id: c.id, far: Math.hypot(c.x - me.x, c.z - me.z) }))
      .filter((c) => c.far <= MAX_ACTION_LISTEN_DIST)
      .sort((a, b) => a.far - b.far)[0]?.id
    const focus = told !== null && typeof told !== "number" && told !== id ? told : near
    if (!focus) return false
    this.stage.faceCast(id, focus)
    // Held as the facing they have now, till the story gives them another or is stepped back.
    const goal = this.desiredFacings.get(id)
    if (goal) this.appliedFacingKeys.set(id, facingGoalKey(goal))
    this.storyFacedIds.add(id)
    return true
  }

  // The way through several places in turn, each reached round what is solid, as the points to walk.
  private wayOver(id: string, legs: readonly { x: number; z: number }[], budget: number): WalkPoint[] {
    const out: WalkPoint[] = []
    for (const leg of legs) out.push(...this.stage.route(id, leg, budget, out.at(-1)))
    return out
  }

  // Walks a cast member through points in turn without a stop between them. False when they are called off on the way.
  private async walkThrough(
    id: string,
    points: readonly WalkPoint[],
    { delay, ...how }: { speed?: number; pace?: "sneak"; delay?: number; tempo?: number },
    going: () => boolean
  ): Promise<boolean> {
    const apart = (a: { x: number; y?: number; z: number }, b: WalkPoint) => Math.hypot(b.x - a.x, b.z - a.z) >= 0.02 || (b.y !== undefined && Math.abs(b.y - (a.y ?? 0)) >= 0.02)
    let wait = delay
    for (let i = 0; i < points.length; i++) {
      if (!going() || this.disposed) return false
      const p = points[i]
      if (!p.traversal && !apart(this.stage.castAt(id), p)) continue
      const next = points.slice(i + 1).find((n) => n.traversal || apart(p, n))
      await this.stage.moveCast(id, [p.x, p.z], {
        ...how,
        ...(wait ? { delay: wait } : {}),
        ...(p.y !== undefined ? { y: p.y } : {}),
        ...(p.traversal ? { traversal: p.traversal } : {}),
        ...(next ? { next: { to: [next.x, next.z], y: next.y, traversal: next.traversal } } : {}),
      })
      wait = undefined
    }
    return going() && !this.disposed
  }

  private syncFacing(snap: ChoreographySnapshot) {
    const encounter = snap.shown ? `${snap.shown.adventureId}:${snap.shown.encounterId}` : null
    const fresh = encounter !== this.facingEncounterKey
    if (fresh) {
      this.facingEncounterKey = encounter
      this.lastFacingTurnId = undefined
      this.lastFacingParagraph = -1
      this.resetFacings()
    }
    const rewound =
      snap.reading &&
      snap.turnId !== undefined &&
      snap.turnId === this.lastFacingTurnId &&
      snap.paragraph < this.lastFacingParagraph
    if (snap.reading && snap.turnId !== undefined) {
      this.lastFacingTurnId = snap.turnId
      this.lastFacingParagraph = snap.paragraph
    }
    const instant = fresh || rewound || this.forceInstantFacing || !snap.reading
    this.forceInstantFacing = false

    const hiddenCastIds = new Set<string>()
    for (const c of snap.shown?.characters ?? []) {
      if (isHidden(c as never)) {
        const cid = castIdFor(this.stage.cast, c)
        if (cid) hiddenCastIds.add(cid)
      }
    }

    const goals = resolveCastFacings({
      cast: this.stage.cast,
      earlierBeats: snap.earlierBeats,
      paragraphs: snap.paragraphs,
      reading: snap.reading,
      paragraph: snap.paragraph,
      heard: snap.heard,
      sentenceAt: snap.sentenceAt,
      castOf: snap.castOf,
      isOnStage: (id) => this.stage.isOnStage(id),
      isDown: (id) => this.stage.isDown(id),
      isHiddenCast: (id) => hiddenCastIds.has(id),
      sameRoom: (a, b) => this.stage.sameRoom(a, b),
      hasMark: (id) => id in this.stage.set.marks,
    })
    this.desiredFacings = goals

    for (const [id, goal] of goals) {
      if (!this.stage.isOnStage(id) || this.stage.isDown(id)) {
        this.cancelFacingTimer(id)
        this.stage.lookCast(id, null)
        continue
      }
      if (this.actorState(id).kind !== "idle") {
        this.cancelFacingTimer(id)
        continue
      }
      const key = facingGoalKey(goal)
      if (this.appliedFacingKeys.get(id) === key) continue
      // Don't overwrite initial staging facing on the first idle frame if no story beat has turned this actor yet.
      if (!goal.fromStory && !this.storyFacedIds.has(id)) {
        this.appliedFacingKeys.set(id, key)
        continue
      }
      const lag = !instant && goal.fromStory && goal.isListener ? this.timers.listenLagMs : 0
      if (lag <= 0) {
        this.applyFacingGoal(id, goal, key)
      } else {
        this.cancelFacingTimer(id)
        const abort = new AbortController()
        this.facingTimers.set(id, abort)
        void waitAbortable(lag, abort.signal).then((ok) => {
          if (this.facingTimers.get(id) === abort) this.facingTimers.delete(id)
          if (!ok || this.disposed || this.actorState(id).kind !== "idle") return
          const latestGoal = this.desiredFacings.get(id)
          if (!latestGoal || facingGoalKey(latestGoal) !== key) return
          if (!this.stage.isOnStage(id) || this.stage.isDown(id)) return
          this.applyFacingGoal(id, latestGoal, key)
        })
      }
    }
  }

  private actorFrameKey(snap: ChoreographySnapshot): string {
    const partnerId = snap.actorCastId ? this.desiredFacings.get(snap.actorCastId)?.partner : undefined
    return `${snap.actorId ?? ""}:${partnerId ?? ""}:${snap.reading}:${snap.holding}`
  }

  private syncCamera(snap: ChoreographySnapshot) {
    // A focus moment that starts, or turns to a new target, pulls every player's camera to one shot, out of an orbit
    // of their own and off their hero alike. They may look around again after it. Someone coming on with a shot of their own
    // is seen first, as when the city watch breaks in on a quarrel, and the focus waits for the next paragraph.
    const entering = snap.reading && Boolean(snap.arriving?.shot)
    if (snap.focus && !entering && snap.focus.key !== this.lastFocusKey) {
      this.lastFocusKey = snap.focus.key
      const shot = shotFor(this.stage, snap.focus.aim, snap.heroes)
      if (shot) {
        this.cancelEstablishHold()
        this.stage.shot(shot, { duration: FOCUS_HOLD, move: SETTLE })
        this.cameraPhase = { phase: "focus", focusKey: snap.focus.key, at: `${snap.turnId}:${snap.paragraph}`, until: Date.now() + this.timers.focusMs }
        this.lastShotSig = null
        if (!snap.reading) this.lastActorFrameKey = this.actorFrameKey(snap)
        return
      }
    }
    if (!snap.focus) this.lastFocusKey = null
    // A sync on the same paragraph while the focus shot is still moving, such as the narrator reaching its next
    // sentence, leaves it be. A new paragraph, or reading's end, frames as usual.
    const phase = this.cameraPhase
    if (phase.phase === "focus" && snap.reading && phase.at === `${snap.turnId}:${snap.paragraph}` && phase.until > Date.now()) return
    if (!snap.reading) {
      this.cancelEstablishHold()
      this.lastShotSig = null
      this.openingFramedAt = null
      const partnerId = snap.actorCastId ? this.desiredFacings.get(snap.actorCastId)?.partner : undefined
      const actorKey = this.actorFrameKey(snap)
      if (actorKey !== this.lastActorFrameKey) {
        this.lastActorFrameKey = actorKey
        if (snap.actorCastId && !snap.holding) {
          const pairShot = partnerId ? conversationalActorShot(this.stage, snap.actorCastId, partnerId) : null
          if (pairShot && partnerId) {
            this.stage.shot(pairShot, { follow: [snap.actorCastId, partnerId], move: { push: 0.04, seconds: 10 } })
          } else {
            const h = this.stage.cast.find((c) => c.id === snap.actorCastId)?.height ?? 1.7
            this.stage.shot(
              { subject: snap.actorCastId, distance: Math.min(3.6, Math.max(2.4, h * 1.9)), angle: 18, height: h * 0.9 + 0.15, lookHeight: h * 0.62, fov: 45, orbit: 1.5, sweep: 8 },
              { move: { push: 0.04, seconds: 10 } }
            )
          }
          this.cameraPhase = { phase: "actor", actorId: snap.actorCastId }
        }
      }
      return
    }
    this.lastActorFrameKey = null

    const opening = this.stage.staging?.opening
    const wideOpening = opening?.from ?? this.stage.staging?.shot
    const preview = !snap.started
    const replayingOpening = this.replayOpeningTurnId !== null && this.replayOpeningTurnId === snap.turnId
    if (preview) {
      if (replayingOpening && snap.paragraph === snap.openingAt && wideOpening) {
        this.stage.shot(wideOpening, { instant: true })
        this.cameraPhase = { phase: "preview" }
        return
      }
      if (this.hasFramedLive || this.cameraPhase.phase === "preview") return
    }
    if (replayingOpening && !preview) this.replayOpeningTurnId = null

    let cut = !this.hasFramedLive
    if (preview) this.cameraPhase = { phase: "preview" }
    else this.hasFramedLive = true

    const hereKey = `${snap.turnId}:${snap.paragraph}`
    const arrived = this.pendingReframeTurnId === snap.turnId
    if (arrived && !preview) this.pendingReframeTurnId = null

    const composeCtx = (): ComposeContext => {
      const cast = this.stage.cast.filter((c) => this.stage.isOnStage(c.id))
      return {
        cast,
        clear: (from, at) => !this.stage.reach(from.id, at, Math.hypot(at.x - from.x, at.z - from.z) + 0.1).blocked,
        sees: (lens, height, spots) => this.stage.sees(lens, height, spots),
      }
    }

    const runShot = (
      current: ChoreographySnapshot,
      which: Parameters<Stage["shot"]>[0],
      take: Take | null,
      isCut: boolean,
      isPreview: boolean,
      follow: string[] = take?.follow ?? [],
      minDuration = 0,
      planted = take?.planted
    ) => {
      if (isPreview) {
        this.stage.shot(take ? which : alive(which, current.paragraph), { instant: true })
        return
      }
      const sig = `${current.turnId}:${current.paragraph}:${JSON.stringify(which)}`
      if (!isCut && !take?.cut && this.lastShotSig === sig) {
        this.callbacks.traceLine?.(`shot p${current.paragraph} repeat skipped`)
        return
      }
      this.lastShotSig = sig
      this.callbacks.logShot?.(current.turnId, current.paragraph, typeof which === "string" ? which : (take?.label ?? "view"), isCut || !!take?.cut)
      const cast = this.stage.cast.filter((c) => this.stage.isOnStage(c.id))
      this.callbacks.traceShot?.(this.stage, current.paragraph, which, take, cast, current.text[current.paragraph])
      this.stage.shot(take ? which : alive(which, current.paragraph), {
        instant: isCut || !!take?.cut,
        follow,
        duration: Math.max(take?.duration ?? 2600, minDuration),
        ease: take?.ease ?? (minDuration > 0 ? "glide" : undefined),
        move: take ? take.move : SETTLE,
        impact: take?.impact,
        light: take?.light,
        take: take?.label,
        portrait: take?.portrait,
        planted,
      })
      this.cameraPhase = { phase: "paragraph", turnId: current.turnId, paragraph: current.paragraph, sig }
    }

    const frameParagraph = (current: ChoreographySnapshot, isCut: boolean, isPreview: boolean, didArrive: boolean, minDuration = 0) => {
      const rawTake = current.plan ? compose(current.plan, composeCtx()) : null
      const take =
        rawTake && minDuration > 0
          ? { ...rawTake, cut: false, duration: Math.max(rawTake.duration, minDuration), ease: rawTake.ease === "snap" ? ("glide" as const) : rawTake.ease }
          : rawTake
      if (current.departing?.shot) return runShot(current, current.departing.shot, take, isCut, isPreview, undefined, minDuration)
      const enters = current.arriving
      if (enters?.shot && !(take && enters.speed <= PROWL)) {
        // Several coming on together would each pull the camera along, so it holds its ground for them.
        const together = current.cues.filter((e) => e.shot === enters.shot && e.at === enters.at && e.s === enters.s).length > 1
        return runShot(current, enters.shot, take, isCut, isPreview, undefined, minDuration, together || take?.planted)
      }
      if (take) return runShot(current, take.shot, take, isCut, isPreview, undefined, minDuration)
      if (current.lead) {
        const shot = { distance: 5, angle: 18, height: 1.7, lookHeight: 1.1, fov: 45 }
        const leader = this.stage.cast.find((c) => c.id === current.lead)
        return runShot(current, leader ? speakerShot(leader, shot) : { subject: current.lead, ...shot }, null, isCut, isPreview, [], minDuration)
      }
      const view = current.beatsView
      if (!view) {
        if (didArrive && this.stage.staging?.shot) return runShot(current, this.stage.staging.shot, null, isCut, isPreview, [], minDuration)
        if (!isPreview && !isCut) this.stage.circleOn(current.paragraph % 2 ? -3 : 3, 12)
        if (!isPreview) this.cameraPhase = { phase: "paragraph", turnId: current.turnId, paragraph: current.paragraph, sig: this.lastShotSig }
        return
      }
      const shot = shotFor(this.stage, view, current.heroes)
      if (shot) runShot(current, shot, null, isCut, isPreview, "pair" in view ? view.pair : [], minDuration)
    }

    // Universal wide opening cadence: open and pause on the scene's wide shot (`opening.from ?? staging.shot`) while
    // the opening narration begins reading, then slowly transition/orbit into `opening.to` or the opening paragraph's
    // framing (or gently orbit the wide shot if there is no closer framing).
    if ((cut || preview || replayingOpening) && snap.paragraph === snap.openingAt && !snap.departing?.shot && !snap.arriving?.shot) {
      const party = snap.heroes.filter((id) => this.stage.isOnStage(id))
      const fallbackWide = !wideOpening && party.length ? compose({ moment: { kind: "establish", party }, side: snap.plan?.side ?? 1, variant: 0 }, composeCtx()) : null
      const startShot = wideOpening ?? fallbackWide?.shot
      if (startShot) {
        this.stage.shot(startShot, { instant: true })
        if (preview) {
          this.cameraPhase = { phase: "preview" }
          return
        }
        this.cancelEstablishHold()
        const holdMs = this.customEstablishMs ? this.timers.establishMs : (opening?.hold ?? this.timers.establishMs)
        const until = Date.now() + holdMs
        this.cameraPhase = { phase: "establish_hold", at: hereKey, until }
        const abort = new AbortController()
        this.establishAbort = abort
        void waitAbortable(holdMs, abort.signal).then((ok) => {
          if (!ok || this.disposed || !this.latest?.reading) return
          this.establishAbort = null
          const cur = this.latest
          const curKey = `${cur.turnId}:${cur.paragraph}`
          if (curKey !== hereKey) {
            frameParagraph(cur, false, false, false)
            return
          }
          if (opening?.to) {
            this.openingFramedAt = hereKey
            const openingTake: Take = {
              shot: this.stage.shots[opening.to] as StagingShot,
              follow: [],
              cut: false,
              duration: opening.duration ?? 5500,
              ease: opening.ease ?? "glide",
              move: SETTLE,
              label: "opening transition",
            }
            runShot(cur, opening.to, openingTake, false, false)
            return
          }
          this.openingFramedAt = hereKey
          const beforeSig = this.lastShotSig
          frameParagraph(cur, false, false, false, opening?.duration ?? OPENING_TRANSITION_MS)
          if (this.lastShotSig === beforeSig) {
            this.stage.circleOn((cur.plan?.side ?? 1) * -2, 36)
            this.cameraPhase = { phase: "paragraph", turnId: cur.turnId, paragraph: cur.paragraph, sig: this.lastShotSig }
          }
        })
        return
      }
    }

    if (
      this.openingFramedAt === hereKey &&
      this.cameraPhase.phase === "paragraph" &&
      this.cameraPhase.turnId === snap.turnId &&
      this.cameraPhase.paragraph === snap.paragraph &&
      this.lastShotSig !== null
    ) {
      return
    }

    if (this.cameraPhase.phase === "establish_hold") {
      if (this.cameraPhase.at === hereKey && this.cameraPhase.until > Date.now()) {
        // Keep the existing hold timer running; when it fires it reads `this.latest`.
        return
      }
      this.cancelEstablishHold()
    }

    frameParagraph(snap, cut, preview, arrived)
  }

  // Derive each actor's latest visible cue at the narrator's sentence. Repeated
  // snapshots must not restart a gesture. Skips and rewinds discard stale poses.
  private syncBodyCues(snap?: ChoreographySnapshot) {
    const next = new Map<string, { key: string; cue: BodyCue }>()
    const p = snap?.reading && snap.started && snap.turnId ? snap.paragraphs[snap.paragraph] : undefined
    if (snap && p) p.beats.forEach((beat, i) => {
      if (beat.kind !== "action" && beat.kind !== "line") return
      if ((snap.sentenceAt?.(p.text, beat.text) ?? 0) > snap.heard) return
      const id = snap.castOf(beat.kind === "line" ? beat.speaker : beat.actor)
      if (!id || !this.stage.isOnStage(id) || this.stage.isDown(id)) return
      // The renderer joins an action and its speaker's next line. Uncued
      // dialogue must not erase the action when the whole paragraph appears.
      if (!beat.gesture && !beat.posture) return
      const gesture = beat.gesture
      const posture = beat.posture ?? next.get(id)?.cue.posture
      const key = JSON.stringify([snap.turnId, snap.paragraph, i, gesture, posture])
      next.set(id, { key, cue: { gesture, posture } })
    })
    for (const id of this.bodyKeys.keys()) if (!next.has(id)) {
      this.stage.bodyCue(id, null)
      this.bodyKeys.delete(id)
    }
    for (const [id, { key, cue }] of next) if (key !== this.bodyKeys.get(id)) {
      this.stage.bodyCue(id, cue)
      this.bodyKeys.set(id, key)
    }
  }

  // A hand in a pocket. The rules stop the thief five feet off, too far for an arm, so on the stage alone they creep up the
  // last of it, and step back once it is over. Caught, the one robbed grabs for the thief's wrist.
  private theft: { thief: string; mark: string; part: string; home: [number, number]; near: [number, number] | null } | null = null
  private syncTheft(snap: ChoreographySnapshot) {
    const m = snap.started && snap.plan?.moment.kind === "theft" ? snap.plan.moment : null
    const was = this.theft
    if (m && was && m.thief === was.thief && m.mark === was.mark) {
      if (m.part === was.part) return
      was.part = m.part
      if (m.part === "caught") {
        this.stage.handTo(was.thief, null)
        this.stage.handTo(was.mark, was.thief)
      }
      // Lifted: the purse takes the empty hand's place (syncEffects).
      return
    }
    if (was) {
      this.theft = null
      for (const id of [was.thief, was.mark]) if (this.stage.isOnStage(id)) this.stage.handTo(id, null)
      const now = this.stage.isOnStage(was.thief) ? this.stage.castAt(was.thief) : null
      // Only from where the creep left them: a walk since then is the rules' own.
      if (now && was.near && this.actors.get(was.thief)?.kind !== "walking" && Math.hypot(now.x - was.near[0], now.z - was.near[1]) < 0.3) void this.stage.moveCast(was.thief, was.home)
    }
    if (!m || !this.stage.isOnStage(m.thief) || !this.stage.isOnStage(m.mark)) return
    const a = this.stage.castAt(m.thief)
    const b = this.stage.castAt(m.mark)
    const d = Math.hypot(a.x - b.x, a.z - b.z)
    const near: [number, number] | null = d > CREEP + 0.1 && d < 3 && this.actors.get(m.thief)?.kind !== "walking" ? [b.x + ((a.x - b.x) / d) * CREEP, b.z + ((a.z - b.z) / d) * CREEP] : null
    const theft = (this.theft = { thief: m.thief, mark: m.mark, part: m.part, home: [a.x, a.z] as [number, number], near })
    if (m.part === "caught") return this.stage.handTo(m.mark, m.thief)
    if (m.part !== "try") return
    void (near ? this.stage.moveCast(m.thief, near, { pace: "sneak" }) : Promise.resolve()).then(() => {
      if (!this.disposed && this.theft === theft && theft.part === "try") this.stage.handTo(m.thief, m.mark)
    })
  }

  private syncEffects(snap: ChoreographySnapshot) {
    const here = snap.reading && snap.turnId ? `${snap.turnId}:${snap.paragraph}` : ""
    if (this.showingKey !== here) {
      const prevTurn = this.showingTurnId
      const prevParagraph = this.showingParagraph
      const had = this.showingKey !== ""
      this.showingKey = here
      this.showingTurnId = snap.reading && snap.turnId ? snap.turnId : ""
      this.showingParagraph = snap.reading && snap.turnId ? snap.paragraph : -1
      this.fxAbort?.abort()
      this.fxAbort = here ? new AbortController() : null
      if (had) this.stage.clearEffects()
      // Stepping back within a turn clears played effects/sounds from the target paragraph onward so they replay.
      if (here && snap.turnId === prevTurn && snap.paragraph < prevParagraph) {
        for (let at = snap.paragraph; at <= prevParagraph; at++) this.played.delete(`${snap.turnId}:${at}:theft`)
        for (const [at, list] of snap.staged) {
          if (at < snap.paragraph) continue
          for (const entry of list) {
            this.played.delete(entry.key)
            this.handedOver.delete(entry.beat)
          }
        }
        for (const [at, list] of snap.sounded) {
          if (at < snap.paragraph) continue
          for (const entry of list) this.played.delete(entry.key)
        }
      }
    }
    // Reconstruct a held glow at the reader's position, including jumps into dialogue.
    // Leave the release paragraph to Stage so the flash waits for the actual cast.
    const lights = new Map<string, Element>()
    if (here) for (const cue of snap.cues) {
      const element = this.stage.staging?.entrances?.find(e => e.cast === cue.cast)?.staffGlow
      if (!element || cue.at < 0 || this.toCome(snap, cue.at, cue.s)) continue
      let spent = false
      for (let at = cue.at; at < snap.paragraph; at++) {
        if (snap.staged.get(at)?.some(e => e.effect && e.beat.effect?.element === element && snap.castOf(e.beat.actor) === cue.cast)) {
          spent = true
          break
        }
      }
      if (!spent) lights.set(cue.cast, element)
    }
    if (here && snap.started) for (const beat of snap.paragraphs[snap.paragraph]?.beats ?? []) {
      if (beat.kind !== "action" || beat.recovery?.kind !== "rescue") continue
      const id = snap.castOf(beat.actor)
      const element = this.stage.staging?.entrances?.find(e => e.cast === id)?.staffGlow
      if (id && element) lights.set(id, element)
    }
    this.stage.setStaffLights(lights)
    if (!here || !snap.turnId || !this.fxAbort) return
    const signal = this.fxAbort.signal

    for (const { key, beat: b, place, point, targets, victims, darts, spell, effect, miss, outcome, using, s } of snap.staged.get(snap.paragraph) ?? []) {
      if (this.played.has(key) || snap.heard < s) continue
      const actor = snap.castOf(b.actor)
      if (!actor || !this.stage.isOnStage(actor)) continue
      this.played.add(key)
      const dartTargets = darts?.flatMap((id) => snap.castOf(id) ?? [])
      const direction = spellDirection(spell)
      const members = (ids?: string[]) => [...new Set(ids?.flatMap(id => snap.castOf(id) ?? []))]
      const mark = (place ? this.stage.set.marks[place]?.at : undefined) ?? point
      const target = dartTargets?.[0] ?? mark ?? snap.castOf(b.target)
      const affected = members(victims)
      const defender = snap.shown?.characters.find(c => c.id === b.target)
      // The spell intercepts the blow outside a carried shield.
      const blocked = miss && (defender?.spellEffects?.some(e => e.spell === "shield") ? "ward" : !!defender?.sheet?.shield)
      const propTo = b.object ? snap.castOf(b.object.to) : undefined
      void Promise.race([this.stage.shotSettled(), waitAbortable(this.timers.fxSettleMs, signal)]).then(() => {
        if (signal.aborted || this.disposed || this.showingKey !== here) return
        if (effect && b.effect) {
          const fx = b.effect
          const multiple = direction?.aim === "creature" && !mark && (targets?.length ?? 0) > 1
          // Split casts and volleys can touch the same target more than once.
          const injured = new Set(affected)
          const aims = multiple ? members(targets) : [target]
          for (const to of aims) {
            void this.stage.effect(fx.kind, actor, to, fx.element, {
              miss, outcome, using, darts: dartTargets, signature: spellSignature(spell), blocked,
              victims: !multiple && !dartTargets ? affected : undefined,
              gentle: !!direction && !direction.harmful && !affected.length && !outcome,
              cinematic: this.cameraPhase.phase !== "manual",
              onContact: id => {
                if (signal.aborted || this.disposed) return
                if (!miss && injured.delete(id)) this.stage.react(id, "struck")
                this.fallOnContact(id, snap)
                this.callbacks.onCombatContact?.({ effectKey: key, castId: id, miss: false, blocked, outcome })
              },
              onMiss: () => {
                if (signal.aborted || this.disposed) return
                this.callbacks.onCombatContact?.({
                  effectKey: key,
                  castId: typeof to === "string" ? to : undefined,
                  miss: true,
                  blocked,
                  outcome,
                })
              },
            })
          }
        } else if (b.object) {
          void this.stage.prop(b.object.kind, actor, propTo, b.object.use)
          this.handedOver.add(b)
          this.callbacks.onHandedOver()
        }
      })
    }

    // A purse come free shows in the thief's hand for a moment before it is tucked away. One caught plays no object.
    const lifted = snap.started ? snap.paragraphs[snap.paragraph]?.beats.find((b) => b.kind === "feature" && b.theft && "object" in b.theft) : undefined
    if (lifted?.kind === "feature" && lifted.theft && "object" in lifted.theft && !this.played.has(`${here}:theft`)) {
      const thief = snap.castOf(lifted.character)
      const { object } = lifted.theft
      if (thief && this.stage.isOnStage(thief)) {
        this.played.add(`${here}:theft`)
        void Promise.race([this.stage.shotSettled(), waitAbortable(this.timers.fxSettleMs, signal)]).then(() => {
          if (!signal.aborted && !this.disposed && this.showingKey === here) void this.stage.prop(object, thief)
        })
      }
    }

    for (const { key, cue, actor, s } of snap.sounded.get(snap.paragraph) ?? []) {
      if (this.played.has(key) || snap.heard < s) continue
      this.played.add(key)
      const from = snap.castOf(actor)
      if (cue === "shriek" && actor && !from) continue
      this.stage.sound(cue, from)
    }
  }
}
