import assert from "node:assert/strict"
import test from "node:test"
import { AnimationClip, AnimationMixer, Bone, Euler, Group, Object3D, Quaternion, QuaternionKeyframeTrack, Vector3 } from "three"
import { DEG, V } from "./kit/geometry"
import { authoredBodyClips, BodyLanguage } from "./figures/body-language"
import { fitFeet } from "./figures/feet"
import { arm } from "./figures/fight"
import { wield } from "./figures/hold"
import { applyPose, HANDLES, poseDelta, rigFor, type Chain } from "./figures/ik"
import { hang, RANGE, strain } from "./figures/limits"
import { SHOT } from "./figures/shot"
import { reachArm } from "./figures/weapons"

const at = (o: Object3D) => o.getWorldPosition(V())
const down = V(0, -1, 0)

// Set positions in model space, then give every bone a different arbitrary local basis.
// This catches both assuming -Y child offsets and treating local rest turns as identity.
function figure(mixamo: boolean) {
  const root = new Group()
  let n = 0
  const bone = (parent: Object3D, name: string, p: Vector3) => {
    const b = new Bone()
    b.name = (mixamo ? "mixamorig:" : "") + name
    parent.add(b)
    b.position.copy(parent.worldToLocal(p.clone()))
    b.rotation.set(Math.sin(++n), Math.cos(n * 2), n * 0.21)
    return b
  }
  const hips = bone(root, mixamo ? "Hips" : "hips", V(0, 0.95, 0))
  const spine = bone(hips, mixamo ? "Spine" : "spine", V(0, 1.1, 0))
  const chest = bone(mixamo ? bone(spine, "Spine1", V(0, 1.2, 0)) : spine, mixamo ? "Spine2" : "chest", V(0, 1.35, 0))
  const neck = bone(chest, mixamo ? "Neck" : "neck", V(0, 1.51, 0))
  bone(neck, mixamo ? "Head" : "head", V(0, 1.6, 0.03))
  const palm: Record<string, object> = {}
  for (const s of ["L", "R"]) {
    const side = s === "L" ? 1 : -1
    const prefix = s === "L" ? "Left" : "Right"
    const name = (shared: string, other: string) => (mixamo ? prefix + other : shared + s)
    const shoulder = mixamo ? bone(chest, prefix + "Shoulder", V(side * 0.06, 1.46, 0)) : chest
    const upper = bone(shoulder, name("upperarm", "Arm"), V(side * 0.19, 1.45, 0))
    const along = V(side * Math.cos(40 * DEG), -Math.sin(40 * DEG), 0)
    const fore = bone(upper, name("forearm", "ForeArm"), at(upper).addScaledVector(along, 0.24))
    const hand = bone(fore, name("hand", "Hand"), at(fore).addScaledVector(along, 0.27))
    palm[s] = { along, normal: V(-side * Math.sin(40 * DEG), -Math.cos(40 * DEG), 0), length: 0.16 }
    if (mixamo) {
      for (const [i, finger] of ["Index", "Middle", "Pinky"].entries()) {
        const knuckle = bone(
          hand,
          prefix + "Hand" + finger + "1",
          at(hand)
            .addScaledVector(along, 0.085)
            .setZ(0.03 * (1 - i))
        )
        bone(knuckle, prefix + "Hand" + finger + "2", at(knuckle).addScaledVector(along, 0.04))
      }
    }
    const thigh = bone(hips, name("thigh", "UpLeg"), V(side * 0.1, 0.92, 0))
    const shin = bone(thigh, name("shin", "Leg"), V(side * 0.1, 0.5, 0.02))
    bone(shin, name("foot", "Foot"), V(side * 0.1, 0.07, 0))
  }
  root.userData.hands = { palm }
  return rigFor(root)
}

test("a shield comes forward during Block and releases the arm on interruption", () => {
  const rig = figure(true)
  const armed = wield(rig.root)
  const wrist = rig.limbs.get("armL")!.end
  const start = at(wrist)
  armed.equip!({ shield: true })
  armed.show("Block")
  armed.after("Block", 0.25, 1)
  armed.alignShield!()
  const shield = rig.root.getObjectByName("weapon:shield")!
  assert.ok(at(shield).z > 0.32)
  assert.ok(shield.getWorldDirection(V()).z > 0.98)
  armed.before()
  assert.ok(at(wrist).distanceTo(start) < 1e-5)
  armed.dispose()
})

