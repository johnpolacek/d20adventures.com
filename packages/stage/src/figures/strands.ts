import * as THREE from "three"
import { HAIR_PROXY_ATTR, HAIR_TANGENT_ATTR, meshHasHairAttributes } from "./hair"

// Loose hair grown over a sculpted head as it loads. A generated figure's hair is one hard shell, so its outline is cut
// like clay. These are thin ribbons that follow the flow baked into it (asset-library/pipeline/hair.ts), each a
// little lighter or darker than the next, and move with the bone they grow from. Nothing is added to the model's file.

export interface Growth {
  // The hair's own colour. Its paint has shine and shadow in it, which one strand would carry from root to tip.
  color: string
  // Strands lying on the locks, which break their surface into light and dark hairs.
  laid: number
  // Strands that lift off the head, seen against whatever is behind it.
  loose: number
  // Metres: how long the longest is, how far across, and how far the loosest stands off the head at its tip.
  length: number
  width: number
  lift: number
  // How far one hangs over the skin past the hairline, in metres. Hair combed back has next to none.
  hang: number
}

const STEPS = 9
const SIDES = 2

// Between 0 and 1, the same for the same figure every time.
function random(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// How many patches off a point is still read.
const NEAR = 2.3

// The head near a point: how far off its surface the point is, which way is out, and which way the hair runs there.
// The points of the mesh are gathered into patches a few millimetres wide, for a dense head has tens of thousands.
//
// The flow baked into a figure falls from the crown, whatever its hair does. The locks themselves say which way it was
// combed: along a lock its surface hardly turns, and across it turns over every ridge. So each patch takes the way
// along, toward the flow and the back of the head.
class Scalp {
  private cells = new Map<number, number>()
  private lists = new Map<number, number[]>()
  private at: Float32Array
  private normals: Float32Array
  private flows: Float32Array
  readonly out = new THREE.Vector3()
  readonly flow = new THREE.Vector3()
  hair = 0
  height = 0
  constructor(points: Float32Array, normals: Float32Array, flows: Float32Array, private cell: number) {
    const own = new Int32Array(points.length / 3)
    let count = 0
    for (let i = 0; i < own.length; i++) {
      const key = this.key(Math.floor(points[i * 3] / cell), Math.floor(points[i * 3 + 1] / cell), Math.floor(points[i * 3 + 2] / cell))
      let c = this.cells.get(key)
      if (c === undefined) this.cells.set(key, (c = count++))
      own[i] = c
    }
    const at = (this.at = new Float32Array(count * 3)), n = (this.normals = new Float32Array(count * 3)), f = (this.flows = new Float32Array(count * 4))
    const many = new Float32Array(count)
    // How the surface turns within a patch: the sums of its normals' products, xx xy xz yy yz zz.
    const turn = new Float32Array(count * 6)
    for (let i = 0; i < own.length; i++) {
      const c = own[i], [x, y, z] = [normals[i * 3], normals[i * 3 + 1], normals[i * 3 + 2]]
      many[c]++
      for (let k = 0; k < 3; k++) { at[c * 3 + k] += points[i * 3 + k]; n[c * 3 + k] += normals[i * 3 + k] }
      for (let k = 0; k < 4; k++) f[c * 4 + k] += flows[i * 4 + k]
      const s = [x * x, x * y, x * z, y * y, y * z, z * z]
      for (let k = 0; k < 6; k++) turn[c * 6 + k] += s[k]
    }
    const combed = new Float32Array(count * 3)
    const [out, a, b, want] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
    const m = new Float32Array(6)
    for (const c of this.cells.values()) {
      if (f[c * 4 + 3] < many[c] * 0.3) continue
      m.fill(0); out.set(0, 0, 0); want.set(0, 0, 0)
      let all = 0
      this.around(at[c * 3] / many[c], at[c * 3 + 1] / many[c], at[c * 3 + 2] / many[c], 2, (d) => {
        all += many[d]
        for (let k = 0; k < 6; k++) m[k] += turn[d * 6 + k]
        out.x += n[d * 3]; out.y += n[d * 3 + 1]; out.z += n[d * 3 + 2]
        want.x += f[d * 4]; want.y += f[d * 4 + 1]; want.z += f[d * 4 + 2]
      })
      const mean = out.clone().divideScalar(all)
      if (out.lengthSq() < 1e-9) continue
      out.normalize()
      want.normalize()
      want.z -= 0.6
      a.copy(want).addScaledVector(out, -want.dot(out))
      if (a.lengthSq() < 1e-6) continue
      a.normalize(); b.crossVectors(out, a)
      const q = (u: THREE.Vector3, v: THREE.Vector3) =>
        (m[0] * u.x * v.x + m[1] * (u.x * v.y + u.y * v.x) + m[2] * (u.x * v.z + u.z * v.x) + m[3] * u.y * v.y + m[4] * (u.y * v.z + u.z * v.y) + m[5] * u.z * v.z) / all - mean.dot(u) * mean.dot(v)
      const aa = q(a, a), ab = q(a, b), bb = q(b, b)
      // The angle of least turning, from `a`, never more than a right angle off it.
      const angle = 0.5 * Math.atan2(-2 * ab, bb - aa)
      const sure = Math.min(1, (Math.hypot(aa - bb, 2 * ab) / Math.max(aa + bb, 1e-9)) * 2)
      const turned = angle * sure
      a.multiplyScalar(Math.cos(turned)).addScaledVector(b, Math.sin(turned)).toArray(combed, c * 3)
    }
    for (let c = 0; c < count; c++) {
      out.fromArray(n, c * 3).normalize().toArray(n, c * 3)
      for (let k = 0; k < 3; k++) { at[c * 3 + k] /= many[c]; f[c * 4 + k] = combed[c * 3 + k] }
      f[c * 4 + 3] /= many[c]
    }
  }
  // The patches about a cell, found once: strands cross the same ones over and over.
  private nearby(x: number, y: number, z: number) {
    const key = this.key(Math.floor(x / this.cell), Math.floor(y / this.cell), Math.floor(z / this.cell))
    let list = this.lists.get(key)
    if (!list) {
      const found: number[] = (list = [])
      this.around(x, y, z, 2, (c) => found.push(c))
      this.lists.set(key, list)
    }
    return list
  }
  private around(x: number, y: number, z: number, reach: number, visit: (cell: number) => void) {
    const [cx, cy, cz] = [Math.floor(x / this.cell), Math.floor(y / this.cell), Math.floor(z / this.cell)]
    for (let i = cx - reach; i <= cx + reach; i++) for (let j = cy - reach; j <= cy + reach; j++) for (let k = cz - reach; k <= cz + reach; k++) {
      const c = this.cells.get(this.key(i, j, k))
      if (c !== undefined) visit(c)
    }
  }
  private key(x: number, y: number, z: number): number {
    return (x + 2048) * 16777216 + (y + 2048) * 4096 + (z + 2048)
  }
  read(p: THREE.Vector3): boolean {
    const { at, normals: n, flows: f } = this
    const wide = NEAR * this.cell
    let all = 0
    this.out.set(0, 0, 0)
    this.flow.set(0, 0, 0)
    this.hair = this.height = 0
    for (const i of this.nearby(p.x, p.y, p.z)) {
        const dx = p.x - at[i * 3], dy = p.y - at[i * 3 + 1], dz = p.z - at[i * 3 + 2]
        const d = (dx * dx + dy * dy + dz * dz) / (wide * wide)
        if (d >= 1) continue
        const w = (1 - d) * (1 - d) / (d + 0.02)
        const h = dx * n[i * 3] + dy * n[i * 3 + 1] + dz * n[i * 3 + 2]
        all += w
        this.height += w * h
        this.hair += w * f[i * 4 + 3]
        this.out.x += w * n[i * 3]; this.out.y += w * n[i * 3 + 1]; this.out.z += w * n[i * 3 + 2]
        const k = w * f[i * 4 + 3]
        this.flow.x += k * f[i * 4]; this.flow.y += k * f[i * 4 + 1]; this.flow.z += k * f[i * 4 + 2]
    }
    if (!all || this.out.lengthSq() < 1e-9) return false
    this.height /= all
    this.hair /= all
    this.out.normalize()
    return true
  }
}

/**
 * The strands of a head, in its own space: one geometry for each mesh it is made of, or null where that has no hair.
 * `metres` is what one of its units covers.
 */
export function strandGeometries(sources: readonly THREE.BufferGeometry[], growth: Growth, metres: number, onHead: (source: number, point: number) => boolean = () => true): (THREE.BufferGeometry | null)[] {
  // A strand runs on over the seam from one mesh to the next, so they are one surface.
  const points = sources.reduce((n, g) => n + g.attributes.position.count, 0)
  const [at, normals, flows] = [new Float32Array(points * 3), new Float32Array(points * 3), new Float32Array(points * 4)]
  const v = new THREE.Vector3()
  let base = 0
  const lawns = sources.map(({ attributes: a, index }, s) => {
    const first = base
    for (let i = 0; i < a.position.count; i++, base++) {
      v.fromBufferAttribute(a.position, i).toArray(at, base * 3)
      v.fromBufferAttribute(a.normal, i).normalize().toArray(normals, base * 3)
      for (let k = 0; k < 4; k++) flows[base * 4 + k] = a[HAIR_TANGENT_ATTR].getComponent(i, k)
    }
    return lawnOf(index, first, at, flows, (i) => onHead(s, i))
  })
  const whole = lawns.reduce((n, l) => n + l.area, 0)
  // Patches of 5 mm, or as wide as the points of a lighter model stand apart, or a strand would lose the head between them.
  const rooted = new Set(lawns.flatMap((l) => l.tris)).size
  const apart = Math.sqrt(whole / 2 / Math.max(rooted, 1))
  const scalp = new Scalp(at, normals, flows, Math.min(0.014 / metres, Math.max(0.005 / metres, apart)))
  return sources.map((source, i) => {
    const share = lawns[i].area / whole
    return share > 0 ? sow(source, lawns[i], scalp, at, { ...growth, laid: Math.round(growth.laid * share), loose: Math.round(growth.loose * share) }, metres, i + 1) : null
  })
}

type Lawn = { tris: number[]; sums: number[]; area: number; first: number }

// Triangles that are all hair, and how much of it each is, so that strands stand evenly.
function lawnOf(index: THREE.BufferAttribute | null, first: number, at: Float32Array, flows: Float32Array, onHead: (point: number) => boolean): Lawn {
  const tris: number[] = [], sums: number[] = []
  const [p, q, r] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  let area = 0
  if (!index) return { tris, sums, area, first }
  for (let i = 0; i < index.count; i += 3) {
    const c = [first + index.getX(i), first + index.getX(i + 1), first + index.getX(i + 2)]
    if (c.some((n) => flows[n * 4 + 3] < 0.85 || !onHead(n - first))) continue
    p.fromArray(at, c[0] * 3); q.fromArray(at, c[1] * 3).sub(p); r.fromArray(at, c[2] * 3).sub(p)
    const size = q.cross(r).length()
    if (!(size > 0)) continue
    tris.push(...c)
    sums.push((area += size))
  }
  return { tris, sums, area, first }
}

function sow(source: THREE.BufferGeometry, { tris, sums, area, first: base }: Lawn, scalp: Scalp, at: Float32Array, growth: Growth, metres: number, seed: number): THREE.BufferGeometry | null {
  const a = source.attributes
  const [p, v] = [new THREE.Vector3(), new THREE.Vector3()]
  const rand = random(seed)
  const unit = 1 / metres
  const want = growth.laid + growth.loose
  const rows = STEPS + 1
  const room = want * rows * SIDES
  const position = new Float32Array(room * 3), normal = new Float32Array(room * 3)
  const tangent = new Float32Array(room * 4), proxy = new Float32Array(room * 4), strand = new Float32Array(room * 3)
  const root = new Uint32Array(room)
  const corners: number[] = []
  let made = 0
  const line = Array.from({ length: rows }, () => ({ at: new THREE.Vector3(), out: new THREE.Vector3() }))
  const [head, along, side, bend] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  for (let s = 0; s < want; s++) {
    const loose = s >= growth.laid
    const pick = rand() * area
    let lo = 0, hi = sums.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (sums[mid] < pick) lo = mid + 1
      else hi = mid
    }
    let [b, c] = [rand(), rand()]
    if (b + c > 1) [b, c] = [1 - b, 1 - c]
    const [i0, i1, i2] = [tris[lo * 3], tris[lo * 3 + 1], tris[lo * 3 + 2]]
    head.fromArray(at, i0 * 3).multiplyScalar(1 - b - c).addScaledVector(p.fromArray(at, i1 * 3), b).addScaledVector(p.fromArray(at, i2 * 3), c)
    if (!scalp.read(head) || scalp.flow.lengthSq() < 1e-9) continue
    along.copy(scalp.flow).normalize()
    const long = growth.length * unit * (loose ? 0.35 + 0.65 * rand() : 0.3 + 0.5 * rand())
    const step = long / STEPS
    // A few stand well clear and most hardly do.
    const top = (loose ? growth.lift * (0.15 + 0.85 * rand() ** 2.2) : 0.0008 + 0.0014 * rand()) * unit
    const wander = (rand() - 0.5) * (loose ? 0.24 : 0.05)
    const curl = (rand() - 0.5) * (loose ? 0.16 : 0.02)
    // Most loose hairs rise and lie down again. The rest end in the air.
    const back = rand() < 0.65
    let gone = 0, n = 0
    for (; n < rows; n++) {
      const on = scalp.read(head)
      const t = n / STEPS
      if (on) {
        // The root is in the hair. A loose strand leaves it along an arc, and a laid one stays close.
        const off = loose ? top * Math.sin((back ? t : t * 0.55) * Math.PI) : top * Math.sin(Math.PI * (0.15 + 0.7 * t))
        const least = off - (n ? 0 : 0.0015 * unit)
        head.addScaledVector(scalp.out, loose ? Math.max(least - scalp.height, -step * 0.2) : least - scalp.height)
        line[n].out.copy(scalp.out)
      } else line[n].out.copy(line[Math.max(0, n - 1)].out)
      line[n].at.copy(head)
      // Out of reach of the head there is nothing to bend it back, and it would run on straight as a wire.
      if (!on) break
      // Past the hairline it hangs a little way over the skin.
      if (scalp.hair < 0.5) gone += step
      if (gone > growth.hang * (loose ? 1 : 0.35) * unit) { n++; break }
      if (scalp.flow.lengthSq() > 1e-9) {
        bend.copy(scalp.flow).normalize()
        if (bend.dot(along) > -0.2) along.lerp(bend, 0.5)
      }
      along.addScaledVector(side.crossVectors(line[n].out, along), wander * 0.5 + curl * Math.sin(t * 5 + s)).normalize()
      head.addScaledVector(along, step)
    }
    if (n < 4) continue
    const tone = loose ? 0.95 + 0.5 * rand() : 0.62 + 1.05 * rand() ** 1.4
    // In metres, for a skin's own bones may carry its size.
    const half = growth.width * 0.5 * (loose ? 0.7 : 0.7 + 0.6 * rand())
    const first = made
    for (let k = 0; k < n; k++) {
      v.copy(line[Math.min(k + 1, n - 1)].at).sub(line[Math.max(k - 1, 0)].at).normalize()
      // Whole for most of its length, and drawn to a point.
      const thin = Math.min(1, (1 - k / (n - 1)) * 2.4) * half
      for (let e = 0; e < SIDES; e++, made++) {
        line[k].at.toArray(position, made * 3)
        line[k].out.toArray(normal, made * 3)
        line[k].out.toArray(proxy, made * 4)
        v.toArray(tangent, made * 4)
        tangent[made * 4 + 3] = 1
        strand.set([(e ? 1 : -1) * thin, tone, loose ? 1 : 0], made * 3)
        root[made] = i0 - base
      }
      if (k) {
        const o = first + (k - 1) * 2
        corners.push(o, o + 1, o + 2, o + 2, o + 1, o + 3)
      }
    }
  }
  if (!made) return null
  const geometry = new THREE.BufferGeometry()
  const set = (name: string, list: Float32Array, size: number) => geometry.setAttribute(name, new THREE.BufferAttribute(list.slice(0, made * size), size))
  set("position", position, 3)
  set("normal", normal, 3)
  set(HAIR_TANGENT_ATTR, tangent, 4)
  set(HAIR_PROXY_ATTR, proxy, 4)
  set("strand", strand, 3)
  // It moves as the point it grows from does.
  for (const name of ["skinIndex", "skinWeight"]) {
    const from = a[name]
    if (!from) continue
    const out = name === "skinIndex" ? new Uint16Array(made * from.itemSize) : new Float32Array(made * from.itemSize)
    for (let i = 0; i < made; i++) for (let k = 0; k < from.itemSize; k++) out[i * from.itemSize + k] = from.getComponent(root[i], k)
    geometry.setAttribute(name, new THREE.BufferAttribute(out, from.itemSize))
  }
  geometry.setIndex(corners)
  return geometry
}

