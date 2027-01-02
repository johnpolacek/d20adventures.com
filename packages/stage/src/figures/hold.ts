// A sword, a bow, a sling and a dagger in the hands of a figure rigged with finger bones under Mixamo's names (asset-library's pilot.ts:
// Rodin's model rigged by Hyper3D or Meshy), moved by clips borrowed from a library (retarget.ts). And a staff, which
// such a figure carries at all times (`carry`, at the foot of this file).
//
// Like fight.ts, finish the shot after the clip has played. Here the fingers close on the grip, so the solver
// aims the wrist with the grip seated under the knuckles. The string follows the hook of the drawing fingers.

import * as THREE from "three"
import { IN_HAND, SLUNG, THROWN } from "./clips"
import type { Armed } from "./fight"
import { rigFor, type ClipPose, type Pose } from "./ik"
import { poseShot, SHOT, shotPhase, type ShotTargets } from "./shot"
import { heldBy, staff, wayThrough } from "./props"
import { gripModel, SHORT } from "./weapon-model"
import { moveParts } from "./weapon-parts"
import { poseBow, poseCarry, poseShield, poseWeapon, strideOf } from "./weapon-poses"
import { isWeapon, twoHanded, WEAPONS, type WeaponId } from "./armory"
import { enchantment, heraldicShield } from "./relics"
import { roundShield, woodShield, sword as armingSword, bow as longbow, dagger as daggerOf, disposeWeaponGroup, sling as slingOf, type Weapon } from "./weapons"

// The clips a weapon shows in, beside the game's own two: the library's other sword clips, a sling's cast, and a
// dagger's thrust and throw.
const HOLDS: Record<string, { what: Weapon["what"]; hand: "L" | "R" }> = {
  ...IN_HAND,
  Sling: { what: "sling", hand: "R" },
  Stab: { what: "dagger", hand: "R" },
  Throw: { what: "dagger", hand: "R" },
  Combo: { what: "sword", hand: "R" },
  Block: { what: "sword", hand: "R" },
  "Bow Idle": { what: "bow", hand: "L" },
  "Sword Idle": { what: "sword", hand: "R" },
}
// A clip tried for the sword cut goes by "Cut" and a name of its own (the pilot's audition figure).
const holds = (clip: string) => HOLDS[clip] ?? (clip.startsWith("Cut ") ? HOLDS.Swing : undefined)
// When a clip lets the string go, in seconds: the draw of the borrowed shot is cut there (the figure's brief).
const LOOSED = 1.5
// The skull of a figure of ordinary height, for a bow on its back to keep clear of: how far its middle is up the head
// joint, the room it needs from the string, and the most the bow turns to give it. Meters and radians.
const SKULL = { up: 0.1, room: 0.15, most: 0.35 }

export const BOW_NOCK_TIME = 0.6
const FINGERS = ["Index", "Middle", "Ring", "Pinky"]
// How far each joint of a finger closes round a grip, from its knuckle out, in degrees. And round a bowstring: hooked.
const GRIP = [72, 84, 46]
const HOOK = [18, 78, 52]
const THUMB = [26, 30, 18]
// How thick a grip is at its middle, in metres (weapons.ts), and half of how thick a finger is.
const ROUND = { sword: 0.0142, bow: 0.0192, sling: 0.006, dagger: 0.0125 }
// How long a sling's cords are from the fist to the pouch, in metres, and how much of its swing the air takes each
// second.
const CORDS = 0.3
const DRAG = 1.6
const FALL = new THREE.Vector3(0, -9.8, 0)
const FINGER = 0.009
// Half of how thick a staff is where a hand has it (props.ts GRIP).
const POLE = 0.0155
// How much further the last joint of a finger bends than lies flat along a pole, so its pad is pressed on it, in degrees.
const PAD = 18

const plain = (name: string) => name.replace(/^mixamorig:?/i, "")
function skeleton(root: THREE.Object3D) {
  const bones = new Map<string, THREE.Object3D>()
  root.traverse((o) => {
    if ((o as THREE.Bone).isBone && !bones.has(plain(o.name))) bones.set(plain(o.name), o)
  })
  return bones
}
// Whether a figure has such hands.
export const fingered = (root: THREE.Object3D) => {
  const bones = skeleton(root)
  return bones.has("LeftHandMiddle1") && bones.has("RightHandMiddle1") && bones.has("Spine2")
}

interface Hand {
  wrist: THREE.Object3D
  // Along the fingers, across the knuckles toward the thumb, and out of the palm, in the world at rest.
  along: THREE.Vector3
  across: THREE.Vector3
  palm: THREE.Vector3
  knuckle: THREE.Vector3
  // Each joint that closes: its turn at rest and the line it closes about, in its own space.
  joints: { bone: THREE.Object3D; rest: THREE.Quaternion; about: THREE.Vector3; step: number; thumb: boolean; finger: string }[]
  // Each finger as it was modelled: where its knuckle is, how long its first two bones are, and how far each of its
  // three joints is already closed, in degrees.
  fingers: Map<string, { knuckle: THREE.Vector3; bones: [number, number]; curled: [number, number, number] }>
}

function hand(bones: Map<string, THREE.Object3D>, side: "L" | "R"): Hand | null {
  const s = side === "L" ? "Left" : "Right"
  const [wrist, middle, index, pinky] = [`${s}Hand`, `${s}HandMiddle1`, `${s}HandIndex1`, `${s}HandPinky1`].map((n) => bones.get(n))
  if (!wrist || !middle || !index || !pinky) return null
  const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3())
  const along = at(middle).sub(at(wrist)).normalize()
  const across = at(index).sub(at(pinky))
  across.addScaledVector(along, -across.dot(along)).normalize()
  // Fingers along +x and thumb ahead, a left hand's palm is down and a right hand's up: the cross is the left's palm.
  const palm = new THREE.Vector3().crossVectors(along, across).multiplyScalar(side === "L" ? 1 : -1)
  const joints: Hand["joints"] = []
  const fingers: Hand["fingers"] = new Map()
  const closing = (name: string, about: THREE.Vector3, step: number, thumb: boolean, finger: string) => {
    const bone = bones.get(name)
    if (!bone) return
    joints.push({ bone, rest: bone.quaternion.clone(), about: about.clone().applyQuaternion(bone.getWorldQuaternion(new THREE.Quaternion()).invert()).normalize(), step, thumb, finger })
  }
  for (const finger of FINGERS) {
    const [a, b, c] = [bones.get(`${s}Hand${finger}1`), bones.get(`${s}Hand${finger}2`), bones.get(`${s}Hand${finger}3`)]
    if (!a || !b) continue
    // A finger closes toward the palm: about the line square to both.
    const first = at(b).sub(at(a))
    const about = new THREE.Vector3().crossVectors(first.clone().normalize(), palm).normalize()
    for (const step of [1, 2, 3]) closing(`${s}Hand${finger}${step}`, about, step, false, finger)
    if (!c) continue
    // How far it is closed already, joint by joint. Its last bone runs as the one before it does, in its own space.
    const second = at(c).sub(at(b))
    const last = c.position.clone().normalize().applyQuaternion(c.getWorldQuaternion(new THREE.Quaternion()))
    const turn = (from: THREE.Vector3, to: THREE.Vector3) => THREE.MathUtils.radToDeg(Math.atan2(new THREE.Vector3().crossVectors(from, to).dot(about), from.dot(to)))
    const [u, v] = [first.clone().normalize(), second.clone().normalize()]
    fingers.set(finger, { knuckle: at(a), bones: [first.length(), second.length()], curled: [turn(along, u), turn(u, v), turn(v, last)] })
  }
  const [t1, t2] = [bones.get(`${s}HandThumb1`), bones.get(`${s}HandThumb2`)]
  if (t1 && t2) {
    // The thumb closes over the fingers: toward the first knuckle, a little into the palm.
    const to = at(index).addScaledVector(palm, 0.03).sub(at(t1)).normalize()
    const about = new THREE.Vector3().crossVectors(at(t2).sub(at(t1)).normalize(), to).normalize()
    for (const step of [1, 2, 3]) closing(`${s}HandThumb${step}`, about, step, true, "Thumb")
  }
  return { wrist, along, across, palm, knuckle: at(middle), joints, fingers }
}

