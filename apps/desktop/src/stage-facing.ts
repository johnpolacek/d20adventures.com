import type { StoryBeat } from "@d20/gm-core/story/beats"
import { storyParagraphs } from "@d20/gm-core/story/render"
import type { StagingShot } from "@d20/stage/spec/staging"
import type { ChoreographyParagraph, ChoreographerStage } from "./stage-choreographer"

// Pure, deterministic facing solver for stage choreography.
// Replays an encounter's reached story beats in order (starting from each cast member's staging `homeRy`)
// so speakers and addressees face and make eye contact with each other across live play, rewinds, and replays.
// Reads only structured StoryBeat fields (`speaker`, `to`, `alsoTo`, `actor`, `target`, `private`) — never prose regex.

export const MAX_LINE_LISTEN_DIST = 14
export const MAX_ACTION_LISTEN_DIST = 12
export const CLOSE_CONVERSATION_DIST = 3.5

export interface CastFacingGoal {
  /** Body yaw target: another cast id, a [x, z] centroid, heading in degrees (`homeRy`), or null (keep walk heading). */
  body: string | [number, number] | number | null
  /** Procedural eye-contact gaze target: another cast id, a [x, z] point, or null to relax to neutral. */
  gaze: string | [number, number] | null
  /** Most recent direct nearby conversational partner cast id (for close conversational framing). */
  partner?: string
  /** True when this cast member was the listener/target of the beat that last changed their facing. */
  isListener?: boolean
  /** True when facing was set by a story beat rather than staging home or a walk. */
  fromStory: boolean
}

export interface FacingCastMember {
  id: string
  x: number
  z: number
  y?: number
  ry: number
  homeRy?: number
  height: number
  seated?: boolean | "idle"
  still?: boolean
}

export interface ResolveFacingsArgs {
  cast: readonly FacingCastMember[]
  earlierBeats?: readonly StoryBeat[]
  paragraphs: readonly ChoreographyParagraph[]
  reading: boolean
  paragraph: number
  heard: number
  sentenceAt?: (paragraphText: string, beatText: string) => number
  castOf: (characterId: string | undefined) => string | undefined
  isOnStage: (castId: string) => boolean
  isDown: (castId: string) => boolean
  isHiddenCast: (castId: string) => boolean
  sameRoom: (a: string, b: string) => boolean
  hasMark?: (markId: string) => boolean
}

const RAD_TO_DEG = 180 / Math.PI

function dedupe(ids: readonly (string | undefined)[]): string[] {
  const out: string[] = []
  for (const id of ids) if (id && !out.includes(id)) out.push(id)
  return out
}

function beatSentence(paragraphText: string, beat: StoryBeat, sentenceAt?: (p: string, t: string) => number): number {
  if (!sentenceAt) return 0
  if (beat.kind === "line" || beat.kind === "action") return sentenceAt(paragraphText, beat.text)
  return 0
}

/**
 * Computes the desired body facing and eye-contact gaze for every cast member on stage at the current story cursor.
 * Unaddressed bystanders are never turned — only characters participating as speaker/actor or `to`/`alsoTo`/`target`.
 */
