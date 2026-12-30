import * as THREE from "three"
import type { z } from "zod"
import { BUILDERS } from "../builders"
import type { Anchor, BuildCtx, Footprint } from "../builders/types"
import type { PersonSeed } from "../figures/crowd"
import type { PawnKind } from "../figures/pawns"
import { Batch, DEG, M4, type Partition, resetGeometryCache, type Sink } from "../kit/geometry"
import { createRand, hashSeed, type Rand } from "../kit/rng"
import type { MaterialLibrary } from "../materials/library"
import { type CrowdGroup, LIMITS, objectEnvelope, type SetSpec, setSpecSchema } from "./set"
import { buildSight, type Sight } from "./sight"
import { BODY, footprintGap, onFootprint } from "./walk"

export class SetBuildError extends Error {
  constructor(
    public path: string,
    message: string
  ) {
    super(`${path}: ${message}`)
  }
}

export interface BuiltGeometry {
  batch: Batch
  boats: { batch: Batch; pivot: THREE.Vector3; skiff: boolean }[]
  // Each room's roof on its own, kept apart only when asked for (`roofs: true`), so the stage can take it away.
  roofs: { room: number; batch: Batch }[]
  extras: THREE.Object3D[]
  footprints: Footprint[]
  anchors: Anchor[]
  placed: number
  // What hides someone from a camera: the set's solid geometry, as built (see sight.ts). With `bank`, what is aboard.
  sight: Sight
  // All that is ashore, kept apart from the set's boat only when asked for (`bank: true`) and the set has one, so the
  // stage can take it by (src/bank.ts). Its footprints and anchors are also in the lists above.
  bank?: BuiltBank
  // Each placed object's own geometry, not its children's, kept only when asked for (`parts: true`): the check that
  // nothing floats (rest.ts) needs it, and the stage must not hold the arrays once they are on the GPU.
  parts: Part[]
}

export interface BuiltBank {
  batch: Batch
  // The ropes that hold the boat, and what is left of them once it casts off.
  moored: Batch
  cut: Batch
  extras: THREE.Object3D[]
  footprints: Footprint[]
  anchors: Anchor[]
  sight: Sight
}

export interface Part {
  path: string
  type: string
  geos: { geo: THREE.BufferGeometry; material: THREE.Material }[]
}

const ENVELOPE_KEYS = new Set(["type", "id", "at", "yaw", "materials", "cutawayRoom", "vessel"])
type Side = NonNullable<z.output<typeof objectEnvelope>["vessel"]>
// How far past the cast's ground the bank is known, in metres, since it comes that far by as the boat goes.
const GONE_BY = 40
// A roof lies out over the walls of its room by about this much.
const EAVES = 0.4
// Open-frame builders the eye sees through (a barred cage is meant to show the beast inside it, not read as a solid wall).
const SEE_THROUGH_BUILDERS = new Set(["cage", "bkCage"])

