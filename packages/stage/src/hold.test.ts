import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { wield } from "./figures/hold"
import { Models } from "./figures/models"

function makeMixamoRig() {
  const root = new THREE.Group()
  const bone = (name: string, x: number, y: number, z: number, parent: THREE.Object3D = root) => {
    const b = new THREE.Bone()
    b.name = name
    b.position.set(x, y, z)
    parent.add(b)
    return b
  }

  bone("Hips", 0, 1.0, 0)
  bone("Spine2", 0, 1.4, 0)

  const leftHand = bone("LeftHand", 0.3, 1.0, 0.1)
  // Rotate wrist at rest so `seated` differs from upright aimed orientation
  leftHand.rotation.set(0.6, 0.4, -0.5)
  bone("LeftHandMiddle1", 0, 0, 0.08, leftHand)
  bone("LeftHandIndex1", 0.03, 0, 0.08, leftHand)
  bone("LeftHandPinky1", -0.03, 0, 0.08, leftHand)

  const rightHand = bone("RightHand", -0.25, 1.0, 0.0)
  bone("RightHandMiddle1", 0, 0, 0.08, rightHand)
  bone("RightHandIndex1", -0.03, 0, 0.08, rightHand)
  bone("RightHandPinky1", 0.03, 0, 0.08, rightHand)

  return { root, leftHand, rightHand }
}

test("one bow moves from the authored back socket to the hand and back, including an interrupted shot", () => {
  const { root, leftHand } = makeMixamoRig()
  const socket = new THREE.Object3D()
  socket.name = "BowStow"
  socket.position.set(0, 0.1, -0.24)
  socket.rotation.z = 0.5
  root.getObjectByName("Spine2")!.add(socket)
  const armed = wield(root)
  const group = armed.weapons.get("bow")!.group
  const stowed = () => {
    assert.equal(group.parent, socket)
    assert.equal(group.visible, true)
    assert.ok(group.position.length() < 1e-6)
    assert.ok(group.quaternion.angleTo(new THREE.Quaternion()) < 1e-6)
    assert.equal(root.getObjectsByProperty("name", "weapon:bow").length, 1)
  }
  stowed()
  armed.show("Shoot")
  assert.equal(group.parent, leftHand)
  const grip = group.position.clone()
  const seated = group.quaternion.clone()
  leftHand.position.set(0.3, 1.45, 0.45)
  armed.after("Shoot", 1.4, 1)
  armed.show("Swing")
  stowed()
  armed.show("Shoot")
  assert.ok(group.position.equals(grip))
  assert.ok(group.quaternion.angleTo(seated) < 1e-6)
  armed.rest("Shoot")
  assert.equal(group.parent, leftHand)
  armed.show(null)
  stowed()
  armed.dispose()
  assert.equal(socket.children.length, 0)
})

test("wield().show() resets cached bow aimed quaternion so rest() does not inherit stale draw pose", () => {
  const { root, leftHand, rightHand } = makeMixamoRig()
  const armed = wield(root)
  const bow = armed.weapons.get("bow")
  assert.ok(bow)
  assert.equal(bow.group.visible, false)

  const seatedQuat = bow.group.quaternion.clone()

  // Draw the bow raised above chest so `aimed` is captured
  armed.show("Shoot")
  leftHand.position.set(0.3, 1.45, 0.45)
  rightHand.position.set(-0.2, 1.45, 0.0)
  armed.after("Shoot", 0.5, 1)
  const drawnQuat = bow.group.quaternion.clone()
  assert.ok(drawnQuat.angleTo(seatedQuat) > 0.1, "expected full draw to rotate bow away from seated pose")

  // Put bow away, lower hand back to hip height, then re-show and rest
  armed.show(null)
  leftHand.position.set(0.3, 1.0, 0.1)
  armed.show("Shoot")
  armed.rest("Shoot")

  // With `aimed` reset in `show()`, resting at hip height (raised === 0) returns to `seatedQuat`
  assert.ok(bow.group.quaternion.angleTo(seatedQuat) < 1e-4, "expected rest() to recompute seated pose rather than reusing stale aimed quaternion")

  armed.dispose()
})

