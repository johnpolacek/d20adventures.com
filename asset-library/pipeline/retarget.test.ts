import assert from "node:assert/strict"
import { test } from "node:test"
import { Document, type Node } from "@gltf-transform/core"
import { type Quat, qdampYaw, qinv, qmirrorX, qmul, qscale, qturn, qy, qyaw } from "./quat"
import { retarget } from "./retarget"

const RAD = Math.PI / 180
const DEG = 180 / Math.PI

function qaxis(ax: [number, number, number], deg: number): Quat {
  const half = (deg * RAD) / 2
  const s = Math.sin(half)
  const l = Math.hypot(ax[0], ax[1], ax[2]) || 1
  return [(ax[0] / l) * s, (ax[1] / l) * s, (ax[2] / l) * s, Math.cos(half)]
}

function angleDeg(a: Quat, b: Quat): number {
  const dot = Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))
  return 2 * Math.acos(dot) * DEG
}

/** Builds a minimal 22-bone Mixamo-named figure rig (A-pose or T-pose) + matching source library rig. */
function buildRigPair(sourceFrames: {
  times: number[]
  pelvisRot?: Quat[]
  pelvisPos?: [number, number, number][]
  rightArmRot?: Quat[]
  leftLegRot?: Quat[]
  spineRot?: Quat[]
}): { figure: Document; library: Document } {
  const figure = new Document()
  const fBuf = figure.createBuffer()
  const library = new Document()
  const lBuf = library.createBuffer()

  const addTree = (doc: Document, names: Record<string, string>) => {
    const nodes = new Map<string, Node>()
    const make = (key: string, parent: string | null, t: [number, number, number]) => {
      const n = doc.createNode(names[key]).setTranslation(t)
      if (parent) nodes.get(parent)!.addChild(n)
      nodes.set(key, n)
      return n
    }
    make("hips", null, [0, 1.0, 0])
    make("spine", "hips", [0, 0.15, 0])
    make("spine1", "spine", [0, 0.15, 0])
    make("spine2", "spine1", [0, 0.15, 0])
    make("neck", "spine2", [0, 0.15, 0])
    make("head", "neck", [0, 0.12, 0])
    for (const [side, sx] of [
      ["l", 1],
      ["r", -1],
    ] as const) {
      make(`shoulder_${side}`, "spine2", [0.1 * sx, 0.1, 0])
      make(`arm_${side}`, `shoulder_${side}`, [0.1 * sx, 0, 0])
      make(`forearm_${side}`, `arm_${side}`, [0.28 * sx, 0, 0])
      make(`hand_${side}`, `forearm_${side}`, [0.25 * sx, 0, 0])
      make(`upleg_${side}`, "hips", [0.1 * sx, -0.05, 0])
      make(`leg_${side}`, `upleg_${side}`, [0, -0.45, 0])
      make(`foot_${side}`, `leg_${side}`, [0, -0.45, 0])
      make(`toe_${side}`, `foot_${side}`, [0, -0.05, 0.12])
    }
    const skin = doc.createSkin("rig")
    for (const n of nodes.values()) skin.addJoint(n)
    return nodes
  }

  const fNames: Record<string, string> = {
    hips: "mixamorig:Hips",
    spine: "mixamorig:Spine",
    spine1: "mixamorig:Spine1",
    spine2: "mixamorig:Spine2",
    neck: "mixamorig:Neck",
    head: "mixamorig:Head",
    shoulder_l: "mixamorig:LeftShoulder",
    arm_l: "mixamorig:LeftArm",
    forearm_l: "mixamorig:LeftForeArm",
    hand_l: "mixamorig:LeftHand",
    upleg_l: "mixamorig:LeftUpLeg",
    leg_l: "mixamorig:LeftLeg",
    foot_l: "mixamorig:LeftFoot",
    toe_l: "mixamorig:LeftToeBase",
    shoulder_r: "mixamorig:RightShoulder",
    arm_r: "mixamorig:RightArm",
    forearm_r: "mixamorig:RightForeArm",
    hand_r: "mixamorig:RightHand",
    upleg_r: "mixamorig:RightUpLeg",
    leg_r: "mixamorig:RightLeg",
    foot_r: "mixamorig:RightFoot",
    toe_r: "mixamorig:RightToeBase",
  }
  const lNames: Record<string, string> = {
    hips: "pelvis",
    spine: "spine_01",
    spine1: "spine_02",
    spine2: "spine_03",
    neck: "neck_01",
    head: "Head",
    shoulder_l: "clavicle_l",
    arm_l: "upperarm_l",
    forearm_l: "lowerarm_l",
    hand_l: "hand_l",
    upleg_l: "thigh_l",
    leg_l: "calf_l",
    foot_l: "foot_l",
    toe_l: "ball_l",
    shoulder_r: "clavicle_r",
    arm_r: "upperarm_r",
    forearm_r: "lowerarm_r",
    hand_r: "hand_r",
    upleg_r: "thigh_r",
    leg_r: "calf_r",
    foot_r: "foot_r",
    toe_r: "ball_r",
  }

  addTree(figure, fNames)
  const lNodes = addTree(library, lNames)

  const anim = library.createAnimation("TestClip")
  const timesAcc = library.createAccessor().setType("SCALAR").setArray(new Float32Array(sourceFrames.times)).setBuffer(lBuf)
  const addRot = (key: string, qs: Quat[]) => {
    const out = library.createAccessor().setType("VEC4").setArray(new Float32Array(qs.flat())).setBuffer(lBuf)
    const sampler = library.createAnimationSampler().setInput(timesAcc).setOutput(out)
    anim.addSampler(sampler).addChannel(library.createAnimationChannel().setTargetNode(lNodes.get(key)!).setTargetPath("rotation").setSampler(sampler))
  }
  const addPos = (key: string, ps: [number, number, number][]) => {
    const out = library.createAccessor().setType("VEC3").setArray(new Float32Array(ps.flat())).setBuffer(lBuf)
    const sampler = library.createAnimationSampler().setInput(timesAcc).setOutput(out)
    anim.addSampler(sampler).addChannel(library.createAnimationChannel().setTargetNode(lNodes.get(key)!).setTargetPath("translation").setSampler(sampler))
  }

  if (sourceFrames.pelvisRot) addRot("hips", sourceFrames.pelvisRot)
  if (sourceFrames.pelvisPos) addPos("hips", sourceFrames.pelvisPos)
  if (sourceFrames.rightArmRot) addRot("arm_r", sourceFrames.rightArmRot)
  if (sourceFrames.leftLegRot) addRot("upleg_l", sourceFrames.leftLegRot)
  if (sourceFrames.spineRot) addRot("spine", sourceFrames.spineRot)

  // Keep fBuf referenced so figure has a buffer ready.
  void fBuf
  return { figure, library }
}

