import { MathUtils, Quaternion, Vector3 } from "three"
import type { Floor } from "../surface"
import type { Chain, Rig } from "./ik"

const up = new Vector3(0, 1, 0)

// Probe at each ankle, preserving the clip's lift during the swing. Only the
// displayed pose changes. Never feed the previous IK result into the mixer.
export function fitFeet(rig: Rig, floor: Pick<Floor, "stand">) {
  const left = rig.limbs.get("legL"), right = rig.limbs.get("legR")
  if (!left || !right) return
  const feet = [left, right].map((leg: Chain) => ({
    leg, ankle: new Vector3(), normal: new Vector3(), knee: new Vector3(), offset: 0,
    bones: [leg.upper, leg.lower, leg.end].map(bone => ({ bone, saved: new Quaternion() })),
  }))
  let applied = false
  let lastY: number | undefined
  let pelvis = 0
  const hip = new Vector3()
  return {
    before() {
      if (!applied) return
      rig.root.position.y -= pelvis
      for (const f of feet) for (const { bone, saved } of f.bones) bone.quaternion.copy(saved)
      applied = false
    },
    // `low` is how far they crouch, 0 standing to 1. Someone standing sinks a share of the way to a lower tread. Bent
    // legs reach it by straightening, so whoever crouches keeps the height the crouch has and sinks only past their reach.
    update(y: number, dt: number, enabled: boolean, low = 0) {
      if (!enabled) {
        pelvis = 0
        lastY = undefined
        return
      }
      // Ease the body across tread boundaries. The soles take the full step.
      if (lastY !== undefined && Math.abs(lastY - y) < 0.27) pelvis += lastY - y
      lastY = y
      let lowest = 0
      let short = 0
      for (const f of feet) {
        f.leg.end.getWorldPosition(f.ankle)
        const hit = floor.stand(f.ankle.x, f.ankle.z, y)
        f.offset = hit ? hit.y - y : 0
        f.normal.copy(hit?.normal ?? up)
        lowest = Math.min(lowest, f.offset)
        if (low <= 0) continue
        f.leg.upper.getWorldPosition(hip)
        const across = Math.hypot(hip.x - f.ankle.x, hip.z - f.ankle.z)
        const reach = Math.sqrt(Math.max(0, f.leg.length() ** 2 - across ** 2))
        short = Math.max(short, hip.y - (f.ankle.y + f.offset) - reach)
      }
      const sink = MathUtils.lerp(lowest * 0.65, Math.max(lowest, -short), MathUtils.clamp(low, 0, 1))
      pelvis = MathUtils.damp(pelvis, sink, 20, dt)
      if (Math.abs(pelvis) < 0.001) pelvis = 0
      if (!pelvis && feet.every(f => Math.abs(f.offset) < 0.002 && f.normal.y > 0.999)) return
      rig.root.position.y += pelvis
      for (const { leg, ankle, knee, bones, offset, normal } of feet) {
        for (const { bone, saved } of bones) saved.copy(bone.quaternion)
        if (Math.abs(offset - pelvis) < 0.002 && normal.y > 0.999) continue
        leg.lower.getWorldPosition(knee)
        // A leading foot clears the upper step, a trailing foot may still
        // be airborne over the lower tread.
        const contact = 1 - MathUtils.smoothstep(ankle.y - y, 0.14, 0.32)
        ankle.y += offset
        const tip = leg.tip().premultiply(new Quaternion().setFromUnitVectors(up, normal))
        leg.reach(ankle, knee, offset > pelvis ? 1 : contact, tip)
      }
      applied = true
    },
  }
}
