import * as THREE from "three"
import { clone } from "three/addons/utils/SkeletonUtils.js"
import { disposePropObject } from "../hand-props"
import { hash01 } from "../kit/rng"
import { type SharedUniforms, stageMaterial } from "../materials/atmosphere"
import { served } from "../served"
import type { CrowdPerson } from "./crowd"
import { DYE_BAND, DYE_GLSL, type DyeBand } from "./dye"
import { loadModel } from "./gltf"
import { idleTiming } from "./idle"
import type { PawnKind } from "./pawns"
import { figureFolder } from "./ref"
import { contactTexture } from "./standees"

// `mirrored: false` on every body keeps them out of still water's reflection, for a crowd that stands back from the edge.
// `walk` is the pace of the body's own walk in metres a second, so it can walk among them. Without it, it only stands.
// `own`: every other one of this body wears the clothes it was made in, and the rest a dye. "always" is a uniform, never
// dyed. Without it all are dyed. `masked`: their face is covered, so they may look like someone on the cast.
// `dye`: where on its height its clothes run, hem to collar.
export type CrowdFigures = { id: string; height: number; walk?: number; kinds: PawnKind[]; mirrored?: false; own?: true | "always"; masked?: boolean; dye?: DyeBand }[]
type Point = { x: number; z: number }
// `stride` is how far one turn of the walk carries them, in the body's own metres. None: they only stand.
type Body = { root: THREE.Group; idle: THREE.AnimationClip; walk?: THREE.AnimationClip; stride: number; floor: number; height: number; draws: number; triangles: number }
type Extra = { person: CrowdPerson; id: string; height: number; seed: number; distance: number; dye: number | null; band: DyeBand }
export const crowdLimits = { mobile: 6, balanced: 60, high: 60, ultra: 60 }
// The draw calls a frame may hold, a little under the budget of 300. The crowd takes what the rest of the scene leaves.
const FRAME_CALLS = 285
const CROWD_CALLS = [12, 170]
// The same for triangles, under the budget of 2.5 million. At the least a dozen light models stand.
const FRAME_TRIANGLES = 2_480_000
const CROWD_TRIANGLES = [80_000, Infinity]
// How many of the crowd's meshes, or of their triangles, the frame has room for. Each may be drawn several times, for a shadow or a reflection, and
// some of those passes run only every other frame, so the dearest of the last few frames counts. The answer holds until it
// is well off, or whoever stands at its edge would flicker between flat and model.
export class CrowdBudget {
  private frames: { scene: number; times: number }[] = []
  private held = Infinity
  constructor(private frame = FRAME_CALLS, private crowd = CROWD_CALLS, private sway = 6) {}
  // `calls` is the last frame's draw calls, of which `drawn` were the crowd's `meshes`.
  next(calls: number, drawn: number, meshes: number) {
    this.frames.push({ scene: calls - drawn, times: meshes ? Math.max(1, drawn / meshes) : 1 })
    if (this.frames.length > 6) this.frames.shift()
    const scene = Math.max(...this.frames.map(f => f.scene))
    const times = Math.max(...this.frames.map(f => f.times))
    const room = Math.min(this.crowd[1], Math.max(this.crowd[0], this.frame - scene)) / times
    if (!(Math.abs(room - this.held) < this.sway)) this.held = room
    return this.held
  }
}
// How far from the lens, or from a hero in a view from afar, somebody is still worth a model.
const REACH = 26
const PARTY_REACH = 12
// Somebody seen to change between flat and 3D does it over this many seconds, the one dissolving into the other. Only so
// many at once stay behind as models to be dissolved, for each is drawn beside those who took their place.
const BLEND = 0.4
const LEAVING = 16
// The lens has cut, and not travelled, when it stands this many metres from where it was a frame ago.
const CUT = 1.5
// The full model is for whoever fills a good part of the frame.
const CLOSE = 5
const cloth = [0x995442, 0x457079, 0xa78045, 0x586743, 0x754662, 0x525b82]
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