function getRotKey(doc: Document, clipName: string, boneName: string, frameIdx: number): Quat {
  const anim = doc.getRoot().listAnimations().find((a) => a.getName() === clipName)!
  const ch = anim.listChannels().find((c) => c.getTargetNode()?.getName() === boneName && c.getTargetPath() === "rotation")!
  const out = ch.getSampler()!.getOutput()!
  const idx = frameIdx < 0 ? out.getCount() + frameIdx : frameIdx
  return out.getElement(idx, [0, 0, 0, 1]) as Quat
}

function getPosKey(doc: Document, clipName: string, boneName: string, frameIdx: number): [number, number, number] {
  const anim = doc.getRoot().listAnimations().find((a) => a.getName() === clipName)!
  const ch = anim.listChannels().find((c) => c.getTargetNode()?.getName() === boneName && c.getTargetPath() === "translation")!
  const out = ch.getSampler()!.getOutput()!
  const idx = frameIdx < 0 ? out.getCount() + frameIdx : frameIdx
  return out.getElement(idx, [0, 0, 0]) as [number, number, number]
}

test("head tuck shortens both local offsets from chest to head only in the requested clip", () => {
  const { figure, library } = buildRigPair({ times: [0, 1], spineRot: [qaxis([1, 0, 0], 45), qaxis([1, 0, 0], 55)] })
  const head = figure.getRoot().listNodes().find((n) => n.getName() === "mixamorig:Head")!
  const neck = head.getParentNode()!
  head.setTranslation([0, 0.12, 0.02])
  retarget(figure, [{ library }], "Sneak", { headTuck: 0.65 })
  retarget(figure, [{ library }], "Walk")
  for (const frame of [0, 15, -1]) {
    const neckOffset = getPosKey(figure, "Sneak", neck.getName(), frame)
    assert.ok(Math.abs(neckOffset[1] - 0.0525) < 1e-6)
    const [x, y, z] = getPosKey(figure, "Sneak", head.getName(), frame)
    assert.ok(x === 0 && Math.abs(y - 0.042) < 1e-6 && Math.abs(z - 0.007) < 1e-6)
    assert.deepEqual(getRotKey(figure, "Sneak", head.getName(), frame), getRotKey(figure, "Walk", head.getName(), frame))
  }
  assert.deepEqual(head.getTranslation(), [0, 0.12, 0.02])
  assert.deepEqual(neck.getTranslation(), [0, 0.15, 0])
  const walk = figure.getRoot().listAnimations().find((a) => a.getName() === "Walk")!
  assert.ok(!walk.listChannels().some((c) => (c.getTargetNode() === head || c.getTargetNode() === neck) && c.getTargetPath() === "translation"))
})

