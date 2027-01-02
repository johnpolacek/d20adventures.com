import * as THREE from "three"
import type { Floor } from "../surface"
import { fitFeet } from "./feet"
import { hipLead, leadHips, type Swing } from "./hips"
import { Face, type FaceFit, type SpeechPose } from "./face"
import type { outfit } from "./outfit"
import { handleTool, type Implement } from "./tools"
import { authoredBodyClips, BodyLanguage, type BodyCue } from "./body-language"
import { rigFor } from "./ik"
import type { ShotTargets } from "./shot"
import { type SharedUniforms, stageMaterial } from "../materials/atmosphere"
import { disposePropObject } from "../hand-props"
import type { MaskSource } from "../render/character-mask"
import { poseOncePerTick, quietBones, RestingGroup } from "../three-kit"
import { measureBody, setBack } from "../spec/body"
import { figureClips, isRigged, MOVE_NAMES, postureClip, STRIKE } from "./clips"
import { type FigureCondition, FigureConditions } from "./conditions"
import { type Armed, type HandGear, arm } from "./fight"
import { AFLOAT, isTravel, SWIMS_HIGHER, TRAVEL_GAITS, type Travel, travelFile } from "./travel"
import { type FigureGaits, type Gait, gaitShares, gaitsTogether, type Pace, sameStep, STRIDE, strideStart } from "./gaits"
import { bindDistanceSkin, useDistantSkin } from "./distance"
import { type Modelled, modelled, runsOf } from "./modelled"
import { type Kit, kitOf, lookOf } from "./kits"
import { rigid, type Worn, wear } from "./worn"
import { shadowBodies } from "./shadow-body"
import { computeGazeAngles, createGazeRig, eyeHeight, type GazeAngles, type GazeRig, type GazeTarget } from "./gaze"
import { loadModel } from "./gltf"
import { emitStageDiagnostic, errorDetails } from "../diagnostics"
import { meshHasHairAttributes } from "./hair"
import { carry, fingered, type Grasp, grasp, BOW_NOCK_TIME, type Wielded, wield } from "./hold"
import type { Burning, FlameSpec } from "../held-flames"
import { DEFAULT_IDLE_PACE, idleTiming } from "./idle"
import { prepareFigurePicking } from "./picking"
import { holdProps, leanOn, staffInHand } from "./props"
import { createFinishUniforms, type FinishUniforms, finishKey, finishOf, growHair, metresPerUnit, patchFinish, sizeFinish } from "./finish"
import { patchStrands } from "./strands"
import { dagger, reachArm, type Weapon } from "./weapons"
import { type CastMember, PALETTE_GRADE, type Standees } from "./standees"
import { isWeapon, rangedWeapon, swung, twoHanded, weaponGripClip, weaponMove, WEAPONS, type WeaponId } from "./armory"
import { patchEdgeLight } from "./edge-light"
import { type Lean, locomotionLean, swingToward, UPRIGHT } from "../traversal-motion"
import { ContactHolds } from "./contact"
import { CLIPS as CROSSING_CLIPS, type Crossing, CROSSINGS, type CrossingShape } from "./crossings"
import type { MoveKind } from "./uses"

// A cast member as a rigged, animated glTF figure in place of their standee (the `figures` flag, one figure so far: an
// experiment for the owner to judge against the cards). The standee stays built underneath: it keeps who is down and
// offstage, the patch of shade at the feet and the head point, and it shows again if the model fails to load.
//
// The figure stands where the cast member does, faces the way they face (a glTF figure faces +z, as yaw 0 does here)
// and is scaled so the top of it in its idle pose is their height. It breathes on its idle clip, flinches on its hit
// clip with the same flash a card takes, and falls on its fall clip, where a card is put down unseen.
//
// A figure rigged by the asset library (asset-library/pipeline/rig.py) carries the shared skeleton and no clips. It
// plays the written ones (clips.ts), Idle, Walk and Hit unless the spec names others, walks while its cast member
// does, and holds what its skeleton says it holds (props.ts). In a fight it plays its moves (`act`): a cut, a shot, a
// swipe, a dodge, turned toward whoever it is aimed at, with the sword or bow the move needs in its hand (weapons.ts).

export interface FigureSpec {
  face?: FaceFit
  swingWeapon?: "warhammer" | "quarterstaff"
  // Fire on something modelled into its hand, as a torch.
  flame?: FlameSpec
  // Optional adjustments to the default Shoot targets in shot.ts.
  shot?: Partial<ShotTargets>
  model: string
  farModel?: string
  // Where its moves past things are (travel.ts). One of the library's own says it by its model.
  travel?: string
  idle?: string
  hit?: string
  fall?: string
  // Played, blended in, while the cast member walks.
  walk?: string
  // Its gaits, each a clip and the speed it was made for (gaits.ts): a figure moves in the one for its pace and speed.
  // One with none walks in `walk`, taken to be made for 1.2 metres a second.
  gaits?: FigureGaits
  // How brightly the figure reflects a plain lit room of its own, so its metal and leather read: 0, or none, leaves
  // it to the stage's sky. A night wants little, or the figure glows.
  env?: number
  // The same outside a room with reflections of its own, where a bright room has no business in a dark wood. `env` if not given.
  envOutside?: number
  // A light from the sky, strongest along its edges, that lifts it off a dark place (edge-light.ts).
  rim?: { color: string; strength: number }
  // A colour its own is multiplied by: a pale model darkened to sit in a night, as the card it replaces was painted.
  tint?: string
  // Left without its finish (finish.ts), to compare.
  plain?: boolean
  // The moves it makes in a fight, by the clip each plays: a blow struck close, a shot from afar, getting out of the
  // way, thrown back by a critical hit, stumbling after a fumble, and the moves every weapon and spell shares (uses.ts:
  // a thrust, a two-handed blow, a staff's blow, a throw, a spell cast at someone or over a place). One it has none
  // for, it does not make.
  moves?: Partial<Record<MoveKind | "dodge" | "reel" | "stumble", string>>
  // When each of its own clips lands, in seconds into it. A written clip's is in clips.ts (STRIKE).
  lands?: Record<string, number>
  // Nodes of the model left out: the weapons and shields a pack ships on every character.
  hide?: string[]
  // Seconds of idle per second: a short idle loop reads as bouncing at full speed.
  pace?: number
  // The texture is a painting with its own light (a figure built from the character's paintings, see
  // lab/stage-art/figure.ts): on a painted set it shows evenly lit, as a card does.
  ownLight?: boolean
  // The most the camera may see of its side, in degrees off its front or its back. Past that it turns toward the
  // camera, as a card does: a figure made of a front and a back painting has no side worth showing.
  turn?: number
}

type Mat = THREE.MeshStandardMaterial

// Each figure loads its own copy of its model, so its textures are its own to free along with the material.
// GLTFLoader decodes embedded images as ImageBitmaps (backed by macOS IOSurfaces in WebKit); texture.dispose()
// frees only the GL texture, so we explicitly close each ImageBitmap to reclaim its backing surface right away.
const MAPS = ["map", "normalMap", "roughnessMap", "metalnessMap", "emissiveMap", "aoMap"] as const
function disposeTexture(tex: THREE.Texture | null | undefined, seen?: Set<THREE.Texture>) {
  if (!tex || seen?.has(tex)) return
  seen?.add(tex)
  const img = tex.image as { close?: () => void } | null | undefined
  if (img && typeof img.close === "function") img.close()
  tex.dispose()
}
function disposeMaterial(mat: THREE.Material, seen?: Set<THREE.Texture>) {
  for (const key of MAPS) disposeTexture((mat as Mat)[key], seen)
  mat.dispose()
}
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const seconds = (a: THREE.AnimationAction) => Math.max(a.getClip().duration, 1e-3)

type Lows = [number, number]
// Where each gait's clip has the left foot furthest ahead, so two that blend can be kept in step, and how low it takes
// the ball of each foot, in the figure's own frame (feet.ts), and what its hips want to lead a walk (hips.ts). Played on a mixer of its own, which leaves the bones as
// they were. Nothing for a figure whose legs are not a person's.
function strides(root: THREE.Object3D, clips: THREE.AnimationClip[]): { start: number; low?: Lows; lead?: number }[] {
  const { limbs, bones } = rigFor(root)
  const [left, right] = [limbs.get("legL")?.end, limbs.get("legR")?.end]
  if (!left || !right) return clips.map(() => ({ start: 0 }))
  const balls = [bones.get("LeftToeBase") ?? left, bones.get("RightToeBase") ?? right]
  const hips = leadHips(rigFor(root))
  const mixer = new THREE.AnimationMixer(root)
  const at = new THREE.Vector3()
  const ahead = (o: THREE.Object3D) => root.worldToLocal(o.getWorldPosition(at)).z
  const found = clips.map((clip) => {
    const a = mixer.clipAction(clip).play()
    const low: Lows = [Infinity, Infinity]
    const swings: Swing[] = []
    const samples = Array.from({ length: 24 }, (_, i) => {
      a.time = (i / 24) * clip.duration
      mixer.update(0)
      for (const [n, ball] of balls.entries()) low[n] = Math.min(low[n], root.worldToLocal(ball.getWorldPosition(at)).y)
      if (hips) swings.push(hips.swing())
      return ahead(left) - ahead(right)
    })
    a.stop()
    return { start: strideStart(samples), low, lead: hips ? hipLead(swings) : 0 }
  })
  mixer.uncacheRoot(root)
  return found
}

// How high each clip over a sill or a rail has what it crosses, and how far from that its hips start, in the figure's
// own units. The foot or the hand on it says, whatever the length of the legs.
function crossed(root: THREE.Object3D, clips: THREE.AnimationClip[]) {
  const found = new Map<string, { top: number; reach: number; by: "hand" | "foot" }>()
  const { bones } = rigFor(root)
  const at = new THREE.Vector3()
  for (const name of CROSSINGS) {
    const clip = THREE.AnimationClip.findByName(clips, name)
    const { by, at: share } = CROSSING_CLIPS[name]
    const on = (by === "foot" ? ["LeftToeBase", "RightToeBase"] : ["LeftHand", "RightHand"]).flatMap((b) => bones.get(b) ?? [])
    const hips = bones.get("Hips")
    if (!clip || !hips || on.length < 2) continue
    const mixer = new THREE.AnimationMixer(root)
    const a = mixer.clipAction(clip).play()
    mixer.update(0)
    const reach = Math.abs(root.worldToLocal(hips.getWorldPosition(at)).z)
    a.time = share * clip.duration
    mixer.update(0)
    found.set(name, { top: Math.min(...on.map((b) => root.worldToLocal(b.getWorldPosition(at)).y)), reach, by })
    a.stop()
    mixer.uncacheRoot(root)
  }
  return found
}