export function resolveCastFacings(args: ResolveFacingsArgs): Map<string, CastFacingGoal> {
  const { cast, earlierBeats = [], paragraphs, reading, paragraph, heard, sentenceAt, castOf, isOnStage, isDown, isHiddenCast, sameRoom, hasMark } = args
  const byId = new Map<string, FacingCastMember>(cast.map((c) => [c.id, c]))
  const homeDegOf = (id: string): number => {
    const c = byId.get(id)
    return ((c?.homeRy ?? c?.ry ?? 0) * RAD_TO_DEG)
  }
  const distBetween = (aId: string, bId: string): number => {
    const a = byId.get(aId)
    const b = byId.get(bId)
    return a && b ? Math.hypot(b.x - a.x, b.z - a.z) : Number.POSITIVE_INFINITY
  }
  const activeOnStage = (id: string): boolean => byId.has(id) && isOnStage(id) && !isDown(id)

  const goals = new Map<string, CastFacingGoal>()
  for (const c of cast) {
    goals.set(c.id, { body: homeDegOf(c.id), gaze: null, fromStory: false })
  }

  const centroidOf = (originId: string, targetIds: readonly string[]): string | [number, number] => {
    if (targetIds.length === 1) return targetIds[0]
    const origin = byId.get(originId)
    const nearby = targetIds.filter((t) => sameRoom(originId, t) && distBetween(originId, t) <= MAX_LINE_LISTEN_DIST)
    const list = nearby.length ? nearby : targetIds
    let sx = 0
    let sz = 0
    for (const id of list) {
      const m = byId.get(id)
      if (!m) continue
      sx += m.x
      sz += m.z
    }
    const cx = sx / list.length
    const cz = sz / list.length
    if (origin && Math.hypot(cx - origin.x, cz - origin.z) < 0.05) return list[0]
    return [cx, cz]
  }

  const applyBeat = (beat: StoryBeat) => {
    if (beat.kind === "move") {
      const mover = castOf(beat.character)
      if (!mover || !byId.has(mover)) return
      // They turn to whoever or whatever they came to stand by, until the story turns them to something else.
      const by = beat.faces ? castOf(beat.faces) : undefined
      const faces = by && by !== mover && activeOnStage(by) && !isHiddenCast(by) ? by : beat.faces && hasMark?.(beat.faces) ? beat.faces : null
      goals.set(mover, { body: faces, gaze: faces, fromStory: !!faces })
      return
    }

    if (beat.kind === "line") {
      const speaker = castOf(beat.speaker)
      if (!speaker || !activeOnStage(speaker)) return
      const targets = dedupe([castOf(beat.to), ...(beat.alsoTo ?? []).map(castOf)]).filter(
        (t) => t !== speaker && activeOnStage(t) && !isHiddenCast(t)
      )
      if (!targets.length) return
      const primary = targets[0]
      const speakerSeated = Boolean(byId.get(speaker)?.seated)
      goals.set(speaker, {
        body: speakerSeated ? homeDegOf(speaker) : centroidOf(speaker, targets),
        gaze: primary,
        partner: primary,
        isListener: false,
        fromStory: true,
      })
      if (!isHiddenCast(speaker)) {
        for (const t of targets) {
          if (isHiddenCast(t) || !sameRoom(speaker, t) || distBetween(speaker, t) > MAX_LINE_LISTEN_DIST) continue
          const targetSeated = Boolean(byId.get(t)?.seated)
          goals.set(t, {
            body: targetSeated ? homeDegOf(t) : speaker,
            gaze: speaker,
            partner: speaker,
            isListener: true,
            fromStory: true,
          })
        }
      }
      return
    }

    if (beat.kind === "action") {
      const actor = castOf(beat.actor)
      if (!actor || !activeOnStage(actor)) return
      const targets = dedupe([castOf(beat.target), ...(beat.alsoTo ?? []).map(castOf)]).filter(
        (t) => t !== actor && activeOnStage(t) && !isHiddenCast(t)
      )
      if (!targets.length) return
      const primary = targets[0]
      const social = !beat.effect
      const actorSeated = Boolean(byId.get(actor)?.seated)
      goals.set(actor, {
        body: actorSeated ? homeDegOf(actor) : centroidOf(actor, targets),
        gaze: primary,
        ...(social ? { partner: primary } : {}),
        isListener: false,
        fromStory: true,
      })
      if (!beat.private && !isHiddenCast(actor)) {
        for (const t of targets) {
          if (isHiddenCast(t) || !sameRoom(actor, t) || distBetween(actor, t) > MAX_ACTION_LISTEN_DIST) continue
          const targetSeated = Boolean(byId.get(t)?.seated)
          goals.set(t, {
            body: targetSeated ? homeDegOf(t) : actor,
            gaze: actor,
            ...(social ? { partner: actor } : {}),
            isListener: true,
            fromStory: true,
          })
        }
      }
      return
    }

    if (beat.kind === "roll" && beat.attack?.target) {
      const actor = castOf(beat.character)
      const target = castOf(beat.attack.target)
      if (!actor || !target || actor === target || !activeOnStage(actor) || !activeOnStage(target) || isHiddenCast(target)) return
      goals.set(actor, {
        body: byId.get(actor)?.seated ? homeDegOf(actor) : target,
        gaze: target,
        isListener: false,
        fromStory: true,
      })
      if (!isHiddenCast(actor) && sameRoom(actor, target) && distBetween(actor, target) <= MAX_LINE_LISTEN_DIST) {
        goals.set(target, {
          body: byId.get(target)?.seated ? homeDegOf(target) : actor,
          gaze: actor,
          isListener: true,
          fromStory: true,
        })
      }
      return
    }

    // A thief turns to their mark. The mark knows nothing of it, till a hand is caught.
    const robbed = beat.kind === "roll" ? castOf(beat.theft?.target) : beat.kind === "feature" && beat.theft && "object" in beat.theft ? castOf(beat.target) : undefined
    if (robbed && (beat.kind === "roll" || beat.kind === "feature")) {
      const thief = castOf(beat.character)
      if (thief && thief !== robbed && activeOnStage(thief) && activeOnStage(robbed)) goals.set(thief, { body: robbed, gaze: robbed, isListener: false, fromStory: true })
      return
    }

    if (beat.kind === "feature") {
      const actor = castOf(beat.character)
      if (!actor || !activeOnStage(actor)) return
      const target = castOf(beat.target)
      if (target && target !== actor && activeOnStage(target) && !isHiddenCast(target)) {
        goals.set(actor, {
          body: byId.get(actor)?.seated ? homeDegOf(actor) : target,
          gaze: target,
          isListener: false,
          fromStory: true,
        })
        if (!isHiddenCast(actor) && sameRoom(actor, target) && distBetween(actor, target) <= MAX_ACTION_LISTEN_DIST) {
          goals.set(target, {
            body: byId.get(target)?.seated ? homeDegOf(target) : actor,
            gaze: actor,
            isListener: true,
            fromStory: true,
          })
        }
      } else if (beat.place && hasMark?.(beat.place)) {
        goals.set(actor, {
          body: byId.get(actor)?.seated ? homeDegOf(actor) : beat.place,
          gaze: beat.place,
          isListener: false,
          fromStory: true,
        })
      }
    }
  }

  // Process a paragraph's beats with MoveBeats first: the engine appends MoveBeats after a reply's narrative beats,
  // but physically the character walks to their new spot and THEN faces whoever they act on or speak to.
  const applyParagraph = (beats: readonly StoryBeat[], text: string, filterByHeard: boolean) => {
    const moves: StoryBeat[] = []
    const rest: StoryBeat[] = []
    for (const b of beats) {
      if (b.kind === "move") moves.push(b)
      else if (!filterByHeard || beatSentence(text, b, sentenceAt) <= heard) rest.push(b)
    }
    for (const m of moves) applyBeat(m)
    for (const b of rest) applyBeat(b)
  }

  if (earlierBeats.length) {
    for (const p of storyParagraphs(earlierBeats)) applyParagraph(p.beats, p.text, false)
  }

  const limit = reading ? Math.min(paragraph, paragraphs.length - 1) : paragraphs.length - 1
  for (let i = 0; i <= limit; i++) {
    const p = paragraphs[i]
    if (!p) continue
    const isCurrent = reading && i === paragraph
    if (isCurrent && heard < 0) continue
    applyParagraph(p.beats, p.text, isCurrent)
  }

  // Drop stale conversational partners if they went offstage, fell, moved to another room, or walked out of huddle range.
  for (const [id, goal] of goals) {
    if (!goal.partner) continue
    if (
      !activeOnStage(id) ||
      !activeOnStage(goal.partner) ||
      isHiddenCast(goal.partner) ||
      !sameRoom(id, goal.partner) ||
      distBetween(id, goal.partner) > CLOSE_CONVERSATION_DIST
    ) {
      goal.partner = undefined
    }
  }

  return goals
}

