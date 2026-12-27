import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { BRISK_PACE, stridePlan, travelPace, WALK_PACE } from "../traversal-motion"
import { Stage } from "../stage"
import { fitFeet } from "./feet"
import { rigFor } from "./ik"
import { Models } from "./models"

// A person's bones, straight and standing, with a body to measure.
function person() {
  const root = new THREE.Group()
  const bone = (parent: THREE.Object3D, name: string, x: number, y: number, z = 0) => {
    const b = new THREE.Bone()
    b.name = name
    parent.add(b)
    b.position.copy(parent.worldToLocal(new THREE.Vector3(x, y, z)))
    root.updateMatrixWorld(true)
    return b
  }
  const hips = bone(root, "Hips", 0, 0.95)
  const spine = bone(hips, "Spine", 0, 1.1)
  const chest = bone(spine, "Spine2", 0, 1.35)
  const neck = bone(chest, "Neck", 0, 1.51)
  bone(neck, "Head", 0, 1.6, 0.03)
  for (const [side, x] of [["Left", 1], ["Right", -1]] as const) {
    const arm = bone(chest, `${side}Arm`, x * 0.19, 1.45)
    bone(bone(arm, `${side}ForeArm`, x * 0.37, 1.3), `${side}Hand`, x * 0.57, 1.12)
    const thigh = bone(hips, `${side}UpLeg`, x * 0.1, 0.92)
    bone(bone(thigh, `${side}Leg`, x * 0.1, 0.5, 0.02), `${side}Foot`, x * 0.1, 0.07)
  }
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.8, 0.3).translate(0, 0.9, 0), new THREE.MeshStandardMaterial())
  root.add(mesh)
  return root
}
const height = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3()).y
const flat = { normal: new THREE.Vector3(0, 1, 0), surface: "stone" as const }

function shown(clips: THREE.AnimationClip[], floor?: { stand: (x: number, z: number, y: number) => unknown }, gaits?: object) {
  const actor: Record<string, unknown> & { walk: number } = { id: "hero", height: 1.8, x: 0, y: 0, z: 0, ry: 0, walk: 0, walking: false }
  const standees = { down: new Set<string>(), offstage: new Set<string>(), low: new Set<string>() }
  const models = new Models([actor as never], {} as never, standees as never, undefined, true, floor as never)
  const root = person()
  models["make"](actor as never, { model: "", idle: "Idle", walk: "Walk", gaits } as never, { scene: root, animations: clips }, null)
  models["on"] = true
  const camera = new THREE.PerspectiveCamera()
  const tick = (frames = 1, motion = true) => {
    for (let i = 0; i < frames; i++) models.update(1 / 60, motion, camera)
  }
  return { actor, standees, models, root, tick, model: models.items.get("hero")! }
}
const empty = (...names: string[]) => names.map((n) => new THREE.AnimationClip(n, 2, []))

test("a figure leans into its way and its turns, and stands straight once it stops, falls or motion is off", () => {
  const { actor, standees, root, tick, model } = shown(empty("Idle", "Walk", "Fall"))
  const go = () => Object.assign(actor, { walking: true, walk: 1, gait: BRISK_PACE, going: BRISK_PACE })
  const straight = () => {
    for (const v of [root.rotation.x, root.rotation.z, root.position.x, root.position.z, root.position.y - model.lift]) assert.ok(v === 0, String(v))
  }
  tick(2)
  straight()
  go()
  tick(40)
  assert.ok(root.rotation.x > 0.01 && root.rotation.x < 0.08, String(root.rotation.x))
  assert.equal(root.rotation.z, 0)
  actor.ry = 1.5
  tick(8)
  assert.ok(root.rotation.z < -0.01, "it tips left as it turns left")
  // The top of the head goes ahead and to the inside of the turn.
  const head = root.getObjectByName("Head")!.getWorldPosition(new THREE.Vector3())
  assert.ok(head.x * Math.sin(root.rotation.y) + head.z * Math.cos(root.rotation.y) > 0.03)
  assert.ok(head.x * Math.cos(root.rotation.y) - head.z * Math.sin(root.rotation.y) > 0)
  Object.assign(actor, { walking: false, walk: 0, going: undefined })
  tick(1)
  assert.ok(root.rotation.x > 0, "it eases up")
  tick(90)
  straight()
  go()
  tick(20)
  standees.down.add("hero")
  tick(1)
  assert.deepEqual(model.lean, { pitch: 0, roll: 0, going: 0 })
  assert.equal(root.rotation.z, 0)
  standees.down.clear()
  tick(120)
  go()
  tick(20)
  assert.ok(root.rotation.x > 0)
  tick(1, false)
  straight()
})

