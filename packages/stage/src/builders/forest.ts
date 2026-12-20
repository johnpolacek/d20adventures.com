import * as THREE from "three"
import { z } from "zod"
import { beam, G, M4, type Sink, TAU, V } from "../kit/geometry"
import { type BuildCtx, defineBuilder, matName, num, size, vec2 } from "./types"
import { noise3 } from "./wilds"

// Woodland: trees, undergrowth, boulders, fallen logs and a worn trail. Shapes stay simple; the paint pass and the
// lighting carry the look. Material roles: bark, leaves (plus leavesDark and leavesLight for variety), stone, trail.

const unitTrunk = () => G("trunk8", () => new THREE.CylinderGeometry(0.62, 1, 1, 8, 1))
const unitLimb = () => G("limb6", () => new THREE.CylinderGeometry(0.5, 1, 1, 6, 1))
const unitBlob = () => G("blob12", () => new THREE.SphereGeometry(1, 12, 8))
const unitBlobLow = () => G("blob7", () => new THREE.SphereGeometry(1, 7, 5))
const unitCone = () => G("cone8", () => new THREE.ConeGeometry(1, 1, 8, 1))
const unitBlade = () => G("blade4", () => new THREE.ConeGeometry(1, 1, 4, 1))
const unitBeard = () => G("beard5", () => new THREE.ConeGeometry(1, 1, 5, 1))

// A mass of leaves in the unit sphere: `n` leaf cards facing every way, their normals pointing out from the centre so
// the cluster shades like a rounded mass, lit on top and dark beneath. Four variants per count.
// `card` is each card's size in the unit sphere: smaller cards, more of them, for crowns that show twigs and gaps.
function leafCards(n: number, variant: number, card = 1.1) {
  return G(card === 1.1 ? `leafcards${n}-${variant}` : `leafcards${n}-${variant}-${card}`, () => {
    let seed = 7919 * (variant + 1) + n
    const rnd = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    const pos: number[] = []
    const nor: number[] = []
    const uv: number[] = []
    const q = new THREE.Quaternion()
    const v = new THREE.Vector3()
    for (let i = 0; i < n; i++) {
      const c = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize().multiplyScalar(card === 1.1 ? 0.25 + rnd() * 0.4 : 0.3 + rnd() ** 0.6 * 0.6)
      q.setFromEuler(new THREE.Euler(rnd() * Math.PI, rnd() * Math.PI * 2, rnd() * Math.PI))
      const s = card === 1.1 ? 1.1 + rnd() * 0.4 : card * (1 + rnd() * 0.36)
      const corners = [
        [-0.5, -0.5, 0, 0],
        [0.5, -0.5, 1, 0],
        [0.5, 0.5, 1, 1],
        [-0.5, -0.5, 0, 0],
        [0.5, 0.5, 1, 1],
        [-0.5, 0.5, 0, 1],
      ]
      for (const [x, y, u, w] of corners) {
        v.set(x * s, y * s, 0)
          .applyQuaternion(q)
          .add(c)
        pos.push(v.x, v.y, v.z)
        v.normalize()
        nor.push(v.x, v.y, v.z)
        uv.push(u, w)
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3))
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
    return g
  })
}

// A mass of leaves: leafy sphere, or leaf cards when the material carries a painted leaf clump.
function mass(b: Sink, mat: THREE.Material, m: THREE.Matrix4, rand: () => number, low = false, fine = false) {
  if (mat.userData.cards && fine) b.add(leafCards(low ? 18 : 30, Math.floor(rand() * 4), 0.42), mat, m, { uv: "keep" })
  else if (mat.userData.cards) b.add(leafCards(low ? 6 : 9, Math.floor(rand() * 4)), mat, m, { uv: "keep" })
  else b.add(low ? unitBlobLow() : unitBlob(), mat, m, { uv: "keep" })
}

// A card hanging from its top edge: a unit plane from y = 0 down to y = -1, its texture's top at the top.
const unitHang = () => G("hang", () => new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0))

// Beards of moss hanging from a point: long thin cones, point down, swaying a little apart. With a `card` material
// (a painting of hanging moss) they are curtains instead: pairs of crossed cards, longer and wider.
function beards(b: Sink, mat: THREE.Material, rand: () => number, at: THREE.Vector3, n: number, reach: number) {
  if (mat.userData.card) {
    for (let i = 0; i < Math.ceil(n / 3); i++) {
      const len = reach * (1.2 + rand() * 1.2)
      const w = len * (0.55 + rand() * 0.3)
      const x = at.x + (rand() - 0.5) * reach * 0.8
      const zz = at.z + (rand() - 0.5) * reach * 0.8
      const yaw = rand() * TAU
      for (const turn of [0, Math.PI / 2]) b.add(unitHang(), mat, M4(x, at.y + len * 0.05, zz, yaw + turn, w, len, 1), { uv: "keep" })
    }
    return
  }
  for (let i = 0; i < n; i++) {
    const len = reach * (0.45 + rand() * 0.75)
    const w = reach * (0.05 + rand() * 0.05)
    const x = at.x + (rand() - 0.5) * reach * 0.6
    const zz = at.z + (rand() - 0.5) * reach * 0.6
    b.add(unitBeard(), mat, M4(x, at.y - len / 2, zz, rand() * TAU, w, len, w * 0.5, Math.PI), { uv: "keep", flat: true })
  }
}

// A tapered cylinder from a to c, `r` at its base.
function limb(b: Sink, mat: THREE.Material, a: THREE.Vector3, c: THREE.Vector3, r: number) {
  const dir = c.clone().sub(a)
  const len = dir.length()
  const m = new THREE.Matrix4().compose(a.clone().add(c).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.normalize()), V(r, len, r))
  b.add(unitLimb(), mat, m, { uv: "keep" })
}

// How many metres one tile of a material's picture covers, across and along, or null when the material lays its own
// grain (the wood shader) and wants a round piece's wrapped uv.
function tileOf(mat: THREE.Material): [number, number] | null {
  if (mat.userData.wood) return null
  const rep = (mat as THREE.MeshStandardMaterial).map?.repeat
  return rep ? [1 / rep.x, 1 / rep.y] : [1, 1]
}