// Assign once, independent of shot, party movement and load order. The same face stands far from itself, nobody is worn
// much oftener than the rest who could stand there, and two of one body near each other wear different dyes.
export function assignExtras(people: CrowdPerson[], figures: CrowdFigures) {
  const extras: Extra[] = []
  const worn = new Map<string, Extra[]>()
  people.forEach((person, seed) => {
    const choices = figures.filter(f => f.kinds.includes(person.kind))
    if (!choices.length) return
    const share = choices.reduce((n, f) => n + (worn.get(f.id)?.length ?? 0), 0) / choices.length
    let best = -Infinity, pick = choices[0]
    for (const [i, choice] of choices.entries()) {
      const same = worn.get(choice.id) ?? []
      let gap = 10
      for (const other of same) gap = Math.min(gap, distance(person, other.person))
      const score = gap + hash01(7 * seed + i) - (4 * (same.length - share)) / (share + 1)
      if (score > best) {
        pick = choice
        best = score
      }
    }
    const same = worn.get(pick.id) ?? []
    let dye: number | null = null
    if (pick.own !== "always" && !(pick.own && same.length % 2 === 0)) {
      let far = -Infinity
      for (const [i, colour] of cloth.entries()) {
        let gap = 14
        for (const other of same) if (other.dye === colour) gap = Math.min(gap, distance(person, other.person))
        gap += hash01(11 * seed + i)
        if (gap > far) {
          far = gap
          dye = colour
        }
      }
    }
    const extra = { person, id: pick.id, height: pick.height, seed, distance: Infinity, dye, band: pick.dye ?? DYE_BAND }
    extras.push(extra)
    worn.set(pick.id, [...same, extra])
  })
  return extras
}

const stays = (p: CrowdPerson) => p.vis === "model" || (p.vis === "blend" && !!p.rising)

// Who stands as a model: the nearest to the lens, as many as the tier and the frame's draw calls and triangles allow.
export function nearbyExtras(extras: Extra[], eye: Point & { y: number }, party: Point[], visible: (p: CrowdPerson) => boolean, limit: number, body: { walks?: (id: string) => boolean; draws?: (id: string) => number; budget?: number; triangles?: (e: Extra) => number; triangleBudget?: number } = {}) {
  if (!limit) return []
  const candidates: Extra[] = []
  for (const e of extras) {
    const p = e.person
    if (!visible(p) || (p.walk && !body.walks?.(e.id))) continue
    const spare = stays(p) ? 0.6 : 0
    const d = Math.hypot(p.x - eye.x, p.y + 0.9 - eye.y, p.z - eye.z)
    if (d > REACH + spare && !party.some(hero => distance(p, hero) < PARTY_REACH + spare)) continue
    e.distance = d
    candidates.push(e)
  }
  // Whoever is a model already stays one until somebody is clearly nearer.
  const score = (e: Extra) => e.distance - (stays(e.person) ? 0.5 : 0)
  const chosen: Extra[] = []
  let left = body.budget ?? Infinity
  let leftTriangles = body.triangleBudget ?? Infinity
  for (const e of candidates.sort((a, b) => score(a) - score(b))) {
    // The scattered crowd and the gate line can occupy the same patch of ground.
    if (chosen.some(c => distance(c.person, e.person) < 0.68 && Math.abs(c.person.y - e.person.y) < 0.5)) continue
    left -= body.draws?.(e.id) ?? 1
    leftTriangles -= body.triangles?.(e) ?? 0
    if (left < 0 || leftTriangles < 0) break
    chosen.push(e)
    if (chosen.length === limit) break
  }
  return chosen
}

const trianglesOf = (m: THREE.Mesh) => (m.geometry.index ?? m.geometry.attributes.position).count / 3

async function loadBody(id: string, level: number, pace?: number): Promise<Body> {
  const { scene: root, animations } = await loadModel(served(`${figureFolder(id)}/lod${level}.glb`))
  const idle = animations.find(c => c.name === "Idle")
  if (!idle?.duration) {
    disposePropObject(root)
    throw new Error(`Missing Idle for ${id}`)
  }
  const walk = pace ? animations.find(c => c.name === "Walk" && c.duration > 0) : undefined
  const mixer = new THREE.AnimationMixer(root)
  mixer.clipAction(idle).play()
  mixer.update(0)
  root.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(root, true)
  mixer.uncacheRoot(root)
  let draws = 0, triangles = 0
  root.traverse(o => {
    if (!(o instanceof THREE.Mesh)) return
    draws += Array.isArray(o.material) ? o.material.length : 1
    triangles += trianglesOf(o)
  })
  return { draws, triangles, root, idle, walk, stride: walk && pace ? walk.duration * pace : 0, floor: box.min.y, height: box.max.y - box.min.y }
}