test("a split stance bends only the higher leg and leaves no correction on the next clip", () => {
  const rig = figure(true)
  const l = rig.limbs.get("legL")!, r = rig.limbs.get("legR")!
  const left = at(l.end), right = at(r.end)
  const fit = fitFeet(rig, { sample: x => ({ y: x > 0 ? 0.15 : 0, normal: V(0, 1, 0), surface: "stone" }) })!
  fit.update(0, 1 / 60, true)
  assert.ok(Math.abs(at(l.end).y - left.y - 0.15) < 0.005)
  assert.ok(at(r.end).distanceTo(right) < 1e-5)
  fit.before()
  assert.ok(at(l.end).distanceTo(left) < 1e-5)
  fit.update(0.15, 1 / 60, true)
  assert.ok(rig.root.position.y < 0)
  fit.before()
  fit.update(0.15, 1 / 60, false)
  assert.equal(rig.root.position.y, 0)
})

function bounds(c: Chain) {
  const [a, b, end] = c.read()
  const upper = down.clone().applyQuaternion(a)
  const lower = down.clone().applyQuaternion(b).applyQuaternion(a)
  const r = c.range
  assert.ok(strain(r, c.side, upper, lower) < 1e-5, c.upper.name)
  const angle =
    at(c.lower)
      .sub(at(c.upper))
      .angleTo(at(c.end).sub(at(c.lower))) / DEG
  assert.ok(angle >= (r.minFold ?? 0) - 0.001 && angle <= r.fold + 0.001, String(angle))
  const e = new Euler().setFromQuaternion(end, "YXZ")
  const turn = (c.side * e.y) / DEG
  assert.ok([turn, turn + 360, turn - 360].some((v) => v >= r.end.turn[0] - 0.01 && v <= r.end.turn[1] + 0.01))
  assert.ok(e.x / DEG >= r.end.bend[0] - 0.01 && e.x / DEG <= r.end.bend[1] + 0.01)
  assert.ok(Math.abs(e.z / DEG) <= r.end.tip + 0.01)
}

test("hang crosses overhead without a roll flip on either side", () => {
  for (const s of [1, -1] as const) {
    let last = hang(RANGE.arm, s, V(-0.1, 1, 0))
    for (let i = -99; i <= 100; i++) {
      const next = hang(RANGE.arm, s, V(i / 1000, 1, 0))
      assert.ok(last.angleTo(next) < 0.003)
      last = next
    }
  }
})

