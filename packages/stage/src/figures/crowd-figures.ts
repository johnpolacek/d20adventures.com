import * as THREE from "three"
import { clone } from "three/addons/utils/SkeletonUtils.js"
import { disposePropObject } from "../hand-props"
import { hash01 } from "../kit/rng"
import { type SharedUniforms, stageMaterial } from "../materials/atmosphere"
import { served } from "../served"
import type { CrowdPerson } from "./crowd"
import { loadModel } from "./gltf"
import { idleTiming } from "./idle"
import type { PawnKind } from "./pawns"
import { figureFolder } from "./ref"
import { contactTexture } from "./standees"

// `mirrored: false` on every body keeps them out of still water's reflection, for a crowd that stands back from the edge.
// `walk` is the pace of the body's own walk in metres a second, so it can walk among them. Without it, it only stands.
// `own`: every other one of this body wears the clothes it was made in, and the rest a dye. Without it all are dyed.
export type CrowdFigures = { id: string; height: number; walk?: number; kinds: PawnKind[]; mirrored?: false; own?: true }[]
type Point = { x: number; z: number }
// `stride` is how far one turn of the walk carries them, in the body's own metres. None: they only stand.
type Body = { root: THREE.Group; idle: THREE.AnimationClip; walk?: THREE.AnimationClip; stride: number; floor: number; height: number }
type Extra = { person: CrowdPerson; id: string; height: number; seed: number; distance: number; dye: number | null }
export const crowdLimits = { mobile: 6, balanced: 12, high: 22, ultra: 28 }
// How many of one body may stand near at once, and how far apart. More bodies to choose from means fewer of each.
export const copiesOf = (bodies: number) => (bodies >= 9 ? 2 : 3)
const APART = 5
const cloth = [0x995442, 0x457079, 0xa78045, 0x586743, 0x754662, 0x525b82]
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

// Assign once, independent of shot, party movement and load order. Spread repeated faces apart.
export function assignExtras(people: CrowdPerson[], figures: CrowdFigures) {
  const extras: Extra[] = []
  const worn = new Map<string, number>()
  people.forEach((person, seed) => {
    const choices = figures.filter(f => f.kinds.includes(person.kind))
    if (!choices.length) return
    let best = -1, pick = choices[0]
    for (const [i, choice] of choices.entries()) {
      let gap = 10
      for (const other of extras) if (other.id === choice.id) gap = Math.min(gap, distance(person, other.person))
      const score = gap + hash01(7 * seed + i)
      if (score > best) {
        pick = choice
        best = score
      }
    }
    const n = worn.get(pick.id) ?? 0
    worn.set(pick.id, n + 1)
    const dye = pick.own && n % 2 === 0 ? null : cloth[Math.floor(hash01(seed + 101) * cloth.length)]
    extras.push({ person, id: pick.id, height: pick.height, seed, distance: Infinity, dye })
  })
  return extras
}