// A tapered bough from a to c whose bark keeps its size: the uv runs in whole tiles round it and in metres along it,
// where a plain beam stretches one picture over any length.
function bough(b: Sink, mat: THREE.Material, a: THREE.Vector3, c: THREE.Vector3, r: number, seg: number, r2: number) {
  const tile = tileOf(mat)
  if (!tile) return void beam(b, mat, a, c, r, seg, r2)
  const dir = c.clone().sub(a)
  const len = dir.length()
  const g = new THREE.CylinderGeometry(r2, r, 1, seg, 1)
  const uv = g.attributes.uv
  const round = Math.max(1, Math.round((TAU * r) / tile[0])) * tile[0]
  // The caps come after the side in a cylinder's vertices and keep their own uv.
  for (let i = 0; i < (seg + 1) * 2; i++) uv.setXY(i, uv.getX(i) * round, uv.getY(i) * len)
  b.add(g, mat, new THREE.Matrix4().compose(a.clone().add(c).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.normalize()), V(1, len, 1)), { uv: "keep" })
  g.dispose()
}

// The bole of a forest giant as one skin, from under the ground to `top`: a lumpy, fluted trunk that swells at the foot
// into buttress roots, each a fin whose crest sweeps out and down in a curve and dives into the soil, with thinner roots
// surfacing past the fins and sinking again. Nothing is joined on, so there is no crease where a root leaves the trunk.
// With `moss`, cushions of it lie on what faces up near the ground. `grain` is how finely it is built. Returns the
// trunk's middle at a height, for the limbs to leave from, and its radius at the top.
function giantBole(ctx: BuildCtx, r: number, top: number, grain: "far" | "mid" | "near", moss?: THREE.Material) {
  const { b, M, rand } = ctx
  const n3 = noise3(rand)
  const SEG = { far: 32, mid: 56, near: 104 }[grain]
  const ROWS = { far: 14, mid: 24, near: 38 }[grain]
  const sunk = r * 0.3
  const ss = THREE.MathUtils.smoothstep
  const count = 6 + Math.floor(rand(0, 3))
  const fins = Array.from({ length: count }, (_, i) => {
    const big = rand(0.55, 1)
    const height = r * rand(2, 3.4) * (0.6 + big * 0.4)
    return {
      a: (i / count) * TAU + rand(-0.3, 0.3),
      height,
      reach: r * rand(0.8, 1.3) * big,
      // Past the fin's knee its root runs out along the ground, `knee` high at first, and dives at its end.
      run: r * rand(0.6, 1.3) * big,
      knee: r * rand(0.2, 0.34) * big,
      wide: r * rand(0.34, 0.5),
      thin: r * rand(0.2, 0.29),
      // The fin goes on up the trunk as a rib this deep, fading out well above it.
      rib: r * rand(0.07, 0.15),
      bend: rand(-0.2, 0.2),
      wave: rand(0, TAU),
    }
  })
  const ellipse = rand(0, TAU)
  const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
  // Where a fin's crest is, round the trunk, at a height: it wanders as it nears the ground.
  const finAt = (f: (typeof fins)[number], y: number) => {
    const k = 1 - THREE.MathUtils.clamp(y / f.height, 0, 1)
    return f.a + f.bend * k * k + 0.05 * Math.sin(y / r + f.wave) * k + f.bend * 0.6 * ss(-y, -f.knee, 0)
  }
  // How far a fin stands out at a height: nothing at its top, its reach in a hollow curve down to the knee, and from
  // there the root's run, whose back is a low hump that falls away at the tip.
  const finOut = (f: (typeof fins)[number], y: number) => {
    const fin = y >= f.height ? 0 : (1 - Math.max(y, 0) / f.height) ** 2.6
    const run = y >= f.knee ? 0 : Math.sqrt(1 - Math.max(y, -sunk) / f.knee)
    return f.reach * fin + f.run * run + f.rib * (1 - ss(y, f.height * 0.5, f.height * 2.4))
  }
  const centre = (y: number) => {
    const k = ss(y, top * 0.08, top * 0.75) * r * 0.9
    return V((n3(y / (top * 0.42), 3.3, 7.1) - 0.5) * k, y, (n3(8.6, y / (top * 0.42), 1.7) - 0.5) * k)
  }
  const radius = (a: number, y: number) => {
    const up = Math.max(y, 0)
    const ca = Math.cos(a)
    const sa = Math.sin(a)
    let R = r * (1 - 0.45 * THREE.MathUtils.clamp(y / top, 0, 1))
    R *= 1 + 0.2 * (n3(ca * 1.3 + 5, up / (r * 1.8), sa * 1.3) - 0.5) + 0.05 * Math.cos(2 * (a - ellipse))
    // Flutes: creases that run up the trunk between swells, and fade.
    R *= 1 - 0.1 * (1 - Math.abs(n3(ca * 3.2 + 11, up / (r * 5), sa * 3.2) * 2 - 1)) ** 2 * (1 - 0.6 * ss(y, r * 2, top))
    R *= 1 + 0.3 * Math.exp(-up / (r * 0.7))
    for (const f of fins) {
      // A root is as wide in metres wherever its crest is, so it is narrower in angle the farther out it runs.
      const out = finOut(f, y)
      const d = (turn(a - finAt(f, y)) * (r * 1.2 + out)) / THREE.MathUtils.lerp(f.thin, f.wide, THREE.MathUtils.clamp(y / f.height, 0, 1) ** 0.6)
      if (Math.abs(d) < 3) R += out * Math.exp(-d * d) * (1 + 0.2 * (n3(f.wave, y / (r * 0.4), 2.2) - 0.5))
    }
    return R
  }
  // More of the skin's columns go to the fins, whose tips are narrow, than to the smooth trunk between them.
  const STEPS = 720
  const cum = new Float32Array(STEPS + 1)
  for (let i = 0; i < STEPS; i++) {
    const a = ((i + 0.5) / STEPS) * TAU
    let d = 1
    for (const f of fins) d += 4 * Math.exp(-((turn(a - f.a - f.bend * 1.1) / 0.19) ** 2))
    cum[i + 1] = cum[i] + d
  }
  const angle = (u: number) => {
    const want = u * cum[STEPS]
    let i = 0
    while (i < STEPS - 1 && cum[i + 1] < want) i++
    return ((i + (want - cum[i]) / (cum[i + 1] - cum[i])) / STEPS) * TAU
  }
  // Rows gather near the ground, where the fins curve.
  const heightAt = (t: number) => -sunk + (top + sunk) * (0.2 * t + 0.8 * t ** 2.6)
  const tile = tileOf(M.bark)
  // Bark is laid round the trunk by angle, which would stretch it over a fin, so each column takes more of the
  // picture where the foot stands farther out: most of what its root needs, since the trunk above it has none.
  const across = new Float32Array(SEG + 1)
  for (let i = 1; i <= SEG; i++) {
    const a0 = angle(1 - (i - 1) / SEG)
    const a1 = angle(1 - i / SEG)
    across[i] = across[i - 1] + (a0 - a1) * (1 + 0.8 * Math.max(0, radius((a0 + a1) / 2, r * 0.08) / (r * 1.3) - 1))
  }
  // As many tiles round as fit the trunk at head height, so the bark is not squeezed where the camera looks.
  const round = tile ? Math.max(1, Math.round((TAU * r * 0.95) / tile[0])) * tile[0] : 1
  // Where moss grows and where the bark is dark: both by the foot, moss on what faces up and in streaks up one side.
  const shaded = M.bark.vertexColors
  const mossSide = rand(0, TAU)
  const skin = () => {
    const g = new THREE.CylinderGeometry(1, 1, 1, SEG, ROWS, true)
    const pos = g.attributes.position
    const uv = g.attributes.uv
    // A cylinder's side runs row by row from the top, each row once round with its first vertex again at the end.
    for (let j = 0; j <= ROWS; j++) {
      const t = 1 - j / ROWS
      const y = heightAt(t)
      const c = centre(y)
      // The top closes in a dome under the crown.
      const dome = t > 0.94 ? Math.sqrt(Math.max(0, 1 - ((t - 0.94) / 0.06) ** 2)) : 1
      for (let i = 0; i <= SEG; i++) {
        // Round the other way from the cylinder this was, which keeps its faces looking out.
        const a = angle(1 - i / SEG)
        const R = radius(a, y) * dome
        pos.setXYZ(j * (SEG + 1) + i, c.x + Math.cos(a) * R, y, c.z + Math.sin(a) * R)
        if (tile) uv.setX(j * (SEG + 1) + i, (1 - across[i] / across[SEG]) * round)
      }
    }
    // Bark keeps its size down a fin: its uv runs by the distance along the skin, not by height.
    if (tile)
      for (let i = 0; i <= SEG; i++) {
        let along = 0
        for (let j = 0; j <= ROWS; j++) {
          const k = j * (SEG + 1) + i
          if (j > 0) along += Math.hypot(pos.getX(k) - pos.getX(k - SEG - 1), pos.getY(k) - pos.getY(k - SEG - 1), pos.getZ(k) - pos.getZ(k - SEG - 1))
          uv.setY(k, -along)
        }
      }
    return g
  }
  // The seam's two columns share a place, so they share a normal.
  const weld = (g: THREE.BufferGeometry) => {
    g.computeVertexNormals()
    const nor = g.attributes.normal
    const n = V()
    for (let j = 0; j <= ROWS; j++) {
      const k = j * (SEG + 1)
      n.set(nor.getX(k) + nor.getX(k + SEG), nor.getY(k) + nor.getY(k + SEG), nor.getZ(k) + nor.getZ(k + SEG)).normalize()
      nor.setXYZ(k, n.x, n.y, n.z)
      nor.setXYZ(k + SEG, n.x, n.y, n.z)
    }
    return g
  }
  const body = weld(skin())
  if (shaded) {
    const pos = body.attributes.position
    const nor = body.attributes.normal
    const col = new Float32Array(pos.count * 3)
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k)
      const y = pos.getY(k)
      const z = pos.getZ(k)
      const a = Math.atan2(z, x)
      const lies = ss(nor.getY(k), 0.05, 0.55) * (1 - ss(y, r * 0.5, r * 1.6))
      const streak = ss(n3(Math.cos(a) * 5 + 3, y / (r * 2.2), Math.sin(a) * 5) + 0.25 * Math.cos(a - mossSide), 0.62, 0.86) * (1 - ss(y, r * 0.8, r * 3))
      const patch = n3(x * 0.8 + 13, y * 0.9, z * 0.8)
      const m = THREE.MathUtils.clamp(Math.max(lies * (0.45 + patch * 1.2), streak * (0.1 + patch * 0.9)), 0, 1)
      // Dark where the trunk meets the ground and in the bays between the roots.
      const dark = THREE.MathUtils.lerp(0.42, 1, ss(y, -0.05, r * 0.45)) * THREE.MathUtils.lerp(0.8, 1, ss(y, 0, r * 2.5))
      // Moss is brighter than the bark it grows on, so it lifts the dark of the foot as it greens it.
      const lift = THREE.MathUtils.lerp(dark, Math.max(dark, 0.8), m)
      col[k * 3] = lift * THREE.MathUtils.lerp(1, 0.62, m)
      col[k * 3 + 1] = lift * THREE.MathUtils.lerp(1, 1.12, m)
      col[k * 3 + 2] = lift * THREE.MathUtils.lerp(1, 0.3, m)
    }
    body.setAttribute("color", new THREE.BufferAttribute(col, 3))
  }
  b.add(body, M.bark, null, { uv: "keep" })
  if (moss) {
    // Moss in cushions where the roots and the foot of the trunk face up, more of them where the patches gather.
    const pos = body.attributes.position
    const nor = body.attributes.normal
    const up = V(0, 1, 0)
    const n = V()
    const q = new THREE.Quaternion()
    const pads = Math.round(26 * (r / 1.4))
    for (let i = 0, tries = 0; i < pads && tries < pads * 30; tries++) {
      const k = Math.floor(rand(0, pos.count))
      const y = pos.getY(k)
      n.set(nor.getX(k), nor.getY(k), nor.getZ(k))
      if (y < 0.03 || y > r * 0.9 || n.y < 0.45) continue
      if (n3(pos.getX(k) * 0.9 + 13, y * 1.4, pos.getZ(k) * 0.9) * (1.25 - y / (r * 0.9)) < 0.45) continue
      i++
      const size = rand(0.06, 0.15) * (r / 1.4) ** 0.5 * (rand() < 0.15 ? 1.6 : 1)
      q.setFromUnitVectors(up, n)
      const at = V(pos.getX(k), y, pos.getZ(k)).addScaledVector(n, -size * 0.1)
      b.add(size < 0.12 ? unitBlobLow() : unitBlob(), moss, new THREE.Matrix4().compose(at, q, V(size * rand(0.8, 1.5), size * rand(0.2, 0.32), size * rand(0.8, 1.5))))
    }
  }
  body.dispose()
  // Past the tip of a fin its root runs on just under the turf, showing its back and sinking away.
  if (grain !== "far")
    for (const f of fins) {
      if (rand() < 0.2) continue
      const RING = grain === "near" ? 8 : 5
      const N = grain === "near" ? 8 : 5
      let a = finAt(f, 0)
      // It leaves from inside the fin's root, where that still stands higher and wider than it does.
      const from = radius(a, 0) - f.run * 0.5
      const length = f.run * 0.5 + r * rand(0.7, 1.9)
      const thick = r * rand(0.07, 0.11) * (0.6 + (0.4 * f.run) / (r * 1.3))
      const pts: THREE.Vector3[] = []
      const rad: number[] = []
      let heading = a
      let at = V(Math.cos(a) * from, 0, Math.sin(a) * from)
      for (let i = 0; i <= N; i++) {
        const k = i / N
        rad.push(thick * (1 - k * 0.4))
        pts.push(V(at.x, thick * (0.15 + 0.45 * Math.sin(k * 5 + f.wave) * ss(k, 0.3, 0.5) * (1 - k) - 1.5 * k * k), at.z))
        if (i > 1) heading += rand(-0.7, 0.7)
        a = heading
        at = V(at.x + (Math.cos(a) * length) / N, 0, at.z + (Math.sin(a) * length) / N)
      }
      const pos: number[] = []
      const uvs: number[] = []
      const col: number[] = []
      const idx: number[] = []
      let along = 0
      for (let i = 0; i <= N; i++) {
        const dir = pts[Math.min(i + 1, N)].clone().sub(pts[Math.max(i - 1, 0)]).normalize()
        const side = V(-dir.z, 0, dir.x).normalize()
        const up = dir.clone().cross(side).negate()
        if (i > 0) along += pts[i].distanceTo(pts[i - 1])
        for (let j = 0; j <= RING; j++) {
          // The seam lies underneath, in the soil.
          const q = (j / RING) * TAU - Math.PI / 2
          const p = pts[i].clone().addScaledVector(side, Math.cos(q) * rad[i]).addScaledVector(up, Math.sin(q) * rad[i] * 0.8)
          pos.push(p.x, p.y, p.z)
          uvs.push(tile ? (j / RING) * TAU * thick : j / RING, tile ? along : i / N)
          const m = Math.max(0, Math.sin(q)) * 0.7
          const dark = THREE.MathUtils.lerp(0.42, 1, ss(p.y, -0.05, r * 0.45))
          const lift = THREE.MathUtils.lerp(dark, Math.max(dark, 0.8), m)
          col.push(lift * (1 - 0.38 * m), lift * (1 + 0.12 * m), lift * (1 - 0.7 * m))
          if (i < N && j < RING) {
            const k = i * (RING + 1) + j
            idx.push(k, k + RING + 1, k + 1, k + 1, k + RING + 1, k + RING + 2)
          }
        }
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3))
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2))
      if (shaded) g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3))
      g.setIndex(idx)
      g.computeVertexNormals()
      b.add(g, M.bark, null, { uv: "keep" })
      g.dispose()
    }
  return { centre, rTop: r * 0.55 }
}