// Runs every object's builder into one Batch. Each object gets its own random stream (set seed + its path in the spec),
// its frame (`at`, `yaw`, composed with any layout above it), and a material resolver: a role resolves through the
// object's `materials` map (inherited by children), then the builder's role defaults, then the role name itself.
export function buildSetGeometry(spec: SetSpec, library: MaterialLibrary, { parts: keepParts = false, partition, float, roofs: apart = false, bank: ashore = false }: { parts?: boolean; partition?: Partition; float?: "skiffs" | "all"; roofs?: boolean; bank?: boolean } = {}): BuiltGeometry {
  const batch = new Batch(keepParts, partition)
  const hull = spec.vessel?.outline.map(([x, z]) => ({ x, z }))
  const shore = hull && ashore ? { batch: new Batch(keepParts, partition), moored: new Batch(keepParts), cut: new Batch(keepParts), extras: [] as THREE.Object3D[], footprints: [] as Footprint[], anchors: [] as Anchor[] } : undefined
  const roofs = new Map<number, Batch>()
  const boats: BuiltGeometry["boats"] = []
  let boatVertices = 0
  const parts: Part[] = []
  const footprints: Footprint[] = []
  const anchors: Anchor[] = []
  const extras: THREE.Object3D[] = []
  let placed = 0
  const _v = new THREE.Vector3()
  const _q = new THREE.Quaternion()
  const _s = new THREE.Vector3()
  const _e = new THREE.Euler()

  const toWorld = (frame: THREE.Matrix4, x: number, y: number, z: number) => _v.set(x, y, z).applyMatrix4(frame)
  // A local height as metres above the object's own ground: through the frame as `top` is, less where the ground lands,
  // so a crate on a deck is as tall as the crate, not the deck and the crate.
  const standing = (frame: THREE.Matrix4, x: number, z: number, height: number, ground: number) => toWorld(frame, x, height, z).y - ground
  const yawOf = (frame: THREE.Matrix4) => {
    frame.decompose(_v, _q, _s)
    return _e.setFromQuaternion(_q, "YXZ").y
  }
  const isBlocked = (x: number, z: number) => onFootprint(footprints, x, z)

  const roofBatch = (room: number) => {
    const found = roofs.get(room) ?? new Batch(keepParts)
    roofs.set(room, found)
    return found
  }
  const _box = new THREE.Box3()
  const _roofed = new THREE.Matrix4()
  // The room a piece roofs over: the one it hangs above, or whose walls it rests on.
  const roofOver = (geo: THREE.BufferGeometry, frame: THREE.Matrix4, matrix?: THREE.Matrix4 | null) => {
    if (!geo.boundingBox) geo.computeBoundingBox()
    const { min, max } = _box.copy(geo.boundingBox!).applyMatrix4(matrix ? _roofed.multiplyMatrices(frame, matrix) : frame)
    const x = (min.x + max.x) / 2
    const z = (min.z + max.z) / 2
    const over = (by: number) => spec.rooms.findIndex(({ box: b }) => x >= b[0] - by && x <= b[3] + by && z >= b[2] - by && z <= b[5] + by)
    const inside = over(0)
    const room = inside < 0 ? over(EAVES) : inside
    const above = spec.rooms[room]?.cutaway?.above
    return above !== undefined && min.y >= above - 1e-4 ? room : null
  }
  // Which side of the water a part is on: its own word, then what placed it, then where it stands.
  const sideOf = (own: Side | undefined, above: Side | undefined, raw: Record<string, unknown>, frame: THREE.Matrix4): Side | undefined => {
    if (!hull) return undefined
    if (own ?? above) return own ?? above
    const from = (raw.from ?? (raw.as as Record<string, unknown> | undefined)?.from) as number[] | undefined
    if (!raw.at && !from) return "ashore"
    const p = raw.at ? _v.setFromMatrixPosition(frame) : toWorld(frame, from![0], from![1], from![2])
    return within(hull, p.x, p.z) ? "aboard" : "ashore"
  }
  const lowestRoof = Math.min(...spec.rooms.map((r) => r.cutaway?.above ?? Infinity))

  function place(raw: Record<string, unknown>, parent: THREE.Matrix4, rand: Rand, path: string, depth: number, inherited: Record<string, string>, under?: number | false, above?: Side) {
    if (depth > LIMITS.depth) throw new SetBuildError(path, `layouts nest deeper than ${LIMITS.depth}`)
    if (++placed > LIMITS.placed) throw new SetBuildError(path, `more than ${LIMITS.placed} objects placed`)
    const env = objectEnvelope.safeParse(raw)
    if (!env.success) throw new SetBuildError(path, env.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; "))
    const o = env.data
    const def = BUILDERS[o.type]
    if (!def) throw new SetBuildError(path, `unknown object type "${o.type}"`)
    const rest: Record<string, unknown> = {}
    for (const k in raw) if (!ENVELOPE_KEYS.has(k)) rest[k] = raw[k]
    const params = def.params.safeParse(rest)
    if (!params.success) throw new SetBuildError(`${path} (${o.type})`, params.error.issues.map((i) => `${i.path.join(".") || "params"}: ${i.message}`).join("; "))
    const at = o.at ? (o.at.length === 2 ? [o.at[0], 0, o.at[1]] : o.at) : [0, 0, 0]
    const frame = parent.clone().multiply(M4(at[0], at[1], at[2], (o.yaw ?? 0) * DEG))
    const side = sideOf(o.vessel, above, raw, frame)
    // A cut end is there only once the boat has cast off, which only a set built with its bank apart can show.
    if (side === "cut" && !shore) return
    const land = side && side !== "aboard" ? shore : undefined
    const overrides = o.materials ? { ...inherited, ...o.materials } : inherited
    const mat = (name: string) => {
      const m = library.get(name)
      if (!m) throw new SetBuildError(`${path} (${o.type})`, `material "${name}" is not defined`)
      return m
    }
    const M = new Proxy({} as Record<string, THREE.Material>, {
      get: (_, role: string) => mat(overrides[role] ?? def.roles[role] ?? role),
      // `"nail" in M` asks for a material only some looks give, where reading it would throw.
      has: (_, role) => !!library.get(overrides[role as string] ?? def.roles[role as string] ?? (role as string)),
    })
    const worldYaw = yawOf(frame)
    // Isolate only moving hulls. Keep the same world coordinates for the
    // sight grid and floor queries as the unpartitioned bake.
    const afloat = float && (o.type === "skiff" || (float === "all" && o.type === "riverboat"))
    // A part tagged for a room's roof goes into it whole. One set as high as the roof puts in what it has up there.
    const tag = o.cutawayRoom ?? under
    if (typeof tag === "number" && !spec.rooms[tag]?.cutaway) throw new SetBuildError(path, `cutawayRoom ${tag} names no room with a cutaway`)
    const target = afloat ? new Batch() : apart && typeof tag === "number" ? roofBatch(tag) : land ? land[side === "moored" || side === "cut" ? side : "batch"] : batch
    if (afloat) boats.push({ batch: target, pivot: new THREE.Vector3().setFromMatrixPosition(frame), skiff: o.type === "skiff" })
    const whole = target.framed(frame)
    const framed: Sink =
      apart && target === batch && tag === undefined && frame.elements[13] >= lowestRoof - 1e-4
        ? {
            add: (geo, material, matrix, opts) => {
              const room = roofOver(geo, frame, matrix)
              return (room === null ? whole : roofBatch(room).framed(frame)).add(geo, material, matrix, opts)
            },
          }
        : whole
    const part: Part | null = keepParts ? { path, type: o.type, geos: [] } : null
    if (part) parts.push(part)
    const seeThrough = SEE_THROUGH_BUILDERS.has(o.type)
    const ctx: BuildCtx = {
      b:
        part || seeThrough
          ? {
              add: (geo, material, matrix, opts) => {
                const g = framed.add(geo, material, matrix, seeThrough ? { ...opts, skipSight: true } : opts)
                if (part && g) part.geos.push({ geo: g, material })
                return g
              },
            }
          : framed,
      M,
      mat: (name) => mat(overrides[name] ?? name),
      rand,
      frame,
      footprint: (x, z, hw, hd, ry = 0, top, height = top) => {
        const p = toWorld(frame, x, 0, z)
        const ground = p.y
        const fp: Footprint = { kind: "rect", x: p.x, z: p.z, hw, hd, ry: ry + worldYaw }
        if (top !== undefined) fp.top = toWorld(frame, x, top, z).y
        if (height !== undefined) fp.height = standing(frame, x, z, height, ground)
        footprints.push(fp)
        land?.footprints.push(fp)
      },
      circle: (x, z, r, height) => {
        const p = toWorld(frame, x, 0, z)
        const ground = p.y
        const fp: Footprint = { kind: "circle", x: p.x, z: p.z, r, ...(height === undefined ? {} : { height: standing(frame, x, z, height, ground) }) }
        footprints.push(fp)
        land?.footprints.push(fp)
      },
      anchor: (tag, x, y, z, meta) => {
        const p = toWorld(frame, x, y, z)
        const spot: Anchor = meta ? { tag, x: p.x, y: p.y, z: p.z, meta } : { tag, x: p.x, y: p.y, z: p.z }
        anchors.push(spot)
        land?.anchors.push(spot)
      },
      addObject: (obj) => {
        obj.applyMatrix4(frame)
        ;(land ?? { extras }).extras.push(obj)
      },
      place: (child, local, r, label) => place(child, frame.clone().multiply(local), r, `${path}/${label}`, depth + 1, overrides, tag, side),
      blocked: (x, z) => {
        const p = toWorld(frame, x, 0, z)
        return isBlocked(p.x, p.z)
      },
    }
    try {
      def.build(ctx, params.data)
    } catch (err) {
      if (err instanceof SetBuildError) throw err
      throw new SetBuildError(`${path} (${o.type})`, err instanceof Error ? err.message : String(err))
    }
    if (afloat) boatVertices += target.vertices
    let roofVertices = 0
    for (const roof of roofs.values()) roofVertices += roof.vertices
    const landVertices = shore ? shore.batch.vertices + shore.moored.vertices + shore.cut.vertices : 0
    if (batch.vertices + boatVertices + roofVertices + landVertices > LIMITS.vertices) throw new SetBuildError(path, `the set exceeds ${LIMITS.vertices.toLocaleString()} vertices`)
  }

  try {
    spec.objects.forEach((raw, i) => {
      const label = raw.id ? `objects/${i}:${raw.id}` : `objects/${i}`
      place(raw as Record<string, unknown>, new THREE.Matrix4(), createRand(hashSeed(spec.seed, "objects", raw.id ?? i)), label, 0, {})
    })
  } finally {
    resetGeometryCache()
  }
  function* entries() {
    yield* batch.entries()
    for (const boat of boats) yield* boat.batch.entries()
    for (const roof of roofs.values()) yield* roof.entries()
  }
  const ground = castGround(spec)
  const bank = shore && { ...shore, sight: buildSight(shore.batch.entries(), spec.materials, goneBy(spec, ground)) }
  return { batch, boats, roofs: [...roofs].map(([room, roof]) => ({ room, batch: roof })), extras, footprints, anchors, placed, parts, sight: buildSight(entries(), spec.materials, ground), ...(bank ? { bank } : {}) }
}

const within = (ring: readonly { x: number; z: number }[], x: number, z: number) => {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = [ring[i], ring[j]]
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside
  }
  return inside
}