export function nearbyExtras(extras: Extra[], party: Point[], focus: Point | null, visible: (p: CrowdPerson) => boolean, limit: number, walks: (id: string) => boolean = () => false) {
  if (!limit) return []
  const copies = copiesOf(new Set(extras.map(e => e.id)).size)
  const spread = copies < 3 ? APART : 2.8
  const candidates: Extra[] = []
  for (const e of extras) {
    const p = e.person
    if (!visible(p) || (p.walk && !walks(e.id))) continue
    let d = Infinity
    for (const hero of party) d = Math.min(d, distance(p, hero))
    if (d < 0.85) continue
    // A close view can cut away to a stall before anyone walks to it.
    if (focus) d = Math.min(d, distance(p, focus))
    const staying = p.vis === "model"
    if (d > (staying ? 12.6 : 12)) continue
    e.distance = d
    candidates.push(e)
  }
  const score = (e: Extra) => e.distance - (e.person.vis === "model" ? 0.5 : 0)
  const chosen: Extra[] = []
  const counts = new Map<string, number>()
  for (const e of candidates.sort((a, b) => score(a) - score(b))) {
    // The scattered crowd and the gate line can occupy the same patch of ground.
    const n = counts.get(e.id) ?? 0
    if (n >= copies || chosen.some(c => distance(c.person, e.person) < (c.id === e.id ? spread : 0.68))) continue
    chosen.push(e)
    counts.set(e.id, n + 1)
    if (chosen.length === limit) break
  }
  return chosen
}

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
  return { root, idle, walk, stride: walk && pace ? walk.duration * pace : 0, floor: box.min.y, height: box.max.y - box.min.y }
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
  private fit = new THREE.Vector3()
  private materials: THREE.Material[] = []
  private seed = -1
  private phase = 0
  constructor(private body: Body, shared: SharedUniforms) {
    this.root = clone(body.root)
    this.mixer = new THREE.AnimationMixer(this.root)
    this.action = this.mixer.clipAction(body.idle).play()
    if (body.walk) this.walking = this.mixer.clipAction(body.walk).play().setEffectiveWeight(0)
    const dress = (src: THREE.Material) => {
      const m = stageMaterial(src.clone(), shared, "crowd-cloth", shader => {
        shader.uniforms.uDye = { value: this.dye }
        shader.uniforms.uDyed = this.dyed
        shader.uniforms.uFit = { value: this.fit }
        shader.vertexShader = "varying float vCrowdY;\n" + shader.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>
          vCrowdY = (modelMatrix * vec4(transformed, 1.)).y;`)
        shader.fragmentShader = "varying float vCrowdY; uniform vec3 uDye, uFit; uniform float uDyed;\n" + shader.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>
          if (uFit.z > 0. && fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711,.00584)))) < uFit.z) discard;
          float h = (vCrowdY - uFit.x) / uFit.y;
          vec3 c = diffuseColor.rgb;
          float fabric = smoothstep(.14,.32,h) * (1. - smoothstep(.72,.82,h));
          float skin = step(c.b,c.g) * step(c.g,c.r) * smoothstep(.13,.32,c.r);
          float luma = dot(c,vec3(.213,.715,.072));
          diffuseColor.rgb = mix(c, uDye * (luma / dot(uDye,vec3(.213,.715,.072))), .73 * uDyed * fabric * (1. - skin));`)
      })
      this.materials.push(m)
      return m
    }
    this.root.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return
      o.frustumCulled = false
      o.receiveShadow = true
      o.material = Array.isArray(o.material) ? o.material.map(dress) : dress(o.material)
    })
  }
  pose(e: Extra, time: number) {
    const p = e.person
    const height = e.height * p.s
    const scale = height / this.body.height
    this.fit.set(p.y, height, p.cf ?? 0)
    this.root.position.set(p.x, p.y - this.body.floor * scale, p.z)
    this.root.rotation.y = p.ry
    this.root.scale.setScalar(scale)
    if (this.seed !== e.seed) {
      this.seed = e.seed
      if (e.dye !== null) this.dye.setHex(e.dye)
      this.dyed.value = e.dye === null ? 0 : 1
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
  readonly active = new Map<CrowdPerson, Slot>()
  private bodies = new Map<string, Body>()
  private slots = new Map<Body, Slot[]>()
  private extras: Extra[]
  // Who each person is, and what they wear, for the card that stands for them further off.
  readonly bodyOf = new Map<CrowdPerson, { id: string; height: number; dye: number | null }>()
  private disposed = false
  private elapsed = 0
  private cast: Point[] = []
  private shadowMatrix = new THREE.Matrix4()
  private shadows = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0, alphaMap: contactTexture(), transparent: true, opacity: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    Math.max(...Object.values(crowdLimits))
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
  async load() {
    const ids = new Set(this.extras.map(e => e.id))
    await Promise.all([...ids].flatMap(id => [1, 2].map(async level => {
      try {
        const body = await loadBody(id, level, this.figures.find(f => f.id === id)?.walk)
        if (this.disposed) disposePropObject(body.root)
        else this.bodies.set(`${id}/${level}`, body)
      } catch {
        // Keep the other detail level or the original crowd card.
      }
    })))
    this.extras = this.extras.filter(e => this.bodies.has(e.id + "/1") || this.bodies.has(e.id + "/2"))
  }
  update(party: Point[], focus: Point | null, visible: (p: CrowdPerson) => boolean, limit: number, dt: number, cast: Point[] = party) {
    this.elapsed += dt
    this.cast = limit ? cast : []
    // Nobody of the crowd stands in someone the story is about.
    const free = (p: CrowdPerson) => visible(p) && !cast.some(c => distance(p, c) < 0.85)
    const walks = (id: string) => !!(this.bodies.get(id + "/1") ?? this.bodies.get(id + "/2"))?.walk
    const selected = nearbyExtras(this.extras, party, focus, free, limit, walks)
    const used = new Map<Body, number>()
    this.active.clear()
    for (const e of selected) {
      const level = e.distance <= 6 ? 1 : 2
      const body = this.bodies.get(`${e.id}/${level}`) ?? this.bodies.get(`${e.id}/${3 - level}`)
      if (!body) continue
      const index = used.get(body) ?? 0
      const pool = this.slots.get(body) ?? []
      let slot = pool[index]
      if (!slot) {
        slot = new Slot(body, this.shared)
        pool.push(slot)
        this.slots.set(body, pool)
      }
      if (!slot.root.parent) this.group.add(slot.root)
      slot.root.visible = true
      slot.pose(e, this.elapsed)
      used.set(body, index + 1)
      this.active.set(e.person, slot)
    }
    for (const [body, pool] of this.slots) {
      for (let i = used.get(body) ?? 0; i < pool.length; i++) pool[i].root.removeFromParent()
    }
  }
  // A flat bystander must not cut through a hero or a model on a neighbouring mark.
  overlaps(p: CrowdPerson) {
    for (const c of this.cast) if (distance(p, c) < 0.85) return true
    for (const other of this.active.keys()) {
      if (Math.abs(p.y - other.y) < 0.5 && distance(p, other) < 0.68) return true
    }
    return false
  }
  updateShadows() {
    let index = 0
    for (const p of this.active.keys()) {
      const size = p.s * (1 - (p.cf ?? 0))
      this.shadowMatrix.makeScale(size, 1, 0.8 * size).setPosition(p.x, p.y + 0.01, p.z)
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