// Measure in bind pose. A pointing hand extends its index and closes the other
// fingers. Restore the sampled clip, including unkeyed joints, on the next tick.
export function pointingHand(bones: Map<string, THREE.Object3D>, side: "L" | "R") {
  const h = hand(bones, side)
  if (!h) return
  const joints = h.joints.map(j => {
    const curled = h.fingers.get(j.finger)?.curled[j.step - 1] ?? 0
    const bend = j.thumb ? THUMB[j.step - 1] * 0.5 : j.finger === "Index" ? 0 : GRIP[j.step - 1]
    const angle = THREE.MathUtils.clamp(bend - curled, -40, 95)
    const target = j.rest.clone().multiply(new THREE.Quaternion().setFromAxisAngle(j.about, THREE.MathUtils.degToRad(angle)))
    return { bone: j.bone, target, saved: new THREE.Quaternion() }
  })
  let posed = false
  return {
    apply(weight: number) {
      for (const { bone, saved, target } of joints) {
        saved.copy(bone.quaternion)
        bone.quaternion.slerp(target, weight)
      }
      posed = true
    },
    restore() {
      if (posed) for (const { bone, saved } of joints) bone.quaternion.copy(saved)
      posed = false
    },
  }
}

// A hand's fingers closed by a share of the angles given, over whatever the clip left them at.
function close(h: Hand, fingers: number[], share: number) {
  const turn = new THREE.Quaternion()
  for (const j of h.joints) {
    const degrees = (j.thumb ? THUMB : fingers)[j.step - 1] * share
    j.bone.quaternion.copy(j.rest).multiply(turn.setFromAxisAngle(j.about, THREE.MathUtils.degToRad(degrees)))
  }
}

// How far each joint of each finger turns to lie round a grip of a given thickness seated at a place, both in the
// world at rest. Seen from the side a finger is three straight bones and the grip a circle: the first bone leaves the
// knuckle along the line that just touches the circle, and each joint after turns as far as brings the next bone to
// touch it too. Fixed angles closed every hand the same way whatever its shape, and on a hand modelled flat with
// slender fingers they made a small fist under the hilt, which lay on top of it (the owner, 2026-11-19: "pay attention
// to the hand position"). What a finger was modelled closed by is taken off what it is asked to turn.
function round(h: Hand, seat: THREE.Vector3, thick: number) {
  const clear = thick + FINGER
  const turns = new Map<string, [number, number, number]>()
  const within = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v))
  for (const [finger, f] of h.fingers) {
    const to = seat.clone().sub(f.knuckle)
    // The grip from the knuckle: along the hand, and out of the palm.
    const [x, y] = [to.dot(h.along), to.dot(h.palm)]
    const far = Math.max(Math.hypot(x, y), clear * 1.02)
    const first = within(Math.atan2(y, x) - Math.asin(clear / far), THREE.MathUtils.degToRad(20), THREE.MathUtils.degToRad(95))
    const touches = Math.sqrt(far * far - clear * clear)
    let [second, spare] = [0, 0]
    if (touches < f.bones[0]) {
      // The first bone touches the grip and runs on past: the joint at its end turns the second bone back onto it.
      const past = f.bones[0] - touches
      second = 2 * Math.atan(past / clear)
      spare = f.bones[1] - past
    } else {
      // The first bone is too short to touch: the second is laid on the grip from the joint at its end.
      const [jx, jy] = [x - Math.cos(first) * f.bones[0], y - Math.sin(first) * f.bones[0]]
      const off = Math.max(Math.hypot(jx, jy), clear * 1.02)
      second = Math.atan2(jy, jx) - Math.asin(clear / off) - first
      spare = f.bones[1] - Math.sqrt(off * off - clear * clear)
    }
    second = within(second, THREE.MathUtils.degToRad(15), THREE.MathUtils.degToRad(110))
    const third = within(spare > 0 ? 2 * Math.atan(spare / clear) : 0, THREE.MathUtils.degToRad(10), THREE.MathUtils.degToRad(80))
    turns.set(finger, [first, second, third].map((angle, k) => within(THREE.MathUtils.radToDeg(angle) - f.curled[k], -25, 110)) as [number, number, number])
  }
  return turns
}

// A hand's fingers laid round a grip (`round`), its thumb closed over them, over whatever the clip left them at.
function grip(h: Hand, turns: Map<string, [number, number, number]>) {
  const turn = new THREE.Quaternion()
  for (const j of h.joints) {
    const degrees = j.thumb ? THUMB[j.step - 1] : (turns.get(j.finger)?.[j.step - 1] ?? GRIP[j.step - 1])
    j.bone.quaternion.copy(j.rest).multiply(turn.setFromAxisAngle(j.about, THREE.MathUtils.degToRad(degrees)))
  }
}

// Half of how thick a thumb is, and how far its tip is past its last joint, in metres.
const [THUMB_ROUND, THUMB_TIP] = [0.0095, 0.024]