// The cast's ground, and as much more of the bank as comes onto it while the boat goes out and down.
function goneBy(spec: SetSpec, [x0, z0, x1, z1]: [number, number, number, number]): [number, number, number, number] {
  const { down, out } = spec.vessel!
  const [x, z] = [down[0] * GONE_BY + out[0] * 5, down[1] * GONE_BY + out[1] * 5]
  return [x0 + Math.min(0, x), z0 + Math.min(0, z), x1 + Math.max(0, x), z1 + Math.max(0, z)]
}

// Where the cast can stand, with room for a camera about them: round the set's marks and what its own views look at,
// and no farther than the camera may go. A set with neither is taken whole.
function castGround(spec: SetSpec): [number, number, number, number] {
  const { min, max } = spec.camera
  const at = [...Object.values(spec.marks).map((m) => m.at), ...Object.values(spec.shots).map((s) => [s.target[0], s.target[2]])]
  if (!at.length) return [min[0], min[2], max[0], max[2]]
  const ROOM = 16
  return [
    Math.max(min[0], Math.min(...at.map((p) => p[0])) - ROOM),
    Math.max(min[2], Math.min(...at.map((p) => p[1])) - ROOM),
    Math.min(max[0], Math.max(...at.map((p) => p[0])) + ROOM),
    Math.min(max[2], Math.max(...at.map((p) => p[1])) + ROOM),
  ]
}