// Geometry and maps belong to the source. A slot owns just its pose and clothes.
class Slot {
  root: THREE.Object3D
  private mixer: THREE.AnimationMixer
  private action: THREE.AnimationAction
  private walking?: THREE.AnimationAction
  private stepped = 0
  private from = new THREE.Vector2()
  private dye = new THREE.Color()
  private dyed = { value: 0 }
  private fit = new THREE.Vector4(0, 1, 0, 1)
  private band = { value: new THREE.Vector2(...DYE_BAND) }
  private materials: THREE.Material[] = []
  private seed = -1
  private phase = 0
  constructor(readonly body: Body, shared: SharedUniforms, tally: (triangles: number) => void, reflect?: (m: THREE.MeshStandardMaterial) => void) {
    this.root = clone(body.root)
    this.mixer = new THREE.AnimationMixer(this.root)
    this.action = this.mixer.clipAction(body.idle).play()
    if (body.walk) this.walking = this.mixer.clipAction(body.walk).play().setEffectiveWeight(0)
    const dress = (src: THREE.Material) => {
      const m = stageMaterial(src.clone(), shared, "crowd-cloth", shader => {
        shader.uniforms.uDye = { value: this.dye }
        shader.uniforms.uDyed = this.dyed
        shader.uniforms.uFit = { value: this.fit }
        shader.uniforms.uBand = this.band
        shader.vertexShader = "varying float vCrowdY;\n" + shader.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>
          vCrowdY = (modelMatrix * vec4(transformed, 1.)).y;`)
        shader.fragmentShader = "varying float vCrowdY; uniform vec3 uDye; uniform vec4 uFit; uniform vec2 uBand; uniform float uDyed;\n" + DYE_GLSL + shader.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
          // The same grain as the flat cards dissolve by (cards.ts), so where one is gone the other shows.
          if (uFit.z > 0. || uFit.w < 1.) {
            float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
            if (grain < uFit.z || grain >= uFit.w) discard;
          }
          if (uDyed > 0.) diffuseColor.rgb = crowdDye(diffuseColor.rgb, uDye, (vCrowdY - uFit.x) / uFit.y, uBand);`)
      })
      if (reflect && m instanceof THREE.MeshStandardMaterial) {
        reflect(m)
        m.metalness = Math.min(m.metalness, 0.8)
        // Duller than it is painted, or a helmet close under a lamp glows.
        m.roughness = Math.max(2 * m.roughness, 0.6)
        m.normalScale.setScalar(0.7)
      }
      this.materials.push(m)
      return m
    }
    this.root.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return
      o.frustumCulled = false
      o.receiveShadow = true
      const triangles = trianglesOf(o)
      o.onBeforeRender = o.onBeforeShadow = () => tally(triangles)
      o.material = Array.isArray(o.material) ? o.material.map(dress) : dress(o.material)
    })
  }
  pose(e: Extra, time: number) {
    const p = e.person
    const height = e.height * p.s
    const scale = height / this.body.height
    this.fit.set(p.y, height, p.cf ?? 0, p.mix ?? 1)
    this.root.position.set(p.x, p.y - this.body.floor * scale, p.z)
    this.root.rotation.y = p.ry
    this.root.scale.setScalar(scale)
    if (this.seed !== e.seed) {
      this.seed = e.seed
      if (e.dye !== null) this.dye.setHex(e.dye)
      this.dyed.value = e.dye === null ? 0 : 1
      this.band.value.set(...e.band)
      const timing = idleTiming(String(e.seed), { duration: this.body.idle.duration })
      this.action.timeScale = timing.pace
      this.phase = timing.time
    }
    // Keep the same pose when the person changes detail or returns to view in a different slot.
    const on = p.walk && this.walking ? 1 : 0
    this.action.setEffectiveWeight(1 - on)
    if (this.walking) {
      this.walking.setEffectiveWeight(on)
      // The feet go by the ground covered, so they never slide. A slot given to someone else starts from where they are.
      const gone = Math.hypot(p.x - this.from.x, p.z - this.from.y)
      if (gone < 1) this.stepped += gone / scale
      this.from.set(p.x, p.z)
      this.walking.time = (this.stepped / this.body.stride) * this.body.walk!.duration % this.body.walk!.duration
    }
    this.action.time = (this.phase + time * this.action.timeScale) % this.body.idle.duration
    this.mixer.update(0)
  }
  get mix() {
    return this.fit.w
  }
  fade(amount: number) {
    this.fit.z = amount
    this.root.visible = amount < 1
  }
  dispose() {
    this.root.removeFromParent()
    this.root.traverse(o => { if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose() })
    for (const m of this.materials) m.dispose()
    this.mixer.uncacheRoot(this.root)
  }
}

