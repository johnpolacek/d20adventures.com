// The wood and the turned brass of a plain staff, seen as close as a face is.

import * as THREE from "three"

// One repeat of the grain, around the pole and along it, in texels. It covers GRAIN metres of the length.
const [AROUND, LONG] = [512, 1024]
const GRAIN = 0.4

function random(seed: number) {
  let s = seed
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

// Smooth noise of 0 to 1 that repeats every `nx` cells across and `ny` along, so neither the seam up the back of the
// pole nor the joins along it show.
function noise(nx: number, ny: number, seed: number) {
  const rand = random(seed)
  const grid = Float32Array.from({ length: nx * ny }, rand)
  const ease = (t: number) => t * t * (3 - 2 * t)
  return (u: number, v: number) => {
    const [x, y] = [(u - Math.floor(u)) * nx, (v - Math.floor(v)) * ny]
    const [i, j] = [Math.floor(x) % nx, Math.floor(y) % ny]
    const [a, b] = [ease(x - Math.floor(x)), ease(y - Math.floor(y))]
    const [i2, j2] = [(i + 1) % nx, (j + 1) % ny]
    const near = grid[j * nx + i] * (1 - a) + grid[j * nx + i2] * a
    const far = grid[j2 * nx + i] * (1 - a) + grid[j2 * nx + i2] * a
    return near * (1 - b) + far * b
  }
}

// Worked out once, for every staff there is.
let grown: ReturnType<typeof grow> | null = null

function grow() {
  const sway = noise(3, 4, 11)
  const [broad, fiber, fine, worn] = [noise(18, 5, 23), noise(110, 14, 37), noise(256, 40, 53), noise(5, 6, 71)]
  // Knots: where, and how wide across the pole and along it.
  const knots = [[0.18, 0.31, 0.05, 0.016], [0.66, 0.78, 0.038, 0.012]]
  const height = new Float32Array(AROUND * LONG)
  const color = new Uint8Array(AROUND * LONG * 4)
  const rough = new Uint8Array(AROUND * LONG * 4)
  const [dark, light] = [[58, 34, 19], [150, 102, 60]]
  for (let y = 0; y < LONG; y++) {
    const v = y / LONG
    for (let x = 0; x < AROUND; x++) {
      const u = x / AROUND
      let shift = (sway(u, v) - 0.5) * 0.16
      let knot = 0
      for (const [ku, kv, across, along] of knots) {
        const du = u - ku - Math.round(u - ku)
        const dv = v - kv - Math.round(v - kv)
        const off = Math.hypot(du / across, dv / along)
        // The grain parts and runs round a knot.
        shift += du * 0.9 * Math.exp(-((dv / (along * 3)) ** 2) - (du / (across * 2.4)) ** 2)
        knot = Math.max(knot, 1 - THREE.MathUtils.smoothstep(off, 0.55, 1.15))
      }
      const at = u - shift
      const ring = 0.5 + 0.5 * Math.sin(2 * Math.PI * 9 * at + 5 * broad(at, v))
      const thread = fiber(at, v)
      const pore = THREE.MathUtils.smoothstep(fine(at, v), 0.74, 0.92)
      const tone = 0.2 + 0.3 * ring ** 1.6 + 0.32 * thread + 0.24 * worn(u, v) - 0.36 * pore - 0.42 * knot
      const k = THREE.MathUtils.clamp(tone, 0, 1)
      const i = y * AROUND + x
      height[i] = 0.55 * thread + 0.2 * ring - 0.75 * pore - 0.35 * knot
      for (let c = 0; c < 3; c++) color[i * 4 + c] = dark[c] + (light[c] - dark[c]) * k
      rough[i * 4 + 1] = 255 * THREE.MathUtils.clamp(0.74 - 0.22 * worn(u, v) + 0.2 * pore, 0, 1)
      color[i * 4 + 3] = rough[i * 4 + 3] = 255
    }
  }
  const normal = new Uint8Array(AROUND * LONG * 4)
  for (let y = 0; y < LONG; y++) {
    for (let x = 0; x < AROUND; x++) {
      const i = y * AROUND + x
      const dx = height[y * AROUND + ((x + 1) % AROUND)] - height[y * AROUND + ((x + AROUND - 1) % AROUND)]
      const dy = height[((y + 1) % LONG) * AROUND + x] - height[((y + LONG - 1) % LONG) * AROUND + x]
      const [nx, ny] = [-dx * 0.7, -dy * 0.7]
      const n = 127.5 / Math.hypot(nx, ny, 1)
      normal.set([127.5 + nx * n, 127.5 + ny * n, 127.5 + n, 255], i * 4)
    }
  }
  return { color, normal, rough }
}

/** Oiled hardwood: rings, fibers, open pores and a few knots, as colour, relief and shine. */
export function woodMaps() {
  const { color, normal, rough } = (grown ??= grow())
  const texture = (data: Uint8Array<ArrayBuffer>) => {
    const t = new THREE.DataTexture(data, AROUND, LONG)
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.magFilter = THREE.LinearFilter
    t.minFilter = THREE.LinearMipmapLinearFilter
    t.generateMipmaps = true
    t.anisotropy = 8
    t.needsUpdate = true
    return t
  }
  const map = texture(color)
  map.colorSpace = THREE.SRGBColorSpace
  return { map, normalMap: texture(normal), roughnessMap: texture(rough) }
}

/** A pole shaved by hand: never wider than `radius`, a little flat in places, so its edge and its shine waver. */
export function hewnPole(radius: number, length: number) {
  const [SIDES, ROWS] = [40, 96]
  const flat = noise(7, 13, 97)
  const pole = new THREE.CylinderGeometry(radius, radius, length, SIDES, ROWS, true).translate(0, length / 2, 0)
  const { position, normal, uv } = pole.attributes
  const wide = (u: number, y: number) => {
    // Full width under the brass at either end.
    const free = THREE.MathUtils.smoothstep(y, 0.04, 0.1) * (1 - THREE.MathUtils.smoothstep(y, length - 0.24, length - 0.15))
    return radius * (1 - 0.1 * free * flat(u, y / length))
  }
  for (let i = 0; i < position.count; i++) {
    const [u, y] = [uv.getX(i), position.getY(i)]
    const angle = u * 2 * Math.PI
    const r = wide(u, y)
    const around = (wide(u + 0.004, y) - wide(u - 0.004, y)) / (0.008 * 2 * Math.PI * r)
    const up = (wide(u, y + 0.002) - wide(u, y - 0.002)) / 0.004
    position.setXYZ(i, r * Math.sin(angle), y, r * Math.cos(angle))
    const n = new THREE.Vector3(Math.sin(angle) - around * Math.cos(angle), -up, Math.cos(angle) + around * Math.sin(angle)).normalize()
    normal.setXYZ(i, n.x, n.y, n.z)
    uv.setXY(i, u, y / GRAIN)
  }
  return pole
}

/** Turns a tube's picture so the grain runs along it. `offset` keeps two stems side by side from matching. */
export function grained<T extends THREE.BufferGeometry>(tube: T, length: number, offset = 0) {
  const { uv } = tube.attributes
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) + offset * 0.13, (uv.getX(i) * length) / GRAIN + offset * 0.21)
  return tube
}

/** A lathe's profile with each corner eased, so its flats stay flat and its edges catch a thin line of light. */
export function turned(profile: THREE.Vector2[]) {
  return profile.flatMap((p, i) => {
    const eased = [profile[i - 1], profile[i + 1]].map((q) => q && p.clone().lerp(q, Math.min(0.3, 0.0005 / Math.max(p.distanceTo(q), 1e-6))))
    return [eased[0] ?? p, ...(eased[0] && eased[1] ? [eased[0].clone().add(eased[1]).add(p).divideScalar(3)] : []), eased[1] ?? p]
  })
}