// How a thumb goes round a pole held across the palm: down the far side from the fingers, its pad laid on the front of
// the pole beside the first finger's tip. Found by trying: each joint is turned a little either way for as long as that
// brings the thumb nearer to lying on the pole. Turns from rest, joint by joint, in each joint's own space.
function thumbRound(h: Hand, seat: THREE.Vector3, thick: number) {
  const chain = h.joints.filter((j) => j.thumb)
  const base = chain[0]?.bone.parent
  if (chain.length < 3 || !base) return new Map<THREE.Object3D, THREE.Quaternion>()
  const index = h.fingers.get("Index")?.knuckle ?? h.knuckle
  const from = { at: base.getWorldPosition(new THREE.Vector3()), turn: base.getWorldQuaternion(new THREE.Quaternion()), scale: base.getWorldScale(new THREE.Vector3()).x }
  const own = chain.map(({ bone, about }) => {
    // Its own length, the line it closes about, and the line square to both, by which the root of a thumb also swings.
    const next = chain[chain.findIndex((j) => j.bone === bone) + 1]?.bone.position.clone().normalize() ?? bone.position.clone().normalize()
    return { along: next, about, aside: new THREE.Vector3().crossVectors(next, about).normalize() }
  })
  // The root closes, swings and rolls. The two joints after it only close.
  const limits = [[-20, 60], [-45, 45], [-35, 35], [0, 55], [0, 65]]
  const turns = (v: number[]) => {
    const about = (axis: THREE.Vector3, degrees: number) => new THREE.Quaternion().setFromAxisAngle(axis, THREE.MathUtils.degToRad(degrees))
    return [about(own[0].aside, v[1]).multiply(about(own[0].about, v[0])).multiply(about(own[0].along, v[2])), about(own[1].about, v[3]), about(own[2].about, v[4])]
  }
  const cost = (v: number[]) => {
    const at = from.at.clone()
    const turn = from.turn.clone()
    const joints: THREE.Vector3[] = []
    turns(v).forEach((q, i) => {
      at.addScaledVector(chain[i].bone.position.clone().applyQuaternion(turn), from.scale)
      joints.push(at.clone())
      turn.multiply(chain[i].rest).multiply(q)
    })
    const tip = at.clone().addScaledVector(own[2].along.clone().applyQuaternion(turn), THUMB_TIP)
    const off = (p: THREE.Vector3) => {
      const d = p.clone().sub(seat)
      return { up: d.dot(h.across), round: Math.hypot(d.dot(h.along), d.dot(h.palm)), angle: Math.atan2(-d.dot(h.along), d.dot(h.palm)) }
    }
    const clear = thick + THUMB_ROUND
    let sum = 0
    for (const [p, share] of [[joints[2], 1], [joints[2].clone().lerp(tip, 0.5), 1.5], [tip, 2]] as const) sum += share * ((off(p).round - clear) * 1000) ** 2
    // Bone may not lie in the pole anywhere, though the root need not touch it.
    sum += 3 * Math.max(0, (clear - off(joints[1].clone().lerp(joints[2], 0.5)).round) * 1000) ** 2
    const end = off(tip)
    sum += 0.35 * ((end.up - index.clone().sub(seat).dot(h.across) - 0.018) * 1000) ** 2
    sum += 60 * (end.angle - 0.1) ** 2
    return sum + v.reduce((n, a, i) => n + (i === 2 ? 0.004 : 0.002) * a * a, 0)
  }
  const v = [20, 0, 0, 20, 20]
  let best = cost(v)
  for (let step = 16; step > 0.4; step /= 2) {
    for (let better = true, tries = 0; better && tries < 40; tries++) {
      better = false
      for (let i = 0; i < v.length; i++) {
        for (const way of [step, -step]) {
          const was = v[i]
          v[i] = Math.max(limits[i][0], Math.min(limits[i][1], was + way))
          const now = cost(v)
          if (now < best - 1e-6) [best, better] = [now, true]
          else v[i] = was
        }
      }
    }
  }
  return new Map(turns(v).map((q, i) => [chain[i].bone, q]))
}

// A hand laid round a pole, fingers one way and thumb the other, by a share of the way there from rest.
function clasp(h: Hand, seat: THREE.Vector3, thick: number) {
  const fingers = round(h, seat, thick)
  const thumb = thumbRound(h, seat, thick)
  const closed = h.joints.map((j) => {
    const bend = (j.thumb ? THUMB : (fingers.get(j.finger) ?? GRIP))[j.step - 1] + (!j.thumb && j.step === 3 ? PAD : 0)
    const turn = thumb.get(j.bone) ?? new THREE.Quaternion().setFromAxisAngle(j.about, THREE.MathUtils.degToRad(bend))
    return j.rest.clone().multiply(turn)
  })
  return (share: number) => h.joints.forEach((j, i) => j.bone.quaternion.copy(j.rest).slerp(closed[i], share))
}

// What a hand keeps ready as its bearer walks: a weapon, or the clip whose weapon it is, when the sheet names none.
export interface Stride {
  held?: WeaponId | string
  // How much of the walk the arms may have, and how much of it the one with a shield on it may, 0 to 1.
  weight: number
  shield: number
}
export interface Wielded extends Armed {
  // Called each frame after `present`, `after` or `rest`, while the figure walks: its arms carry what is in them, where
  // the clip would swing them empty.
  stride: (frame: Stride) => void
  // Draws a weapon as this from now on, in place of the stock one: a figure's own, lying in the space of `socket`.
  adopt: (weapon: WeaponId, model: THREE.Object3D) => void
  // Where such a weapon lies in the hand, or null for one it has no place for.
  socket: (weapon: WeaponId) => THREE.Object3D | null
}
// What the hand that draws a weapon has it in (HOLDS).
const socketOf = (id: WeaponId) => (WEAPONS[id] === "bow" ? "bow" : id === "sling" || id === "dagger" ? id : "sword")