/** Stable signature for comparing whether a cast member's facing goal changed. */
export function facingGoalKey(goal: CastFacingGoal): string {
  const body = Array.isArray(goal.body) ? `${goal.body[0].toFixed(2)},${goal.body[1].toFixed(2)}` : String(goal.body)
  const gaze = Array.isArray(goal.gaze) ? `${goal.gaze[0].toFixed(2)},${goal.gaze[1].toFixed(2)}` : String(goal.gaze)
  return `${body}|${gaze}`
}

/**
 * Conversational 3/4 two-shot for the prompt-card (`actor`) camera when the active hero is facing a nearby partner.
 * Keeps both characters' faces readable across the frame and prefers the side aligned with their staging `homeRy`
 * (e.g., the open plaza side at the Gates of Kordavos rather than behind the waiting crowd).
 * Returns null if neither side has clear sightlines, letting the caller fall back to the default single-actor shot.
 */
export function conversationalActorShot(stage: ChoreographerStage, actorId: string, partnerId: string): StagingShot | null {
  if (!stage.isOnStage(actorId) || !stage.isOnStage(partnerId)) return null
  if (stage.isDown(actorId) || stage.isDown(partnerId)) return null
  if (!stage.sameRoom(actorId, partnerId)) return null

  const a = stage.castAt(actorId)
  const b = stage.castAt(partnerId)
  const d = Math.hypot(b.x - a.x, b.z - a.z)
  if (d < 0.35 || d > CLOSE_CONVERSATION_DIST) return null

  const ux = (b.x - a.x) / d
  const uz = (b.z - a.z) / d
  const aMember = stage.cast.find((c) => c.id === actorId)
  const bMember = stage.cast.find((c) => c.id === partnerId)
  const homeA = aMember?.homeRy ?? a.ry
  const homeB = bMember?.homeRy ?? b.ry
  const hx = Math.sin(homeA) + Math.sin(homeB)
  const hz = Math.cos(homeA) + Math.cos(homeB)

  // Two perpendicular sides to the pair axis; prefer the side aligned with their staging home facing.
  const s1x = -uz
  const s1z = ux
  const s2x = uz
  const s2z = -ux
  const dot1 = s1x * hx + s1z * hz
  const dot2 = s2x * hx + s2z * hz
  const sides: Array<[number, number]> =
    dot1 >= dot2
      ? [
          [s1x, s1z],
          [s2x, s2z],
        ]
      : [
          [s2x, s2z],
          [s1x, s1z],
        ]

  // Slight bias (+0.12 along u) favors the active hero's front while keeping the partner in clean 3/4 view.
  const tx = a.x * 0.6 + b.x * 0.4
  const tz = a.z * 0.6 + b.z * 0.4
  const tall = Math.max(a.height, b.height)
  const ty = a.y * 0.6 + b.y * 0.4 + (a.height * 0.62 * 0.65 + b.height * 0.62 * 0.35)
  const camY = Math.max(a.y, b.y) + Math.min(2.2, Math.max(1.45, tall * 0.92 + 0.18))
  const dist = Math.min(4.2, Math.max(2.7, d * 1.15 + 1.85))
  const distances = [dist, Math.max(2.0, dist * 0.72)]

  for (const r of distances) {
    for (const [sx, sz] of sides) {
      const rawX = sx + ux * 0.12
      const rawZ = sz + uz * 0.12
      const len = Math.hypot(rawX, rawZ) || 1
      const dirX = rawX / len
      const dirZ = rawZ / len
      const px = tx + dirX * r
      const pz = tz + dirZ * r
      const shot = {
        position: [px, camY, pz] as [number, number, number],
        target: [tx, ty, tz] as [number, number, number],
        fov: 46,
        orbit: 1.2,
        sweep: 6,
      }
      if (!stage.sees(shot, tall, [a, b])) continue
      return shot
    }
  }
  return null
}