// ── Crowd population from the spec's groups ──────────────────────────────────
type Mix = Partial<Record<PawnKind, number>>
function pickKind(rand: Rand, mix: Mix): PawnKind {
  const entries = Object.entries(mix).filter(([, w]) => (w ?? 0) > 0) as [PawnKind, number][]
  if (!entries.length) return "traveler"
  const total = entries.reduce((a, [, w]) => a + w, 0)
  let r = rand(0, total)
  for (const [k, w] of entries) if ((r -= w) < 0) return k
  return entries[entries.length - 1][0]
}
function polyLength(pts: [number, number][]) {
  let L = 0
  for (let i = 0; i < pts.length - 1; i++) L += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1])
  return L
}
function pointAt(pts: [number, number][], d: number) {
  let L = 0
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i]
    const [bx, bz] = pts[i + 1]
    const len = Math.hypot(bx - ax, bz - az)
    if (d <= L + len || i === pts.length - 2) {
      const t = len > 0 ? Math.min(1, Math.max(0, (d - L) / len)) : 0
      return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, dx: len > 0 ? (bx - ax) / len : 0, dz: len > 0 ? (bz - az) / len : 1 }
    }
    L += len
  }
  return { x: pts[0][0], z: pts[0][1], dx: 0, dz: 1 }
}

