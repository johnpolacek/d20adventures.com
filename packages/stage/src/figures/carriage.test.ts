import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { wield } from "./hold"
import { rigFor } from "./ik"
import { Models } from "./models"
import { crouchOf, poseBow } from "./weapon-poses"

// How a readied weapon is carried through a stride (weapon-poses.ts, hold.ts), as models.ts plays it.

type Gear = { weapons?: string[]; shield?: boolean }
const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3())
const runs = (o: THREE.Object3D) => new THREE.Vector3(0, 1, 0).applyQuaternion(o.getWorldQuaternion(new THREE.Quaternion()))

// A person's bones, with fingers to hold things by, their arms out from their sides.
function person(holds?: string) {
  const root = new THREE.Group()
  if (holds) root.userData.holds = holds
  const bone = (parent: THREE.Object3D, name: string, x: number, y: number, z = 0) => {
    const b = new THREE.Bone()
    b.name = name
    parent.add(b)
    b.position.copy(parent.worldToLocal(new THREE.Vector3(x, y, z)))
    root.updateMatrixWorld(true)
    return b
  }
  const hips = bone(root, "Hips", 0, 0.95)
  const chest = bone(bone(bone(hips, "Spine", 0, 1.1), "Spine1", 0, 1.2), "Spine2", 0, 1.35)
  bone(bone(chest, "Neck", 0, 1.51), "Head", 0, 1.6, 0.03)
  for (const [side, x] of [["Left", 1], ["Right", -1]] as const) {
    const arm = bone(bone(chest, `${side}Shoulder`, x * 0.06, 1.46), `${side}Arm`, x * 0.19, 1.45)
    const hand = bone(bone(arm, `${side}ForeArm`, x * 0.375, 1.295), `${side}Hand`, x * 0.58, 1.12)
    for (const [i, finger] of ["Index", "Middle", "Pinky"].entries()) {
      const z = 0.03 * (1 - i)
      bone(bone(hand, `${side}Hand${finger}1`, x * 0.645, 1.065, z), `${side}Hand${finger}2`, x * 0.676, 1.039, z)
    }
    const thigh = bone(hips, `${side}UpLeg`, x * 0.1, 0.92)
    bone(bone(thigh, `${side}Leg`, x * 0.1, 0.5, 0.02), `${side}Foot`, x * 0.1, 0.07)
  }
  root.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.8, 0.3).translate(0, 0.9, 0), new THREE.MeshStandardMaterial()))
  return root
}

// Arms hanging at the sides and legs under them. A walk swings all four, each arm against the leg on its side. In the
// others the arms are lifted `raised` and still, so a clip that has the arms can be told from one that has not.
function clip(name: string, raised = 0, swing = 0) {
  const times = Array.from({ length: 13 }, (_, i) => (i / 12) * 1.2)
  const track = (bone: string, turn: (phase: number) => THREE.Euler) =>
    new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, times, times.flatMap((_, i) => new THREE.Quaternion().setFromEuler(turn(swing * Math.cos((Math.PI * i) / 6))).toArray()))
  return new THREE.AnimationClip(name, 1.2, (["Left", "Right"] as const).flatMap((side) => {
    const s = side === "Left" ? 1 : -1
    return [track(`${side}UpLeg`, (p) => new THREE.Euler(-s * p, 0, 0)), track(`${side}Arm`, (p) => new THREE.Euler(s * 1.3 * p - raised, 0, -s * 0.75))]
  }))
}
const clips = () => [clip("Idle"), clip("Walk", 0, 0.45), clip("Sword Idle", 0.5), clip("Bow Idle", 0.9), clip("Swing", 1.4), clip("Shoot", 1.5), clip("Hit", 0.7), clip("Fall", 2)]

