import assert from "node:assert/strict"
import { test } from "node:test"
import { Document } from "@gltf-transform/core"
import { bakeJiggle } from "./jiggle"
import type { Quat } from "./quat"

const RAD = Math.PI / 180
const DEG = 180 / Math.PI

function angleDeg(a: Quat, b: Quat): number {
  const dot = Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))
  return 2 * Math.acos(dot) * DEG
}

function buildTailedCreature(opts: { loops?: boolean } = {}): Document {
  const doc = new Document()
  const buf = doc.createBuffer()

  const hips = doc.createNode("Hips").setTranslation([0, 1, 0])
  // 3-link tail extending backward along -Z.
  const tail1 = doc.createNode("tail_01").setTranslation([0, 0, -0.3])
  const tail2 = doc.createNode("tail_02").setTranslation([0, 0, -0.3])
  const tail3 = doc.createNode("tail_03").setTranslation([0, 0, -0.3])
  hips.addChild(tail1)
  tail1.addChild(tail2)
  tail2.addChild(tail3)

  const skin = doc.createSkin("rig").addJoint(hips).addJoint(tail1).addJoint(tail2).addJoint(tail3)
  void skin

  const count = 31
  const times = new Float32Array(count)
  const rots = new Float32Array(count * 4)
  const pos = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const t = i / 30
    times[i] = t
    const phase = opts.loops ? Math.sin(t * Math.PI * 2) : Math.sin(t * Math.PI * 1.5)
    const yaw = phase * 35 * RAD
    rots.set([0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], i * 4)
    pos.set([phase * 0.15, 1 + Math.abs(phase) * 0.05, 0], i * 3)
  }

  const anim = doc.createAnimation(opts.loops ? "Walk" : "Attack")
  const inAcc = doc.createAccessor().setType("SCALAR").setArray(times).setBuffer(buf)
  const rotSampler = doc.createAnimationSampler().setInput(inAcc).setOutput(doc.createAccessor().setType("VEC4").setArray(rots).setBuffer(buf))
  const posSampler = doc.createAnimationSampler().setInput(inAcc).setOutput(doc.createAccessor().setType("VEC3").setArray(pos).setBuffer(buf))
  anim.addSampler(rotSampler).addChannel(doc.createAnimationChannel().setTargetNode(hips).setTargetPath("rotation").setSampler(rotSampler))
  anim.addSampler(posSampler).addChannel(doc.createAnimationChannel().setTargetNode(hips).setTargetPath("translation").setSampler(posSampler))

  return doc
}

test("bakeJiggle returns null when no requested bones exist", () => {
  const doc = buildTailedCreature()
  assert.equal(bakeJiggle(doc, ["nonexistent_bone"]), null)
})

test("bakeJiggle simulates secondary tail chain, respects maxAngleDeg, and replaces stale channels cleanly", () => {
  const doc = buildTailedCreature({ loops: false })
  const report = bakeJiggle(doc, {
    bones: ["tail_03", "tail_01", "tail_02"], // intentionally out of order to test parent-first sorting
    stiffness: 0.22,
    damping: 0.14,
    gravity: 0.25,
    maxAngleDeg: 35,
  })
  assert.ok(report !== null)
  assert.deepEqual(report.bones, ["tail_01", "tail_02", "tail_03"])
  assert.equal(report.clips, 1)
  assert.ok(report.maxDeflectionDeg > 1, `expected dynamic tail deflection, got ${report.maxDeflectionDeg}°`)
  assert.ok(report.maxDeflectionDeg <= 35.1, `expected deflection <= 35°, got ${report.maxDeflectionDeg}°`)

  const anim = doc.getRoot().listAnimations()[0]
  for (const name of ["tail_01", "tail_02", "tail_03"]) {
    const channels = anim.listChannels().filter((c) => c.getTargetNode()?.getName() === name && c.getTargetPath() === "rotation")
    assert.equal(channels.length, 1, `expected 1 rotation channel on ${name}`)
    const out = channels[0].getSampler()!.getOutput()!
    assert.equal(out.getCount(), 31)
    // Verify the baked quaternions are valid unit quaternions and not all identical.
    let spread = 0
    const q0 = out.getElement(0, [0, 0, 0, 1]) as Quat
    for (let i = 0; i < out.getCount(); i++) {
      const q = out.getElement(i, [0, 0, 0, 1]) as Quat
      const len = Math.hypot(q[0], q[1], q[2], q[3])
      assert.ok(Math.abs(len - 1) < 1e-4, `non-unit quaternion on ${name}[${i}]`)
      spread = Math.max(spread, angleDeg(q0, q))
    }
    assert.ok(spread > 0.5, `expected motion over time on ${name}, got spread ${spread}°`)
  }

  // Re-running bakeJiggle must strip stale channels rather than duplicating them.
  bakeJiggle(doc, ["tail_01", "tail_02", "tail_03"])
  const tail1Chans = anim.listChannels().filter((c) => c.getTargetNode()?.getName() === "tail_01" && c.getTargetPath() === "rotation")
  assert.equal(tail1Chans.length, 1)
})

test("bakeJiggle closes looping clips smoothly at the loop seam", () => {
  const doc = buildTailedCreature({ loops: true })
  const report = bakeJiggle(doc, ["tail_01", "tail_02", "tail_03"])
  assert.ok(report !== null)

  const anim = doc.getRoot().listAnimations()[0]
  for (const name of ["tail_01", "tail_02", "tail_03"]) {
    const ch = anim.listChannels().find((c) => c.getTargetNode()?.getName() === name && c.getTargetPath() === "rotation")!
    const out = ch.getSampler()!.getOutput()!
    const first = out.getElement(0, [0, 0, 0, 1]) as Quat
    const last = out.getElement(out.getCount() - 1, [0, 0, 0, 1]) as Quat
    assert.ok(angleDeg(first, last) < 0.05, `loop seam pop on ${name}: ${angleDeg(first, last)}°`)
  }
})
