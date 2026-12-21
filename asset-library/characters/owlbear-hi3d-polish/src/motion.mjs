import { posed, mul } from "../../../pipeline/pose.ts"
import { qmix, qinv, qmul, qturn } from "../../../pipeline/quat.ts"
const at = (a, i) => a.getElement(i, [])
export function condition(clip) {
  const name = clip.getName(),
    tracks = clip.listChannels()
  // Round the join in the idle and walk cycles. Leave the
  // middle of the stride and attack timing alone.
  if (["Idle", "Walk", "Idle Heavy", "Walk Heavy"].includes(name)) {
    // A 30 Hz cycle can round up by a fraction of a microsecond as
    // float32. Keep it on its last whole frame when sampled at 60 Hz.
    for (const input of new Set(tracks.map((c) => c.getSampler().getInput()))) {
      const n = input.getCount() - 1
      if (input.getScalar(n) > n / 30) input.setScalar(n, n / 30 - 5e-8)
    }
    for (const c of tracks) {
      const a = c.getSampler().getOutput(),
        last = a.getCount() - 1
      const f = 3,
        A = at(a, last - f),
        B = at(a, f)
      for (let i = 1 - f; i < f; i++) {
        const t = (i + f) / (2 * f)
        const val = c.getTargetPath() === "rotation" ? qmix(A, B, t) : A.map((v, k) => v * (1 - t) + B[k] * t)
        a.setElement(i < 0 ? last + i : i, val)
        if (!i) a.setElement(last, val)
      }
    }
  }
}
export function floor(root, clip) {
  const skin = root.listSkins()[0],
    joints = skin.listJoints()
  const bind = joints.map((j, i) => at(skin.getInverseBindMatrices(), i))
  const hip = clip
    .listChannels()
    .find((c) => c.getTargetPath() === "translation")
    .getSampler()
  const pose = posed(clip),
    p = root.listMeshes()[0].listPrimitives()[0]
  const points = []
  for (let i = 0; i < p.getAttribute("POSITION").getCount(); i++) {
    const [pt, j, w] = ["POSITION", "JOINTS_0", "WEIGHTS_0"].map((k) => at(p.getAttribute(k), i))
    if (pt[1] > -0.65 && !["Fall", "Claw", "Claw Hook"].includes(clip.getName())) continue
    const sum = w.reduce((a, b) => a + b)
    points.push([pt, j, w.map((v) => v / sum)])
  }
  const rest = posed(null)(0)
  const base = joints.map((b, i) => mul(rest(b), bind[i]))
  let ground = Infinity
  for (const [[x, y, z], j, w] of points) {
    const h = j.reduce((acc, id, k) => {
      const b = base[id]
      return acc + w[k] * (x * b[1] + y * b[5] + z * b[9] + b[13])
    }, 0)
    ground = Math.min(ground, h)
  }
  const rows = [],
    between = [],
    ankles = joints.filter((b) => /Foot$|ToeBase$/.test(b.getName()))
  const feet = []
  for (let f = 0; f < hip.getInput().getCount() - 0.75; f += 0.5) {
    const m = pose(f / 30)
    const frame = joints.map((b, i) => mul(m(b), bind[i]))
    let low = 1e6
    for (const [[x, y, z], j, w] of points) {
      let d = 0
      for (let k = 0; k < 4; k++) {
        const b = frame[j[k]]
        d += w[k] * (x * b[1] + y * b[5] + z * b[9] + b[13])
      }
      low = Math.min(d, low)
    }
    if (f % 1) {
      between.push(ground - low)
      continue
    }
    feet.push([12, 14].map((k) => ankles.reduce((s, b) => s + m(b)[k], 0) / ankles.length))
    rows.push(ground - low)
  }
  const name = clip.getName()
  const result = rows.map((v, i) => {
    const avg = (2 * v + (rows[i - 1] ?? v) + (rows[i + 1] ?? v)) / 4
    const lift = name === "Fall" ? Math.max(0, avg) : avg
    const lock = ["Hit", "Idle", "Roar", "Idle Heavy"].includes(name) ? 0.85 : 0
    return [(feet[0][0] - feet[i][0]) * lock, Math.max(v - 0.004, lift), (feet[0][1] - feet[i][1]) * lock]
  })
  // A toe can be lowest between source samples as the foot rolls through.
  between.forEach((h, i) => {
    const lift = Math.max(0, h - 0.005 - (result[i][1] + result[i + 1][1]) / 2)
    result[i][1] += lift
    result[i + 1][1] += lift
  })
  if (["Idle", "Walk", "Idle Heavy", "Walk Heavy"].includes(name))
    result[0][1] = result.at(-1)[1] = Math.max(result[0][1], result.at(-1)[1])
  return result
}
export function adjust(clip, deltas) {
  const hip = clip
    .listChannels()
    .find((c) => c.getTargetPath() === "translation")
    .getSampler()
    .getOutput()
  deltas.forEach((d, i) =>
    hip.setElement(
      i,
      at(hip, i).map((v, j) => v + d[j]),
    ),
  )
}