// A tree. `oak`: a stout trunk forking into limbs under a broad crown of leaf masses. `pine`: a straight trunk under
// stacked cones. `fir`: a tall straight trunk under tiers of drooping boughs built from leaf masses, narrowing to a
// spire, for painted conifer woods (with card leaves it thins at a distance, where `pine` reads better). `birch`: a
// slender pale trunk and a small, high crown. `gnarled`: an old crooked trunk whose twisting limbs split into twigs, with
// a few sparse leaf clumps. `ancient`: a huge old forest giant, its fluted trunk swelling into buttress roots that
// sweep out and sink into the ground, and great limbs arching out under a high crown. The trunk is solid; the crown is
// not.
export const tree = defineBuilder(
  z
    .object({
      kind: z.enum(["oak", "pine", "fir", "birch", "gnarled", "ancient"]).default("oak"),
      height: size(60).default(12),
      girth: size(4).optional(),
      lean: num(0, 40).default(3),
      // Lean toward this heading (degrees, 0 = +x, 90 = +z) by exactly `lean` degrees, instead of a random one.
      leanYaw: num(-360, 360).optional(),
      // Fewer, coarser leaf masses: for distant woods that only the haze will see.
      low: z.boolean().default(false),
      // Grey moss hanging in beards from the limbs (live oaks and old willows): 0 none, 1 heavy. Needs a `moss` material.
      moss: num(0, 1).default(0),
      // Crowns of many small leaf cards instead of a few large ones, so a crown seen across water at night shows
      // twigs and sky between them rather than sheets of leaves. Off in the painted woods, whose paintings were made
      // over the large cards.
      fine: z.boolean().default(false),
      // On an `ancient` tree: the material of the moss cushions on its roots and the foot of its trunk.
      footMoss: matName.optional(),
      // An `ancient` tree the camera stands beside: its bole and roots are built finer.
      near: z.boolean().default(false),
    })
    .strict(),
  (ctx, p) => {
    const { b, M, rand } = ctx
    const h = p.height
    const leaves = () => rand.pick([M.leaves, M.leaves, M.leavesDark, M.leavesLight])
    const randA = rand(0, TAU)
    const randL = rand(0, p.lean)
    const leanA = p.leanYaw === undefined ? randA : (p.leanYaw * Math.PI) / 180
    const leanT = Math.tan(((p.leanYaw === undefined ? randL : p.lean) * Math.PI) / 180)
    const top = (y: number) => V(Math.cos(leanA) * leanT * y, y, Math.sin(leanA) * leanT * y)
    if (p.kind === "ancient") {
      const r = p.girth ?? h * 0.06
      const { centre, rTop: rr } = giantBole(ctx, r, h * 0.5, p.low ? "far" : p.near ? "near" : "mid", p.footMoss ? ctx.mat(p.footMoss) : undefined)
      // Great limbs arch out and up, each splitting into branches that carry leaf masses.
      const limbs = 4 + Math.floor(rand(0, 3))
      for (let i = 0; i < limbs; i++) {
        const a = (i / limbs) * TAU + rand(-0.4, 0.4)
        const from = centre(h * rand(0.32, 0.47))
        const mid = from.clone().add(V(Math.cos(a) * h * rand(0.16, 0.26), h * rand(0.12, 0.22), Math.sin(a) * h * rand(0.16, 0.26)))
        bough(b, M.bark, from, mid, rr * 0.55, 10, rr * 0.32)
        for (let k = 0; k < 2; k++) {
          const b2 = a + rand(-0.8, 0.8)
          const tip = mid.clone().add(V(Math.cos(b2) * h * rand(0.08, 0.16), h * rand(0.08, 0.2), Math.sin(b2) * h * rand(0.08, 0.16)))
          bough(b, M.bark, mid, tip, rr * 0.3, 8, rr * 0.12)
          const s = h * rand(0.08, 0.12)
          mass(b, leaves(), M4(tip.x, tip.y + s * 0.3, tip.z, rand(0, TAU), s * 1.3, s * 0.75, s * 1.3), rand, p.low, p.fine)
          if (p.moss > 0 && rand() < p.moss) beards(b, M.moss, rand, tip, 2 + Math.floor(rand() * 3), h * 0.1)
        }
      }
      ctx.circle(0, 0, r * 1.6, h)
      return
    }
    if (p.kind === "gnarled") {
      const r = p.girth ?? h * 0.045
      // A crooked trunk in a few segments, each kinked away from the last.
      let at = V(0, -0.2, 0)
      const segs = 7
      let drift = V(rand(-1, 1), 0, rand(-1, 1)).multiplyScalar(h * 0.012)
      for (let i = 1; i <= segs; i++) {
        drift = drift.clone().add(V(rand(-1, 1), 0, rand(-1, 1)).multiplyScalar(h * 0.01))
        const next = V(at.x + drift.x, (h * 0.55 * i) / segs, at.z + drift.z)
        limb(b, M.bark, at, next, r * (1 - (i - 1) * 0.09))
        at = next
      }
      for (let i = 0; i < 5; i++) limb(b, M.bark, V(0, 0.9, 0), V(Math.cos(i * 1.3 + rand(0, 1)) * r * 2.2, -0.05, Math.sin(i * 1.3 + rand(0, 1)) * r * 2.2), r * 0.6)
      // Limbs reach out and up, then split into twigs; a few ends carry leaves.
      const limbs = 4 + Math.floor(rand(0, 3))
      for (let i = 0; i < limbs; i++) {
        const a = (i / limbs) * TAU + rand(-0.5, 0.5)
        const from = V(at.x * rand(0.6, 1), h * rand(0.4, 0.56), at.z * rand(0.6, 1))
        const mid = from.clone().add(V(Math.cos(a) * h * rand(0.14, 0.24), h * rand(0.08, 0.18), Math.sin(a) * h * rand(0.14, 0.24)))
        limb(b, M.bark, from, mid, r * 0.45)
        for (let k = 0; k < 2; k++) {
          const b2 = a + rand(-0.9, 0.9)
          const tip = mid.clone().add(V(Math.cos(b2) * h * rand(0.08, 0.16), h * rand(0.04, 0.16), Math.sin(b2) * h * rand(0.08, 0.16)))
          limb(b, M.bark, mid, tip, r * 0.2)
          if (p.moss > 0 && rand() < p.moss) beards(b, M.moss, rand, tip, 2 + Math.floor(rand() * 3), h * 0.12)
          if (rand() < 0.45) {
            const s = h * rand(0.05, 0.09)
            mass(b, leaves(), M4(tip.x, tip.y, tip.z, rand(0, TAU), s, s * 0.7, s), rand, p.low, p.fine)
          }
        }
      }
      ctx.circle(0, 0, r + 0.3, h)
      return
    }
    if (p.kind === "pine") {
      const r = p.girth ?? h * 0.022
      b.add(unitTrunk(), M.bark, M4(top(h * 0.45).x, h * 0.45, top(h * 0.45).z, rand(0, TAU), r, h * 0.9, r), { uv: "keep" })
      const tiers = 4 + Math.floor(rand(0, 3))
      for (let i = 0; i < tiers; i++) {
        const t = i / tiers
        const y = h * (0.22 + t * 0.62)
        const w = h * (0.26 - t * 0.17) * rand(0.9, 1.1)
        const c = top(y)
        b.add(unitCone(), leaves(), M4(c.x, y + w * 0.6, c.z, rand(0, TAU), w, w * 1.5, w), { uv: "keep", flat: true })
      }
      ctx.circle(0, 0, r + 0.25, h)
      return
    }
    if (p.kind === "fir") {
      const r = p.girth ?? h * 0.018
      b.add(unitTrunk(), M.bark, M4(top(h * 0.44).x, h * 0.44, top(h * 0.44).z, rand(0, TAU), r, h * 0.88, r), { uv: "keep" })
      // Each tier is a ring of leaf masses round the trunk, wide at the foot of the crown and narrowing up, close enough
      // to overlap so no tier reads as a separate disc.
      const tiers = p.low ? 6 : 9
      for (let i = 0; i < tiers; i++) {
        const t = i / (tiers - 1)
        const y = h * (0.2 + t * 0.74)
        const R = h * (0.17 - t * 0.14) * rand(0.9, 1.1)
        const c = top(y)
        const ring = t > 0.8 ? 1 : p.low ? 3 : 5
        const a0 = rand(0, TAU)
        for (let k = 0; k < ring; k++) {
          const a = a0 + (k / ring) * TAU
          const out = ring === 1 ? 0 : R * 0.38
          const s = R * (ring === 1 ? 1.0 : 0.75)
          mass(b, leaves(), M4(c.x + Math.cos(a) * out, y - s * 0.1, c.z + Math.sin(a) * out, rand(0, TAU), s, s * 0.75, s), rand, p.low, p.fine)
        }
      }
      ctx.circle(0, 0, r + 0.25, h)
      return
    }
    const birch = p.kind === "birch"
    const r = p.girth ?? h * (birch ? 0.016 : 0.04)
    const fork = h * (birch ? 0.55 : 0.4)
    const trunkTop = top(fork)
    limb(b, birch ? M.birch : M.bark, V(0, -0.2, 0), trunkTop, r)
    // Roots flare into the ground so the trunk does not stand on it like a post.
    if (!birch) for (let i = 0; i < 4; i++) limb(b, M.bark, V(0, 0.5, 0), V(Math.cos(i * 1.6 + rand(0, 1)) * r * 2.4, -0.05, Math.sin(i * 1.6 + rand(0, 1)) * r * 2.4), r * 0.45)
    const spread = h * (birch ? 0.2 : 0.36)
    const limbs = birch ? 2 : 3 + Math.floor(rand(0, 2))
    const ends: THREE.Vector3[] = []
    for (let i = 0; i < limbs; i++) {
      const a = (i / limbs) * TAU + rand(-0.4, 0.4)
      const end = trunkTop.clone().add(V(Math.cos(a) * spread * rand(0.5, 0.85), h * rand(0.18, 0.32), Math.sin(a) * spread * rand(0.5, 0.85)))
      limb(b, birch ? M.birch : M.bark, trunkTop, end, r * 0.55)
      ends.push(end)
    }
    const crown = top(h * 0.74)
    // Leaf cards cost far less than leafy spheres, so card crowns carry more masses and read fuller.
    const blobs = birch ? 5 : p.low ? 6 : M.leaves.userData.cards ? 14 : 9
    for (let i = 0; i < blobs; i++) {
      const anchor = i < ends.length ? ends[i] : crown
      const s = h * (birch ? 0.11 : 0.17) * rand(0.75, 1.15)
      const off = V(rand(-1, 1) * spread * 0.5, rand(-0.2, 0.5) * s, rand(-1, 1) * spread * 0.5)
      mass(b, leaves(), M4(anchor.x + off.x, anchor.y + off.y, anchor.z + off.z, rand(0, TAU), s, s * rand(0.65, 0.85), s), rand, p.low, p.fine)
      if (p.moss > 0 && rand() < p.moss) beards(b, M.moss, rand, V(anchor.x + off.x, anchor.y + off.y - s * 0.55, anchor.z + off.z), 3 + Math.floor(rand() * 4), h * 0.16)
    }
    if (p.moss > 0) for (const end of ends) beards(b, M.moss, rand, end, Math.round(2 + p.moss * 3), h * 0.13)
    ctx.circle(0, 0, r + 0.25, h)
  },
  { bark: "bark", birch: "birch", leaves: "leaves", leavesDark: "leavesDark", leavesLight: "leavesLight", moss: "moss" }
)

