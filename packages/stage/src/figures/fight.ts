// A rigged figure armed for its moves (clips.ts): the weapons each move puts in its hands (weapons.ts), shown while it
// plays, and its arms put where the move needs them once the clip has turned its bones. A clip turns each bone on its
// own, and that neither holds a bow up nor brings a hand to the jaw, so Shoot and Swing are finished here, by the two
// lengths of the arm (reachArm). The game's figures (models.ts) and the asset library's page both use it, so the page
// shows what the game plays.

import type { Outfit } from "./outfit"
import * as THREE from "three"
import { rigFor, type ClipPose, type Pose } from "./ik"
import { poseShot, shotPhase, type ShotTargets } from "./shot"
import { DRAW, IN_HAND, swinging } from "./clips"
import { bowAim, heldBow, pointAlong, reachArm, standUpright, turnHandTo, type Weapon, weaponIn } from "./weapons"

export interface HandGear extends Outfit {
  weapons?: readonly string[]
  shield?: boolean
  // Read from an NPC's stat block and not a sheet, so a staff it was modelled with stays its own.
  fromBlock?: boolean
}
export interface Armed {
  present?: (frame: import("./weapon-poses").WeaponFrame) => void
  equip?: (gear: HandGear) => void
  hideShield?: () => void
  alignShield?: () => void
  /** Turns a bow on the back aside of a head tipped into it. Last of all, once the head is where it will be. */
  clearHead?: () => void
  weapons: Map<string, Weapon>
  // The weapon a move needs, or none: shows it, and hides any other that is not held through a hand.
  show: (clip: string | null) => Weapon | null
  // Called each frame after the clip has moved the figure: `t` is seconds into the move and `weight` how much of it
  // plays, 0 to 1.
  after: (clip: string, t: number, weight: number, pose?: Pose | ClipPose, fromBowIdle?: boolean) => void
  // Three's mixer skips unchanged tracks. Undo the previous procedural pass before sampling.
  before: () => void
  // Called each frame after the clip, while the weapon a move needs is kept in hand between moves, as an arrow nocked:
  // the hand closed on it as it hangs.
  rest: (clip: string) => void
  dispose: () => void
}

// Call with the figure at rest, before any clip has moved it. `height` is its own, as modelled. `moves` are the clips
// whose weapons it needs. A bow held through a hand made round a rod is carried at all times.
export function arm(root: THREE.Object3D, moves: string[], height: number, targets?: Partial<ShotTargets>): Armed {
  const rig = rigFor(root)
  let previous: Pose | undefined
  const weapons = new Map<string, Weapon>()
  const kept = heldBow(root)
  const keptBow = kept ? weaponIn(root, "bow", kept.hand, kept) : null
  if (keptBow) weapons.set("bow", keptBow)
  for (const clip of moves) {
    const need = IN_HAND[clip]
    if (!need || weapons.has(need.what)) continue
    const made = weaponIn(root, need.what, need.hand)
    if (made) weapons.set(need.what, made)
  }
  const size = height / 1.8
  const at = (name: string) => {
    const o = root.getObjectByName(name)
    return o ? root.worldToLocal(o.getWorldPosition(new THREE.Vector3())) : null
  }
  const ahead = () => new THREE.Vector3(0, 0, 1).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion()))

  const shoot = (t: number, v: number, pose?: Pose | ClipPose) => {
    const bow = weapons.get("bow")
    const phase = shotPhase(t)
    const side = bow?.hand ?? "L"
    poseShot(rig, side, phase, v, undefined, targets)
    if (!bow) return
    if (bow.held) {
      const loose = bow.group.getWorldQuaternion(new THREE.Quaternion())
      turnHandTo(bow, loose.clone().slerp(bowAim(loose, ahead()), phase.raise * v))
      const arm = rig.limbs.get("arm" + side)
      if (arm) arm.write(arm.read())
    }
    if (pose) rig.restore(pose)
    if (!bow.held) standUpright(bow, ahead())
    bow.draw(t < DRAW[0] || t >= DRAW[2] ? 0 : 1)
  }

  // A cut: the sword hand from over and behind the right shoulder, the blade laid back, down through in front of the
  // chest and across, the blade come over and pointing ahead and down.
  const swing = (t: number, v: number) => {
    const sword = weapons.get("sword") ?? null
    const { wound, through, arm: share } = swinging(t)
    root.updateWorldMatrix(true, true)
    const s = at("upperarmR")
    if (!s) return
    // The figure's own +z is ahead, +x its left.
    const back = new THREE.Vector3(0.02, 0.32, -0.16).multiplyScalar(size)
    const forth = new THREE.Vector3(0.24, -0.08, 0.5).multiplyScalar(size)
    reachArm(root, "R", s.clone().add(back.lerp(forth, through)), new THREE.Vector3(-1, -0.4, -0.2), share * v)
    // Before the wind-up has the blade, it rises from where the hand had it.
    if (sword && wound + through > 0.05) {
      const laid = new THREE.Vector3(-0.15, -0.35, -1).lerp(new THREE.Vector3(0.15, -0.4, 1), through).normalize()
      pointAlong(sword, laid.applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion())))
    }
  }

  return {
    weapons,
    show: (clip) => {
      const need = clip ? IN_HAND[clip] : undefined
      const weapon = need ? (weapons.get(need.what) ?? null) : null
      for (const w of weapons.values()) w.group.visible = w.held || w === weapon
      if (weapon?.what === "bow") weapon.draw(0)
      return weapon
    },
    before: () => {
      if (previous) rig.restore(previous)
      previous = undefined
    },
    after: (clip, t, weight, pose) => {
      if (weight <= 0) return
      if (clip === "Shoot" || clip === "Swing" || pose) previous = rig.snapshot()
      if (clip === "Shoot") shoot(t, weight, pose)
      else {
        if (clip === "Swing") swing(t, weight)
        if (pose) rig.restore(pose)
      }
    },
    // Seated in the hand at rest, it hangs as the arm does.
    rest: () => {},
    dispose: () => {
      for (const w of weapons.values()) w.dispose()
    },
  }
}
