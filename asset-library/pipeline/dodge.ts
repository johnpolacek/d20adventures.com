// The sidestep a figure slips a blow with, posed on its own skeleton (posing.ts).
//
// It starts and ends in the stance the figure fights in, so its feet do not shift as the clip comes in or goes out. The
// right foot stays where it is. The left steps out and comes back, and the hips go with it, inside the figure's own frame.
// The game starts it DODGE_AHEAD of a blow struck close (packages/stage/src/stage.ts), and the shoulders go first, so they
// are clear as the blade comes through. Whoever wears a robe to the ground sinks only as far as its hem has room.
import type { Document } from "@gltf-transform/core"
import { MathUtils } from "three"
import { line, rig, V } from "./posing"

const LONG = 1.05
type Keys = [number, number][]
// How far the hips go to its left, back and down, in the height of the hips.
const SIDE: Keys = [[0, 0], [0.18, 0.2], [0.3, 0.3], [0.5, 0.3], [0.95, 0], [LONG, 0]]
const AWAY: Keys = [[0, 0], [0.22, 0.09], [0.5, 0.1], [0.95, 0], [LONG, 0]]
const SINK: Keys = [[0, 0], [0.1, 0.06], [0.24, 0.22], [0.48, 0.21], [0.95, 0], [LONG, 0]]
const DEEPEST = Math.max(...SINK.map(([, v]) => v))
// When its clothes are looked at, for how near the ground they come.
const LOW = [0.16, 0.24, 0.32, 0.4, 0.48, 0.6]
// The trunk in degrees: tipped to its left, bent forward under the blow, and turned to its left behind the right shoulder.
const TIP: Keys = [[0, 0], [0.17, 26], [0.3, 34], [0.5, 30], [0.95, 0], [LONG, 0]]
const LEAN: Keys = [[0, 0], [0.18, 14], [0.32, 18], [0.5, 16], [0.95, 0], [LONG, 0]]
const TURN: Keys = [[0, 0], [0.22, 22], [0.5, 20], [0.95, 0], [LONG, 0]]
// What each bone of the trunk takes of that.
const SPINE: [string, number][] = [["Hips", 0.2], ["Spine", 0.3], ["Spine1", 0.3], ["Spine2", 0.2]]
// The arms thrown out for balance, in degrees, a little after the trunk.
const ARMS: Keys = [[0, 0], [0.12, 4], [0.3, 26], [0.5, 22], [0.95, 0], [LONG, 0]]
// The left foot is off the ground from the first to the second, each way.
const OUT = [0.02, 0.24]
const BACK = [0.6, 0.92]
const STEP = [0.42, -0.1]
const LIFT = 0.08
// The share of a step, at each end, that it goes only up or down.
const CLEAR = 0.16

/** Puts the sidestep on the figure as its clip `name`, which must not be there already. Null when it has no such skeleton. */
export function dodge(doc: Document, name: string): number | null {
  const clips = doc.getRoot().listAnimations()
  const stance = clips.find((c) => c.getName() === "Sword Idle") ?? clips.find((c) => c.getName() === "Idle")
  const body = stance && rig(doc, stance)
  if (!body) return null
  const [side, away, sink, tip, lean, turn, arms] = [SIDE, AWAY, SINK, TIP, LEAN, TURN, ARMS].map(line)
  const air = (t: number, [a, b]: number[]) => (t > a && t < b ? Math.sin((Math.PI * (t - a)) / (b - a)) ** 2 : 0)
  const h = body.high
  const pose = (t: number, deep: number) => {
    body.stand(V([side(t) * h, -sink(t) * deep * h, -away(t) * h]))
    const face = body.world("Head")
    // What the hips do not tip, the spine does.
    for (const [bone, whole] of SPINE) {
      const share = bone === "Hips" ? whole * deep : bone === "Spine" ? whole + SPINE[0][1] * (1 - deep) : whole
      body.turn(bone, [0, 0, 1], -tip(t) * share)
      body.turn(bone, [1, 0, 0], lean(t) * share)
      body.turn(bone, [0, 1, 0], turn(t) * share)
    }
    // The eyes stay on the foe: the neck and head give back what the trunk took, all but a third.
    const now = body.world("Head")
    const back = face.multiply(now.invert())
    for (const bone of ["Neck", "Head"]) {
      const half = V([back.x, back.y, back.z])
      const angle = 2 * Math.atan2(half.length(), Math.abs(back.w)) * Math.sign(back.w || 1)
      if (half.lengthSq() > 1e-12) body.turn(bone, half.toArray(), (MathUtils.radToDeg(angle) * 0.68) / 2)
    }
    body.turn("LeftArm", [0, 0, 1], arms(t))
    body.turn("RightArm", [1, 0, 0], -arms(t) * 0.6)
    // It goes across only while it is clear of the ground.
    const across = ([a, b]: number[]) => MathUtils.smootherstep(t, a + (b - a) * CLEAR, b - (b - a) * CLEAR)
    const out = across(OUT) - across(BACK)
    body.leg("Left", V([out * STEP[0] * h, (air(t, OUT) + air(t, BACK)) * LIFT * h, out * STEP[1] * h]), (air(t, OUT) + air(t, BACK) * 0.6) * 14)
    // The heel of the foot left behind comes up as the hips draw away from it.
    body.leg("Right", V(), (side(t) / 0.3) * 30)
    body.trail()
    body.share()
  }
  let deep = 1
  for (let n = 0; n < 6; n++) {
    const sunk = Math.max(...LOW.map((t) => (pose(t, deep), body.sunk())))
    if (sunk < 0.01 * h) break
    deep = Math.max(0, deep - sunk / (DEEPEST * h))
  }
  return body.write(name, LONG, (t) => pose(t, deep))
}