// The ways down a path that go round what stands on it: a stall's awning is at head height. Each walker keeps to `lat`, to
// one side of the path, and eases off it only as far as they must. Null when their line is clear. Where nothing within
// reach is clear, as under a narrow arch, they go straight through.
const STEP_ASIDE = 1.5
const LANE = 0.1
const STRIDE = 0.4
function waysRound(pts: [number, number][], [from, to]: [number, number], footprints: Footprint[]) {
  const length = polyLength(pts)
  const n = Math.max(1, Math.ceil(length / STRIDE))
  const line = Array.from({ length: n + 1 }, (_, i) => pointAt(pts, (i / n) * length))
  // Corners are rounded, or a line beside the path would double back on itself there.
  const across = line.map((_, i) => {
    let x = 0
    let z = 0
    for (const q of line.slice(Math.max(0, i - 4), i + 5)) {
      x -= q.dz
      z += q.dx
    }
    const l = Math.hypot(x, z) || 1
    return [x / l, z / l]
  })
  const first = Math.min(from, to) - STEP_ASIDE
  const lanes = Math.ceil((Math.abs(to - from) + STEP_ASIDE * 2) / LANE) + 1
  const at = (i: number, lane: number): [number, number] => {
    const side = first + lane * LANE
    return [line[i].x + across[i][0] * side, line[i].z + across[i][1] * side]
  }
  const shut = line.map((_, i) => Array.from({ length: lanes }, (_, lane) => footprintGap(footprints, ...at(i, lane)) < BODY))
  return (lat: number): [number, number][] | null => {
    const home = Math.round((lat - first) / LANE)
    if (!shut.some((row) => row[home])) return null
    // The cheapest way through the lanes: a solid costs most, then swerving, then being off their own line.
    let cost = Array.from({ length: lanes }, (_, lane) => Math.abs(lane - home) * 10)
    const came: number[][] = []
    for (const row of shut) {
      const next: number[] = []
      const back: number[] = []
      for (let lane = 0; lane < lanes; lane++) {
        let best = Infinity
        for (let was = Math.max(0, lane - 2); was <= Math.min(lanes - 1, lane + 2); was++) {
          const c = cost[was] + (lane - was) ** 2 * 3
          if (c < best) {
            best = c
            back[lane] = was
          }
        }
        next[lane] = best + (row[lane] ? 1000 : 0) + Math.abs(lane - home)
      }
      cost = next
      came.push(back)
    }
    let lane = cost.indexOf(Math.min(...cost))
    const way: [number, number][] = []
    for (let i = n; i >= 0; i--) {
      way[i] = at(i, lane)
      lane = came[i][lane]
    }
    return way.map(([x, z], i) => {
      const [a, b] = [way[Math.max(0, i - 1)], way[Math.min(n, i + 1)]]
      return [(a[0] + 2 * x + b[0]) / 4, (a[1] + 2 * z + b[1]) / 4]
    })
  }
}

