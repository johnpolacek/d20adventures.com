import { qmix } from "../../pipeline/quat.ts"
import { posed, mul, skinPoint } from "../../pipeline/pose.ts"

// Blend a few frames across the seam as on Thalbern. Use the same keys
// on either side of the join so the cycle keeps moving through it.
export function cycle(clip) {
  const radius = { Walk: 2, Run: 2, Sprint: 3 }[clip.getName()]
  if (!radius) return
  for (const ch of clip.listChannels()) {
    const sampler = ch.getSampler()
    const times = sampler.getInput(),
      track = sampler.getOutput()
    const last = times.getCount() - 1
    if (times.getScalar(last) > last / 30) times.setScalar(last, last / 30 - 5e-8)
    const a = track.getElement(last - radius, []),
      b = track.getElement(radius, [])
    for (let i = 1 - radius; i < radius; i++) {
      const t = (i + radius) / (2 * radius)
      const v = ch.getTargetPath() === "rotation" ? qmix(a, b, t) : a.map((x, k) => x * (1 - t) + b[k] * t)
      track.setElement(i < 0 ? last + i : i, v)
      if (!i) track.setElement(last, v)
    }
  }
}

// Sample the light model once. Carry the same hip corrections to every
// level so changing detail never shifts the character in the room.
export function clearance(root, clip) {
  const skin = root.listSkins()[0],
    joints = skin.listJoints()
  const bind = joints.map((_, i) => skin.getInverseBindMatrices().getElement(i, []))
  const p = root.listMeshes()[0].listPrimitives()[0]
  const pts = Array.from({ length: p.getAttribute("POSITION").getCount() }, (_, i) =>
    ["POSITION", "JOINTS_0", "WEIGHTS_0"].map((k) => p.getAttribute(k).getElement(i, [])),
  )
  function low(m) {
    const matrices = joints.map((b, i) => mul(m(b), bind[i]))
    let y = Infinity
    for (const [v, j, w] of pts) y = Math.min(y, skinPoint(v, j, w, matrices)[1])
    return y
  }
  const floor = low(posed(null)(0))
  const pose = posed(clip)
  const hip = hipTrack(clip)
  const lifts = Array.from({ length: hip.getCount() }, (_, i) => Math.max(0, floor - low(pose(i / 30)) - 0.004))
  return lifts.map((v, i) => Math.max(v, ((lifts[i - 1] ?? v) + 2 * v + (lifts[i + 1] ?? v)) / 4))
}

export function hipTrack(clip) {
  return clip
    .listChannels()
    .find((c) => c.getTargetPath() === "translation" && c.getTargetNode().getName() === "Hips")
    .getSampler()
    .getOutput()
}

// Remove common horizontal drift from the planted feet during Cast.
export function plant(skin, clip) {
  const feet = skin.listJoints().filter((b) => /Foot$|ToeBase$/.test(b.getName()))
  const pose = posed(clip)
  const hip = hipTrack(clip)
  const centers = Array.from({ length: hip.getCount() }, (_, i) => {
    const m = pose(i / 30)
    return [12, 14].map((k) => feet.reduce((s, b) => s + m(b)[k], 0) / feet.length)
  })
  centers.forEach(([u, v], i) => {
    const [x, y, z] = hip.getElement(i, [])
    hip.setElement(i, [x + centers[0][0] - u, y, z + centers[0][1] - v])
  })
}
