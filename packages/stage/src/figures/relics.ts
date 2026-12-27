import * as T from "three"
import { brass, edge, hide, ink, iron, ivory, parts, sigil } from "./gear-parts"
import type { WeaponId } from "./armory"
import type { shields } from "./outfit"

export const relics = {
  "holy-avenger": { name: "Holy Avenger", weapon: "longsword", color: "+#ffce60" },
  "vorpal-sword": { name: "Vorpal Sword", weapon: "greatsword", color: "+#be83ff" },
  "staff-of-the-magi": { name: "Staff of the Magi", weapon: "quarterstaff", color: "+#40ecff" },
  "flame-tongue": { name: "Flame Tongue", weapon: "longsword", color: "+#ff5424" },
  "frost-brand": { name: "Frost Brand", weapon: "shortsword", color: "+#6ddaff" },
} as const

export function enchantment(weapon: WeaponId, id: string) {
  const p = parts("magic:" + id)
  const color = Object.hasOwn(relics, id) ? relics[id as keyof typeof relics].color : "+#76d9ff"
  const staff = weapon === "quarterstaff"
  const bow = weapon === "longbow" || weapon === "shortbow"
  const sword = ["longsword", "shortsword", "greatsword", "scimitar", "rapier"].includes(weapon)
  const h = weapon === "greatsword" ? 0.23 : 0.11
  if (staff) {
    for (const s of [-1, 1]) p.wire([[0, 0.86, 0], [s * 0.076, 0.98, 0], [s * 0.056, 1.085, 0]], 0.009, brass)
    p.stone(0.045, [0, 1, 0], color, 1.6)
    p.ring(0.089, 0.004, [0, 1, 0], color)
  } else if (sword) {
    for (const s of [-1, 1]) {
      for (let j = 0; j < 5; j++) sigil(p, [0, h + 0.068 * j + 0.046, s * 0.012], 0.02, color)
      if (id === "holy-avenger") {
        for (let j = 0; j < 3; j++) p.box([0.145 - j * 0.03, 0.013, 0.021], [s * (0.086 - j * 0.013), h - 0.028 + j * 0.019, 0], brass, 0.005, [0, 0, s * 0.42])
      }
      if (id === "vorpal-sword") p.wire([[0, h, 0], [s * 0.17, h - 0.07, 0], [s * 0.14, h + 0.055, 0]], 0.014, ink)
      if (id === "flame-tongue" || id === "frost-brand") {
        for (let i = 0; i < 7; i++) p.stone(0.011, [s * (0.026 - 0.001 * i), h + i * 0.081, 0], color, 4)
      }
      p.stone(0.027, [0, h - 0.024, s * 0.02], color)
    }
  }
  if (weapon.endsWith("crossbow") || weapon === "blowgun" || weapon === "whip" || weapon === "dart") p.stone(0.012, [0, weapon === "hand-crossbow" ? 0.05 : 0.09, 0.02], color)
  else if (weapon !== "sling") {
    for (const y of bow ? [-0.1, 0.1] : [0.061, 0.078]) p.rod(bow ? 0.024 : 0.019, 0.009, [0, y, 0], color)
  } else p.stone(0.014, [0, -0.035, 0], color)
  return p.finish()
}

export function heraldicShield(shape: keyof typeof shields, magic: boolean) {
  const p = parts("weapon:shield")
  const kite = shape === "kite"
  if (shape === "round") {
    p.add(new T.CylinderGeometry(0.28, 0.28, 0.035, 32), iron, [0, 0, 0], [Math.PI / 2, 0, 0])
    p.ring(0.277, 0.014, [0, 0, 0.014], brass)
  } else {
    const outline = new T.Shape()
    outline.moveTo(0, kite ? -0.49 : -0.34)
    outline.quadraticCurveTo(-0.27, -0.13, -0.255, 0.235)
    if (kite) outline.quadraticCurveTo(0, 0.47, 0.255, 0.235)
    else outline.lineTo(0.255, 0.235)
    outline.quadraticCurveTo(0.27, -0.13, 0, kite ? -0.49 : -0.34)
    for (const rim of [true, false]) {
      const scale = rim ? 1 : 0.916
      p.add(new T.ExtrudeGeometry(outline, { depth: 0.02, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2 }).scale(scale, scale, 1),
        rim ? brass : kite ? "#203f53" : "#722533", [0, 0, rim ? -0.016 : -0.007])
    }
  }
  for (const s of [-1, 1]) {
    p.box([0.038, 0.25, 0.027], [s * 0.092, 0, -0.024], hide)
    p.box([0.015, 0.22, 0.015], [s * 0.086, 0.062, 0.019], brass, 0.004, [0, 0, -s * 0.95])
    p.stone(0.02, [s * 0.18, 0.17, 0.022], ivory)
  }
  p.ring(0.103, 0.009, [0, 0, 0.023], edge)
  sigil(p, [0, -0.025, 0.028], 0.15, magic ? "+#60ddff" : brass)
  return p.finish()
}