test("a long beast banks but never tips its head into the ground", () => {
  const { actor, root, tick } = shown(empty("Idle", "Walk"))
  actor.body = [[-0.4, 0, -1.5, 0.4, 1.2, 1.5]]
  Object.assign(actor, { walking: true, walk: 1, gait: 2.4, going: 2.4 })
  tick(20)
  actor.ry = 1.5
  tick(8)
  assert.equal(root.rotation.x, 0)
  assert.ok(root.rotation.z < 0)
})

test("a walk and a run blended at a brisk stride keep the same foot ahead", () => {
  // Legs that swing once a clip, the run a third of a clip later than the walk.
  const swing = (name: string, seconds: number, start: number, wide: number) => {
    const times = Array.from({ length: 13 }, (_, i) => (i / 12) * seconds)
    const turn = (sign: number) => times.flatMap((_, i) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -sign * wide * Math.cos(2 * Math.PI * (i / 12 - start))).toArray())
    return new THREE.AnimationClip(name, seconds, [
      new THREE.QuaternionKeyframeTrack("LeftUpLeg.quaternion", times, turn(1)),
      new THREE.QuaternionKeyframeTrack("RightUpLeg.quaternion", times, turn(-1)),
    ])
  }
  const { actor, models, root, tick, model } = shown([...empty("Idle"), swing("Walk", 1.4, 0.1, 0.3), swing("Run", 1, 0.45, 0.6)], undefined, {
    walk: { clip: "Walk", speed: 0.9 },
    run: { clip: "Run", speed: 4.4 },
  })
  const [walk, run] = model.gaits
  assert.ok(Math.abs(walk.start - 0.1) < 0.01 && Math.abs(run.start - 0.45) < 0.01, `${walk.start} ${run.start}`)
  assert.ok(height(root.getObjectByName("LeftFoot")!) < 0.08, "measuring the clips leaves the bones where they were")
  Object.assign(actor, { walking: true, walk: 1, gait: WALK_PACE, going: WALK_PACE })
  tick(50)
  Object.assign(actor, { gait: BRISK_PACE, going: BRISK_PACE })
  for (let i = 0; i < 400; i++) {
    tick()
    const off = run.action.time / 1 - run.start - (walk.action.time / 1.4 - walk.start)
    assert.ok(Math.abs(off - Math.round(off)) < 0.01, `out of step by ${off}`)
  }
  assert.ok(walk.share > 0.7 && run.share > 0.1)
  // A footfall is heard each half of the stride the legs take.
  const step = models.stepSeconds("hero", BRISK_PACE)!
  assert.ok(Math.abs(step - 0.5 / (run.action.getEffectiveTimeScale() / 1)) < 1e-9)
})

test("bent legs reach a lower tread without the body sinking, and a standing body sinks as before", () => {
  const settle = (low: number, bent: number) => {
    const root = person()
    const rig = rigFor(root)
    // Crouched as a clip would have it: the hips lower and the knees bent, with the feet where they were.
    if (bent) rig.drag("hips", rig.position("hips").add(new THREE.Vector3(0, -bent, 0)))
    const hips = root.getObjectByName("Hips")!
    const feet = ["LeftFoot", "RightFoot"].map((n) => root.getObjectByName(n)!)
    const before = [height(hips), ...feet.map(height)]
    const fit = fitFeet(rig, { stand: (x) => ({ y: x > 0 ? 0 : -0.16, ...flat }) as never })!
    let least = 0
    for (let i = 0; i < 60; i++) {
      fit.before()
      fit.update(0, 1 / 60, true, low)
      least = Math.min(least, root.position.y)
    }
    const after = [height(hips), ...feet.map(height)]
    fit.before()
    assert.ok(Math.abs(height(hips) - before[0]) < 1e-5 && Math.abs(root.position.y) < 1e-9)
    return { sunk: before[0] - after[0], feet: [before[1] - after[1], before[2] - after[2]] }
  }
  const standing = settle(0, 0)
  assert.ok(Math.abs(standing.sunk - 0.16 * 0.65) < 0.002)
  const crouched = settle(1, 0.3)
  assert.ok(Math.abs(crouched.sunk) < 0.002, `sank ${crouched.sunk}`)
  assert.ok(Math.abs(crouched.feet[0]) < 0.01 && Math.abs(crouched.feet[1] - 0.16) < 0.01, String(crouched.feet))
  // Straight legs told they are low still sink as far as the lower foot needs.
  assert.ok(settle(1, 0).sunk > 0.1)
})