export function populateCrowd(spec: SetSpec, footprints: Footprint[], anchors: Anchor[]): PersonSeed[] {
  const crowd = spec.crowd
  if (!crowd) return []
  const seeds: PersonSeed[] = []
  const blockers: Footprint[] = [
    ...footprints,
    ...crowd.avoid.rects.map(([x, z, hw, hd, ry]) => ({ kind: "rect" as const, x, z, hw, hd, ry: ry * DEG })),
    ...crowd.avoid.circles.map(([x, z, r]) => ({ kind: "circle" as const, x, z, r })),
  ]
  const blocked = (x: number, z: number) => onFootprint(blockers, x, z)
  const resolvePath = (ref: string | [number, number][], at: string) => {
    if (Array.isArray(ref)) return ref
    const p = spec.paths[ref]
    if (!p) throw new SetBuildError(at, `unknown path "${ref}"`)
    return p as [number, number][]
  }
  crowd.groups.forEach((g: CrowdGroup, gi) => {
    const rand = createRand(hashSeed(spec.seed, "crowd", gi))
    const at = `crowd/groups/${gi}`
    switch (g.type) {
      case "scatter": {
        const [x0, z0, x1, z1] = g.area
        let n = 0
        for (let tries = 0; n < g.count && tries < g.count * 40; tries++) {
          const x = rand(x0, x1)
          const z = rand(z0, z1)
          let d = 1
          for (const { rect, factor } of g.density)
            if (x > Math.min(rect[0], rect[2]) && x < Math.max(rect[0], rect[2]) && z > Math.min(rect[1], rect[3]) && z < Math.max(rect[1], rect[3])) d *= factor
          if (rand() > d || (g.avoid && blocked(x, z))) continue
          let ry = rand(0, Math.PI * 2)
          if (g.face && rand() < g.face.share) ry = Math.atan2(g.face.toward[0] - x, g.face.toward[1] - z) + rand(-g.face.jitter, g.face.jitter) * DEG
          seeds.push({ kind: pickKind(rand, g.mix), x, z, ry })
          n++
        }
        break
      }
      case "line":
        for (let i = 0; i < g.count; i++) {
          const t = g.count === 1 ? 0.5 : i / (g.count - 1)
          seeds.push({ kind: pickKind(rand, g.mix), x: g.from[0] + (g.to[0] - g.from[0]) * t, z: g.from[1] + (g.to[1] - g.from[1]) * t, ry: g.yaw * DEG, s: g.scale })
        }
        break
      case "points":
        for (const p of g.people) seeds.push({ kind: p.kind, x: p.at[0], z: p.at[1], y: p.y, ry: p.yaw * DEG, s: p.scale })
        break
      case "path": {
        const pts = resolvePath(g.path, at)
        const L = polyLength(pts)
        let d = g.start
        for (let i = 0; i < g.count && d <= L; i++) {
          const q = pointAt(pts, d)
          const lat = rand(-g.lateral, g.lateral)
          seeds.push({ kind: pickKind(rand, g.mix), x: q.x - q.dz * lat, z: q.z + q.dx * lat, ry: Math.atan2(-q.dx, -q.dz), group: g.id })
          d += rand(g.spacing[0], g.spacing[1])
        }
        break
      }
      case "walkers": {
        const pts = resolvePath(g.path, at)
        const wayRound = waysRound(pts, g.lateral, footprints)
        for (let i = 0; i < g.count; i++) {
          const back = g.both && rand() < 0.5
          const speed = rand(g.speed[0], g.speed[1]) * (back ? -1 : 1)
          const kind = pickKind(rand, g.mix)
          const d = rand()
          const lat = rand(g.lateral[0], g.lateral[1])
          const round = wayRound(lat)
          seeds.push({ kind, x: pts[0][0], z: pts[0][1], ry: 0, walker: { path: round ?? pts, mode: g.mode, speed, d, lat: round ? 0 : lat } })
        }
        break
      }
      case "anchors":
        for (const a of anchors) {
          if (a.tag !== g.tag) continue
          seeds.push({ kind: pickKind(rand, g.mix), x: a.x + rand(-g.jitter, g.jitter), y: a.y, z: a.z + rand(-g.jitter, g.jitter) * 0.6, ry: rand(g.yaw[0], g.yaw[1]) * DEG })
        }
        break
    }
  })
  return seeds.slice(0, LIMITS.people)
}

// Parse and fully check a set without rendering it: schema, every builder's params, materials, nesting and the geometry
// budget. Runs in Node (the stub library needs no DOM); use it before publishing a generated or edited set.
export function parseSet(input: unknown): SetSpec {
  const r = setSpecSchema.safeParse(input)
  if (!r.success) throw new SetBuildError("set", r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "))
  return r.data
}
