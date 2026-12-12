// Pose sketches in the model's bind space. Frame, wrist, elbow guide
// (centimetres), then the long and wide axes of the hand. The cue stays
// at frame 45. The two sides settle at slightly different times.
import { Vector3 as V, Matrix4, Quaternion as Q, MathUtils } from "three"
import { posed } from "../../../pipeline/pose.ts"
import { qmix } from "../../../pipeline/quat.ts"

// prettier-ignore
const right = [
 [6, -3,38,34, -23,38,17, -.09,-.18,1, 0,1,.22],
 [12, -3,46,38, -22,43,20, .01,.22,1, -.1,1,0],
 [18, -9,51,31, -31,42,10, .11,.27,1, -.08,1,0],
 [24, -14,59,15, -34,40,-17, .18,.22,1, 0,1,0],
 [30, -14,63.8,-5, -31,33,-24, .17,.12,1, .1,1,0],
 [36, -12.2,64.8,-10.1, -18,48,-36, .12,.055,1, .35,1,0],
 [41, -12,64.9,-10.2, -16,56,-37,.105,.05,1,.36,1,0],
 [45, -12,64.9,-10.3, -16,56,-37,.105,.05,1,.36,1,0],
 [49, -13.4,65.5,-13.3, -18,55,-37,.18,.03,1,.24,1,0],
 [53, -15,65.4,-13.5, -20,54,-36,.22,.03,1,.29,1,0],
 [58, -18,61,-8, -26,48,-32,.26,-.03,1,.39,1,0],
 [64, -24,48,6, -35,42,-22,.34,-.27,1,.52,1,0],
]
// prettier-ignore
const left = [
 [6,19,34,39, 33,40,17,-.32,.01,1, 0,1,.11],
 [12,12,44,55, 21,46,30,-.52,.1,1,0,1,-.04],
 [18,5,49,59, 15,45,35,-.59,.12,1,0,1,0],
 [24,-1,56,62,11,48,37,-.59,.1,1,0,1,0],
 [30,-5,59,62,7,51,39,-.8,.08,1,0,1,0],
 [36,-7.5,60.5,62.5,4,53,39,-.87,.04,1,0,1,0],
 [41,-7.7,60.6,62.6,4,53,39,-.87,.04,1,0,1,0],
 [45,-7.7,60.6,62.6,4,53,39,-.87,.04,1,0,1,0],
 [48,-7,61.4,62,4,53,39,-.89,.034,1,.01,1,0],
 [53,-6,60.4,62,6,53,39,-.89,.03,1,.065,1,.08],
 [58,-3,58,61,8,51,38,-.82,-.08,1,.13,1,.16],
 [64,3,45,57,15,45,35,-.72,-.28,1,.2,1,.34],
]
function sample(keys, f) {
  const i = Math.max(
      1,
      keys.findIndex((k) => k[0] >= f),
    ),
    a = keys[i - 1],
    b = keys[i]
  const p = keys[i - 2] ?? a,
    n = keys[i + 1] ?? b
  const t = MathUtils.clamp((f - a[0]) / (b[0] - a[0]), 0, 1)
  return [1, 4, 7, 10].map(
    (j) =>
      new V(
        ...[j, j + 1, j + 2].map((k) => {
          const u = a[k] - p[k],
            v = b[k] - a[k],
            w = n[k] - b[k]
          const tangent = (x, y) => (x * y <= 0 ? 0 : (2 * x * y) / (x + y))
          return a[k] + v * t * t * (3 - 2 * t) + t * (1 - t) * ((1 - t) * tangent(u, v) - t * tangent(v, w))
        }),
      ),
  )
}
function basis(x, y) {
  const a = x.clone().normalize(),
    c = a.clone().cross(y).normalize()
  return new Q().setFromRotationMatrix(new Matrix4().makeBasis(a, c.clone().cross(a), c))
}
const point = (m) => new V().fromArray(m, 12)
const rot = (m) => new Q().setFromRotationMatrix(new Matrix4().fromArray(m)).normalize()
const vec = (a, b) => b.clone().sub(a).normalize()
const inv = (q) => q.clone().invert()
const turn = (a, b) => new Q().setFromUnitVectors(a, b)
const rest = (b) => new Q().fromArray(b.getRotation())
export function shoot(clip) {
  const tracks = new Map(),
    bones = {}
  for (const c of clip.listChannels()) {
    if (c.getTargetPath() !== "rotation") continue
    const bone = c.getTargetNode()
    bones[bone.getName()] = bone
    tracks.set(bone, c.getSampler().getOutput())
  }
  const bind = posed(null)(0),
    read = posed(clip)
  const input = clip.listSamplers()[0].getInput()
  if (input.getCount() !== 65) throw Error("Unexpected Shoot source keys")
  // The collarbone carries the shoulder back with the sleeve.
  const collar = bones.RightShoulder
  const values = tracks.get(collar)
  for (let i = 18; i < 61; i++) {
    const phase = MathUtils.smoothstep(i, 18, 36) * (1 - MathUtils.smoothstep(i, 48, 61))
    const at = read(input.getScalar(i))
    const shift = new V(-0.026, 0.021, 0.016).multiplyScalar(phase)
    const v = point(at(bones.RightArm)).sub(point(at(collar)))
    const swing = turn(v.clone().normalize(), v.add(shift).normalize())
    const q = inv(rot(at(collar.getParentNode())))
      .multiply(swing)
      .multiply(rot(at(collar)))
    values.setElement(i, q.toArray())
  }
  const frames = Array.from({ length: 65 }, (_, i) => read(input.getScalar(i)))
  // Cache source matrices before editing any of the tracks.
  for (const at of frames) for (const b of tracks.keys()) at(b)
  fingers(bones, bind, tracks)
  steadyHand(bones, bind, tracks)
  for (const [side, keys] of [
    ["Right", right],
    ["Left", left],
  ]) {
    const [upper, fore, hand, half, roll] = ["Arm", "ForeArm", "Hand", "ArmHalf", "ForeArmRoll"].map(
      (n) => bones[side + n],
    )
    const finger = (n) => point(bind(bones[side + "Hand" + n + "1"]))
    const axes = basis(finger("Middle").sub(point(bind(hand))), finger("Index").sub(finger("Pinky")))
    const grip = inv(axes).multiply(rot(bind(hand)))
    const axis = new V(...hand.getTranslation()).normalize()
    const a = point(bind(upper)).distanceTo(point(bind(fore))),
      b = point(bind(fore)).distanceTo(point(bind(hand)))
    let previous = 0
    for (let i = 7; i < 65; i++) {
      const at = frames[i],
        blend = MathUtils.smoothstep(i, 6, 13)
      const [key, pole, x, y] = sample(keys, i)
      const A = point(at(upper)),
        E = point(at(fore)),
        W = point(at(hand))
      const goal = W.lerp(key.multiplyScalar(0.01), blend)
      const reach = vec(A, goal),
        d = MathUtils.clamp(A.distanceTo(goal), Math.abs(a - b) + 0.002, a + b - 0.005)
      // Solve the two fixed lengths on the bend plane. Keep the original
      // shoulder twist and follow it with the existing sleeve helper.
      const near = (a * a + d * d - b * b) / (2 * d)
      const perp = E.clone().lerp(pole.multiplyScalar(0.01), blend).sub(A)
      perp.addScaledVector(reach, -perp.dot(reach)).normalize()
      const elbow = A.clone()
        .addScaledVector(reach, near)
        .addScaledVector(perp, Math.sqrt(Math.max(0, a * a - near * near)))
      const wrist = A.clone().addScaledVector(reach, d)
      const upperWorld = turn(vec(A, E), vec(A, elbow)).multiply(rot(at(upper)))
      const arm = inv(rot(at(upper.getParentNode()))).multiply(upperWorld)
      const foreBase = upperWorld.clone().multiply(rest(fore))
      const foreWorld = turn(axis.clone().applyQuaternion(foreBase), vec(elbow, wrist)).multiply(foreBase)
      const lower = inv(upperWorld).multiply(foreWorld)
      const palm = rot(at(hand)).slerp(basis(x, y).multiply(grip), blend)
      const local = inv(foreWorld).multiply(palm)
      const twist = local.clone().multiply(inv(rest(hand)))
      const angle = 2 * Math.atan2(axis.dot(new V(twist.x, twist.y, twist.z)), twist.w)
      // Unwrap through 180 degrees. Spread the twist between the sleeve,
      // roll helper and hand to avoid a single-frame reversal.
      const wrapped = angle - Math.PI * 2 * Math.round((angle - previous) / (Math.PI * 2))
      previous = wrapped
      const excess = Math.sign(wrapped) * Math.max(0, Math.abs(wrapped) - 1.85)
      const share = new Q().setFromAxisAngle(axis, excess * 0.65)
      lower.multiply(share)
      local.premultiply(share.invert())

      const rollTurn = new Q().setFromAxisAngle(axis, 0.75 * MathUtils.clamp(wrapped, -1.92, 1.92))
      if (side === "Right") {
        // Ease the opposing rolls at peak flexion. Counter each axial
        // turn on the child so the elbow and wrist keep their paths
        // and the hand keeps its orientation in world space.
        const phase = MathUtils.smoothstep(i, 23, 36) * (1 - MathUtils.smoothstep(i, 47, 61))
        const swing = new Q().setFromAxisAngle(new V(...fore.getTranslation()).normalize(), 0.36 * phase)
        arm.multiply(swing)
        lower.premultiply(swing.invert())
        const correction = new Q().setFromAxisAngle(axis, -0.32 * phase)
        lower.multiply(correction)
        local.premultiply(correction.invert())
        rollTurn.multiply(new Q().setFromAxisAngle(axis, 0.14 * phase))
      }
      for (const [bone, q] of [
        [upper, arm],
        [fore, lower],
        [roll, rollTurn],
        [hand, local],
      ])
        tracks.get(bone).setElement(i, q.normalize().toArray())
      tracks.get(half).setElement(i, qmix(upper.getRotation(), arm.toArray(), 0.5))
    }
  }
  recover(clip)
}