test("a shallower lean can keep the hips and stride unchanged", () => {
  const { figure, library } = buildRigPair({
    times: [0, 1],
    pelvisRot: [qaxis([1, 0, 0], 15), qaxis([1, 0, 0], 20)],
    spineRot: [qaxis([1, 0, 0], 40), qaxis([1, 0, 0], 45)],
  })
  retarget(figure, [{ library }], "Original")
  retarget(figure, [{ library }], "Sneak", { torsoScale: 0.5, hipScale: 1 })
  for (const frame of [0, 15, -1]) {
    const turn = (clip: string, bone: string) => getRotKey(figure, clip, `mixamorig:${bone}`, frame)
    for (const bone of ["Hips", "LeftUpLeg", "RightUpLeg"]) assert.deepEqual(turn("Sneak", bone), turn("Original", bone))
    assert.ok(angleDeg(turn("Sneak", "Spine"), turn("Original", "Spine")) > 20)
  }
})

test("quat helpers mirror across X, scale angles, and damp Y yaw without distorting pitch", () => {
  // Mirroring across YZ plane keeps X rotation, flips Y and Z rotations.
  assert.ok(angleDeg(qmirrorX(qaxis([1, 0, 0], 60)), qaxis([1, 0, 0], 60)) < 0.01)
  assert.ok(angleDeg(qmirrorX(qaxis([0, 1, 0], 60)), qaxis([0, 1, 0], -60)) < 0.01)
  assert.ok(angleDeg(qmirrorX(qaxis([0, 0, 1], 60)), qaxis([0, 0, 1], -60)) < 0.01)

  // Exact angle scaling.
  const scaled = qscale(qaxis([1, 0, 0], 80), 0.5)
  assert.ok(angleDeg(scaled, qaxis([1, 0, 0], 40)) < 0.01)

  // Yaw damping clamps Y twist while keeping X pitch intact.
  const combined = qmul(qy(80 * RAD), qaxis([1, 0, 0], 25))
  const damped = qdampYaw(combined, 0.5, 30 * RAD) // 80 * 0.5 = 40 -> clamped to 30
  assert.ok(Math.abs(qyaw(damped) * DEG - 30) < 0.1)
  const swing = qmul(qinv(qy(qyaw(damped))), damped)
  assert.ok(angleDeg(swing, qaxis([1, 0, 0], 25)) < 0.1)
})

test("retarget mirror flips right-arm swing onto left arm and negates hip X motion", () => {
  const { figure, library } = buildRigPair({
    times: [0, 0.5],
    pelvisPos: [
      [0, 1.0, 0],
      [0.2, 1.0, 0.1],
    ],
    rightArmRot: [
      [0, 0, 0, 1],
      qaxis([0, 0, 1], -60), // lifts right arm (-X) upward toward +Y
    ],
  })

  const dur = retarget(figure, [{ library, clip: "TestClip" }], "SwingLeft", { mirror: true })
  assert.ok(dur !== null && dur > 0)

  // LeftArm should now lift (+60 deg around Z rotates +X upward toward +Y), while RightArm stays near identity.
  const leftEnd = getRotKey(figure, "SwingLeft", "mixamorig:LeftArm", -1)
  const rightEnd = getRotKey(figure, "SwingLeft", "mixamorig:RightArm", -1)
  assert.ok(angleDeg(leftEnd, qaxis([0, 0, 1], 60)) < 0.5)
  assert.ok(angleDeg(rightEnd, [0, 0, 0, 1]) < 0.5)

  // Verify the mirrored vector actually points upward (+Y) just like the original right arm did.
  const liftedLeft = qturn(leftEnd, [1, 0, 0])
  assert.ok(liftedLeft[1] > 0.8)

  // Hip X displacement is mirrored to -0.2 while Z stays +0.1.
  const hipEnd = getPosKey(figure, "SwingLeft", "mixamorig:Hips", -1)
  assert.ok(Math.abs(hipEnd[0] - -0.2) < 0.01)
  assert.ok(Math.abs(hipEnd[2] - 0.1) < 0.01)
})

