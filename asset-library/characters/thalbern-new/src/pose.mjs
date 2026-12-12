import { posed, mul } from "../../../pipeline/pose.ts"
import { qmul, qinv, qmix, qturn, qbetween } from "../../../pipeline/quat.ts"

// Cap excessive raises in the clip in the chest's local frame. Adjust the
// parent, so that the wrist and fingers follow without a counter-rotation.
export function condition(root, clip) {
  const joint = (n) => root.listNodes().find((b) => b.getName() === n)
  const channels = clip.listChannels()
  const hips = channels.find((c) => c.getTargetPath() === "translation").getSampler()
  const rot = (n) =>
    channels
      .find((c) => c.getTargetNode() === joint(n) && c.getTargetPath() === "rotation")
      .getSampler()
      .getOutput()
  const total = hips.getInput().getCount()
  const value = (a, i) => a.getElement(i, [])
  const rad = Math.PI / 180
  const quaternion = (b, i) => {
    const q = channels
      .find((c) => c.getTargetNode() === b && c.getTargetPath() === "rotation")
      ?.getSampler()
      .getOutput()
    const local = q ? value(q, i) : b.getRotation()
    return b.getParentNode() ? qmul(quaternion(b.getParentNode(), i), local) : local
  }
  const shoulder = joint("RightShoulder"),
    arm = rot("RightArm")
  const rest = joint("Spine2").getWorldMatrix()
  for (let i = 0; i < total; i++) {
    if (clip.getName() === "Idle") {
      const up = rot("Head")
      const q = quaternion(joint("Neck"), i)
      up.setElement(i, qmul(qmul(qmul(qinv(q), [-Math.sin(0.045), 0, 0, Math.cos(0.045)]), q), value(up, i)))
    }
    const down = qturn(quaternion(joint("Spine2"), i), [-rest[1], -rest[5], -rest[9]])
    const q = quaternion(shoulder, i)
    const d = qturn(qinv(q), down)
    const upper = qturn(value(arm, i), [0, 1, 0])
    const angle = Math.acos(
      Math.max(
        -1,
        Math.min(
          1,
          upper.reduce((n, x, j) => n + x * d[j], 0),
        ),
      ),
    )
    if (angle > 97 * rad) {
      const excess = angle - 97 * rad - 6 * rad * Math.tanh((angle - 97 * rad) / (6 * rad))
      const target = d.map((v, k) => upper[k] * Math.sin(angle - excess) + v * Math.sin(excess))
      arm.setElement(i, qmul(qbetween(upper, target), value(arm, i)))
    }
  }
  // Give the fingers a relaxed curl where the runtime has no prop.
  for (const [s, sign] of [
    ["Left", 1],
    ["Right", -1],
  ]) {
    for (const [j, f] of ["Index", "Middle", "Ring", "Pinky"].entries()) {
      for (let k = 1; k <= 3; k++) {
        const b = joint(s + "Hand" + f + k)
        const a = rot(b.getName()),
          inv = qinv(quaternionRest(b))
        const axis = qturn(inv, [0, 0, -sign])
        const t = ([0, 6, 18, 10][k] * rad * (0.65 + j * 0.15)) / 2
        const dq = [...axis.map((x) => x * Math.sin(t)), Math.cos(t)]
        for (let i = 0; i < total; i++) a.setElement(i, qmul(value(a, i), dq))
      }
    }
  }
  function quaternionRest(b) {
    return b.getParentNode() ? qmul(quaternionRest(b.getParentNode()), b.getRotation()) : b.getRotation()
  }
  if (["Run", "Walk"].includes(clip.getName())) {
    // On the run, put the loop seam in flight so the crossfade cannot
    // shorten the planted part of one stride. Blend only around the seam.
    for (const c of channels) {
      const a = c.getSampler().getOutput(),
        rotation = c.getTargetPath() === "rotation"
      const phase = clip.getName() === "Run" ? 9 : 0
      const keys = Array.from({ length: total }, (_, i) => value(a, (i + phase) % (total - 1)))
      keys.forEach((v, i) => a.setElement(i, v))
      const qa = value(a, total - 3),
        qb = value(a, 2)
      for (let k = -1; k <= 1; k++) {
        const t = (k + 2) / 4
        const v = rotation ? qmix(qa, qb, t) : qa.map((x, j) => x + (qb[j] - x) * t)
        a.setElement(k >= 0 ? k : total - 1 + k, v)
        if (!k) a.setElement(total - 1, v)
      }
    }
  }
}
export function contact(root, clip) {
  // Sample the final sole vertices. Keep flight on the jog and the dive,
  // and include other body parts as support once he falls.
  const skin = root.listSkins()[0],
    joints = skin.listJoints()
  const inv = joints.map((_, i) => skin.getInverseBindMatrices().getElement(i, []))
  const hip = clip.listChannels().find((c) => c.getTargetPath() === "translation")
  const track = hip.getSampler(),
    keys = track.getOutput(),
    world = posed(clip)
  const parts = []
  for (const mesh of root.listMeshes()) {
    if (clip.getName() !== "Fall" && !mesh.getName().includes("boots")) continue
    for (const p of mesh.listPrimitives()) parts.push(["POSITION", "JOINTS_0", "WEIGHTS_0"].map((k) => p.getAttribute(k).getArray()))
  }
  if (!parts.length) return
  const corrections = []
  for (let f = 0; f < keys.getCount(); f++) {
    const m = world(track.getInput().getScalar(f))
    const matrices = joints.map((j, i) => mul(m(j), inv[i]))
    let low = 1e6
    for (const [p, j, w] of parts)
      for (let i = 0, b = 0; i < p.length; i += 3, b += 4) {
        let y = 0
        for (let k = b; k < b + 4; k++) {
          if (!w[k]) continue
          const M = matrices[j[k]]
          y += w[k] * (p[i] * M[1] + p[i + 1] * M[5] + p[i + 2] * M[9] + M[13])
        }
        low = Math.min(low, y)
      }
    corrections.push(-low)
  }
  const offsets = corrections.map((v, i) => {
    let d = (2 * v + (corrections[i - 1] ?? v) + (corrections[i + 1] ?? v)) * 0.25
    if (["Dodge", "Run"].includes(clip.getName())) d = Math.max(d, Math.max(...corrections) - 0.024)
    return Math.max(v - 0.006, d)
  })
  if (["Walk", "Idle", "Run"].includes(clip.getName())) offsets[0] = offsets[offsets.length - 1] = Math.max(offsets[0], offsets.at(-1))
  const up = hip.getTargetNode().getParentNode().getWorldMatrix()
  offsets.forEach((d, i) =>
    keys.setElement(
      i,
      keys.getElement(i, []).map((v, j) => v + d * up[1 + j * 4]),
    ),
  )
}