// A fern as it grows: a rosette of fronds that rise from the crown and arch over, each a rib with a row of leaflets
// down both sides, widest a third of the way along. Its material is a grass one: lit from above as the ground is, dark
// at the crown and paler at the tips, and it moves in the wind. As blades alone a fern stands as two black strokes.
// `arch` 0 lays the fronds low and wide. Toward 1 they stand up steeply from the crown and only their outer half bows
// over, as a fern or a stand of bracken grows in shade.
function fronds(ctx: BuildCtx, size: number, material: THREE.Material, arch = 0) {
  const { b, rand } = ctx
  const pos: number[] = []
  const nor: number[] = []
  const uv: number[] = []
  const PAIRS = 14
  const tone = rand()
  const n = 7 + Math.floor(rand(0, 4))
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + rand(-0.35, 0.35)
    const len = size * rand(0.75, 1.2)
    // Arched fronds draw one more number each, so a fern without `arch` keeps its random stream.
    const rise = Math.min(1.45, rand(0.6, 1.0) + (arch ? arch * rand(0.35, 0.6) : 0))
    const droop = Math.sin(rise) * (rand(0.5, 0.85) + arch * 0.1)
    const out = V(Math.cos(a), 0, Math.sin(a))
    const side = V(-out.z, 0, out.x)
    const reach = len * Math.cos(rise)
    const rib = (t: number) => V(out.x * reach * t * (1 + 0.3 * t), Math.max(0.02, len * (Math.sin(rise) * t - droop * t * t)), out.z * reach * t * (1 + 0.3 * t))
    const up = V(0, 1, 0).addScaledVector(out, 0.45)
    // The bare stalk from the ground to the first leaflets, without which the frond hangs in the air.
    const foot = rib(0.1)
    const w = len * 0.012
    const stalk = [V(-side.x * w, 0, -side.z * w), V(side.x * w, 0, side.z * w), foot.clone().addScaledVector(side, w), foot.clone().addScaledVector(side, -w)]
    for (const c of [0, 1, 2, 0, 2, 3]) {
      pos.push(stalk[c].x, stalk[c].y, stalk[c].z)
      nor.push(up.x, up.y, up.z)
      uv.push(tone, c < 2 ? 0 : 0.1)
    }
    for (let k = 0; k < PAIRS; k++) {
      const t0 = 0.1 + (0.9 * k) / PAIRS
      const t1 = 0.1 + (0.9 * (k + 1)) / PAIRS
      const tm = (t0 + t1) / 2
      const half = len * 0.2 * Math.sin(Math.PI * tm ** 0.7) ** 0.8
      // A leaflet is narrower at the rib than the gap to the next, and points a little toward the frond's tip.
      const a0 = rib(t0 + (t1 - t0) * 0.12)
      const a1 = rib(t1 - (t1 - t0) * 0.12)
      for (const s of [-1, 1]) {
        const tip = rib(Math.min(1, tm + 0.07)).addScaledVector(side, s * half * rand(0.85, 1.1))
        tip.y = Math.max(0.02, tip.y - half * 0.3)
        const normal = V(up.x + side.x * s * 0.3, up.y, up.z + side.z * s * 0.3).normalize()
        // Wound so the face turned up is the front, whichever side of the rib it is on.
        const leaflet = s > 0 ? [a0, tip, a1] : [a0, a1, tip]
        const along = s > 0 ? [t0, tm, t1] : [t0, t1, tm]
        leaflet.forEach((v, c) => {
          pos.push(v.x, v.y, v.z)
          nor.push(normal.x, normal.y, normal.z)
          uv.push(tone, along[c])
        })
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2))
  b.add(g, material, null, { uv: "keep" })
  g.dispose()
}