// `carries: false` is the same figure with nothing done to its arms for walking, to compare with.
function shown(gear: Gear | null, ready: string | null, { carries = true, holds }: { carries?: boolean; holds?: string } = {}) {
  const actor = { id: "hero", height: 1.8, x: 0, y: 0, z: 0, ry: 0, walk: 0, walking: false }
  const standees = { down: new Set<string>(), offstage: new Set<string>(), low: new Set<string>() }
  const models = new Models([actor as never], {} as never, standees as never, undefined, false)
  const root = person(holds)
  if (gear) models.equip("hero", gear as never)
  models["make"](actor as never, { model: "", idle: "Idle", walk: "Walk", hit: "Hit", fall: "Fall", moves: { melee: "Swing", ranged: "Shoot" } } as never, { scene: root, animations: clips() }, null)
  models["on"] = true
  const model = models.items.get("hero")!
  if (!carries && model.armed) {
    const { present } = model.armed
    model.armed.stride = undefined
    model.armed.present = (frame) => present!({ ...frame, stride: 0 })
  }
  if (!carries && model.carried) {
    const { update } = model.carried
    model.carried.update = (weight) => update(weight)
  }
  models.ready("hero", ready as never)
  const camera = new THREE.PerspectiveCamera()
  const tick = (frames = 1, motion = true) => {
    for (let i = 0; i < frames; i++) models.update(1 / 60, motion, camera)
    root.updateMatrixWorld(true)
  }
  const walk = (share = 1) => Object.assign(actor, { walking: share > 0, walk: share, gait: 1.2, going: 1.2 })
  const bones: THREE.Object3D[] = []
  root.traverse((o) => { if (o instanceof THREE.Bone) bones.push(o) })
  const bone = (name: string) => root.getObjectByName(name)!
  const weapon = (what: "sword" | "bow") => model.armed!.weapons.get(what)!.group
  return { models, model, standees, root, tick, walk, bones, bone, weapon }
}
type Shown = ReturnType<typeof shown>

// Reads `see` on every frame of a stride and more.
const stride = <T>(s: Shown, see: () => T, frames = 80) => Array.from({ length: frames }, () => (s.tick(), see()))
const span = (values: number[]) => Math.max(...values) - Math.min(...values)

// How near a rod through `grip`, from `from` to `to` metres along it, comes to the bones of either leg.
function toLegs(s: Shown, grip: THREE.Object3D, from: number, to: number) {
  const [o, way] = [at(grip), runs(grip)]
  let least = Infinity
  for (const side of ["Left", "Right"]) {
    const [hip, knee, foot] = ["UpLeg", "Leg", "Foot"].map((n) => at(s.bone(side + n)))
    for (const leg of [new THREE.Line3(hip, knee), new THREE.Line3(knee, foot)]) {
      for (let i = 0; i <= 24; i++) {
        const p = o.clone().addScaledVector(way, from + ((to - from) * i) / 24)
        least = Math.min(least, leg.closestPointToPoint(p, true, new THREE.Vector3()).distanceTo(p))
      }
    }
  }
  return least
}
// How far one turn is from another. Quaternion.angleTo reads up to a thousandth for turns that are the same, since a
// clip's are kept in single precision and are not quite unit length.
const turned = (a: THREE.Quaternion, b: THREE.Quaternion) => {
  const [p, q] = [a.clone().normalize(), b.clone().normalize()]
  if (p.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w)
  return 4 * Math.asin(Math.min(1, Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z, p.w - q.w) / 2))
}
// The farthest any bone of one is turned from the same bone of the other.
const apart = (a: Shown, b: Shown) => Math.max(...a.bones.map((bone, i) => turned(bone.quaternion, b.bones[i].quaternion)))

// Making a staff paints its wood on a canvas.
function withCanvas(run: () => void) {
  const page = globalThis as { document?: unknown }
  const was = Object.getOwnPropertyDescriptor(page, "document")
  const pen = new Proxy({}, { get: (_, key) => (String(key).startsWith("create") ? () => ({ addColorStop: () => {} }) : () => {}), set: () => true })
  page.document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) }
  try {
    run()
  } finally {
    if (was) Object.defineProperty(page, "document", was)
    else delete page.document
  }
}

