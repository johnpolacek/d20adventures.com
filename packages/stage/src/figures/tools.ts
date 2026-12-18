import * as T from "three"
import { brass, edge, hide, ink, iron, ivory, parts, sigil, type Point, v } from "./gear-parts"
import { rigFor, type Pose } from "./ik"
import type { Grasp } from "./hold"
import { disposePropObject } from "../hand-props"

export const implementsById = {
  potion: ["Healing potion", "Drink"], book: ["Spellbook", "Read"], scroll: ["Scroll", "Unroll"],
  "holy-symbol": ["Holy symbol", "Invoke"], "thieves-tools": ["Thieves’ tools", "Pick lock"],
  rope: ["Rope", "Pay out"], lute: ["Lute", "Strum"], flute: ["Flute", "Play"],
  orb: ["Crystal orb", "Channel"], wand: ["Wand", "Cast"],
} as const
export type Implement = keyof typeof implementsById
export const isImplement = (key: string): key is Implement => Object.hasOwn(implementsById, key)
export const useTime = 2.6

// Model at hand scale, with the first grip at the origin. The open book faces its reader.
export function implementModel(kind: Implement) {
  const p = parts("tool:" + kind)
  const glow = "+#7ad9ff"
  if (kind === "potion") {
    const profile = [[0.001, -0.089], [0.034, -0.088], [0.046, -0.067], [0.046, -0.033], [0.018, 0.002], [0.017, 0.045], [0.022, 0.05], [0.021, 0.06]]
    p.add(new T.LatheGeometry(profile.map(([x, y]) => new T.Vector2(x, y)), 20), "#ad1532", [0, 0, 0])
    p.rod(0.023, 0.011, [0, 0.047, 0], brass)
    p.rod(0.047, 0.009, [0, -0.066, 0], brass)
    sigil(p, [0, -0.041, 0.047], 0.019, ivory)
  } else if (kind === "book") {
    for (const s of [-1, 1]) {
      const x = 0.14 + s * 0.071
      p.box([0.143, 0.196, 0.015], [x, 0.035, 0.015], "#5b2520")
      p.box([0.133, 0.18, 0.023], [x, 0.035, -0.003], ivory)
      for (const y of [-0.046, 0.116]) p.box([0.023, 0.027, 0.037], [x + s * 0.058, y, 0.005], brass)
      for (let i = 0; i < 11; i++) p.box([0.082 + (i % 3) * 0.009, 0.002, 0.001], [x, -0.028 + 0.011 * i, -0.016], ink, 0)
      sigil(p, [x, 0.03, 0.026], 0.04, brass)
    }
    p.rod(0.016, 0.206, [0.14, 0.035, 0.009], edge)
  } else if (kind === "scroll") {
    p.box([0.28, 0.217, 0.002], [0.14, 0.02, 0], ivory, 0)
    for (const x of [0, 0.28]) {
      p.rod(0.019, 0.225, [x, 0.02, 0], "#d6b885")
      for (const y of [-0.102, 0.142]) p.rod(0.023, 0.023, [x, y, 0], brass)
    }
    for (let i = 0; i < 10; i++) p.box([0.17 - (i % 4) * 0.01, 0.003, 0.002], [0.14, i * 0.012 - 0.025, -0.002], hide, 0)
    p.ring(0.029, 0.003, [0.14, 0.024, 0.003], hide)
    sigil(p, [0.14, 0.024, 0.003], 0.025, hide)
  } else if (kind === "holy-symbol") {
    p.rod(0.012, 0.15, [0, 0.024, 0], brass)
    p.ring(0.057, 0.007, [0, 0.139, 0], brass)
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4
      p.rod(0.008, 0.046, [0.06 * Math.sin(a), 0.139 + 0.06 * Math.cos(a), 0], brass, -a, 0.001)
    }
    p.stone(0.032, [0, 0.139, 0], "+#ffcf64", 1.24)
  } else if (kind === "thieves-tools") {
    p.box([0.024, 0.021, 0.13], [0, 0, 0], edge)
    p.wire([[0, 0, 0.054], [0, 0, 0.168], [0, 0.012, 0.18], [0, 0.004, 0.188]], 0.004, iron)
    for (const z of [-0.041, 0.048]) p.box([0.027, 0.024, 0.009], [0, 0, z], brass)
    p.ring(0.026, 0.003, [0, -0.02, -0.057], brass)
    for (const s of [-1, 1]) p.rod(0.005, 0.106, [s * 0.016, -0.087, -0.055], iron, s * 0.3)
  } else if (kind === "rope") {
    for (let i = 0; i < 6; i++) p.ring(0.074, 0.008, [0.073, -0.061, i * 0.013 - 0.032], "#b58b51", 1.62)
    for (let i = 0; i < 4; i++) p.rod(0.009, 0.086, [0.05 + 0.013 * i, 0.052, 0], hide, 0)
    p.wire([[0.14, -0.05, 0], [0.17, -0.18, 0], [0.143, -0.3, 0], [0.19, -0.41, 0]], 0.009, "#b58b51")
  } else if (kind === "lute") {
    p.add(new T.SphereGeometry(0.14, 18, 12).scale(1.17, 0.94, 0.56), hide, [0, 0, -0.072])
    p.add(new T.CylinderGeometry(0.13, 0.13, 0.012, 28).scale(1.21, 1, 1), "#bd8043", [0, 0, -0.02], [Math.PI / 2, 0, 0])
    p.box([0.36, 0.049, 0.027], [0.275, 0, -0.031], edge)
    p.ring(0.043, 0.005, [0.038, 0, -0.009], brass)
    p.add(new T.CylinderGeometry(0.037, 0.037, 0.006).rotateX(Math.PI / 2), ink, [0.038, 0, -0.01])
    for (let i = 0; i < 5; i++) p.rod(0.0013, 0.53, [0.17, i * 0.008 - 0.016, -0.003], ivory, Math.PI / 2)
    for (let i = 0; i < 4; i++) p.rod(0.006, 0.079, [0.38 + i * 0.021, 0, -0.03], brass)
  } else if (kind === "flute") {
    p.rod(0.013, 0.39, [0.075, 0, 0], ivory, Math.PI / 2)
    for (const x of [-0.106, 0.215, 0.258]) p.rod(0.015, 0.012, [x, 0, 0], brass, Math.PI / 2)
    for (let i = 0; i < 7; i++) p.stone(0.0045, [-0.063 + i * 0.037, 0, 0.012], edge)
  } else if (kind === "orb") {
    p.add(new T.IcosahedronGeometry(0.064, 2), "+#528ec7", [0, 0.069, 0])
    p.ring(0.079, 0.004, [0, 0.069, 0], brass)
    p.rod(0.024, 0.06, [0, 0.008, 0], brass, 0, 0.053)
  } else {
    p.rod(0.014, 0.37, [0, 0.12, 0], hide, 0, 0.006)
    for (const y of [-0.043, 0.081, 0.283]) p.rod(0.015, 0.018, [0, y, 0], brass)
    p.stone(0.018, [0, 0.328, 0], glow, 2)
  }
  const group = p.finish()
  if (kind === "potion") {
    const stopper = parts("stopper")
    stopper.rod(0.019, 0.024, [0, 0.068, 0], "#94613c")
    group.add(stopper.finish())
  }
  return group
}