// A fern: fronds fanning from the ground. Not solid.
export const fern = defineBuilder(
  z.object({ size: size(3).default(0.8), fronds: z.boolean().default(false), arch: num(0, 1).default(0), material: matName.default("frond") }).strict(),
  (ctx, p) => {
    const { b, M, rand } = ctx
    if (p.fronds) return fronds(ctx, p.size, ctx.mat(p.material), p.arch)
    const n = 6 + Math.floor(rand(0, 4))
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rand(-0.3, 0.3)
      const len = p.size * rand(0.7, 1.2)
      const tilt = rand(0.55, 1.05)
      const m = new THREE.Matrix4()
        .makeRotationY(-a)
        .multiply(new THREE.Matrix4().makeRotationZ(-tilt))
        .multiply(M4(0, len / 2, 0, 0, len * 0.14, len, len * 0.035))
      b.add(unitBlade(), rand.pick([M.fern, M.fern, M.leavesDark]), m, { uv: "keep", flat: true })
    }
  }
)

// A bush: a few leaf masses close to the ground. Not solid.
export const bush = defineBuilder(z.object({ size: size(5).default(1.2) }).strict(), (ctx, p) => {
  const { b, M, rand } = ctx
  for (let i = 0; i < 3; i++) {
    const s = p.size * rand(0.4, 0.6)
    mass(b, rand.pick([M.leaves, M.leavesDark]), M4(rand(-0.4, 0.4) * p.size, s * 0.7, rand(-0.4, 0.4) * p.size, rand(0, TAU), s, s * 0.75, s), rand)
  }
})