test("feet keep to the treads while a figure crouches and sneaks, without a jump as it goes down or stands up", () => {
  const { actor, standees, root, tick, model } = shown(empty("Idle", "Walk", "Sneak"), { stand: (x) => ({ y: x > 0 ? 0.12 : 0, ...flat }) }, {
    walk: { clip: "Walk", speed: 0.9 },
    sneak: { clip: "Sneak", speed: 0.4 },
  })
  const [left, right] = ["LeftFoot", "RightFoot"].map((n) => root.getObjectByName(n)!)
  const hips = root.getObjectByName("Hips")!
  const stepped = () => height(left) - height(right)
  tick(30)
  assert.ok(Math.abs(stepped() - 0.12) < 0.01)
  const standing = height(hips)
  // The walk eases in and out, as standees.ts has it.
  const smooth = (frames: number, walk = 0) => {
    let was = height(hips)
    let sunk = root.position.y
    for (let i = 0; i < frames; i++) {
      actor.walk += THREE.MathUtils.clamp(walk - actor.walk, -0.05, 0.05)
      tick()
      // The crouch itself moves the hips up to 3.7 cm a frame as they stand. Fitting the feet adds next to nothing.
      assert.ok(Math.abs(height(hips) - was) < 0.04, `the hips jump ${height(hips) - was}`)
      assert.ok(Math.abs(root.position.y - sunk) < 0.01, `the body jumps ${root.position.y - sunk}`)
      sunk = root.position.y
      assert.ok(stepped() > 0.08, `the higher foot leaves its tread: ${stepped()}`)
      was = height(hips)
    }
  }
  standees.low.add("hero")
  smooth(90)
  assert.equal(model.lowT, 1)
  const crouched = height(hips)
  assert.ok(crouched < standing + 1e-6)
  Object.assign(actor, { walking: true, pace: "sneak", gait: 0.8, going: 0.8 })
  smooth(60, 1)
  assert.equal(actor.walk, 1)
  Object.assign(actor, { walking: false, going: undefined })
  smooth(60)
  actor.pace = undefined
  assert.ok(Math.abs(height(hips) - crouched) < 0.01)
  standees.low.clear()
  smooth(90)
  assert.ok(Math.abs(height(hips) - standing) < 0.01)
})

function walker() {
  const low = new Set<string>()
  const c: Record<string, unknown> & { x: number; z: number } = { id: "hero", x: 0, z: 0, ry: Math.PI / 2, height: 1.8 }
  const stage = Object.assign(Object.create(Stage.prototype), {
    cast: [c], set: { marks: {} }, moves: new Map(), between: new Map(), trod: new Map(), sinking: new Set(), cameOn: new Set(),
    motion: true, footprints: [], effectListeners: new Set(), standees: { low, offstage: new Set(), down: new Set() },
    cam: { planted: true, followed: new Map(), framed: new Set() },
    models: { yaw: () => undefined, tread: () => 1, stepSeconds: () => 0.5 },
    isLow: (id: string) => low.has(id), still: () => false, isOnStage: () => true, body() {}, faceCast() {},
  })
  const speed = () => stage.moves.get("hero").speed as number
  return { stage, c, low, speed }
}

test("a move with no speed is paced by how far it goes, and one with a speed goes at that speed", async () => {
  const { stage, low, speed } = walker()
  const pace = (x: number, how: object = {}) => {
    stage.moves.clear()
    const done = stage.moveCast("hero", [x, 0], how)
    const at = speed()
    stage.finishMoves()
    Object.assign(stage.cast[0], { x: 0, z: 0 })
    return done.then(() => at)
  }
  assert.equal(await pace(1.5), WALK_PACE)
  assert.equal(await pace(2.2), travelPace(2.2))
  assert.equal(await pace(6), BRISK_PACE)
  assert.equal(await pace(6, { stop: 4.6 }), WALK_PACE, "the way they go, not the way to the mark")
  for (const speed of [0.6, 0.8, 1.2, 2.4, 4]) assert.equal(await pace(6, { speed }), speed)
  assert.ok((await pace(6, { pace: "sneak" })) < WALK_PACE)
  assert.ok((await pace(6, { traversal: { method: "crawl" } })) < WALK_PACE)
  low.add("hero")
  assert.ok((await pace(6)) < WALK_PACE, "whoever hides creeps")
})

test("a way of several legs takes up its pace once and keeps it to the end", async () => {
  const { stage, c, speed } = walker()
  const ways: [number, number][] = [[1, 0], [6, 0], [6.8, 0]]
  const paces: number[] = []
  let seconds = 0
  for (const [i, to] of ways.entries()) {
    let there = false
    const next = ways[i + 1]
    const done = stage.moveCast("hero", to, { tempo: 0.96, ...(next ? { next: { to: next } } : {}) }).then(() => (there = true))
    paces.push(speed() / 0.96)
    while (!there && seconds < 20) {
      stage.stepMoves(1 / 60)
      seconds += 1 / 60
      await Promise.resolve()
      await Promise.resolve()
    }
    await done
  }
  for (const p of paces) assert.ok(Math.abs(p - BRISK_PACE) < 1e-9, String(paces))
  assert.deepEqual([c.x, c.z], [6.8, 0])
  assert.ok(Math.abs(seconds - stridePlan(6.8, BRISK_PACE * 0.96).seconds) < 0.1, String(seconds))
})
