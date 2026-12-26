import * as THREE from "three"
import type { Rand } from "../kit/rng"
import { hash01 } from "../kit/rng"
import type { SharedUniforms } from "../materials/atmosphere"
import type { MaskCommon } from "../render/character-mask"
import { CardLayer, type CardPerson, type CrowdLibrary } from "./cards"
import { type CrowdFigures, CrowdModels } from "./crowd-figures"
import { ACCENT, buildPawnGeometries, CLOTH, MILITARY, MILITARY_ACCENT, PAWN_KINDS, type PawnKind, pawnMaterial, TABARD } from "./pawns"

export type CrowdMode = "procedural" | "cards" | "hybrid"

// A polyline walked at constant speed: `loop` jumps back to the start at the end, `pingpong` turns around.
export interface WalkerSeed {
  path: [number, number][]
  mode: "loop" | "pingpong"
  speed: number
  d: number
  lat: number
}
export interface PersonSeed {
  kind: PawnKind
  // The crowd group this person came from, when the group has an id (a loop takes its people from there).
  group?: string
  x: number
  y?: number
  z: number
  ry: number
  s?: number
  walker?: WalkerSeed
}

class PathSampler {
  seg: { ax: number; az: number; dx: number; dz: number; d0: number; len: number }[] = []
  length = 0
  constructor(pts: [number, number][]) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i]
      const [bx, bz] = pts[i + 1]
      const len = Math.hypot(bx - ax, bz - az)
      if (len < 1e-4) continue
      this.seg.push({ ax, az, dx: (bx - ax) / len, dz: (bz - az) / len, d0: this.length, len })
      this.length += len
    }
  }
  at(d: number) {
    d = THREE.MathUtils.clamp(d, 0, this.length)
    const s = this.seg.find((q) => d <= q.d0 + q.len) || this.seg[this.seg.length - 1]
    const t = d - s.d0
    return { x: s.ax + s.dx * t, z: s.az + s.dz * t, dx: s.dx, dz: s.dz }
  }
}

interface Walker {
  path: PathSampler
  mode: "loop" | "pingpong"
  speed: number
  d: number
  lat: number
}
export interface CrowdPerson extends CardPerson {
  kind: PawnKind
  i: number
  card: boolean
  // "blend": on the way between flat and 3D, and drawn as both.
  vis: "pawn" | "card" | "model" | "blend" | "none"
  // How far that way they are, 0 flat and 1 not, and whether they are becoming a model.
  mix?: number
  rising?: boolean
  // Out of sight because someone stands on their very spot.
  hid?: boolean
  walker?: Walker
}
interface KindSlots {
  mesh: THREE.InstancedMesh
  geo: THREE.BufferGeometry
  iP: THREE.InstancedBufferAttribute
  slot: Person[]
  active: number
  dirty: boolean
}

type Person = CrowdPerson

export interface CrowdOptions {
  figures?: CrowdFigures
  seeds: PersonSeed[]
  rand: Rand
  camera: THREE.PerspectiveCamera
  shared: SharedUniforms
  library: CrowdLibrary | null
  mode: CrowdMode
  cardRadius: number
  maxAnisotropy: number
  signal?: AbortSignal
}

// The crowd: every person is drawn as a procedural pawn, an illustrated card or a nearby model. Only while a card dissolves
// into a model, or back, are they two at once.
// Pawn instances are kept compact (the visible ones first, mesh.count cuts off the rest) so hiding a pawn
// removes its vertex cost too, not just its pixels.
export class Crowd {
  group = new THREE.Group()
  people: Person[] = []
  walkers: Person[] = []
  groups = new Map<string, Person[]>()
  kinds = new Map<PawnKind, KindSlots>()
  cards: CardLayer | null
  models?: CrowdModels
  mode: CrowdMode
  private near: number
  private far: number
  private shallow = true
  private matricesDirty = true
  private dummy = new THREE.Object3D()
  private dir = new THREE.Vector3()
  private frustum = new THREE.Frustum()
  private ball = new THREE.Sphere()
  private projScreen = new THREE.Matrix4()
  private shadowBakeSaved: { counts: Map<PawnKind, number>; cardsVis: boolean } | null = null
  private material: THREE.Material
  private geos: Record<PawnKind, THREE.BufferGeometry>