// A fallen branch along local x: a crooked limb on the ground with a twig or two off it. Not solid: it is stepped over.
export const branch = defineBuilder(z.object({ length: size(8).default(1.8), r: size(0.5).default(0.05) }).strict(), (ctx, p) => {
  const { b, M, rand } = ctx
  const PARTS = 3
  let at = V(-p.length / 2, p.r, rand(-0.1, 0.1))
  for (let i = 0; i < PARTS; i++) {
    const r = p.r * (1 - i * 0.24)
    const next = V(at.x + p.length / PARTS, r + rand(0, 0.03), at.z + rand(-0.16, 0.16) * p.length)
    if (i === 1) ctx.anchor("flammable", (at.x + next.x) / 2, (at.y + next.y) / 2 + r, (at.z + next.z) / 2)
    limb(b, M.bark, at, next, r)
    if (rand() < 0.75) limb(b, M.bark, next, V(next.x + rand(-0.1, 0.3) * p.length, r + rand(0.02, 0.16), next.z + rand(-0.3, 0.3) * p.length), r * 0.5)
    at = next
  }
})

// A trunk long down in a wood, along local x and `len` long: furrowed bark over a slight bend, a splintered end at -x
// where it broke, the foot flaring at +x into roots that splay out and sink, stubs where its limbs broke off, and with a
// `moss` material a ragged cushion along its top. Everything stays within the plain log's length and height.
function oldLog(ctx: BuildCtx, len: number, r: number, moss?: THREE.Material) {
  const { b, M, rand } = ctx
  const n3 = noise3(rand)
  const trunk = len - 0.5
  const cx = -0.25
  const yc = r * 0.85
  const SEG = 44
  const ROWS = 30
  // Built along y (from the foot at -0.5 to the break at +0.5, in a unit cylinder) and laid along x below.
  const shape = (g: THREE.BufferGeometry) => {
    const pos = g.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const ux = pos.getX(i)
      const uy = pos.getY(i)
      const uz = pos.getZ(i)
      const rho = Math.hypot(ux, uz)
      const a = Math.atan2(uz, ux)
      const t = uy + 0.5
      const warp = (n3(t * 2.5, Math.cos(a) * 0.6 + 3, Math.sin(a) * 0.6) - 0.5) * 3
      const furrow = Math.abs(Math.sin(a * 6 + warp + t * 1.3))
      let R = 1 + (n3(Math.cos(a) * 1.4, t * 5, Math.sin(a) * 1.4) - 0.5) * 0.18 - 0.09 * THREE.MathUtils.smoothstep(furrow, 0.7, 1)
      R *= 1 - t * 0.14 + 0.6 * THREE.MathUtils.smoothstep(0.12 - t, 0, 0.12) ** 2
      let y = uy * trunk
      // The break: long splinters round the rim and a torn, sunken face inside it.
      if (uy > 0.499) {
        const splinter = Math.max(0, n3(Math.cos(a) * 2.2 + 7, Math.sin(a) * 2.2, 1.5) - 0.42)
        y += rho > 0.98 ? splinter * r * 2.4 : (n3(ux * 3 + 5, uz * 3, 4) - 0.65) * r * 0.9 * rho
      }
      // The foot is a rounded boss where the roots leave it, not a sawn face.
      if (uy < -0.499) y -= (1 - rho * rho) * r * 0.45
      const bendUp = (n3(t * 1.4, 9, 2) - 0.5) * r * 0.4
      const bendSide = (n3(t * 1.2, 2, 9) - 0.5) * r * 1.6
      pos.setXYZ(i, ux * R * r * (rho > 0 ? 1 : 0) + bendUp, y, uz * R * r + bendSide)
    }
    g.computeVertexNormals()
    return g
  }
  const lay = M4(cx, yc, 0, 0, 1, 1, 1, 0, Math.PI / 2)
  const body = shape(new THREE.CylinderGeometry(1, 1, 1, SEG, ROWS, false))
  b.add(body, M.bark, lay, { uv: "keep" })
  body.dispose()
  if (moss) {
    // The same skin pushed out where it faces up and where the patches gather, and under the bark elsewhere, so the
    // cushion's edge wanders.
    const skin = shape(new THREE.CylinderGeometry(1, 1, 1, SEG, ROWS, true))
    const pos = skin.attributes.position
    const nor = skin.attributes.normal
    for (let i = 0; i < pos.count; i++) {
      const up = nor.getX(i)
      const t = pos.getY(i) / trunk + 0.5
      const patch = n3(pos.getX(i) * 2.2 + 11, t * 7, pos.getZ(i) * 2.2)
      const k = THREE.MathUtils.smoothstep(up, 0.05, 0.6) * (patch * 1.7 - 0.35) * THREE.MathUtils.smoothstep(t, 0.04, 0.2) * THREE.MathUtils.smoothstep(1 - t, 0.03, 0.15)
      const d = k * r * 0.16 - r * 0.05
      pos.setXYZ(i, pos.getX(i) + nor.getX(i) * d, pos.getY(i) + nor.getY(i) * d, pos.getZ(i) + nor.getZ(i) * d)
    }
    skin.computeVertexNormals()
    b.add(skin, moss, lay, { uv: "keep" })
    skin.dispose()
  }
  // A point on the bark, `s` along the trunk from the foot (0) to the break (1), `ang` round from the top.
  const onBark = (s: number, ang: number, out = 1) => V(cx + trunk / 2 - s * trunk, yc + Math.cos(ang) * r * out, Math.sin(ang) * r * out)
  // Roots splayed from the foot, each in three bending lengths that thin as they go: the lower ones run out and sink
  // into the ground, the upper ones reach out and droop, torn off in the air.
  const roots = 9
  for (let i = 0; i < roots; i++) {
    const ang = (i / roots) * TAU + rand(-0.25, 0.25)
    const out = V(rand(0.3, 0.6), Math.cos(ang), Math.sin(ang)).normalize()
    let at = onBark(0.02, ang, rand(0.9, 1.25))
    let rr = r * rand(0.13, 0.2)
    const step = r * rand(0.45, 0.75)
    for (let k = 0; k < 3; k++) {
      out.y -= rand(0.3, 0.55)
      out.normalize()
      const next = at.clone().addScaledVector(out, step * (1 - k * 0.2))
      next.y = THREE.MathUtils.clamp(next.y, -0.08, r * 1.8)
      limb(b, M.bark, at, next, rr)
      at = next
      rr *= 0.62
    }
  }
  // Stubs where limbs broke off, leaning along the trunk toward the crown that was, and one dead limb still on.
  for (let i = 0; i < 4; i++) {
    const ang = rand(-1.1, 1.1)
    const from = onBark(rand(0.25, 0.9), ang, 0.85)
    const l = r * (i === 0 ? rand(2.6, 3.4) : rand(0.6, 1.3))
    const dir = V(-rand(0.5, 1), Math.cos(ang) * 1.1, Math.sin(ang) * 1.1).normalize()
    const end = from.clone().addScaledVector(dir, l)
    end.y = Math.min(end.y, r * 1.85)
    limb(b, M.bark, from, end, r * (i === 0 ? 0.24 : 0.2))
    if (i === 0) limb(b, M.bark, from.clone().lerp(end, 0.6), end.clone().add(V(rand(-0.3, 0.1), rand(-0.1, 0.1), rand(-0.4, 0.4))), r * 0.1)
  }
}