test("a bow kept ready rests hung after a shot, with no show() between the shot and the rest", () => {
  const { root, leftHand, rightHand } = makeMixamoRig()
  const armed = wield(root)
  const bow = armed.weapons.get("bow")
  assert.ok(bow)
  const seatedQuat = bow.group.quaternion.clone()

  // models.ts keeps showing "Shoot" from the move into the ready stance, so show() runs only once.
  armed.show("Shoot")
  leftHand.position.set(0.3, 1.45, 0.45)
  rightHand.position.set(-0.2, 1.45, 0.0)
  armed.after("Shoot", 0.5, 1)
  assert.ok(bow.group.quaternion.angleTo(seatedQuat) > 0.1, "expected full draw to rotate bow away from seated pose")

  leftHand.position.set(0.3, 1.0, 0.1)
  rightHand.position.set(-0.25, 1.0, 0.0)
  armed.rest("Shoot")
  assert.ok(bow.group.quaternion.angleTo(seatedQuat) < 1e-4, "expected the ready bow to hang, not keep the shot's aimed pose")

  armed.dispose()
})

test("Shoot uses authored fingers only on opted-in rigs and returns to a normal grip at rest", () => {
  for (const posed of [false, true]) {
    const { root, leftHand, rightHand } = makeMixamoRig()
    if (posed) rightHand.userData.d20PosedShot = true
    const fingers = [leftHand, rightHand].map((hand) => {
      const first = hand.children.find((b) => b.name.endsWith("Middle1"))!
      const second = new THREE.Bone()
      second.name = first.name.replace("1", "2")
      second.position.z = 0.035
      first.add(second)
      return first
    })
    const armed = wield(root)
    armed.show("Shoot")
    const key = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.2, 0.3, 0.5))
    for (const time of [1.4, 1.53, 1.75]) {
      for (const finger of fingers) finger.quaternion.copy(key)
      armed.after("Shoot", time, 1)
      for (const finger of fingers) assert.equal(finger.quaternion.angleTo(key) < 1e-5, posed)
    }
    armed.rest("Shoot")
    for (const finger of fingers) assert.ok(finger.quaternion.angleTo(key) > 1e-5)
    armed.dispose()
  }
})

test("ready before load loops Bow Idle between shots, yields to walking and ends on away", () => {
  const { root, leftHand } = makeMixamoRig()
  const socket = new THREE.Group()
  socket.name = "BowStow"
  root.add(socket)
  root.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.8, 0.3), new THREE.MeshStandardMaterial()))
  const actor = { id: "ranger", height: 1.8, x: 0, z: 0, ry: 0, walk: 0 }
  const stage = new Models([], {} as never, { down: new Set(), offstage: new Set(), low: new Set() } as never)
  const camera = new THREE.PerspectiveCamera()
  stage.ready(actor.id, "bow")
  const animations = ["Idle", "Walk", "Shoot", "Bow Idle"].map(name => new THREE.AnimationClip(name, 2, []))
  stage["make"](actor as never, { model: "", idle: "Idle", walk: "Walk", moves: { ranged: "Shoot" } }, { scene: root, animations }, null)
  stage["on"] = true
  const model = stage.items.get(actor.id)!
  const prop = model.armed!.weapons.get("bow")!.group
  const tick = (dt: number) => stage.update(dt, true, camera)
  tick(0.3)
  assert.equal(prop.parent, leftHand)
  assert.equal(model.shown, "Bow Idle")
  assert.equal(model.idle!.getEffectiveWeight(), 0)
  assert.equal(model.bowIdle!.getEffectiveWeight(), 1)
  assert.ok(model.bowIdle!.time > 0)
  stage.act(actor.id, "Shoot")
  tick(0.4)
  assert.equal(model.shown, "Shoot")
  assert.ok(model.move!.action.time >= 0.6, "a readied shot starts with an arrow already nocked")
  assert.equal(model.bowIdle!.getEffectiveWeight(), 0)
  tick(1.7)
  assert.equal(model.shown, "Bow Idle")
  assert.equal(model.bowIdle!.getEffectiveWeight(), 1)
  actor.walk = 1
  tick(0.1)
  assert.equal(model.bowIdle!.getEffectiveWeight(), 0)
  assert.equal(prop.parent, leftHand)
  actor.walk = 0
  stage.ready(actor.id, null)
  tick(0.3)
  assert.equal(prop.parent, socket)
  assert.equal(model.idle!.getEffectiveWeight(), 1)
  stage.dispose()
})