test("retarget robed damps leg stride and upper-arm swing, except on Fall/Die", () => {
  const { figure, library } = buildRigPair({
    times: [0, 0.5],
    leftLegRot: [
      [0, 0, 0, 1],
      qaxis([1, 0, 0], 50),
    ],
    rightArmRot: [
      [0, 0, 0, 1],
      qaxis([0, 0, 1], -50),
    ],
  })

  retarget(figure, [{ library, clip: "TestClip" }], "Walk", { robed: true })
  retarget(figure, [{ library, clip: "TestClip" }], "Fall", { robed: true })

  const walkLeg = angleDeg(getRotKey(figure, "Walk", "mixamorig:LeftUpLeg", -1), [0, 0, 0, 1])
  const walkArm = angleDeg(getRotKey(figure, "Walk", "mixamorig:RightArm", -1), [0, 0, 0, 1])
  const fallLeg = angleDeg(getRotKey(figure, "Fall", "mixamorig:LeftUpLeg", -1), [0, 0, 0, 1])

  assert.ok(Math.abs(walkLeg - 50 * 0.78) < 0.5, `expected ~39°, got ${walkLeg}`)
  assert.ok(Math.abs(walkArm - 50 * 0.9) < 0.5, `expected ~45°, got ${walkArm}`)
  assert.ok(Math.abs(fallLeg - 50) < 0.5, `Fall should stay full 50°, got ${fallLeg}`)
})

test("retarget rezeroYaw aligns angled clips to forward and dampYaw clamps wide swings", () => {
  const { figure, library } = buildRigPair({
    times: [0, 0.5],
    pelvisRot: [qy(45 * RAD), qy(135 * RAD)], // starts 45° off-axis, swings +90° further
  })

  retarget(figure, [{ library, clip: "TestClip" }], "Swing", { rezeroYaw: true, dampYaw: true })
  const hips0 = getRotKey(figure, "Swing", "mixamorig:Hips", 0)
  const hipsEnd = getRotKey(figure, "Swing", "mixamorig:Hips", -1)

  // Frame 0 yaw is zeroed to ~0°.
  assert.ok(Math.abs(qyaw(hips0) * DEG) < 0.2)
  // 90° relative swing * 0.35 = 31.5°, clamped to max 28°.
  assert.ok(Math.abs(qyaw(hipsEnd) * DEG - 28) < 0.5)
})

test("retarget loop blends the final 12% seamlessly back to frame 0", () => {
  const { figure, library } = buildRigPair({
    times: [0, 1.0],
    pelvisPos: [
      [0, 1.0, 0],
      [0, 1.12, 0],
    ],
    rightArmRot: [
      [0, 0, 0, 1],
      qaxis([1, 0, 0], 40),
    ],
  })

  retarget(figure, [{ library, clip: "TestClip" }], "Idle", { loop: true })
  const arm0 = getRotKey(figure, "Idle", "mixamorig:RightArm", 0)
  const armMid = getRotKey(figure, "Idle", "mixamorig:RightArm", 15)
  const armEnd = getRotKey(figure, "Idle", "mixamorig:RightArm", -1)
  const hip0 = getPosKey(figure, "Idle", "mixamorig:Hips", 0)
  const hipEnd = getPosKey(figure, "Idle", "mixamorig:Hips", -1)

  // Mid-clip still moves (~20°), while final frame closes cleanly back to frame 0.
  assert.ok(angleDeg(armMid, arm0) > 15)
  assert.ok(angleDeg(armEnd, arm0) < 0.05)
  assert.ok(Math.abs(hipEnd[1] - hip0[1]) < 1e-4)
})