/** The strands' own copy of the material under them, plain: a line cannot carry a map. */
export function strandMaterial<M extends THREE.MeshStandardMaterial>(source: M, { color }: Growth): M {
  const m = source.clone() as M
  m.name = "strands"
  m.map = m.normalMap = m.metalnessMap = m.roughnessMap = m.aoMap = null
  m.color.set(color)
  m.vertexColors = false
  m.metalness = 0
  m.roughness = 0.9
  // The ribbon is turned to the eye as it is drawn, so its face is always the front.
  m.side = THREE.FrontSide
  // Finer than a pixel for most of its length, so it is laid over what is behind it by how much of the pixel it covers.
  // It keeps its depth where it covers enough, or the lens would blur it with whatever is far behind.
  m.transparent = true
  m.alphaTest = 0.22
  return m
}

type Shader = { vertexShader: string; fragmentShader: string }

// Each ribbon is widened across the line of sight, with room for its edges to fade. Once strands are far finer than a
// pixel there is nothing to see, and they fold up.
export function patchStrands(s: Shader) {
  s.vertexShader = s.vertexShader
    .replace("#include <common>", "#include <common>\nattribute vec3 strand;\nvarying float vStrandTone;\nvarying vec2 vStrandAcross;\nvarying float vStrandCover;")
    .replace(
      "#include <project_vertex>",
      /* glsl */ `#include <project_vertex>
{
  vStrandTone = strand.y;
  float sPixel = -mvPosition.z * 2.0 / (projectionMatrix[1][1] * 1300.0);
  float sHalf = abs(strand.x);
  float sWide = sHalf + sPixel * 0.75;
  float sShow = 1.0 - step(0.0022, sPixel);
  // Where it is across the ribbon, in pixels, and how wide the hair itself is there.
  vStrandAcross = vec2(sign(strand.x) * sWide, sHalf) / max(sPixel, 1e-6);
  vStrandCover = 1.0 - smoothstep(0.0012, 0.0022, sPixel);
  vec3 sAcross = cross(normalize(mvPosition.xyz), vHairTangentView);
  float sLong = length(sAcross);
  if (sLong > 1e-4) mvPosition.xyz += sAcross / sLong * sign(strand.x) * sWide * sShow;
  gl_Position = projectionMatrix * mvPosition;
}`
    )
  s.fragmentShader = s.fragmentShader
    .replace("#include <common>", "#include <common>\nvarying float vStrandTone;\nvarying vec2 vStrandAcross;\nvarying float vStrandCover;")
    .replace(
      "#include <map_fragment>",
      `#include <map_fragment>
diffuseColor.rgb *= vStrandTone;
{
  float sAt = abs(vStrandAcross.x), sR = vStrandAcross.y;
  diffuseColor.a *= clamp(min(sR, sAt + 0.5) - max(-sR, sAt - 0.5), 0.0, 1.0) * vStrandCover;
}`
    )
}