test("sheet gear replaces a sword, frees the shield hand for a bow and supports unequipping", () => {
  const { root, leftHand } = makeMixamoRig()
  const armed = wield(root, undefined, "warhammer")
  const sword = armed.show("Swing")!.group
  assert.equal(sword.getObjectByName("weapon:warhammer")?.visible, true)
  armed.equip!({ weapons: ["quarterstaff"], shield: true })
  armed.alignShield!()
  assert.equal(sword.getObjectByName("weapon:warhammer"), undefined)
  assert.equal(sword.getObjectByName("weapon:quarterstaff")?.visible, true)
  assert.equal(sword.getObjectByName("weapon:sword:fallback")?.visible, false)
  const shield = leftHand.getObjectByName("weapon:shield")!
  assert.equal(shield.visible, true)
  armed.show("Shoot")
  assert.equal(shield.visible, false)
  armed.show(null)
  assert.equal(shield.visible, true)
  armed.equip!({ weapons: ["longsword"] })
  assert.equal(shield.visible, false)
  assert.equal(sword.getObjectByName("weapon:sword:fallback")?.visible, true)
  armed.dispose()
  assert.equal(root.getObjectByName("weapon:shield"), undefined)
})

test("a rig without attack clips switches grips, frees the support hand, and lets go on release", () => {
  const { root, leftHand } = makeMixamoRig()
  root.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.8, 0.3), new THREE.MeshStandardMaterial()))
  const actor = { id: "hero", height: 1.8, x: 0, z: 0, ry: 0, walk: 0 }
  const stage = new Models([], {} as never, { down: new Set(), offstage: new Set(), low: new Set() } as never)
  const camera = new THREE.PerspectiveCamera()
  const tick = (dt: number) => stage.update(dt, true, camera)
  const animations = ["Idle", "Walk"].map(name => new THREE.AnimationClip(name, 2, []))
  stage["make"](actor as never, { model: "", idle: "Idle", walk: "Walk" }, { scene: root, animations }, null)
  stage["on"] = true
  const model = stage.items.get(actor.id)!
  const prop = model.armed!.weapons.get("sword")!.group
  stage.equip(actor.id, { weapons: ["mace", "greatsword", "spear"], shield: true })
  stage.ready(actor.id, "blade")
  tick(0.3)
  const shield = leftHand.getObjectByName("weapon:shield")!
  assert.ok(prop.getObjectByName("weapon:mace")?.visible && shield.visible)
  stage.ready(actor.id, "greatsword")
  tick(0.3)
  assert.equal(prop.getObjectByName("weapon:mace"), undefined)
  assert.ok(prop.getObjectByName("weapon:greatsword")?.visible && !shield.visible)
  stage.attackWith(actor.id, "spear")
  tick(1.3)
  assert.equal(model.readyId, "spear")
  assert.ok(prop.getObjectByName("weapon:spear")?.visible && shield.visible)
  const release = stage.attackWith(actor.id, "spear", true)!
  tick(release - 0.01)
  assert.ok(prop.visible)
  tick(0.02)
  assert.equal(prop.visible, false)
  tick(1.2)
  assert.equal(model.readyId, undefined)
  assert.equal(prop.visible, false)
  stage.dispose()
})

