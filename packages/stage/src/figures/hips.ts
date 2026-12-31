import { MathUtils, Quaternion, Vector3 } from "three"
import { shift, spin } from "./feet"
import type { Rig } from "./ik"

// The hips lead the legs in a walk. The hip goes forward with its own foot, and the chest turns against it with the
// arms. The walk nearly every figure borrows (ual1:Walk_Loop) has the arms and chest right, and its hips 2 degrees the
// wrong way, so the trunk turns as one block. A clip whose hips lead already is left as it is.

// How far the hips turn to each side in a walk, and the most that is ever added to a clip to have them do it.
const LEAD = 4 * MathUtils.DEG2RAD
const MOST = 8 * MathUtils.DEG2RAD

/** How far the left foot is ahead of the right, in leg lengths, and how far the hips are turned to the left. */
export type Swing = { ahead: number; turned: number }

/** What to add to a clip's hips for each leg length the left foot is ahead, from moments spread evenly over it. */
export function hipLead(samples: readonly Swing[]) {
  const square = samples.reduce((sum, s) => sum + s.ahead ** 2, 0)
  const furthest = Math.sqrt((2 * square) / samples.length)
  if (!(furthest > 0.05)) return 0
  const turned = samples.reduce((sum, s) => sum + s.ahead * s.turned, 0) / square
  // The left hip goes forward as the hips turn to the right.
  return MathUtils.clamp(-LEAD / furthest - turned, -MOST / furthest, 0)
}

export function leadHips(rig: Rig) {
  const [hips, spine, left, right] = [rig.bones.get("Hips"), rig.bones.get("Spine"), rig.limbs.get("legL"), rig.limbs.get("legR")]
  if (!hips || !spine || !left || !right || spine.parent !== hips) return
  const legs = [left, right]
  const kept = [hips, spine, ...legs.flatMap((leg) => [leg.upper, leg.lower, leg.end])].map((bone) => ({ bone, saved: new Quaternion() }))
  const at = new Vector3()
  const local = (bone: typeof hips) => rig.root.worldToLocal(bone.getWorldPosition(new Vector3()))
  const none = new Quaternion()
  let applied = false
  const swing = (): Swing => {
    const joint = local(left.upper).sub(local(right.upper))
    const length = left.length() / rig.root.getWorldScale(at).y
    return { ahead: (local(left.end).z - local(right.end).z) / length, turned: Math.atan2(-joint.z, joint.x) }
  }
  return {
    swing,
    before() {
      if (!applied) return
      for (const { bone, saved } of kept) bone.quaternion.copy(saved)
      applied = false
    },
    // `lead` is the clip's own (hipLead), as much of it as the walk now plays. The feet stay where the clip has them,
    // and so do the chest, the arms and the head.
    update(lead: number) {
      if (!lead) return
      const angle = MathUtils.clamp(lead * swing().ahead, -MOST, MOST)
      if (Math.abs(angle) < 1e-4) return
      for (const { bone, saved } of kept) saved.copy(bone.quaternion)
      applied = true
      const stood = legs.map((leg) => leg.upper.getWorldPosition(new Vector3()))
      const turn = new Quaternion().setFromAxisAngle(at.set(0, 1, 0).transformDirection(rig.root.matrixWorld), angle)
      const back = turn.clone().invert()
      spin(hips, turn)
      spin(spine, back)
      for (const [i, leg] of legs.entries()) {
        // Its thigh keeps its heading, so the leg is only carried along with its hip, and then put back under its foot.
        spin(leg.upper, back)
        shift(leg, stood[i].sub(leg.upper.getWorldPosition(at)), none)
      }
    },
  }
}