// As he lands, roll the hips, let the back straps give, and let the kit
// slide out to either side. Then contact() solves for the new ground line.
export function settle(doc, clip) {
  if (clip.getName() !== "Fall") return
  const root = doc.getRoot(),
    track = clip.listChannels().find((c) => c.getTargetNode().getName() === "Hips" && c.getTargetPath() === "rotation")
  const times = track.getSampler().getInput(),
    turn = track.getSampler().getOutput()
  const ramp = (t) => {
    const u = Math.max(0, Math.min(1, (t - 0.45) / 0.56))
    return u * u * (3 - 2 * u)
  }
  const parent = track.getTargetNode().getParentNode().getWorldMatrix()
  for (let i = 0; i < times.getCount(); i++) {
    const a = 0.035 * ramp(times.getScalar(i))
    const dq = [parent[0] * Math.sin(a), parent[4] * Math.sin(a), parent[8] * Math.sin(a), Math.cos(a)]
    turn.setElement(i, qmul(dq, turn.getElement(i, [])))
  }
  for (const [name, x, z] of [
    ["PackStrap", -0.19, 0.151],
    ["BackSling", 0.23, 0.071],
  ]) {
    const node = root.listNodes().find((n) => n.getName() === name)
    const m = node.getParentNode().getWorldMatrix()
    const values = new Float32Array(times.getCount() * 3)
    for (let i = 0; i < times.getCount(); i++) {
      const u = ramp(times.getScalar(i))
      values.set(
        node.getTranslation().map((v, k) => v + m[k * 4] * u * x + m[k * 4 + 2] * u * u * z),
        3 * i,
      )
    }
    const output = doc.createAccessor().setType("VEC3").setBuffer(root.listBuffers()[0]).setArray(values)
    const sampler = doc.createAnimationSampler().setInput(times).setOutput(output)
    clip.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath("translation").setSampler(sampler))
  }
}