// Call with the figure at rest, before any clip has moved it.
export function wield(root: THREE.Object3D, targets?: Partial<ShotTargets>, swingWeapon?: "warhammer" | "quarterstaff"): Wielded {
  const rig = rigFor(root)
  let previous: Pose | undefined
  root.updateWorldMatrix(true, true)
  const bones = skeleton(root)
  const hands = { L: hand(bones, "L"), R: hand(bones, "R") }
  // An opted-in GLB supplies both hands' finger animation and uses the
  // close-up prop for both the nocked stance and the shot.
  const posedShot = hands.R?.wrist.userData.d20PosedShot === true
  const weapons = new Map<string, Weapon>()
  const strings = new Map<Weapon, { update: (to: THREE.Vector3 | null, share: number) => void; seated: THREE.Quaternion; behind: number }>()
  const grips = new Map<string, Map<string, [number, number, number]>>()
  // Each sling's pouch: where it is in the world and where it was a step before, swung on its cords from the fist.
  const pouches = new Map<Weapon, { lay: (at: THREE.Vector3, loaded: boolean) => void; at: THREE.Vector3 | null; was: THREE.Vector3; hand: THREE.Vector3; clock: number }>()
  for (const need of Object.values(HOLDS)) {
    const h = hands[need.hand]
    if (!h || weapons.has(need.what)) continue
    const made = need.what === "sword" ? armingSword() : need.what === "bow" ? longbow(undefined, undefined, posedShot) : need.what === "dagger" ? daggerOf() : slingOf()
    const g = made.group
    // Across the palm under the knuckles, where closed fingers have it. Its length runs out of the hand on the thumb's
    // side. A sword's flat faces out of the palm. A bow is bowed out toward the fingers, its string toward the wrist.
    const y = h.across.clone()
    const z = (need.what === "sword" || need.what === "dagger" ? h.palm : h.along).clone()
    const x = new THREE.Vector3().crossVectors(y, z).normalize()
    z.crossVectors(x, y).normalize()
    g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
    g.position.copy(h.knuckle).addScaledVector(h.along, -0.012).addScaledVector(h.palm, 0.03)
    grips.set(need.what, round(h, g.position, ROUND[need.what]))
    g.traverse((m) => {
      if (m instanceof THREE.Mesh) m.castShadow = m.receiveShadow = true
    })
    // Placed in the world, then handed to the wrist to carry. It has no parent till then, so where it is put is where
    // it is in the world: under the figure's root, a figure already stood at its spot on a stage would carry it as far
    // from its hand as the spot is from the middle of the stage.
    h.wrist.attach(g)
    g.visible = false
    const weapon: Weapon = {
      what: need.what,
      hand: need.hand,
      group: g,
      held: false,
      draw: () => {},
      dispose: () => disposeWeaponGroup(g),
    }
    weapons.set(need.what, weapon)
    if ("update" in made) strings.set(weapon, { update: made.update as (to: THREE.Vector3 | null, share: number) => void, seated: g.quaternion.clone(), behind: "behind" in made ? made.behind : 0 })
    else pouches.set(weapon, { lay: made.lay, at: null, was: new THREE.Vector3(), hand: new THREE.Vector3(), clock: 0 })
  }
  // On a figure with an authored back socket, move the same prop between
  // the socket and wrist. A shot can end mid-draw when the clip changes.
  const socket = root.getObjectByName("BowStow")
  const bow = weapons.get("bow")
  const wrist = bow?.group.parent
  const gripAt = bow?.group.position.clone()
  const string = bow && strings.get(bow)
  let hasBow = true
  // Where the hand has the bow, for an arm still easing back once the bow is on its back.
  const bowSeat = new THREE.Group()
  if (wrist && gripAt && string) {
    wrist.add(bowSeat)
    bowSeat.position.copy(gripAt)
    bowSeat.quaternion.copy(string.seated)
  }
  function carryBow(inHand: boolean) {
    if (!socket || !bow || !wrist || !gripAt || !string) return
    const g = bow.group
    if (inHand) {
      wrist.add(g)
      g.position.copy(gripAt)
      g.quaternion.copy(string.seated)
    } else {
      socket.add(g)
      g.position.set(0, 0, 0)
      g.quaternion.identity()
      string.update(null, 0)
    }
    g.visible = inHand || hasBow
  }
  carryBow(false)
  const at = (name: string) => bones.get(name)?.getWorldPosition(new THREE.Vector3()) ?? null

  // How the bow lay in the hand at the last moment it was drawn and raised.
  let aimed: THREE.Quaternion | null = null
  const shoot = (bow: Weapon, t: number, loosed: number, weight = 0, pose?: Pose | ClipPose, low = 0) => {
    const [bowHand, drawHand] = [hands[bow.hand], hands[bow.hand === "L" ? "R" : "L"]]
    const string = strings.get(bow)
    if (!bowHand || !drawHand || !string) return
    const [left, right] = bow.hand === "L" ? ["Left", "Right"] : ["Right", "Left"]
    const drawn = t < loosed
    // Loosed, the drawing hand eases to a half curl, as a hand at rest is: a quarter closed, it splayed.
    if (!posedShot || !Number.isFinite(t)) close(drawHand, drawn ? HOOK : GRIP, drawn ? 1 : 0.5)
    root.updateWorldMatrix(true, true)
    // The string lies in the hook of the first two fingers at their middle joints, the arrow's nock between them, and
    // not at the knuckles: there it ran into the back of the hand.
    const hook = () => {
      const [index, middle] = [at(right + "HandIndex2"), at(right + "HandMiddle2")]
      return index && middle ? index.lerp(middle, 0.5) : at(right + "HandMiddle1")
    }
    const contact = hook()
    if (!contact) return
    const phase = shotPhase(t, loosed)
    // The portrait clip already has a keyed return, finger curls and corrective shapes.
    if (posedShot) phase.raise *= 1 - THREE.MathUtils.smoothstep(t - loosed, 0.16, 0.42)
    // Hold the nocked stance below the line of sight. Only Shoot advances
    // through the release. The idle clock drives the breathing clip alone.
    let aim = targets
    if (low > 0) {
      const [x, y, z] = targets?.anchor ?? SHOT.anchor
      aim = { ...targets, anchor: [x, y - 0.213 * low, z], travel: (targets?.travel ?? SHOT.travel) - 0.1 * low }
    }
    const solved = weight > 0 && poseShot(rig, bow.hand, phase, weight, contact, aim)
    if (pose) rig.restore(pose)
    const [grip, pull, hips, chest] = [at(left + "Hand"), hook(), at("Hips"), at("Spine2")]
    if (!grip || !pull || !hips || !chest) return
    if (solved) {
      // The socket stays fixed through the fingers, including when scrubbing backwards.
      bow.group.quaternion.copy(string.seated)
      const to = bow.group.worldToLocal(pull)
      const exit = posedShot ? THREE.MathUtils.clamp((t - loosed) / 0.065, 0, 1) : Number(!drawn)
      string.update(exit < 1 && to.z < -0.17 ? to : null, 1 - exit)
      return
    }
    // The bow hangs in the hand until the hand is raised, then stands upright along the arrow's line: from the hand
    // that draws to the hand that holds, or the way the figure faces while the two are together.
    const line = grip.clone().sub(pull).setY(0)
    const forward = () => new THREE.Vector3(0, 0, 1).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize()
    // The close-up clip has a keyed return. Scrubbing straight into it
    // must give the same silhouette as playing through from the start.
    const ahead = posedShot
      ? forward().lerp(line.clone().normalize(), THREE.MathUtils.smoothstep(line.length(), 0.32, 0.62)).normalize()
      : line.length() > 0.2 ? line.normalize() : forward()
    const up = new THREE.Vector3(0, 1, 0)
    const upright = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, ahead), up, ahead))
    const raised = THREE.MathUtils.smoothstep((grip.y - hips.y) / Math.max(0.05, chest.y - hips.y), 0.15, 0.75)
    // Stood upright while the string is drawn, and once it is loosed held as it lay in the hand at the loosing, so it
    // goes where the hand goes, as a gripped bow does. Kept upright as the hand swung on, it slid out of the fingers and
    // they held air. Eased back to lie as the fingers first closed round it, it swung across the face.
    const parent = bow.group.parent
    if (!parent) return
    if (posedShot || t < loosed || !aimed) {
      const hung = parent.getWorldQuaternion(new THREE.Quaternion()).multiply(string.seated)
      bow.group.quaternion.copy(parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(hung.slerp(upright, raised)))
      if (t < loosed && raised > 0.9) aimed = bow.group.quaternion.clone()
    } else bow.group.quaternion.copy(aimed)
    bow.group.updateWorldMatrix(false, true)
    // The string goes back with the drawing hand once the hand is behind it, and flies straight when the clip looses.
    const to = bow.group.worldToLocal(pull.clone())
    const exit = posedShot ? THREE.MathUtils.clamp((t - loosed) / 0.065, 0, 1) : 0
    const behind = (drawn || (posedShot && exit < 1)) && raised > 0.9 && to.z < -0.17
    string.update(behind ? to : null, 1 - exit)
  }

  // The string let down from the fingers that hooked it, `share` of the way still up, and its arrow away with it.
  const STRUNG = new THREE.Vector3(0, 0, -0.1)
  const slack = (bow: Weapon, share: number) => {
    const string = strings.get(bow)
    const [index, middle] = [at("RightHandIndex2"), at("RightHandMiddle2")]
    if (!string) return
    root.updateWorldMatrix(true, true)
    const to = share > 0 && index && middle ? bow.group.worldToLocal(index.lerp(middle, 0.5)) : null
    string.update(to && to.z < -0.17 ? STRUNG.clone().lerp(to, share) : null, 1)
  }

  // The pouch swung on its cords as the fist moves: it falls, keeps going the way it was going less what the air takes,
  // and is held to the cords' length from the fist, which can pull it but not push it. Stepped by the clock and not
  // the clip, so it swings on as the figure stands ready, and in small steps, as a cast whips it round fast.
  const whirl = (weapon: Weapon, loaded: boolean) => {
    const p = pouches.get(weapon)
    if (!p) return
    weapon.group.updateWorldMatrix(true, false)
    const fist = weapon.group.getWorldPosition(new THREE.Vector3())
    const now = performance.now() / 1000
    const dt = now - p.clock
    p.clock = now
    if (!p.at || dt > 0.25) {
      p.at = fist.clone().add(new THREE.Vector3(0, -CORDS, 0))
      p.was.copy(p.at)
      p.hand.copy(fist)
    }
    const steps = Math.max(1, Math.ceil(Math.min(dt, 0.1) / (1 / 240)))
    const h = Math.min(dt, 0.1) / steps
    const from = p.hand.clone()
    const going = new THREE.Vector3()
    for (let i = 1; i <= steps; i++) {
      const hold = from.clone().lerp(fist, i / steps)
      going.subVectors(p.at, p.was).multiplyScalar(Math.max(0, 1 - DRAG * h))
      p.was.copy(p.at)
      p.at.add(going).addScaledVector(FALL, h * h)
      const out = p.at.clone().sub(hold)
      if (out.length() > CORDS) p.at.copy(hold).addScaledVector(out.normalize(), CORDS)
    }
    p.hand.copy(fist)
    p.lay(weapon.group.worldToLocal(p.at.clone()), loaded)
  }

  // The motion owns the hand pose. The sheet owns what is fitted to it.
  const sword = weapons.get("sword")?.group
  const shieldSocket = new THREE.Group()
  if (hands.L) {
    const h = hands.L
    const outward = h.palm.clone().negate()
    shieldSocket.position.copy(h.knuckle).addScaledVector(outward, 0.11).addScaledVector(h.along, -0.14)
    shieldSocket.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), outward)
    h.wrist.attach(shieldSocket)
  }
  let replacement: THREE.Object3D | undefined
  // Its own weapons (adopt), which stay in their socket, seen or not.
  const adopted = new Map<WeaponId, THREE.Object3D>()
  const own = new Set<THREE.Object3D>()
  let shield: THREE.Group | undefined
  const support = grasp(root, "L", 0.015)
  if (support) support.seat.name = "support:grip"
  // The rig's snapshot covers the limbs. Preserve the little joints too on clips
  // with no finger tracks, or the empty hand keeps the last weapon's curl.
  const fingers = [hands.L, hands.R].flatMap(h => h?.joints.map(j => ({ bone: j.bone, saved: new THREE.Quaternion() })) ?? [])
  let savedGrip = false
  const saveGrip = () => {
    if (savedGrip) return
    for (const { bone, saved } of fingers) saved.copy(bone.quaternion)
    savedGrip = true
  }
  // Fingers closed by `pose`, `weight` of the way from where they are.
  const ease = (h: Hand, weight: number, pose: () => void) => {
    const was = h.joints.map((j) => j.bone.quaternion.clone())
    pose()
    for (const [i, j] of h.joints.entries()) j.bone.quaternion.copy(was[i].slerp(j.bone.quaternion, weight))
  }
  // Whether `present` has both hands on a haft already this frame.
  let hafted = false
  const originalScale = sword?.scale.clone()
  const bowScale = bow?.group.scale.clone()
  let equipped: WeaponId | undefined
  let enchant: THREE.Group | undefined
  let effects: Record<string, string> | undefined
  let enchantKey = "", shieldKey = ""
  let wearingShield = false
  let brace = 0
  let shown: Weapon | null = null
  const select = (item?: WeaponId) => {
    if (item !== equipped && sword) {
      if (replacement && !own.has(replacement)) disposeWeaponGroup(replacement)
      replacement = item ? (adopted.get(item) ?? gripModel(item)) : undefined
      if (originalScale) {
        sword.scale.copy(originalScale)
        if (item === "shortsword" && !replacement) sword.scale.y *= SHORT
      }
      if (bow && bowScale) {
        bow.group.scale.copy(bowScale)
        if (item === "shortbow") bow.group.scale.y *= 0.74
      }
      sword.userData.replaced = !!replacement
      if (replacement && !own.has(replacement)) sword.add(replacement)
      for (const child of sword.children) child.visible = replacement ? child === replacement : !own.has(child)
      equipped = item
    }
    const id = item && effects?.[item]
    const key = id ? item + "/" + id : ""
    if (key !== enchantKey) {
      if (enchant) disposeWeaponGroup(enchant)
      enchantKey = key
      enchant = id && item ? enchantment(item, id) : undefined
      if (enchant && item) {
        weapons.get(socketOf(item))?.group.add(enchant)
      }
    }
  }
  const equip: NonNullable<Armed["equip"]> = gear => {
    effects = gear.enchanted
    // An NPC has its weapons by it from the first, drawn or not. Its model is fetched as it is drawn (present).
    if (!gear.fromBlock) select(gear.weapons ? gear.weapons.find(isWeapon) : swingWeapon)
    hasBow = !gear.weapons || gear.weapons.some(id => id === "longbow" || id === "shortbow")
    if (socket && bow && shown !== bow) bow.group.visible = hasBow
    wearingShield = !!gear.shield
    const style = gear.shieldStyle ?? "round"
    const key = style + "/" + !!effects?.shield
    if (wearingShield && shieldKey !== key && hands.L) {
      if (shield) disposeWeaponGroup(shield)
      shieldKey = key
      shield = style === "wood" ? woodShield() : style === "round" && !effects?.shield ? roundShield() : heraldicShield(style, !!effects?.shield)
      shieldSocket.add(shield)
    }
    if (shield) shield.visible = wearingShield && shown !== bow
  }
  equip({})
  const place = (id: WeaponId) => (socketOf(id) === "bow" || id === "sling" ? null : (weapons.get(socketOf(id))?.group ?? null))
  return {
    weapons,
    equip,
    socket: place,
    adopt(id, model) {
      const into = place(id)
      if (!into) return
      own.add(model)
      into.add(model)
      if (into === sword) {
        // Its scale is the longsword's, whichever it is asked for next.
        adopted.set(id, model)
        model.visible = false
        if (equipped === id) {
          equipped = undefined
          select(id)
        }
      } else for (const child of into.children) child.visible = child === model
    },
    present(frame) {
      const { id, clip, time, land, weight } = frame
      const archery = WEAPONS[id] === "bow"
      const key = socketOf(id)
      const w = weapons.get(key)
      const h = hands[archery ? "L" : "R"]
      if (!w || !h) return
      select(id)
      if (shield) shield.visible = wearingShield && !twoHanded(id)
      previous = rig.snapshot()
      saveGrip()
      w.group.visible = clip !== "Throw" || time < land
      if (archery) {
        if (!posedShot) grip(h, grips.get(key)!)
        const idle = !land
        const low = idle ? 1 : 1 - THREE.MathUtils.smoothstep(time, BOW_NOCK_TIME, 1)
        shoot(w, idle ? BOW_NOCK_TIME : time, LOOSED, weight, undefined, low)
        return
      }
      // A figure's own clip has its arms wherever it has one. Otherwise they are posed for the weapon.
      const arms = frame.posed ? frame : { ...frame, clip: "Ready", time: 0, land: 0, weight: frame.rest }
      hafted = poseWeapon(rig, w.group, support?.seat, arms)
      if (hafted) support?.close(arms.weight)
      moveParts(w.group, frame, root.getWorldQuaternion(new THREE.Quaternion()), root.getWorldPosition(new THREE.Vector3()).y)
      if (w.group.visible) grip(h, grips.get(key)!)
      else close(h, GRIP, 0.18)
      if (key === "sling") whirl(w, !land || time < land)
    },
    stride({ held, weight, shield: guard }) {
      const id = !held ? undefined : isWeapon(held) ? held : ((w) => (w === "sword" ? (equipped ?? "longsword") : w === "bow" ? "longbow" : w))(holds(held)?.what)
      const archery = !!id && WEAPONS[id] === "bow"
      const w = id && weapons.get(socketOf(id))
      if (!shield?.visible) guard = 0
      if (!(w && weight > 0) && guard <= 0) return
      previous ??= rig.snapshot()
      saveGrip()
      if (guard > 0) {
        brace = Math.max(brace, guard * 0.4)
        poseShield(rig, guard)
      }
      if (!w || !id || weight <= 0) return
      if (archery) {
        const [bowHand, drawHand] = [hands.L, hands.R]
        if (!bowHand || !drawHand) return
        poseBow(rig, bowSeat, weight)
        if (w !== shown) return
        const seated = strings.get(w)?.seated
        if (seated) w.group.quaternion.slerp(seated, weight)
        ease(bowHand, weight, () => grip(bowHand, grips.get("bow")!))
        ease(drawHand, weight, () => close(drawHand, GRIP, 0.3))
        slack(w, 1 - THREE.MathUtils.smoothstep(weight, 0, 0.4))
      } else if (!hafted) {
        if (poseCarry(rig, w.group, support?.seat, id, weight, wearingShield)) support?.close(weight)
      }
    },
    // Low, a figure tips its head back into the string of the bow on its back. The bow turns aside, flat to the back,
    // by just as much as the skull needs, and lies as its socket has it the rest of the time.
    clearHead() {
      if (!socket || !bow || !string || bow.group.parent !== socket || !bow.group.visible) return
      const [head, skull] = [bones.get("Head"), at("Head")]
      if (!head || !skull) return
      const size = bow.group.getWorldScale(new THREE.Vector3()).z
      skull.addScaledVector(new THREE.Vector3(0, 1, 0).transformDirection(head.matrixWorld), SKULL.up * size).sub(socket.getWorldPosition(new THREE.Vector3()))
      const { x, y, z } = skull.applyQuaternion(socket.getWorldQuaternion(new THREE.Quaternion()).invert())
      const room = SKULL.room * size
      let turn = 0
      if (Math.abs(x) < room) {
        // The string runs along y. The skull has to be this far past it across the back.
        const past = -string.behind * size - Math.sqrt(room * room - x * x)
        const far = Math.hypot(y, z)
        if (y > 0 && z > past && far > -past) turn = Math.acos(past / far) - Math.atan2(y, z)
      }
      bow.group.rotation.set(THREE.MathUtils.clamp(turn, 0, SKULL.most), 0, 0)
    },
    hideShield() { if (shield) shield.visible = false },
    alignShield() {
      if (!shield?.visible || !hands.L) return
      // The forearm supports the shield even when the hand rolls palm up.
      const q = root.getWorldQuaternion(new THREE.Quaternion())
      const normal = new THREE.Vector3(0.8 * (1 - brace), 0, 0.6 + 0.4 * brace).normalize().applyQuaternion(q)
      const arm = hands.L.wrist.parent!
      const center = hands.L.wrist.getWorldPosition(new THREE.Vector3()).lerp(arm.getWorldPosition(new THREE.Vector3()), 0.42)
      // Keep the entire fist behind the face, even with the wrist bent forward.
      const tip = support?.seat.getWorldPosition(new THREE.Vector3()) ?? hands.L.wrist.getWorldPosition(new THREE.Vector3())
      const clearance = Math.max(0.13, tip.sub(center).dot(normal) + 0.085)
      shieldSocket.position.copy(hands.L.wrist.worldToLocal(center.addScaledVector(normal, clearance)))
      shieldSocket.quaternion.copy(hands.L.wrist.getWorldQuaternion(q).invert())
        .multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal))
    },
    show: (clip) => {
      const need = clip ? holds(clip) : undefined
      shown = need ? (weapons.get(need.what) ?? null) : null
      // Clear any cached full-draw bow orientation so subsequent rests or shots recompute cleanly.
      aimed = null
      for (const w of weapons.values()) w.group.visible = w === shown
      carryBow(shown === bow)
      if (shield) shield.visible = wearingShield && shown !== bow
      // A sling put away hangs straight when it is next taken up.
      for (const [w, p] of pouches) if (w !== shown) p.at = null
      return shown
    },
    before: () => {
      brace = 0
      if (previous) rig.restore(previous)
      if (savedGrip) for (const { bone, saved } of fingers) bone.quaternion.copy(saved)
      savedGrip = hafted = false
      previous = undefined
    },
    after: (clip, t, weight, pose, fromBowIdle) => {
      const ready = clip === "Bow Idle"
      const archery = ready || clip === "Shoot"
      const guard = clip === "Block" && shield?.visible && rig.limbs.get("armL")
      if (archery || pose || guard) previous = rig.snapshot()
      if (pose && !archery) rig.restore(pose)
      // The authored parry sweeps the free arm back. Bring the shield across the
      // chest and leave the sword arm on its authored track.
      if (guard) {
        brace = weight
        const facing = root.getWorldQuaternion(new THREE.Quaternion())
        const shoulder = guard.upper.getWorldPosition(new THREE.Vector3())
        const offset = (x: number, y: number, z: number) =>
          new THREE.Vector3(x, y, z).multiplyScalar(guard.length()).applyQuaternion(facing).add(shoulder)
        guard.reach(offset(-0.34, -0.22, 0.77), offset(0.55, -1, 0.12), weight)
      }
      const need = holds(clip)
      const weapon = need ? weapons.get(need.what) : null
      const h = need ? hands[need.hand] : null
      if (!weapon || !h || weapon !== shown) return
      saveGrip()
      if (!posedShot || !archery) grip(h, grips.get(weapon.what) ?? new Map())
      if (weapon.what === "bow") {
        const low = ready ? 1 : fromBowIdle ? 1 - THREE.MathUtils.smoothstep(t, BOW_NOCK_TIME, 1) : 0
        shoot(weapon, ready ? BOW_NOCK_TIME : t, LOOSED, weight, pose, low)
      }
      if (weapon.what === "sling") whirl(weapon, t < (SLUNG[clip] ?? Number.POSITIVE_INFINITY))
      // Thrown, it is gone from the hand.
      weapon.group.visible = t < (THROWN[clip] ?? Number.POSITIVE_INFINITY)
    },
    // Closed on as it hangs, the bow loosed and its string straight, the other hand easy.
    rest: (clip) => {
      const need = holds(clip)
      const weapon = need ? weapons.get(need.what) : null
      const h = need ? hands[need.hand] : null
      if (!weapon || !h || weapon !== shown) return
      saveGrip()
      grip(h, grips.get(weapon.what) ?? new Map())
      // A bow kept ready stays shown from the shot into the stance, so show() never clears the shot's aim. Clear it here.
      if (weapon.what === "bow") {
        aimed = null
        shoot(weapon, Number.POSITIVE_INFINITY, 0)
      }
      // Kept ready, a stone is in the pouch.
      if (weapon.what === "sling") whirl(weapon, true)
    },
    dispose: () => {
      support?.seat.removeFromParent()
      bowSeat.removeFromParent()
      shieldSocket.removeFromParent()
      if (replacement && !own.has(replacement)) disposeWeaponGroup(replacement)
      if (shield) disposeWeaponGroup(shield)
      for (const w of weapons.values()) w.dispose()
    },
  }
}