test("a sword is carried low and out to the side of a walk, and a shield before the chest", () => {
  const gear = { weapons: ["longsword"], shield: true }
  const [s, bare] = [shown(gear, "longsword"), shown(gear, "longsword", { carries: false })]
  for (const one of [s, bare]) {
    one.tick(60)
    one.walk()
    one.tick(60)
  }
  const [hand, wrist, chest] = [s.bone("RightHand"), s.bone("LeftHand"), s.bone("Spine2")]
  const seen = stride(s, () => {
    const [blade, held, guard] = [runs(s.weapon("sword")), at(hand).sub(at(s.bone("RightArm"))), at(wrist).sub(at(chest))]
    assert.ok(blade.y < -0.1 && blade.x < -0.2, `the point is low and outward, ${blade.toArray()}`)
    assert.ok(held.y < -0.3 && held.x < 0, `the hand is down by the hip, ${held.toArray()}`)
    assert.ok(guard.z > 0.2 && Math.abs(guard.x) < 0.25 && guard.y > -0.3, `the shield is before the chest, ${guard.toArray()}`)
    const near = toLegs(s, s.weapon("sword"), 0.1, 0.9)
    assert.ok(near > 0.12, `the blade is ${near} from a leg`)
    return held.z
  })
  const swung = span(stride(bare, () => at(bare.bone("RightHand")).z))
  assert.ok(swung > 0.35, `the clip swings the arm ${swung}`)
  assert.ok(span(seen) > 0.02 && span(seen) < 0.16, `a carried hand gives ${span(seen)} with the stride`)
})

test("a bow is carried low and tilted ahead with its string down, and the other hand is easy by the hip", () => {
  for (const [gear, ready] of [[{ weapons: ["longbow"] }, "longbow"], [null, "bow"]] as const) {
    const s = shown(gear as Gear | null, ready)
    s.tick(60)
    assert.ok(s.weapon("bow").getObjectByName("bow:arrow")!.visible, `${ready}: stood ready, an arrow is on the string`)
    s.walk()
    s.tick(60)
    stride(s, () => {
      const bow = s.weapon("bow")
      const [way, held, free] = [runs(bow), at(s.bone("LeftHand")).sub(at(s.bone("LeftArm"))), at(s.bone("RightHand")).sub(at(s.bone("RightArm")))]
      assert.ok(bow.visible && held.y < -0.28 && held.x > 0, `${ready}: the bow hand is low and outside, ${held.toArray()}`)
      assert.ok(way.y > 0.4 && way.z > 0.4, `${ready}: the bow is tilted ahead, ${way.toArray()}`)
      assert.ok(free.y < -0.35 && Math.abs(free.z) < 0.25, `${ready}: the free hand hangs, ${free.toArray()}`)
      assert.equal(bow.getObjectByName("bow:arrow")!.visible, false, `${ready}: no arrow is on the string`)
      const near = toLegs(s, bow, -0.8, 0.8)
      assert.ok(near > 0.08, `${ready}: the bow is ${near} from a leg`)
    })
  }
})

test("a drawn bow's string is let down as its hands part to walk, not left stretched to where they were", () => {
  const armed = wield(person())
  armed.show("Shoot")
  const arrow = armed.weapons.get("bow")!.group.getObjectByName("bow:arrow")!
  const drawn = (weight: number) => {
    armed.before!()
    armed.after("Shoot", 1.4, 1)
    armed.stride({ held: "Bow Idle", weight, shield: 0 })
    return arrow.visible
  }
  assert.deepEqual([0, 0.05, 0.5, 1].map(drawn), [true, true, false, false])
  armed.before!()
  armed.dispose()
})

test("a quarterstaff goes aslant before the body in both hands, clear of the legs and the ground", () => {
  const s = shown({ weapons: ["quarterstaff"] }, "quarterstaff")
  s.tick(60)
  s.walk()
  s.tick(60)
  stride(s, () => {
    const group = s.weapon("sword")
    const [way, grip, other] = [runs(group), at(group), at(s.bone("LeftHandMiddle1"))]
    assert.ok(way.y > 0.2 && way.z > 0.3 && way.x > 0.3, `it runs up, ahead and across, ${way.toArray()}`)
    const off = new THREE.Line3(grip, grip.clone().add(way)).closestPointToPoint(other, false, new THREE.Vector3()).distanceTo(other)
    assert.ok(off < 0.1, `the left hand is ${off} off the haft`)
    assert.ok(grip.y - 0.8 * way.y > 0.3, "its near end is off the ground")
    const near = toLegs(s, group, -0.8, 0.8)
    assert.ok(near > 0.12, `it is ${near} from a leg`)
  })
})