  constructor(private o: CrowdOptions) {
    this.mode = o.library ? o.mode : "procedural"
    this.near = o.cardRadius
    this.far = o.cardRadius + 6
    this.group.name = "crowd"
    this.geos = buildPawnGeometries(true)
    this.material = pawnMaterial(o.shared)
    const { rand } = o
    const byKind = new Map<PawnKind, Person[]>()
    for (const seed of o.seeds) {
      const p: Person = {
        kind: seed.kind,
        x: seed.x,
        y: seed.y ?? 0,
        z: seed.z,
        ry: seed.ry,
        s: seed.s ?? rand(0.93, 1.07) * (seed.kind === "child" ? rand(0.9, 1.2) : 1),
        walk: seed.walker ? 1 : 0,
        cv: 0,
        cflip: 1,
        cphase: 0,
        ctint: [1, 1, 1],
        cs: -1,
        i: -1,
        card: false,
        vis: "pawn",
      }
      if (seed.walker) {
        const path = new PathSampler(seed.walker.path)
        if (path.length > 0.5) {
          p.walker = { path, mode: seed.walker.mode, speed: seed.walker.speed, d: seed.walker.d * path.length, lat: seed.walker.lat }
          this.walkers.push(p)
        } else p.walk = 0
      }
      this.people.push(p)
      if (seed.group) {
        const g = this.groups.get(seed.group) ?? []
        g.push(p)
        this.groups.set(seed.group, g)
      }
      const list = byKind.get(p.kind) ?? []
      list.push(p)
      byKind.set(p.kind, list)
    }
    const col = new THREE.Color()
    for (const kind of PAWN_KINDS) {
      const list = byKind.get(kind)
      if (!list?.length) continue
      const geo = this.geos[kind]
      const n = list.length
      const iA = new Float32Array(n * 3)
      const iB = new Float32Array(n * 3)
      const iPArr = new Float32Array(n * 4)
      const mesh = new THREE.InstancedMesh(geo, this.material, n)
      mesh.castShadow = mesh.receiveShadow = true
      mesh.name = `pawns:${kind}`
      const iP = new THREE.InstancedBufferAttribute(iPArr, 4).setUsage(THREE.DynamicDrawUsage)
      const military = MILITARY.has(kind)
      list.forEach((p, i) => {
        col
          .set(military ? rand.pick(TABARD) : rand.pick(CLOTH))
          .multiplyScalar(rand(0.6, 0.95))
          .toArray(iA, i * 3)
        col
          .set(military ? rand.pick(MILITARY_ACCENT) : rand.pick(ACCENT))
          .multiplyScalar(rand(0.6, 0.9))
          .toArray(iB, i * 3)
        iPArr.set([rand(), p.walk, rand(0, 1) ** 1.5, rand(0.85, 1.15)], i * 4)
        p.i = i
        this.writePawnMatrix(mesh, p)
      })
      geo.setAttribute("iA", new THREE.InstancedBufferAttribute(iA, 3))
      geo.setAttribute("iB", new THREE.InstancedBufferAttribute(iB, 3))
      geo.setAttribute("iP", iP)
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      mesh.frustumCulled = false
      this.kinds.set(kind, { mesh, geo, iP, slot: list.slice(), active: n, dirty: false })
      this.group.add(mesh)
    }
    if (o.figures?.length) {
      this.models = new CrowdModels(this.people, o.figures, o.shared)
      this.group.add(this.models.group)
    }
    for (const walker of this.walkers) this.stepWalker(walker, 0)

    // Card variants come from a stateless hash of each person's index, so the world's random stream is untouched.
    this.cards = o.library ? new CardLayer(o.library, this.people.length, o.camera, o.shared) : null
    if (this.cards && o.library) {
      const byId = new Map(o.library.meta.variants.map((v, i) => [v.id, i]))
      this.people.forEach((p, n) => {
        const table = Object.entries(o.library!.meta.kinds[p.kind] ?? {}).filter(([id]) => byId.has(id))
        if (!table.length) table.push([o.library!.meta.variants[0].id, 1])
        const total = table.reduce((a, [, w]) => a + w, 0)
        let r = hash01(n * 4 + 1) * total
        let id = table[0][0]
        for (const [k, w] of table) {
          if ((r -= w) < 0) {
            id = k
            break
          }
        }
        const b = 0.93 + hash01(n * 4 + 2) * 0.14
        const hj = (hash01(n * 4 + 3) - 0.5) * 0.07
        p.cv = byId.get(id) ?? 0
        p.cflip = hash01(n * 4) < 0.5 ? 1 : -1
        p.cphase = hash01(n * 4 + 7)
        p.ctint = [b * (1 + hj), b, b * (1 - hj)]
        // A library made from the figures themselves has a card of the very body this person is near by.
        const body = this.models?.bodyOf.get(p)
        const same = body && byId.get(body.id)
        if (body && same !== undefined) {
          p.cv = same
          p.cflip = 1
          p.ctint = [1, 1, 1]
          p.cown = true
          p.cband = body.band
          if (body.dye !== null) p.cdye = col.setHex(body.dye).toArray() as [number, number, number]
        }
      })
      this.group.add(this.cards.mesh)
      if (this.mode !== "procedural") this.ensureAtlas()
    }
  }