// How low the gaits now playing take the ball of each foot, or nothing in a run or a sprint, which may skate
// (gaits.ts).
function treadOf(gaits: Model["gaits"]): Lows | undefined {
  const low: Lows = [0, 0]
  let held = 0
  for (const g of gaits) {
    if (!g.share) continue
    if (!g.low) return
    low[0] += g.share * g.low[0]
    low[1] += g.share * g.low[1]
    if (g.gait === "walk" || g.gait === "sneak") held += g.share
  }
  return held > 0.5 ? low : undefined
}

interface Given {
  item: THREE.Object3D | null
  side: "L" | "R"
  // The bone the upper arm hangs from, the upper arm, the forearm and the hand.
  arm: THREE.Object3D[]
  out: boolean
  w: number
  // Seconds since it began to be put away, shrinking, or null while held.
  gone: number | null
  opened?: boolean
  disposeOnDone?: boolean
  // Where an empty hand reaches, in the stage's own space.
  at?: THREE.Vector3
}
// How long an arm takes to go out or come back, and an object to shrink away once put away.
const REACH_S = 0.5
const STOW_S = 0.3
// The objects are made half again their size, to read beside a figure across the stage (effects.ts). In a hand they are
// seen close, at their own size.
const HELD = 0.45
// How thick, about, what is handed over is where a hand closes on it, in metres: a scroll case at that size.
const GRASPED = 0.03

// An arm's bones under the shared skeleton's names or Mixamo's, or null when the figure has no such arm.
function armBones(root: THREE.Object3D, side: "L" | "R") {
  const arm = rigFor(root).limbs.get("arm" + side)
  return arm ? [arm.upper.parent!, arm.upper, arm.lower, arm.end] : null
}

interface Model {
  cast: CastMember
  conditions: FigureConditions
  spec: FigureSpec
  holder: RestingGroup
  root: THREE.Group
  mixer: THREE.AnimationMixer
  idle: THREE.AnimationAction | null
  bowIdle: THREE.AnimationAction | null
  bowT: number
  swordIdle: THREE.AnimationAction | null
  // The stance it keeps through a fight, and how far it is into it, 0 standing easy to 1 ready.
  guardIdle: THREE.AnimationAction | null
  guardT: number
  // Where a long figure stood when it was last worked out how far back to draw it, and how far.
  backFor?: { key: string; back: number }
  outfit?: ReturnType<typeof outfit>
  tool?: ReturnType<typeof handleTool>
  readyId?: WeaponId
  readyWeight: number
  stowing?: WeaponId
  stowed?: boolean
  hit: THREE.AnimationAction | null
  fall: THREE.AnimationAction | null
  walk: THREE.AnimationAction | null
  // Its gaits, the walk among them, each with the speed its clip was made for, where its stride starts in that clip and
  // its share now, how low it takes the ball of each foot, and what its hips want to lead a walk.
  gaits: { gait: Gait; action: THREE.AnimationAction; speed: number; start: number; share: number; low?: Lows; lead?: number }[]
  // Keeping afloat where it is, and how far it is into that, 0 standing to 1.
  afloat?: THREE.AnimationAction
  floatT: number
  seat: THREE.AnimationAction | null
  seatAdditive: boolean
  // Authored Crouch clip when present, else procedural postureClip fallback.
  crouch: THREE.AnimationAction | null
  crouchAdditive: boolean
  body?: BodyLanguage
  feet?: ReturnType<typeof fitFeet>
  hips?: ReturnType<typeof leadHips>
  face?: Face
  gaze: GazeRig | null
  skins: ReturnType<typeof bindDistanceSkin>
  // What casts for the pieces, which do not cast themselves (shadow-body.ts).
  shadows: THREE.SkinnedMesh[]
  // Its loose hair (strands.ts).
  strands: THREE.Mesh[]
  // What it was modelled holding, left out while something else is in that hand, and the weapon now in its hands.
  modelled: Modelled | null
  // What hangs on it that it was not modelled with (worn.ts).
  worn: Worn | null
  wielding?: Weapon | null
  lowT: number
  // The move it is making, once through, and the way it turns to make it.
  move: { weapon?: WeaponId; land?: number; clip: string; action: THREE.AnimationAction; t: number; held?: boolean; fromBowIdle?: boolean } | null
  aim: number | null
  // The move whose weapon it keeps in hand between moves, as an arrow nocked or a sword drawn, and the move whose
  // weapon shows now.
  ready: string | null
  shown: string | null
  // Its moves' clips, held: `update` runs them through once.
  actions: Map<string, THREE.AnimationAction>
  // The weapons its moves put in its hands, and its arms put where a move needs them (fight.ts).
  armed: (Armed & Partial<Wielded>) | null
  // What its hands keep ready as it walks, and how far they are into carrying it, 0 swinging free to 1.
  carrying?: string
  carryT: number
  // What it holds, bent to its hand after each frame's clip.
  carried: { prop?: THREE.Object3D; before?: () => void; update: (weight?: number, stride?: number) => void; dispose: () => void } | null
  // An object in its hand, given or being given (hold), and how far its arm is out to give it: 0 at its side, 1 held out.
  given: Given | null
  // Where a hand with fingers holds what it is given, each side, or null for a hand that is one bone.
  grasps: Record<"L" | "R", Grasp | null> | null
  // Seconds into the hit clip, or null when not struck; seconds into the fall clip, 0 standing.
  hitT: number | null
  fallT: number
  scale: number
  lift: number
  crossed: ReturnType<typeof crossed>
  // The way it is turned, which is the cast member's facing unless `turn` is cheating it; and the face it shows.
  yaw: number | null
  // How fast it turns, in radians a second.
  spin: number
  // How it leans as it goes.
  lean: Lean
  side: 0 | 1 | null
  meshes: THREE.Mesh[]
  materials: Mat[]
  base: THREE.Color[]
  // What each material gives off of its own, as modelled: an owlbear's lit eyes. A hit's flash is added to it.
  glow: THREE.Color[]
  triangles: number
}

// Albedo is graded toward the set palette as a card's is. On a painted set a card shows its art unlit, since a
// photograph carries its own light. A model carries none, so it keeps the engine's shading there and takes only the
// painted set's tint (Painted.flatFigures, `lit`).
// A figure the asset library made, rigged by rig.py or with fingers under Mixamo's names (hold.ts), is not graded: its
// dark leather would take the grade's umber and read orange. It is shown as the library shows it, under the set's
// light and haze.
function figureMaterial(src: Mat, shared: SharedUniforms, conditions: FigureConditions, ownLight: boolean, grade = true, rim?: THREE.Color, hair = false, finish: FinishUniforms = createFinishUniforms(undefined), strands = false): Mat {
  const m = src.clone()
  const edge = (s: Parameters<NonNullable<Parameters<typeof stageMaterial>[3]>>[0]) => {
    conditions.patch(s)
    patchFinish(s, finish, hair, src.name)
    if (strands) patchStrands(s)
    if (rim) patchEdgeLight(s, rim, shared.sun)
  }
  const lit = `${rim ? "-rim" : ""}${finishKey(finish, hair, src.name)}${strands ? "-strands" : ""}`
  if (!grade) return stageMaterial(m, shared, `figure-rigged${lit}`, edge)
  return stageMaterial(m, shared, `${ownLight ? "figure-own" : "figure"}${lit}`, (s) => {
    edge(s)
    s.uniforms.uWarmth = shared.warmth
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uWarmth;")
      .replace("#include <map_fragment>", `#include <map_fragment>\n${ownLight ? " vec3 cardArt = diffuseColor.rgb;\n" : ""}${PALETTE_GRADE}`)
  })
}

// Gives a figure the weapons of its kit: what it was modelled holding cut loose, to be drawn as its own, and what hangs
// at its belt.
function arms(root: THREE.Object3D, kit: Kit, armed: Armed & Partial<Wielded>): Worn | null {
  root.updateMatrixWorld(true)
  const own = new Map<WeaponId, THREE.Mesh>()
  const held: THREE.SkinnedMesh[] = []
  root.traverse((o) => void (kit.own && o instanceof THREE.SkinnedMesh && held.push(o)))
  for (const mesh of held) {
    for (const { name, start, count } of runsOf(mesh, (mesh.material as THREE.Material).name)) {
      const is = kit.own?.[name]?.is
      const into = is && count ? armed.socket?.(is) : null
      if (!is || !into || own.has(is)) continue
      own.set(is, rigid(mesh, start, count, into))
    }
  }
  const hung = [
    ...Object.values(kit.own ?? {}).flatMap(({ is, hangs }) => (is && hangs && own.has(is) ? [{ weapon: is, ...hangs }] : [])),
    ...(kit.hung ?? []),
  ]
  const worn = wear(root, hung, own, kit.dagger)
  for (const [weapon, model] of own) armed.adopt?.(weapon, model)
  if (kit.dagger) armed.adopt?.("dagger", dagger(kit.dagger).group)
  if (kit.holds) {
    const inHand = staffInHand(kit.holds)
    if (inHand) armed.adopt?.("quarterstaff", inHand)
  }
  return worn
}

export class Models {
  group = new THREE.Group()
  readonly plumes = new THREE.Group()
  private pendingConditions = new Map<string, readonly FigureCondition[]>()
  items = new Map<string, Model>()
  private hits = new Map<string, { color: THREE.Color; strength: number; t: number }>()
  // Hit-stop, and the moment a figure felled by an element stands before it falls.
  readonly holds = new ContactHolds()
  // Figures held in the light (`spotlit`): what their colours are multiplied by, and those let go, to be put back once.
  private gains = new Map<string, THREE.Color>()
  private released = new Set<string>()
  private loading: Promise<void> | null = null
  private on = false
  // Called when figures have arrived or left, so the stage can list them for the character mask and the painted set.
  onChange: (() => void) | null = null

