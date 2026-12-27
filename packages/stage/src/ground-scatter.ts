import * as THREE from "three"
import type { Footprint } from "./builders/types"
import type { GroundEdges } from "./ground-edges"
import { hash01, type Rand } from "./kit/rng"
import { type SharedUniforms, stageMaterial } from "./materials/atmosphere"
import { grass } from "./materials/nature"
import { TIERS, type TierName } from "./quality"
import type { GroundSpec, SetSpec } from "./spec/set"
import { onFootprint } from "./spec/walk"
import { Floor } from "./surface"

// The small litter on a set's ground: pebbles, tufts, fallen leaves, straw and chips, gathered where wind and feet
// leave it. It is only drawn. Nothing walks round it, hides behind it, hears it underfoot or finds it on a floor plan,
// and it casts no shadow. Every tier draws a share of the same scatter, so a change of tier never moves a piece.

type Litter = GroundSpec["scatter"][number]
type Kind = Litter["kind"]
const MOST = Math.max(...Object.values(TIERS).map((t) => t.scatter))
// Pieces of one kind, on the tier that draws the most.
const LIMIT = 9000

export interface GroundScatter {
  group: THREE.Group
  setTier(tier: TierName): void
  dispose(): void
}

export interface Placed {
  x: number
  y: number
  z: number
  normal: THREE.Vector3
  yaw: number
  size: number
  shade: number
}

// Soft value noise a few strides across, which draws the litter into drifts.
function drift(x: number, z: number, seed: number) {
  const ix = Math.floor(x), iz = Math.floor(z)
  const fx = x - ix, fz = z - iz
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz)
  const h = (i: number, j: number) => hash01(Math.imul(ix + i, 73856093) ^ Math.imul(iz + j, 19349663) ^ seed)
  return (h(0, 0) * (1 - u) + h(1, 0) * u) * (1 - v) + (h(0, 1) * (1 - u) + h(1, 1) * u) * v
}

/** Where one kind of litter falls. The order is random, so its first half is a thinner scatter of the whole. */
export function placeLitter(litter: Litter, ground: GroundSpec, edges: GroundEdges, floor: Floor, bare: Floor, footprints: readonly Footprint[], rand: Rand): Placed[] {
  const [x0, z0, x1, z1] = ground.box
  const tries = Math.round((x1 - x0) * (z1 - z0) * litter.density * MOST)
  const seed = Math.floor(rand(0, 0x7fffffff))
  const placed: Placed[] = []
  // A big box would try for minutes. It gets a thinner scatter.
  for (let i = 0; i < Math.min(tries, 400_000) && placed.length < LIMIT; i++) {
    const x = rand(x0, x1), z = rand(z0, z1), keep = rand()
    const { near, wall } = edges.at(x, z)
    if (near < 0.035) continue
    const gathered = Math.exp(-wall / 0.28)
    const open = THREE.MathUtils.smoothstep(drift(x * 0.55, z * 0.55, seed) * 0.7 + drift(x * 2.1, z * 2.1, seed + 1) * 0.3, 0.42, 0.78)
    // A drift lies thickest by the wall it was blown against.
    if (keep > (1 - litter.edge) * open + litter.edge * gathered * (0.25 + 0.75 * open)) continue
    if (onFootprint(footprints, x, z)) continue
    const on = bare.sample(x, z, ground.level, 0.3, 0.3)
    if (!on) continue
    // A rug or a step lies over the ground here.
    const top = floor.sample(x, z, on.y, 0.4, 0.02)
    if (top && top.y > on.y + 0.002) continue
    placed.push({ x, y: on.y, z, normal: on.normal, yaw: rand(0, Math.PI * 2), size: litter.size * rand(0.55, 1.35), shade: rand() })
  }
  return placed
}