  get count() {
    return this.people.length
  }
  get cardCount() {
    return this.cards?.n ?? 0
  }
  maskProxy(common: MaskCommon, keep: number) {
    return this.cards ? this.cards.maskProxy(common, keep) : null
  }
  setRadius(r: number) {
    this.near = r
    this.far = r + 6
  }
  setMode(m: CrowdMode) {
    this.mode = this.cards ? m : "procedural"
    if (this.mode !== "procedural") this.ensureAtlas()
  }
  private ensureAtlas() {
    if (!this.cards || this.cards.ready || this.cards.loading) return
    this.cards.load(this.o.maxAnisotropy, this.o.signal).catch((err) => {
      console.error("[stage] crowd atlas failed; staying procedural", err)
      this.mode = "procedural"
    })
  }
  whenAtlasSettled(): Promise<void> {
    if (!this.cards || this.mode === "procedural") return Promise.resolve()
    this.ensureAtlas()
    return this.cards.whenReady()
  }

  private writePawnMatrix(mesh: THREE.InstancedMesh, p: Person) {
    const d = this.dummy
    d.position.set(p.x, p.y, p.z)
    d.rotation.set(0, p.ry, 0)
    d.scale.setScalar(p.s)
    d.updateMatrix()
    mesh.setMatrixAt(p.i, d.matrix)
  }
  private swapSlots(K: KindSlots, a: number, b: number) {
    if (a === b) return
    const swapRange = (arr: ArrayLike<number> & { [i: number]: number }, i: number, j: number, n: number) => {
      for (let k = 0; k < n; k++) {
        const t = arr[i + k]
        arr[i + k] = arr[j + k]
        arr[j + k] = t
      }
    }
    swapRange(K.mesh.instanceMatrix.array as Float32Array, a * 16, b * 16, 16)
    swapRange(K.geo.attributes.iA.array as Float32Array, a * 3, b * 3, 3)
    swapRange(K.geo.attributes.iB.array as Float32Array, a * 3, b * 3, 3)
    swapRange(K.iP.array as Float32Array, a * 4, b * 4, 4)
    const pa = K.slot[a]
    const pb = K.slot[b]
    K.slot[a] = pb
    K.slot[b] = pa
    pa.i = b
    pb.i = a
    K.dirty = true
  }
  private hidePawn(p: Person) {
    const K = this.kinds.get(p.kind)!
    this.swapSlots(K, p.i, K.active - 1)
    K.active--
    K.mesh.count = K.active
    K.mesh.visible = K.active > 0
    K.dirty = true
  }
  private showPawn(p: Person) {
    const K = this.kinds.get(p.kind)!
    this.swapSlots(K, p.i, K.active)
    K.active++
    K.mesh.count = K.active
    K.mesh.visible = true
    ;(K.iP.array as Float32Array)[p.i * 4 + 1] = p.walk
    this.writePawnMatrix(K.mesh, p)
    K.dirty = true
  }
  private setVis(p: Person, want: Person["vis"]) {
    if (want === p.vis) return
    if (p.vis === "pawn") this.hidePawn(p)
    const card = want === "card" || want === "blend"
    if (p.card && !card) this.cards!.remove(p)
    p.vis = want
    if (want === "pawn") this.showPawn(p)
    else if (card && !p.card) this.cards!.add(p)
    p.card = card
  }