for (const mix of [false, true]) {
  const name = mix ? "prefixed Mixamo" : "shared"
  test(name + " preserves bind transforms and reaches under a placed, scaled parent", () => {
    const rig = figure(mix)
    const c = rig.limbs.get("armL")!
    const before = rig.snapshot()
    for (const chain of rig.limbs.values()) {
      // Read-back of the actual glTF axes, including the 40 degree A-pose.
      const upper = down.clone().applyQuaternion(chain.read()[0]).applyQuaternion(chain.frame())
      assert.ok(upper.angleTo(at(chain.lower).sub(at(chain.upper))) < 1e-6)
    }
    rig.root.position.set(1, 3, -4)
    rig.root.rotation.y = 1.1
    rig.root.scale.setScalar(1.7)
    const wrist = V(0.28, 1.29, 0.38)
    reachArm(rig.root, "L", wrist, V(1, -1, 0), 1)
    assert.ok(at(c.end).distanceTo(rig.root.localToWorld(wrist.clone())) < 1e-6)
    bounds(c)
    // Ask for the elbow above the shoulder. The swivel must find another
    // position on the same circle without letting the wrist drift.
    const locked = rig.position("handL")
    rig.drag("elbowL", at(c.upper).add(V(0, 2, 0)))
    bounds(c)
    assert.ok(locked.distanceTo(rig.position("handL")) < 1e-6)
    const feet = [rig.position("footL"), rig.position("footR")]
    rig.drag("hips", rig.position("hips").add(V(0.03, -0.13, 0)))
    assert.ok(rig.position("footL").distanceTo(feet[0]) < 1e-5)
    assert.ok(rig.position("footR").distanceTo(feet[1]) < 1e-5)
    rig.drag("hips", rig.position("hips").add(V(0, 2, 0)))
    assert.ok(rig.position("footL").distanceTo(feet[0]) < 0.0001)
    assert.ok(rig.position("footR").distanceTo(feet[1]) < 0.0001)
    const after = rig.snapshot()
    const patch = JSON.parse(JSON.stringify(poseDelta(before, after)))
    rig.restore(before)
    rig.restore(applyPose(before, patch))
    for (const [key, rotation] of Object.entries(after.rotations)) {
      assert.ok(new Quaternion().fromArray(rotation).angleTo(rig.root.getObjectByName(key)!.quaternion) < 1e-6)
    }
    assert.deepEqual(rig.snapshot().hips, after.hips)
  })

  test(name + " Shoot aligns the nock, palm and grip without folding the elbow shut", () => {
    const rig = figure(mix)
    const armed = mix ? wield(rig.root) : arm(rig.root, ["Shoot"], 1.8)
    const bow = armed.show("Shoot")!.group
    const arrow = bow.children.at(-1)!
    const chest = rig.torso.get("chest")!
    // The shot's torso yaw, in figure space.
    chest.quaternion.premultiply(
      chest
        .parent!.getWorldQuaternion(new Quaternion())
        .invert()
        .multiply(new Quaternion().setFromAxisAngle(V(0, 1, 0), (mix ? -60 : -40) * DEG))
        .multiply(chest.parent!.getWorldQuaternion(new Quaternion()))
    )
    const base = rig.snapshot()
    armed.after("Shoot", mix ? 1.3 : 0.88, 1)
    for (const c of rig.limbs.values()) if (c.kind === "arm") bounds(c)
    const head = at(rig.torso.get("head")!)
    const target = head.add(V(...SHOT.anchor))
    const nock = at(arrow)
    assert.ok(arrow.visible)
    assert.ok(nock.distanceTo(target) < 0.09, JSON.stringify({ nock, target }))
    assert.ok(rig.position("handR").z < nock.z)
    assert.ok(rig.position("elbowR").y <= at(rig.limbs.get("armR")!.upper).y + 0.055)
    const line = V(0, 1, 0).applyQuaternion(arrow.getWorldQuaternion(new Quaternion()))
    assert.ok(line.z > 0.98, JSON.stringify(line))
    assert.ok(line.clone().cross(at(bow).sub(nock)).length() < 0.07)
    if (mix) {
      const hook = at(rig.bones.get("RightHandIndex2")!).lerp(at(rig.bones.get("RightHandMiddle2")!), 0.5)
      assert.ok(nock.distanceTo(hook) < 1e-6)
    }
    const shot = rig.snapshot()
    rig.drag("handR", rig.position("handR").add(V(-0.02, -0.06, 0.045)))
    const edited = rig.position("handR")
    const patch = JSON.parse(JSON.stringify({ figure: name, clip: "Shoot", time: mix ? 1.3 : 0.88, ...poseDelta(shot, rig.snapshot()) }))
    armed.before()
    assert.deepEqual(rig.snapshot(), base)
    armed.after("Shoot", patch.time, 1, patch)
    assert.ok(edited.distanceTo(rig.position("handR")) < 1e-6)
    assert.ok(at(arrow).distanceTo(nock) > 0.01)
    armed.before()
    assert.deepEqual(rig.snapshot(), base)
    armed.after("Shoot", mix ? 1.65 : 1.15, 1)
    assert.equal(arrow.visible, false)
    armed.dispose()
  })
}

