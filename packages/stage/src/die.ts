import * as THREE from "three"

// The game's numbered d20, for the roll card (packages/ui/src/stage/d20.tsx) and for the panel in a headset (vr-die.ts):
// its colours, its painted faces, how it lies on the face rolled, and how it tumbles there.

// How a die's material looks: indigo, burnished gold for a critical success, and charred black with embers
// glowing through for a critical failure.
export const DIE_TONES = {
  base: { color: 0x4338ca, emissive: 0x000000, glow: 0, metalness: 0.15, roughness: 0.5 },
  gold: { color: 0xd8a64c, emissive: 0x7a5410, glow: 0.45, metalness: 0.7, roughness: 0.3 },
  char: { color: 0x1c1410, emissive: 0x6a1404, glow: 0.3, metalness: 0.05, roughness: 0.9 },
}
export type DieTone = keyof typeof DIE_TONES

/** The lights over the die: from the sky and the ground, and two with a place of their own. */
export const DIE_LIGHTS = {
  sky: { color: 0xf3e6c8, ground: 0x1c1410, intensity: 1.4 },
  sun: { color: 0xffe2b0, intensity: 2.2, from: [-1.5, 2, 3] },
  fill: { color: 0xc79a5a, intensity: 0.7, from: [2, -1.5, 2] },
} as const
/** The lens it is seen through on the page. */
export const DIE_LENS = { fov: 30, distance: 4.4 }

// A numbered die's faces are painted on one sheet, a cell to a face: the face's colour, a bevel line inside its edges
// and its number. Each face is a triangle in its cell, point up, so the number reads upright with that corner on top.
const CELL = 192
const CORNERS = [
  [0.5, 0.93],
  [0.03, 0.116],
  [0.97, 0.116],
] as const
const CENTRE = 0.387
export const DIE_INKS: Record<DieTone, { light: string; dark: string; number: string; bevel: string }> = {
  base: { light: "#5d52ee", dark: "#3327a6", number: "#fef3c7", bevel: "rgba(199,210,254,.5)" },
  gold: { light: "#f4cd7c", dark: "#b98a34", number: "#3a220c", bevel: "rgba(255,244,214,.75)" },
  char: { light: "#2c1e17", dark: "#120c09", number: "#ff8a4a", bevel: "rgba(255,138,74,.4)" },
}
const sheets = new Map<DieTone, HTMLCanvasElement>()
export function dieSheet(tone: DieTone) {
  const made = sheets.get(tone)
  if (made) return made
  const canvas = document.createElement("canvas")
  canvas.width = CELL * 5
  canvas.height = CELL * 4
  const g = canvas.getContext("2d")
  const ink = DIE_INKS[tone]
  if (g) {
    for (let f = 0; f < 20; f++) {
      const x = (f % 5) * CELL
      const y = Math.floor(f / 5) * CELL
      const cx = x + CELL * 0.5
      const cy = y + CELL * (1 - CENTRE)
      const fill = g.createRadialGradient(cx, cy, 6, cx, cy, CELL * 0.62)
      fill.addColorStop(0, ink.light)
      fill.addColorStop(1, ink.dark)
      g.fillStyle = fill
      g.fillRect(x, y, CELL, CELL)
      g.beginPath()
      for (const [i, [u, v]] of CORNERS.entries()) {
        const px = x + CELL * (0.5 + (u - 0.5) * 0.9)
        const py = y + CELL * (1 - (CENTRE + (v - CENTRE) * 0.9))
        if (i === 0) g.moveTo(px, py)
        else g.lineTo(px, py)
      }
      g.closePath()
      g.strokeStyle = ink.bevel
      g.lineWidth = 2.5
      g.lineJoin = "round"
      g.stroke()
      g.fillStyle = ink.number
      g.font = `bold ${CELL * 0.32}px ui-serif, Georgia, "Times New Roman", serif`
      g.textAlign = "center"
      g.textBaseline = "middle"
      g.shadowColor = "rgba(0,0,0,.45)"
      g.shadowBlur = 5
      g.shadowOffsetY = 2
      g.fillText(String(f + 1), cx, cy + CELL * 0.024)
      // A bar under 6 and 9 tells them apart.
      if (f + 1 === 6 || f + 1 === 9) g.fillRect(cx - CELL * 0.07, cy + CELL * 0.16, CELL * 0.14, CELL * 0.02)
      g.shadowColor = "transparent"
      g.shadowBlur = 0
      g.shadowOffsetY = 0
    }
  }
  sheets.set(tone, canvas)
  return canvas
}

export function dieTexture(tone: DieTone) {
  const map = new THREE.CanvasTexture(dieSheet(tone))
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 4
  return map
}

/** A true icosahedron, a unit from its middle to a corner. Numbered, each face takes its cell of the sheet. */
export function dieGeometry(numbered: boolean) {
  const geo = new THREE.IcosahedronGeometry(1, 0)
  if (!numbered) return geo
  const uv = new Float32Array(120)
  for (let f = 0; f < 20; f++) {
    for (const [k, [u, v]] of CORNERS.entries()) {
      uv[(f * 3 + k) * 2] = ((f % 5) + u) / 5
      uv[(f * 3 + k) * 2 + 1] = 1 - (Math.floor(f / 5) + 1 - v) / 4
    }
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2))
  return geo
}

/** Rest on a face, counted from 0: that face square to the viewer, its first corner straight up. */
export function restOn(geo: THREE.BufferGeometry, f: number) {
  const p = geo.getAttribute("position")
  const a = new THREE.Vector3().fromBufferAttribute(p, f * 3)
  const b = new THREE.Vector3().fromBufferAttribute(p, f * 3 + 1)
  const c = new THREE.Vector3().fromBufferAttribute(p, f * 3 + 2)
  const center = a.clone().add(b).add(c).divideScalar(3)
  const toFront = new THREE.Quaternion().setFromUnitVectors(center.clone().normalize(), new THREE.Vector3(0, 0, 1))
  const corner = a.clone().sub(center).applyQuaternion(toFront)
  return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.atan2(corner.x, corner.y)).multiply(toFront)
}

/** How a die waits to be rolled: tilted, with no face square to the viewer. */
export const DIE_TILTED = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.5)
const ABOUT = new THREE.Vector3(0.3, 1, 0.15).normalize()
/** Waiting, the die turns slowly and rises and falls a little. Returns its height. `t` is in seconds. */
export function idleDie(q: THREE.Quaternion, t: number) {
  q.setFromAxisAngle(ABOUT, t * 0.7).multiply(DIE_TILTED)
  return Math.sin(t * 1.6) * 0.04
}

export interface Tumble {
  from: THREE.Quaternion
  rest: THREE.Quaternion
  axis: THREE.Vector3
  turns: number
}
export const throwDie = (from: THREE.Quaternion, rest: THREE.Quaternion): Tumble => ({
  from: from.clone(),
  rest,
  axis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
  turns: Math.PI * 2 * (2 + Math.random()),
})
const spun = new THREE.Quaternion()
/** The die `t` of the way, 0 to 1, through its tumble. Returns its height. */
export function tumbleDie(q: THREE.Quaternion, { from, rest, axis, turns }: Tumble, t: number, numbered = true) {
  // A numbered die slows more gently, so its face cannot be read until it lands.
  spun.setFromAxisAngle(axis, turns * (1 - t) ** (numbered ? 2 : 3)).multiply(rest)
  // The tumble takes over from wherever the die was turned, so it never jumps.
  q.copy(from).slerp(spun, Math.min(1, t / 0.12))
  return Math.sin(t * Math.PI) * 0.15
}