const SHAPES: Record<Kind, () => THREE.BufferGeometry> = {
  // A river stone, sunk a third into the dirt.
  pebble: () => {
    const g = new THREE.IcosahedronGeometry(0.026, 0)
    g.scale(1.25, 0.62, 0.9)
    return g.translate(0, 0.006, 0)
  },
  // A shard with five broken sides, tipped a little on its edge.
  chip: () => {
    const rim = [[0.04, 0.004], [0.013, 0.026], [-0.027, 0.02], [-0.036, -0.009], [0.009, -0.025]]
    const at: number[] = []
    const tip = (x: number, z: number) => 0.013 + x * 0.16 + z * 0.1
    rim.forEach(([x, z], i) => {
      const [u, w] = rim[(i + 1) % 5]
      at.push(0, tip(0, 0), 0, u, tip(u, w), w, x, tip(x, z), z)
      at.push(x, tip(x, z), z, u, tip(u, w), w, x * 1.06, -0.004, z * 1.06, u, tip(u, w), w, u * 1.06, -0.004, w * 1.06, x * 1.06, -0.004, z * 1.06)
    })
    return mesh(at, at.map((_, i) => i).slice(0, at.length / 3))
  },
  // A curled leaf: two halves folded up from the vein, and a tip that lifts.
  leaf: () => mesh([0, 0.004, -0.03, 0.017, 0.013, 0, 0, 0.003, 0.004, -0.017, 0.012, 0.002, 0.003, 0.016, 0.034], [0, 1, 2, 0, 2, 3, 2, 1, 4, 3, 2, 4]),
  // One stalk, bent where a boot broke it.
  straw: () =>
    mesh(
      [-0.052, 0.003, 0.0018, -0.052, 0.003, -0.0018, 0.008, 0.007, 0.0022, 0.008, 0.007, -0.0022, 0.044, 0.003, 0.0205, 0.046, 0.003, 0.0172],
      [0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5]
    ),
  // Bent blades from one root. `uv.y` runs from root to tip, as the grass material reads it.
  tuft: () => {
    const at: number[] = [], uv: number[] = [], index: number[] = []
    for (let b = 0; b < 16; b++) {
      const yaw = b * 2.4 + hash01(b) * 0.7
      const [c, s] = [Math.cos(yaw), Math.sin(yaw)]
      const tall = 0.06 + 0.11 * hash01(b + 20) ** 1.5, lean = 0.02 + 0.075 * hash01(b + 40), root = 0.035 * hash01(b + 60), w = 0.0056
      const i = at.length / 3
      const shade = hash01(b + 80)
      for (const [t, half] of [[0, w], [0.55, w * 0.8]]) {
        const out = root + lean * t * t
        at.push(c * out - s * half, tall * t, s * out + c * half, c * out + s * half, tall * t, s * out - c * half)
        uv.push(shade, t, shade, t)
      }
      at.push(c * (root + lean), tall, s * (root + lean))
      uv.push(shade, 1)
      index.push(i, i + 1, i + 2, i + 1, i + 3, i + 2, i + 2, i + 3, i + 4)
    }
    return mesh(at, index, uv)
  },
}

function mesh(at: number[], index: number[], uv?: number[]) {
  const g = new THREE.BufferGeometry()
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3))
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv ?? new Array((at.length / 3) * 2).fill(0), 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

function litterMaterial(shared: SharedUniforms, kind: Kind, colors: string[], rand: Rand) {
  if (kind === "tuft") return grass({ shared, rand }, "ground:tuft", { base: colors[0], tip: colors[1] ?? colors[0] })
  const flat = kind === "leaf" || kind === "straw"
  const m = new THREE.MeshStandardMaterial({ name: `ground:${kind}`, color: "#ffffff", roughness: 0.94, metalness: 0, side: flat ? THREE.DoubleSide : THREE.FrontSide })
  return stageMaterial(m, shared, "ground-litter")
}

export function scatterGround(
  spec: Pick<SetSpec, "ground" | "materials">,
  edges: GroundEdges,
  statics: readonly THREE.Mesh[],
  floor: Floor,
  footprints: readonly Footprint[],
  shared: SharedUniforms,
  rand: Rand
): GroundScatter | null {
  const ground = spec.ground
  if (!ground?.scatter.length) return null
  const own = new Set(ground.materials)
  const bare = new Floor(statics.filter((m) => own.has((m.material as THREE.Material).name)), spec.materials)
  const group = new THREE.Group()
  group.name = "ground-scatter"
  const up = new THREE.Vector3(0, 1, 0)
  const q = new THREE.Quaternion(), turn = new THREE.Quaternion()
  const m = new THREE.Matrix4()
  const at = new THREE.Vector3(), size = new THREE.Vector3()
  const color = new THREE.Color()
  ground.scatter.forEach((litter, n) => {
    const r = rand.fork(`${litter.kind}/${n}`)
    const placed = placeLitter(litter, ground, edges, floor, bare, footprints, r)
    if (!placed.length) return
    const pieces = new THREE.InstancedMesh(SHAPES[litter.kind](), litterMaterial(shared, litter.kind, litter.colors, r), placed.length)
    placed.forEach((p, i) => {
      q.setFromUnitVectors(up, p.normal).multiply(turn.setFromAxisAngle(up, p.yaw))
      pieces.setMatrixAt(i, m.compose(at.set(p.x, p.y, p.z), q, size.setScalar(p.size)))
      // Grass takes its colours from its own material.
      if (litter.kind !== "tuft") pieces.setColorAt(i, color.set(litter.colors[Math.floor(p.shade * litter.colors.length)]).multiplyScalar(0.72 + 0.5 * ((p.shade * 7.3) % 1)))
    })
    pieces.name = `ground:${litter.kind}`
    pieces.receiveShadow = true
    pieces.castShadow = false
    // Drawn only: a click goes through it to the ground.
    pieces.raycast = () => {}
    pieces.matrixAutoUpdate = false
    pieces.computeBoundingSphere()
    pieces.userData.total = placed.length
    group.add(pieces)
  })
  if (!group.children.length) return null
  return {
    group,
    setTier(tier) {
      for (const o of group.children) (o as THREE.InstancedMesh).count = Math.round((o.userData.total * TIERS[tier].scatter) / MOST)
    },
    dispose() {
      group.removeFromParent()
      for (const o of group.children as THREE.InstancedMesh[]) {
        o.geometry.dispose()
        ;(o.material as THREE.Material).dispose()
        o.dispose()
      }
    },
  }
}