test("2,000 deterministic drags and twists keep all four chains inside limits", () => {
  const rig = figure(true)
  let seed = 11
  const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296
  for (const chain of rig.limbs.values()) chain.write(chain.read())
  for (let i = 0; i < 2000; i++) {
    const h = HANDLES[Math.floor(random() * HANDLES.length)]
    if (random() < 0.7) rig.drag(h, rig.position("hips").add(V(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(4)))
    else rig.turn(h, (random() - 0.5) * 600, (random() - 0.5) * 600)
    for (const c of rig.limbs.values()) bounds(c)
  }
})

test("body cues play only authored GLB clips and never bend bones procedurally", () => {
  const rig = figure(true)
  const mixer = new AnimationMixer(rig.root)
  const talkClip = new AnimationClip("Talk", 2.0, [])
  const leanInClip = new AnimationClip("Lean In", 1.5, [])
  const kneelClip = new AnimationClip("Kneel", 1.2, [])
  const clips = authoredBodyClips([talkClip, leanInClip, kneelClip], mixer)
  assert.ok(clips.talk && clips["lean-in"] && clips.kneel)
  assert.equal(clips.point, undefined)

  const body = new BodyLanguage(clips)
  const rest = rig.snapshot()

  // Unauthored cues leave bones untouched and return 0 idle share.
  for (const cue of [{ gesture: "point" as const }, { posture: "wary" as const }, { gesture: "shrug" as const }]) {
    body.set(cue)
    assert.equal(body.advance(0.32, true, true, true, true), 0)
    body.after()
    assert.deepEqual(rig.snapshot(), rest)
    body.before()
  }

  // Authored gesture clip takes over idle weight smoothly and yields when hands are occupied or interrupted.
  body.set({ gesture: "talk" })
  const talkWeight = body.advance(0.4, true, true, true, true)
  assert.ok(talkWeight > 0.5)
  assert.equal(clips.talk.getEffectiveWeight(), talkWeight)
  assert.equal(body.advance(0.1, true, false, true, true), 0)
  assert.equal(clips.talk.getEffectiveWeight(), 0)

  // Authored posture clip (including Kneel) loops cleanly and releases on interruption.
  body.set({ posture: "kneel" })
  const kneelWeight = body.advance(0.4, true, true, true, true)
  assert.equal(kneelWeight, 1)
  assert.equal(body.kneeling, 1)
  assert.equal(body.low, true)
  assert.equal(body.advance(0, false, true, true, true), 0)
  assert.equal(body.kneeling, 0)
  assert.equal(body.low, false)
  assert.equal(clips.kneel.getEffectiveWeight(), 0)
  assert.deepEqual(rig.snapshot(), rest)
})

test("seeking an authored gesture clip reproduces exact clip time and weight", () => {
  const rig = figure(true)
  const mixer = new AnimationMixer(rig.root)
  const greetClip = new AnimationClip("Greet", 1.8, [
    new QuaternionKeyframeTrack("Head.quaternion", [0, 1.8], [0, 0, 0, 1, 0, 0.2, 0, 0.98]),
  ])
  const clips = authoredBodyClips([greetClip], mixer)
  const body = new BodyLanguage(clips)
  body.set({ gesture: "greet" })
  const w1 = body.sample(0.6)
  const t1 = clips.greet!.time
  assert.ok(w1 > 0.9)
  assert.equal(t1, 0.6)
  assert.equal(body.sample(0.6), w1)
  assert.equal(clips.greet!.time, t1)
  assert.equal(body.sample(body.gestureDuration), 0)
})

test("Reinhard’s nod and Thalbern’s kneel leave the hands and idle free", () => {
  const rig = figure(true)
  rig.root.traverse(b => { b.name = b.name.replace("mixamorig:", "") })
  const mixer = new AnimationMixer(rig.root)
  const reinhard = authoredBodyClips([], mixer, "reinhard-jerkin")
  const thalbern = authoredBodyClips([], mixer, "thalbern-hand-sculpt")
  assert.ok(reinhard.nod && thalbern.kneel)
  assert.ok(!reinhard.kneel && !thalbern.nod)
  const nod = new BodyLanguage(reinhard)
  nod.set({ gesture: "nod" })
  assert.equal(nod.advance(0.5, true, false, true, true), 0)
  assert.equal(reinhard.nod.getEffectiveWeight(), 1)
  nod.advance(1, true, false, true, true)
  assert.equal(reinhard.nod.getEffectiveWeight(), 0)
  const kneel = new BodyLanguage(thalbern)
  kneel.set({ posture: "kneel" })
  const hips = rig.root.getObjectByName("Hips")!
  const before = at(hips).y
  assert.equal(kneel.advance(0.4, true, false, true, true), 0)
  mixer.update(0)
  assert.ok(at(hips).y < before - 0.25)
  kneel.set(null)
  kneel.advance(0.4, true, true, true, true)
  mixer.update(0)
  assert.ok(Math.abs(at(hips).y - before) < 0.001)
})