test("a figure stands in Combat Idle through a fight, yields it to a walk and a sword, and stands easy after", () => {
  const { root } = makeMixamoRig()
  root.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.8, 0.3), new THREE.MeshStandardMaterial()))
  const actor = { id: "hero", height: 1.8, x: 0, z: 0, ry: 0, walk: 0 }
  const stage = new Models([], {} as never, { down: new Set(), offstage: new Set(), low: new Set() } as never)
  const camera = new THREE.PerspectiveCamera()
  const tick = () => stage.update(0.5, true, camera)
  const animations = ["Idle", "Walk", "Combat Idle", "Sword Idle"].map(name => new THREE.AnimationClip(name, 2, []))
  stage.guard(actor.id, true)
  stage["make"](actor as never, { model: "", idle: "Idle", walk: "Walk" }, { scene: root, animations }, null)
  stage["on"] = true
  const model = stage.items.get(actor.id)!
  const weights = () => [model.idle, model.guardIdle, model.swordIdle].map(a => a!.getEffectiveWeight())
  tick()
  assert.deepEqual(weights(), [0, 1, 0])
  actor.walk = 1
  tick()
  assert.deepEqual(weights(), [0, 0, 0])
  actor.walk = 0
  stage.ready(actor.id, "longsword")
  tick()
  assert.deepEqual(weights(), [0, 0, 1])
  stage.ready(actor.id, null)
  stage.guard(actor.id, false)
  tick()
  assert.deepEqual(weights(), [1, 0, 0])
  stage.dispose()
})

test("gaze stays active during calm conversation and yields when a weapon is readied; authored Crouch replaces Idle", () => {
  const { root } = makeMixamoRig()
  const spine2 = root.getObjectByName("Spine2")!
  const neck = new THREE.Bone()
  neck.name = "Neck"
  neck.position.set(0, 0.15, 0)
  spine2.add(neck)
  const head = new THREE.Bone()
  head.name = "Head"
  head.position.set(0, 0.12, 0)
  neck.add(head)
  root.add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.8, 0.3), new THREE.MeshStandardMaterial()))

  const actor = { id: "ranger", height: 1.8, x: 0, z: 0, ry: 0, walk: 0 }
  const low = new Set<string>()
  const stage = new Models([actor as never], {} as never, { down: new Set(), offstage: new Set(), low } as never)
  const camera = new THREE.PerspectiveCamera()
  const animations = ["Idle", "Walk", "Shoot", "Bow Idle", "Swing", "Crouch"].map((name) => new THREE.AnimationClip(name, 2, []))
  stage["make"](actor as never, { model: "", idle: "Idle", walk: "Walk", moves: { ranged: "Shoot", melee: "Swing" } }, { scene: root, animations }, null)
  stage["on"] = true

  const model = stage.items.get(actor.id)!
  const restHead = head.quaternion.clone()
  stage.setGaze(actor.id, { x: 1.5, y: 2.8, z: 2.0 })
  stage.update(0.5, false, camera)
  assert.ok(head.quaternion.angleTo(restHead) > 0.08, "unarmed conversation turns head toward gaze target")

  // Readying bow suppresses GazeRig so Bow Idle stays strictly on its authored clip.
  stage.ready(actor.id, "bow")
  stage.update(0.5, false, camera)
  assert.ok(head.quaternion.angleTo(restHead) < 1e-4, "readied bow zeroes GazeRig bone rotation")
  stage.ready(actor.id, null)

  // Authored Crouch clip plays in normal blend mode and replaces Idle weight.
  assert.equal(model.crouchAdditive, false)
  low.add(actor.id)
  stage.update(0.5, false, camera)
  assert.equal(model.crouch!.getEffectiveWeight(), 1)
  assert.equal(model.idle!.getEffectiveWeight(), 0)
  low.delete(actor.id)

  // A weapon swung as a sword is takes the figure's own cut. A spear is thrust, its arms posed for it.
  stage.attackWith(actor.id, "mace")
  assert.equal(model.move?.clip, "Swing")
  stage.attackWith(actor.id, "spear")
  assert.equal(model.move?.clip, "Thrust")
  stage.dispose()
})