// A fallen log along local x, with a broken branch or two. Solid. `old` makes it a trunk long down in the wood (above),
// with `moss` on its top when that material is named.
export const log = defineBuilder(
  z.object({ length: size(30).default(5), r: size(2).default(0.35), old: z.boolean().default(false), moss: matName.optional() }).strict(),
  (ctx, p) => {
    ctx.anchor("flammable", 0, p.r * 1.8, 0)
    const { b, M, rand } = ctx
    if (p.old) oldLog(ctx, p.length, p.r, p.moss ? ctx.mat(p.moss) : undefined)
    else {
      b.add(unitTrunk(), M.bark, M4(0, p.r * 0.9, 0, 0, p.r, p.length, p.r, 0, Math.PI / 2), { uv: "keep" })
      for (let i = 0; i < 2; i++) {
        const x = rand(-0.35, 0.35) * p.length
        limb(b, M.bark, V(x, p.r * 1.2, 0), V(x + rand(-0.5, 0.5), p.r * 1.2 + rand(0.6, 1.2), rand(-0.6, 0.6)), p.r * 0.25)
      }
    }
    ctx.footprint(0, 0, p.length / 2, p.r + 0.2, 0, undefined, p.r * 1.9)
  }
)

// A worn trail: a flat strip just above the ground along a polyline. Not solid. A trail laid over another one (ruts down
// a road) sits higher by `lift`: two strips at one height fight for the same pixels and flicker as the camera moves.
export const trail = defineBuilder(
  z
    .object({
      points: z.array(vec2).min(2).max(128),
      width: size(20).default(1.6),
      material: matName.default("trail"),
      lift: size(0.5).default(0.03),
    })
    .strict(),
  (ctx, p) => {
    const pts = p.points.map(([x, zz]) => V(x, p.lift, zz))
    const pos: number[] = []
    const side = (i: number) => {
      const a = pts[Math.max(0, i - 1)]
      const c = pts[Math.min(pts.length - 1, i + 1)]
      const d = c.clone().sub(a).normalize()
      const w = (p.width / 2) * (0.85 + 0.3 * Math.sin(i * 2.3))
      return V(-d.z * w, 0, d.x * w)
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const sa = side(i)
      const sb = side(i + 1)
      const a0 = pts[i].clone().add(sa)
      const a1 = pts[i].clone().sub(sa)
      const b0 = pts[i + 1].clone().add(sb)
      const b1 = pts[i + 1].clone().sub(sb)
      pos.push(...a0.toArray(), ...b1.toArray(), ...a1.toArray(), ...a0.toArray(), ...b0.toArray(), ...b1.toArray())
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3))
    g.computeVertexNormals()
    ctx.b.add(g, ctx.mat(p.material), null, { uv: "planar" })
    g.dispose()
  }
)

