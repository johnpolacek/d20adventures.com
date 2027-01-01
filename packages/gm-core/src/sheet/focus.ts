// Pure, browser- and Convex-safe focus moments (ES2021, no SRD imports).
//
// A focus moment is a major plot point that pulls the whole party in, as BG3 draws every player into a big
// conversation or gathers the party at a door out of the area. One starts when a hero engages an NPC, a hotspot or a
// way out the encounter marks `focus: true`, or when the round's GM flags one. Every hero is pulled in by taking or
// passing their next beat, and no way out fires until all of them are.

import { hasFled, isApart, isDead, isDown, isHumanPc, isIncapacitated } from "../utils/turn-actors"
import type { ModeCharacter, ReplyTargetKind } from "./encounter-mode"

// "way" is a way out with no hotspot of its own: its id is the encounter it leads to.
export type FocusKind = ReplyTargetKind | "way"
export type Focus = { id: string; kind: FocusKind; label: string; pulled: string[] }

/** A new focus moment on `target`, with the hero who started it already pulled in. */
export function startFocus(target: { id: string; kind: FocusKind; label: string }, by?: string): Focus {
  return { id: target.id, kind: target.kind, label: target.label, pulled: by ? [by] : [] }
}

/** The focus with `heroId` pulled in. */
export function pullIn(focus: Focus, heroId: string): Focus {
  return focus.pulled.includes(heroId) ? focus : { ...focus, pulled: [...focus.pulled, heroId] }
}

// One who can take a beat to be pulled in: not dead, down, gone or away, nor Incapacitated.
const standing = (c: ModeCharacter) => !isDead(c) && !hasFled(c) && !isDown(c) && !isIncapacitated(c)

/** The human heroes who can still take a beat and whom the focus has not pulled in yet. */
export function stillOut<C extends ModeCharacter>(focus: Focus, characters: readonly C[]): C[] {
  return characters.filter((c) => isHumanPc(c) && standing(c) && !isApart(c, characters) && !focus.pulled.includes(c.id))
}

/**
 * True while a focus moment is still drawing heroes in. Once all are pulled in, the focus stays on the turn for
 * `heldWays`, but the party's beats can run side by side again.
 */
export const isFocusGathering = (focus: Focus | undefined, characters: readonly ModeCharacter[]): boolean => Boolean(focus && stillOut(focus, characters).length > 0)

/**
 * The ways out that cannot fire yet. While a focus moment has heroes still out, none can. A way out marked `focus`
 * waits for a focus moment with every hero pulled in.
 */
export function heldWays<W extends { toEncounterId: string; focus?: true }>(ways: readonly W[], focus: Focus | undefined, characters: readonly ModeCharacter[]): Set<string> {
  const gathered = !!focus && stillOut(focus, characters).length === 0
  if (focus && !gathered) return new Set(ways.map((way) => way.toEncounterId))
  return new Set(ways.filter((way) => way.focus && !gathered).map((way) => way.toEncounterId))
}

/** The round GM's note on the focus moment: what it is, who is in it, and who it is still drawing in. */
export function focusNote(focus: Focus | undefined, characters: readonly ModeCharacter[]): string {
  if (!focus) return ""
  const name = (id: string) => characters.find((c) => c.id === id)?.name ?? id
  const out = stillOut(focus, characters).map((c) => c.name ?? c.id)
  const pulled = focus.pulled.map(name)
  return `Focus Moment: ${focus.label}. This is a major moment, and it draws the whole party in. Tell it so it reaches every hero where they stand, without deciding what any hero does.${pulled.length ? ` In it now: ${pulled.join(", ")}.` : ""}${out.length ? ` Still being drawn in: ${out.join(", ")}. No way out of the scene is taken until they are.` : ""}`
}

/**
 * The focus moment an id names in the scene: a present NPC, an active hotspot or a way out. The one already going is kept
 * with who it has pulled in. An id the scene does not hold names none.
 */
export function focusOn(
  id: string | undefined,
  scene: {
    current?: Focus
    characters: readonly ModeCharacter[]
    hotspots?: readonly { id: string; kind: ReplyTargetKind; label: string }[]
    ways?: readonly { id: string; label: string }[]
  }
): Focus | undefined {
  if (!id) return undefined
  if (scene.current?.id === id) return scene.current
  const npc = scene.characters.find((c) => c.id === id && c.type === "npc" && !isDead(c) && !hasFled(c))
  if (npc) return startFocus({ id, kind: "npc", label: npc.name ?? id })
  const spot = scene.hotspots?.find((h) => h.id === id)
  if (spot) return startFocus(spot)
  const way = scene.ways?.find((w) => w.id === id)
  if (way) return startFocus({ id, kind: "way", label: way.label })
  return undefined
}

/** An encounter's ways out, each marked `focus` when it or the exit hotspot that leads to it is. */
export function focusWays<W extends { toEncounterId: string; focus?: true }>(
  ways: readonly W[],
  encounter: { hotspots?: readonly { kind: string; to?: string | readonly string[]; focus?: true }[] }
): W[] {
  const exits = new Set<string>()
  for (const spot of encounter.hotspots ?? []) {
    if (spot.kind !== "exit" || !spot.focus || !spot.to) continue
    for (const target of Array.isArray(spot.to) ? spot.to : [spot.to]) exits.add(target)
  }
  return ways.map((way) => (exits.has(way.toEncounterId) && !way.focus ? { ...way, focus: true as const } : way))
}