// A hand to hold something handed over in (models.ts, hold): a seat across the palm under the knuckles, carried by
// the wrist, where a tube `thick` metres round lies with its length across the hand, as a sword's grip does, and the
// fingers closed round it by `close`, over whatever the clip left them at, by a share. `open` puts them back as they
// were modelled, for a hand whose clip does not move its fingers. Call with the figure at rest.
export interface Grasp {
  seat: THREE.Object3D
  close: (share: number) => void
  open: () => void
}
export function grasp(root: THREE.Object3D, side: "L" | "R", thick: number): Grasp | null {
  root.updateWorldMatrix(true, true)
  const h = hand(skeleton(root), side)
  if (!h) return null
  const seat = new THREE.Group()
  seat.name = `grasp${side}`
  const y = h.across.clone()
  const z = h.palm.clone()
  const x = new THREE.Vector3().crossVectors(y, z).normalize()
  z.crossVectors(x, y).normalize()
  seat.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
  seat.position.copy(h.knuckle).addScaledVector(h.along, -0.012).addScaledVector(h.palm, thick + 0.016)
  const turns = round(h, seat.position, thick)
  h.wrist.attach(seat)
  const clip = h.joints.map(() => new THREE.Quaternion())
  return {
    seat,
    close: (share) => {
      if (share <= 0) return
      h.joints.forEach((j, i) => clip[i].copy(j.bone.quaternion))
      grip(h, turns)
      h.joints.forEach((j, i) => j.bone.quaternion.copy(clip[i].slerp(j.bone.quaternion, Math.min(1, share))))
    },
    open: () => {
      for (const j of h.joints) j.bone.quaternion.copy(j.rest)
    },
  }
}