/** Grows strands on every mesh under a figure that has hair, each beside the one it grows from. `dress` finishes its material. */
export function growStrands(meshes: readonly THREE.Mesh[], growth: Growth, metres: number, dress: (mesh: THREE.Mesh) => THREE.Material): THREE.Mesh[] {
  const grown: THREE.Mesh[] = []
  const heads = meshes.filter((m) => m.visible && meshHasHairAttributes(m))
  const made = strandGeometries(heads.map((m) => m.geometry), growth, metres, (s, i) => {
    // Leather painted like hair is taken for it, so only what the head carries grows any.
    const mesh = heads[s]
    if (!(mesh instanceof THREE.SkinnedMesh)) return true
    const { skinIndex, skinWeight } = mesh.geometry.attributes
    let share = 0
    for (let k = 0; k < 4; k++) if (/head/i.test(mesh.skeleton.bones[skinIndex.getComponent(i, k)]?.name ?? "")) share += skinWeight.getComponent(i, k)
    return share > 0.6
  })
  for (const [i, mesh] of heads.entries()) {
    const geometry = made[i]
    if (!geometry) continue
    let hair: THREE.Mesh
    if (mesh instanceof THREE.SkinnedMesh) {
      const skinned = new THREE.SkinnedMesh(geometry, dress(mesh))
      skinned.bindMode = mesh.bindMode
      skinned.bind(mesh.skeleton, mesh.bindMatrix)
      hair = skinned
    } else hair = new THREE.Mesh(geometry, dress(mesh))
    hair.name = "strands"
    hair.position.copy(mesh.position)
    hair.quaternion.copy(mesh.quaternion)
    hair.scale.copy(mesh.scale)
    hair.userData.castId = mesh.userData.castId
    hair.receiveShadow = true
    hair.frustumCulled = false
    // Nothing is picked by a hair.
    hair.raycast = () => {}
    mesh.parent?.add(hair)
    grown.push(hair)
  }
  return grown
}
