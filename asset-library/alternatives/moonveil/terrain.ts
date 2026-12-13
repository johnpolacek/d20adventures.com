import { smooth, TAU } from "@d20/stage/kit/geometry"
import { createRand } from "@d20/stage/kit/rng"
import layout from "./layout.json"
import type { Surface, Tint } from "./mesh"

const path = layout.objects.find((o) => o.type === "trail")!.points!
export function trail(z: number) {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i]
    if (z >= b[1]) return a[0] + (b[0] - a[0]) * Math.max(0, (a[1] - z) / (a[1] - b[1]))
  }
  return path.at(-1)![0]
}
const { sin, cos, abs, hypot } = Math
// Keep the walk, the clearing, the beast's entrance and the ground under the cast level.
function logDistance(x: number, z: number) {
  const dx = x - 5.8,
    dz = z - 8.2
  const along = dx * 0.883 - dz * 0.469
  return hypot(dx * 0.469 + dz * 0.883, Math.max(0, abs(along) - 3))
}
export function height(x: number, z: number) {
  const edge = smooth(1.15, 6.4, abs(x - trail(z)))
  const outside = smooth(7.6, 12, hypot(x - 1, z + 4)) * smooth(1.55, 4.6, abs(z + 8) * 1.7 + Math.max(0, 7 - x))
  const mound = 0.72 + 0.38 * sin(x * 0.53 + z * 0.32) + 0.24 * sin(x * 1.57 - z * 0.66) + 0.1 * sin(z * 2.6 + x) + 0.056 * cos(x * 4.3 + z * 4.5)
  const rise = smooth(27, 39, abs(z))
  const ridge = rise * (0.61 + 0.21 * cos(0.43 * z + 0.81 * x) + 0.17 * sin(x - 0.31 * z) + edge * 0.6)
  const bank = edge * outside * mound * (0.14 + 0.86 * smooth(3.4, 7.3, abs(x)))
  return -0.012 + ridge + bank * smooth(0.26, 1.65, logDistance(x, z))
}

// Shared rings let the light roll over the shoulders. The tilted beds erode
// unevenly, with a deeper recess where the lower layer meets the cap.
function boulder(rock: Surface, x: number, z: number, r: number, turn: number) {
  const h = height(x, z)
  const sides = r > 0.9 ? 64 : r > 0.5 ? 18 : r > 0.2 ? 11 : 6
  const rows = Math.ceil(sides * 0.58)
  const tilt = 0.24 * cos(turn)
  const split = 0.28 + 0.13 * sin(turn)
  const bottom = rock.point(x, h - 0.74 * r, z, r, -1 - split)
  for (let j = 1; j < rows; j++) {
    const t = sin(Math.PI * (j / rows - 0.5))
    const width = (1 - abs(t) ** 2.7) ** 0.42
    for (let i = 0; i < sides; i++) {
      const angle = (i * TAU) / sides
      const a = cos(angle) * width,
        c = sin(angle) * width
      const bed = t - split - tilt * a + 0.05 * sin(c * 5 + turn)
      const cleft = Math.exp(-bed * bed * 150) * (0.56 + 0.44 * cos(angle * 2 + turn))
      const shoulder = 0.07 * sin(3 * angle + turn) + 0.04 * cos(5 * angle - turn + t)
      const wear = 0.029 * sin(7 * a + 5 * c + turn) * cos(10 * bed) + 0.014 * cos(14 * c - 17 * a + 8 * t)
      const radius = r * (1 + width * shoulder + wear - 0.12 * cleft - 0.11 * t)
      const crown = Math.min(0.76, 0.82 + tilt * a + 0.08 * c)
      const y = h + r * (0.06 + Math.min(0.8 * t + tilt * a * 0.6, crown) + wear * width)
      const shade = (1 - cleft * 0.65) * (0.4 + 0.6 * smooth(-0.45, 0.38, t))
      rock.point(x + a * radius, y, z + c * radius * 0.88, r, bed, [shade, shade, shade])
    }
    const ring = bottom + 1 + (j - 1) * sides
    for (let i = 0; i < sides; i++) {
      const a = ring + i,
        b = ring + ((i + 1) % sides)
      if (j === 1) rock.triangle(bottom, a, b)
      else rock.quad(a - sides, a, b - sides, b)
    }
  }
  const top = rock.point(x, h + r * 0.82, z, r, 1 - split)
  for (let i = 0; i < sides; i++) rock.triangle(top - sides + i, top, top - sides + ((i + 1) % sides))
}