// The right paw dragged through its forward swing. Flex the knee,
// take half the turn at the hip and keep the sole's world orientation.
export function stride(clip, angle = 0.44) {
  const rotations = new Map(
    clip
      .listChannels()
      .filter((c) => c.getTargetPath() === "rotation")
      .map((c) => [c.getTargetNode(), c.getSampler().getOutput()]),
  )
  const world = (b, i) =>
    b ? qmul(world(b.getParentNode(), i), rotations.has(b) ? at(rotations.get(b), i) : b.getRotation()) : [0, 0, 0, 1]
  for (const [bone, sign] of [
    ["RightFoot", -1],
    ["RightLeg", 2],
    ["RightUpLeg", -1],
  ]) {
    const b = [...rotations.keys()].find((b) => b.getName() === bone),
      a = rotations.get(b)
    for (let i = 1; i < 18; i++) {
      const parent = world(b.getParentNode(), i)
      const turn = 0.5 * angle * sign * Math.sin((Math.PI * (i - 1)) / 17) ** 2
      const delta = qmul(qinv(parent), qmul([Math.sin(turn), 0, 0, Math.cos(turn)], parent))
      a.setElement(i, qmul(delta, at(a, i)))
    }
  }
}

// Broad paws and deep haunches have less room to fold than a human rig.
// Keep the roar planted and take the extremes out of the wrist and knee bends.
export function limit(clip) {
  const name = clip.getName()
  for (const c of clip.listChannels()) {
    if (c.getTargetPath() !== "rotation") continue
    const bone = c.getTargetNode(),
      key = bone.getName(),
      out = c.getSampler().getOutput()
    const plant = name === "Roar" && /^(Hips|(Right|Left)(UpLeg|Leg|Foot|ToeBase))$/.test(key)
    const knee = key === "RightLeg" && ["Claw", "Fall"].includes(name)
    const paw = /^(Right|Left)Hand$/.test(key) && ["Claw", "Claw Hook", "Roar", "Fall"].includes(name)
    if (!plant && !knee && !paw) continue
    const target = plant ? at(out, 0) : bone.getRotation()
    for (let i = 0; i < out.getCount(); i++) {
      const t = i / 30
      const amount = plant ? 0.84 : paw ? 0.42 : 0.28 * Math.exp(-(((t - 0.87) / (name === "Claw" ? 0.48 : 0.28)) ** 2))
      out.setElement(i, qmix(at(out, i), target, amount))
    }
  }
}

// Give the forearms and claws room to clear the thighs through each loop.
export function splay(clip, leftDeg, rightDeg) {
  const rotations = new Map(
    clip
      .listChannels()
      .filter((c) => c.getTargetPath() === "rotation")
      .map((c) => [c.getTargetNode(), c.getSampler().getOutput()]),
  )
  const byName = Object.fromEntries([...rotations.keys()].map((b) => [b.getName(), b]))
  const world = (b, i) =>
    b ? qmul(world(b.getParentNode(), i), rotations.has(b) ? at(rotations.get(b), i) : b.getRotation()) : [0, 0, 0, 1]
  const spine = byName.Spine2 ?? byName.Hips
  // In Idle Heavy the chest points almost straight down. Start from model forward
  // and tilt each axis to let the hunched shoulders roll without pinching the coat.
  const idle = clip.getName() === "Idle Heavy" || clip.getName() === "Idle"
  for (const [side, deg] of [
    ["Left", leftDeg],
    ["Right", rightDeg],
  ]) {
    if (!deg) continue
    const sign = side === "Left" ? 1 : -1
    const tilt = clip.getName() === "Idle Heavy" ? (side === "Left" ? 0.25 : -0.5) : 0
    const idleAxis = [0, tilt, 1].map((x) => x / Math.hypot(tilt, 1))
    const halfAngle = 0.5 * ((deg * Math.PI) / 180) * sign
    const arm = byName[side + "Arm"]
    const half = byName[side + "ArmHalf"]
    const armOut = rotations.get(arm)
    const halfOut = rotations.get(half)
    if (!armOut) continue
    for (let i = 0; i < armOut.getCount(); i++) {
      const fwd = idle ? idleAxis : qturn(world(spine, i), [0, 0, 1])
      const s = Math.sin(halfAngle)
      const turn = [fwd[0] * s, fwd[1] * s, fwd[2] * s, Math.cos(halfAngle)]
      const parent = world(arm.getParentNode(), i)
      const delta = qmul(qinv(parent), qmul(turn, parent))
      const next = qmul(delta, at(armOut, i))
      armOut.setElement(i, next)
      if (halfOut) halfOut.setElement(i, qmix(arm.getRotation(), next, 0.5))
    }
  }
}
