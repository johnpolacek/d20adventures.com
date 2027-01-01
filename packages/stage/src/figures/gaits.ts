import type { Travel } from "./travel"

// Which gait a figure moves in, and how fast each plays: a sneak when the story says so, else a walk, a run or a
// sprint by speed, two of them blended where one gives way to the next (plans/gaits.md).
//
// Each gait's clip is made in place, so its planted foot goes back under the figure at the speed the clip was made for
// (`speed`, measured by asset-library/pipeline/gait.ts). A walk or a sneak is played faster or slower to keep its feet
// on the ground. A run or a sprint is played near its own rate and may skate: slowed to a hurry it hangs in the air
// between steps (the owner, 2026-11-24, chose a little skating over that). Someone who crawls, swims or climbs moves in
// that and nothing else (travel.ts).

export type Gait = "sneak" | "walk" | "run" | "sprint" | Travel
export type Pace = "sneak" | Travel
export type FigureGaits = Partial<Record<Gait, { clip: string; speed: number }>>

// The speeds where one gait gives way to the next, in metres a second, and how far either side of it the two blend.
const BETWEEN: Record<string, number> = { "walk|run": 1.9, "run|sprint": 3.6, "walk|sprint": 2.6 }
const BLEND: Record<string, number> = { "walk|run": 0.3, "run|sprint": 0.25, "walk|sprint": 0.25 }
// How far from its own rate a gait may be played.
const RATE: Record<Gait, [number, number]> = { sneak: [0.4, 2.2], walk: [0.4, 2.2], run: [0.7, 1.3], sprint: [0.7, 1.3], crawl: [0.4, 2.2], swim: [0.4, 2.2], ladder: [0.4, 2.6], rope: [0.4, 2.6] }
// A walk with no speed measured, as every walk was taken to be.
export const STRIDE = 1.2

const smooth = (x: number) => x * x * (3 - 2 * x)

// The share of each gait the figure has, for a speed and a pace: shares add to one.
export function gaitShares(have: Gait[], speed: number, pace?: Pace): Partial<Record<Gait, number>> {
  if (pace && have.includes(pace)) return { [pace]: 1 }
  const ladder = (["walk", "run", "sprint"] as const).filter((g) => have.includes(g))
  if (!ladder.length) return have.includes("sneak") ? { sneak: 1 } : {}
  for (let i = 0; i < ladder.length - 1; i++) {
    const pair = `${ladder[i]}|${ladder[i + 1]}`
    const at = BETWEEN[pair]
    const by = BLEND[pair]
    if (speed >= at + by - 1e-9) continue
    if (speed <= at - by + 1e-9) return { [ladder[i]]: 1 }
    const t = smooth((speed - (at - by)) / (2 * by))
    return { [ladder[i]]: 1 - t, [ladder[i + 1]]: t }
  }
  return { [ladder[ladder.length - 1]]: 1 }
}

// How fast a gait's clip plays, for the speed the figure moves at.
export function gaitRate(gait: Gait, own: number, speed: number) {
  const [least, most] = RATE[gait]
  return Math.min(most, Math.max(least, speed / (own || STRIDE)))
}

// How slow the legs may turn over as someone sets off or pulls up, as a share of what they do at the pace of the walk.
const LEAST = 0.7

// A gait while the figure gathers or loses speed: `cruise` is the pace of the walk and `going` how fast they move now.
// The legs slow with the ground, and under LEAST the stride shortens instead (`share`, the weight of the gait over
// standing), so the planted foot still keeps to the ground. At the pace of the walk it is `gaitRate` and a whole stride.
export function gaitStep(gait: Gait, own: number, cruise: number, going = cruise) {
  const full = gaitRate(gait, own, cruise)
  const part = cruise > 0 ? Math.max(0, going / cruise) : 1
  const rate = Math.min(RATE[gait][1], Math.max(RATE[gait][0], full * Math.max(LEAST, part)))
  return { rate, share: Math.min(1, (part * full) / rate) }
}

// Gaits blended at one speed keep one step between them, or the legs of the one would fall behind the other's and the
// two would cancel out. `cadence` is whole strides a second, each gait's own by its share, and `share` is the stride's
// size as in `gaitStep`. For one gait alone it is the same as `gaitStep`.
export function gaitsTogether(gaits: { gait: Gait; speed: number; share: number; seconds: number }[], cruise: number, going = cruise) {
  let cadence = 0
  let full = 0
  for (const g of gaits) {
    cadence += (g.share * gaitStep(g.gait, g.speed, cruise, going).rate) / g.seconds
    full += (g.share * gaitRate(g.gait, g.speed, cruise)) / g.seconds
  }
  const part = cruise > 0 ? Math.max(0, going / cruise) : 1
  return { cadence, share: cadence > 0 ? Math.min(1, (part * full) / cadence) : 1 }
}

// Where in its clip a gait has the left foot furthest ahead, 0 to 1, from how far the left foot is ahead of the right at
// even steps through it. Clips begin on either foot: Lyra's walk begins half a stride from her run.
export function strideStart(ahead: readonly number[]) {
  let [c, s] = [0, 0]
  for (const [i, v] of ahead.entries()) {
    const a = (i / ahead.length) * 2 * Math.PI
    c += v * Math.cos(a)
    s += v * Math.sin(a)
  }
  if (Math.hypot(c, s) < 1e-6) return 0
  const at = Math.atan2(s, c) / (2 * Math.PI)
  return at < 0 ? at + 1 : at
}
// The place in one gait's clip, 0 to 1, where the feet are as they are at `at` in another's.
export function sameStep(at: number, start: number, otherStart: number) {
  const p = (at - start + otherStart) % 1
  return p < 0 ? p + 1 : p
}