export function floor(earth: Surface, rock: Surface, leaf: Surface, litter: Surface) {
  const rand = createRand(827)
  const axis = (length: number) =>
    Array.from({ length: length * 2 + 1 }, (_, i) => {
      const t = i - length
      return t * 0.25 + Math.sign(t) * Math.max(0, abs(t) - length * 0.7) ** 2 * 0.073
    })
  const xs = axis(102),
    zs = axis(186)
  for (const z of zs)
    for (const x of xs) {
      const d = abs(x - trail(z))
      const shade = 1 - 0.62 * smooth(1, 3, d)
      const i = earth.point(x, height(x, z), z, d, z, [shade, 1, 1])
      if (x !== xs[0] && z !== zs[0]) earth.quad(i - xs.length - 1, i - 1, i - xs.length, i)
    }
  const stone = (x: number, z: number, r: number) => boulder(rock, x, z, r, rand(0, TAU))
  for (const o of layout.objects)
    if (o.type === "rock" && o.at && o.size) {
      const [x, z] = o.at
      stone(x, z, o.size)
      for (let j = 0; j < 7; j++) stone(x + rand(-1.5, 1.5), z + rand(-1.5, 1.5), o.size * rand(0.21, 0.56))
    }
  for (let i = 0; i < 560; i++) {
    const z = rand(-36, 38),
      x = trail(z) + rand(-18, 18)
    if (abs(x - trail(z)) > 1.6) stone(x, z, rand(0.036, 0.15) + smooth(3, 10, abs(x)) * rand(0, 0.52))
  }
  // Group the understory in drifts, with a low open centre and taller fringes.
  for (let i = 0; i < 1250; i++) {
    const z = rand(-36, 37),
      x = rand(-21, 21)
    const kind = rand() < 0.49 ? 0 : 3
    for (let j = 0; j < 5; j++) {
      const a = x + rand(-1.6, 1.6),
        b = z + rand(-1.6, 1.6)
      const d = abs(a - trail(b))
      if (d < 0.78) continue
      let size = rand(0.38, 1.25) * smooth(0.68, 2.45, d) * (0.21 + 0.79 * smooth(0.42, 1.37, logDistance(a, b)))
      if (a > -6.5 && a < -3.2 && b > 7 && b < 11) size *= 1.55
      if (hypot(a - 2.5, b + 6) < 5.1 || hypot(a + 5.3, b + 0.8) < 1.8) size *= 0.32
      if (hypot(a - 4.3, b - 20.5) < 1.15 || hypot(a + 4.63, b - 17.01) < 1 || hypot(a + 5.65, b + 2.95) < 1) size *= 0.16
      const y = height(a, b) - size * 0.12,
        angle = rand(0, TAU)
      for (let k = 0; k < 2; k++) leaf.spray(kind, [a, y, b], size * rand(1.1, 1.65), size, angle + k * 1.61, size * rand(-0.29, 0.29), rand(0.72, 1.62))
    }
  }
  // Stagger the far banks in front of the distant silhouettes.
  const bank = createRand(920)
  for (const sign of [-1, 1])
    for (let j = 0; j < 240; j++) {
      const z = sign * bank(27, 45),
        side = bank() < 0.5 ? -1 : 1
      const x = trail(z) + side * bank(1, 6),
        y = height(x, z)
      const r = bank(0.36, 1.26)
      leaf.spray(3, [x, y - 0.09, z], r * 1.8, r, bank(-1.3, 1.3), 0.36, bank(0.68, 1.1))
    }
  const ochre: Tint[] = [
    [0.104, 0.055, 0.023],
    [0.196, 0.093, 0.032],
    [0.074, 0.046, 0.027],
    [0.153, 0.064, 0.019],
  ]
  for (let i = 0; i < 3000; i++) {
    const z = rand(-28, 32),
      x = trail(z) + rand(-2.6, 2.6),
      y = height(x, z) + 0.007
    const angle = rand(0, TAU),
      r = rand(0.018, 0.074),
      a = cos(angle) * r,
      b = sin(angle) * r
    const c = rand.pick(ochre)
    // A curled oak leaf. Alternate lobes and notches along a raised midrib.
    let last = 0
    for (let k = 0; k <= 8; k++) {
      const t = k / 4 - 1,
        width = [0.02, 0.23, 0.17, 0.46, 0.3, 0.52, 0.26, 0.31, 0.015][k]
      const up = y + r * (0.13 * t * t + 0.04 * sin(t * 5 + angle)),
        u = 0.5 + 0.5 * t
      const index = litter.point(x + a * t - b * width, up, z + b * t + a * width, u, 0, c)
      litter.point(x + a * t, up + r * 0.12, z + b * t, u, 0.5, [c[0] * 1.28, c[1] * 1.35, c[2] * 1.45])
      litter.point(x + a * t + b * width, up - r * 0.036, z + b * t - a * width, u, 1, [c[0] * 0.56, c[1] * 0.6, c[2] * 0.75])
      if (k) {
        litter.quad(last, last + 1, index, index + 1)
        litter.quad(last + 1, last + 2, index + 1, index + 2)
      }
      last = index
    }
  }
  for (let i = 0; i < 1400; i++) {
    const z = rand(-30, 34),
      x = trail(z) + rand(0.7, 3.1) * (rand() < 0.5 ? -1 : 1)
    for (let j = 0; j < 10; j++) {
      const px = x + rand(-0.15, 0.15),
        pz = z + rand(-0.14, 0.14),
        y = height(px, pz)
      const h = rand(0.066, 0.27),
        angle = rand(0, TAU),
        dx = cos(angle),
        dz = sin(angle)
      const bend = rand(0.28, 1.11),
        w = rand(0.002, 0.006)
      for (let k = 0; k < 4; k++) {
        const t = k / 4,
          r = w * (1 - t * t),
          d = t * (0.28 + t * 0.72) * h * bend
        const yy = y - 0.016 + h * (1.74 * t - 0.82 * bend * t * t)
        const c: Tint = [0.005 + 0.032 * t, 0.011 + 0.097 * t, 0.008 + 0.067 * t]
        const n = litter.point(px + d * dx - r * dz, yy, pz + d * dz + r * dx, t, 0, c)
        litter.point(px + d * dx + r * dz, yy, pz + d * dz - r * dx, t, 1, c)
        if (k) litter.quad(n - 2, n - 1, n, n + 1)
        if (k === 3) {
          litter.point(px + h * bend * dx, y + h * (1.67 - 0.85 * bend), pz + h * bend * dz, 1, 0.5, [0.053, 0.132, 0.091])
          litter.triangle(n, n + 1, n + 2)
        }
      }
    }
  }
}