export class CrowdModels {
  readonly group = new THREE.Group()
  // Everybody with a model, and of them who is on the way back to flat.
  readonly active = new Map<CrowdPerson, Slot>()
  // How a uniform reflects its surroundings, set before they load. Steel shows by what it reflects, as the cast's does
  // (models.ts), and the sky alone leaves a guard black. Cloth keeps to the sky, or it would glow in the shade.
  reflect?: (m: THREE.MeshStandardMaterial) => void
  // How much of a change between flat and 3D goes by in this frame, 0 to 1.
  step = 1
  private eye = new THREE.Vector3(Infinity, 0, 0)
  private bodies = new Map<string, Body>()
  private slots = new Map<Body, Slot[]>()
  private asked = new Set<string>()
  private room = new CrowdBudget()
  private triangleRoom = new CrowdBudget(FRAME_TRIANGLES, CROWD_TRIANGLES, 15_000)
  private extras: Extra[]
  // Who each person is, and what they wear, for the card that stands for them further off.
  readonly bodyOf = new Map<CrowdPerson, { id: string; height: number; dye: number | null; band: DyeBand }>()
  private disposed = false
  private elapsed = 0
  private cast: Point[] = []
  private shadowMatrix = new THREE.Matrix4()
  // The way the sun throws a shadow along the ground, or nothing where no sun shines.
  private lee = new THREE.Vector2()
  private shadows = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0, alphaMap: contactTexture(), transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    Math.max(...Object.values(crowdLimits)) + LEAVING
  )
  constructor(people: CrowdPerson[], private figures: CrowdFigures, private shared: SharedUniforms) {
    this.group.name = "crowd-figures"
    if (figures.length && figures.every(f => f.mirrored === false)) this.group.userData.noMirror = true
    this.shadows.count = 0
    this.shadows.frustumCulled = false
    this.group.add(this.shadows)
    this.extras = assignExtras(people, figures)
    for (const e of this.extras) this.bodyOf.set(e.person, e)
  }
  private async fetch(id: string, level: number) {
    const key = `${id}/${level}`
    if (this.asked.has(key)) return
    this.asked.add(key)
    try {
      const body = await loadBody(id, level, this.figures.find(f => f.id === id)?.walk)
      if (this.disposed) disposePropObject(body.root)
      else this.bodies.set(key, body)
    } catch {
      // Keep the other detail level or the crowd card.
    }
  }
  // The light models of everybody. The full one of a body is fetched when somebody first stands close (`update`), since
  // two dozen of them would hold a gigabyte of pictures.
  async load() {
    await Promise.all([...new Set(this.extras.map(e => e.id))].map(id => this.fetch(id, 2)))
    this.extras = this.extras.filter(e => this.bodies.has(e.id + "/2"))
  }
  // The draw calls the crowd has taken since `update`, every pass counted, and their triangles.
  drawn = 0
  private drawnTriangles = 0
  // How many meshes stand.
  get meshes() {
    let n = 0
    for (const slot of this.active.values()) if (slot.root.visible) n += slot.body.draws
    return n
  }
  private get triangles() {
    let n = 0
    for (const slot of this.active.values()) if (slot.root.visible) n += slot.body.triangles
    return n
  }
  update(eye: THREE.Vector3, party: Point[], visible: (p: CrowdPerson) => boolean, limit: number, frame: { calls: number; triangles: number }, dt: number, cast: Point[] = party) {
    const budget = this.room.next(frame.calls, this.drawn, this.meshes)
    const triangleBudget = this.triangleRoom.next(frame.triangles, this.drawnTriangles, this.triangles)
    this.drawn = this.drawnTriangles = 0
    this.elapsed += dt
    // How much of the change from flat to 3D goes by in this frame. All of it when the picture cuts.
    const step = this.step = dt > 0 && this.eye.distanceTo(eye) < CUT ? dt / BLEND : 1
    this.eye.copy(eye)
    this.cast = limit ? cast : []
    // Nobody of the crowd stands in someone the story is about.
    const free = (p: CrowdPerson) => visible(p) && !cast.some(c => distance(p, c) < 0.85)
    const light = (id: string) => this.bodies.get(id + "/2")
    const close = (e: Extra) => e.distance <= CLOSE + (this.active.get(e.person)?.body === this.bodies.get(e.id + "/1") ? 0.5 : 0)
    const bodyFor = (e: Extra) => (close(e) && this.bodies.get(e.id + "/1")) || light(e.id)!
    const selected = nearbyExtras(this.extras, eye, party, free, limit, { walks: id => !!light(id)?.walk, draws: id => light(id)?.draws ?? 1, budget, triangles: e => bodyFor(e).triangles, triangleBudget })
    const wants = selected.map(e => {
      if (close(e)) void this.fetch(e.id, 1)
      return { e, body: bodyFor(e) }
    })
    // Everybody keeps the slot they had, so their steps carry on. The rest take what is free.
    const before = new Map(this.active)
    const taken = new Set<Slot>()
    this.active.clear()
    for (const { e, body } of wants) {
      const slot = before.get(e.person)
      // Someone who was not in the picture has nothing to change from.
      const p = e.person
      p.mix = p.vis === "card" || p.vis === "blend" ? Math.min(1, (p.mix ?? 0) + step) : 1
      p.rising = true
      if (slot?.body !== body) continue
      taken.add(slot)
      this.active.set(e.person, slot)
    }
    // Whoever is flat from now on keeps their model until it has dissolved.
    const wanted = new Set(wants.map(w => w.e.person))
    const leaving = this.extras.filter(e => !wanted.has(e.person) && before.has(e.person) && (e.person.mix ?? 1) - step > 0 && visible(e.person))
    if (leaving.length > LEAVING) leaving.sort((a, b) => a.distance - b.distance).length = LEAVING
    for (const e of leaving) {
      const slot = before.get(e.person)!
      e.person.mix = (e.person.mix ?? 1) - step
      e.person.rising = false
      taken.add(slot)
      this.active.set(e.person, slot)
      slot.pose(e, this.elapsed)
    }
    for (const { e, body } of wants) {
      let slot = this.active.get(e.person)
      if (!slot) {
        const pool = this.slots.get(body) ?? []
        slot = pool.find(s => !taken.has(s))
        if (!slot) {
          slot = new Slot(body, this.shared, (triangles) => {
            this.drawn++
            this.drawnTriangles += triangles
          }, this.figures.find(f => f.id === e.id)?.own === "always" ? this.reflect : undefined)
          pool.push(slot)
          this.slots.set(body, pool)
        }
        taken.add(slot)
        this.active.set(e.person, slot)
      }
      if (!slot.root.parent) this.group.add(slot.root)
      slot.root.visible = true
      slot.pose(e, this.elapsed)
    }
    for (const pool of this.slots.values()) for (const slot of pool) if (!taken.has(slot)) slot.root.removeFromParent()
  }
  // A flat bystander must not cut through a hero or a model on a neighbouring mark.
  overlaps(p: CrowdPerson) {
    for (const c of this.cast) if (distance(p, c) < 0.85) return true
    for (const other of this.active.keys()) {
      if (Math.abs(p.y - other.y) < 0.5 && distance(p, other) < 0.68) return true
    }
    return false
  }
  shadeFrom([x, , z]: readonly [number, number, number]) {
    this.lee.set(-x, -z).normalize()
  }
  // The sun's shadow of somebody is that of the peg that stands for them, which leaves the ground under its hem in light.
  // A soft patch from their feet to where it starts joins the two.
  updateShadows() {
    const { x, y } = this.lee
    const sunny = x !== 0 || y !== 0
    let index = 0
    for (const p of this.active.keys()) {
      const size = p.s * (1 - (p.cf ?? 0)) * (p.mix ?? 1)
      if (sunny) {
        const [long, wide, off] = [1.3 * size, 0.85 * size, 0.15 * size]
        this.shadowMatrix.set(x * long, 0, -y * wide, p.x + x * off, 0, 1, 0, p.y + 0.01, y * long, 0, x * wide, p.z + y * off, 0, 0, 0, 1)
      } else this.shadowMatrix.makeScale(size, 1, 0.8 * size).setPosition(p.x, p.y + 0.01, p.z)
      this.shadows.setMatrixAt(index++, this.shadowMatrix)
    }
    this.shadows.count = index
    this.shadows.instanceMatrix.needsUpdate = true
  }
  dispose() {
    this.disposed = true
    this.shadows.dispose()
    this.shadows.geometry.dispose()
    this.shadows.material.dispose()
    for (const pool of this.slots.values()) for (const slot of pool) slot.dispose()
    for (const body of this.bodies.values()) disposePropObject(body.root)
    this.active.clear()
    this.slots.clear()
    this.bodies.clear()
  }
}