test("a staff planted beside its bearer is taken up for a walk and planted again where they stop", () => {
  withCanvas(() => {
    const s = shown(null, null, { holds: "staff:R:1.9" })
    const prop = s.model.carried!.prop!
    s.tick(30)
    const planted = { foot: at(prop), way: runs(prop) }
    assert.ok(Math.abs(planted.foot.y) < 0.01 && planted.way.y > 0.98)
    s.walk()
    s.tick(30)
    stride(s, () => {
      const [foot, way] = [at(prop), runs(prop)]
      assert.ok(foot.y > 0.03 && foot.z < -0.2, `its foot trails off the ground, ${foot.toArray()}`)
      assert.ok(way.y > 0.4 && way.z > 0.4, `it leans ahead, ${way.toArray()}`)
      const near = toLegs(s, prop, 0, 1.9)
      assert.ok(near > 0.08, `it is ${near} from a leg`)
    })
    s.walk(0)
    s.tick(60)
    assert.ok(at(prop).distanceTo(planted.foot) < 1e-4 && runs(prop).angleTo(planted.way) < 1e-3, "planted where it was")
  })
})

// Each with the blow it strikes, and how far from its clip or its standing pose a walk must take its arms.
const cases: { name: string; gear: Gear | null; ready: string | null; holds?: string; far: number; strike: (s: Shown) => unknown }[] = [
  { name: "sword and shield", gear: { weapons: ["longsword"], shield: true }, ready: "longsword", far: 0.5, strike: (s) => s.models.attackWith("hero", "longsword") },
  { name: "bow", gear: { weapons: ["longbow"] }, ready: "longbow", far: 0.5, strike: (s) => s.models.attackWith("hero", "longbow") },
  { name: "bow with no sheet", gear: null, ready: "bow", far: 0.5, strike: (s) => s.models.act("hero", "Shoot") },
  { name: "quarterstaff", gear: { weapons: ["quarterstaff"] }, ready: "quarterstaff", far: 0.05, strike: (s) => s.models.attackWith("hero", "quarterstaff") },
  { name: "greatsword", gear: { weapons: ["greatsword"] }, ready: "greatsword", far: 0.05, strike: (s) => s.models.attackWith("hero", "greatsword") },
  { name: "staff", gear: null, ready: null, holds: "staff:R:1.9", far: 0.2, strike: (s) => s.models.act("hero", "Swing") },
]

test("every pass is unwound before the next frame's clip, through a walk, a blow, a hit, a fall and with motion off", () => {
  withCanvas(() => {
    for (const { name, gear, ready, holds, strike } of cases) {
      const s = shown(gear, ready, { holds })
      // What each clip leaves in the bones, and whether they are the same again when the next one comes.
      const { mixer } = s.model
      const real = mixer.update.bind(mixer)
      let left: { p: THREE.Vector3; q: THREE.Quaternion }[] | undefined
      let frames = 0
      mixer.update = (dt) => {
        if (left) for (const [i, b] of s.bones.entries()) assert.ok(b.position.equals(left[i].p) && b.quaternion.equals(left[i].q), `${name}: ${b.name} is left moved after ${frames} frames`)
        real(dt)
        left = s.bones.map((b) => ({ p: b.position.clone(), q: b.quaternion.clone() }))
        frames++
        return mixer
      }
      s.tick(20)
      s.walk()
      s.tick(100)
      strike(s)
      s.tick(90)
      s.models.hit("hero", "#ff0000", 1)
      s.tick(90)
      s.standees.down.add("hero")
      s.tick(30)
      s.standees.down.clear()
      s.tick(100)
      assert.equal(frames, 430)
      // Held still, a hundred frames leave every bone where the first did.
      s.tick(1, false)
      const first = s.bones.map((b) => b.quaternion.clone())
      s.tick(100, false)
      for (const [i, b] of s.bones.entries()) assert.ok(turned(b.quaternion, first[i]) < 1e-6, `${name}: ${b.name} drifts with motion off`)
    }
  })
})