const Y = new THREE.Vector3(0, 1, 0)

// The staff a figure with such hands carries, as its skeleton says (props.ts `heldBy`: pilot.ts leaves the brief's
// `holds` on it). props.ts stands a staff beside a figure rig.py rigged, and this does the same by the same measures:
// the staff is planted on the ground, the arm is bent to it over whatever the clip did with that arm, the hand is
// turned thumb uppermost with the staff across the palm under the knuckles, and the fingers are closed on it. The
// staff turns on its foot as the hand sways, so it follows every clip. `update` is called each frame after the clip
// has moved the figure. Its `weight` is how much the figure stands, 1 to 0: as it falls the arm goes back to the clip
// and the staff is let fall beside it. Its `stride` is how much the figure walks, 0 to 1: the staff is taken up off the
// ground and carried aslant at the side, its foot trailing outside the legs, and planted again as they stop. Call
// `before` ahead of the clip, to put the arm back as the clip had it.
// Call with the figure at rest, before any clip has moved it. `ground` is where its feet are, in its own space.
export function carry(root: THREE.Object3D, ground: number) {
  const held = heldBy(root)
  if (!held) return null
  root.updateWorldMatrix(true, true)
  const bones = skeleton(root)
  const s = held.hand === "L" ? "Left" : "Right"
  const h = hand(bones, held.hand)
  const [upper, fore, head] = [`${s}Arm`, `${s}ForeArm`, "Head"].map((n) => bones.get(n))
  // The bone between arm and trunk that pilot.ts hangs the shoulder on: it is kept half way to the arm, as its keys are.
  const half = bones.get(`${s}ArmHalf`)
  // The bone that rolls the forearm's skin with the hand, as its keys have it: the arm is put where it is here and
  // not by the clip, so the clip's roll is none of this arm's, and it is laid flat while the staff is carried.
  const rolled = bones.get(`${s}ForeArmRoll`)
  const flat = new THREE.Quaternion()
  if (!h || !upper || !fore || !head) return null
  // The figure's left is +x, so its right hand is at -x.
  const side = held.hand === "L" ? 1 : -1
  // Everything below is in the figure's own space: its root may be turned, moved and scaled by whoever stands it.
  const own = new THREE.Quaternion()
  const local = (o: THREE.Object3D) => root.worldToLocal(o.getWorldPosition(new THREE.Vector3()))
  const turned = (o: THREE.Object3D | null) => (o ? own.clone().invert().multiply(o.getWorldQuaternion(new THREE.Quaternion())) : new THREE.Quaternion())
  root.getWorldQuaternion(own)
  const tall = local(head).y - ground
  // Where the wrist goes: out from the shoulder and forward of it, at the height of the chest. The elbow hangs under
  // it at the side, so the forearm rises to the hand.
  const reach = new THREE.Vector3(side * 0.1, -0.085, 0.15).multiplyScalar(tall)
  // Where it goes walking, and the way the staff runs from its foot then.
  const walking = new THREE.Vector3(side * 0.09, -0.22, 0.14).multiplyScalar(tall)
  const across = side * -0.18
  const pole = new THREE.Vector3(side * 0.12, -1, -0.3).normalize()
  const wrist = h.wrist
  const atRest = turned(wrist).invert()
  // The hand as it was modelled, in its own space: along the fingers, toward the thumb, and where the staff lies in it.
  // A hand modelled closed round a rod (pilot.ts) holds the staff where the rod was and the way it ran, thumb
  // uppermost as the sheet painted it. Its fingers are left as modelled: the rigger laid their bones straight through
  // the fist, so a clip that curls them would pull it apart.
  const way = wayThrough(root)
  const runs = way?.runs.clone().transformDirection(root.matrixWorld)
  const [fingers, thumbward] = runs ? [h.along.clone().addScaledVector(runs, -h.along.dot(runs)).normalize(), runs] : [h.along, h.across]
  const [alongHand, acrossHand] = [fingers.clone().applyQuaternion(own.clone().invert()).applyQuaternion(atRest), thumbward.clone().applyQuaternion(own.clone().invert()).applyQuaternion(atRest)]
  const modelled = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(alongHand, acrossHand, alongHand.clone().cross(acrossHand)))
  const seated = way ? root.localToWorld(way.at.clone()) : h.knuckle.clone().addScaledVector(h.along, -0.012).addScaledVector(h.palm, 0.03)
  const hold = way ? null : clasp(h, seated, POLE)
  const seat = wrist.worldToLocal(seated.clone())
  const alongFore = wrist.position.clone().normalize()
  const upperRest = upper.quaternion.clone()
  const prop = staff(held.length, way ? -1 : local(upper).y + reach.y - ground, way ? way.wide * 0.97 : 0, held.what)
  prop.traverse((m) => {
    if (m instanceof THREE.Mesh) m.castShadow = m.receiveShadow = true
  })
  root.add(prop)
  // A bone turned so the next joint down lies the way wanted, by the least turn from where the clip left it.
  const aim = (bone: THREE.Object3D, child: THREE.Object3D, want: THREE.Vector3) => {
    const turn = new THREE.Quaternion().setFromUnitVectors(local(child).sub(local(bone)).normalize(), want)
    bone.quaternion.copy(
      turned(bone.parent)
        .invert()
        .multiply(turn.multiply(turned(bone)))
    )
    bone.updateWorldMatrix(false, true)
  }
  let foot: THREE.Vector3 | null = null
  // How far up the staff the hand has it, from its foot.
  let above = 0
  const stand = new THREE.Vector3(0, 1, 0)
  const lying = new THREE.Vector3(side * 0.3, 0.02, 1).normalize()
  const rig = rigFor(root)
  const posed = [upper, fore, wrist, half, rolled, ...h.joints.map((j) => j.bone)].flatMap((bone) => (bone ? [{ bone, was: new THREE.Quaternion() }] : []))
  let moved = false
  const before = () => {
    if (moved) for (const { bone, was } of posed) bone.quaternion.copy(was)
    moved = false
  }
  // The way the staff runs carried, with the hand this high: steep, but laid lower as its bearer runs low, so its foot
  // keeps off the ground.
  const aslant = (high: number) => {
    const up = THREE.MathUtils.clamp((high - ground - 0.1 * tall) / (above || 1), 0.15, 0.72)
    return new THREE.Vector3(across, up, Math.sqrt(1 - up * up - across * across))
  }
  const shaft = (stride: number, carried?: THREE.Vector3) => (carried ? stand.clone().lerp(carried, stride).normalize() : stand.clone())
  const update = (weight = 1, stride = 0) => {
    for (const { bone, was } of posed) was.copy(bone.quaternion)
    moved = true
    root.updateWorldMatrix(true, true)
    root.getWorldQuaternion(own)
    const clip = [upper.quaternion.clone(), fore.quaternion.clone(), wrist.quaternion.clone()]
    const [at, a, b] = [local(upper), local(upper).distanceTo(local(fore)), local(fore).distanceTo(local(wrist))]
    // The elbow, by the two lengths of the arm: on the side of the line from shoulder to wrist that the pole is.
    const sway = stride > 0 ? side * -strideOf(rig) : 0
    const to = reach.clone()
    if (stride > 0) to.lerp(walking.clone().add(new THREE.Vector3(0, 0, 0.02 * tall * sway)), stride)
    const d = THREE.MathUtils.clamp(to.length(), Math.abs(a - b) + 1e-3, a + b - 1e-3)
    to.normalize()
    const along = (a * a + d * d - b * b) / (2 * a * d)
    const off = pole.clone().addScaledVector(to, -pole.dot(to)).normalize()
    const elbow = at
      .clone()
      .addScaledVector(to, a * along)
      .addScaledVector(off, a * Math.sqrt(Math.max(0, 1 - along * along)))
    const level = at.clone().addScaledVector(to, d).sub(elbow).normalize()
    aim(upper, fore, elbow.clone().sub(at).normalize())
    aim(fore, wrist, level)
    // The fist grips along its knuckles, thumb uppermost, pointing as near the forearm's way as the staff allows.
    const carried = stride > 0 ? aslant(at.y + to.y * d) : undefined
    const runs = shaft(stride, carried)
    const points = level.clone().addScaledVector(runs, -level.dot(runs)).normalize()
    const gripped = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(points, runs, points.clone().cross(runs)))
    const turnHand = turned(fore).invert().multiply(gripped).multiply(modelled.clone().invert())
    // What of that turn is a roll about the forearm is mostly the forearm's to make, and the rest is the wrist's
    // (props.ts says why it is read off the turn itself).
    const about = turnHand.x * alongFore.x + turnHand.y * alongFore.y + turnHand.z * alongFore.z
    const roll = new THREE.Quaternion(alongFore.x * about, alongFore.y * about, alongFore.z * about, turnHand.w)
    if (roll.lengthSq() > 1e-8) {
      roll.normalize()
      if (roll.w < 0) roll.set(-roll.x, -roll.y, -roll.z, -roll.w)
      const above = new THREE.Quaternion().slerp(roll, 0.6)
      fore.quaternion.multiply(above)
      turnHand.premultiply(above.clone().invert())
    }
    wrist.quaternion.copy(turnHand)
    if (weight < 1) {
      upper.quaternion.copy(clip[0].slerp(upper.quaternion, weight))
      fore.quaternion.copy(clip[1].slerp(fore.quaternion, weight))
      wrist.quaternion.copy(clip[2].slerp(wrist.quaternion, weight))
    }
    half?.quaternion.copy(upperRest).slerp(upper.quaternion, 0.5)
    rolled?.quaternion.slerp(flat, weight)
    if (hold) hold(weight)
    else close(h, GRIP, 0)
    upper.parent?.updateWorldMatrix(false, true)
    follow(weight, stride, carried)
  }
  const follow = (weight: number, stride = 0, carried?: THREE.Vector3) => {
    const grip = root.worldToLocal(wrist.localToWorld(seat.clone()))
    // Planted where it first stood, a hand's width farther from the feet than the hand is: it leans in a little.
    foot ??= new THREE.Vector3(grip.x + side * 0.03, ground, grip.z + 0.05)
    stand.copy(grip).sub(foot)
    const up = stand.length()
    above ||= up
    stand.divideScalar(up)
    let runs = shaft(stride, carried)
    // Carried, its foot goes where the hand has it, the same way up the staff as when it was planted.
    const at = carried ? grip.addScaledVector(runs, -THREE.MathUtils.lerp(up, above, stride)) : foot.clone()
    // Let fall, it lies on the ground and not half in it.
    if (weight < 1) {
      at.lerp(foot, 1 - weight).y += (1 - weight) * 0.03
      runs = runs.lerp(lying, 1 - weight).normalize()
    }
    prop.position.copy(at)
    prop.quaternion.setFromUnitVectors(Y, runs)
  }
  // Twice, so the fist has turned to the staff it stands on.
  update()
  update()
  return {
    prop,
    before,
    update,
    follow,
    dispose: () => {
      prop.removeFromParent()
      prop.traverse((m) => {
        if (!(m instanceof THREE.Mesh)) return
        const made = m.material as THREE.MeshStandardMaterial
        m.geometry.dispose()
        for (const x of [made.map, made.bumpMap, made.normalMap, made.roughnessMap]) x?.dispose()
        made.dispose()
      })
    },
  }
}