export function handleTool(root: T.Group, grips: Partial<Record<"L" | "R", Grasp | null>>, kind: Implement, use: boolean) {
  const rig = rigFor(root), r = rig.limbs.get("armR"), l = rig.limbs.get("armL")
  if (!r || !l || !grips.R || !grips.L) return
  const item = implementModel(kind)
  root.add(item)
  const stopper = item.getObjectByName("stopper")
  const right = grips.R, left = grips.L
  let previous: Pose | undefined
  let time = 0
  function before() {
    if (previous) {
      rig.restore(previous)
      right.open()
      left.open()
      previous = undefined
    }
  }
  return {
    kind, item, use,
    before,
    update(dt: number) {
      time += dt
      if (use && time >= useTime) return false
      previous = rig.snapshot()
      const t = use ? T.MathUtils.smoothstep(time, 0, 0.7) * (1 - T.MathUtils.smoothstep(time, 1.92, useTime)) : 0
      const wave = Math.sin(time * 14) * t
      if (stopper) stopper.visible = !use || time < 0.28
      if (kind === "potion" && use) item.visible = time < 2.45
      const at = (o: T.Object3D) => o.getWorldPosition(v())
      const center = at(r.upper).lerp(at(l.upper), 0.5)
      const rot = root.getWorldQuaternion(new T.Quaternion())
      const scale = T.MathUtils.clamp((l.length() + r.length()) / 1.15, 0.66, 1.18)
      const local = (x: number, y: number, z: number) => v(x, y, z).multiplyScalar(scale).applyQuaternion(rot)
      const read = kind === "book" || kind === "scroll"
      const play = kind === "flute" || kind === "lute"
      const face = rig.torso.get("head")
      const mouth = face ? at(face).add(local(0, 0.026, 0.115)) : center.clone().add(local(0, 0.13, 0.1))
      const raised: Record<Implement, Point> = {
        book: [-0.14, -0.048, 0.38], scroll: [-0.14, -0.055, 0.4], potion: [0, 0.05, 0.21],
        "holy-symbol": [-0.06, 0.08, 0.48], "thieves-tools": [-0.035 + wave * 0.015, -0.21, 0.44],
        rope: [-0.21, -0.15 - wave * 0.042, 0.38], lute: [-0.14, -0.23 + wave * 0.055, 0.33],
        flute: [-0.09, 0.08, 0.16], wand: [-0.18, 0.14 + wave * 0.046, 0.41], orb: [-0.055, 0.014, 0.42],
      }
      const target = center.clone().add(local(...raised[kind]))
      if (kind === "potion") target.copy(mouth).add(local(0, 0.02, 0.081))
      if (kind === "flute") target.copy(mouth).add(local(-0.09, 0, 0.015))
      const grip = center.clone().add(local(read || play ? -0.15 : -0.29, -0.32, 0.32)).lerp(target, t)
      if (rig.complete) rig.turn("head", kind === "thieves-tools" ? -9 * t : 0, (kind === "potion" ? -15 : read ? 16 : 5) * t)
      const reach = (arm: typeof r, hand: Grasp, goal: T.Vector3, side: number) => {
        const pole = center.clone().add(local(side * 0.65, -0.49, -0.12))
        arm.reach(goal, pole, 1)
        for (let i = 0; i < 3; i++) arm.reach(at(arm.end).add(goal).sub(at(hand.seat)), pole, 1)
        hand.close(1)
      }
      reach(r, right, grip, -1)
      const tilt = read ? -0.8 + 0.38 * t : kind === "potion" ? -1.92 * t : kind === "wand" ? t * (1.1 + 0.26 * wave) : 0
      item.rotation.set(tilt, 0, kind === "lute" ? 0.23 : 0)
      item.scale.setScalar(scale / root.getWorldScale(v()).y * (use && kind === "potion" ? 1 - 0.999 * T.MathUtils.smoothstep(time, 2.18, 2.45) : 1))
      item.position.copy(root.worldToLocal(at(right.seat)))
      const hold = (p: Point) => reach(l, left, item.localToWorld(v(...p)), 1)
      if (read) {
        if (kind === "scroll") item.scale.x *= 0.44 + 0.56 * t
        hold([0.28, 0, 0])
      } else if (kind === "lute") {
        item.position.y -= wave * 0.05 * item.scale.y
        hold([0.305, 0, -0.018])
      } else if (kind === "flute") hold([0.168, wave * 0.007, 0])
      else if (kind === "rope") hold([0.154, -0.07 + 0.1 * wave, 0])
      else if (kind === "thieves-tools") hold([0.045, 0.01, 0.127])
      return true
    },
    dispose() {
      before()
      disposePropObject(item)
    },
  }
}