  // Temporarily exposes every crowd member as a 3D pawn (un-culled) for a one-time static shadow bake,
  // then restores the camera-frustum-culled representation for the main pass.
  beginStaticShadowBake() {
    if (this.shadowBakeSaved) return
    const counts = new Map<PawnKind, number>()
    for (const [kind, K] of this.kinds) {
      counts.set(kind, K.mesh.count)
      K.mesh.count = K.slot.length
      K.mesh.visible = K.slot.length > 0
    }
    const cardsVis = this.cards ? this.cards.mesh.visible : false
    if (this.cards) this.cards.mesh.visible = false
    this.shadowBakeSaved = { counts, cardsVis }
  }
  endStaticShadowBake() {
    const saved = this.shadowBakeSaved
    if (!saved) return
    this.shadowBakeSaved = null
    for (const [kind, K] of this.kinds) {
      const c = saved.counts.get(kind) ?? K.active
      K.mesh.count = c
      K.mesh.visible = c > 0
    }
    if (this.cards) this.cards.mesh.visible = saved.cardsVis
  }

  // Called once a frame after the camera has moved: swap only the people whose representation changed.
  // Hybrid: cards within the radius while the camera looks across the crowd; pawns beyond it or from steep views.
  // When `cull` is true, people outside the camera frustum are hidden from both pawn and card buffers (0 vertex cost).
  updateLOD(camera: THREE.PerspectiveCamera, cull = true, nearby?: {
    party: { x: number; z: number }[]
    cast: { x: number; z: number }[]
    limit: number
    // What the last frame drew.
    frame: { calls: number; triangles: number }
    dt: number
  }) {
    const cards = this.cards
    const cardsReady = !!cards?.ready
    if (cull || this.models) {
      camera.updateMatrixWorld()
      this.projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      this.frustum.setFromProjectionMatrix(this.projScreen)
    }
    if (cardsReady) {
      camera.getWorldDirection(this.dir)
      const down = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(-this.dir.y, -1, 1)))
      this.shallow = down < (this.shallow ? 40 : 35)
    }
    const cp = camera.position
    const all = cardsReady && this.mode === "cards"
    const off = !cardsReady || this.mode === "procedural"
    const n2 = this.near * this.near
    const f2 = this.far * this.far
    if (this.models && nearby) {
      const visible = (p: Person) => {
        // Whoever shows at all at the edge of the frame counts, or they would stand there flat.
        this.ball.center.set(p.x, p.y + 0.9 * p.s, p.z)
        this.ball.radius = p.s
        return (p.x - cp.x) ** 2 + (p.y + 1.1 - cp.y) ** 2 + (p.z - cp.z) ** 2 > 1.21 && this.frustum.intersectsSphere(this.ball)
      }
      this.models.update(cp, nearby.party, visible, off ? 0 : nearby.limit, nearby.frame, nearby.dt, nearby.cast)
    }
    const planes = this.frustum.planes
    for (const p of this.people) {
      if (cull) {
        const py = p.y + 0.9 * p.s
        const pr = 1.6 * p.s
        let inside = true
        for (let k = 0; k < 6; k++) {
          const pl = planes[k]
          if (pl.normal.x * p.x + pl.normal.y * py + pl.normal.z * p.z + pl.constant < -pr) {
            inside = false
            break
          }
        }
        if (!inside) {
          if (p.vis !== "none") this.setVis(p, "none")
          p.hid = false
          p.mix = 0
          continue
        }
      }
      if (this.models?.active.has(p)) {
        this.setVis(p, (p.mix ?? 1) < 1 ? "blend" : "model")
        if (p.card) this.cards!.fade(p)
        continue
      }
      const step = this.models?.step ?? 1
      if (this.models?.overlaps(p)) {
        p.mix = p.card ? Math.min(1, (p.mix ?? 0) + step) : 1
        p.hid = p.mix === 1
        this.setVis(p, p.hid ? "none" : "blend")
        if (p.card) this.cards!.fade(p)
        continue
      }
      p.hid = false
      if (p.mix) p.mix = Math.max(0, p.mix - step)
      let wantCard: boolean
      if (off) wantCard = false
      else if (all) wantCard = true
      else {
        const dx = p.x - cp.x
        const dy = p.y + 0.9 - cp.y
        const dz = p.z - cp.z
        const d2 = dx * dx + dy * dy + dz * dz
        wantCard = this.shallow && d2 < (p.card ? f2 : n2)
      }
      const fading = p.vis === "blend"
      const wantVis = !wantCard ? "pawn" : p.mix ? "blend" : "card"
      if (wantVis !== p.vis) this.setVis(p, wantVis)
      if (p.card && (fading || p.mix)) this.cards!.fade(p)
    }
  }

  // Anyone standing between the camera and the one it frames fades from view, as a third-person game fades a wall:
  // whoever would cover the subject, from the lens to a step in front of them, and in a close view anyone in the near
  // part of the frame, so it has a clear foreground. Wide and high views hide no one. `step` is how much of the fade one frame
  // takes.
  occlude(camera: THREE.PerspectiveCamera, focus: THREE.Vector3, step: number) {
    const cards = this.cards
    if (!cards?.ready) return
    const c = camera.position
    const fx = focus.x - c.x
    const fz = focus.z - c.z
    const len = Math.hypot(fx, fz)
    const close = len > 1.2 && len < 14 && c.y < 4
    for (const p of this.people) {
      if (!p.card && p.vis !== "model" && p.vis !== "blend") continue
      let want = 0
      if (close) {
        const px = p.x - c.x
        const pz = p.z - c.z
        const along = (px * fx + pz * fz) / len
        if (along > 0.2 && along < len - 0.7) {
          const lat = Math.abs(px * fz - pz * fx) / len
          const top = p.y + (p.kind === "child" ? 1.2 : 1.7) * p.s
          const sight = c.y + (focus.y - c.y) * (along / len)
          const covers = lat < 0.3 + (0.35 * along) / len && top > sight - 0.2
          const foreground = len < 7 && along < Math.min(len * 0.6, 3.5) && lat < 0.35 + along * 0.75
          if (covers || foreground) want = 1
        }
      }
      const was = p.cf ?? 0
      const now = want > was ? Math.min(want, was + step) : Math.max(want, was - step)
      if (now !== was) {
        p.cf = now
        if (p.card) cards.fade(p)
      }
      this.models?.active.get(p)?.fade(now)
    }
  }

  setPose(p: Person, x: number, z: number, ry: number, walk: number) {
    p.x = x
    p.z = z
    p.ry = ry
    if (walk !== p.walk) {
      p.walk = walk
      if (!p.card) {
        const K = this.kinds.get(p.kind)!
        ;(K.iP.array as Float32Array)[p.i * 4 + 1] = walk
        K.dirty = true
      }
    }
    if (p.card) this.cards!.write(p)
    this.writePawnMatrix(this.kinds.get(p.kind)!.mesh, p)
    this.matricesDirty = true
  }
  private stepWalker(p: Person, dt: number) {
    const w = p.walker!
    w.d += w.speed * dt
    if (w.mode === "loop") {
      if (w.d > w.path.length) w.d -= w.path.length
      if (w.d < 0) w.d += w.path.length
    } else if (w.d > w.path.length || w.d < 0) {
      w.speed = -w.speed
      w.d = THREE.MathUtils.clamp(w.d, 0, w.path.length)
    }
    const s = w.path.at(w.d)
    const sg = w.speed < 0 ? -1 : 1
    this.setPose(p, s.x - s.dz * w.lat, s.z + s.dx * w.lat, Math.atan2(s.dx * sg, s.dz * sg), 1)
  }
  // Walkers advance; call flush() afterwards (every frame, even when nothing animates) to upload what changed.
  // `still` has them stand where they are instead, since nobody is seen to walk.
  update(dt: number, still = false) {
    for (const p of this.walkers) {
      if (!still) this.stepWalker(p, dt)
      else if (p.walk) this.setPose(p, p.x, p.z, p.ry, 0)
    }
    if (this.walkers.length) this.matricesDirty = true
  }
  flush() {
    for (const K of this.kinds.values()) {
      if (this.matricesDirty || K.dirty) K.mesh.instanceMatrix.needsUpdate = true
      if (K.dirty) {
        K.geo.attributes.iA.needsUpdate = K.geo.attributes.iB.needsUpdate = K.iP.needsUpdate = true
        K.dirty = false
      }
    }
    this.matricesDirty = false
    this.models?.updateShadows()
    this.cards?.flush()
  }
  dispose() {
    for (const g of Object.values(this.geos)) g.dispose()
    for (const K of this.kinds.values()) K.mesh.dispose()
    this.material.dispose()
    this.cards?.dispose()
    this.models?.dispose()
  }
}