  private room: Promise<THREE.Texture | null> | null = null
  private studio: THREE.WebGLRenderTarget | null = null
  private reflection: THREE.Texture | null = null
  private readonly reflective = new Set<Mat>()
  // How brightly each of those reflects in a room with its own reflections, and outside one.
  private readonly shine = new WeakMap<Mat, { inside: number; outside: number }>()
  private readonly foot = new THREE.Vector3()
  private disposed = false
  // Only the equipment preview fits extra clothing over the model at bind time.
  previewOutfit?: typeof outfit
  subjects: string[] = []
  speech?: { id: string; sample: () => SpeechPose | undefined }
  speaking = new Map<string, number>()
  lodRevision = 0
  // The weapon each cast member keeps ready, for a figure that loads after it was asked.
  private gear = new Map<string, HandGear>()
  private readied = new Map<string, "bow" | "blade" | WeaponId>()
  // Who stands ready for a fight.
  private guarding = new Set<string>()
  // Whether something solid is at a point, for a beast drawn back in a fight.
  solid: (p: readonly [number, number, number]) => boolean = () => false
  // Body cues and eye contact survive asynchronous model loads.
  private cues = new Map<string, BodyCue>()
  bodyCue(id: string, cue: BodyCue | null) {
    if (cue) this.cues.set(id, cue)
    else this.cues.delete(id)
    this.items.get(id)?.body?.set(cue)
  }
  private smiles = new Set<string>()
  smile(id: string, on: boolean) {
    if (on) this.smiles.add(id)
    else this.smiles.delete(id)
  }
  kneeling(id: string) {
    const m = this.items.get(id)
    return !!m?.body?.low && !m.seat && !m.cast.walking
  }
  private gazes = new Map<string, GazeTarget>()
  constructor(
    private cast: CastMember[],
    private shared: SharedUniforms,
    private standees: Standees,
    private renderer?: THREE.WebGLRenderer,
    private optimized = true,
    private floor?: Floor
  ) {
    this.group.name = "models"
    for (const c of cast) {
      const gear = this.geared(c.id, c.holds ? { weapons: [c.holds], fromBlock: true } : undefined)
      if (gear) this.gear.set(c.id, gear)
      if (c.holds) this.readied.set(c.id, c.holds)
    }
  }
  private kit(id: string): Kit | undefined {
    return kitOf(this.cast.find((c) => c.id === id)?.figure?.model, id)
  }
  // What someone fights with. A sheet says it for whoever has one. For the rest the figure's own weapons come before
  // those its stat block names (kits.ts).
  private geared(id: string, gear?: HandGear): HandGear | undefined {
    const kit = this.kit(id)
    if (!kit || (gear && !gear.fromBlock) || !(kit.weapons || kit.shield)) return gear
    return { ...gear, weapons: kit.weapons ?? gear?.weapons, ...(kit.shield ? { shield: true, shieldStyle: kit.shield } : {}), fromBlock: true }
  }
  /** The weapon someone is seen with for the one their rules name. */
  look(id: string, named: WeaponId, thrown = false): WeaponId {
    const gear = this.gear.get(id)
    return gear && !gear.fromBlock ? named : lookOf(this.kit(id), named, thrown)
  }
  /** The weapon of a figure's own that it strikes an unnamed blow with, or lets fly. */
  ownWeapon(id: string, ranged: boolean): WeaponId | undefined {
    return this.gear.get(id)?.fromBlock ? this.kit(id)?.weapons?.find((w) => rangedWeapon(w) === ranged) : undefined
  }
  // Whether this cast member shows as a figure right now.
  active(id: string) {
    return this.on && this.items.has(id)
  }
  staffFocus(id: string) {
    const m = this.on ? this.items.get(id) : undefined
    const prop = m?.carried?.prop
    if (prop?.visible && m?.root.visible && !m.conditions.invisible) return prop.getObjectByName("staff-focus")
  }
  /** Every figure on show whose hand holds fire. */
  *burning(gone: (id: string) => boolean, down: (id: string) => boolean): Generator<Burning> {
    if (!this.on) return
    for (const [id, m] of this.items)
      if (m.spec.flame && m.root.visible && !m.conditions.invisible && !gone(id)) yield { id, root: m.root, flame: m.spec.flame, out: down(id) }
  }
  setConditions(id: string, conditions: readonly FigureCondition[]) {
    const model = this.items.get(id)
    if (model) model.conditions.set(conditions)
    else if (conditions.length) this.pendingConditions.set(id, conditions)
    else this.pendingConditions.delete(id)
  }
  equip(id: string, given: HandGear) {
    const gear = this.geared(id, given) as HandGear
    this.gear.set(id, gear)
    const m = this.items.get(id)
    m?.armed?.equip?.(gear)
    m?.outfit?.equip(gear)
    if (m && this.readied.has(id)) {
      const previous = this.readied.get(id)!
      this.ready(id, isWeapon(previous) && !gear.weapons?.includes(this.look(id, previous)) ? null : previous)
    }
  }
  setGaze(id: string, target: GazeTarget | null) {
    if (target) this.gazes.set(id, target)
    else this.gazes.delete(id)
  }
  get triangles() {
    let n = 0
    if (this.on) for (const m of this.items.values()) n += m.triangles
    return n
  }
  // Turns figures on (loading them the first time) or off. A model that fails to load leaves the standee showing.
  async enable(on: boolean, signal?: AbortSignal) {
    if (this.disposed || signal?.aborted) return
    this.on = on
    if (on && !this.loading) this.loading = this.load(signal)
    await this.loading
    if (this.disposed || signal?.aborted) return
    this.sync()
  }
  private sync() {
    this.group.visible = this.plumes.visible = this.on
    this.standees.replaced.clear()
    if (this.on) for (const id of this.items.keys()) this.standees.replaced.add(id)
    this.onChange?.()
  }
  private async load(signal?: AbortSignal) {
    if (this.disposed || signal?.aborted) return
    const wanted = this.cast.filter((c) => c.figure)
    if (!wanted.length) return
    const sceneSeed = wanted.map((c) => c.id).join(",")
    const renderer = this.optimized ? this.renderer : undefined
    if (this.disposed || signal?.aborted) return
    await Promise.all(
      wanted.map(async (c, index) => {
        try {
          const spec = c.figure as FigureSpec
          const gltf = await loadModel(spec.model, renderer)
          if (this.disposed || signal?.aborted) {
            this.disposeScene(gltf.scene)
            return
          }
          const room = spec.env && this.renderer ? await this.lit() : null
          if (this.disposed || signal?.aborted) {
            this.disposeScene(gltf.scene)
            return
          }
          const travel = spec.travel ?? travelFile(spec.model)
          // The scene opens without waiting for them. Until they come, or without them, it moves as it did before.
          const moves = travel && loadModel(travel).then((m) => m.animations, () => [])
          const far = renderer && spec.farModel ? await loadModel(spec.farModel, renderer).catch(() => null) : null
          if (this.disposed || signal?.aborted) {
            this.disposeScene(gltf.scene)
            if (far) this.disposeScene(far.scene)
            return
          }
          this.make(c, spec, gltf, room, { index, count: wanted.length, sceneSeed }, far?.scene)
          if (moves) this.learning.set(c.id, moves.then((clips) => this.learn(c.id, clips)))
        } catch (error) {
          if (!this.disposed && !signal?.aborted) {
            console.warn(`[stage] figure for ${c.id} failed, showing the standee`, error)
            const details = errorDetails(error)
            emitStageDiagnostic({
              category: /wasm|webassembly/i.test(details.message) ? "wasm_init" : /meshopt/i.test(details.message) ? "meshopt_decode" : "missing_asset",
              code: /wasm|webassembly/i.test(details.message) ? "WASM_INIT_FAILED" : "MISSING_MODEL",
              severity: "warning",
              source: "stage.models",
              message: `Figure for ${c.id} failed (${details.message}); showing standee fallback`,
              assetPath: c.figure?.model,
              stack: details.stack,
              recoverable: true,
              context: { castId: c.id },
            })
            void this.standees.loadIds([c.id], signal)
          }
        }
      })
    )
  }
  private disposeScene(root: THREE.Object3D) {
    const seen = new Set<THREE.Texture>()
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      o.geometry.dispose()
      const mats = Array.isArray(o.material) ? o.material : [o.material]
      for (const mat of mats) disposeMaterial(mat, seen)
    })
  }
  // Library figures and game models share the same fallback outside probed rooms.
  reflectRoom(texture: THREE.Texture | null) {
    if (this.reflection === texture) return
    this.reflection = texture
    for (const mat of this.reflective) {
      mat.envMap = texture ?? this.studio?.texture ?? null
      const shine = this.shine.get(mat)
      if (shine) mat.envMapIntensity = texture ? shine.inside : shine.outside
    }
  }

  reflect(mat: Mat, fallback: THREE.Texture, intensity: number, outside = intensity) {
    this.reflective.add(mat)
    mat.envMap = this.reflection ?? fallback
    mat.envMapIntensity = this.reflection ? intensity : outside
    this.shine.set(mat, { inside: intensity, outside })
    mat.addEventListener("dispose", () => this.reflective.delete(mat))
    return () => this.reflective.delete(mat)
  }

  lit() {
    this.room ??= import("three/addons/environments/RoomEnvironment.js").then(({ RoomEnvironment }) => {
      if (this.disposed) return null
      const pmrem = new THREE.PMREMGenerator(this.renderer as THREE.WebGLRenderer)
      const room = new RoomEnvironment()
      const made = pmrem.fromScene(room, 0.04)
      room.dispose()
      pmrem.dispose()
      if (this.disposed) {
        made.dispose()
        return null
      }
      this.studio = made
      return made.texture
    })
    return this.room
  }
  private make(
    cast: CastMember,
    given: FigureSpec,
    gltf: { scene: THREE.Group; animations: THREE.AnimationClip[] },
    room: THREE.Texture | null,
    slot: { index: number; count: number; sceneSeed: string } = { index: 0, count: 1, sceneSeed: "" },
    distant?: THREE.Group
  ) {
    const root = gltf.scene
    for (const name of given.hide ?? []) root.getObjectByName(name)?.removeFromParent()
    // Measured on the figure as it was modelled, before anything poses it.
    const rig = rigFor(root)
    const humanoid = cast.voice === undefined && rig.complete && given.moves?.melee !== "Claw"
    const finish = given.plain ? undefined : finishOf(given.model)
    const finishing = createFinishUniforms(finish)
    const face = given.face ? new Face(root, cast.id, given.face, finish?.eyes?.lid) : undefined
    face?.prepare(root)
    const gaze = createGazeRig(root, Boolean(cast.seated))
    // A rigged figure with no clips of its own plays the written ones, which are measured on it as it was modelled.
    const rigged = !gltf.animations.length && isRigged(root)
    const kit = kitOf(given.model, cast.id)
    if (kit?.holds !== undefined) leanOn(root, kit.holds)
    let animations = gltf.animations
    let carried: Model["carried"] = null
    // How tall it stands, as modelled: what it holds may stand taller than it does.
    let bind: THREE.Box3 | null = null
    const spec = rigged ? { idle: "Idle", hit: "Hit", walk: "Walk", ...given } : given
    if (rigged) {
      root.updateMatrixWorld(true)
      bind = new THREE.Box3().setFromObject(root)
      animations = figureClips(root, bind.max.y - bind.min.y)
      // Stood beside it before its materials are made, so the prop is lit as the figure is.
      carried = holdProps(root, bind.min.y)
    }
    const authoredCrouch = THREE.AnimationClip.findByName(animations, "Crouch")
    const authoredSeated = cast.seated === true ? THREE.AnimationClip.findByName(animations, "Seated") : null
    const low = authoredCrouch ?? postureClip(root, "crouched")
    const seated = cast.seated === true ? (authoredSeated ?? postureClip(root, "seated")) : null
    // The weapons its moves need, seated in its hands at rest and hidden till a move shows them. A figure that brings
    // its own clips and has fingers holds them in a closed hand (hold.ts).
    const hands = !rigged && fingered(root)
    const clothes = hands ? this.previewOutfit?.(root) : undefined
    const grasps = hands ? { L: grasp(root, "L", GRASPED), R: grasp(root, "R", GRASPED) } : null
    const armed =
      rigged && bind
        ? arm(
            root,
            Object.values(spec.moves ?? {}).filter((c): c is string => !!c),
            bind.max.y - bind.min.y,
            spec.shot
          )
        : hands
          ? wield(root, spec.shot, spec.swingWeapon)
          : null
    // A staff, for a figure with fingers whose skeleton says it carries one: stood before its materials are made too,
    // and after its weapons are seated, which want the hand as it was modelled.
    const staff = hands ? carry(root, new THREE.Box3().setFromObject(root, true).min.y) : null
    if (staff) carried = staff
    const worn = hands && kit && armed ? arms(root, kit, armed) : null
    const gear = this.gear.get(cast.id)
    const mixer = new THREE.AnimationMixer(root)
    const action = (name: string | undefined, held: boolean) => {
      const clip = name ? THREE.AnimationClip.findByName(animations, name) : null
      if (!clip) return null
      const a = mixer.clipAction(clip)
      // A held clip is posed by hand (update sets its time), so it never runs on its own.
      if (held) a.paused = true
      a.play()
      a.setEffectiveWeight(held ? 0 : 1)
      return a
    }
    const crossings = crossed(root, animations)
    const body = humanoid ? new BodyLanguage(authoredBodyClips(animations, mixer, given.model.split("/").at(-2))) : undefined
    body?.set(this.cues.get(cast.id) ?? null)
    const idle = action(spec.idle, false)
    const timing = idleTiming(cast.id, {
      index: slot.index,
      count: slot.count,
      basePace: cast.still ? 0 : (spec.pace ?? DEFAULT_IDLE_PACE),
      duration: idle?.getClip().duration ?? 0,
      sceneSeed: slot.sceneSeed,
    })
    idle?.setEffectiveTimeScale(timing.pace)
    const bowIdle = hands ? action("Bow Idle", false) : null
    if (bowIdle) {
      bowIdle.setEffectiveWeight(0).setEffectiveTimeScale(timing.pace)
      bowIdle.time = timing.phase * bowIdle.getClip().duration
    }
    const swordIdle = hands ? action("Sword Idle", false) : null
    swordIdle?.setEffectiveWeight(0).setEffectiveTimeScale(timing.pace)
    // Weapon in hand or not. A figure with no Combat Idle of its own stands as it does with a sword.
    const combatIdle = action("Combat Idle", false)
    combatIdle?.setEffectiveWeight(0).setEffectiveTimeScale(timing.pace)
    if (combatIdle) combatIdle.time = timing.phase * combatIdle.getClip().duration
    const hit = action(spec.hit, true)
    const fall = action(spec.fall, true)
    const walk = action(spec.walk, false)
    const actions = new Map<string, THREE.AnimationAction>()
    // Every written move, for a rigged figure: its own fight moves pick among them, and a roar is asked for by name.
    // A figure with clips of its own has whichever of those names it brings.
    for (const clip of [...Object.values(spec.moves ?? {}), ...MOVE_NAMES, "Stab", "Throw", "Sling", "Block", "Reel", "Sidestep", ...CROSSINGS]) {
      const a = clip && !actions.has(clip) ? action(clip, true) : null
      if (clip && a) actions.set(clip, a)
    }
    const gaits: Model["gaits"] = []
    for (const [gait, g] of Object.entries(spec.gaits ?? {}) as [Gait, { clip: string; speed: number }][]) {
      const a = gait === "walk" && g.clip === spec.walk ? walk : action(g.clip, false)
      if (a) gaits.push({ gait, action: a, speed: g.speed, start: 0, share: 0 })
    }
    if (walk && !gaits.some((g) => g.gait === "walk")) gaits.push({ gait: "walk", action: walk, speed: STRIDE, start: 0, share: 0 })
    const found = strides(root, gaits.map((g) => g.action.getClip()))
    for (const [i, g] of gaits.entries()) {
      Object.assign(g, found[i])
      g.action.setEffectiveWeight(0)
    }
    const crouchAdditive = !authoredCrouch
    const seatAdditive = !authoredSeated
    const crouch = low ? mixer.clipAction(low, undefined, crouchAdditive ? THREE.AdditiveAnimationBlendMode : THREE.NormalAnimationBlendMode) : null
    const seat = seated ? mixer.clipAction(seated, undefined, seatAdditive ? THREE.AdditiveAnimationBlendMode : THREE.NormalAnimationBlendMode).play() : null
    crouch?.play()
    crouch?.setEffectiveWeight(0)
    carried?.before?.()
    mixer.update(0)
    carried?.update()
    const meshes: THREE.Mesh[] = []
    const conditions = new FigureConditions(cast, this.plumes)
    const rim = spec.rim ? new THREE.Color(spec.rim.color).multiplyScalar(spec.rim.strength) : undefined
    const skins = distant ? bindDistanceSkin(root, distant) : null
    if (distant && !skins) this.disposeScene(distant)
    const materials = new Map<string, Mat>()
    const named = new Map<THREE.Mesh, string>()
    const disposed = new Set<THREE.Material>()
    let triangles = 0
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      o.castShadow = o.receiveShadow = true
      // A skinned mesh is culled by its bind pose, which a fallen figure has left.
      o.frustumCulled = false
      o.userData.castId = cast.id
      if (o instanceof THREE.SkinnedMesh) prepareFigurePicking(o, this.optimized)
      const src = o.material as Mat
      named.set(o, src.name)
      const hair = meshHasHairAttributes(o)
      const key = `${src.uuid}|${hair ? 1 : 0}`
      if (!materials.has(key)) {
        const made = figureMaterial(src, this.shared, conditions, !!spec.ownLight, !rigged && !hands, rim, hair, finishing)
        // A generated figure is real metal and leather, which shows by what it reflects. The stage's sky is kept dim
        // for its cards, so it reflects a lit room of its own, and its metal is kept a little short of a mirror.
        if (room && spec.env) {
          this.reflect(made, room, spec.env, spec.envOutside)
          made.metalness = Math.min(made.metalness, 0.8)
          made.roughness = Math.max(made.roughness, 0.4)
          // A generated skin shines like wax and its relief is cut too deep: both catch a low light as streaks.
          made.normalScale.setScalar(0.7)
        }
        if (spec.tint) made.color.multiply(new THREE.Color(spec.tint))
        materials.set(key, made)
        disposed.add(src)
      }
      o.material = materials.get(key) as Mat
      face?.patch(o)
      triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3
      meshes.push(o)
    })
    for (const src of disposed) src.dispose()
    const metres = metresPerUnit(meshes, cast.height)
    sizeFinish(finishing, finish, metres)
    // Grown from the material the hair already has, so its colour and light are the same. Far off, the skin goes without.
    const strands = growHair(skins ? skins.near : meshes, finish, metres, (plain) => {
      const made = figureMaterial(plain as Mat, this.shared, conditions, !!spec.ownLight, !rigged && !hands, rim, true, { hair: finishing.hair }, true)
      materials.set(made.uuid, made)
      return made
    })
    for (const s of strands) {
      triangles += (s.geometry.index?.count ?? 0) / 3
      if (skins) skins.near.push(s as THREE.SkinnedMesh)
    }
    // Measured as posed, skinning and all: a bind pose with the arms out is not how tall the figure stands.
    // Without what is in its hands: a staff stands taller than its bearer, and a sword put away in a hand that holds
    // a staff points over its head.
    const inHand = [...(armed?.weapons.values() ?? [])].map((w) => w.group).concat(staff ? [staff.prop] : [])
    const from = inHand.map((g) => g.parent)
    if (seat || !bind) for (const g of inHand) g.removeFromParent()
    root.updateMatrixWorld(true)
    const box = (seat ? null : bind) ?? new THREE.Box3().setFromObject(root, true)
    if (seat || !bind) for (const [i, g] of inHand.entries()) from[i]?.add(g)
    const scale = cast.height / Math.max(box.max.y - box.min.y, 1e-3)
    // A beast can be far longer than it is tall, and the camera has to keep out of all of it (spec/body.ts).
    if (!humanoid && !seat) {
      const at = new THREE.Vector3()
      const points: [number, number, number][] = []
      for (const o of meshes)
        for (let i = 0; i < o.geometry.attributes.position.count; i++) {
          o.getVertexPosition(i, at).applyMatrix4(o.matrixWorld)
          points.push([at.x * scale, (at.y - box.min.y) * scale, at.z * scale])
        }
      cast.body = measureBody(points, cast.height)
    }
    if (idle && timing.time > 0) {
      idle.time = timing.time
      carried?.before?.()
      mixer.update(0)
      carried?.update()
    }
    root.scale.setScalar(scale)
    root.name = `model:${cast.id}`
    poseOncePerTick(root)
    quietBones(root)
    const holder = new RestingGroup()
    holder.name = `holder:${cast.id}`
    holder.add(root)
    this.group.add(holder)
    const shadows = shadowBodies(meshes)
    const own = armed || grasps ? modelled(meshes, (mesh) => named.get(mesh) ?? "", shadows, kit?.own) : null
    if (skins) for (const s of shadows) (s.visible ? skins.near : skins.far).push(s)
    const mats = [...materials.values()]
    const fallT = this.standees.down.has(cast.id) ? (fall?.getClip().duration ?? 1) : 0
    this.items.set(cast.id, {
      cast,
      conditions,
      spec,
      holder,
      root,
      mixer,
      idle,
      bowIdle,
      bowT: 0,
      swordIdle,
      guardIdle: combatIdle ?? swordIdle,
      guardT: this.guarding.has(cast.id) ? 1 : 0,
      outfit: clothes,
      readyWeight: 0,
      hit,
      fall,
      walk,
      gaits,
      crouch,
      crouchAdditive,
      body,
      gaze,
      face,
      hips: leadHips(rigFor(root)),
      feet: this.floor ? fitFeet(rigFor(root), this.floor) : undefined,
      seat,
      seatAdditive,
      floatT: cast.afloat ? 1 : 0,
      skins,
      shadows,
      strands,
      modelled: own,
      worn,
      lowT: this.standees.low.has(cast.id) ? 1 : 0,
      carried,
      move: null,
      given: null,
      grasps,
      aim: null,
      ready: null,
      shown: null,
      actions,
      armed,
      carryT: 0,
      hitT: null,
      fallT,
      yaw: null,
      spin: 0,
      lean: { ...UPRIGHT },
      side: null,
      scale,
      lift: -box.min.y * scale,
      crossed: crossings,
      meshes,
      materials: mats,
      base: mats.map((m) => m.color.clone()),
      glow: mats.map((m) => m.emissive.clone()),
      triangles,
    })
    // Fit removable pieces after the base mesh pass. Replacing a slot must
    // never dispose a material owned by the figure or change its measured height.
    if (gear) {
      armed?.equip?.(gear)
      clothes?.equip(gear)
    }
    conditions.set(this.pendingConditions.get(cast.id) ?? [])
    this.pendingConditions.delete(cast.id)
    if (this.readied.has(cast.id)) this.ready(cast.id, this.readied.get(cast.id)!)
  }
  /** When each figure with moves of its own has them. */
  readonly learning = new Map<string, Promise<void>>()
  // The moves of a figure's own past what is in its way (travel.ts), which come after it does.
  private learn(id: string, clips: THREE.AnimationClip[]) {
    const m = this.items.get(id)
    if (!m || this.disposed || !clips.length) return
    const action = (name: string) => {
      const clip = THREE.AnimationClip.findByName(clips, name)
      return clip && m.mixer.clipAction(clip).play().setEffectiveWeight(0)
    }
    for (const name of [...CROSSINGS, "Jump"]) {
      const a = m.move?.clip === name ? null : action(name)
      if (!a) continue
      m.actions.get(name)?.stop()
      a.paused = true
      m.actions.set(name, a)
    }
    for (const [name, own] of crossed(m.root, clips)) m.crossed.set(name, own)
    for (const [gait, g] of Object.entries(TRAVEL_GAITS) as [Travel, { clip: string; speed: number }][]) {
      const a = action(g.clip)
      if (a) m.gaits.push({ gait, action: a, speed: (g.speed * m.cast.height) / 1.8, start: 0, share: 0 })
    }
    m.afloat = action(AFLOAT) ?? undefined
  }
  // Seconds between a figure's footfalls as it moves at `gait` metres a second: half a stride of the gaits it moves in,
  // slower while it is only `going` at part of that. Null for one with no walk of its own.
  stepSeconds(id: string, gait: number, pace?: Pace, going = gait) {
    const cadence = this.stride(id, gait, going, pace)?.cadence
    return cadence ? 0.5 / cadence : null
  }
  // The share of a whole stride a figure takes while it is `going` slower than its pace, setting off or pulling up.
  tread(id: string, gait: number, going: number, pace?: Pace) {
    return this.stride(id, gait, going, pace)?.share
  }
  // The way a figure is seen to face, which follows its cast member's facing. Undefined for one not drawn yet.
  yaw(id: string) {
    return (this.on ? this.items.get(id)?.yaw : undefined) ?? undefined
  }
  private stride(id: string, gait: number, going: number, pace?: Pace) {
    const m = this.on ? this.items.get(id) : undefined
    if (!m?.gaits.length) return null
    const shares = gaitShares(
      m.gaits.map((g) => g.gait),
      gait,
      pace
    )
    return gaitsTogether(m.gaits.map((g) => ({ gait: g.gait, speed: g.speed, share: shares[g.gait] ?? 0, seconds: seconds(g.action) })), gait, going)
  }
  // The clip a figure plays for a kind of move, if it has one: the first of several it has, when given several.
  // Where the hand it reaches out with is, the one nearer `toward`, as a cast puts it out: null for a figure with
  // no arms to find.
  handAt(id: string, toward: THREE.Vector3) {
    const m = this.on ? this.items.get(id) : undefined
    if (!m) return null
    const hands = (["L", "R"] as const).map((side) => armBones(m.root, side)?.[3]?.getWorldPosition(new THREE.Vector3())).filter((p): p is THREE.Vector3 => !!p)
    if (!hands.length) return null
    return hands.reduce((a, b) => (b.distanceToSquared(toward) < a.distanceToSquared(toward) ? b : a))
  }
  moveFor(id: string, kind: keyof NonNullable<FigureSpec["moves"]> | readonly (keyof NonNullable<FigureSpec["moves"]>)[]) {
    const m = this.on ? this.items.get(id) : undefined
    for (const k of typeof kind === "string" ? [kind] : kind) {
      const clip = m?.spec.moves?.[k]
      if (clip && m?.actions.has(clip)) return clip
    }
    return null
  }
  tool(id: string, kind: Implement | null, use = false) {
    const m = this.items.get(id)
    if (!m?.grasps) return false
    if (m.tool) {
      m.tool.dispose()
      m.tool = undefined
      m.armed?.show(m.shown)
    }
    if (!kind) return true
    if (this.standees.down.has(id) || this.standees.offstage.has(id)) return false
    this.stopAction(id)
    m.tool = handleTool(m.root, m.grasps, kind, use)
    return !!m.tool
  }
  stopAction(id: string) {
    const model = this.items.get(id)
    if (!model?.move) return
    model.move.action.setEffectiveWeight(0)
    model.move = null
    model.aim = null
  }
  // The weapon picked for this blow wins over the order of the sheet. A clip of the
  // figure's own comes first, its cut for anything swung as a sword is. A move it has
  // no clip for is a timed one with nothing in it, and its arms are posed (hold.ts).
  attackWith(id: string, named: WeaponId, thrown = false, toward?: { x: number; z: number }) {
    const m = this.items.get(id)
    if (!m?.armed?.present) return null
    const weapon = this.look(id, named, thrown)
    const { clip, land, duration } = weaponMove(weapon, thrown)
    const chosen = !m.actions.has(clip) && !thrown && swung(weapon) && m.actions.has("Swing") ? "Swing" : clip
    if (!m.actions.has(chosen)) {
      const a = m.mixer.clipAction(new THREE.AnimationClip(chosen, duration, []))
      a.paused = true
      m.actions.set(chosen, a.setEffectiveWeight(0).play())
    }
    if (this.act(id, chosen, toward) === null || !m.move) return null
    const impact = m.spec.lands?.[chosen] ?? STRIKE[chosen] ?? land
    m.move.weapon = weapon
    m.move.land = impact
    this.ready(id, chosen === "Throw" ? null : weapon)
    return impact
  }
  // Plays a move once, turned toward `toward` while it plays. Resolves to the seconds until it lands (clips.ts
  // STRIKE), or null when the figure is not standing, or has no such clip.
  act(id: string, clip: string, toward?: { x: number; z: number }) {
    const m = this.on ? this.items.get(id) : undefined
    if (!m || this.standees.down.has(id) || this.standees.offstage.has(id)) return null
    const action = m.actions.get(clip)
    if (!action) return null
    if (m.tool) this.tool(id, null)
    if (m.move && m.move.action !== action) m.move.action.setEffectiveWeight(0)
    m.move = { clip, action, t: 0, fromBowIdle: clip === "Shoot" && m.shown === "Bow Idle" && (m.bowIdle?.getEffectiveWeight() ?? 0) > 0.5 }
    const c = m.cast
    m.aim = toward && Math.hypot(toward.x - c.x, toward.z - c.z) > 0.2 ? Math.atan2(toward.x - c.x, toward.z - c.z) : null
    return m.spec.lands?.[clip] ?? STRIKE[clip] ?? 0
  }
  // A move held at one moment, for a capture: it stays there until another move or `act` replaces it.
  pose(id: string, clip: string, seconds: number, toward?: { x: number; z: number }) {
    if (this.act(id, clip, toward) === null) return false
    const m = this.items.get(id) as Model
    if (m.move) Object.assign(m.move, { t: seconds, held: true, fromBowIdle: false })
    return true
  }
  // An object in a figure's hand, the arm held out before it as one hands something over (`out`), or at its side.
  // `instant` puts the arm where it goes at once, as after
  // a cut. False for a figure with no arm to hold it, when the host shows the object some other way.
  hold(id: string, item: THREE.Object3D, out: boolean, instant = false) {
    const m = this.on ? this.items.get(id) : undefined
    if (!m || this.standees.down.has(id) || this.standees.offstage.has(id)) return false
    if (m.tool) this.tool(id, null)
    // The right hand, or the left while a blade is kept ready in the right.
    const side = this.readied.get(id) === "blade" || (m.readyId && WEAPONS[m.readyId] !== "bow") ? "L" : "R"
    const arm = armBones(m.root, side)
    if (!arm) return false
    // Switching hands opens the previous hand's fingers so they do not stay clenched on air.
    if (m.given && m.given.side !== side && !m.given.opened) {
      m.grasps?.[m.given.side]?.open()
    }
    if (m.given?.item && m.given.item !== item) disposePropObject(m.given.item)
    const sameSide = m.given?.side === side
    m.given = { item, side, arm, out, w: instant ? (out ? 1 : 0) : sameSide ? (m.given?.w ?? 0) : 0, gone: null, disposeOnDone: true }
    this.group.add(item)
    return true
  }
  // An empty hand put out to a spot, as into a pocket or for someone's wrist, till `letGo`. What is held in that hand is
  // put away first. False for a figure with no arm to reach with.
  reachFor(id: string, at: THREE.Vector3) {
    const none = new THREE.Group()
    if (!this.hold(id, none, true)) return false
    none.removeFromParent()
    Object.assign((this.items.get(id) as Model).given as Given, { item: null, at: at.clone() })
    return true
  }
  // Put away what a figure holds: it shrinks from its hand, or is gone at once, and the arm comes back to its side.
  // With `only`, it lets go of that object alone, not one it was given since.
  // With `keepAlive`, the item is detached without disposing its GPU resources (for hand-to-hand transfers).
  letGo(id: string, slow = true, only?: THREE.Object3D, keepAlive = false) {
    const g = this.items.get(id)?.given
    if (!g || (only && g.item !== only)) return
    g.out = false
    if (slow && g.item) {
      g.gone = 0
      g.disposeOnDone = !keepAlive
    } else {
      if (g.item) {
        if (keepAlive) g.item.removeFromParent()
        else disposePropObject(g.item)
      }
      g.item = null
    }
  }
  // The arm out, or coming back, and the object put in its hand, after the clip and the figure have been placed.
  private holding(m: Model, dt: number) {
    const g = m.given as Given
    g.w = THREE.MathUtils.clamp(g.w + ((g.out ? 1 : -1) * dt) / REACH_S, 0, 1)
    const k = THREE.MathUtils.smootherstep(g.w, 0, 1)
    const root = m.root
    root.updateWorldMatrix(true, true)
    const [, upper, forearm, handBone] = g.arm
    if (k > 0) {
      const local = (o: THREE.Object3D) => root.worldToLocal(o.getWorldPosition(new THREE.Vector3()))
      const s = local(upper)
      const arm = s.distanceTo(local(forearm)) + local(forearm).distanceTo(local(handBone))
      // The figure's own +x is its left and +z ahead: the hand a little in toward the middle, below the shoulder and
      // well out before it, the elbow down and out.
      const sx = g.side === "L" ? 1 : -1
      const wrist = s.clone().add(new THREE.Vector3(-sx * 0.05, -0.3, 0.88).multiplyScalar(arm))
      if (g.at) {
        // As far toward the spot as the arm goes, never quite straight.
        const to = root.worldToLocal(this.group.localToWorld(g.at.clone())).sub(s)
        wrist.copy(s).add(to.clampLength(0, arm * 0.94))
      }
      reachArm(root, g.side, wrist, new THREE.Vector3(sx, -1, -0.4), k)
      root.updateWorldMatrix(true, true)
    }
    if (g.gone !== null) g.gone += dt
    const held = m.grasps?.[g.side]
    if (g.item && held) {
      // In a closed hand, across the palm. The seat is carried by the wrist, which is scaled as the skeleton is.
      if (g.item.parent !== held.seat) held.seat.add(g.item)
      g.item.position.set(0, 0, 0)
      g.item.rotation.set(0, 0, Math.PI / 2)
      const size = HELD * (g.gone === null ? 1 : Math.max(0.001, 1 - g.gone / STOW_S))
      g.item.scale.setScalar(size / held.seat.getWorldScale(new THREE.Vector3()).x)
      held.close(1)
      if (g.gone !== null && g.gone >= STOW_S) {
        if (g.disposeOnDone === false) g.item.removeFromParent()
        else disposePropObject(g.item)
        g.item = null
      }
    } else if (g.item) {
      const hand = handBone.getWorldPosition(new THREE.Vector3())
      const fore = forearm.getWorldPosition(new THREE.Vector3())
      // In the palm, a little on from the wrist along the hand, lying across it as the figure faces.
      const at = hand.clone().addScaledVector(hand.clone().sub(fore).normalize(), 0.07 * (m.cast.height / 1.8))
      g.item.position.copy(this.group.worldToLocal(at))
      // Held out, it lies across the hand as one offers it. At the side, it points ahead in the fist.
      g.item.quaternion.setFromEuler(new THREE.Euler(0, (m.yaw ?? m.cast.ry) + (1 - k) * (Math.PI / 2), 0))
      g.item.scale.setScalar(HELD * (g.gone === null ? 1 : Math.max(0.001, 1 - g.gone / STOW_S)))
      g.item.visible = root.visible
      if (g.gone !== null && g.gone >= STOW_S) {
        if (g.disposeOnDone === false) g.item.removeFromParent()
        else disposePropObject(g.item)
        g.item = null
      }
    }
    // Let go, the fingers open once: a clip that does not move them would leave them closed on nothing.
    if (!g.item && held && !g.opened) {
      held.open()
      g.opened = true
    }
    if (!g.item && g.w === 0) m.given = null
  }
  // Keep a weapon in hand between moves, the bow its shot uses or the blade its cut does, or put it away. False when
  // the figure has no move that wields it.
  ready(id: string, what: "bow" | "blade" | WeaponId | null) {
    if (what) this.readied.set(id, what)
    else this.readied.delete(id)
    const m = this.items.get(id)
    if (!m) return false
    const gear = this.gear.get(id)?.weapons
    if (gear?.length === 0 && (what === "blade" || what === "bow")) what = null
    m.stowed = !what && (!!m.readyId || !!m.stowed)
    const selected = what && isWeapon(what) ? this.look(id, what) : what ? gear?.filter(isWeapon).find(w => rangedWeapon(w) === (what === "bow")) : undefined
    if (!what && m.readyId) m.stowing = m.readyId
    if (what) m.stowing = undefined
    // A figure modelled with a staff has it in hand already, and stands with it unless its own is a magic one.
    if (selected === "quarterstaff" && m.carried?.prop && !this.gear.get(id)?.enchanted?.quarterstaff) {
      m.readyId = undefined
      m.ready = null
      return true
    }
    m.readyId = m.armed?.present ? selected : undefined
    if (m.readyId) {
      m.ready = weaponGripClip(m.readyId, false)
      return true
    }
    const clip = what ? m.spec.moves?.[what === "bow" ? "ranged" : "melee"] : undefined
    m.ready = what === "bow" && m.bowIdle ? "Bow Idle" : clip && m.actions.has(clip) ? clip : null
    return !what || !!m.ready
  }
  // A long figure in a fight is drawn back from its mark so its head meets its foe. It stays so once the fight is done, and
  // dead, or it would slide forward over them.
  private drawBack(m: Model, dt: number, ease: boolean) {
    const c = m.cast
    if (!c.body || (!c.back && !this.guarding.has(c.id) && !this.standees.down.has(c.id))) return
    const key = `${c.x.toFixed(1)},${(c.y ?? 0).toFixed(1)},${c.z.toFixed(1)},${c.ry.toFixed(1)}`
    // A body on the ground stays where it fell.
    if (m.backFor?.key !== key && !(c.back && this.standees.down.has(c.id))) {
      const ground = (p: readonly [number, number, number]) => !this.floor || !!this.floor.sample(p[0], p[2], c.y ?? 0, 0.5, 0.5)
      m.backFor = { key, back: setBack(c, this.solid, ground) }
    }
    const want = m.backFor?.back ?? c.back ?? 0
    const was = c.back ?? 0
    c.back = ease ? THREE.MathUtils.clamp(want, was - dt * 3, was + dt * 3) : want
  }
  // Stand ready for a fight, or easy again.
  guard(id: string, on: boolean) {
    if (on) this.guarding.add(id)
    else this.guarding.delete(id)
  }
  // Whether they stand ready for a fight.
  guards(id: string) {
    return this.guarding.has(id)
  }
  // A figure's own clip over a sill or a rail, or null for one with none, or down, or unseen.
  crossingShape(id: string, clip: Crossing): CrossingShape | null {
    const m = this.on ? this.items.get(id) : undefined
    const action = m?.actions.get(clip)
    const own = m?.crossed.get(clip)
    if (!m || !action || !own || this.standees.down.has(id) || this.standees.offstage.has(id)) return null
    const scale = m.root.scale.y
    // A wrist is this far over what its palm is on.
    const palm = own.by === "hand" ? 0.027 * m.cast.height : 0
    return { seconds: seconds(action), top: own.top * scale + m.lift - palm, reach: own.reach * scale }
  }
  // A flash, and the hit clip unless a move it makes instead answers the blow.
  hit(id: string, color: string, strength = 1, flinch = true) {
    const m = this.items.get(id)
    if (!m) return
    this.hits.set(id, { color: new THREE.Color(color), strength: THREE.MathUtils.clamp(strength, 0, 1.5), t: 0 })
    if (flinch) m.hitT = 0
  }
  // Held in the light while the place about them dims (Stage.limelight): the figure's colours are multiplied by
  // `gain`, whose parts may pass 1, so it shows as bright as it was, or warmer. Null lets it go.
  spotlit(id: string, gain: THREE.Color | null) {
    if (!this.items.has(id)) return
    if (gain) {
      this.gains.set(id, gain)
      this.released.delete(id)
    } else if (this.gains.delete(id)) this.released.add(id)
  }
  // Put down, or stood up, at once: for someone already down when the scene shows, and with motion off. And put low,
  // or up, at once.
  settle(id: string) {
    const m = this.items.get(id)
    if (m) m.fallT = this.standees.down.has(id) ? (m.fall?.getClip().duration ?? 1) : 0
  }
  settleLow(id: string) {
    const m = this.items.get(id)
    if (m) m.lowT = this.standees.low.has(id) ? 1 : 0
  }
  // The figures, for a ray to pick from. A skinned mesh keeps the bounds of the pose it was first picked in, so they
  // are dropped here and worked out again from the pose it is in now.
  pickable() {
    for (const m of this.items.values())
      for (const mesh of m.meshes)
        if (mesh instanceof THREE.SkinnedMesh) {
          mesh.boundingSphere = null as unknown as THREE.Sphere
          mesh.boundingBox = null as unknown as THREE.Box3
        }
    return this.group
  }
  maskSources(): MaskSource[] {
    if (!this.on) return []
    // A figure whose outline is cut by its texture (see lab/stage-art/figure.ts) is masked by that same cut.
    return [...this.items.values()].flatMap((m) =>
      m.meshes.map((src) => {
        const mat = src.material as Mat
        return mat.alphaTest > 0 && mat.map ? { src, map: () => mat.map } : { src }
      })
    )
  }
  // The figures' materials: those that carry their own light, or those the engine lights.
  materials(ownLight: boolean): THREE.Material[] {
    return [...this.items.values()].filter((m) => !!m.spec.ownLight === ownLight).flatMap((m) => m.materials)
  }
  // The camera has cut to somewhere else: a figure that turns toward it is turned at once.
  reset() {
    for (const m of this.items.values()) {
      m.yaw = null
      m.side = null
      m.gaze?.reset()
    }
  }
  // With motion off the figure holds its pose, and a fall or a rise is put at its end. A flash still fades.
  // `real` is the frame before any slow motion, which a hit-stop is measured in.
  update(elapsed: number, motion: boolean, camera: THREE.Camera, real = elapsed) {
    if (!motion) this.holds.clear()
    if (!this.on) return
    camera.updateMatrixWorld()
    const view = camera.matrixWorldInverse.elements
    for (const m of this.items.values()) {
      for (const mesh of m.meshes) {
        if (mesh.frustumCulled && mesh instanceof THREE.SkinnedMesh) mesh.boundingSphere = null as unknown as THREE.Sphere
      }
      for (const s of m.shadows) s.boundingSphere = null as unknown as THREE.Sphere
      const skins = m.skins
      if (skins) {
        const { x, y = 0, z, id, height } = m.cast
        const depth = -(view[2] * x + view[6] * (y + height * 0.5) + view[10] * z + view[14])
        const far = !this.subjects.includes(id) && (this.speaking.get(id) ?? 0) <= performance.now() &&
          useDistantSkin(depth, height, camera.projectionMatrix.elements[5], skins.distant)
        if (far !== skins.distant) {
          skins.distant = far
          for (const mesh of skins.near) mesh.visible = !far
          for (const mesh of skins.far) mesh.visible = far
          this.lodRevision++
        }
      }
      const c = m.cast
      const own = this.holds.pace(c.id, elapsed, real)
      const dt = own.dt
      const step = motion ? dt : 0
      // Down by the rules at once. Its body keeps its feet until the finish lets it go.
      const down = this.standees.down.has(c.id) && !own.finish
      if (m.tool && (down || !motion)) this.tool(c.id, null)
      m.tool?.before()
      const length = m.fall?.getClip().duration ?? 1
      if (!motion) m.fallT = down ? length : 0
      else m.fallT = THREE.MathUtils.clamp(m.fallT + (down ? step : -step * 1.4), 0, length)
      const f = Math.min(1, m.fallT / 0.12)
      let h = 0
      if (m.hitT !== null && m.hit && motion) {
        const d = m.hit.getClip().duration
        m.hitT += step
        if (m.hitT >= d) m.hitT = null
        else h = Math.min(1, m.hitT / 0.06, (d - m.hitT) / 0.2)
      } else m.hitT = null
      // A move runs once through, eased in and out, over whatever else the figure is doing. Falling ends it.
      let v = 0
      // The stage keeps the time of a way over a sill, and the figure's clip follows it.
      const over = motion && !down ? c.crossing : undefined
      const overBy = over && m.actions.get(over.clip)
      if (over && overBy) {
        if (m.move?.action !== overBy) this.act(c.id, over.clip)
        if (m.move) m.move.t = over.t - step
      } else if (m.move && (CROSSINGS as string[]).includes(m.move.clip)) this.stopAction(c.id)
      // What their arms are busy with leaves nothing in their hands.
      const travels = motion && !down && ((c.walking && isTravel(c.pace) && m.gaits.some((g) => g.gait === c.pace)) || !!over)
      const readyId = travels ? undefined : m.readyId
      const ready = travels ? null : m.ready
      const mv = m.move
      if (mv) {
        const d = mv.action.getClip().duration
        if (!mv.held) mv.t += step
        if (!mv.held && (mv.t >= d || down || !motion)) {
          this.stopAction(c.id)
        } else {
          v = mv.held ? 1 : Math.min(1, mv.t / 0.12, (d - mv.t) / 0.18)
          // Skip picking up the arrow if it is already nocked. Rejoin the
          // normal clip at one second so the release still lands on cue.
          mv.action.time = mv.fromBowIdle && mv.t < 1 ? BOW_NOCK_TIME + (1 - BOW_NOCK_TIME) * mv.t : mv.t
          mv.action.setEffectiveWeight((1 - f) * (1 - h) * v)
        }
      }
      // Walking takes over from standing as the cast member sets off, and gives way again as they stop. They move in
      // the gait for their pace and speed, each played at the rate that keeps its feet on the ground (gaits.ts).
      const w = m.gaits.length ? c.walk : 0
      // A readied bow replaces only the standing share. A shot plays once
      // over it, then returns to the same stance until the story puts it away.
      const standing = (1 - f) * (1 - h) * (1 - v) * (1 - w)
      const readyBow = !m.tool && m.bowIdle && ready === "Bow Idle" && !down ? 1 : 0
      m.bowT = motion ? THREE.MathUtils.clamp(readyBow, m.bowT - dt * 4, m.bowT + dt * 4) : readyBow
      const bowWeight = standing * THREE.MathUtils.smoothstep(m.bowT, 0, 1)
      m.bowIdle?.setEffectiveWeight(bowWeight)
      const draw = readyId && !down ? 1 : 0
      m.readyWeight = motion ? THREE.MathUtils.clamp(draw, m.readyWeight - dt * 4, m.readyWeight + dt * 4) : draw
      if (!m.readyWeight || down) m.stowing = undefined
      const blade = readyId ?? m.stowing
      // What is kept in hand is carried through a stride, where the walk would swing it (hold.ts, stride). A blow, a hit
      // and a fall each take the arms back as they come in.
      const readied = readyId ?? ready
      if (readied) m.carrying = readied
      const carries = readied && !m.tool && !down ? 1 : 0
      m.carryT = motion ? THREE.MathUtils.clamp(carries, m.carryT - dt * 4, m.carryT + dt * 4) : carries
      const stride = THREE.MathUtils.smoothstep(w, 0, 1)
      const striding = m.tool ? 0 : (1 - f) * (1 - h) * (1 - v) * stride
      const swordWeight = !m.tool && m.swordIdle && blade && WEAPONS[blade] === "cut" ? (standing - bowWeight) * m.readyWeight : 0
      const available = motion && !down && !m.fallT && !h && !m.move && !this.standees.offstage.has(c.id)
      const freeHands = !m.tool && !m.given && !m.ready && !blade && !this.gear.get(c.id)?.shield
      const upright = !m.seat && !c.walking && !w
      const native = m.body?.advance(step, available, freeHands, upright, m.body.low || (!m.lowT && !this.standees.low.has(c.id))) ?? 0
      // Someone hidden who creeps goes from their crouch to the sneak and back, and never stands up between the two. A
      // figure with no sneak of its own bends a little into its walk instead.
      const hidden = this.standees.low.has(c.id)
      const creeps = c.pace === "sneak" && (c.walking || c.walk > 0)
      const sneaks = creeps && m.gaits.some((g) => g.gait === "sneak")
      let lowWant = 0
      if (down) lowWant = 0
      else if (c.lowMove) lowWant = 0.88
      else if (creeps && !sneaks && m.crouchAdditive) lowWant = Math.max(0.55, hidden ? 1 - c.walk : 0)
      else if (hidden && sneaks) lowWant = 1
      else if (hidden && !c.walking) lowWant = 1 - c.walk
      m.lowT = motion ? THREE.MathUtils.clamp(m.lowT + THREE.MathUtils.clamp(lowWant - m.lowT, -dt * 3, dt * 1.8), 0, 1) : lowWant
      const kneeling = m.body?.kneeling ?? 0
      const crouchWeight = (1 - kneeling) * (1 - f) * THREE.MathUtils.smootherstep(m.lowT, 0, 1) * (hidden && sneaks ? 1 - w : 1)
      let seatWeight = 0
      if (m.seat) {
        if (c.walking) {
          m.seat.stop()
          m.seat = null
        } else {
          seatWeight = standing * (1 - m.lowT)
          m.seat.setEffectiveWeight(seatWeight)
        }
      }
      m.crouch?.setEffectiveWeight(crouchWeight)
      const fullPosture = (m.crouch && !m.crouchAdditive ? crouchWeight : 0) + (m.seat && !m.seatAdditive ? seatWeight : 0)
      const guard = this.guarding.has(c.id) && !m.tool && !down && !m.seat ? 1 : 0
      m.guardT = motion ? THREE.MathUtils.clamp(guard, m.guardT - dt * 3, m.guardT + dt * 3) : guard
      // Low takes it over, and what is left of standing once a weapon's own stance and a gesture have theirs.
      const guardWeight = m.guardIdle
        ? Math.max(0, standing - native - bowWeight - swordWeight - fullPosture) * THREE.MathUtils.smoothstep(m.guardT, 0, 1) * (1 - m.lowT)
        : 0
      // A posed move has no legs of its own, so whoever stands ready keeps their stance under it.
      const posedMove = mv && !mv.action.getClip().tracks.length ? v * (1 - h) * (1 - f) : 0
      const under = guardWeight + (m.guardIdle ? posedMove * m.guardT : 0)
      if (m.guardIdle !== m.swordIdle) m.guardIdle?.setEffectiveWeight(under)
      m.swordIdle?.setEffectiveWeight(swordWeight + (m.guardIdle === m.swordIdle ? under : 0))
      m.idle?.setEffectiveWeight(Math.max(0, standing - native - bowWeight - swordWeight - fullPosture) - guardWeight + (m.guardIdle ? posedMove * (1 - m.guardT) : posedMove))
      // In deep water they keep afloat in place of any way of standing.
      m.floatT = m.afloat ? (motion ? THREE.MathUtils.clamp(c.afloat ? 1 : 0, m.floatT - dt * 3, m.floatT + dt * 3) : c.afloat ? 1 : 0) : 0
      if (m.afloat) {
        const floats = THREE.MathUtils.smoothstep(m.floatT, 0, 1)
        m.afloat.setEffectiveWeight(standing * floats)
        for (const a of new Set([m.idle, m.guardIdle, m.swordIdle, m.bowIdle])) a?.setEffectiveWeight(a.getEffectiveWeight() * (1 - floats))
      }
      const speed = c.gait ?? STRIDE
      const shares = gaitShares(
        m.gaits.map((g) => g.gait),
        speed,
        c.pace
      )
      // Gaits blended together keep one step, and one coming in takes up the stride where the one going out has it, so
      // the feet neither jump nor pull against each other.
      const { cadence } = gaitsTogether(m.gaits.map((g) => ({ gait: g.gait, speed: g.speed, share: shares[g.gait] ?? 0, seconds: seconds(g.action) })), speed, c.going)
      // A crawl, a swim or a climb comes in and goes out over a third of a second, since the body changes its whole shape.
      const shifts = m.gaits.some((g) => isTravel(g.gait) && (g.share > 0 || (shares[g.gait] ?? 0) > 0)) && m.gaits.some((g) => g.share > 0) && motion
      if (shifts) {
        let sum = 0
        for (const g of m.gaits) sum += shares[g.gait] = THREE.MathUtils.clamp(shares[g.gait] ?? 0, g.share - dt * 3, g.share + dt * 3)
        for (const g of m.gaits) shares[g.gait] = shares[g.gait]! / sum
      }
      const lead = m.gaits.find((g) => g.share > 0 && !isTravel(g.gait))
      for (const g of m.gaits) {
        const share = shares[g.gait] ?? 0
        if (isTravel(g.gait)) {
          g.share = share
          g.action.setEffectiveWeight((1 - f) * (1 - h) * (1 - v) * w * share)
          // Hands and feet go just as far as the body does, and back down a ladder the other way.
          g.action.setEffectiveTimeScale(c.pace === g.gait && c.walking ? (c.going ?? 0) / g.speed : 0)
          continue
        }
        if (share > 0 && lead && lead !== g) g.action.time = sameStep(lead.action.time / seconds(lead.action), lead.start, g.start) * g.action.getClip().duration
        g.share = share
        g.action.setEffectiveWeight((1 - f) * (1 - h) * (1 - v) * w * share)
        g.action.setEffectiveTimeScale(cadence * seconds(g.action))
      }
      if (m.hit) {
        m.hit.time = m.hitT ?? 0
        m.hit.setEffectiveWeight((1 - f) * h)
      }
      if (m.fall) {
        m.fall.time = m.fallT
        m.fall.setEffectiveWeight(f)
      }
      // The weapon the move needs shows while it plays, and one kept ready stays in hand after, standing, walking or
      // low, until the figure falls.
      const kept = !m.tool && !m.move && !down ? ready : null
      const hand = m.tool ? undefined : m.move ? m.move.weapon : !down ? blade : undefined
      const showing = hand ? weaponGripClip(hand, !!m.move) : m.move?.clip ?? kept
      if (showing !== m.shown) {
        m.wielding = m.armed?.show(showing) ?? null
        m.shown = showing
      }
      // Its own sword goes as it takes up a bow. It stays gone through a move that shows no weapon, as a stumble, and
      // once it has fallen.
      if ((m.modelled || m.worn) && !down && (m.wielding || !m.move)) {
        const both = !!m.tool || m.wielding?.what === "bow" || (!!hand && twoHanded(hand))
        const strapped = !!this.gear.get(c.id)?.shield && !both
        const holds = (side: "L" | "R") => both || (side === "L" && strapped) || m.wielding?.hand === side || (!!m.given?.item && m.given.side === side)
        const drawn = m.tool ? undefined : (hand ?? (m.wielding?.what === "sword" ? "longsword" : m.wielding?.what === "dagger" ? "dagger" : undefined))
        m.modelled?.clear({ L: holds("L"), R: holds("R"), bow: m.wielding?.what === "bow", drawn })
        m.worn?.show(drawn)
      }
      // Unwind post-mixer passes in reverse (LIFO) order of application (body -> hips -> a staff -> armed -> gaze -> face -> feet).
      // armed snapshots all rig joints (including Spine2/Neck/Head) before gaze runs, so gaze must unwind before armed.
      m.feet?.before()
      m.face?.before()
      m.gaze?.before()
      m.armed?.before()
      m.carried?.before?.()
      m.hips?.before()
      m.body?.before()
      m.mixer.update(step)
      m.body?.after()
      const walking = m.gaits.find((g) => g.gait === "walk")
      if (walking?.lead && !m.skins?.distant) m.hips?.update(walking.lead * walking.share * (1 - f) * (1 - h) * (1 - v) * w)
      // Staves planted beside a caster must release the wrist during a weapon move.
      const travelled = w * m.gaits.reduce((n, g) => n + (isTravel(g.gait) ? g.share : 0), 0)
      const carry = !m.carried?.prop || (!travels && travelled < 0.5 && m.floatT < 0.5 && !m.tool && !hand && !m.stowed && (!this.gear.has(c.id) || !!this.gear.get(c.id)?.fromBlock || !!this.gear.get(c.id)?.weapons?.includes("quarterstaff")))
      if (m.carried?.prop) m.carried.prop.visible = carry
      if (carry) m.carried?.update(1 - f, striding)
      if (hand && m.armed?.present) {
        const active = m.move
        // A stance of its own already holds up a weapon for one hand.
        const stance = !twoHanded(hand) && !rangedWeapon(hand) && !["staff", "thrust", "lash"].includes(WEAPONS[hand]) &&
          (WEAPONS[hand] === "cut" ? !!m.swordIdle || (!!m.guardIdle && m.guardT > 0) : !!m.guardIdle && m.guardT > 0)
        const archery = WEAPONS[hand] === "bow"
        m.armed.present({
          id: hand, clip: active?.clip ?? "Ready", time: active?.action.time ?? 0,
          land: active?.land ?? 0, duration: active?.action.getClip().duration ?? 0,
          weight: (1 - h) * (stance ? v : Math.max(m.readyWeight * (archery ? 1 - stride : 1), v)), shield: !!this.gear.get(c.id)?.shield,
          posed: active ? !active.action.getClip().tracks.length : !stance, rest: stance ? 0 : (1 - h) * (1 - v) * m.readyWeight,
          stride: (1 - f) * (1 - v) * stride,
        })
      } else if (m.move) {
        const { clip, action, fromBowIdle } = m.move
        const weight = fromBowIdle && action.time < 1 ? v + bowWeight : v
        m.armed?.after(clip, action.time, weight, undefined, fromBowIdle)
      } else if (kept === "Bow Idle" && m.bowIdle && bowWeight > 0) m.armed?.after(kept, m.bowIdle.time, bowWeight)
      else if (kept) m.armed?.rest(kept)
      if (striding > 0) m.armed?.stride?.({ held: m.carrying, weight: striding * m.carryT, shield: striding })
      // Lying out to swim they are higher in the water than upright in it.
      const swims = w * (m.gaits.find((g) => g.gait === "swim")?.share ?? 0)
      const risen = swims * SWIMS_HIGHER * c.height
      m.root.position.set(c.x, (c.y ?? 0) + m.lift + risen, c.z)
      // A model with no fall clip is tipped onto its back, as a card is.
      // Which face shows is settled as a card's is: the back past 100 degrees off its facing, the front again under 80.
      let want = c.ry
      if (m.spec.turn !== undefined && !down && m.fallT === 0) {
        const off = wrap(Math.atan2(camera.position.x - c.x, camera.position.z - c.z) - c.ry)
        const a = Math.abs(off)
        if (m.side === null) m.side = a > Math.PI / 2 ? 1 : 0
        else if (a > THREE.MathUtils.degToRad(100)) m.side = 1
        else if (a < THREE.MathUtils.degToRad(80)) m.side = 0
        const seen = m.side ? wrap(off - Math.PI) : off
        want = c.ry + Math.sign(seen) * Math.max(0, Math.abs(seen) - THREE.MathUtils.degToRad(m.spec.turn))
      } else if (m.yaw !== null && (down || m.fallT > 0)) want = m.yaw
      else if (m.aim !== null) want = m.aim
      this.drawBack(m, dt, motion && m.yaw !== null && !this.standees.offstage.has(c.id))
      // It turns with weight. One walking keeps closer to the way it goes than one turning where it stands.
      if (m.yaw === null || !motion) {
        m.yaw = want
        m.spin = 0
      } else {
        const swung = swingToward({ yaw: m.yaw, spin: m.spin }, want, dt, c.walking ? 12 : 8)
        m.yaw = swung.yaw
        m.spin = swung.spin
      }
      if (c.back) m.root.position.set(c.x - Math.sin(m.yaw) * c.back, (c.y ?? 0) + m.lift, c.z - Math.cos(m.yaw) * c.back)
      m.root.rotation.set(m.fall ? 0 : -(m.fallT / length) * (Math.PI / 2 - 0.04), m.yaw, 0, "YXZ")
      // Held to the middle of what they cross, as far as the clip has them. Its hips carry the body from there.
      const held = over && overBy ? v * (1 - f) * (1 - h) : 0
      if (over && held) m.root.position.lerp(this.foot.set(over.x, over.y + m.lift, over.z), held)
      // Someone on the move leans ahead and into their turns, about the ground they stand on. A long beast only banks,
      // since tipping it ahead would put its head in the ground.
      if (!down && m.fallT === 0 && motion) {
        m.lean = locomotionLean(m.lean, { going: c.walking && !held && !travels ? (c.going ?? 0) : 0, spin: m.spin }, dt)
        const pitch = c.body ? 0 : m.lean.pitch
        if (pitch || m.lean.roll) {
          m.root.rotation.x = pitch
          m.root.rotation.z = m.lean.roll
          m.root.position.add(this.foot.set(0, m.lift, 0).applyEuler(m.root.rotation))
          m.root.position.y -= m.lift
        }
      } else if (m.lean.going || m.lean.pitch || m.lean.roll) m.lean = { ...UPRIGHT }
      if (own.finish === "lightning") {
        m.root.position.x += Math.sin(own.left * 190) * 0.025
        m.root.position.z += Math.sin(own.left * 233) * 0.025
        m.root.rotation.z = Math.sin(own.left * 211) * 0.045
      }
      if (m.gaze) {
        const g = this.gazes.get(c.id)
        // Only layer conversational head/neck gaze when unarmed and calm (standing or seated),
        // keeping Bow Idle, Sword Idle, and combat poses purely on their authored animations.
        const calm = standing * (1 - THREE.MathUtils.smoothstep(m.bowT, 0, 1)) * (1 - m.readyWeight)
        let angles: GazeAngles | null = null
        if (g && calm > 0.01) {
          let pt: { x: number; y: number; z: number } | null = null
          if ("castId" in g) {
            const t = this.cast.find((o) => o.id === g.castId)
            if (t && !this.standees.offstage.has(t.id) && !this.standees.down.has(t.id)) pt = { x: t.x, y: eyeHeight(t), z: t.z }
          } else {
            pt = g
          }
          if (pt) {
            angles = computeGazeAngles({ x: c.x, y: eyeHeight(c), z: c.z, yaw: m.yaw }, pt, { seated: Boolean(m.seat || c.seated) })
          }
        }
        m.gaze.after(dt, motion, angles, calm)
        if (m.face) {
          const voice = motion && this.speech?.id === c.id && !this.standees.offstage.has(c.id) ? this.speech.sample() : undefined
          m.face.update(step, angles, voice, down || !motion ? 0 : (1 - h) * (1 - f), motion && !down && standing > 0.98, this.smiles.has(c.id))
        }
      }
      m.armed?.clearHead?.()
      const shown = !this.standees.offstage.has(c.id)
      // Their feet keep to the treads as they crouch and as they sneak, which is a crouch of the clip's own.
      const crouching = Math.max(THREE.MathUtils.smootherstep(m.lowT, 0, 1), sneaks ? w : 0)
      m.feet?.update(c.y ?? 0, step, shown && !m.seat && !kneeling && !down && !m.fallT && !m.move && !h && !skins?.distant && motion && travelled < 0.02 && !c.afloat && !travels, crouching, w > 0 ? treadOf(m.gaits) : undefined)
      if (m.tool) {
        m.armed?.hideShield?.()
        if (!m.tool.update(step)) this.tool(c.id, null)
      } else m.armed?.alignShield?.()
      m.conditions.update(step, shown && m.fallT === 0, m.lowT)
      m.root.visible = shown
      m.holder.visible = shown
      if (shown) m.holder.wake()
      else m.holder.rest()
      if (m.given?.item) m.given.item.visible = !m.tool && shown
      if (m.given && !m.tool) this.holding(m, motion ? dt : 1)
      const flash = this.hits.get(c.id)
      const gain = this.gains.get(c.id)
      if (flash || gain || this.released.has(c.id)) {
        if (flash) flash.t += dt
        const k = flash ? Math.max(0, 1 - flash.t / 0.45) * flash.strength : 0
        m.materials.forEach((mat, i) => {
          mat.color.copy(m.base[i])
          mat.emissive.copy(m.glow[i])
          if (flash) {
            mat.color.lerp(flash.color, Math.min(0.7, 0.6 * k))
            mat.emissive.copy(flash.color).multiplyScalar(0.035 * k).add(m.glow[i])
          }
          if (gain) {
            mat.color.multiply(gain)
            mat.emissive.multiply(gain)
          }
        })
        if (flash && k <= 0) this.hits.delete(c.id)
        this.released.delete(c.id)
      }
    }
  }
  dispose() {
    this.disposed = true
    this.reflective.clear()
    this.studio?.dispose()
    this.studio = null
    const seen = new Set<THREE.Texture>()
    for (const m of this.items.values()) {
      m.conditions.set([])
      m.mixer.stopAllAction()
      m.tool?.dispose()
      m.outfit?.dispose()
      m.carried?.dispose()
      m.armed?.dispose()
      if (m.given?.item) disposePropObject(m.given.item)
      for (const mesh of m.meshes) {
        if (mesh instanceof THREE.SkinnedMesh) mesh.skeleton.dispose()
        mesh.geometry.dispose()
      }
      for (const s of [...m.shadows, ...m.strands]) s.geometry.dispose()
      for (const mat of m.materials) disposeMaterial(mat, seen)
    }
    this.items.clear()
  }
}