// A hand pose for each beat, with a staggered opening and a softer
// return. The rig already has curvature in the fingertips at rest.
function fingers(bones, bind, tracks) {
  const hand = bones.RightHand
  hand.setExtras({ ...hand.getExtras(), d20PosedShot: true })
  const p = (b) => point(bind(b))
  const along = vec(p(hand), p(bones.RightHandMiddle1))
  const across = vec(p(bones.RightHandPinky1), p(bones.RightHandIndex1))
  const palm = across.cross(along).normalize()
  for (const [finger, hold, soft, open, lag] of [
    ["Index", [11, 58, 26], [13, 24, 10], [1, 3, 3], 0],
    ["Middle", [13, 62, 24], [16, 25, 14], [4, 7, 1], 0.22],
    ["Ring", [19, 55, 23], [21, 28, 14], [8, 10, 5], 0.51],
    ["Pinky", [28, 43, 23], [23, 32, 14], [15, 16, 8], 0.87],
    ["Thumb", [17, 11, 6], [9, 8, 3], [5, 7, 2], 0.4],
  ]) {
    const joints = [1, 2, 3].map((i) => bones["RightHand" + finger + i])
    const close = finger === "Thumb" ? vec(p(joints[0]), p(bones.RightHandIndex1).addScaledVector(palm, 0.03)) : palm
    const axis = vec(p(joints[0]), p(joints[1])).cross(close).normalize()
    for (const [j, b] of joints.entries()) {
      const local = axis.clone().applyQuaternion(inv(rot(bind(b))))
      const keys = tracks.get(b)
      for (let i = 0; i < keys.getCount(); i++) {
        const gather = MathUtils.smoothstep(i, 3 + lag, 14 + lag)
        const letGo = MathUtils.smoothstep(i, 44.45 + lag, 47 + lag + 0.3 * j)
        const relax = MathUtils.smoothstep(i, 48 + lag, 62)
        const sweep = MathUtils.lerp(soft[j], hold[j], gather)
        const deg = MathUtils.lerp(MathUtils.lerp(sweep, open[j], letGo), soft[j], relax)
        keys.setElement(
          i,
          rest(b)
            .multiply(new Q().setFromAxisAngle(local, MathUtils.degToRad(deg)))
            .toArray(),
        )
      }
    }
  }
}