// A shaft of moonlight falling through a gap in the canopy: an open, glowing cone, wider at the ground. Not solid.
export const lightShaft = defineBuilder(
  z
    .object({
      height: size(60).default(16),
      top: size(10).default(0.8),
      bottom: size(20).default(2.4),
      tilt: num(-45, 45).default(0),
      material: matName.default("moonbeam"),
    })
    .strict(),
  (ctx, p) => {
    const g = new THREE.CylinderGeometry(p.top, p.bottom, p.height, 20, 1, true)
    ctx.b.add(g, ctx.mat(p.material), M4(0, p.height / 2, 0, 0, 1, 1, 1, 0, (p.tilt * Math.PI) / 180), { uv: "keep" })
    g.dispose()
  }
)

// Mist: `layers` soft cloud cards standing across x, spread along z by `spacing`, or lying flat over water when `flat`.
// Each card is `width` by `height`; the cloud fades out at every edge, so its foot can sink into the ground.
export const mistBank = defineBuilder(
  z
    .object({
      width: size(400).default(30),
      height: size(100).default(6),
      layers: z.number().int().min(1).max(24).default(3),
      spacing: size(100).default(8),
      flat: z.boolean().default(false),
    })
    .strict(),
  (ctx, p) => {
    const { b, M, rand } = ctx
    const card = G("mistcard", () => new THREE.PlaneGeometry(1, 1))
    for (let i = 0; i < p.layers; i++) {
      const zz = (i - (p.layers - 1) / 2) * p.spacing + rand(-0.2, 0.2) * p.spacing
      const w = p.width * rand(0.8, 1.2)
      const h = p.height * rand(0.8, 1.2)
      if (p.flat) b.add(card, M.mist, M4(rand(-0.1, 0.1) * w, rand(0, 0.3), zz, rand(-0.2, 0.2), w, h, 1, -Math.PI / 2), { uv: "keep" })
      else b.add(card, M.mist, M4(rand(-0.1, 0.1) * w, h * 0.35, zz, rand(-0.15, 0.15), w, h, 1), { uv: "keep" })
    }
  },
  { mist: "mist" }
)
