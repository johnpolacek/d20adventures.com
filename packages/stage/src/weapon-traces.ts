import * as THREE from "three"
import type { EffectEnd, Shot } from "./effects"
import { Strokes } from "./spell-traces"
import type { MoveKind } from "./figures/uses"

export type WeaponStyle = MoveKind | "claw" | "block" | "blunt"

// Sweep two waves from the point facing the attacker around the ellipsoid in lasting-magic.ts.
// Separate fronts keep the ripple visible when the camera sees the ward edge-on.
export function wardRipple(from: EffectEnd, to: EffectEnd) {
  const height = (to.height ?? 1.85) / 1.85
  const yaw = Math.atan2(to.at.x - from.at.x, to.at.z - from.at.z)
  const center = to.at.clone().setY(to.floor === undefined ? to.at.y : to.floor + height)
  const waves = ["#69efff", "#ac83ff"].map((ink, i) => {
    const lines = new Strokes()
    const color = new THREE.Color(ink)
    for (let arc = 0; arc < 6; arc++) {
      lines.line(Array.from({ length: 13 }, (_, j) => {
        const a = (arc + j / 12 + i / 2) * Math.PI / 3
        return [Math.cos(a), Math.sin(a), 0]
      }), color, i ? 0.062 : 0.095)
    }
    const mesh = lines.mesh()
    mesh.name = i ? "ward:echo" : "ward:ripple"
    mesh.rotation.y = yaw
    mesh.material.uniforms.age.value = 1.1
    return mesh
  })
  function update(t: number) {
    waves.forEach((mesh, i) => {
      const u = (t - i * 0.18) / 0.82
      mesh.visible = u >= 0 && u < 1
      if (!mesh.visible) return
      const angle = 0.11 + 1.74 * u
      const radius = Math.sin(angle)
      mesh.position.lerpVectors(center, to.intercept ?? to.at, Math.cos(angle))
      mesh.scale.set(0.84 * height * radius, 1.14 * height * radius, 1)
      mesh.material.uniforms.power.value = (i ? 1.1 : 1.65) * (1 - u * u)
    })
  }
  return { waves, update }
}

// Streaks live in attack space. Local +Z points along the swing into the mark.
export function weaponTrace(style: WeaponStyle, from: EffectEnd, to: EffectEnd, shot?: Shot) {
  const lines = new Strokes()
  const steel = new THREE.Color("#b4e3ff")
  const gold = new THREE.Color("#ffc064")
  const hot = new THREE.Color("#fff1cf")
  const flying = style === "ranged" || style === "throw"
  const heavy = style === "heavy" || style === "blunt" || style === "staff"
  const block = style === "block"
  type P = [number, number, number]
  const draw = (fn: (u: number) => P, width: number, color: THREE.Color, delay = 0) =>
    lines.line(Array.from({ length: 19 }, (_, i) => fn(i / 18)), color, width, delay)
  if (flying) {
    const n = shot === "knife" ? 2 : 1
    for (let i = 0; i < n; i++) draw(u => [i * 0.055 * Math.sin(9 * u), 0, -u * (shot === "stone" ? 0.51 : 1.18)], 0.05 + i * 0.02, shot === "knife" ? steel : hot)
  } else if (block) {
    // A short scrape and two fans of hot filings kicked back toward the attacker.
    draw(u => [0.34 * (u - 0.5), 0.48 * (0.5 - u), 0], 0.1, steel)
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        const reach = 0.42 + (i * 7 % 5) * 0.11
        draw(u => [side * u * reach, u * (i * 0.21 - 0.36) - u * u * 0.21, -u * (0.17 + i * 0.06)],
          i % 3 ? 0.034 : 0.05, i % 3 ? gold : hot, i * 0.04)
      }
    }
  } else if (heavy) {
    for (let i = 0; i < 3; i++) draw(u => [(i - 1) * 0.105, 1.25 * (1 - u), -0.8 * (1 - u) ** 2], 0.08, i === 1 ? hot : gold)
    for (let i = 0; i < 9; i++) draw(u => [u * Math.sin(i * 2.4), u * Math.cos(i * 2.4) - u * u * 0.45, -u * 0.4], 0.05, gold, 0.64)
  } else if (style === "stab") {
    for (const d of [-1, 1]) draw(u => [d * 0.085 * (1 - u), -0.15 * (1 - u), -1.38 * (1 - u)], 0.075, steel)
    for (let i = 0; i < 4; i++) draw(u => [u * 0.34 * Math.sin(i * 1.57), u * 0.34 * Math.cos(i * 1.57), -0.08], 0.05, hot, 0.55)
  } else {
    const claw = style === "claw"
    for (let i = 0; i < (claw ? 3 : 2); i++) draw(u => [1.5 * (u - 0.5), 0.62 - u * 1.1 + i * (claw ? 0.16 : 0.08), -0.12 - 2 * (u - 0.5) ** 2], claw ? 0.08 : 0.065, claw ? gold : steel, 0.07 * i)
  }
  const mesh = lines.mesh()
  mesh.name = "weapon:" + style
  mesh.position.copy(to.intercept ?? to.at)
  mesh.rotation.y = Math.atan2(to.at.x - from.at.x, to.at.z - from.at.z)
  function update(t: number) {
    const uniforms = mesh.material.uniforms
    uniforms.age.value = block ? 0.32 + 4 * t : flying ? 1.1 + t : 3.2 * t
    uniforms.power.value = (flying ? 0.87 : 1.6) * Math.min(1, (1 - t) * 2)
  }
  return { mesh, update }
}