// Keep the on-screen hand silhouette compact. The scanned knuckles
// spread apart, so each digit needs its own amount of lateral motion.
function steadyHand(bones, bind, tracks) {
  const hand = bones.LeftHand
  const p = (b) => point(bind(b))
  const along = vec(p(hand), p(bones.LeftHandMiddle1))
  const across = vec(p(bones.LeftHandPinky1), p(bones.LeftHandIndex1))
  const palm = along.clone().cross(across).normalize()
  for (const [finger, splay, turns] of [
    ["Index", -13, [10, 61, 20]],
    ["Middle", 4, [48, 33, 49]],
    ["Ring", 19, [36, 26, 46]],
    ["Pinky", 15, [-10, 21, 32]],
    ["Thumb", 0, [17, 8, 5]],
  ]) {
    const joints = [1, 2, 3].map((i) => bones["LeftHand" + finger + i])
    const close = finger === "Thumb" ? vec(p(joints[0]), p(bones.LeftHandIndex1).addScaledVector(palm, 0.03)) : palm
    const axis = vec(p(joints[0]), p(joints[1])).cross(close).normalize()
    const width = across.clone().addScaledVector(along, -along.dot(across)).normalize()
    for (const [j, b] of joints.entries()) {
      const local = inv(rot(bind(b)))
      const delta = new Q().setFromAxisAngle(axis.clone().applyQuaternion(local), MathUtils.degToRad(turns[j]))
      if (!j && splay) {
        const spread = new V(...joints[1].getTranslation())
          .applyQuaternion(delta)
          .cross(width.clone().applyQuaternion(local))
          .normalize()
        delta.premultiply(new Q().setFromAxisAngle(spread, MathUtils.degToRad(splay)))
      }
      const keys = tracks.get(b)
      for (let i = 0; i < keys.getCount(); i++) keys.setElement(i, rest(b).multiply(delta).toArray())
    }
  }
}

// The game transitions back to idle. In the library this clip repeats,
// so finish and begin in the same relaxed three-quarter pose.
function recover(clip) {
  for (const channel of clip.listChannels()) {
    if (channel.getTargetPath() !== "rotation") continue
    const a = channel.getSampler().getOutput(),
      at = (i) => a.getElement(i, [])
    const join = qmix(at(3), at(4), 0.5)
    const early = Array.from({ length: 12 }, (_, i) => at(i))
    for (let i = 0; i < 11; i++) {
      const f = 3.5 + 7.5 * (i / 11) ** 1.6
      a.setElement(i, qmix(early[Math.floor(f)], early[Math.ceil(f)], f % 1))
    }
    for (let i = 51; i <= 64; i++) {
      a.setElement(i, qmix(at(i), join, MathUtils.smoothstep(i, 51, 64)))
    }
  }
}