test("a blow, a hit and a fall each take the arms from the carriage evenly, and have them whole", () => {
  withCanvas(() => {
    for (const { name, gear, ready, holds, far, strike } of cases) {
      const takes: [string, number, (s: Shown) => unknown][] = [
        ["blow", 12, strike],
        ["hit", 8, (s) => s.models.hit("hero", "#ff0000", 1)],
        ["fall", 12, (s) => s.standees.down.add("hero")],
      ]
      for (const [what, frames, begin] of takes) {
        const [s, bare] = [shown(gear, ready, { holds }), shown(gear, ready, { holds, carries: false })]
        for (const one of [s, bare]) {
          one.tick(60)
          one.walk()
          one.tick(60)
        }
        const start = apart(s, bare)
        assert.ok(start > far, `${name}: walking, the carriage has the arms, ${start}`)
        // Not the fingers, which open at once as a weapon leaves them.
        const arms = s.bones.filter((b) => /(Arm|Hand)$/.test(b.name))
        for (const one of [s, bare]) begin(one)
        let was = start
        for (let i = 0; i < frames; i++) {
          const before = arms.map((b) => b.quaternion.clone())
          s.tick()
          bare.tick()
          const step = Math.max(...arms.map((b, k) => turned(b.quaternion, before[k])))
          assert.ok(step < 0.7, `${name}: a ${what} jerks an arm ${step} in one frame`)
          const now = apart(s, bare)
          // The twin of a weapon held in both hands drops them at once as it falls, so the first frame is not compared.
          assert.ok(!i || now <= was + 1e-6, `${name}: a ${what} throws the arms back from its clip, ${was} to ${now}`)
          was = now
        }
        assert.ok(was < 1e-4, `${name}: the ${what} has the arms whole, ${was} left`)
      }
    }
  })
})

test("standing still is untouched, and with motion off the carriage is whole at once", () => {
  const gear = { weapons: ["longsword"], shield: true }
  const [s, bare] = [shown(gear, "longsword"), shown(gear, "longsword", { carries: false })]
  for (const one of [s, bare]) one.tick(60)
  assert.ok(apart(s, bare) < 1e-6)
  for (const one of [s, bare]) {
    one.walk()
    one.tick(1, false)
  }
  assert.ok(apart(s, bare) > 0.3)
  assert.ok(runs(s.weapon("sword")).y < -0.1)
  s.walk(0)
  bare.walk(0)
  for (const one of [s, bare]) one.tick(1, false)
  assert.ok(apart(s, bare) < 1e-6)
})

test("crouching with a bow lifts the bow hand and tucks the free right hand well above the knees", () => {
  const s = shown({ weapons: ["longbow"] }, "bow")
  s.tick(60)
  s.walk()
  s.tick(30)
  const uprightRight = at(s.bone("RightHand")).y - at(s.bone("RightArm")).y
  const uprightLeft = at(s.bone("LeftHand")).y - at(s.bone("LeftArm")).y
  // Bend both knees deeply as Crouch_Fwd_Loop does, then re-pose through poseBow.
  const rig = rigFor(s.root)
  for (const side of ["Left", "Right"]) {
    s.bone(`${side}UpLeg`).quaternion.setFromEuler(new THREE.Euler(-1.1, 0, 0))
    s.bone(`${side}Leg`).quaternion.setFromEuler(new THREE.Euler(1.6, 0, 0))
  }
  s.root.updateMatrixWorld(true)
  assert.ok(crouchOf(rig) > 0.8, `expected deep crouch, got ${crouchOf(rig)}`)
  poseBow(rig, s.weapon("bow"), 1)
  s.root.updateMatrixWorld(true)
  const crouchRight = at(s.bone("RightHand")).y - at(s.bone("RightArm")).y
  const crouchLeft = at(s.bone("LeftHand")).y - at(s.bone("LeftArm")).y
  assert.ok(crouchRight > uprightRight + 0.12, `right hand should tuck higher when crouched (${crouchRight} vs ${uprightRight})`)
  assert.ok(crouchLeft > uprightLeft + 0.1, `left bow hand should lift when crouched (${crouchLeft} vs ${uprightLeft})`)
})
