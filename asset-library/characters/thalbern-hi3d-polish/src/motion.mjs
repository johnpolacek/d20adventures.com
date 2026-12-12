import { shoot } from "./shoot.mjs"
import { posed, mul } from "../../../pipeline/pose.ts"
import { qmix, qinv, qmul } from "../../../pipeline/quat.ts"
const at = (a, i) => a.getElement(i, [])
export function condition(clip) {
  const name = clip.getName(),
    tracks = clip.listChannels()
  const rotations = new Map(
    tracks.filter((c) => c.getTargetPath() === "rotation").map((c) => [c.getTargetNode(), c.getSampler().getOutput()]),
  )
  const global = (b, i) =>
    b ? qmul(global(b.getParentNode(), i), rotations.has(b) ? at(rotations.get(b), i) : b.getRotation()) : [0, 0, 0, 1]
  if (name === "Shoot") shoot(clip)
  const head = [...rotations.keys()].find((b) => b.getName() === "Head")
  const out = rotations.get(head)
  if (["Idle", "Walk"].includes(name)) {
    for (let i = 0; i < out.getCount(); i++) {
      const parent = global(head.getParentNode(), i)
      const a = name === "Idle" ? -0.082 : -0.035
      const delta = qmul(qinv(parent), qmul([Math.sin(a), 0, 0, Math.cos(a)], parent))
      out.setElement(i, qmul(delta, at(out, i)))
    }
  }
  // Round the join in the two fast cycles and the sidestep. Leave the
  // middle of the stride and attack timing alone.
  if (["Run", "Sprint", "Strafe"].includes(name)) {
    // A 30 Hz cycle can round up by a fraction of a microsecond as
    // float32. Keep it on its last whole frame when sampled at 60 Hz.
    for (const input of new Set(tracks.map((c) => c.getSampler().getInput()))) {
      const n = input.getCount() - 1
      if (input.getScalar(n) > n / 30) input.setScalar(n, n / 30 - 5e-8)
    }
    for (const c of tracks) {
      const a = c.getSampler().getOutput(),
        last = a.getCount() - 1
      const f = name === "Run" ? 2 : 3,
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
    if (pt[1] > -0.65 && !["Fall", "Dodge"].includes(clip.getName())) continue
    const sum = w.reduce((a, b) => a + b)
    points.push([pt, j, w.map((v) => v / sum)])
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
      between.push(-0.91046 - low)
      continue
    }
    feet.push([12, 14].map((k) => ankles.reduce((s, b) => s + m(b)[k], 0) / ankles.length))
    rows.push(-0.91046 - low)
  }
  const name = clip.getName()
  const result = rows.map((v, i) => {
    const avg = (2 * v + (rows[i - 1] ?? v) + (rows[i + 1] ?? v)) / 4
    const lift = ["Dodge", "Run", "Sprint", "Sidestep", "Fall"].includes(name) ? Math.max(avg, 0) : avg
    if (name === "Run") return [0, Math.max(0, v), 0]
    const lock = ["Hit", "Cast", "Idle", "Shoot"].includes(name) ? 0.85 : 0
    return [(feet[0][0] - feet[i][0]) * lock, Math.max(v - 0.004, lift), (feet[0][1] - feet[i][1]) * lock]
  })
  // A toe can be lowest between source samples as the foot rolls through.
  between.forEach((h, i) => {
    const lift = Math.max(0, h - 0.005 - (result[i][1] + result[i + 1][1]) / 2)
    result[i][1] += lift
    result[i + 1][1] += lift
  })
  if (["Sprint", "Walk", "Run", "Strafe", "Sneak"].includes(name))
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
export function eyelids(doc) {
  const root = doc.getRoot(),
    skin = root.listSkins()[0],
    head = skin.listJoints()[5]
  const rest = skin.getInverseBindMatrices()
  rest.setArray(new Float32Array([...rest.getArray(), ...at(rest, 5), ...at(rest, 5), ...at(rest, 5)]))
  const parts = ["LidLower", "LidForward", "LidRecede"].map((n) => {
    const b = doc.createNode(n)
    head.addChild(b)
    skin.addJoint(b)
    return b
  })
  for (const clip of root.listAnimations()) {
    const name = clip.getName()
    const t0 = { Idle: 1.68, "Sword Idle": 1.1, Hit: 0.09, Fall: 0.74, Shoot: 1.91, Cast: 1.18 }[name]
    if (t0 == null) continue
    const input = clip.listSamplers()[0].getInput()
    for (const [j, node] of parts.entries()) {
      const a = new Float32Array(input.getCount() * 3)
      for (let i = 0; i < input.getCount(); i++) {
        const t = input.getScalar(i) - t0
        const u = Math.max(0, Math.min(1, 1 + (t < 0 ? t / 0.087 : name === "Fall" ? 0 : (0.043 - t) / 0.157)))
        const focus = name === "Shoot" ? 0.17 * Math.max(0, Math.min(1, (t + 1.31) / 0.52, (-t - 0.25) / 0.21)) : 0
        const f = Math.max(focus, u * u * (3 - 2 * u))
        a.set(
          [
            [0, -0.022 * f, 0.007 * Math.sin(Math.PI * f)],
            [0, 0, 0.022 * f],
            [0, 0, -0.022 * f],
          ][j],
          3 * i,
        )
      }
      const output = doc.createAccessor().setType("VEC3").setBuffer(root.listBuffers()[0]).setArray(a)
      const sampler = doc.createAnimationSampler().setInput(input).setOutput(output)
      clip
        .addSampler(sampler)
        .addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath("translation").setSampler(sampler))
    }
  }
}
