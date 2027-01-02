import { isImplement } from "./figures/tools"
import { attackWeapon, missileOf, rangedWeapon, throwable, type WeaponId, weaponName } from "./figures/armory"
import { MagicLayer, natureResidue, type AftermathSpec, type LastingMagic } from "./lasting-magic"
import { CombatCamera } from "./combat-camera"
import type { WeaponStyle } from "./weapon-traces"
import type { SpellSignature } from "./spell-traces"
import * as THREE from "three"
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js"
import { OrbitControls } from "three/addons/controls/OrbitControls.js"
import { backdrop } from "./backdrop"
import type { Footprint } from "./builders/types"
import { type ActiveTakeMove, CameraController } from "./camera-controller"
import { ScreenCurtain } from "./curtain"
import { emitStageDiagnostic, errorDetails } from "./diagnostics"
import { HandPropCoordinator } from "./hand-props"
import { HeldFlames } from "./held-flames"
import { pickInspectShot } from "./inspect-view"
import { type BodyAct, type EffectEnd, type EffectEvent, type EffectKind, effectColor, Effects, type Element, type PropKind, propMesh, type Shot, type SoundCue, stereoPan } from "./effects"
import { Bank, GLIDE, glideAt } from "./bank"
import { GroundDrape } from "./ground-drape"
import { buildGroundMarks, disposeGroundMarks, type GroundMark, type GroundPoint, updateGroundMarks } from "./ground-marks"
import type { CrowdLibrary, CrowdLibraryMeta } from "./figures/cards"
import { SLUNG } from "./figures/clips"
import type { FigureCondition } from "./figures/conditions"
import { FINISH_HOLD, HIT_STOP, isFinish } from "./figures/contact"
import { Crowd } from "./figures/crowd"
import { crowdLimits } from "./figures/crowd-figures"
import type { Pace } from "./figures/gaits"
import { ascent, crawl, leap, type Moment, type Passage, SUNK, swim } from "./figures/travel"
import type { BodyCue } from "./figures/body-language"
import { rescuePose } from "./figures/rescue"
import { Models } from "./figures/models"
import { movesFor, UNARMED_MOVES, WEAPON_MOVES } from "./figures/uses"
import { type CastMember, Standees } from "./figures/standees"
import { contrasted, lampPools } from "./contrast"
import { type CrossedLeg, type Crossing, type CrossingShape, crossingAt, crossingOf, openBeside, topBetween } from "./figures/crossings"
import { groundEdges } from "./ground-edges"
import { type GroundScatter, scatterGround } from "./ground-scatter"
import { CAMERA_NEAREST } from "./kit/camera"
import { type CameraKeyFilter, type CameraKeyTracker, createCameraKeyTracker } from "./kit/camera-keys"
import { letGo, V } from "./kit/geometry"
import { createRand, hash01, hashSeed } from "./kit/rng"
import { type CameraMove, type Ease, eased, type Impact, type Limelight } from "./director"
import { ambient, birds, buoyancy, type Disposable, dust, embers, type Layer, type LifeUpdate, land, rain, smoke, swayed } from "./life"
import { LookControls } from "./look"
import { QueueLoop } from "./loops/queue"
import { bakeFireRadiance } from "./materials/fire-radiance"
import { cloudShadowStrength, createShared, patchStageAtmosphere, type SharedUniforms, sunlit } from "./materials/atmosphere"
import { groundUniforms } from "./materials/ground"
import { createMaterialLibrary, type MaterialLibrary } from "./materials/library"
import { FramePace } from "./frame-pace"
import { autoTier, DEFAULT_FLAGS, type Flags, TIERS, type TierName } from "./quality"
import { DepthFirst, inPlain } from "./render/depth-first"
import { discardRenderer } from "./render/discard"
import { DynamicResolution } from "./render/dynamic-resolution"
import { PlanarMirror } from "./render/mirror"
import { Painted } from "./render/painted"
import { Pipeline } from "./render/pipeline"
import { sendTextures, texturesOf } from "./render/send-textures"
import { textureMiB } from "./render/texture-memory"
import { GpuTimer } from "./render/gpu-timer"
import { skyMaterial, skyRenderOrder } from "./sky"
import { buildSetGeometry, populateCrowd } from "./spec/build"
import { bodiesHide, bodyCrosses, bodyGap, bodyPoints } from "./spec/body"
import { frameShot, type ResolvedShot, resolveCast, resolveShots } from "./spec/resolve"
import { type SetSpec, setSpecSchema } from "./spec/set"
import {
  bendAt,
  BRISK_PACE,
  cornerSpeed,
  evenPlan,
  headingOf,
  isAirborneOrSwimTraversal,
  isLeap,
  isLowTraversal,
  type LegPath,
  legPath,
  type StageTraversalLeg,
  type StridePlan,
  stridePlan,
  travelPace,
  traversalElevation,
  traversalSpeedMultiplier,
  turnHold,
  turnToward,
  WALK_PACE,
  wrapAngle,
} from "./traversal-motion"
import { clearLine, figurePoints, inRoom, type Lens, roomAt, roomContaining, type Seen, type Sight, CELL as SIGHT_CELL, solidAt, viewCost } from "./spec/sight"
import { type StagingShot, type StagingSpec, stagingSpecSchema } from "./spec/staging"
import { served } from "./served"
import { createCapsuleShadows, createShadowCache, createSteadyShadows, nextPoseTick, SHADOW_MOVING_LAYER, type ShadowCache } from "./three-kit"
import { clearView, type ViewCost } from "./spec/view"
import { BODY, doorways, footprintGap, onFootprint, reachOver, routeOver, standingRoom } from "./spec/walk"
import { Floor } from "./surface"
import { Water } from "./water"
import { RoomLightingController, type RoomLightingSample } from "./room-lighting"
import { RoomSpots } from "./room-spots"
import { RoofCutaway, roomPortals, RoomVisibility } from "./room-visibility"
import { RoomProbes } from "./room-probes"
import { SimTimers } from "./sim-timers"
import { StageLifecycleController } from "./stage-lifecycle"
import {
  evaluateStoryLighting,
  lightFlicker,
  phaseAt,
  STORY_LIGHT_SLOTS,
  StoryLightingController,
  type StoryLightingState,
  type TimePhase,
} from "./story-lighting"
import { cutForCulling, finishShaders, StageVR, type VRCameraMode, type VROptions } from "./vr"
import type { VRBoardState } from "./vr-board"
import { VRLoadingSanctuary } from "./vr-loading"
import { driftIn, fitView, minFov, type Spot, type TripodPoint, tripodView, type View } from "./tripod"

// The Stage runtime: one set (plus an optional staging) rendered into a canvas it owns inside `container`.
// Plain imperative three.js; the host (a React component) creates it, calls shot()/setTier()/pause(), and disposes it.

export interface StageOptions {
  container: HTMLElement
  set: unknown
  staging?: unknown
  tier?: TierName | "auto"
  flags?: Partial<Flags>
  controls?: boolean
  motion?: boolean
  // Readied for a headset (vr.ts): a smoothed canvas, which the headset's picture takes after, and shaders that finish
  // their own colour.
  vr?: boolean
  // Optional existing WebGLRenderer handed over from a VR Loading Sanctuary so the WebXR session never drops on scene change.
  renderer?: THREE.WebGLRenderer
  // Crowd art for a library id; defaults to the repo-hosted libraries under /stage/crowd/<id>/.
  crowdLibrary?: (id: string) => Promise<CrowdLibrary | null>
  onProgress?: (message: string) => void
  // Runs after the set and cast load, before atmosphere/capsule patching, static shadow baking, shader precompilation,
  // and frame 1. Returns an optional cleanup function called on dispose().
  dress?: (stage: Stage) => Promise<(() => void) | void> | (() => void) | void
}

export interface StageStats {
  fps: number
  calls: number
  triangles: number
  people: number
  cards: number
  tier: TierName
  dpr: number
  resolutionScale: number
  dynamicResolution: boolean
  samples: number
  paintHeight: number
  aa: string
  ao: boolean
  bloom: boolean
  dof: boolean
  shot: string | null
  // The director's name for the take on screen (director.ts), when a take put it there.
  take: string | null
  // The painted point the camera stands at, in a painted set.
  point: string | null
  camera: number[]
  programs: number
  frame: number
}

// A spoken line: by a cast member, or by someone in the crowd (a world point to anchor the bubble).
export interface StageLine {
  castId?: string
  point?: () => THREE.Vector3
  name?: string
  text: string
  seconds: number
}
type Events = { line: StageLine; cue: string; contextLost: { reason: string }; contextRestored: undefined }

export async function defaultCrowdLibrary(id: string): Promise<CrowdLibrary | null> {
  const base = `/stage/crowd/${id}`
  const res = await fetch(served(`${base}/atlas.json`))
  if (!res.ok) return null
  const meta = (await res.json()) as CrowdLibraryMeta
  return { meta, front: { rgb: `${base}/front-rgb.webp`, alpha: `${base}/front-a.webp` }, back: { rgb: `${base}/back-rgb.webp`, alpha: `${base}/back-a.webp` } }
}

// On a painted set a cast member whose card has been repainted as a photograph shows that one: the same file name in a
// `photoreal` folder beside the painted card. /stage/photoreal.json lists the cards that have one (lab/stage-art/cards.ts
// publish). Art from elsewhere, such as a hero painted on the player's machine, stays as it is.
async function photographs(staging: StagingSpec) {
  const listed = new Set<string>(
    await fetch(served("/stage/photoreal.json"))
      .then((r) => (r.ok ? r.json() : []))
      .catch(() => [])
  )
  if (!listed.size) return
  for (const c of staging.cast) {
    const m = /^\/stage\/(.+)\/([^/]+)-front\.webp$/.exec(c.art.front)
    if (!m || !listed.has(`${m[1]}/${m[2]}`)) continue
    c.art = { ...c.art, front: `/stage/${m[1]}/photoreal/${m[2]}-front.webp`, back: `/stage/${m[1]}/photoreal/${m[2]}-back.webp` }
  }
}

export type StageHotspotKind = "prop" | "exit" | "place"

export interface StageHotspot {
  id: string
  kind: StageHotspotKind
  label: string
  at: [number, number]
  radius?: number
  height?: number
}

export type PickedTarget = { kind: "cast"; id: string } | { kind: "hotspot"; id: string }

export async function createStage(o: StageOptions): Promise<Stage> {
  // Every file three.js loads, a painting, a texture or a model, is fetched from where the stage's files are served.
  THREE.DefaultLoadingManager.setURLModifier(served)
  const parsed = contrasted(setSpecSchema.parse(o.set))
  const staging = o.staging ? stagingSpecSchema.parse(o.staging) : null
  const set = swayed(staging && !staging.painted ? { ...parsed, painted: undefined } : parsed)
  if (set.painted && staging) await photographs(staging)
  const library = set.crowd ? await (o.crowdLibrary ?? defaultCrowdLibrary)(set.painted?.crowd ?? set.crowd.library).catch(() => null) : null
  const stage = new Stage(o, set, staging, library)
  try {
    await stage.load()
    return stage
  } catch (error) {
    stage.dispose()
    throw error
  }
}

// The only movement on a stage is the camera's and the set's own life: cloth in the wind, smoke, fire, birds (owner,
// 2026-11-11: "a drift in only then after that is static with just minor ambient animations like flags, banners
// billowing, smoke", "the people should be locked in", "i want only camera movements and ambient animations. when
// the standees move it looks weird"). That holds on every set, painted or built. A card is a picture of someone
// standing, and sliding one along with a bob reads as a cut-out pushed across the frame. So the crowd stands where
// it is, and a cast member who has somewhere to go is put there while the picture dips for a moment, as it does when
// a painted set's camera cuts. A fall is put the same way, a struck figure flashes without shaking, and a line of
// people (a loop) holds still. The walking is all still here, behind this one switch. A rigged 3D figure is no card: it
// walks on its own legs, so it is seen to walk, as it is seen to fall (owner, 2026-11-18: "can we make the pcs and
// npcs actually move on the scene as they do the action for their round").
const PEOPLE_STILL = true
// How tall someone crouched is, of their height standing; kneeling keeps the torso upright so the head sits higher.
const LOW = 0.6
/** Whose marks lie on the floor: the scene's own, or what the pointer shows. */
type GroundLayer = "scene" | "pointer"
// How far a pointer reaches for the floor, and in what strides, in metres.
const PICK_FAR = 70
// The raised view a move is picked from: how steep and how far off, best first, each swung round until it sees. How many
// of the best are drawn to be sure of them.
const OVERLOOK_ARMS = [[44, 10], [52, 8], [34, 9], [44, 6.5], [30, 6], [24, 4.5], [38, 3.4], [18, 3.2], [22, 2.2]] as const
const OVERLOOK_SWINGS = [0, 22, -22, 45, -45, 70, -70, 100, -100, 140, -140, 180]
const OVERLOOK_GOALS = 8
const OVERLOOK_TRIED = 6
const OVERLOOK_FOV = 46
const PICK_STEP = 0.1
const KNEEL_LOW = 0.76
// A painted set's drift: on arriving at a point the camera starts a little off it (see driftIn) and a touch wide, and over these
// seconds comes to rest, easing all the way. It ends this much closer than the view it was given, never wider, so a
// view fitted to the edge of its painting stays on the paint.
const DRIFT_SECONDS = 7
const DRIFT_PUSH = 0.03
// A blow that lands holds the figures and the effects all but still for an instant, so it reads as weight. Seconds,
// from the take's shake: a plain hit about 0.05. The camera's jolt plays on through it. A heavy blow or a crit stops only the figures it
// touches instead (HIT_STOP). After Brushwild (kevintngo/procedural-rpg, MIT).
const HOLD = { base: 0.02, per: 0.06, max: 0.12, rate: 0.06 }
// The slow beat after a Critical Hit's blow: the figures and effects play at `rate`, easing back to the pace of things
// over the last `ease` seconds. Never longer than `max`.
const SLOW = { rate: 0.3, ease: 0.3, max: 1.2 }
// A heavy blow or a Critical Hit shoves whoever takes it straight back from the attacker, in metres, and they come back to
// their mark. `out` is the seconds the shove itself takes, `seconds` the whole of it from the least shove to the most, and
// `leave` how soon it gives way to a walk.
export const KNOCKBACK = { min: 0.22, max: 0.48, heavy: 0.3, crit: 0.38, both: 0.48, out: 0.08, seconds: [0.45, 0.7], leave: 0.12 } as const
// How long before a blow lands whoever it misses starts to dodge, in seconds.
export const DODGE_AHEAD = 0.18
type Offset = { x: number; z: number }
// Offsets are from `mark`. `from` is where an earlier shove had them, `at` where they are now, and `left` the share of it
// still shown once they walk off.
interface Shove { mark: Offset; from: Offset; to: Offset; at: Offset; t: number; wait: number; seconds: number; left: number }
const shoveAt = ({ from, to, t, seconds }: Shove): Offset => {
  if (t < KNOCKBACK.out) {
    const k = 1 - (1 - t / KNOCKBACK.out) ** 3
    return { x: THREE.MathUtils.lerp(from.x, to.x, k), z: THREE.MathUtils.lerp(from.z, to.z, k) }
  }
  const k = 1 - THREE.MathUtils.smootherstep(t, KNOCKBACK.out, seconds)
  return { x: to.x * k, z: to.z * k }
}
// How far the place dims while a roll has the light, as a share of its exposure, and how fast, in seconds. The tone
// curve is gentle: three fifths of the exposure gone leaves the picture a third to a half darker. `warm` is the
// light on the one who has it, as red, green and blue over what they showed before.
const LIMELIGHT = { dim: 0.64, ease: 0.18, warm: [1.18, 1.08, 0.94] }
// How hard a strike on someone must be to count as a blow landing, of 1: a cut, a blow, a bolt or a ray, not an
// aura's or a sparkle's touch (effects.ts).
const BLOW = 0.7
// Keep the old exponential envelope for comparisons and the independent lens punch.
const LEGACY_DECAY = 0.32
const PUNCH_RISE = 0.05
// The most a full shake turns the camera, and a full punch tightens the lens.
const SHAKE_ANGLE = THREE.MathUtils.degToRad(1.5)
const PUNCH_ZOOM = 0.12

function shakeNoise(x: number) {
  const i = Math.floor(x)
  const f = x - i
  return 2 * THREE.MathUtils.lerp(hash01(i), hash01(i + 1), f * f * (3 - 2 * f)) - 1
}

// A stronger hit lasts longer. Squaring the remaining trauma eases it to rest.
export function shakeAmplitude(shake: number, seconds: number) {
  const trauma = shake * Math.max(0, 1 - seconds / (0.28 + 0.55 * shake))
  return trauma * trauma
}

// Scales directional shadow normalBias to the shadow frustum's world-space texel size (~2.5 texels for fixed 3×3 PCF),
// preventing grazing-angle acne without detaching feet and props. A shadow slides off its caster by about this much, so it
// stops at a hand's breadth however wide the frustum: at 0.35 m everybody at a city gate stood apart from their shadow.
export function shadowNormalBias(cam: THREE.OrthographicCamera, mapSize: number): number {
  const span = Math.max(Math.abs(cam.right - cam.left), Math.abs(cam.top - cam.bottom))
  const texel = span / Math.max(1, mapSize)
  return THREE.MathUtils.clamp(texel * 2.5, 0.02, 0.1)
}

export class Stage {
  readonly canvas: HTMLCanvasElement
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera: THREE.PerspectiveCamera
  // A dressed set can follow a fixed line of authored narration. Replaying or
  // skipping a paragraph must restore the same pose as entering at that point.
  scenery?: {
    cue?: string
    beats?: Record<string, (past: boolean, animate: boolean) => void>
    setReached?: (past: boolean, animate: boolean) => void
    update: (dt: number) => void
  }
  readonly world = new THREE.Group()
  readonly shared: SharedUniforms
  readonly pipeline: Pipeline
  readonly crowd: Crowd
  readonly standees: Standees
  // Cast members as rigged 3D figures, in place of their standees while the `figures` flag is on.
  readonly models: Models
  readonly effects: Effects
  private readonly magic: MagicLayer
  private readonly combatCamera = new CombatCamera()
  private orbiting = false
  setStaffLights(lights: ReadonlyMap<string, Element>) {
    if (!this.lifecycle.isDisposed) this.effects.staffLights.sync(lights)
  }
  private rescue?: ReturnType<typeof rescuePose>
  private mending?: (dt: number) => void
  private borrowedLights: THREE.PointLight[] = []

  // The stage clock stops under overlays. Let the host run cloth, sound and HP
  // from that same clock, including on devices without a rigged figure.
  mend(closeUp: boolean, frame: (seconds: number) => void) {
    this.endMending()
    const pose = closeUp && this.motion && this.staging?.id === "the-midnight-summons/timely-rescue" ? rescuePose(this.models) : undefined
    if (pose) {
      // Skipping the burst can leave its casting animation on the mixer.
      const arrival = this.moves.get("wollandora")
      if (arrival) this.placeCast("wollandora", [arrival.tx, arrival.tz], "thalbern", arrival.ty)
      this.member("wollandora").walk = 0
      this.models.stopAction("wollandora")
      this.models.items.get("wollandora")?.body?.set({ posture: "kneel" }, 1.2)
      // Keep the hands clear of the story card at the lower left in landscape.
      const offset = 0.86 * THREE.MathUtils.smoothstep(this.camera.aspect, 1.05, 1.65)
      const x = -0.62 - offset * 1.03
      const z = 0.94 - offset * 0.55
      this.shot({ position: [x - 1.61, 1.62, z + 3.3], target: [x, 0.93, z], fov: 42 }, { instant: true })
      this.shot({ position: [x - 1.61, 1.55, z + 2.76], target: [x, 0.75, z], fov: 42 }, { duration: 1500 })
      this.rescue = pose
    }
    let time = 0
    const advance = (dt: number) => {
      time += dt
      this.rescue?.apply(time)
      frame(time)
    }
    this.mending = advance
    return () => {
      if (advance === this.mending) this.endMending()
    }
  }

  // Borrow unused story lights for one frame. Leave the first spare slot for the staff.
  healingLight(id: string, intensity: number, potion = false) {
    const light = this.storyLights.findLast(l => l.intensity === 0)
    if (!light || !this.motion || !this.isOnStage(id) || intensity <= 0) return
    const model = this.models.items.get(id)
    const chest = this.models.active(id) && model?.root.getObjectByName("Spine2")
    if (!chest || !model?.root.visible || model.conditions.invisible) return
    chest.getWorldPosition(light.position)
    light.position.y += 0.32
    light.color.set(potion ? 0xff947d : 0xb1ff93)
    light.distance = 2.6
    light.decay = 2
    light.intensity = intensity
    this.borrowedLights.push(light)
  }

  private returnHealingLights() {
    for (const light of this.borrowedLights) light.intensity = 0
    this.borrowedLights.length = 0
  }

  private endMending() {
    this.returnHealingLights()
    this.rescue?.restore()
    this.rescue = undefined
    this.mending = undefined
  }

  private flames?: HeldFlames
  // Made when the first torch is carried in.
  private burn(dt: number) {
    const burning = [...this.models.burning((id) => !this.isOnStage(id), (id) => this.isDown(id))]
    if (!this.flames && !burning.length) return
    if (!this.flames) this.scene.add((this.flames = new HeldFlames(this.shared)).group)
    this.flames.update(dt, this.motion, burning, this.storyLights)
  }
  private staffFocus = (id: string) => this.isOnStage(id) && !this.isDown(id) ? this.models.staffFocus(id) : undefined
  setMagic(spells: readonly LastingMagic[]) {
    if (!this.lifecycle.isDisposed) this.magic.sync(spells)
  }
  clearAftermath() {
    if (!this.lifecycle.isDisposed) this.magic.clearAftermath()
  }
  private effectFloor(x: number, z: number) {
    let near = Infinity, height = 0
    for (const member of this.cast) {
      const d = Math.hypot(member.x - x, member.z - z)
      if (d < near) { near = d; height = member.y ?? 0 }
    }
    return this.floor.sample(x, z, height, 0.6, 1.5)?.y ?? height
  }
  readonly cast: CastMember[]
  controls: OrbitControls | null = null
  readonly sun: THREE.DirectionalLight
  // A painted set's paintings, and the tripod the camera stands on: the point, what it looks at, and a cut to another
  // point in progress. `cam.rig` switches to `"tripod"` once the paintings are up.
  readonly painted: Painted | null = null
  private readonly cam = new CameraController()
  private readonly curtain: ScreenCurtain
  readonly propModels = new Map<PropKind, THREE.Object3D>()
  private readonly handProps: HandPropCoordinator
  private look: LookControls | null = null
  private cameraKeys: CameraKeyTracker | null = null
  private cameraKeyFilter: CameraKeyFilter | null = null
  // Loops whose line is being put in its new place under a dip.
  private closing = new Set<QueueLoop>()
  // What the paintings were made of: the built set alone.
  private plate: THREE.Object3D[] = []
  tier: TierName
  flags: Flags
  // A planar reflection when the set has mirrored water, and the share of the drawing buffer it renders at.
  private mirror: PlanarMirror | null = null
  private mirrorScale = 0
  private shadowCap = 4096
  motion: boolean
  activeShot: string | null = null
  private shotListeners = new Set<(shot: string | null) => void>()
  private readonly lifecycle = new StageLifecycleController()
  private readonly steadyShadows = createSteadyShadows()
  private readonly shadowCache: ShadowCache
  private readonly capsuleShadows = createCapsuleShadows()
  private undress: (() => void) | null = null
  private skinnedCast: THREE.SkinnedMesh[] = []
  private lastLiveShadowKey = ""
  private readonly scratchA = new THREE.Vector3()
  private readonly scratchB = new THREE.Vector3()
  private readonly scratchQ = new THREE.Quaternion()
  readonly buildMs: number
  /** How smoothly this stage has drawn while on screen. A headset draws its own frames, which are not counted. */
  readonly framePace = new FramePace()
  get ready(): boolean {
    return this.lifecycle.isReady
  }

  private materials: MaterialLibrary
  private statics: THREE.Mesh[] = []
  private water?: Water
  // What the set's builders marked as solid (walls, stalls, tables), for walking the cast.
  private footprints: Footprint[] = []
  // What the free camera may not pass into: walls, towers, houses and stalls, not crates or ropes.
  private solids: Footprint[] = []
  // What hides a figure from the camera: the set's solid geometry as built, roots and crooked trunks included.
  private sight: Sight = { x0: 0, z0: 0, w: 0, d: 0, bits: new Uint32Array(0) }
  private shotsFor: { key: string; shots: Record<string, ResolvedShot> } | null = null
  readonly roomVisibility?: RoomVisibility
  readonly roofCutaway?: RoofCutaway
  private doors: ReturnType<typeof doorways> = []
  private hemisphere: THREE.HemisphereLight
  private fill: THREE.PointLight | null = null
  private readonly spots: RoomSpots
  private readonly roomProbes?: RoomProbes
  private lamps: THREE.PointLight[] = []
  // Each lamp's strength before its flame wavers.
  private lampLevels: number[] = []
  private litter: GroundScatter | null = null
  // Pre-allocated dynamic story point lights (lit torches, Light, Daylight, flame spells): zero at idle so shaders never recompile.
  private storyLights: THREE.PointLight[] = []
  // Room-to-room and outdoors-to-room lighting crossfade state machine.
  private readonly roomLighting: RoomLightingController
  private lastRoomSample: RoomLightingSample
  // Dynamic story lighting state driven from adventure.clock and active light sources.
  private readonly storyLightingCtrl = new StoryLightingController()
  private storyState: StoryLightingState | null = null
  private storyLightingActive = false
  private storyExposureScale = 1
  private storySkyDaylight: boolean | null = null
  private readonly lastStorySunDir = new THREE.Vector3()
  // The room the camera is in, for its sound.
  private heard: SetSpec["rooms"][number] | null = null
  // The set's open water as outlines on the ground (x, z), how near the camera last was to it, and when it was last
  // measured.
  private waters: [number, number][][] | null = null
  private wet = -1
  private sinceWet = 0
  private extras: THREE.Object3D[] = []
  // All that is ashore, where the set has a boat that can cast off.
  private bank: Bank | null = null
  // The bank on its way past the boat, and whoever is ashore and goes with it.
  private gliding: { from: { x: number; z: number }; to: { x: number; z: number }; t: number; ride: Set<string>; done: () => void } | null = null
  private sinceShade = 0
  private readonly air: Layer[] = []
  private readonly oldSparks: THREE.Mesh[] = []
  private readonly boats: ReturnType<typeof buoyancy>[] = []
  private life: (LifeUpdate & Disposable)[] = []
  private disposables: Disposable[] = []
  private backdropReady: Promise<void> = Promise.resolve()
  private sky: THREE.Mesh
  private readonly skyEnvironment: THREE.WebGLRenderTarget
  private listeners: { [K in keyof Events]?: Set<(e: Events[K]) => void> } = {}
  private cues = new Set<string>()
  private cueWaiters = new Map<string, (() => void)[]>()
  readonly loops = new Map<string, QueueLoop>()
  private coinMesh: THREE.Mesh | null = null
  // `unseen`: not walked, but put there once the picture has dipped.
  private moves = new Map<
    string,
    {
      sx: number
      sy: number
      sz: number
      tx: number
      ty?: number
      tz: number
      // The ground it covers, how fast it is covered, and the seconds since it was asked for and before it begins.
      way: LegPath
      plan: StridePlan
      t: number
      wait: number
      delay: number
      speed: number
      // How fast they go this moment.
      going: number
      pace?: Pace
      creeps: boolean
      traversal?: StageTraversalLeg
      // The clip that takes them over a sill or a rail, and the middle of the way, where it is played.
      passage?: Passage
      crossing?: { clip: Crossing; own: CrossingShape; sy: number; ey: number; top: number; x: number; z: number; ux: number; uz: number }
      // Where the walk goes after this leg, and how far short of the corner it bends that way.
      next?: { x: number; z: number }
      bend: number
      // Whom or what they turn to once they are there.
      face?: string | [number, number] | number
      resolve: () => void
      unseen?: boolean
    }
  >()
  // Who has come to the end of a leg and goes straight on, till the next leg is asked for: where the leg ended, how fast
  // they go, how long ago in the frame that was, and the corner they are about to bend round.
  private between = new Map<
    string,
    { from: { x: number; y: number; z: number }; speed: number; over: number; next: { x: number; z: number }; corner?: { x: number; z: number }; face?: string | [number, number] | number }
  >()
  // The take's dutch tilt now (radians), an impact waiting for the next blow to land, and the jolts playing.
  private roll = 0
  // `local` when the blow stops the figures it touches on its own (HIT_STOP), and not everything.
  private waiting: (Impact & { until: number; local?: boolean }) | null = null
  // The element of the blow being told of now, for whoever it fells (setDown).
  private blow?: Element
  private jolts: { shake: number; punch: number; at: number; seed: number }[] = []
  // Stage-clocked timers: cameraTimers tick with dt (hit-stop never stops the camera), effectTimers tick with held dt
  // alongside Effects and Models (figure windups and hand-prop waits), and both pause when the stage is suspended.
  private readonly cameraTimers = new SimTimers()
  private readonly effectTimers = new SimTimers()
  private effectGen = 0
  // Seconds left of a blow's hold (HOLD), and of the slow beat after a Critical Hit's (SLOW).
  private stop = 0
  private slow = 0
  // The light a roll takes with the gold (LIMELIGHT): how far the place has dimmed, 0..1, where that is headed, the
  // share of its exposure the renderer is left with now, and the light while it plays.
  private dim = 0
  private dimTo = 0
  private dimmedBy = 1
  private lime: { release: () => void } | null = null
  // Who has the light, and what their colours are multiplied by while the place is dimmed about them.
  private limeOn: string | null = null
  private limeGain = new THREE.Color()
  // What the current take is, by the director's name for it.
  get take(): string | null {
    return this.cam.take
  }
  private insets = { right: 0, top: 0, bottom: 0 }
  private raf = 0
  private vr: StageVR | null = null
  private vrBoard: VRBoardState | null = null
  // Whether the renderer is this stage's to free. One borrowed from the headset's waiting room is not, until
  // `keepRenderer`, and one handed back to it no longer is.
  private ownsRenderer = true
  // How many shots have been asked for: a headset is moved for a new one, not for the camera's drift in the last.
  private shotCount = 0
  private last = 0
  private resolution = new DynamicResolution()
  private fpsT = 0
  private fpsN = 0
  private fps = 0
  private frame = 0
  private stats0 = { calls: 0, triangles: 0 }
  private resizeObserver: ResizeObserver
  private intersection: IntersectionObserver | null = null
  private onVisibility = () => {
    this.lifecycle.setSuspended("hidden", document.visibilityState === "hidden")
    this.sync()
  }
  private onContextLost = (event: Event) => {
    event.preventDefault()
    if (this.lifecycle.isDisposed) return
    this.lostContext = true
    this.lifecycle.setSuspended("contextLost", true)
    this.sync()
    emitStageDiagnostic({
      category: "webgl_context_loss",
      code: "WEBGL_CONTEXT_LOST",
      severity: "error",
      source: "stage.webgl",
      message: "WebGL rendering context lost on stage canvas",
      recoverable: true,
      context: { tier: this.tier },
    })
    this.emit("contextLost", { reason: "WebGL graphics context lost." })
  }
  /** The graphics context was lost. The set's corners left the CPU once the GPU had them (kit/geometry.ts), so this
   * stage can never draw again, even with the context back: its host builds a new one on `contextRestored`. */
  lostContext = false
  private onContextRestored = () => {
    if (this.lifecycle.isDisposed) return
    emitStageDiagnostic({
      category: "webgl_context_loss",
      code: "WEBGL_CONTEXT_RESTORED",
      severity: "warning",
      source: "stage.webgl",
      message: "WebGL rendering context restored on stage canvas",
      recoverable: true,
      context: { tier: this.tier },
    })
    this.emit("contextRestored", undefined)
  }
  private readyResolve: (() => void) | null = null
  readonly firstFrame: Promise<void>
  private effectListeners = new Set<(e: EffectEvent) => void>()
  // How far each seen walker is into their next step, 0 to 1, who came on stage and has yet to walk on, and who sinks
  // into cover once their walk ends.
  private nextBreath = 12 + Math.random() * 10
  private trod = new Map<string, number>()
  private cameOn = new Set<string>()
  private sinking = new Set<string>()
  // Who a heavy blow has shoved, till they are back on their mark (KNOCKBACK).
  private shoves = new Map<string, Shove>()
  // The mark of the last spell of nature cast, which tells acid from earth and leaves on the floor.
  private natureMark?: SpellSignature["mark"]
  // Who a critical hit is on its way to, and who from: they reel from it as it lands.
  private reeling = new Map<string, string>()
  // What is underfoot anywhere in the set, for the sound of a step there.
  private floor: Floor

  constructor(
    private o: StageOptions,
    readonly set: SetSpec,
    readonly staging: StagingSpec | null,
    library: CrowdLibrary | null
  ) {
    const buildT0 = performance.now()
    this.firstFrame = new Promise((r) => {
      this.readyResolve = r
    })
    this.flags = { ...DEFAULT_FLAGS, ...o.flags }
    this.motion = o.motion ?? !(typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches)
    this.canvas = document.createElement("canvas")
    this.canvas.style.cssText = "display:block;width:100%;height:100%;touch-action:none"
    this.curtain = new ScreenCurtain(this.canvas)
    this.handProps = new HandPropCoordinator({
      createProp: (kind) => propMesh(kind, this.propModels.get(kind)),
      facePair: (holder, receiver) => {
        this.faceCast(holder, receiver)
        this.faceCast(receiver, holder)
      },
      hold: (id, item, out, instant) => this.models.hold(id, item, out, instant),
      letGo: (id, slow, only, keepAlive) => this.models.letGo(id, slow, only, keepAlive),
      cutTo: (id, angle) => {
        const c = this.member(id)
        const close: StagingShot = {
          subject: c.id,
          distance: 2.6,
          angle,
          height: c.height * 0.85 + (c.y ?? 0),
          lookHeight: c.height * 0.68 + (c.y ?? 0),
          fov: 38,
        }
        this.shot(close, { instant: true })
      },
      announce: (kind, handed, holder) => this.effects.announce(kind, handed, this.chest(holder).at),
      fallbackEffect: (kind, holder, receiver) => this.effects.prop(kind, this.chest(holder), receiver ? this.chest(receiver) : undefined),
      schedule: (ms, fire, onCancel) => {
        const handle = this.effectTimers.schedule(ms / 1000, fire, onCancel)
        return () => handle.cancel()
      },
    })
    const renderer = o.renderer ?? new THREE.WebGLRenderer({ canvas: this.canvas, antialias: o.vr === true, powerPreference: "high-performance" })
    if (o.renderer) {
      this.canvas = o.renderer.domElement
      this.ownsRenderer = false
    }
    this.renderer = renderer
    if (this.canvas.parentElement !== o.container) o.container.appendChild(this.canvas)
    this.canvas.addEventListener("webglcontextlost", this.onContextLost)
    this.canvas.addEventListener("webglcontextrestored", this.onContextRestored)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.info.autoReset = false
    renderer.toneMapping = THREE.AgXToneMapping
    renderer.toneMappingExposure = set.atmosphere.exposure
    this.tier = o.tier && o.tier !== "auto" ? o.tier : autoTier(renderer.getContext())

    const A = set.atmosphere
    this.roomLighting = new RoomLightingController(A)
    this.lastRoomSample = {
      room: null,
      outdoors: 1,
      lightScale: 1,
      hemisphereIntensity: A.hemisphere.intensity,
      environmentIntensity: A.environment,
      fillIntensity: A.fill ? A.fill.intensity : null,
      exposure: A.exposure,
      lights: A.lights,
      spots: A.spots,
    }
    this.lastStorySunDir.set(...A.sun.direction).normalize()
    this.shared = createShared()
    // The sky draws the sun (or moon) at `disc` when set, a painter's cheat: the moon shows ahead while it lights the scene
    // from where `direction` says.
    this.shared.sun.value.set(...(A.sun.disc ?? A.sun.direction)).normalize()
    this.shared.wind.value = A.wind
    this.shared.cloudShadow.value = cloudShadowStrength(A, 1)
    const horizon = new THREE.Color(A.sky.horizon)
    // Fog takes the horizon as the sky draws it, dimmed by its gain, so distant trees fade into the night sky, unless
    // the set gives the mist its own colour.
    this.shared.fogStart.value = A.fog.start
    const fogColor = A.fog.color ? new THREE.Color(A.fog.color) : horizon.clone().multiplyScalar(A.sky.gain)
    this.scene.fog = new THREE.FogExp2(fogColor, A.fog.density)
    if (A.fog.ground) {
      const g = A.fog.ground
      this.shared.groundMist.value.set(g.density, g.level, g.height, g.start)
      this.shared.groundMistColor.value.set(g.color ?? fogColor)
      this.shared.groundMistWisp.value = g.wisp
    }
    this.camera = new THREE.PerspectiveCamera(58, 1, set.camera.near, set.camera.far)
    this.scene.add(this.world)

    // Light: the sun rakes across the set; the hemisphere fills the shadows with sky and warm ground bounce.
    const sun = new THREE.DirectionalLight(A.sun.color, A.sun.intensity)
    const target = V(...A.sun.target)
    sun.position
      .set(...A.sun.direction)
      .normalize()
      .multiplyScalar(A.sun.distance)
      .add(target)
    sun.target.position.copy(target)
    sun.visible = A.sun.intensity > 0
    sun.castShadow = sun.visible
    sun.shadow.mapSize.set(4096, 4096)
    const { size: shadowCap, ...shadowBox } = A.sun.shadow
    this.shadowCap = shadowCap ?? 4096
    Object.assign(sun.shadow.camera, shadowBox)
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.bias = -0.0004
    sun.shadow.normalBias = shadowNormalBias(sun.shadow.camera, sun.shadow.mapSize.x)
    this.sun = sun
    this.scene.add(sun, sun.target)
    this.shadowCache = createShadowCache(renderer, this.flags.shadowCache === false ? "off" : "dynamic")
    this.shadowCache.attach(sun)
    this.hemisphere = new THREE.HemisphereLight(A.hemisphere.sky, A.hemisphere.ground, A.hemisphere.intensity)
    this.hemisphere.visible = A.hemisphere.intensity > 0 || set.rooms.some((r) => r.shade)
    this.scene.add(this.hemisphere)
    // One set of lamps serves outside and every room, so the light count, and with it the shaders, never changes.
    const count = Math.max(A.lights.length, ...set.rooms.map((r) => r.lights.length))
    for (let i = 0; i < count; i++) {
      const lamp = new THREE.PointLight()
      this.lamps.push(lamp)
      this.scene.add(lamp)
    }
    this.light(A.lights, 1)
    const storySlots = this.tier === "mobile" ? 2 : STORY_LIGHT_SLOTS
    for (let i = 0; i < storySlots; i++) {
      const sl = new THREE.PointLight("#ffaa55", 0, 12, 1.6)
      sl.castShadow = false
      this.storyLights.push(sl)
      this.scene.add(sl)
    }
    this.spots = new RoomSpots(this.scene, [A, ...set.rooms])
    this.spots.apply(A.spots, 1, TIERS[this.tier].shadow)
    if (!set.painted && set.rooms.some((room) => room.probe)) this.roomProbes = new RoomProbes(this.scene)
    if (A.fill) {
      this.fill = new THREE.PointLight(A.fill.color, A.fill.intensity, A.fill.distance, 1.4)
      this.fill.position.set(0, 0.6, 0.5)
      this.camera.add(this.fill)
      this.scene.add(this.camera)
    }

    const skyColors = { horizon, mid: new THREE.Color(A.sky.mid), zenith: new THREE.Color(A.sky.zenith) }
    const glow = A.glow ? new THREE.Color(A.glow) : undefined
    if (glow) this.shared.sunTint.value.set(glow.r, glow.g, glow.b).multiplyScalar(1.45)
    const skyOpts = { ...A.sky, glow, fogColor, fogDensity: A.fog.density }
    const skyMat = skyMaterial(this.shared, skyColors, skyOpts)
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(Math.min(set.camera.far * 0.62, 1500), 48, 24), skyMat)
    this.sky.renderOrder = skyRenderOrder(this.flags.optimized)
    this.sky.frustumCulled = false
    this.scene.add(this.sky)
    if (set.painted) this.painted = new Painted(renderer, set.painted, this.shared, (this.sky.geometry as THREE.SphereGeometry).parameters.radius)
    const pmrem = new THREE.PMREMGenerator(renderer)
    const envScene = new THREE.Scene()
    const envSky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), skyMat)
    envScene.add(envSky)
    this.skyEnvironment = pmrem.fromScene(envScene, 0.04)
    envSky.geometry.dispose()
    pmrem.dispose()
    this.scene.environment = this.skyEnvironment.texture
    this.scene.environmentIntensity = A.environment

    // The set itself: every builder into one batch, merged by material.
    o.onProgress?.("Building the set")
    const rand = createRand(hashSeed(set.seed, "stage"))
    this.materials = createMaterialLibrary(set.materials, this.shared, rand.fork("materials"), renderer.capabilities.getMaxAnisotropy(), this.lifecycle.signal)
    const optimized = this.flags.optimized !== false && !set.painted
    const rooms = optimized && this.flags.roomCulling !== false && set.rooms.length > 1
    const partition = rooms ? { rooms: set.rooms, minVertices: 12000 } : optimized && !set.rooms.length ? { cellSize: 32, minVertices: 24000 } : undefined
    // A staged tug is a playable floor (including Battle on the Boat).
    // Only an empty tug or a decorative skiff can move independently.
    const float = this.motion && !set.painted ? (staging?.cast.length ? "skiffs" : "all") : undefined
    const built = buildSetGeometry(set, this.materials, { partition, float, roofs: !set.painted && !o.vr, bank: !set.painted })
    if (!set.painted) this.shared.fireBounce = bakeFireRadiance(built.anchors, set.life.embers?.sources, lampPools(set))
    const edges = set.ground && !set.painted ? groundEdges(built.bank ? [...built.batch.entries(), ...built.bank.batch.entries()] : built.batch.entries(), set.materials, set.ground, this.tier === "mobile" ? 1024 : 2048) : null
    if (set.ground && edges) {
      this.shared.ground = groundUniforms(set.ground, edges)
      for (const name of edges.feet) this.materials.get(name)!.userData.ground = "foot"
      for (const name of set.ground.materials) {
        const material = this.materials.get(name)
        if (material) material.userData.ground = "floor"
      }
    }
    this.footprints = built.footprints
    this.sight = built.sight
    this.solids = built.footprints.filter((f) => (f.kind === "circle" ? f.r >= 1.2 : f.top === undefined && f.hw * f.hd >= 1.5))
    this.doors = doorways(built.anchors)
    this.statics = built.batch.flush(this.world, { keep: true })
    for (const boat of built.boats) {
      const meshes = boat.batch.flush(this.world, { keep: true })
      this.statics.push(...meshes)
      this.boats.push(buoyancy(meshes, boat.pivot, boat.skiff))
      for (const mesh of meshes) this.shadowCache.addMovingRoot(mesh)
    }
    // A headset has its own way in over the walls (vr-tabletop.ts), and a painted set has its roof in the paintings.
    if (built.roofs.length) {
      const roofs = built.roofs.map(({ room, batch }) => ({ room, meshes: batch.flush(this.world, { keep: true }) }))
      for (const { meshes } of roofs) this.statics.push(...meshes)
      this.roofCutaway = new RoofCutaway(set.rooms, roofs)
    }
    for (const mesh of this.statics) {
      if ((mesh.material as THREE.Material).userData.beforeVfxOnly) this.oldSparks.push(mesh)
    }
    if (rooms) {
      const portals = roomPortals(set.rooms, set.objects, this.doors)
      if (portals.length) {
        this.roomVisibility = new RoomVisibility(set.rooms, portals)
        this.roomVisibility.members.push(...this.statics)
      }
    }
    this.floor = new Floor(this.statics, set.materials)
    this.water = new Water(this.statics, set.materials)
    if (built.bank) {
      this.bank = new Bank(built.bank, built.sight, this.floor, set.materials, this.shared.bank)
      this.world.add(this.bank.group)
      this.statics.push(...this.bank.meshes)
      this.sight = this.bank.sight
    }
    this.litter = edges && scatterGround(set, edges, this.statics, this.floor, this.footprints, this.shared, rand.fork("ground"))
    if (this.litter) this.shore.add(this.litter.group)
    const water = this.statics.filter((m) => (m.material as THREE.Material).userData.mirror)
    if (water.length) {
      const level = Math.max(
        ...water.map((m) => {
          m.geometry.computeBoundingBox()
          return m.geometry.boundingBox?.max.y ?? 0
        })
      )
      const skip = this.statics.filter((m) => {
        const spec = set.materials[(m.material as THREE.Material).name]
        return !!spec && (["grass", "mist", "card", "rock"].includes(spec.type) || (spec.type === "foliage" && !spec.map) || ("mirrored" in spec && spec.mirrored === false))
      })
      this.mirror = new PlanarMirror(renderer, this.scene, this.shared, water, level, skip)
    }
    for (const e of built.extras) this.world.add(e)
    this.extras = [...built.extras, ...(built.bank?.extras ?? [])]
    if (set.land) this.disposables.push(land(this.shore, this.shared, rand.fork("land"), set.land))
    this.plate = [...this.world.children]
    const backdrops = set.backdrops.map((b, i) => backdrop(this.world, (this.scene.fog as THREE.FogExp2).color, renderer.capabilities.getMaxAnisotropy(), b, i, this.lifecycle.signal))
    this.disposables.push(...backdrops)
    this.backdropReady = Promise.all(backdrops.map((b) => b.ready)).then(() => undefined)
    if (set.life.birds) this.life.push(birds(this.world, this.shared, rand.fork("birds"), set.life.birds))
    if (set.life.dust) this.life.push(dust(this.world, this.shared, rand.fork("dust"), set.life.dust))
    const focus = () => this.cam.tripod?.aim ?? this.controls?.target ?? this.camera.position
    if (set.life.embers) {
      const layer = embers(this.world, rand.fork("embers"), set.life.embers, focus, this.shared.beforeVfx)
      // Preserve existing fields in older looks. New sources are tied to actual fires.
      if (set.life.embers.sources) {
        layer.points.userData.compareEmbers = true
        this.air.push(layer)
      } else this.life.push(layer)
    }
    if (this.motion && !set.painted) {
      const sources = built.anchors.filter(a => a.tag === "hearth-embers").map(a => [a.x, a.y, a.z] as const)
      if (sources.length) this.air.push(embers(this.world, rand.fork("hearth"), { count: 34, sources, span: 1.15, height: 1.12 }))
      if (set.life.smoke) this.air.push(smoke(this.world, rand.fork("smoke"), set.life.smoke))
      if (set.life.rain) this.air.push(rain(this.world, rand.fork("rain"), set.life.rain, () => this.camera.position))
      if (set.ambientMotion) {
        const fires = built.anchors.filter(a => a.tag === "fire").map(a => [a.x, a.y, a.z] as const)
        const layers = ambient(this.world, this.shared, rand.fork("ambient"), set.ambientMotion, { haze: (this.scene.fog as THREE.FogExp2).color, fires })
        this.air.push(...layers)
        this.mirror?.addSkip(layers.map(l => l.points))
      }
    }

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy()
    this.crowd = new Crowd({
      figures: this.flags.crowdFigures,
      seeds: populateCrowd(set, built.footprints, built.anchors),
      rand: rand.fork("crowd"),
      camera: this.camera,
      shared: this.shared,
      library,
      mode: this.flags.crowd,
      cardRadius: this.flags.cardRadius ?? TIERS[this.tier].cardRadius,
      maxAnisotropy,
      signal: this.lifecycle.signal,
    })
    if (sun.visible) this.crowd.models?.shadeFrom(A.sun.direction)
    this.world.add(this.crowd.group)
    this.cast = resolveCast(set, staging)
    this.standees = new Standees(this.cast, this.shared, maxAnisotropy, (this.drape = new GroundDrape(this.floor)))
    this.world.add(this.standees.group)
    this.models = new Models(this.cast, this.shared, this.standees, renderer, this.flags.optimized !== false, this.floor)
    this.models.solid = (p) => solidAt(this.sight, p[0], p[1], p[2])
    this.world.add(this.models.group)
    this.world.add(this.hotspotGroup)
    this.effects = new Effects({
      flammables: built.anchors.filter(a => a.tag === "flammable").map(a => new THREE.Vector3(a.x, a.y, a.z)),
      propModels: this.propModels,
      hit: (id, color, strength) => {
        this.hit(id, color, strength)
        // A blow struck close tells of no landing as a missile does. Its strike on someone is the landing.
        if (strength >= BLOW) this.landed()
      },
      event: (e) => {
        if (e.type === "effect" && e.phase === "land" && e.struck) this.landed()
        for (const l of this.effectListeners) l(e)
      },
      impact: (pulse) => this.pipeline?.impact.trigger(pulse),
      aftermath: (spec: AftermathSpec) => this.magic.addAftermath(spec.element === "nature" ? { ...spec, residue: natureResidue(this.natureMark) } : spec),
      camera: this.camera,
    })
    this.magic = new MagicLayer(id => this.isOnStage(id) ? this.castAt(id) : undefined, (x, z) => this.effectFloor(x, z))
    this.magic.setTier(this.tier)
    this.effects.group.add(this.models.plumes, this.magic.group)
    this.world.add(this.effects.group)
    if (!PEOPLE_STILL) this.shadowCache.addMovingRoot(this.crowd.group)
    this.shadowCache.setStaticHooks(
      () => {
        this.roomVisibility?.showForBake(true)
        this.roofCutaway?.showForBake(true)
        if (PEOPLE_STILL) this.crowd.beginStaticShadowBake()
      },
      () => {
        if (PEOPLE_STILL) this.crowd.endStaticShadowBake()
        this.roofCutaway?.showForBake(false)
        this.roomVisibility?.showForBake(false)
      }
    )
    this.shadowCache.addMovingRoot(this.standees.group)
    this.shadowCache.addMovingRoot(this.models.group)
    this.shadowCache.addMovingRoot(this.effects.group)

    // Ambient loops (a queue at a checkpoint), fed by the staging's cast and lines.
    const coinMat = this.materials.get("coin")
    if (coinMat) {
      this.coinMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.008, 10), coinMat)
      this.coinMesh.castShadow = true
      this.coinMesh.layers.enable(SHADOW_MOVING_LAYER)
    }
    for (const spec of set.loops) {
      const path = set.paths[spec.path]
      const station = set.marks[spec.station]
      if (!path || !station) continue
      const loop: QueueLoop = new QueueLoop(
        { ...spec, path: path as [number, number][], station: station.at },
        staging?.loops[spec.id] ?? null,
        this.crowd.groups.get(spec.crowd) ?? [],
        this.cast,
        {
          crowdPose: (p, x, z, ry, walk) => {
            this.crowd.setPose(p, x, z, ry, walk)
            if (PEOPLE_STILL) this.shadowCache.invalidate(this.sun)
          },
          say: (who, text) => this.say({ ...who, text }),
          cue: (name) => this.cue(name),
          coin: (a, b) => {
            if (!this.coinMesh) return
            const m = this.coinMesh.clone()
            m.position.copy(a)
            this.world.add(m)
            loop.addCoin(m, a, b)
          },
        },
        rand.fork(`loop/${spec.id}`)
      )
      this.loops.set(spec.id, loop)
    }
    const timer = this.flags.gpuProfile ? GpuTimer.create(renderer.getContext() as WebGL2RenderingContext) : undefined
    this.pipeline = new Pipeline(renderer, this.scene, this.camera, this.shared.beforeShadows, this.shared.beforePost,
      set.atmosphere.post, this.flags.optimized !== false, timer)
    if (timer) {
      // Leave the mirror camera and the separate PMREM sky inside their own passes.
      this.sky.onBeforeRender = () => { if (timer.active === "scene") timer.switchTo("sky") }
      this.sky.onAfterRender = () => { if (timer.active === "sky") timer.switchTo("scene") }
    }
    this.pipeline.attachVfx(this.effects.group, () => this.effects.hasActive() || this.magic.group.children.length > 0 || this.models.plumes.children.length > 0)
    for (const mesh of this.statics) {
      if ((mesh.material as THREE.Material).userData.vfxSoftDepth) this.pipeline.softSet.push(mesh)
    }
    for (const layer of this.air) if (layer.points.userData.vfxSoftDepth) this.pipeline.softSet.push(layer.points)
    this.pipeline.paint.warmth = set.atmosphere.grade === "warm" ? 1 : 0
    this.shared.warmth.value = this.pipeline.paint.warmth
    const mask = () =>
      this.pipeline.mask.setSources([
        // Crowd cards keep half the paint; named characters keep about 80% of the crisp render.
        ...(this.crowd.cards ? [{ src: this.crowd.cards.mesh, keep: 0.625, custom: (common: Parameters<Crowd["maskProxy"]>[0]) => this.crowd.maskProxy(common, 0.625)! }] : []),
        ...this.standees.maskSources(),
        ...this.models.maskSources(),
      ])
    mask()
    // Figures arrive after the stage is built (and only with their flag on): the mask and the painted set take them then.
    const flat = new Set<THREE.Material>()
    this.models.onChange = () => {
      this.steadyShadows.steady(this.models.group)
      if (this.flags.capsuleShadows !== false) this.capsuleShadows.patchTree(this.models.group)
      const skinned: THREE.SkinnedMesh[] = []
      this.models.group.traverse((o) => {
        if ((o as THREE.SkinnedMesh).isSkinnedMesh && o.name !== "shadow-body") skinned.push(o as THREE.SkinnedMesh)
      })
      this.skinnedCast = skinned
      this.lastLiveShadowKey = ""
      mask()
      for (const own of [true, false]) {
        const fresh = this.models.materials(own).filter((m) => !flat.has(m))
        for (const m of fresh) flat.add(m)
        this.painted?.flatFigures(fresh, !own)
      }
    }

    // A painted set's camera is a tripod, with its own controls once the paintings are up (see load).
    this.painted?.patch(this.plate)
    this.painted?.flatFigures([...[...this.standees.items.values()].map((s) => s.mat), ...(this.crowd.cards ? [this.crowd.cards.mesh.material as THREE.Material] : [])])
    if (!this.painted) this.orbit()
    if (this.o.controls !== false) {
      this.cameraKeys = createCameraKeyTracker({
        enabled: () => this.lifecycle.shouldRun && (this.cameraKeyFilter?.enabled ? this.cameraKeyFilter.enabled() : true),
        arrows: () => (this.cameraKeyFilter?.arrows ? this.cameraKeyFilter.arrows() : true),
        horizontalArrows: () => (this.cameraKeyFilter?.horizontalArrows ? this.cameraKeyFilter.horizontalArrows() : true),
        onStart: () => {
          if (this.cam.tripod) this.cam.onLookStart(() => this.finishShot())
          else this.takeCamera()
        },
      })
    }

    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(o.container)
    if (typeof IntersectionObserver !== "undefined") {
      this.intersection = new IntersectionObserver((entries) => {
        this.lifecycle.setSuspended("offscreen", !entries.some((e) => e.isIntersecting))
        this.sync()
      })
      this.intersection.observe(this.canvas)
    }
    this.lifecycle.setSuspended("hidden", typeof document !== "undefined" && document.visibilityState === "hidden")
    document.addEventListener("visibilitychange", this.onVisibility)
    this.applyTier()
    this.buildMs = performance.now() - buildT0
  }

  private orbit() {
    if (this.o.controls === false) return
    const c = new OrbitControls(this.camera, this.canvas)
    c.enableDamping = true
    c.dampingFactor = 0.07
    c.screenSpacePanning = true
    c.minDistance = CAMERA_NEAREST
    c.maxDistance = Math.max(900, this.set.camera.maxDistance)
    c.maxPolarAngle = Math.PI * 0.97
    c.zoomToCursor = true
    c.rotateSpeed = 0.5
    c.zoomSpeed = 0.8
    c.addEventListener("start", () => {
      this.orbiting = true
      this.takeCamera()
    })
    c.addEventListener("end", () => { this.orbiting = false })
    this.controls = c
  }

  // The player takes the camera, by dragging or with the keys. Only a drag has an end of its own, so only a drag sets
  // `orbiting`. The keys are asked whether one is still held.
  private takeCamera() {
    this.cam.portrait = false
    this.combatCamera.clear()
    this.cam.onOrbitStart()
    if (this.controls) this.controls.minPolarAngle = 0
  }

  /** Configures when built-in keyboard camera controls respond (e.g. pause under overlays, or yield ←/→ while reading). */
  setCameraKeys(filter: CameraKeyFilter | null) {
    this.cameraKeyFilter = filter
    if (filter?.enabled && !filter.enabled()) this.cameraKeys?.clear()
  }

  // Waits for the character art and the crowd atlas (when cards are on), then starts the loop.
  async load() {
    const signal = this.lifecycle.beginLoad()
    if (!signal || signal.aborted) return
    this.o.onProgress?.("Loading characters")
    const paintings = this.painted
      ? this.painted.load(this.renderer.capabilities.getMaxAnisotropy(), signal).then(
          () => !signal.aborted,
          (error) => {
            if (!signal.aborted) {
              console.warn("[stage] paintings failed, showing the set as built", error)
              const details = errorDetails(error)
              emitStageDiagnostic({
                category: "missing_asset",
                code: "MISSING_PAINTING",
                severity: "warning",
                source: "stage.painted",
                message: `Painted set failed (${details.message}); showing 3D set fallback`,
                recoverable: true,
              })
            }
            return false
          }
        )
      : Promise.resolve(false)
    const figureIds = this.flags.figures ? new Set(this.cast.filter((c) => c.figure).map((c) => c.id)) : undefined
    const { crowdEnv } = this.flags
    const room = this.crowd.models && this.flags.figures && crowdEnv ? await this.models.lit() : null
    if (signal.aborted) return
    if (room) this.crowd.models!.reflect = (m) => void this.models.reflect(m, room, crowdEnv!)
    const [, , , , painted] = await Promise.all([
      this.standees.load(signal, figureIds),
      this.materials.ready,
      this.backdropReady,
      this.flags.crowd !== "procedural" ? this.crowd.whenAtlasSettled() : Promise.resolve(),
      paintings,
      this.flags.figures ? this.models.enable(true, signal) : Promise.resolve(),
      this.crowd.models?.load(),
    ])
    if (signal.aborted) return
    if (this.painted && painted) {
      const plate = new Set(this.plate)
      this.painted.bake(this.scene, [...this.world.children.filter((c) => !plate.has(c)), this.sky])
      // The paintings' sky holds the painter's own far hills. The built backdrop, which takes no paint, would show
      // through every gap between painted trees as a band of flat colour.
      for (const c of this.world.children) if (c.name === "backdrop") c.visible = false
      // The brush filter is for the engine's own shading. A painting is finished art.
      this.applyTier()
      if (this.o.controls !== false)
        this.look = new LookControls(this.canvas, {
          start: () => this.cam.onLookStart(() => this.finishShot()),
          turn: (dx, dy) => this.turnTripod(dx, dy),
          zoom: (factor) => this.zoomTripod(factor),
        })
    } else if (this.painted) this.orbit()
    const first = this.staging?.opening?.from ?? this.staging?.shot ?? Object.keys(this.shots)[0]
    if (first) this.shot(first, { instant: true })
    if (this.o.dress) {
      const off = await this.o.dress(this)
      if (signal.aborted) {
        if (typeof off === "function") off()
        return
      }
      if (typeof off === "function") this.undress = off
    }
    this.finalizeDressing()
    if (this.roomProbes) {
      await this.bakeRooms(this.roomProbes, signal)
      if (signal.aborted) return
    }
    // The shaders compile before the first frame asks for them, where the browser can do it off the page's thread:
    // compiled by that frame instead, they held the window still for over half a second in the desktop app.
    // Abortable wrapper around renderer.compile() so disposing the stage mid-compile never hits Three's uncaught
    // `program.isReady()` error in its internal 10 ms setTimeout loop.
    await this.compileShaders(signal).catch(() => {})
    if (signal.aborted) return
    // Left to the first frame, the textures go to the GPU all at once and hold the window for up to a second.
    // One that cannot be sent is left to the frame that wants it, as before.
    await sendTextures(this.renderer, texturesOf(this.scene, this.renderer), signal).catch(() => {})
    if (signal.aborted) return
    const badPrograms = this.programErrors()
    if (badPrograms.length > 0) {
      const sample = badPrograms[0]
      emitStageDiagnostic({
        category: "webgl_context_loss",
        code: "WEBGL_SHADER_PROGRAM_ERROR",
        severity: "error",
        source: "stage.webgl.shader",
        message: `${badPrograms.length} WebGL shader program(s) failed to compile (${sample ?? "shader"})`,
        recoverable: true,
        context: { count: badPrograms.length, tier: this.tier },
      })
    }
    this.lifecycle.finishLoad()
    this.sync()
  }

  private compileShaders(signal: AbortSignal): Promise<void> {
    if (signal.aborted) return Promise.resolve()
    const materials = this.forScene(() => this.renderer.compile(this.scene, this.camera))
    this.warmRoof()
    if (!materials || materials.size === 0) return Promise.resolve()
    const props = this.renderer.properties
    const parallel = this.renderer.extensions.get("KHR_parallel_shader_compile") !== null
    return new Promise<void>((resolve) => {
      let timer: ReturnType<typeof setTimeout> | null = null
      const finish = () => {
        if (timer !== null) {
          clearTimeout(timer)
          timer = null
        }
        signal.removeEventListener("abort", finish)
        resolve()
      }
      signal.addEventListener("abort", finish, { once: true })
      const check = () => {
        timer = null
        if (signal.aborted) return finish()
        for (const material of [...materials]) {
          const program = (props.get(material) as { currentProgram?: { isReady?: () => boolean } } | undefined)?.currentProgram
          if (!program || typeof program.isReady !== "function" || program.isReady()) {
            materials.delete(material)
          }
        }
        if (materials.size === 0) return finish()
        timer = setTimeout(check, 10)
      }
      if (parallel) check()
      else timer = setTimeout(check, 10)
    })
  }

  // A shader is made for the target bound as it compiles, whose colour space and tone mapping are part of it. Compiled
  // for the screen, every one of the scene's was made again by the first frame, which held the window still.
  private forScene<T>(compile: () => T): T {
    if (this.o.vr) return compile()
    const target = this.renderer.getRenderTarget()
    this.renderer.setRenderTarget(this.pipeline.sceneTarget)
    try {
      return compile()
    } finally {
      this.renderer.setRenderTarget(target)
    }
  }

  private syncShadowLights(shadowSize: number) {
    this.scene.traverse((obj) => {
      if (!(obj instanceof THREE.DirectionalLight || obj instanceof THREE.SpotLight) || !obj.castShadow) return
      this.shadowCache.attach(obj)
      const size = this.spots.sizeFor(obj, shadowSize)
      if (obj.shadow.mapSize.x !== size || obj.shadow.mapSize.y !== size) {
        obj.shadow.mapSize.setScalar(size)
        obj.shadow.map?.dispose()
        obj.shadow.map = null
        this.shadowCache.invalidate(obj)
      }
      if (obj instanceof THREE.DirectionalLight) {
        obj.shadow.normalBias = shadowNormalBias(obj.shadow.camera, size)
      }
    })
  }

  private syncAlphaToCoverage(msaa: boolean) {
    const cardMaterial = this.crowd.cards?.mesh.material as THREE.Material | undefined
    if (cardMaterial && cardMaterial.alphaToCoverage !== msaa) {
      cardMaterial.alphaToCoverage = msaa
      cardMaterial.needsUpdate = true
    }
    this.standees.setAlphaToCoverage(msaa)
    const coverage = msaa && !this.shared.beforeAA.value
    let changed = false
    this.scene.traverse((obj) => {
      const mat = (obj as THREE.Mesh).material
      if (!mat) return
      const list = Array.isArray(mat) ? mat : [mat]
      for (const m of list) {
        if (m.userData?.alphaToCoverageOnMsaa && m.alphaToCoverage !== coverage) {
          changed = true
          m.alphaToCoverage = coverage
          m.needsUpdate = true
        }
      }
    })
    // Three uses a fixed 0.5 shadow cutoff when coverage is enabled.
    if (changed) this.shadowCache.invalidate()
  }

  private finalizeDressing() {
    const t = TIERS[this.tier]
    const f = this.flags
    // The roof is dressed in its own finishes. The thinned ones are copied from them afterwards.
    this.roofCutaway?.showForBake(true)
    this.syncShadowLights(Math.min(t.shadow, this.shadowCap))
    patchStageAtmosphere(this.scene, this.shared)
    if (this.o.vr) {
      finishShaders(this.scene)
      cutForCulling(this.scene)
    }
    this.syncAlphaToCoverage((f.aa ?? t.aa) === "msaa")
    if (f.capsuleShadows !== false) {
      this.capsuleShadows.patchTree(this.scene)
    }
    this.steadyShadows.steady(this.scene)
    // Mud and splash make the paving and the walls dear to light, so a street with them lights only what shows. A room
    // under a roof hides too little of itself to pay for the depth.
    const street = this.shared.ground && this.set.atmosphere.hemisphere.intensity > 0
    if (this.scene.userData.depthFirst || street) (this.pipeline.depthFirst ??= new DepthFirst(this.renderer)).hold(this.scene)
    this.statics.forEach(letGo)
    if (this.mirror) {
      const noMirror: THREE.Object3D[] = []
      this.scene.traverse((obj) => {
        if (obj.userData?.noMirror) noMirror.push(obj)
      })
      if (Object.values(this.set.materials).some((m) => m.type === "water" && m.mirrorCast === false)) noMirror.push(this.models.group)
      if (noMirror.length) this.mirror.addSkip(noMirror)
    }
    this.roofCutaway?.refresh()
    this.roofCutaway?.showForBake(false)
    this.shadowCache.invalidate()
  }

  // A thinned finish is a shader of its own. It compiles with the rest, for the target the scene is drawn into, so the
  // picture does not catch the first time the camera rises through a roof.
  private warmRoof() {
    if (!this.roofCutaway) return
    const target = this.renderer.getRenderTarget()
    this.renderer.setRenderTarget(this.pipeline.sceneTarget)
    this.roofCutaway.warm((mesh) => this.renderer.compile(mesh, this.camera, this.scene))
    this.renderer.setRenderTarget(target)
  }

  // Call after adding lights, trees, props or figures to a live Stage outside `StageOptions.dress`.
  async refreshDressing() {
    if (this.lifecycle.state.kind === "disposed") return
    this.finalizeDressing()
    this.warmRoof()
    await this.forScene(() => this.renderer.compileAsync(this.scene, this.camera)).catch(() => {})
  }

  // ── Events ──
  on<K extends keyof Events>(type: K, fn: (e: Events[K]) => void) {
    this.listeners[type] ??= new Set() as never
    const set = this.listeners[type] as Set<(e: Events[K]) => void>
    set.add(fn)
    return () => {
      set.delete(fn)
    }
  }
  private emit<K extends keyof Events>(type: K, e: Events[K]) {
    const set = this.listeners[type] as Set<(e: Events[K]) => void> | undefined
    if (set) for (const fn of set) fn(e)
  }
  // A line spoken on stage (hosts render it: bubble, plate). Reading time scales with length.
  say(line: Omit<StageLine, "seconds"> & { seconds?: number }) {
    const seconds = line.seconds ?? Math.min(9, 1.3 + line.text.length * 0.052)
    if (line.castId) this.models.speaking.set(line.castId, performance.now() + seconds * 1000)
    this.emit("line", { ...line, seconds })
    return seconds
  }
  // Named moments (a loop's party reaching the front): fired once, awaited by beats.
  cue(name: string) {
    this.cues.add(name)
    const w = this.cueWaiters.get(name) ?? []
    this.cueWaiters.delete(name)
    for (const r of w) r()
    this.emit("cue", name)
  }
  waitCue(name: string) {
    if (this.cues.has(name)) return Promise.resolve()
    // A line does not move on by itself: it is put where the beats wait for it to be.
    if (PEOPLE_STILL && this.motion) this.skipLoops(name)
    return new Promise<void>((r) => this.cueWaiters.set(name, [...(this.cueWaiters.get(name) ?? []), r]))
  }
  // Skipping: loops jump to the moment the beats are waiting for (the party's turn at the front unless a cue says which).
  // They jump while the picture is dark, so nobody is seen to change place.
  skipLoops(cue?: string) {
    if (cue && this.cues.has(cue)) return
    const skip = () => {
      if (cue && this.cues.has(cue)) return
      for (const l of this.loops.values()) {
        if (cue) l.skipTo(cue)
        else l.skipToFront()
      }
    }
    if (PEOPLE_STILL && this.motion) void this.curtain.dip().then((ok) => ok && skip())
    else skip()
  }

  // ── Camera ──
  private lens(fov: number) {
    // Portrait screens keep the set in frame by widening the lens.
    return this.camera.aspect >= 1 ? fov : Math.min(100, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov) / 2) / Math.sqrt(this.camera.aspect))))
  }
  // Set and staging shots, framed on where the cast stands now (group and subject shots follow the characters).
  get shots(): Record<string, ResolvedShot> {
    // Hosts ask on every render, and the answer only changes when someone moves or the window changes shape.
    const key = `${this.camera.aspect.toFixed(3)}|${this.cast.map((c) => `${c.x.toFixed(2)},${c.z.toFixed(2)},${(c.y ?? 0).toFixed(2)},${c.ry.toFixed(2)},${this.isOnStage(c.id)},${this.isLow(c.id)},${this.models.kneeling(c.id)},${this.isDown(c.id)},${!!c.body},${(c.back ?? 0).toFixed(1)}`).join(";")}`
    if (this.shotsFor?.key === key) return this.shotsFor.shots
    const out = resolveShots(this.set, this.staging, this.cast)
    // Named shots on the cast swing clear of trees, walls and cabins like inline ones (see clearView).
    for (const [k, s] of Object.entries(this.staging?.shots ?? {}))
      if (!("position" in s))
        try {
          out[k] = this.clearView(s, "subject" in s ? [s.subject] : s.subjects)
        } catch {
          // An unknown subject keeps the authored framing.
        }
    if (this.bank?.adrift) for (const [k, s] of Object.entries(out)) if (this.stillView(k)) out[k] = this.afloat(s, this.viewsBank(k))
    this.shotsFor = { key, shots: out }
    return out
  }
  // A named view of a place, as its author framed it. One that frames someone finds them wherever they are.
  private stillView(name: string) {
    const own = this.staging?.shots[name]
    return own ? ("position" in own ? own : undefined) : this.set.shots[name]
  }
  // Whether a named view looks at something ashore, so it is taken from beside it wherever the bank has got to.
  private viewsBank(name: string) {
    const view = this.stillView(name)
    return !!view && this.wasAshore(view.target[0], view.target[2])
  }
  // A still view once the boat is adrift. One of the bank goes with the bank. One of the boat keeps by the boat, drawn in
  // toward it when what the bank has brought there stands in the lens.
  private afloat(s: ResolvedShot, ashore: boolean): ResolvedShot {
    if (!this.bank?.adrift) return s
    const { x, y } = this.bank.at
    if (ashore) return { ...s, position: [s.position[0] + x, s.position[1], s.position[2] + y], target: [s.target[0] + x, s.target[1], s.target[2] + y] }
    if (!this.wasAshore(s.position[0], s.position[2])) return s
    const [from, to] = [V(...s.position), V(...s.target)]
    for (let share = 0; share < 0.75; share += 0.05) {
      const at = from.clone().lerp(to, share)
      if (this.lensFree(at)) return { ...s, position: [at.x, at.y, at.z] }
    }
    return s
  }
  // A named shot, or an inline one (absolute, group or subject). Eased over 2.2 s unless instant or motion is off.
  // The camera follows whoever of its subjects walks, and anyone in `follow`.
  // `ease` shapes the glide, `move` keeps the camera moving once it arrives, and `impact` jolts it, now or as the next
  // blow lands on someone (see director.ts). A shot without a move lets the last one's tilt ease away. `light` gives
  // someone the limelight a moment into the shot, and any shot lets the last one's light go. An `ashore` shot is taken
  // from the bank, and goes with it past a boat adrift.
  shot(
    which: string | StagingShot,
    {
      instant = false,
      duration = 2200,
      follow = [] as string[],
      ease = "glide" as Ease,
      move,
      impact,
      light,
      take,
      planted = false,
      portrait = false,
      ashore = false,
    }: { instant?: boolean; duration?: number; follow?: string[]; ease?: Ease; move?: CameraMove; impact?: Impact; light?: Limelight; take?: string; planted?: boolean; portrait?: boolean; ashore?: boolean } = {}
  ) {
    let s: ResolvedShot | undefined
    const authored = typeof which === "string" ? this.staging?.shots[which] : which
    const painted = this.painted?.on ? this.painted : null
    const on = [...(authored && "subject" in authored ? [authored.subject] : authored && "subjects" in authored ? authored.subjects : []), ...follow]
    try {
      // A painted set frames the subject from a painted point, so there is no camera to swing clear of the walls.
      if (painted && authored) s = frameShot(this.crouched(authored), this.cast)
      // Any view of the cast is taken from where nothing hides them. A view of the place alone is as its author framed it.
      else s = authored ? this.clearView(authored, on, true, true) : typeof which === "string" ? this.shots[which] : undefined
    } catch {
      s = undefined
    }
    if (!s) return false
    if (typeof which === "string") {
      ashore ||= this.viewsBank(which)
      if (authored && "position" in authored) s = this.afloat(s, ashore)
    }
    this.shotCount++
    this.rescue?.restore()
    this.rescue = undefined
    this.models.subjects = on
    this.cam.asked = { which, follow, duration, ease, move, take, planted, ashore }
    this.lensTakenAt = this.castPlaces()
    this.cam.take = take ?? null
    this.cam.portrait = portrait
    // On a painted set the last take's push is a tighter lens: the new view glides from it, rather than pop wide.
    const pushed = this.pushZoom()
    if (pushed !== 1) {
      this.camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2) / pushed))
      this.camera.updateProjectionMatrix()
    }
    this.cam.takeMove = move && this.motion ? { ...move, start: null, done: 0 } : null
    this.cameraTimers.clear()
    this.waiting = null
    if (impact && this.motion) {
      if (impact.on === "land") this.waiting = { ...impact, until: this.shared.time.value + 12 }
      else if (impact.delay && impact.delay > 0) this.cameraTimers.schedule(impact.delay, () => this.jolt(impact.shake, impact.punch ?? 0))
      else this.jolt(impact.shake, impact.punch ?? 0)
    }
    this.unlight()
    if (light && this.motion) this.cameraTimers.schedule(light.delay, () => void this.limelight(light.on, light.seconds))
    this.cam.framed = new Set(on)
    this.cam.planted = planted
    // A walker the new shot is not on is let go. One it is on is followed from where they stand now. A planted camera
    // follows no one: it holds its ground and lets them come, so they grow in the frame.
    for (const id of this.cam.followed.keys()) if (planted || !this.cam.framed.has(id)) this.cam.followed.delete(id)
    if (!planted) for (const id of this.cam.framed) if (this.moves.has(id) && !this.moves.get(id)!.unseen && !this.cam.followed.has(id)) this.cam.followed.set(id, { x: this.member(id).x, z: this.member(id).z })
    this.cam.circling = THREE.MathUtils.degToRad(authored?.orbit ?? 0)
    this.cam.sweepLeft = authored?.sweep ? THREE.MathUtils.degToRad(authored.sweep) : Number.POSITIVE_INFINITY
    if (this.controls) this.controls.minPolarAngle = 0
    const nextShot = typeof which === "string" ? which : null
    if (this.activeShot !== nextShot) {
      this.activeShot = nextShot
      for (const listener of this.shotListeners) listener(nextShot)
    }
    this.cam.activeFov = s.fov
    if (painted) {
      const on = authored && "subject" in authored ? [authored.subject] : authored && "subjects" in authored ? authored.subjects : []
      const members = this.cast.filter((m) => on.includes(m.id))
      const one = authored && "subject" in authored
      const framed = s
      const view = tripodView(
        painted.points,
        { ...s, fov: this.lens(s.fov) },
        this.camera.aspect,
        this.spot(),
        (p) => (one ? this.blocked(p, framed.target) : 0) + this.backs(p, framed.position, members)
      )
      this.standOn(view, instant, duration, ease)
      return true
    }
    const to = { pos: V(...s.position), target: V(...s.target), fov: this.lens(s.fov) }
    // The orbit keeps the camera within `maxDistance` of its target, so a long shot down a street would be dragged
    // toward what it looks at. Draw the target in along the same line instead: the framing is unchanged.
    const reach = this.set.camera.maxDistance - 0.1
    if (to.pos.distanceTo(to.target) > reach) to.target.sub(to.pos).setLength(reach).add(to.pos)
    // A glide runs straight, so one that would pass through someone standing between here and there cuts instead: the
    // lens went through the Owlbear on its way round Thalbern.
    if (instant || !this.motion || this.throughSomeone(this.camera.position, to.pos)) {
      this.camera.position.copy(to.pos)
      this.controls?.target.copy(to.target)
      if (!this.controls) this.camera.lookAt(to.target)
      this.camera.fov = to.fov
      this.camera.updateProjectionMatrix()
      this.controls?.update()
      this.roofCutaway?.cut()
      this.standees.reset()
      this.models.reset()
      this.cam.finishMoveToIdle()
    } else {
      const target = this.controls ? this.controls.target.clone() : this.camera.getWorldDirection(V()).multiplyScalar(10).add(this.camera.position)
      this.cam.beginGlide({ from: { pos: this.camera.position.clone(), target, fov: this.camera.fov }, to, start: performance.now(), duration, ease })
    }
    return true
  }
  // Someone who walks into the lens after a shot is taken, as the Owlbear did coming to stand over a fallen Thalbern,
  // fills the picture with feathers. Four times a second the camera checks, and if anyone standing is inside the round
  // of their body it takes its last shot again from where they now are: the view swings clear of them (spec/view.ts).
  // So it does when a long figure, such as a drake, has come to rest between it and those the shot is on.
  // Not while a glide runs or a painted tripod holds the view, and at most once a second and a half.
  private lensCheck = 0
  private lensRetook = 0
  // Where everyone stood when the last shot was taken.
  private lensTakenAt = ""
  private keepLensClear(dt: number) {
    this.lensCheck += dt
    if (this.lensCheck < 0.25 || this.cam.transition || this.cam.driving || this.painted?.on || !this.cam.asked) return
    this.lensCheck = 0
    const now = performance.now()
    if (now - this.lensRetook < 1500) return
    const p = this.camera.position
    const at = [p.x, p.y, p.z] as const
    const inside = this.cast.some((m) => this.isOnStage(m.id) && !this.isDown(m.id) && (m.body ? bodyGap(m, at) < 0.4 : p.y < (m.y ?? 0) + m.height && Math.hypot(p.x - m.x, p.z - m.z) < 0.35 + m.height * 0.15))
    // Only once anyone has moved since, or a view with no better one would be taken over and over.
    const behind = !inside && !this.moves.size && this.lensTakenAt !== this.castPlaces() && this.behindBody(p)
    if (!inside && !behind) return
    this.lensRetook = now
    const { which, follow, duration, ease, move, take, planted, ashore } = this.cam.asked
    this.shot(which, { follow, duration, ease, move, take, planted, ashore, portrait: this.cam.portrait })
  }
  private castPlaces() {
    return this.cast.map((m) => `${m.x.toFixed(1)},${m.z.toFixed(1)},${m.ry.toFixed(1)},${this.isOnStage(m.id)},${!!m.body},${(m.back ?? 0).toFixed(0)}`).join(";")
  }
  // Those far longer than they are tall, on their feet (spec/body.ts).
  private longBodies() {
    return this.cast.filter((m) => m.body && this.isOnStage(m.id) && !this.isDown(m.id))
  }
  // Whether a long figure stands between a point and those the shot is on.
  private behindBody(from: THREE.Vector3) {
    const long = this.longBodies()
    if (!long.length) return false
    const figures = this.cast.filter((m) => this.cam.framed.has(m.id) && this.isOnStage(m.id))
    return bodiesHide(long, [from.x, from.y, from.z], figures.map((m) => ({ id: m.id, seen: this.seenAs(m) }))) > 0.35
  }
  // Whether the lens may stand at a point as it moves: nothing solid there, and no long figure's flank.
  private lensFree(p: THREE.Vector3) {
    return roomAt(this.sight, p.x, p.y, p.z) && this.longBodies().every((m) => bodyGap(m, [p.x, p.y, p.z]) >= 0.6)
  }
  // Whether the straight line from `from` to `to` passes through anyone on stage standing: inside the round of their
  // body, below the top of their head. Its two ends are left out, which the shot itself answers for.
  private throughSomeone(from: THREE.Vector3, to: THREE.Vector3) {
    if (this.longBodies().some((m) => bodyCrosses(m, [from.x, from.y, from.z], [to.x, to.y, to.z], 0.4))) return true
    const people = this.cast.filter((m) => !m.body && this.isOnStage(m.id) && !this.isDown(m.id))
    for (let i = 1; i < 12; i++) {
      const t = i / 12
      const x = from.x + (to.x - from.x) * t
      const y = from.y + (to.y - from.y) * t
      const z = from.z + (to.z - from.z) * t
      for (const m of people) if (y < (m.y ?? 0) + m.height && Math.hypot(x - m.x, z - m.z) < 0.25 + m.height * 0.18) return true
    }
    return false
  }
  // A view of the cast, taken from where nothing solid hides anyone it is on (see spec/view.ts). `ids` are the shot's
  // own subjects and then whoever else it is to keep in the picture. Solid is the set as built (spec/sight.ts), not its
  // footprints, so a tree counts for its roots and its lean as well as its trunk. With `sure`, the views it would take
  // are also put to the GPU, which knows what a look stood in the set after it was built.
  // With `turn`, a single subject the camera had to swing far round turns toward it, so they are not seen from behind.
  // One facing someone near them is talking to them, and keeps facing them: the turn stays for good, and would leave
  // them turned away from the one they speak with for the rest of the scene.
  private clearView(asked: StagingShot, ids: string[], turn = false, sure = false): ResolvedShot {
    const which = this.crouched(asked)
    const { shot, moved } = clearView({
      shot: which,
      cast: this.cast,
      ids,
      sight: this.sight,
      box: this.set.camera,
      rooms: this.set.rooms,
      aspect: this.camera.aspect,
      lens: (fov) => this.lens(fov),
      crowd: this.crowd.people,
      present: (m) => this.isOnStage(m.id),
      seen: this.seenAs,
      truth: sure ? (lens, figures) => this.drawn(lens, figures) : undefined,
    })
    const c = "subject" in which ? this.cast.find((m) => m.id === which.subject) : undefined
    if (turn && moved && c && "subject" in which && new Set(ids).size === 1 && !this.facingSomeone(c)) {
      const bearing = Math.atan2(shot.position[0] - c.x, shot.position[2] - c.z)
      const off = Math.atan2(Math.sin(bearing - c.ry), Math.cos(bearing - c.ry))
      if (Math.abs(off) > THREE.MathUtils.degToRad(60)) c.ry = bearing - THREE.MathUtils.degToRad(which.angle)
    }
    return shot
  }
  // Whether a cast member faces another on the stage within 8 metres, to 45 degrees.
  private facingSomeone(c: { id: string; x: number; z: number; ry: number }) {
    return this.cast.some((o) => {
      if (o.id === c.id || !this.isOnStage(o.id)) return false
      const d = Math.hypot(o.x - c.x, o.z - c.z)
      if (d < 0.1 || d > 8) return false
      const b = Math.atan2(o.x - c.x, o.z - c.z)
      return Math.abs(Math.atan2(Math.sin(b - c.ry), Math.cos(b - c.ry))) < THREE.MathUtils.degToRad(45)
    })
  }
  // What a lens would really show of some figures: the scene drawn small from there with its own materials, cast and
  // crowd left out, and its depth read back. This is the truth of what is on screen. A look stands modelled trees
  // where the set built its own, thicker in the shader than anything the set knows, and only what is drawn knows that.
  // A few milliseconds, so it is asked when a shot is taken and never each frame. Null where it cannot be had.
  private probe: { seen: THREE.WebGLRenderTarget; read: THREE.WebGLRenderTarget; pack: FullScreenQuad; camera: THREE.PerspectiveCamera; bytes: Uint8Array } | null = null
  private readonly plain = new Map<THREE.Side, THREE.Material>()
  private drawn(lens: Lens, figures: readonly Seen[], edge = 0.94): ViewCost | null {
    const W = 160
    const H = 100
    const NEAR = 0.3
    const FAR = 250
    try {
      this.probe ??= {
        seen: new THREE.WebGLRenderTarget(W, H, { depthTexture: new THREE.DepthTexture(W, H, THREE.FloatType) }),
        read: new THREE.WebGLRenderTarget(W, H, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }),
        // Metres from the lens, whole in one byte and the rest in the next: a byte target reads back everywhere.
        pack: new FullScreenQuad(
          new THREE.ShaderMaterial({
            uniforms: { tDepth: { value: null } },
            depthTest: false,
            depthWrite: false,
            vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
            fragmentShader: `varying vec2 vUv; uniform sampler2D tDepth;
void main(){ float z = texture2D(tDepth, vUv).x * 2.0 - 1.0; float d = min(2.0 * ${NEAR.toFixed(1)} * ${FAR.toFixed(1)} / (${(FAR + NEAR).toFixed(1)} - z * ${(FAR - NEAR).toFixed(1)}), 254.0);
 gl_FragColor = vec4(floor(d) / 255.0, fract(d), 0.0, 1.0); }`,
          })
        ),
        camera: new THREE.PerspectiveCamera(50, 1, NEAR, FAR),
        bytes: new Uint8Array(W * H * 4),
      }
      const { seen, read, pack, camera, bytes } = this.probe
      camera.fov = lens.fov
      camera.aspect = lens.aspect
      camera.position.set(lens.position[0], lens.position[1], lens.position[2])
      camera.lookAt(lens.target[0], lens.target[1], lens.target[2])
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      const r = this.renderer
      const hide = [this.crowd.group, this.standees.group, this.models.group, this.effects.group]
      const was = hide.map((h) => h.visible)
      const target = r.getRenderTarget()
      const shadows = r.shadowMap.autoUpdate
      for (const h of hide) h.visible = false
      r.shadowMap.autoUpdate = false
      this.roofCutaway?.showForBake(true)
      // Before the first frame no shader or texture is on the GPU, and only depth is read here. So what is as solid as
      // its triangles is drawn plain, and the window is not held while the whole set's are made for one small look.
      const dressed = this.ready ? undefined : inPlain(this.scene, r, this.plain)
      try {
        r.setRenderTarget(seen)
        r.clear()
        r.render(this.scene, camera)
        ;(pack.material as THREE.ShaderMaterial).uniforms.tDepth.value = seen.depthTexture
        r.setRenderTarget(read)
        pack.render(r)
        r.readRenderTargetPixels(read, 0, 0, W, H, bytes)
      } finally {
        dressed?.()
        this.roofCutaway?.showForBake(false)
        r.setRenderTarget(target)
        r.shadowMap.autoUpdate = shadows
        hide.forEach((h, i) => {
          h.visible = was[i]
        })
      }
      const depthAt = (i: number, j: number) => bytes[(j * W + i) * 4] + bytes[(j * W + i) * 4 + 1] / 255
      const forward = camera.getWorldDirection(V())
      const p = V()
      const hid = { worst: 0, sum: 0 }
      const off = { worst: 0, sum: 0 }
      let nearest = FAR
      let ground = Number.POSITIVE_INFINITY
      for (const c of figures) {
        const points = figurePoints(c, lens.position)
        let lost = 0
        let outside = 0
        for (const [x, y, z] of points) {
          const depth = p.set(x, y, z).sub(camera.position).dot(forward)
          p.set(x, y, z).project(camera)
          if (depth < NEAR || Math.abs(p.x) > edge || Math.abs(p.y) > edge) {
            outside++
            continue
          }
          if (depthAt(Math.min(W - 1, Math.floor((p.x * 0.5 + 0.5) * W)), Math.min(H - 1, Math.floor((p.y * 0.5 + 0.5) * H))) < depth - 0.4) lost++
        }
        hid.worst = Math.max(hid.worst, lost / points.length)
        hid.sum += lost / points.length
        off.worst = Math.max(off.worst, outside / points.length)
        off.sum += outside / points.length
        nearest = Math.min(nearest, p.set(c.x, (c.y ?? 0) + c.height * 0.6, c.z).sub(camera.position).dot(forward))
        ground = Math.min(ground, c.y ?? 0)
      }
      // The middle of the picture: what stands there nearer than anyone, and is not the ground or what grows low on it.
      let filled = 0
      let all = 0
      for (let j = Math.floor(H * 0.25); j < H * 0.7; j += 3)
        for (let i = Math.floor(W * 0.15); i < W * 0.85; i += 3) {
          all++
          const d = depthAt(i, j)
          if (d >= nearest - 0.8) continue
          p.set(((i + 0.5) / W) * 2 - 1, ((j + 0.5) / H) * 2 - 1, 0.5)
            .unproject(camera)
            .sub(camera.position)
          if (camera.position.y + (p.y * d) / p.dot(forward) > ground + 0.9) filled++
        }
      const n = Math.max(1, figures.length)
      return { hidden: (hid.worst + hid.sum / n) / 2, out: (off.worst + off.sum / n) / 2, cover: filled / Math.max(1, all) }
    } catch {
      return null
    }
  }
  // Whether the camera is on its way to a view, or the picture has dipped. A painted set's slow drift in is not counted.
  // What is pinned to someone on screen, such as a speech bubble, waits for this to end.
  get cameraMoving() {
    return this.cam.settling || this.curtain.active
  }
  // Resolves when the current camera move has finished.
  /** Whether the player has turned or moved the camera themselves since the last shot was taken. */
  get steered(): boolean {
    return this.cam.motion.kind === "driving" || this.cam.motion.kind === "userLook"
  }
  shotSettled() {
    return this.cam.shotSettled()
  }
  // Circle round what the camera looks at now, at `orbit` degrees a second (negative goes the other way), easing out
  // once it has gone `sweep` degrees: a new paragraph with nothing new to frame still moves. Not while the player has
  // the camera, nor with reduced motion.
  circleOn(orbit: number, sweep: number) {
    if (this.cam.driving || !this.motion) return
    this.cam.circling = THREE.MathUtils.degToRad(orbit)
    this.cam.sweepLeft = THREE.MathUtils.degToRad(sweep)
  }
  // Jump an in-progress camera move to its end.
  finishShot() {
    if (this.curtain.cutting) {
      this.curtain.finishCut()
    }
    const tr = this.cam.transition
    if (!tr) return
    this.camera.position.copy(tr.to.pos)
    this.controls?.target.copy(tr.to.target)
    this.cam.tripod?.aim.copy(tr.to.target)
    if (!this.controls) this.camera.lookAt(tr.to.target)
    this.camera.fov = tr.to.fov
    this.camera.updateProjectionMatrix()
    this.cam.finishMoveToIdle()
  }

  // ── Takes: moves, tilts and jolts (director.ts) ──
  // A jolt, as a blow lands: the camera shakes and the lens kicks in, both dying away in a fraction of a second.
  jolt(shake: number, punch = 0) {
    if (!this.motion || (shake <= 0 && punch <= 0)) return
    this.jolts.push({ shake: THREE.MathUtils.clamp(shake, 0, 1), punch: THREE.MathUtils.clamp(punch, 0, 1), at: this.shared.time.value, seed: Math.random() * 100 })
  }
  // The take's impact comes as the blow lands on someone: the jolt, the hold, and a Critical Hit's slow beat.
  private landed() {
    const w = this.waiting
    if (!w || this.shared.time.value >= w.until) return
    this.waiting = null
    this.jolt(w.shake, w.punch ?? 0)
    if (!w.local) this.hold(HOLD.base + HOLD.per * w.shake)
    if (w.slow && this.motion) this.slow = Math.min(w.slow, SLOW.max)
  }
  // Holds the figures and effects for a blow (HOLD). Holds do not add up: the longest asked for wins.
  private hold(seconds: number) {
    if (!this.motion) return
    this.stop = Math.max(this.stop, Math.min(seconds, HOLD.max))
  }
  // A roll that takes the gold (director.ts `Limelight`): the place dims and one warm light finds a cast member, with
  // motes rising about them, for `seconds` or until the next shot. Resolves when it has gone. With motion off, or
  // for someone off stage, it does not play. The light is no lamp, which the sun would drown: the exposure falls and
  // the one lit is given back what it took, a little warmer (`dimmed`).
  limelight(id: string, seconds = 2.4): Promise<void> {
    if (!this.motion || !this.cast.some((c) => c.id === id) || !this.isOnStage(id)) return Promise.resolve()
    this.unlight()
    const { done, release } = this.effects.limelight(this.chest(id), seconds)
    const mine = { release }
    this.lime = mine
    if (this.limeOn && this.limeOn !== id) this.keepLit(this.limeOn, null)
    this.limeOn = id
    this.dimTo = 1
    return done.then(() => {
      if (this.lime !== mine) return
      this.lime = null
      this.dimTo = 0
    })
  }
  // Dynamic story lighting driven by elapsed adventure clock (time of day) and active light sources
  // (Light, Daylight, lit torches/lanterns in worldObjects, magical Darkness). Passing null returns
  // smoothly to the set's authored baseline lighting.
  setStoryLighting(state: StoryLightingState | null) {
    this.storyState = state
    if (state !== null || this.storyLightingActive) {
      this.storyLightingActive = true
    }
  }
  get storyLighting(): StoryLightingState | null {
    return this.storyState
  }
  // The time of day this set shows once the story's clock reads so many seconds.
  phaseAt(clockSeconds: number): TimePhase {
    return phaseAt(this.set.atmosphere, clockSeconds)
  }
  // Undoes the previous frame's story exposure multiplier before room lighting or looks write base exposure.
  private unstoryExposure() {
    if (this.storyExposureScale === 1) return
    this.renderer.toneMappingExposure /= this.storyExposureScale
    this.storyExposureScale = 1
  }
  private updateStoryLighting(dt: number) {
    if (!this.storyLightingActive) return
    const A = this.set.atmosphere
    const outdoors = this.lastRoomSample.outdoors
    const roomAmbient = this.lastRoomSample.room ? this.lastRoomSample.room.ambient : 1
    const clockSeconds = this.storyLightingCtrl.clock(this.storyState?.clockSeconds ?? 0, this.storyState?.passSeconds, dt, this.motion)
    const target = evaluateStoryLighting(A, this.storyState && { ...this.storyState, clockSeconds }, {
      maxSlots: this.storyLights.length,
      outdoors,
      roomAmbient,
    })
    const frame = this.storyLightingCtrl.step(target, dt, this.motion)

    // 1. Sun / moon directional light & shadow invalidation (throttled to noticeable direction shifts).
    if (frame.skyLit && !this.painted) {
      if (frame.sunDirection.angleTo(this.lastStorySunDir) > 0.004) {
        this.lastStorySunDir.copy(frame.sunDirection)
        const tgt = this.sun.target.position
        this.sun.position.copy(frame.sunDirection).multiplyScalar(A.sun.distance).add(tgt)
        this.shared.sun.value.copy(frame.sunDirection)
        this.shadowCache.invalidate(this.sun)
      }
      this.sun.color.copy(frame.sunColor)
      this.sun.intensity = frame.sunIntensity
      this.sun.visible = frame.sunIntensity > 0
      this.sun.castShadow = this.sun.visible
    } else if (!frame.skyLit) {
      this.sun.intensity = frame.sunIntensity
      this.sun.visible = frame.sunIntensity > 0
      this.sun.castShadow = this.sun.visible
    }

    // 2. Hemisphere & environment bounce.
    this.hemisphere.color.copy(frame.hemisphereSky)
    this.hemisphere.groundColor.copy(frame.hemisphereGround)
    this.hemisphere.intensity = frame.hemisphereIntensity + (this.lastRoomSample.room?.shade ?? 0)
    this.hemisphere.visible = this.hemisphere.intensity > 0
    this.scene.environmentIntensity = frame.environmentIntensity

    // 3. Sky shader uniforms, fog tint, sun haze tint, cloud shadows, and painterly warmth.
    if (!this.painted && frame.skyLit) {
      const skyMat = this.sky.material as THREE.ShaderMaterial
      const u = skyMat.uniforms
      if (u?.uHorizon) {
        ;(u.uHorizon.value as THREE.Color).copy(frame.skyHorizon)
        ;(u.uMid.value as THREE.Color).copy(frame.skyMid)
        ;(u.uZenith.value as THREE.Color).copy(frame.skyZenith)
        ;(u.uGlow.value as THREE.Color).copy(frame.skyGlow)
        u.uGain.value = frame.skyGain
        u.uStars.value = frame.skyStars
        u.uMoon.value = (frame.skyMoon * Math.PI) / 180
        ;(u.uFogColor.value as THREE.Color).copy(frame.fogColor)
      }
      if (this.scene.fog instanceof THREE.FogExp2) {
        this.scene.fog.color.copy(frame.fogColor)
      }
      this.shared.sunTint.value.copy(frame.sunTint)
      this.shared.cloudShadow.value = frame.skyMoon < 0.25 && frame.sunIntensity > 0.6 && frame.warmth > 0.25 ? A.sky.clouds * outdoors : 0
      this.storySkyDaylight =
        this.sky.visible && this.sun.visible && frame.sunIntensity > 0.8 && frame.skyGain > 0.35 && frame.skyMoon < 0.25 && frame.warmth > 0.25 && this.shared.sun.value.y > 0
    } else {
      this.storySkyDaylight = null
    }
    this.shared.warmth.value = frame.warmth
    this.pipeline.paint.warmth = frame.warmth

    // 4. Local dynamic point lights (lit torches, lanterns, Light, Daylight, flame spells).
    const now = this.shared.time.value
    const fallbackCast = this.cast.find((c) => this.isOnStage(c.id))
    for (let i = 0; i < this.storyLights.length; i++) {
      const light = this.storyLights[i]
      const src = frame.localLights[i]
      if (!src || src.currentIntensity <= 0.01) {
        light.intensity = 0
        continue
      }
      let px = 0
      let py = 1.3
      let pz = 0
      const bearer = src.castId ? this.cast.find((c) => c.id === src.castId && this.isOnStage(c.id)) : undefined
      if (bearer) {
        px = bearer.x + Math.sin(bearer.ry) * 0.28
        py = (bearer.y ?? 0) + bearer.height * 0.72
        pz = bearer.z + Math.cos(bearer.ry) * 0.28
      } else if (src.at) {
        px = src.at[0]
        py = src.at[1]
        pz = src.at[2]
      } else if (fallbackCast) {
        px = fallbackCast.x
        py = (fallbackCast.y ?? 0) + fallbackCast.height * 0.8
        pz = fallbackCast.z
      } else {
        const tgt = this.cam.tripod?.aim ?? this.controls?.target
        if (tgt) {
          px = tgt.x
          py = tgt.y + 1.1
          pz = tgt.z
        }
      }
      const flick = this.motion ? lightFlicker(src.kind, now, src.phase, src.flickerAmp) : 1
      if (this.motion && (src.kind === "torch" || src.kind === "flame-spell")) {
        px += Math.sin(now * 9.1 + src.phase) * 0.022
        py += Math.cos(now * 13.7 + src.phase * 1.3) * 0.018
        pz += Math.cos(now * 8.3 + src.phase * 0.7) * 0.022
      }
      light.position.set(px, py, pz)
      light.color.copy(src.color)
      light.distance = src.distance
      light.decay = src.decay
      light.intensity = src.currentIntensity * flick
    }

    // 5. Exposure adjustment (Daylight lift in dark sets / magical Darkness dimming).
    this.storyExposureScale = frame.exposureScale
    if (this.storyExposureScale !== 1) {
      this.renderer.toneMappingExposure *= this.storyExposureScale
    }

    // Return to zero-cost idle once settled back at exact set baseline with no active story lights.
    if (frame.settled && !this.storyLightingCtrl.passing && target.isIdentity && frame.localLights.length === 0) {
      this.storyLightingActive = false
      this.storySkyDaylight = null
    }
  }
  // Lets the light go: it fades, and the place comes back up.
  private unlight() {
    this.lime?.release()
    this.lime = null
    this.dimTo = 0
  }
  // Whoever has the light is a figure or a card: both are told, and the one that is not showing does nothing.
  private keepLit(id: string, gain: THREE.Color | null) {
    this.models.spotlit(id, gain)
    this.standees.spotlit(id, gain)
  }
  // The limelight's dimming, laid over whatever exposure the place asks for. The place's lighting, and a played look
  // over it (asset-library/iso.ts), set the renderer's exposure as they please, some every frame and some once. So
  // each frame the dimming is taken off before they are stepped (`undim`) and put back, eased, after (`dimmed`).
  private undim() {
    if (this.dimmedBy === 1) return
    this.renderer.toneMappingExposure /= this.dimmedBy
    this.dimmedBy = 1
  }
  private dimmed(dt: number) {
    if (this.dim !== this.dimTo) {
      this.dim += (this.dimTo - this.dim) * (1 - Math.exp(-dt / LIMELIGHT.ease))
      if (Math.abs(this.dimTo - this.dim) < 0.004) this.dim = this.dimTo
    }
    if (this.dim === 0) {
      if (this.limeOn && this.dimTo === 0) {
        this.keepLit(this.limeOn, null)
        this.limeOn = null
      }
      return
    }
    this.dimmedBy = 1 - LIMELIGHT.dim * this.dim
    this.renderer.toneMappingExposure *= this.dimmedBy
    // The one in the light is given back what the dimming took, and a little warmth over it.
    if (this.limeOn) {
      const warm = (i: number) => (1 + (LIMELIGHT.warm[i] - 1) * this.dim) / this.dimmedBy
      this.limeGain.setRGB(warm(0), warm(1), warm(2))
      this.keepLit(this.limeOn, this.limeGain)
    }
  }
  // How far along the take's move is, 0..1, easing out.
  private moveShare(m: ActiveTakeMove) {
    if (m.start === null) return 0
    const t = THREE.MathUtils.clamp((this.shared.time.value - m.start - (m.delay ?? 0)) / Math.max(0.1, m.seconds), 0, 1)
    return 1 - (1 - t) ** 3
  }
  // On a painted set, whose camera cannot leave its point, a push is the lens closing in.
  private pushZoom() {
    const m = this.cam.takeMove
    if (!m?.push || !this.cam.tripod) return 1
    return 1 / Math.max(0.4, 1 - m.push * this.moveShare(m))
  }
  // The take's move, made a step at a time once the camera has arrived, so the player's drag or someone walking it
  // follows still compose with it. It ends short of a wall or a trunk.
  private stepMove() {
    const m = this.cam.takeMove
    if (!m || this.cam.settling) return
    if (m.start === null) m.start = this.shared.time.value
    const share = this.moveShare(m)
    const d = share - m.done
    m.done = share
    if (d <= 0 || this.cam.tripod || !this.controls) return
    const p = this.camera.position
    const t = this.controls.target
    const next = this.scratchA.copy(p).addScaledVector(this.scratchB.subVectors(t, p), (m.push ?? 0) * d)
    next.y += (m.rise ?? 0) * d
    // Never through what it looks at, nor below the ground.
    if (next.distanceTo(t) < 0.6 || next.y < 0.25 || !this.lensFree(next)) {
      this.cam.takeMove = { ...m, push: 0, rise: 0 }
      return
    }
    p.copy(next)
  }
  // Draws the frame with the take's tilt and any jolt, then puts the camera back as it was, so the controls and the
  // tripod never see them.
  private rendered(dt: number) {
    // Nothing shakes or tilts a player's own head.
    if (this.vr?.drawing) {
      this.jolts.length = 0
      this.roll = 0
      this.combatCamera.clear()
      return this.render()
    }
    const m = this.cam.takeMove
    const want = m?.roll && this.motion ? THREE.MathUtils.degToRad(m.roll) * Math.max(this.moveShare(m), this.cam.transition ? 0 : 0.15) : 0
    this.roll += (want - this.roll) * (1 - Math.exp(-dt / 0.35))
    if (Math.abs(this.roll) < 1e-5) this.roll = 0
    const now = this.shared.time.value
    if (!this.motion) {
      this.jolts.length = 0
      this.roll = 0
    }
    let yaw = 0
    let pitch = 0
    let roll = this.roll
    let kick = 0
    let write = 0
    for (const j of this.jolts) {
      const t = now - j.at
      const before = this.shared.beforePost.value
      const amplitude = before ? j.shake * Math.exp(-t / LEGACY_DECAY) : shakeAmplitude(j.shake, t)
      if (t >= LEGACY_DECAY * 4 || (!amplitude && !j.punch)) continue
      this.jolts[write++] = j
      const angle = amplitude * SHAKE_ANGLE
      if (before) {
        yaw += Math.sin(t * 61 + j.seed) * Math.sin(t * 23 + j.seed * 2) * angle
        pitch += Math.sin(t * 53 + j.seed * 3) * angle * 0.7
      } else if (angle) {
        yaw += shakeNoise(j.seed + t * 24) * angle
        pitch += shakeNoise(j.seed + 127 + t * 21) * angle * 0.8
        roll += shakeNoise(j.seed + 251 + t * 14) * angle * 0.32
      }
      kick += j.punch * PUNCH_ZOOM * (t < PUNCH_RISE ? t / PUNCH_RISE : Math.exp(-(t - PUNCH_RISE) / (LEGACY_DECAY * 0.8)))
    }
    this.jolts.length = write
    if (this.motion && !this.cam.tripod && !this.orbiting && !this.cameraKeys?.held) {
      this.combatCamera.step(dt, this.camera)
      yaw += this.combatCamera.yaw
      pitch += this.combatCamera.pitch
      kick += this.combatCamera.kick
    } else this.combatCamera.clear()
    if (!roll && !yaw && !pitch && !kick) return this.render()
    this.scratchQ.copy(this.camera.quaternion)
    const zoom = this.camera.zoom
    this.camera.rotateY(yaw)
    this.camera.rotateX(pitch)
    this.camera.rotateZ(roll)
    this.camera.zoom = zoom * (1 + kick)
    this.camera.updateProjectionMatrix()
    this.camera.updateMatrixWorld()
    try {
      this.render()
    } finally {
      this.camera.quaternion.copy(this.scratchQ)
      this.camera.zoom = zoom
      this.camera.updateProjectionMatrix()
      this.camera.updateMatrixWorld()
    }
  }

  // ── Tripod (painted sets) ──
  // Where a shot's subject sits on the canvas: the middle of what a docked panel leaves uncovered (see setInsets).
  private spot(): Spot {
    const w = Math.max(1, this.o.container.clientWidth)
    const h = Math.max(1, this.o.container.clientHeight)
    return [-Math.min(this.insets.right, w) / w, (Math.min(this.insets.bottom, h) - Math.min(this.insets.top, h)) / h]
  }
  // Whether something solid stands between a point and what a shot looks at: 20 if so, as metres of the wrong place.
  private blocked(point: TripodPoint, target: readonly number[]) {
    const { x, y, z } = point.position
    const len = Math.hypot(target[0] - x, target[2] - z)
    const n = Math.max(2, Math.ceil(len / 0.1))
    for (let i = 0; i <= n; i++) {
      const t = i / n
      if (t * len > len - 0.4) break
      if (onFootprint(this.footprints, x + (target[0] - x) * t, z + (target[2] - z) * t, y + (target[1] - y) * t)) return 20
    }
    return 0
  }
  // A shot that meant to show its subjects' faces is worth little from a point that shows their backs, as a card has
  // no side view. For each subject the shot saw from the front, up to 16 as metres of the wrong place: more than a
  // painting enlarged by half costs, which is what the wider view from the right side usually takes.
  private backs(point: TripodPoint, from: readonly number[], members: CastMember[]) {
    const off = (c: CastMember, x: number, z: number) => Math.abs(Math.atan2(Math.sin(Math.atan2(x - c.x, z - c.z) - c.ry), Math.cos(Math.atan2(x - c.x, z - c.z) - c.ry)))
    let cost = 0
    for (const c of members) {
      if (off(c, from[0], from[2]) > THREE.MathUtils.degToRad(80)) continue
      cost += THREE.MathUtils.clamp((THREE.MathUtils.radToDeg(off(c, point.position.x, point.position.z)) - 60) / 30, 0, 2) * 8
    }
    return members.length ? cost / members.length : 0
  }
  // Take a view from a painted point. On the same point the camera turns and zooms to it. To another point it cuts,
  // through a short fade: the way between two points was never painted.
  private standOn(view: View, instant: boolean, duration: number, ease: Ease = "glide") {
    this.curtain.cancelCut()
    const arrive = () => {
      this.cam.rig = {
        kind: "tripod",
        point: view.point,
        aim: view.target.clone(),
        want: { target: view.wanted.clone(), fov: view.asked, placed: true },
        arrivedAt: this.shared.time.value,
      }
      this.painted?.setPoint(view.point)
      this.fitSun()
      this.standees.tripod = view.point.position
      this.crowd.cards?.faceTripod(view.point.position)
      this.camera.position.copy(view.point.position)
      this.camera.lookAt(view.target)
      this.camera.fov = view.fov
      this.camera.updateProjectionMatrix()
      // The window may have changed shape since the view was worked out.
      this.refit()
      this.standees.reset()
      this.models.reset()
      this.curtain.liftIfIdle()
      this.cam.finishMoveToIdle()
    }
    const tripod = this.cam.tripod
    if (tripod?.point === view.point && !instant && this.motion) {
      tripod.want = { target: view.wanted.clone(), fov: view.asked, placed: true }
      this.cam.beginGlide({
        from: { pos: view.point.position.clone(), target: tripod.aim.clone(), fov: this.camera.fov },
        to: { pos: view.point.position.clone(), target: view.target, fov: view.fov },
        start: performance.now(),
        duration,
        ease,
      })
      return
    }
    if (instant || !this.motion || !tripod || tripod.point === view.point) return arrive()
    this.cam.beginCut()
    this.curtain.beginCut(arrive)
  }
  // The sun's shadow map covers the ground about the current point and no more: figures' shadows are the only ones in
  // it, and over the whole set a figure is a few texels wide.
  private fitSun() {
    const box = this.painted?.sunBox
    if (!box) return
    const A = this.set.atmosphere
    this.sun.target.position.copy(box.center)
    this.sun.target.updateMatrixWorld()
    this.sun.position
      .set(...A.sun.direction)
      .normalize()
      .multiplyScalar(A.sun.distance)
      .add(box.center)
    const c = this.sun.shadow.camera
    c.left = c.bottom = -box.radius
    c.right = c.top = box.radius
    c.updateProjectionMatrix()
    this.sun.shadow.normalBias = shadowNormalBias(c, this.sun.shadow.mapSize.x)
    this.shadowCache.invalidate(this.sun)
  }
  // The player turns the camera: a drag of the canvas's height turns it by one lens. It stops at the paint's edge.
  private turnTripod(dx: number, dy: number) {
    const t = this.cam.tripod
    if (!t) return
    const aim = t.aim.clone().sub(t.point.position)
    const far = aim.length()
    const k = THREE.MathUtils.degToRad(this.camera.fov) / Math.max(1, this.canvas.clientHeight)
    const s = new THREE.Spherical().setFromVector3(aim)
    s.theta += dx * k
    s.phi = THREE.MathUtils.clamp(s.phi - dy * k, 0.05, Math.PI - 0.05)
    this.lookFrom(t, aim.setFromSpherical(s), far, this.camera.fov, [0, 0])
    t.want = { target: t.aim.clone(), fov: t.want.fov, placed: false }
  }
  // The wheel or a pinch: the lens the player ends with is the one a resized window keeps.
  private zoomTripod(factor: number) {
    const t = this.cam.tripod
    if (!t) return
    const aim = t.aim.clone().sub(t.point.position)
    this.lookFrom(t, aim, aim.length(), THREE.MathUtils.clamp(this.camera.fov * factor, minFov(t.point, aim), 110), [0, 0])
    t.want = { target: t.aim.clone(), fov: this.camera.fov, placed: false }
  }
  // The view the camera was asked for, fitted to the paintings again: the window or a docked panel changed its shape.
  // A move in progress ends at the new fit.
  private refit() {
    const t = this.cam.tripod
    if (!t) return
    const p = t.point.position
    const aim = V().subVectors(t.want.target, p)
    const tr = this.cam.transition
    const at: Spot = t.want.placed ? this.spot() : [0, 0]
    if (!tr) return this.lookFrom(t, aim, aim.length(), t.want.fov, at)
    const fit = fitView(t.point, aim, t.want.fov, this.camera.aspect, at)
    tr.to.target.copy(p).addScaledVector(fit.dir, aim.length())
    tr.to.fov = fit.fov
  }
  private lookFrom(t: { point: TripodPoint; aim: THREE.Vector3 }, aim: THREE.Vector3, far: number, fov: number, at: Spot) {
    const fit = fitView(t.point, aim, fov, this.camera.aspect, at)
    t.aim.copy(t.point.position).addScaledVector(fit.dir, far)
    this.camera.fov = fit.fov
    this.camera.updateProjectionMatrix()
  }

  // ── Cast ──
  // A place on the set: a cast member, a mark, or a point [x, z].
  point(ref: string | [number, number]): { x: number; z: number } {
    if (Array.isArray(ref)) return { x: ref[0], z: ref[1] }
    const c = this.cast.find((m) => m.id === ref)
    if (c) return { x: c.x, z: c.z }
    const m = this.set.marks[ref]
    if (m) return this.wasAshore(m.at[0], m.at[1]) ? { x: m.at[0] + this.shared.bank.value.x, z: m.at[1] + this.shared.bank.value.y } : { x: m.at[0], z: m.at[1] }
    throw new Error(`unknown cast member or mark "${ref}"`)
  }
  private member(id: string) {
    const c = this.cast.find((m) => m.id === id)
    if (!c) throw new Error(`unknown cast member "${id}"`)
    return c
  }
  private stepTo(c: CastMember, x: number, z: number, y?: number) {
    if (y !== undefined) c.y = y
    else if (c.figure && this.floor) c.y = this.floor.follow(c.x, c.z, c.afloat ? 0 : (c.y ?? 0), x, z)
    c.x = x
    c.z = z
    // The rules have whoever is in the water at the level of the ground beside it. They are seen in the water.
    const level = c.figure && (c.y ?? 0) < 0.05 ? this.deepAt(x, z, c.y ?? 0, c.afloat ? 0 : 0.3) : undefined
    c.afloat = level !== undefined
    if (level !== undefined) c.y = level - SUNK * c.height
  }

  // ── A boat adrift (bank.ts) ──
  /** What is ashore: scenery added to the set goes in here, so it goes by with the bank. The scene itself where there is no boat. */
  get shore(): THREE.Object3D {
    return this.bank?.group ?? this.scene
  }
  // Whether a point of the set as it was built is ashore.
  private wasAshore(x: number, z: number) {
    const hull = this.set.vessel?.outline
    if (!hull || !this.bank) return false
    let inside = false
    for (let i = 0, j = hull.length - 1; i < hull.length; j = i++) {
      const [[ax, az], [bx, bz]] = [hull[i], hull[j]]
      if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside
    }
    return !inside
  }
  /** Whether a point on the stage is off the set's boat. Never, in a set that has none. */
  isAshore(x: number, z: number) {
    return this.wasAshore(x, z)
  }
  /** Whether the bank is on its way past the set's boat. */
  get drifting() {
    return this.gliding !== null
  }
  /**
   * Takes the bank to `x`, `z` metres from where it was built, as the set's boat drifts: over some seconds, or at once.
   * `ride` names whoever goes with it. Resolves when it is there. The camera goes along when all it frames ride, or when its
   * shot was taken with `ashore`.
   */
  setDrift(to: { x: number; z: number }, { instant = false, ride = [] as readonly string[] } = {}): Promise<void> {
    this.finishDrift()
    if (!this.bank) return Promise.resolve()
    const from = { x: this.bank.at.x, z: this.bank.at.y }
    if (Math.hypot(to.x - from.x, to.z - from.z) < 1e-4) return Promise.resolve()
    // Whoever goes with it was on their feet and is now carried, so a walk of theirs is over.
    for (const id of ride) {
      const m = this.moves.get(id)
      if (!m) continue
      this.moves.delete(id)
      this.arrive(this.member(id), m)
      m.resolve()
    }
    return new Promise((done) => {
      this.gliding = { from, to: { ...to }, t: 0, ride: new Set(ride), done }
      if (instant || !this.motion) this.finishDrift()
    })
  }
  private finishDrift() {
    const g = this.gliding
    if (!g) return
    this.gliding = null
    this.carryBank(g.to, g.ride)
    this.shadowCache.invalidate(this.sun)
    g.done()
  }
  private carryBank(to: { x: number; z: number }, ride: ReadonlySet<string>) {
    const bank = this.bank!
    const [dx, dz] = [to.x - bank.at.x, to.z - bank.at.y]
    this.magic.carryAftermath(dx, dz, (x, z) => this.isAshore(x, z))
    bank.moveTo(to.x, to.z)
    this.drape.forget()
    this.shotsFor = null
    this.light(this.lastRoomSample.lights, this.lastRoomSample.lightScale)
    for (const c of this.cast) {
      if (!ride.has(c.id)) continue
      c.x += dx
      c.z += dz
    }
    const { framed, asked, followed, transition: tr } = this.cam
    for (const [id, was] of followed) if (ride.has(id)) [was.x, was.z] = [was.x + dx, was.z + dz]
    if (this.cam.driving || this.cam.tripod || !(asked?.ashore || (framed.size && [...framed].every((id) => ride.has(id))))) return
    const step = V(dx, 0, dz)
    this.camera.position.add(step)
    this.controls?.target.add(step)
    if (tr) for (const at of [tr.from.pos, tr.to.pos, tr.from.target, tr.to.target]) at.add(step)
  }
  private stepBank(dt: number) {
    const g = this.gliding
    if (!g) return
    g.t += dt
    if (g.t >= GLIDE) {
      this.finishDrift()
      // The bank has come to where the camera stood, or gone from behind what it looked at.
      const again = this.cam.asked
      if (again && this.controls && !this.cam.driving && !this.cam.tripod && !this.lensFree(this.camera.position)) this.shot(again.which, { ...again, portrait: this.cam.portrait })
      return
    }
    this.carryBank(glideAt(g.from, g.to, this.set.vessel!.down, g.t / GLIDE), g.ride)
    // The bank's shadow is drawn once and kept, so it is drawn again a few times a second while it moves.
    if ((this.sinceShade += dt) < 0.12) return
    this.sinceShade = 0
    this.shadowCache.invalidate(this.sun)
  }

  // Walk (or traverse via climb/vault/jump/drop/swim/crawl/fly) a cast member to a mark or point, facing the way they
  // go, stopping `stop` metres short (beside someone rather than on them), in the gait for `pace` and `speed`
  // (figures/gaits.ts). Resolves on arrival.
  // They turn as they set off, gather speed and pull up (traversal-motion.ts). A way of several legs names the point
  // after each as `next`, and is walked through without a stop, its corners rounded where there is room. The next leg has
  // to be asked for as soon as this one resolves. `delay` holds them where they stand for some seconds first, and `tempo`
  // is their share of the speed, for a party that sets off one behind another (`partyFollow`). With no `speed` they go
  // at the pace of the way they have to go (`travelPace`).
  moveCast(
    id: string,
    to: string | [number, number],
    {
      speed: asked,
      stop = 0,
      pace,
      y,
      traversal,
      next: onward,
      delay = 0,
      tempo = 1,
    }: {
      speed?: number
      stop?: number
      pace?: Pace
      y?: number
      traversal?: StageTraversalLeg
      next?: { to: string | [number, number]; y?: number; traversal?: StageTraversalLeg }
      delay?: number
      tempo?: number
    } = {}
  ) {
    const c = this.member(id)
    let p = this.point(to)
    if (stop > 0) {
      const d = Math.hypot(p.x - c.x, p.z - c.z)
      const k = Math.max(0, d - stop) / Math.max(d, 1e-6)
      p = { x: c.x + (p.x - c.x) * k, z: c.z + (p.z - c.z) * k }
    }
    // Asked to go elsewhere on the way, they turn off at the speed they have.
    const was = this.moves.get(id)
    const ended = this.between.get(id)
    const goesOn = ended && Math.hypot(ended.next.x - p.x, ended.next.z - p.z) < 0.02 ? ended : undefined
    const on = ended ?? (was && was.going > 0 ? { speed: was.going } : undefined)
    was?.resolve()
    this.moves.delete(id)
    this.between.delete(id)
    const { x: sx, y: sy = 0, z: sz } = goesOn?.from ?? c
    if (!this.motion) {
      c.ry = headingOf(c, p) ?? c.ry
      this.stepTo(c, p.x, p.z, y)
      this.halt(c)
      return Promise.resolve()
    }
    const next = onward && this.point(onward.to)
    // Given no speed, they go at the pace of the way ahead of them: a walk for a few steps, brisk for more. A pace taken
    // up is kept to the end of the way. Whoever creeps stays slow, and so does whoever climbs, swims or crawls.
    const ahead = Math.hypot(p.x - sx, p.z - sz) + (next ? Math.hypot(next.x - p.x, next.z - p.z) : 0)
    const kept = goesOn && c.gait ? Math.min(BRISK_PACE, c.gait / tempo) : 0
    const travel = pace === "sneak" || this.isLow(id) ? 1.1 : Math.max(kept, travelPace(ahead))
    const speedOf = (leg?: StageTraversalLeg) => {
      const by = traversalSpeedMultiplier(leg)
      return Math.max(0.25, (asked ?? (by < 1 ? Math.min(travel, WALK_PACE) : travel)) * tempo * by)
    }
    const effSpeed = speedOf(traversal)
    const flat = (from: number, to?: number) => to === undefined || Math.abs(to - from) < 0.05
    // The end of the leg: the point itself, or a little short of it where the way bends on to the next.
    const corner = goesOn?.corner
    const from = corner ?? { x: sx, z: sz }
    const into = headingOf(from, p)
    const out = next ? headingOf(p, next) : null
    let bend = 0
    if (next && !traversal && !onward?.traversal && flat(sy, y) && flat(y ?? sy, onward?.y)) {
      const room = Math.min(BODY, footprintGap(this.footprints, p.x, p.z))
      bend = bendAt(from, p, next, (at) => footprintGap(this.footprints, at.x, at.z) >= room - 1e-6)
    }
    const end = bend && into !== null ? { x: p.x - Math.sin(into) * bend, z: p.z - Math.cos(into) * bend } : p
    const way = legPath({ x: sx, z: sz }, end, corner)
    const totalDist = Math.hypot(way.length, y !== undefined ? y - sy : 0)
    // A leap goes at its own speed from the ground to the ground.
    const leaps = isLeap(traversal)
    const veer = (from: number | null, to: number | null) => (from === null || to === null ? 1 : cornerSpeed(wrapAngle(to - from)))
    const enter = leaps ? effSpeed : on && delay <= 0 ? on.speed * (corner ? 1 : veer(c.ry, into)) : 0
    const leave = leaps ? effSpeed : next && out !== null ? Math.min(effSpeed, speedOf(onward?.traversal)) * veer(into, out) : 0
    // Over a sill or a rail the figure's own clip sets the time, where it has one (figures/crossings.ts).
    const crossing = this.crossing(c, { x: sx, z: sz }, p, { sy, ey: y ?? sy, top: traversal?.peakY, far: way.length, method: traversal?.animation ?? traversal?.method })
    const passage = crossing ? undefined : this.passage(c, { x: sx, y: sy, z: sz }, { ...p, y: y ?? (leaps && c.figure ? this.landingHeight(p, sy) : undefined) }, traversal, !!on && on.speed > 0.5)
    const plan = passage ? evenPlan(totalDist, passage.seconds) : crossing ? evenPlan(totalDist, crossing.own.seconds, leave) : stridePlan(totalDist, effSpeed, enter, leave)
    // Someone standing turns before their first step.
    const hold = on || into === null ? 0 : turnHold(wrapAngle(into - (this.models.yaw(id) ?? c.ry)))
    const move = {
      sx,
      sy,
      sz,
      tx: p.x,
      // One who leaps comes down on the floor that is there, a deck or a cabin's, not on the level they left.
      ty: y ?? (leaps && c.figure ? this.landingHeight(p, sy) : undefined),
      tz: p.z,
      way,
      plan,
      passage,
      crossing: crossing && { ...crossing, x: (sx + p.x) / 2, z: (sz + p.z) / 2, ux: (p.x - sx) / way.length, uz: (p.z - sz) / way.length },
      t: goesOn?.over ?? 0,
      wait: delay + hold,
      delay,
      speed: effSpeed,
      going: enter,
      pace,
      // Someone hidden who goes no faster than a walk, and stays hidden, creeps.
      creeps: this.isLow(id) && (asked ?? travel) < 1.5,
      traversal,
      next: next && out !== null ? next : undefined,
      bend,
      face: ended?.face,
    }
    // No card is seen to walk (see PEOPLE_STILL).
    if (this.still(id)) {
      return new Promise<void>((resolve) => {
        this.moves.set(id, { ...move, resolve, unseen: true })
        this.putUnseen(id)
      })
    }
    if (!this.cam.planted && !this.cam.followed.has(id) && (this.cam.framed.has(id) || this.inView(c))) this.cam.followed.set(id, { x: c.x, z: c.z })
    if (this.cameOn.delete(id)) this.body(id, "enter", effSpeed)
    if (delay > 0) this.halt(c)
    // Frames stop while the window is hidden or covered. The walk still arrives on time, so nothing awaiting it stalls.
    const due = (move.wait + plan.seconds) * 1000 + 1000
    return new Promise<void>((resolve) => {
      let timer: ReturnType<typeof setTimeout>
      const late = () => {
        const m = this.moves.get(id)
        if (!m) return
        // A scene played slowly is not late.
        if (this.playRate < 1) return void (timer = setTimeout(late, due))
        this.moves.delete(id)
        this.arrive(c, m)
        m.resolve()
      }
      timer = setTimeout(late, due)
      this.moves.set(id, {
        ...move,
        resolve: () => {
          clearTimeout(timer)
          resolve()
        },
      })
    })
  }
  private crossing(c: CastMember, from: { x: number; z: number }, to: { x: number; z: number }, leg: CrossedLeg) {
    if (!c.figure || (leg.method !== "climb" && leg.method !== "vault")) return undefined
    const solid = (x: number, y: number, z: number) => solidAt(this.sight, x, y, z)
    const floor = Math.max(leg.sy, leg.ey)
    const top = leg.top ?? topBetween((x, z) => this.floor?.sample(x, z, floor + c.height, 0, c.height)?.y, from, to, floor)
    if (top === undefined) return undefined
    const best = crossingOf({ ...leg, top, open: openBeside(solid, from, to, top) }, c.height, this.models.guards(c.id))
    // One with no vault of their own climbs.
    const clip = best === "Vault" && !this.models.crossingShape(c.id, best) ? "Climb Over" : best
    const own = clip && this.models.crossingShape(c.id, clip)
    return clip && own ? { clip, own, sy: leg.sy, ey: leg.ey, top } : undefined
  }
  private deepAt(x: number, z: number, y = 0, clear = 0) {
    return this.floor && this.water?.deep(x, z, y, this.floor, clear)
  }
  // The way past what is there by a figure's own moves: a leap, a swim, a crawl, a climb up or down (figures/travel.ts).
  // Nothing for one without them, or for a way they have no part in.
  private passage(c: CastMember, a: { x: number; y: number; z: number }, to: { x: number; y?: number; z: number }, traversal: StageTraversalLeg | undefined, running: boolean): Passage | undefined {
    const mode = traversal?.animation ?? traversal?.method
    const floor = this.floor
    if (!c.figure || !floor || !mode || this.standees.down.has(c.id)) return undefined
    const own = this.models.crossingShape(c.id, "Climb Up")
    if (!own) return undefined
    const size = c.height / 1.8
    const wet = (x: number, z: number) => this.deepAt(x, z)
    const b = { x: to.x, y: to.y ?? floor.follow(a.x, a.z, a.y, to.x, to.z), z: to.z }
    if (mode === "jump" || mode === "drop") {
      const level = b.y < 0.05 ? wet(b.x, b.z) : undefined
      const end = level === undefined ? b : { ...b, y: level - SUNK * c.height }
      return leap(a, end, { peak: traversal?.peakY, running, falls: mode === "drop", splash: level !== undefined })
    }
    if (mode === "swim") {
      const ground = (x: number, z: number, from: number) => floor.sample(x, z, from, 0.5, 3)?.y ?? from
      return swim({ ...a, y: c.afloat ? 0 : a.y }, b, { wet, ground }, { height: c.height, own }) ?? undefined
    }
    const steep = Math.abs(b.y - a.y) > Math.max(0.6, 0.35 * c.height)
    if ((mode === "crawl" || mode === "squeeze") && !steep) {
      const far = Math.hypot(b.x - a.x, b.z - a.z)
      const heights = Array.from({ length: Math.ceil(far / 0.15) + 1 }, (_, i, all = Math.ceil(far / 0.15) || 1) => floor.follow(a.x, a.z, a.y, a.x + ((b.x - a.x) * i) / all, a.z + ((b.z - a.z) * i) / all))
      return crawl(a, b, size, (share) => {
        const at = share * (heights.length - 1)
        return THREE.MathUtils.lerp(heights[Math.floor(at)], heights[Math.ceil(at)], at % 1)
      })
    }
    if (!steep || (mode !== "climb" && mode !== "crawl" && mode !== "squeeze")) return undefined
    // The top begins where there is floor at its level, on the way from the foot of it.
    const [low, high] = b.y > a.y ? [a, b] : [b, a]
    const far = Math.hypot(high.x - low.x, high.z - low.z)
    const at = (share: number) => ({ x: low.x + (high.x - low.x) * share, z: low.z + (high.z - low.z) * share })
    const steps = Math.max(1, Math.ceil(far / 0.05))
    let edge = at(Math.min(0.5, 0.4 / Math.max(far, 0.01)))
    for (let i = 0; i <= steps; i++) {
      const p = at(i / steps)
      if (!floor.sample(p.x, p.z, high.y, 0.15, 0.3)) continue
      edge = p
      break
    }
    // A rope is climbed as one. Everything else has something for the feet.
    const near = (p: { x: number; z: number }, q: { x: number; z: number }) => Math.hypot(p.x - q.x, p.z - q.z) < 0.7
    const rope = this.set.traversal?.links?.some((l) => l.kind === "rope" && ((near(l.from, low) && near(l.to, high)) || (near(l.from, high) && near(l.to, low))))
    return ascent(a, b, { edge, own, pace: rope ? "rope" : "ladder", size })
  }
  // Every walk in progress arrives at once (skipping a beat sequence), and so does a bank going by.
  finishMoves() {
    this.finishDrift()
    const moves = [...this.moves]
    this.moves.clear()
    for (const [id, m] of moves) {
      this.arrive(this.member(id), m)
      m.resolve()
    }
  }
  // Puts someone at the end of their leg, facing the way they went or what they were told to face there.
  private arrive(c: CastMember, m: { tx: number; ty?: number; tz: number; way: LegPath; face?: string | [number, number] | number }) {
    this.between.delete(c.id)
    c.ry = m.way.at(m.way.length).heading ?? c.ry
    this.stepTo(c, m.tx, m.tz, m.ty)
    this.halt(c)
    if (m.face !== undefined) this.faceCast(c.id, m.face)
  }
  private halt(c: CastMember) {
    c.walking = false
    c.lowMove = false
    c.crossing = undefined
    if (c.pace !== "sneak") c.pace = undefined
    c.going = undefined
    c.tread = undefined
  }
  // Turn a cast member toward another, a mark, a point, or to a heading in degrees. Someone walking turns there once
  // they arrive.
  faceCast(id: string, to: string | [number, number] | number) {
    const c = this.member(id)
    const m = this.moves.get(id)
    if (m && !m.unseen) {
      m.face = to
      return
    }
    if (typeof to === "number") c.ry = THREE.MathUtils.degToRad(to)
    else {
      const p = this.point(to)
      if (Math.hypot(p.x - c.x, p.z - c.z) > 1e-4) c.ry = Math.atan2(p.x - c.x, p.z - c.z)
    }
  }
  // Aim a figure's procedural head/neck/chest gaze at another cast member, a mark, a point, or null to relax to neutral.
  lookCast(id: string, to: string | [number, number] | [number, number, number] | null) {
    const c = this.member(id)
    if (to === null) {
      this.models.setGaze(id, null)
      return
    }
    if (typeof to === "string" && this.cast.some((m) => m.id === to)) {
      this.models.setGaze(id, to === id ? null : { castId: to })
      return
    }
    if (Array.isArray(to) && to.length === 3) {
      this.models.setGaze(id, { x: to[0], y: to[1], z: to[2] })
      return
    }
    const p = this.point(to as string | [number, number])
    this.models.setGaze(id, { x: p.x, y: (c.y ?? 0) + c.height * 0.9, z: p.z })
  }
  // Whether two cast members occupy the same enclosing room (or both stand outdoors).
  sameRoom(a: string, b: string) {
    if (!this.set.rooms?.length) return true
    const ca = this.member(a)
    const cb = this.member(b)
    return roomContaining(this.set.rooms, [ca]) === roomContaining(this.set.rooms, [cb])
  }
  // Replace the ongoing effects on a figure. They survive shot changes and clearEffects().
  setConditions(id: string, conditions: readonly FigureCondition[]) {
    this.models.setConditions(id, conditions)
  }
  // Take a cast member off the stage (hidden, still placed) or bring them back.
  setOnStage(id: string, on: boolean) {
    this.member(id)
    if (on && this.standees.offstage.delete(id)) this.cameOn.add(id)
    else if (!on) this.standees.offstage.add(id)
  }
  isOnStage(id: string) {
    return !this.standees.offstage.has(id)
  }
  // Lay a cast member on the ground where they stand (a fall), or stand them up again.
  // They fall onto their back, away from the way they face. `lands` (a mark or point) turns them so the head comes
  // down there. `instant` skips the fall, for someone already down when the scene is shown.
  setDown(id: string, down: boolean, instant = false, lands?: string | [number, number]) {
    const c = this.member(id)
    if (down && lands !== undefined && !this.standees.down.has(id)) {
      const p = this.point(lands)
      c.ry = Math.atan2(c.x - p.x, c.z - p.z)
    }
    const falls = down && !instant && this.motion && !this.standees.down.has(id)
    const finish = falls && isFinish(this.blow) ? this.blow : undefined
    if (finish) void this.effects.killingBlow(this.chest(id), finish)
    // Nobody is seen to fall: they are down when the picture comes back. A 3D figure has a fall of its own, and is seen.
    if (PEOPLE_STILL && this.motion && !instant && down !== this.standees.down.has(id) && !this.models.active(id))
      return void this.curtain.dip().then((ok) => ok && this.standees.lay(id, down, true))
    if (!down || instant) this.models.holds.release(id)
    if (finish) this.models.holds.finish(id, finish)
    const wait = finish ? FINISH_HOLD[finish] : 0
    // Heard as the body goes, once the element lets it.
    if (falls && wait) void this.effectTimers.wait(wait).then((ok) => ok && this.isDown(id) && this.body(id, "fall"))
    else if (falls) this.body(id, "fall")
    this.standees.lay(id, down, instant)
    if (instant) this.models.settle(id)
  }
  isDown(id: string) {
    return this.standees.down.has(id)
  }
  // Mark whose turn it is with a ring on the ground about them, or no one.
  setTurn(id: string | null) {
    this.standees.turn = id
  }
  // Keep a cast member low, as someone hidden is: a figure sinks into a crouch once it has stopped walking and stays
  // there, and a card, which has no knees, shows see-through. Standing again undoes it. `instant` skips the sinking, for
  // someone already hidden when the scene is shown.
  setLow(id: string, low: boolean, instant = false) {
    this.member(id)
    // The sinking is heard as it happens: at once for someone standing still, and at the end of a walk to cover.
    if (low && !instant && this.motion && !this.standees.low.has(id) && this.models.active(id)) {
      if (this.moves.has(id)) this.sinking.add(id)
      else this.body(id, "crouch")
    }
    if (!low) this.sinking.delete(id)
    if (low) this.standees.low.add(id)
    else this.standees.low.delete(id)
    if (instant) {
      this.standees.settleLow(id)
      this.models.settleLow(id)
    }
  }
  isLow(id: string) {
    return this.standees.low.has(id)
  }
  // Whether a cast member is put where they go unseen rather than walked there: a card is (PEOPLE_STILL), a figure is not.
  private still(id: string) {
    return PEOPLE_STILL && !this.models.active(id)
  }
  // Place a cast member instantly (setting up a beat sequence).
  placeCast(id: string, at: string | [number, number], facing?: string | [number, number] | number, y?: number) {
    const c = this.member(id)
    const p = this.point(at)
    this.moves.get(id)?.resolve()
    this.moves.delete(id)
    this.between.delete(id)
    this.stepTo(c, p.x, p.z, y)
    this.halt(c)
    this.cameOn.delete(id)
    this.sinking.delete(id)
    if (facing !== undefined) this.faceCast(id, facing)
  }
  // Puts a cast member where their move was taking them, once the picture has dipped. A move that was replaced or
  // finished meanwhile is left alone.
  private putUnseen(id: string) {
    const m = this.moves.get(id)
    if (!m) return
    m.unseen = true
    const c = this.member(id)
    this.halt(c)
    void this.curtain.dip().then((ok) => {
      if (!ok || this.moves.get(id) !== m) return
      this.moves.delete(id)
      this.arrive(c, m)
      m.resolve()
    })
  }
  // Whether a cast member stands within the picture.
  private inView(c: CastMember) {
    const p = V(c.x, (c.y ?? 0) + c.height * 0.5, c.z).project(this.camera)
    return p.z < 1 && Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1
  }
  // The camera keeps up with whoever it follows: it moves with them, or on a painted set, where it cannot leave its
  // point, it turns after them. With two on screen and one walking, it goes half the way, to keep both.
  private follow() {
    if (!this.cam.followed.size) return
    let dx = 0
    let dz = 0
    for (const [id, was] of this.cam.followed) {
      const c = this.member(id)
      dx += c.x - was.x
      dz += c.z - was.z
      was.x = c.x
      was.z = c.z
      if (!this.moves.has(id) && !this.between.has(id)) this.cam.followed.delete(id)
    }
    const n = Math.max(1, this.cam.framed.size)
    dx /= n
    dz /= n
    const tr = this.cam.transition
    if (Math.abs(dx) + Math.abs(dz) >= 1e-6 && !this.curtain.cutting) {
      const d = V(dx, 0, dz)
      const tripod = this.cam.tripod
      if (tripod) {
        tripod.want.target.add(d)
        if (tr) tr.from.target.add(d)
        this.refit()
        return
      }
      // Where going along would walk the camera into a trunk or a wall, it stays and turns after them instead.
      const next = (tr ? tr.to.pos : this.camera.position).clone().add(d)
      const along = this.lensFree(next)
      if (along) this.camera.position.add(d)
      this.controls?.target.add(d)
      if (tr) {
        if (along) {
          tr.from.pos.add(d)
          tr.to.pos.add(d)
        }
        tr.from.target.add(d)
        tr.to.target.add(d)
      }
    }
    // The last of them has stopped. The view was framed on where they stood when it was taken: if it hides them where
    // they stand now, it is taken again with all director modifiers preserved.
    if (this.cam.followed.size || this.cam.tripod || this.curtain.cutting || this.cam.driving || !this.cam.asked || !this.controls) return
    if (!this.hides(tr ? tr.to.pos : this.camera.position, tr ? tr.to.target : this.controls.target)) return
    const { which, follow, duration, ease, move, take, planted, ashore } = this.cam.asked
    this.shot(which, { follow, duration, ease, move, take, planted, ashore, portrait: this.cam.portrait })
  }
  // Share of standing height a figure currently holds: kneeling replaces crouch in models.ts and keeps the torso upright.
  private stanceScale(id: string) {
    return this.models.kneeling(id) ? KNEEL_LOW : this.isLow(id) ? LOW : 1
  }
  // A cast member as the sight test sees them: where they stand and how much of them there is to hide.
  private seenAs = (m: CastMember) => ({ x: m.x, z: m.z, y: m.y, height: m.height * this.stanceScale(m.id), down: this.isDown(m.id), points: bodyPoints(m) })
  // A shot on one person, brought down with them when they crouch or kneel. Every shot on someone is sized for them standing, so
  // a close-up of Thalbern hidden behind cover looked level over the top of his head, at where his face would be.
  private crouched(s: StagingShot): StagingShot {
    if (!("subject" in s)) return s
    const k = this.stanceScale(s.subject)
    if (k === 1) return s
    return { ...s, height: s.height * k, lookHeight: s.lookHeight * k }
  }
  // Whether a lens sees a figure of a height at each spot with nothing solid in the way, as a shot that sees someone
  // walk from one place to another must: the director tries it on a prowl's camera before it takes it.
  sees(lens: { position: readonly [number, number, number]; target: readonly [number, number, number]; fov: number }, height: number, spots: readonly { x: number; z: number }[]) {
    const room = roomContaining(this.set.rooms, spots)
    if (room && !inRoom(lens.position, room)) return false
    const at = { ...lens, fov: this.lens(lens.fov), aspect: this.camera.aspect }
    const v = viewCost(this.sight, at, spots.map((p) => ({ x: p.x, z: p.z, height })))
    return roomAt(this.sight, ...lens.position, 0.4) && v.hidden <= 0.15 && v.cover <= 0.25
  }
  // Whether a view from a point hides those the current shot is on, by more than a shoulder.
  private hides(from: THREE.Vector3, target: THREE.Vector3) {
    const figures = this.cast.filter((m) => this.cam.framed.has(m.id) && this.isOnStage(m.id))
    if (!figures.length) return false
    const lens = { position: [from.x, from.y, from.z] as const, target: [target.x, target.y, target.z] as const, fov: this.cam.activeFov ? this.lens(this.cam.activeFov) : this.camera.fov, aspect: this.camera.aspect }
    const v = viewCost(this.sight, lens, figures.map(this.seenAs))
    return v.hidden > 0.2 || v.out > 0.3 || v.cover > 0.3 || this.behindBody(from)
  }
  // A slow move round what the camera looks at, level, at the shot's pace. A painted set cannot: its camera stands on
  // a painted point. During a shot's ease in, the point it eases to moves round as well.
  private circle(dt: number) {
    if (!this.cam.circling || this.cam.tripod || !this.controls) {
      this.cam.clearPanning()
      return
    }
    this.cam.setPanning()
    // A sweep slows over its last second or so and stops.
    const rate = Math.abs(this.cam.circling)
    const way = Math.sign(this.cam.circling)
    const ease = THREE.MathUtils.clamp(this.cam.sweepLeft / (rate * 1.2), 0.08, 1)
    const step = Math.min(this.cam.sweepLeft, rate * ease * dt)
    this.cam.sweepLeft -= step
    if (this.cam.sweepLeft <= 1e-4) {
      this.cam.circling = 0
      this.cam.clearPanning()
    }
    const a = way * step
    const turn = (pos: THREE.Vector3, about: THREE.Vector3) => {
      const next = pos.clone().sub(about).applyAxisAngle(V(0, 1, 0), a).add(about)
      // The move ends short of a trunk or a wall, and short of putting one between the lens and its subjects.
      if (!this.lensFree(next) || (this.hides(next, about) && !this.hides(pos, about))) {
        this.cam.circling = 0
        this.cam.clearPanning()
      } else pos.copy(next)
    }
    const tr = this.cam.transition
    if (tr) return void turn(tr.to.pos, tr.to.target)
    turn(this.camera.position, this.controls.target)
  }
  private stepMoves(dt: number) {
    // Nobody asked for the leg they were ready to go on to, so they stop where they are.
    for (const [id, on] of this.between) {
      const c = this.member(id)
      this.between.delete(id)
      this.halt(c)
      if (on.face !== undefined) this.faceCast(id, on.face)
      if (this.sinking.delete(id) && this.standees.low.has(id)) this.body(id, "crouch")
    }
    for (const [id, m] of this.moves) {
      if (m.unseen) continue
      const c = this.member(id)
      if (this.still(id)) {
        this.putUnseen(id)
        continue
      }
      m.t += dt
      if (m.t < m.delay) continue
      const over = m.t - m.wait - m.plan.seconds
      if (over >= 0 && !m.next) {
        this.moves.delete(id)
        this.arrive(c, m)
        m.resolve()
        if (this.sinking.delete(id) && this.standees.low.has(id)) this.body(id, "crouch")
        continue
      }
      if (m.passage) {
        this.stepPassage(c, m.passage.at(THREE.MathUtils.clamp(m.t - m.wait, 0, m.passage.seconds)), dt, m.t < m.wait)
        if (over >= 0 && m.next) {
          this.moves.delete(id)
          const from = { x: m.tx, y: m.ty ?? c.y ?? 0, z: m.tz }
          this.stepTo(c, m.tx, m.tz, m.ty)
          this.between.set(id, { from, speed: 0, over, next: m.next, face: m.face })
          m.resolve()
        }
        continue
      }
      const { dist, speed } = m.plan.at(m.t - m.wait)
      const going = m.t < m.wait ? 0 : speed
      const t = over >= 0 || m.plan.dist < 1e-4 ? 1 : dist / m.plan.dist
      const { x: nx, z: nz } = m.way.at(t * m.way.length)
      let ny: number | undefined
      if (m.traversal || m.ty !== undefined) {
        const endY = m.ty ?? (c.figure && this.floor ? this.floor.follow(m.sx, m.sz, m.sy, m.tx, m.tz) : m.sy)
        // One with a clip for it is carried over by the clip, and where they are goes straight from side to side.
        ny = m.crossing ? THREE.MathUtils.lerp(m.sy, endY, t) : traversalElevation({ sy: m.sy, ey: endY, t, height: c.height, traversal: m.traversal })
      }
      this.stepTo(c, nx, nz, ny)
      // They look a little way into a bend before they are in it.
      const heading = m.way.at(t * m.way.length + going * 0.12).heading
      if (heading !== null) c.ry = turnToward(c.ry, heading, dt)
      m.going = going
      c.walking = true
      c.lowMove = isLowTraversal(m.traversal)
      const sill = m.t >= m.wait ? m.crossing : undefined
      const since = Math.min(m.t - m.wait, m.plan.seconds)
      const held = sill && crossingAt(sill.clip, since / sill.own.seconds, sill, sill.own)
      c.crossing = sill && held && { clip: sill.clip, t: since, x: sill.x + sill.ux * held.ahead, y: held.y, z: sill.z + sill.uz * held.ahead }
      c.gait = m.speed
      c.going = going
      c.pace = m.pace ?? (m.creeps && this.isLow(id) ? "sneak" : undefined)
      c.tread = this.models.tread(id, m.speed, going, c.pace)
      // A footfall each time a foot of the figure's walk comes down, the first half a step in. One with no walk of
      // its own steps as someone of its height would: further for the tall and for the quick.
      if (!m.crossing && !isAirborneOrSwimTraversal(m.traversal)) {
        const every = this.models.stepSeconds(id, m.speed, c.pace, going) ?? (c.height * (0.16 + 0.18 * Math.min(m.speed, 3))) / m.speed
        const trod = (this.trod.get(id) ?? 0.5) + (going > 0.05 ? dt / every : 0)
        this.trod.set(id, trod % 1)
        if (trod >= 1 && this.isOnStage(id)) this.body(id, "step", m.speed)
      }
      if (over >= 0 && m.next) {
        this.moves.delete(id)
        const from = { x: c.x, y: c.y ?? 0, z: c.z }
        const corner = m.bend ? { x: m.tx, z: m.tz } : undefined
        this.between.set(id, { from, speed: m.plan.leave, over, next: m.next, corner, face: m.face })
        // The rest of the frame is walked on the way to the next point, so they do not wait a moment at the join.
        const ahead = legPath(from, m.next, corner).at(m.plan.leave * over)
        this.stepTo(c, ahead.x, ahead.z, m.ty === undefined ? undefined : from.y)
        m.resolve()
      }
    }
  }
  // One moment of a way past something by a figure's own moves. Its height is the passage's own, in the air or the water.
  private stepPassage(c: CastMember, at: Moment, dt: number, waits: boolean) {
    Object.assign(c, { x: at.x, y: at.y, z: at.z, afloat: at.pace === "swim", walking: true, lowMove: false, pace: at.pace })
    if (at.heading !== null) c.ry = turnToward(c.ry, at.heading, dt)
    const going = waits ? 0 : Math.abs(at.going)
    c.gait = going || 1
    c.going = waits ? 0 : at.going
    // A crawl or a climb is the pose itself, held while they are still. On foot they stand.
    c.tread = at.pace ? 1 : this.models.tread(c.id, c.gait, going)
    c.crossing = waits ? undefined : at.clip
    if (at.aloft || at.clip || at.pace || going <= 0.05) return
    const every = this.models.stepSeconds(c.id, c.gait, undefined, going) ?? 0.5
    const trod = (this.trod.get(c.id) ?? 0.5) + dt / every
    this.trod.set(c.id, trod % 1)
    if (trod >= 1 && this.isOnStage(c.id)) this.body(c.id, "step", going)
  }
  // A hit flash can also be a heal or a ward. Only the rules know who lost health.
  react(id: string, act: "struck" | "retreat") {
    if (this.isOnStage(id) && !this.isDown(id)) this.body(id, act)
  }
  // Tells the listeners what a cast member's body does (effects.ts `BodyEvent`).
  private body(id: string, act: BodyAct, pace = 0) {
    if (!this.effectListeners.size) return
    const c = this.member(id)
    const at = this.scratchA.set(c.x, (c.y ?? 0) + c.height / 2, c.z)
    const near = this.camera.position.distanceTo(at)
    const pan = stereoPan(this.camera, at)
    if (c.voice && act !== "idle") this.nextBreath = 14 + Math.random() * 12
    const surface = this.floor.at(c.x, c.z, c.y ?? 0)
    for (const l of this.effectListeners) l({ type: "body", act, id, height: c.height, pace, near, pan, voice: c.voice, surface })
  }

  // UI laid over part of the canvas (a docked panel): shots compose in the uncovered area, and the scene continues
  // under the panel. Implemented as a camera view offset, so framing, picking and projection all agree.
  setInsets(insets: { right?: number; top?: number; bottom?: number }) {
    this.insets = { right: Math.max(0, insets.right ?? 0), top: Math.max(0, insets.top ?? 0), bottom: Math.max(0, insets.bottom ?? 0) }
    this.resize()
  }
  // A camera the player drags into a wall or a house is drawn back toward what it looks at until it stands clear, as a
  // game camera keeps out of the scenery. Shots are framed by their authors and left alone.
  // While the player drives the camera it never ends up inside anything solid, and it stays on the near side of a
  // building, wall or tower between it and what it looks at, as a third-person camera's arm does: dragged behind a
  // tower, it stops in front of the tower instead of showing it. Stalls and tables are low, so the arm passes over them.
  private walls: Footprint[] | null = null
  private collide() {
    if (!this.cam.driving || !this.controls || !this.solids.length) return
    const p = this.camera.position
    const t = this.controls.target
    // The last point outside, between one known to be outside (lo) and one inside (hi).
    const pull = (inside: (v: THREE.Vector3) => boolean, from: number, to: number) => {
      const q = V()
      let lo = from
      let hi = to
      for (let i = 0; i < 10; i++) {
        const m = (lo + hi) / 2
        if (inside(q.lerpVectors(t, p, m))) hi = m
        else lo = m
      }
      return lo
    }
    // Over a room whose roof comes away, the arm passes over the tops of its walls.
    const lid = this.roofCutaway?.lid(t) ?? Infinity
    const block = (all: Footprint[]) => {
      const over = p.y > lid ? all.filter((f) => this.roofCutaway?.lid(f) === undefined) : all
      return (v: THREE.Vector3) => onFootprint(v.y > lid ? over : all, v.x, v.z, v.y)
    }
    const solid = block(this.solids)
    if (solid(t)) return
    if (solid(p)) p.lerpVectors(t, p.clone(), pull(solid, 0, 1))
    this.walls ??= this.solids.filter((f) => (f.kind === "circle" ? f.r >= 1.2 : f.hw * f.hd >= 7.5))
    const wall = block(this.walls)
    const len = p.distanceTo(t)
    const steps = Math.max(1, Math.ceil(len / 0.3))
    const q = V()
    for (let i = 1; i <= steps; i++) {
      if (!wall(q.lerpVectors(t, p, i / steps))) continue
      const lo = pull(wall, (i - 1) / steps, i / steps)
      // A hand's width short of the wall, so the near plane does not cut into it.
      p.lerpVectors(t, p.clone(), Math.max(0, lo * len - 0.35) / len)
      return
    }
  }
  private constrain() {
    const { min, max } = this.set.camera
    const p = this.camera.position
    const before = p.clone()
    p.set(THREE.MathUtils.clamp(p.x, min[0], max[0]), THREE.MathUtils.clamp(p.y, min[1], max[1]), THREE.MathUtils.clamp(p.z, min[2], max[2]))
    if (this.controls && !before.equals(p)) this.controls.target.add(p.clone().sub(before))
  }

  // ── Quality ──
  setTier(name: TierName) {
    this.tier = name
    this.applyTier()
  }
  setFlags(f: Partial<Flags>) {
    this.flags = { ...this.flags, ...f }
    if (Object.keys(f).every(key => key === "dynamicResolution" || key === "dpr")) {
      this.resolution.reset()
      this.resizeBuffers()
      return
    }
    if (f.figures !== undefined) {
      void this.models.enable(f.figures, this.lifecycle.signal)
      if (!f.figures) void this.standees.load(this.lifecycle.signal)
    }
    this.applyTier()
  }
  private previousPost = false
  private syncBloom() {
    this.previousPost = this.shared.beforePost.value
    this.pipeline.setTierBloom(this.tier, this.flags.bloom)
  }
  private get dynamicResolution() {
    return !this.shared.beforeAA.value && (this.flags.dynamicResolution ?? (this.tier !== "mobile" && this.flags.dpr === undefined))
  }
  private syncAA() {
    const aa = this.flags.aa ?? TIERS[this.tier].aa
    this.pipeline.setAA(aa, this.shared.beforeAA.value)
    this.syncAlphaToCoverage(aa === "msaa")
    this.resolution.reset()
    this.fpsT = this.fpsN = this.fps = 0
  }
  private applyTier() {
    const t = TIERS[this.tier]
    const f = this.flags
    const p = this.pipeline
    p.paint.setHeight(t.paint)
    p.paint.depthPaint = f.paint === "depth"
    p.paint.strength = this.painted?.on ? 0 : Math.min(1, f.brush)
    p.paint.brush = Math.max(0.35, f.brush)
    this.syncBloom()
    this.focusShare = (f.dof ?? t.dof) ? (f.dofReach ?? 1) : 0
    p.focus.frame(this.focusShare, this.softens, 0)
    this.syncAA()
    const contacts = this.tier !== "mobile" && f.contactShadows !== false && this.sun.visible
    p.setAO(f.ao ?? t.ao, contacts ? this.sun : null)
    this.mirrorScale = f.mirror ?? t.mirror
    this.mirror?.setThrottle(this.tier === "balanced" || this.tier === "mobile" ? 2 : 1)
    this.crowd.setMode(f.crowd)
    this.crowd.setRadius(f.cardRadius ?? t.cardRadius)
    this.effects.setTier(this.tier)
    this.magic.setTier(this.tier)
    for (const layer of this.air) layer.budget(this.tier)
    this.litter?.setTier(this.tier)
    if (this.shared.ground) this.shared.ground.uGroundFine.value = this.tier === "mobile" ? 0 : 1
    p.vfxSoftDepth = this.tier !== "mobile"
    p.impact.reducedMotion = !this.motion || this.tier === "mobile"
    this.syncShadowLights(Math.min(t.shadow, this.shadowCap))
    this.shadowCache.setMode(f.shadowCache === false ? "off" : "dynamic")
    this.resize()
  }
  resize() {
    const w = Math.max(1, this.o.container.clientWidth)
    const h = Math.max(1, this.o.container.clientHeight)
    const vw = Math.max(1, w - this.insets.right)
    const vh = Math.max(1, h - this.insets.top - this.insets.bottom)
    // A painted set's lens is the whole canvas, and a docked panel moves the subject by turning the camera (see spot).
    const whole = !!this.painted?.on
    this.camera.aspect = whole ? w / h : vw / vh
    if (!whole && (vw !== w || vh !== h)) this.camera.setViewOffset(vw, vh, 0, -this.insets.top, w, h)
    else this.camera.clearViewOffset()
    if (this.cam.tripod) this.refit()
    else if (!this.cam.transition && this.cam.activeFov) this.camera.fov = this.lens(this.cam.activeFov)
    this.camera.updateProjectionMatrix()
    this.resizeBuffers(w, h)
  }
  // Resolution changes must never refit the lens or move the orbit target.
  private resizeBuffers(w = Math.max(1, this.o.container.clientWidth), h = Math.max(1, this.o.container.clientHeight)) {
    // The headset sizes its own picture.
    if (this.vr) return
    const cap = Math.min(window.devicePixelRatio || 1, this.flags.dpr || TIERS[this.tier].ratio)
    const ratio = cap * this.resolution.scale
    this.renderer.setDrawingBufferSize(w, h, ratio)
    this.pipeline.setSize(w, h, ratio)
    const buffer = this.renderer.getDrawingBufferSize(new THREE.Vector2())
    this.effects.setViewportHeight(buffer.y)
    this.mirror?.setScale(this.mirrorScale, buffer.x, buffer.y)
  }

  // ── Loop ──
  // Rendering stops while the tab is hidden, the canvas is off screen (a hidden overlay), or the host pauses.
  pause() {
    this.cameraKeys?.clear()
    this.lifecycle.setSuspended("paused", true)
    this.sync()
  }
  resume() {
    this.lifecycle.setSuspended("paused", false)
    this.sync()
  }
  // No frame is drawn until the stage has loaded and its shaders are compiled. A frame drawn on the way compiled them
  // itself, on the page's thread, while the stage was still loading behind the last picture.
  private sync() {
    // The headset asks for the frames while it is on.
    if (this.vr) return
    const run = this.lifecycle.shouldRun
    if (run && this.raf === 0) {
      this.resolution.settle()
      this.last = performance.now()
      this.raf = requestAnimationFrame(this.tick)
    } else if (!run && this.raf !== 0) {
      cancelAnimationFrame(this.raf)
      this.raf = 0
    }
  }
  /** How fast the scene plays, for a preview: 1 in the game, less to watch a move closely, 0 to hold it. */
  playRate = 1
  private tick = (now: number) => {
    if (!this.lifecycle.shouldRun) {
      this.raf = 0
      return
    }
    this.raf = requestAnimationFrame(this.tick)
    const raw = Math.max(0, (now - this.last) / 1000)
    this.last = now
    this.framePace.add(raw * 1000)
    if (this.dynamicResolution && this.resolution.sample(raw)) this.resizeBuffers()
    this.step(Math.min(raw, 0.05) * this.playRate, raw)
  }
  // Depth of field focuses on what the camera was asked to look at: a shot's subject, or the point the player orbits.
  // Measured along the lens, as the depth buffer is, and eased so a cut racks focus.
  private focusShare = 0
  // A close-up of someone speaking blurs what is behind them, even where the tier or the look leaves the blur off.
  // Mobile goes without, and a painted set has no depth behind its people to blur by.
  private get softens() {
    return this.cam.portrait && this.tier !== "mobile" && !this.painted?.on
  }
  private aimFocus(dt: number) {
    const f = this.pipeline.focus
    f.frame(this.focusShare, this.softens, this.motion ? dt : 0)
    if (!f.enabled) return
    const at = this.cam.tripod?.want.target ?? this.controls?.target
    if (!at) return
    const ahead = this.camera.getWorldDirection(this.scratchA)
    f.target = Math.max(this.camera.near * 2, ahead.dot(this.scratchB.subVectors(at, this.camera.position)))
    f.settle(this.motion ? dt : 0)
  }
  private step(dt: number, raw: number) {
    this.pipeline.paint.animateGrain = this.motion
    this.aimFocus(dt)
    this.fpsT += raw
    this.fpsN++
    if (this.fpsT > 1) {
      this.fps = Math.round(this.fpsN / this.fpsT)
      this.fpsT = this.fpsN = 0
    }
    if (this.motion) {
      this.stepMoves(dt)
      this.stepBank(dt)
      if (this.effectListeners.size && (this.nextBreath -= dt) <= 0) {
        this.nextBreath = 14 + Math.random() * 12
        const resting = this.cast.filter(c => c.voice && !this.moves.has(c.id) && this.isOnStage(c.id) && !this.isDown(c.id))
        if (resting.length) this.body(resting[Math.floor(Math.random() * resting.length)].id, "idle")
      }
      this.follow()
      this.circle(dt)
      this.keepLensClear(dt)
      // A line stands still. When the beats have moved it on, everyone is put in their new place unseen.
      if (!PEOPLE_STILL) for (const l of this.loops.values()) l.update(dt)
      else
        for (const l of this.loops.values()) {
          if (l.paused || !l.busy || this.closing.has(l)) continue
          this.closing.add(l)
          void this.curtain.dip().then((ok) => {
            this.closing.delete(l)
            if (ok) l.finish()
          })
        }
      this.shared.time.value += this.stop > 0 ? dt * HOLD.rate : dt
      this.crowd.update(dt, PEOPLE_STILL)
      for (const f of this.life) f(this.shared.time.value)
    }
    const tr = this.cam.transition
    if (tr) {
      const t = THREE.MathUtils.clamp((performance.now() - tr.start) / tr.duration, 0, 1)
      const e = eased(tr.ease, t)
      this.camera.position.lerpVectors(tr.from.pos, tr.to.pos, e)
      const target = this.scratchA.lerpVectors(tr.from.target, tr.to.target, e)
      if (this.controls) this.controls.target.copy(target)
      else this.camera.lookAt(target)
      this.cam.tripod?.aim.copy(target)
      this.camera.fov = THREE.MathUtils.lerp(tr.from.fov, tr.to.fov, e)
      this.camera.updateProjectionMatrix()
      if (t === 1) {
        this.cam.finishMoveToIdle()
      }
    }
    this.stepMove()
    const tripod = this.cam.tripod
    if (tripod) {
      this.cameraKeys?.stepTripod(
        {
          turn: (dx, dy) => this.turnTripod(dx, dy),
          zoom: (factor) => this.zoomTripod(factor),
          viewportHeight: () => this.canvas.clientHeight || 600,
        },
        dt
      )
      // The camera drifts in to its point, looking at what it was aimed at, and then holds still.
      const { point, aim, arrivedAt } = tripod
      const amp = this.set.painted?.drift ?? 0
      const left = this.motion && amp ? (1 - THREE.MathUtils.clamp((this.shared.time.value - arrivedAt) / DRIFT_SECONDS, 0, 1)) ** 3 : 0
      this.camera.position.copy(point.position).add(driftIn(this.scratchA.subVectors(aim, point.position), this.camera.fov, amp, left))
      this.camera.lookAt(aim)
      const zoom = (amp ? 1 + DRIFT_PUSH * (1 - left) : 1) * this.pushZoom()
      if (zoom !== this.camera.zoom) {
        this.camera.zoom = zoom
        this.camera.updateProjectionMatrix()
      }
    } else {
      if (this.controls && this.cameraKeys?.stepOrbit(this.camera, this.controls, dt) && !this.cam.driving) {
        this.takeCamera()
      }
      this.controls?.update()
      if (!this.cam.driving) this.constrain()
      else this.collide()
    }
    this.vr?.update(dt)
    const giveBack = this.vr?.borrow()
    this.undim()
    this.unstoryExposure()
    this.openRoof(dt)
    this.lightRoom(dt)
    this.waver()
    this.returnHealingLights()
    this.flames?.returnLights()
    this.effects.impactLights.returnLights()
    this.effects.staffLights.returnLights()
    this.updateStoryLighting(dt)
    this.dimmed(dt)
    this.hearPlace(dt)
    // While a blow is held, the figures and effects all but stop. The camera does not. After a Critical Hit's hold
    // they play slowed for a beat, easing back.
    let held = dt
    if (this.stop > 0) {
      this.stop -= dt
      held = dt * HOLD.rate
    } else if (this.slow > 0) {
      held = dt * THREE.MathUtils.lerp(1, SLOW.rate, THREE.MathUtils.smoothstep(this.slow, 0, SLOW.ease))
      this.slow -= dt
    }
    if (this.motion) {
      this.cameraTimers.tick(dt)
      this.effectTimers.tick(held)
      this.effects.update(held, this.storyLights)
    }
    this.magic.update(this.motion ? held : 0, this.camera)
    this.pipeline.impact.reducedMotion = !this.motion || this.tier === "mobile"
    this.scenery?.update(this.motion ? dt : 0)
    this.pipeline.impact.update(this.motion ? held : 0, this.camera)
    for (const laid of this.groundMarks.values()) updateGroundMarks(laid, this.motion ? this.shared.time.value : 0)
    this.drawShoved(held, dt, () => {
      this.standees.update(held, this.camera)
      this.rescue?.restore()
      this.models.update(held, this.motion, this.camera, dt)
    })
    this.mending?.(Math.min(raw, 0.25))
    this.burn(held)
    this.effects.staffLights.update(held, this.motion, this.staffFocus, this.storyLights)
    // A fade takes a third of a second, or none with motion off.
    const occludeTarget = this.cam.tripod?.aim ?? this.controls?.target ?? this.camera.getWorldDirection(this.scratchA).multiplyScalar(6).add(this.camera.position)
    const party = this.staging?.shots.party
    const nearby = this.crowd.models ? {
      party: this.cast.filter(c => party && "subjects" in party && party.subjects.includes(c.id) && !this.standees.offstage.has(c.id)),
      cast: this.cast.filter(c => !this.standees.offstage.has(c.id)),
      frame: this.stats0,
      limit: this.flags.figures ? crowdLimits[this.tier] : 0,
      dt: this.motion ? held : 0,
    } : undefined
    this.crowd.updateLOD(this.camera, this.flags.shadowCache !== false && PEOPLE_STILL, nearby)
    this.crowd.occlude(this.camera, occludeTarget, this.motion ? dt / 0.3 : 1)
    this.crowd.flush()
    this.rendered(dt)
    giveBack?.()
    this.frame++
    if (this.lifecycle.onFrameRendered()) {
      this.readyResolve?.()
      this.readyResolve = null
    }
  }
  // Lamps from a light list at a share of their strength. Unused lamps go dark.
  private light(list: SetSpec["atmosphere"]["lights"], k: number) {
    this.lamps.forEach((lamp, i) => {
      const l = list[i]
      this.lampLevels[i] = (l?.intensity ?? 0) * k
      if (!l) return void (lamp.intensity = 0)
      lamp.position.set(...l.at)
      if (l.ashore && this.bank) lamp.position.add(this.bank.group.position)
      lamp.color.set(l.color)
      lamp.distance = l.distance
      lamp.decay = l.decay
      lamp.intensity = l.intensity * k
    })
  }
  // The set's own flames waver, each in its own time, as much as its contrast or its ambient motion asks. Cool lamps
  // hold still.
  private waver() {
    const amp = (this.set.atmosphere.contrast?.flicker || (this.set.ambientMotion?.flicker ?? 0)) * 0.14
    if (!amp) return
    const t = this.shared.time.value
    const k = (light: THREE.Light, i: number) => (this.motion && light.color.r > light.color.b ? lightFlicker("torch", t, i * 2.37, amp) : 1)
    this.lamps.forEach((lamp, i) => { lamp.intensity = this.lampLevels[i] * k(lamp, i) })
    this.spots.waver((light, i) => k(light, i + 9))
  }
  // How near the camera is to open water, 1 at the water's edge or over it and 0 from 15 metres off, told to the
  // listeners a few times a second when it changes: a host turns the river up near it and the land's beds down.
  private hearPlace(dt: number) {
    this.sinceWet += dt
    if (this.sinceWet < 0.25 || !this.effectListeners.size) return
    this.sinceWet = 0
    this.waters ??= this.set.objects.flatMap((o) => {
      const p = o as { type: string; material?: string; plane?: string; points?: number[][]; at?: number[]; yaw?: number }
      if (p.type !== "extrude" || p.plane !== "xz" || p.yaw || !p.points || this.set.materials[p.material ?? ""]?.type !== "water") return []
      const [ax, , az] = p.at ?? [0, 0, 0]
      return [p.points.map(([x, z]) => [x + ax, z + az] as [number, number])]
    })
    if (!this.waters.length) return
    const x = this.camera.position.x - this.shared.bank.value.x
    const z = this.camera.position.z - this.shared.bank.value.y
    let d = Infinity
    for (const poly of this.waters) {
      let inside = false
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [x1, z1] = poly[i]
        const [x2, z2] = poly[j]
        if (z1 > z !== z2 > z && x < ((x2 - x1) * (z - z1)) / (z2 - z1) + x1) inside = !inside
        const dx = x2 - x1
        const dz = z2 - z1
        const t = THREE.MathUtils.clamp(((x - x1) * dx + (z - z1) * dz) / (dx * dx + dz * dz || 1), 0, 1)
        d = Math.min(d, Math.hypot(x - x1 - t * dx, z - z1 - t * dz))
      }
      if (inside) d = 0
    }
    const near = 1 - THREE.MathUtils.smoothstep(d, 1, 15)
    if (Math.abs(near - this.wet) < 0.04) return
    this.wet = near
    for (const l of this.effectListeners) l({ type: "place", water: near })
  }
  // The roof over what the camera is on comes away as the camera rises past its rafters. Only the shadow cache still
  // draws a hidden roof's shadow, so without one the roof stays.
  private openRoof(dt: number) {
    if (!this.roofCutaway) return
    const aim = this.controls?.target ?? this.camera.getWorldDirection(this.scratchA).multiplyScalar(6).add(this.camera.position)
    const framed = this.cast.filter((c) => this.cam.framed.has(c.id) && this.isOnStage(c.id)).map((c) => ({ x: c.x, y: (c.y ?? 0) + c.height / 2, z: c.z }))
    this.roofCutaway.update(this.camera.position, this.shadowCache.mode === "off" ? [] : [aim, ...framed], dt, this.motion)
  }
  // Inside a room the sky's light fades and the room's lamps take over: the outgoing lamps dim out, then the incoming
  // ones come up, over about a third of a second as the camera passes the wall (including directly between two rooms).
  // A camera over an open roof is lit as the room it looks down into, so its candlelight stays as it was.
  private lightRoom(dt: number, fallback?: SetSpec["rooms"][number], gain = 1) {
    const center = this.vr?.tableCenter
    const { x, z } = center ?? this.camera.position
    const y = center ? center.y + 1.2 : this.camera.position.y
    const inside = this.set.rooms.find(({ box: b }) => x > b[0] && y > b[1] && z > b[2] && x < b[3] && y < b[4] && z < b[5]) ?? this.roofCutaway?.room ?? fallback ?? null
    // A room with beds of its own is heard from the moment the camera is in it.
    if (inside !== this.heard) {
      this.heard = inside
      for (const l of this.effectListeners) l({ type: "room", ambience: inside?.ambience })
    }
    const sample = this.roomLighting.step(inside, dt, this.motion)
    if (!sample) return
    this.lastRoomSample = sample
    this.applyLighting(sample)
    this.renderer.toneMappingExposure = sample.exposure * gain
    if (this.roomProbes) {
      const env = this.roomProbes.apply(sample.room, sample.lightScale)
      this.scene.environment = env ?? this.skyEnvironment.texture
      this.models.reflectRoom(env)
    }
  }

  // Bake at full strength after dressing. No camera fill or people in the
  // reflection, and no GPU readback on a doorway crossing.
  private async bakeRooms(probes: RoomProbes, signal: AbortSignal) {
    const lights = new RoomLightingController(this.set.atmosphere)
    const hide = [this.crowd.group, this.standees.group, this.models.group, this.effects.group]
    const visible = hide.map((root) => root.visible)
    for (const root of hide) root.visible = false
    this.shadowCache.setLiveFrozen(true)
    try {
      for (const room of this.set.rooms) {
        if (!room.probe || signal.aborted) continue
        this.applyLighting(lights.step(room, 0, false)!)
        if (this.fill) this.fill.intensity = 0
        await probes.bake(this.renderer, this.scene, room, signal)
      }
    } catch (err) {
      if (!signal.aborted) console.warn("[stage] room capture failed, keeping default reflections", err)
    } finally {
      hide.forEach((root, i) => { root.visible = visible[i] })
      this.shadowCache.setLiveFrozen(false)
      this.lastLiveShadowKey = ""
      const outside = lights.step(null, 0, false)
      if (outside && !signal.aborted) this.applyLighting(outside)
    }
  }

  private applyLighting(sample: RoomLightingSample) {
    this.shared.cloudShadow.value = cloudShadowStrength(this.set.atmosphere, sample.outdoors)
    this.pipeline.gtao.outdoors = sample.outdoors
    this.hemisphere.intensity = sample.hemisphereIntensity
    this.scene.environmentIntensity = sample.environmentIntensity
    if (this.fill && sample.fillIntensity !== null) this.fill.intensity = sample.fillIntensity
    this.light(sample.lights, sample.lightScale)
    this.spots.apply(sample.spots, sample.lightScale, TIERS[this.tier].shadow)
  }
  private liveShadowKey(): string {
    let key = `${this.models.lodRevision}|${this.models.group.visible ? 1 : 0}|${this.standees.group.visible ? 1 : 0}|${this.effects.group.children.length}|`
    let hasStandee = false
    for (const c of this.cast) {
      key += `${c.x.toFixed(2)},${(c.y ?? 0).toFixed(2)},${c.z.toFixed(2)},${c.ry.toFixed(2)},${(c.back ?? 0).toFixed(2)},${this.isOnStage(c.id) ? 1 : 0}${this.isDown(c.id) ? 1 : 0}${this.isLow(c.id) ? 1 : 0};`
      const st = this.standees.items.get(c.id)
      if (st?.mesh.visible) hasStandee = true
    }
    if (hasStandee) {
      const p = this.camera.position
      key += `cam:${p.x.toFixed(1)},${p.y.toFixed(1)},${p.z.toFixed(1)}`
    }
    return key
  }
  render() {
    if (this.lostContext || this.lifecycle.isDisposed) return
    const before = this.shared.beforeVfx.value
    this.effects.beforeVfx = this.pipeline.impact.beforeVfx = before
    for (const mesh of this.oldSparks) mesh.visible = before
    for (const layer of this.air) {
      layer.points.visible = this.motion && (!before || layer.points.userData.compareEmbers === true) && !(layer.points.userData.outdoors && this.heard)
      if (layer.points.visible) layer(this.shared.time.value)
      else if (this.frame === 0) {
        // Warm the real HDR variant even when the library opens in Before.
        layer.points.visible = true
        layer.points.geometry.setDrawRange(0, 0)
      }
    }
    for (const boat of this.boats) boat(this.shared.time.value, this.motion && !before)
    if (this.litter) this.litter.group.visible = !this.shared.beforeMaterials.value
    if (this.shared.beforeAA.value !== this.pipeline.beforeAA) {
      const scaled = this.resolution.scale !== 1
      this.syncAA()
      if (scaled) this.resizeBuffers()
    }
    if (this.shared.beforePost.value !== this.previousPost) this.syncBloom()
    const daylight =
      this.storySkyDaylight !== null
        ? this.storySkyDaylight
        : !this.painted && this.sky.visible && this.sun.visible && this.sun.intensity > 0
          && sunlit(this.set.atmosphere) && this.set.atmosphere.sky.gain > 0 && this.shared.sun.value.y > 0
    this.pipeline.paint.sunDirection = daylight ? this.shared.sun.value : null
    nextPoseTick()
    this.steadyShadows.sweep(this.scene)
    if (this.motion) {
      this.shadowCache.setLiveFrozen(false)
      this.lastLiveShadowKey = ""
    } else {
      const key = this.liveShadowKey()
      const same = key === this.lastLiveShadowKey
      this.lastLiveShadowKey = key
      this.shadowCache.setLiveFrozen(same)
    }
    if (this.flags.capsuleShadows !== false) {
      this.capsuleShadows.update(this.skinnedCast, this.camera)
    } else if (this.capsuleShadows.count > 0) {
      this.capsuleShadows.clear()
    }
    this.renderer.info.reset()
    const timer = this.pipeline.timer
    timer?.beginFrame()
    if (!this.vr && this.mirror) {
      this.roofCutaway?.showForBake(true)
      this.mirror.render(this.camera, timer)
      this.roofCutaway?.showForBake(false)
    }
    // Probes, the mirror and director depth reads always see the complete set.
    const rooms = this.shadowCache.mode !== "off" && !this.renderer.clippingPlanes.length && !this.vr?.tableCenter ? this.roomVisibility : undefined
    rooms?.begin(this.camera)
    try {
      if (this.vr?.drawing) this.vr.draw()
      else this.pipeline.render()
    } finally {
      timer?.endFrame()
      rooms?.end()
    }
    if (this.frame === 0) {
      for (const layer of this.air) {
        if (layer.points.geometry.drawRange.count === 0) {
          layer.points.visible = false
          layer.budget(this.tier)
        }
      }
    }
    this.effects.warmed()
    this.stats0 = { calls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles }
  }

  /** True when the stage was built for WebXR and is a 3D set (not a flat painted backdrop). */
  get canEnterVR() {
    return Boolean(this.o.vr && !this.painted?.on)
  }

  /** True while a WebXR headset session is active on this stage. */
  get inVR() {
    return this.vr !== null
  }

  /** Updates the floating gameplay board shown inside the headset. */
  setVRBoard(state: VRBoardState | null) {
    this.vrBoard = state
    this.vr?.setBoard(state)
  }

  /** Switches between life-sized viewpoints and the miniature table. */
  setVRCameraMode(mode: VRCameraMode) {
    this.vr?.setCameraMode(mode)
  }

  /** Jumps the VR player to a named viewpoint by index. */
  jumpVRView(index: number) {
    this.vr?.jumpToView(index)
  }

  /** Jumps the VR player once to the director's current shot. */
  snapVRDirector() {
    this.vr?.snapToDirector()
  }

  /** Makes a borrowed renderer this stage's own, to be freed with it. Called once the stage is built and will show. */
  keepRenderer() {
    this.ownsRenderer = true
  }

  /**
   * Hands off an active VR session into a calm VR Loading Sanctuary so the next Stage can reuse the same
   * WebGLRenderer & XRSession without kicking the player out of VR.
   */
  handoffVR(title?: string, onEnded?: () => void): VRLoadingSanctuary | null {
    if (!this.vr) return null
    const session = this.vr.detach()
    this.vr = null
    if (!session) return null
    this.ownsRenderer = false
    return new VRLoadingSanctuary(this.renderer, session, title, "Loading…", onEnded)
  }

  /**
   * Plays the stage in a headset, a prototype (vr.ts). Call from a click, on a stage made with `vr: true`, or pass an
   * already-live `existingSession` from a VRLoadingSanctuary handoff.
   */
  async enterVR(options: VROptions = {}, existingSession?: XRSession) {
    if (!this.o.vr) throw new Error("The stage was not made for a headset")
    if (this.painted?.on) throw new Error("A painted set cannot be played in a headset")
    if (this.vr) return
    const vr = new StageVR(
      {
        renderer: this.renderer,
        scene: this.scene,
        camera: this.camera,
        effects: this.effects.group,
        cast: () => this.cast.filter(c => this.isOnStage(c.id)),
        waterLevel: this.mirror?.level,
        wanted: () => {
          const to = this.cam.transition?.to
          const target = to?.target ?? this.controls?.target ?? this.camera.getWorldDirection(V()).multiplyScalar(6).add(this.camera.position)
          return { position: (to?.pos ?? this.camera.position).toArray(), target: target.toArray(), fov: to?.fov ?? this.camera.fov, shot: this.shotCount }
        },
        views: () => Object.entries(this.shots).map(([name, s]) => ({ name, label: s.label ?? name, pose: s })),
        pick: (ray) => this.pickAlong(ray),
        label: (t) => {
          if (t.kind === "hotspot") {
            const spot = this.hotspots.get(t.id)
            return spot ? { text: spot.spec.label, at: spot.anchor.clone() } : null
          }
          const c = this.member(t.id)
          return { text: c.name, at: V(c.x, (c.y ?? 0) + c.height * 1.04 + 0.25, c.z) }
        },
        hover: (t) => this.setHovered(t),
        floor: (x, z) => this.effectFloor(x, z),
        counts: () => this.stats0,
        step: (dt, raw) => this.step(dt, raw),
        ended: () => {
          this.vr = null
          if (this.lifecycle.isDisposed) return
          this.resize()
          this.sync()
        },
      },
      { board: this.vrBoard, ...options }
    )
    if (this.raf !== 0) cancelAnimationFrame(this.raf)
    this.raf = 0
    this.vr = vr
    try {
      await vr.enter(existingSession)
    } catch (error) {
      if (this.vr === vr) this.vr = null
      vr.leave()
      this.sync()
      throw error
    }
  }
  leaveVR() {
    this.vr?.leave()
  }

  // ── For hosts ──
  memoryMiB() {
    return { maps: textureMiB(this.scene), targets: this.pipeline.targetMiB() }
  }

  gpuTimings() {
    return this.pipeline.timer?.timings()
  }

  stats(): StageStats {
    return {
      fps: this.fps,
      ...this.stats0,
      people: this.crowd.count,
      cards: this.crowd.cardCount,
      tier: this.tier,
      dpr: this.renderer.getPixelRatio(),
      resolutionScale: this.resolution.scale,
      dynamicResolution: this.dynamicResolution,
      samples: this.pipeline.sceneTarget.samples,
      paintHeight: this.pipeline.paint.size[1],
      aa: this.pipeline.aa,
      ao: this.pipeline.gtao.ambient,
      bloom: this.pipeline.bloom.enabled,
      dof: this.pipeline.focus.enabled,
      shot: this.activeShot,
      take: this.take,
      point: this.cam.tripod?.point.name ?? null,
      camera: this.camera.position.toArray().map((v) => +v.toFixed(2)),
      programs: this.renderer.info.programs?.length ?? 0,
      frame: this.frame,
    }
  }
  // Programs that failed to compile or link (renderer.debug.checkShaderErrors is on by default).
  programErrors() {
    return (this.renderer.info.programs ?? []).filter((p) => (p as unknown as { diagnostics?: { runnable: boolean } }).diagnostics?.runnable === false).map((p) => p.name)
  }
  // Stereo pan (-0.85 left .. 0.85 right) of a cast member relative to the camera, or 0 when not on stage.
  panOf(castId: string): number {
    if (!this.isOnStage(castId)) return 0
    const c = this.cast.find((m) => m.id === castId)
    if (!c) return 0
    return stereoPan(this.camera, this.scratchA.set(c.x, (c.y ?? 0) + c.height * 0.75, c.z))
  }
  // Screen position (CSS px, relative to the canvas) of a cast member's head, for bubbles and plates.
  project(castId: string) {
    const head = this.standees.head(castId)
    return head ? this.projectPoint(head) : null
  }
  // Screen position (CSS px) of any world point, and how many CSS px a metre spans there (how big things look).
  projectPoint(p: THREE.Vector3) {
    const v = p.clone()
    const d = v.distanceTo(this.camera.position)
    const above = p.clone()
    above.y += 1
    v.project(this.camera)
    above.project(this.camera)
    const h = this.canvas.clientHeight
    return {
      x: (v.x * 0.5 + 0.5) * this.canvas.clientWidth,
      y: (-v.y * 0.5 + 0.5) * h,
      visible: v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05,
      behind: v.z > 1,
      distance: d,
      ppm: Math.abs(above.y - v.y) * 0.5 * h,
    }
  }
  private ray = new THREE.Raycaster()
  private hotspotGroup = new THREE.Group()
  private hotspots = new Map<string, { spec: StageHotspot; hit: THREE.Mesh; anchor: THREE.Vector3 }>()
  private hoverHalo: { mesh: THREE.Mesh; texture: THREE.CanvasTexture; mat: THREE.MeshBasicMaterial } | null = null
  private suppressHoverHalo = false
  private groundMarks = new Map<GroundLayer, THREE.Group>()
  private drape: GroundDrape
  /**
   * Lays marks on the floor in place of any laid before (./ground-marks): rings, footsteps, the edge of a walk. None
   * lifts them. What the pointer shows is a layer of its own, laid many times a second over whatever else is there.
   */
  setGroundMarks(marks: readonly GroundMark[], layer: GroundLayer = "scene") {
    const laid = this.groundMarks.get(layer)
    if (laid) {
      this.world.remove(laid)
      disposeGroundMarks(laid)
      this.groundMarks.delete(layer)
    }
    if (layer === "pointer") {
      if (marks.length) this.layMarks(marks, layer)
      return
    }
    const hasActive = marks.some((m) => m.kind === "ring" && m.role === "active")
    const hasTargeted = marks.some((m) => m.kind === "ring" && m.role === "targeted")
    this.standees.suppressTurnRing = hasActive
    this.suppressHoverHalo = hasTargeted
    if (hasTargeted && this.hoverHalo) this.hoverHalo.mesh.visible = false
    if (!marks.length) return
    this.layMarks(marks, layer)
  }
  private layMarks(marks: readonly GroundMark[], layer: GroundLayer) {
    const group = buildGroundMarks(marks, this.drape)
    this.groundMarks.set(layer, group)
    // The way being picked shows through whatever grows or stands over it, or reeds would hide where it ends.
    if (layer === "pointer") group.traverse((o) => void ((o as THREE.Mesh).isMesh && (((o as THREE.Mesh).material as THREE.Material).depthTest = false)))
    this.world.add(group)
  }
  /** How high one stands who comes down at a point out of the air, from a floor at `from`: a deck above the bank, a cabin's boards under its roof. */
  landingHeight(at: { x: number; z: number }, from = 0): number {
    return this.floor?.sample(at.x, at.z, from + 1.2, 0.1, 4)?.y ?? from
  }
  /** How high the floor stands at a point, in metres, as a figure walking there from `from` would find it: up a gangway, onto a deck. */
  floorHeight(from: GroundPoint, to: { x: number; z: number }): number {
    return this.floor ? this.floor.follow(from.x, from.z, from.y ?? 0, to.x, to.z) : (from.y ?? 0)
  }
  // The cast member under a canvas point (CSS px), if any.
  // The ground point under a canvas point (CSS px), on the y = 0 plane.
  groundAt(x: number, y: number, floor = 0) {
    const ndc = new THREE.Vector2((x / this.canvas.clientWidth) * 2 - 1, -(y / this.canvas.clientHeight) * 2 + 1)
    this.ray.setFromCamera(ndc, this.camera)
    const hit = this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -floor), new THREE.Vector3())
    return hit && hit.distanceTo(this.camera.position) < 400 ? { x: hit.x, z: hit.z } : null
  }
  /**
   * The floor under a canvas point (CSS px), whatever it is that is stood on there: a deck, a crate's lid, the bank, or
   * the water where there is nothing else. A wall or a hull gives the foot of it. Null past the edge of the set.
   * Ground laid as a picture has no floor of its own and is stood on at 0, so `wet` says which of it is open water.
   */
  pickFloor(x: number, y: number, wet?: (at: { x: number; z: number }) => boolean): { x: number; y: number; z: number } | null {
    const ndc = new THREE.Vector2((x / this.canvas.clientWidth) * 2 - 1, -(y / this.canvas.clientHeight) * 2 + 1)
    this.ray.setFromCamera(ndc, this.camera)
    const { origin, direction } = this.ray.ray
    const { x0, z0, w, d } = this.sight
    const inside = (px: number, pz: number) => px >= x0 && pz >= z0 && px <= x0 + w * SIGHT_CELL && pz <= z0 + d * SIGHT_CELL
    const water = this.mirror?.level ?? 0
    let [px, py, pz] = [origin.x, origin.y, origin.z]
    for (let far = 0; far < PICK_FAR; far += PICK_STEP) {
      const nx = px + direction.x * PICK_STEP
      const ny = py + direction.y * PICK_STEP
      const nz = pz + direction.z * PICK_STEP
      // The floor crossed in this step, looked for from the step's higher end down.
      const top = Math.max(py, ny)
      const hit = this.floor?.sample(nx, nz, top, 0.02, Math.abs(ny - py) + 0.03)
      if (hit) return { x: nx, y: hit.y, z: nz }
      if (wet && py > 0 && ny <= 0 && inside(nx, nz) && !wet({ x: nx, z: nz }) && !this.floor?.sample(nx, nz, 0, 0, 8)) return { x: nx, y: 0, z: nz }
      if (far > 0.6 && solidAt(this.sight, nx, ny, nz)) {
        const foot = this.floor?.sample(px, pz, py, 0.05, py + 4)
        return foot ? { x: px, y: foot.y, z: pz } : inside(px, pz) ? { x: px, y: water, z: pz } : null
      }
      if (ny <= water && direction.y < 0) return inside(nx, nz) ? { x: nx, y: water, z: nz } : null
      ;[px, py, pz] = [nx, ny, nz]
    }
    return null
  }
  /**
   * A view from above and behind someone, for picking where they go: over their shoulder toward what they may go to
   * (`toward`), as high as what is overhead allows, from wherever the most of it and of them is seen. With nothing to
   * go to, it looks the way they face. Null when nowhere sees them, as in a crawlway.
   */
  overlook(id: string, toward: readonly { x: number; y: number; z: number }[] = []): StagingShot | null {
    const c = this.cast.find((m) => m.id === id)
    if (!c) return null
    const floor = c.y ?? 0
    const goals = toward.slice(0, OVERLOOK_GOALS)
    const mean = goals.reduce((sum, p) => ({ x: sum.x + p.x / goals.length, z: sum.z + p.z / goals.length }), { x: 0, z: 0 })
    const way = goals.length ? Math.atan2(mean.x - c.x, mean.z - c.z) : c.ry
    const lean = goals.length ? Math.min(Math.hypot(mean.x - c.x, mean.z - c.z) * 0.4, 3) : 1.2
    const target: [number, number, number] = [c.x + Math.sin(way) * lean, floor + 0.7, c.z + Math.cos(way) * lean]
    const { min, max } = this.set.camera
    const room = roomContaining(this.set.rooms, [{ x: c.x, z: c.z, y: floor + 0.5 }])
    const figures: Seen[] = [this.seenAs(c), ...goals.map((p) => ({ x: p.x, y: p.y - 0.15, z: p.z, height: 0.3 }))]
    const views: { lens: Lens; cost: number }[] = []
    for (const [rise, far] of OVERLOOK_ARMS)
      for (const swing of OVERLOOK_SWINGS) {
        const tilt = THREE.MathUtils.degToRad(rise)
        const bearing = way + Math.PI + THREE.MathUtils.degToRad(swing)
        const flat = Math.cos(tilt) * far
        const position: [number, number, number] = [target[0] + Math.sin(bearing) * flat, target[1] + Math.sin(tilt) * far, target[2] + Math.cos(bearing) * flat]
        if (position.some((v, i) => v < min[i] || v > max[i])) continue
        if (!roomAt(this.sight, ...position, 0.35) || (room && position[1] < room[4] && !inRoom(position, room))) continue
        const lens = { position, target, fov: this.lens(OVERLOOK_FOV), aspect: this.camera.aspect }
        const self = viewCost(this.sight, lens, figures.slice(0, 1))
        const all = goals.length ? viewCost(this.sight, lens, figures.slice(1)) : { hidden: 0, out: 0 }
        const strays = Math.abs(swing) / 90 + Math.abs(rise - OVERLOOK_ARMS[0][0]) / 45 + Math.abs(far - OVERLOOK_ARMS[0][1]) / 14
        views.push({ lens, cost: (self.hidden + self.out) * 5 + (all.hidden + all.out) * 2 + self.cover * 2 + strays })
      }
    views.sort((a, b) => a.cost - b.cost)
    // What a look stands in the set, such as trees in leaf, is only known once drawn.
    let best: { lens: Lens; cost: number } | null = null
    for (const view of views.slice(0, OVERLOOK_TRIED)) {
      const real = this.drawn(view.lens, figures.slice(0, 1))
      const cost = real ? view.cost + real.hidden * 5 + real.cover * 4 : view.cost
      if (!best || cost < best.cost) best = { lens: view.lens, cost }
      if (real && real.hidden < 0.1 && real.cover < 0.1) break
    }
    return best && { position: [...best.lens.position], target, fov: OVERLOOK_FOV }
  }
  /** Whether nothing solid stands between the camera and a point: a window on the near side of a hull, and not the far one. */
  inPlainView(p: { x: number; y: number; z: number }) {
    const c = this.camera.position
    return clearLine(this.sight, [c.x, c.y, c.z], [p.x, p.y, p.z], 0.45)
  }
  /** Whether the camera, as it stands now, has lost someone: behind a wall, or out of the picture. */
  losesSight(id: string) {
    const c = this.cast.find((m) => m.id === id)
    const target = this.controls?.target
    if (!c || !target) return false
    const { x, y, z } = this.camera.position
    const v = viewCost(this.sight, { position: [x, y, z], target: [target.x, target.y, target.z], fov: this.camera.fov, aspect: this.camera.aspect }, [this.seenAs(c)])
    return v.hidden > 0.4 || v.out > 0.4
  }
  /** Whether a cast member is on their way somewhere. */
  isWalking(id: string) {
    return this.moves.has(id)
  }
  // How far a cast member can walk toward a point in a straight line: stops at the first solid footprint or at `budget`
  // metres. Returns where they would stop, the distance walked, and whether something or the budget cut it short.
  reach(id: string, to: { x: number; z: number }, budget: number) {
    return reachOver(this.footprints, this.member(id), to, budget)
  }
  // The way a cast member walks toward a point: straight, or through a doorway when a wall is in the way, stopping at the
  // first solid thing or after `budget` metres. The points to walk through, in order.
  // It begins where they stand, or at `start`, for the later parts of a longer way.
  route(id: string, to: { x: number; z: number }, budget: number, start?: { x: number; z: number }) {
    const c = start ?? this.member(id)
    const out: { x: number; z: number }[] = []
    let from = { x: c.x, z: c.z }
    let left = budget
    for (const p of routeOver(this.footprints, this.doors, from, to) ?? [to]) {
      const hit = reachOver(this.footprints, from, p, left)
      out.push({ x: hit.x, z: hit.z })
      if (hit.short) break
      left -= hit.distance
      from = p
    }
    return out
  }
  // Where a cast member stands when they walk to a point: beside anyone already there, not on top of them.
  standingRoom(id: string, to: { x: number; z: number }, gap = 0.8) {
    const others = this.cast.filter((c) => c.id !== id && this.isOnStage(c.id))
    return standingRoom(this.footprints, others, this.member(id), to, gap)
  }
  // ── Effects and objects ──
  // A cast member's chest, where effects start and land.
  private chest(id: string, track = false): EffectEnd {
    const c = this.member(id)
    const at = new THREE.Vector3()
    const source = () => {
      // A long figure is struck in the neck, which is well away from its mark.
      const neck = bodyPoints(c)?.[1]
      return neck ? at.set(...neck) : at.set(c.x, (c.y ?? 0) + c.height * 0.62, c.z)
    }
    return { at: source(), id, floor: c.y ?? 0, height: c.height, source: track ? source : undefined }
  }
  private endOf(ref: string | [number, number]): EffectEnd {
    if (typeof ref === "string" && this.cast.some((c) => c.id === ref)) return this.chest(ref)
    const p = this.point(ref)
    const floor = this.effectFloor(p.x, p.z)
    return { at: new THREE.Vector3(p.x, floor + 1, p.z), floor }
  }
  // An attack or spell from one cast member at another, or at a place, or about themselves with no target. A miss lands
  // beside the target and strikes nobody. Resolves when it has played. With motion off it does not play.
  // A figure (models.ts) that has a move for it makes it first, turned toward the target: a cut, a thrust or a blow for
  // a weapon struck close, a shot or a throw for an arrow, a cast for a spell (uses.ts). `using` is what the attack was
  // made with, as the rules name it, and picks among them. The effect starts as the move lands. A figure an attack misses
  // gets out of its way, from a blow struck close a moment before it lands (DODGE_AHEAD). A critical
  // hit throws its target back as it lands, and a fumble leaves the attacker stumbling, each in a figure that has the
  // move for it: one with none takes them as a plain hit and a plain miss.
  async effect(
    kind: EffectKind,
    from: string,
    to?: string | [number, number],
    element?: Element,
    { miss = false, outcome, using, darts, signature, blocked, cinematic = true, onContact, onMiss, onRelease, victims, gentle }: {
      miss?: boolean
      outcome?: "crit" | "fumble"
      using?: string
      darts?: string[]
      signature?: SpellSignature
      blocked?: boolean | "ward"
      cinematic?: boolean
      onContact?: (id: string) => void
      onMiss?: () => void
      onRelease?: () => void
      victims?: string[]
      gentle?: boolean
    } = {}
  ): Promise<void> {
    if (!this.motion) {
      this.effects.staffLights.release(from, element)
      return
    }
    const gen = this.effectGen
    let kinds = movesFor(signature && (kind === "impact" || kind === "slash") ? "bolt" : kind, using)
    // What the rules name, and what the figure is seen to fight with (figures/kits.ts): an archer whose block gives a
    // shortsword looses an arrow.
    let item = WEAPON_MOVES.includes(kinds[0]) ? (using ? attackWeapon(using) : this.models.ownWeapon(from, kinds[0] === "ranged")) : undefined
    const thrown = !!item && kind === "arrow" && throwable(item)
    if (item) {
      const seen = this.models.look(from, item, thrown)
      if (seen !== item) {
        if (rangedWeapon(seen)) kind = "arrow"
        kinds = movesFor(kind, seen.replace("-", " "))
        using = weaponName(seen)
      }
      item = seen
    }
    const move = this.models.moveFor(from, kinds)
    const toward = typeof to === "string" ? (this.cast.some((c) => c.id === to) ? this.castAt(to) : undefined) : to ? this.point(to) : undefined
    const unarmed = UNARMED_MOVES.includes(kinds[0])
    const lands = (item ? this.models.attackWith(from, item, thrown, toward) : null) ?? (move ? this.models.act(from, move, toward) : null)
    if (WEAPON_MOVES.includes(kinds[0]) || unarmed) this.body(from, "strike")
    const slips = () => {
      if (!miss || typeof to !== "string" || to === from) return
      const toward = this.castAt(from)
      const dodge = this.models.moveFor(to, "dodge") ?? "Sidestep"
      if (blocked) this.models.act(to, "Block", toward)
      else if (this.models.act(to, dodge, toward) !== null) this.body(to, "dodge")
    }
    // Whoever slips a blow struck close is on the move before it comes through, or it would pass through them.
    const close = (kind === "slash" || kind === "impact") && (WEAPON_MOVES.includes(kinds[0]) || unarmed) && !blocked
    const ahead = miss && close ? Math.min(DODGE_AHEAD, lands ?? 0) : 0
    const after = async (seconds: number) => (await this.effectTimers.wait(seconds)) && this.effectGen === gen && !this.lifecycle.isDisposed
    if (lands && kind !== "sense" && kind !== "inspect") {
      if (!(await after(lands - ahead))) return
      if (ahead) {
        slips()
        if (!(await after(ahead))) return
      }
    }
    if (!ahead) slips()
    const crit = !miss && outcome === "crit" && typeof to === "string" && to !== from
    if (crit) this.reeling.set(to, from)
    // A figure that casts a sling lets fly a stone where an arrow would fly, and one that throws, a knife.
    const shot: Shot | undefined = kind === "arrow" && item ? missileOf(item, thrown) : !item && move !== null && SLUNG[move] !== undefined ? "stone" : kinds[0] === "throw" ? "knife" : undefined
    const weapon: WeaponStyle | undefined = unarmed ? "blunt" : !WEAPON_MOVES.includes(kinds[0]) ? undefined : move === "Claw" || using === "Claw" ? "claw"
      : kind === "impact" && kinds[0] === "melee" ? "blunt" : kinds[0]
    const heavy = weapon === "heavy"
    const stop = miss ? 0 : crit ? HIT_STOP.crit : heavy ? HIT_STOP.heavy : 0
    if (stop && this.waiting) this.waiting.local = true
    // Whoever the host lays down as it hears of the blow falls to this element.
    const tell = (id: string) => {
      this.blow = element
      try {
        onContact?.(id)
      } finally {
        this.blow = undefined
      }
    }
    let deflection: Promise<unknown> | undefined
    const contact = (end: EffectEnd) => {
      if (miss && blocked) {
        deflection = this.effects.deflect(this.chest(from), end, blocked === "ward")
        if (cinematic) this.jolt(0.16, 0.12)
        onMiss?.()
        return
      }
      if (cinematic && (crit || kind === "burst")) {
        this.combatCamera.follow(end.at, crit ? "crit" : "blast")
        if (crit && !this.waiting) {
          this.jolt(0.38, 0.34)
          this.slow = Math.min(0.36, SLOW.max)
        }
      }
      if (miss) {
        onMiss?.()
        return
      }
      if (stop) for (const id of new Set([from, end.id, ...(victims ?? [])])) if (id) this.models.holds.stop(id, stop)
      if (end.id) tell(end.id)
      if (stop && end.id && end.id === to) {
        // A shot or a thrown blade splits no floor, and a spell leaves its own mark (effects.ts).
        const splits = weapon && weapon !== "ranged" && weapon !== "throw" && (crit || (heavy && kind === "impact"))
        if (splits) this.scar(end.id, element, crit && heavy ? 1.25 : weapon === "stab" ? 0.7 : 0.95)
        // It goes as the hit-stop lets it. Whoever the blow felled falls instead.
        this.shove(end.id, from, crit ? (heavy ? KNOCKBACK.both : KNOCKBACK.crit) : KNOCKBACK.heavy, stop)
      } else if (using?.toLowerCase() === "shove" && end.id && end.id === to) {
        this.shove(end.id, from, KNOCKBACK.heavy, 0)
      }
      for (const id of victims ?? []) {
        if (id === end.id || !this.isOnStage(id)) continue
        this.hit(id, effectColor(element), 0.85)
        tell(id)
      }
      if (victims?.length) this.landed()
    }
    onRelease?.()
    await this.fire(kind, from, to, element, {
      miss, shot, cast: move !== null && !weapon, darts, signature, weapon, contact, blocked,
      gentle: gentle || (signature?.motion === "fireball" && typeof to === "string" && victims !== undefined && !victims.includes(to)),
      track: cinematic ? point => this.combatCamera.follow(point, "flight") : undefined,
    })
    if (deflection) await deflection
    if (crit) this.reeling.delete(to)
    if (this.effectGen !== gen || this.lifecycle.isDisposed) return
    const stumble = miss && outcome === "fumble" ? this.models.moveFor(from, "stumble") : null
    if (stumble) this.models.act(from, stumble, toward)
  }
  // The floor under someone's feet: its height, null when they are off the ground, and their own height where the set
  // has no floor to measure.
  private footing(c: CastMember) {
    const y = c.y ?? 0
    const under = this.floor.sample(c.x, c.z, y, 0.35, 50)
    return !under ? y : y - under.y > 0.35 ? null : under.y
  }
  // The mark a heavy blow leaves on the floor about whoever took it.
  private scar(id: string, element: Element | undefined, radius: number) {
    const c = this.member(id)
    const floor = this.footing(c)
    if (floor !== null) this.magic.addAftermath({ element, at: [c.x, floor, c.z], radius, duration: 3.2, intensity: 0.85 })
  }
  // Shoves someone standing back from whoever struck them, with dust at their feet, and lets them come back to their
  // mark. `wait` holds it till the hit-stop is over. Someone down, seated or on their way elsewhere is not shoved.
  private shove(id: string, from: string, strength: number, wait = 0) {
    const c = this.member(id)
    if (!this.motion || !this.isOnStage(id) || this.isDown(id) || c.seated || this.moves.has(id)) return
    const a = this.member(from)
    const far = Math.hypot(c.x - a.x, c.z - a.z)
    if (far < 1e-3) return
    const dir = { x: (c.x - a.x) / far, z: (c.z - a.z) / far }
    // The big are moved less, and the small more.
    const heft = c.body ? 0.7 : THREE.MathUtils.clamp(1.85 / c.height, 0.7, 1.2)
    const push = THREE.MathUtils.clamp(strength * heft, KNOCKBACK.min, KNOCKBACK.max)
    const share = (push - KNOCKBACK.min) / (KNOCKBACK.max - KNOCKBACK.min)
    const floor = this.footing(c)
    if (floor !== null) this.magic.addDust(new THREE.Vector3(c.x, floor, c.z), dir, 0.8 + 0.4 * share)
    const reach = this.shoveRoom(c, dir, push)
    const was = this.shoves.get(id)
    if (!reach && !was) return
    this.shoves.set(id, {
      mark: { x: c.x, z: c.z }, from: was?.at ?? { x: 0, z: 0 }, to: { x: dir.x * reach, z: dir.z * reach }, at: was?.at ?? { x: 0, z: 0 },
      t: 0, wait, seconds: THREE.MathUtils.lerp(...KNOCKBACK.seconds, share), left: 1,
    })
  }
  // How far someone can be shoved before their body meets something solid or someone else, or their feet leave the floor.
  private shoveRoom(c: CastMember, dir: { x: number; z: number }, push: number) {
    const y = c.y ?? 0
    const room = Math.min(BODY, footprintGap(this.footprints, c.x, c.z)) - 1e-6
    const floored = !!this.floor.sample(c.x, c.z, y, 0.35, 0.35)
    const others = this.cast.filter((o) => o !== c && this.isOnStage(o.id) && !this.isDown(o.id))
    const gaps = others.map((o) => Math.min(2 * BODY, Math.hypot(o.x - c.x, o.z - c.z)) - 1e-6)
    const steps = Math.ceil(push / 0.02)
    let reach = 0
    for (let i = 1; i <= steps; i++) {
      const d = (push * i) / steps
      const x = c.x + dir.x * d
      const z = c.z + dir.z * d
      if (onFootprint(this.footprints, x, z, y) || footprintGap(this.footprints, x, z) < room) break
      if (floored && !this.floor.sample(x, z, y, 0.35, 0.35)) break
      if (others.some((o, n) => Math.hypot(o.x - x, o.z - z) < gaps[n])) break
      reach = d
    }
    return reach
  }
  // Draws the cast with whoever is shoved off their mark, and puts them back on it. The rules, walks and the camera only
  // ever see the mark, so nothing drifts. `real` is the frame before any slow motion, which a hit-stop is measured in.
  private drawShoved(dt: number, real: number, draw: () => void) {
    if (!this.motion) this.shoves.clear()
    const marks: { c: CastMember; x: number; y?: number; z: number }[] = []
    for (const [id, s] of this.shoves) {
      const c = this.member(id)
      const walks = this.moves.has(id)
      // Put somewhere else, they are there.
      if (!walks && s.left === 1 && (c.x !== s.mark.x || c.z !== s.mark.z)) {
        this.shoves.delete(id)
        continue
      }
      const held = Math.min(real, s.wait)
      s.wait -= held
      s.t += real > 0 ? dt * (1 - held / real) : 0
      // Off on a walk, they are back on its line within a few steps' time.
      if (walks || s.left < 1) s.left -= dt / KNOCKBACK.leave
      if (s.t >= s.seconds || s.left <= 0) {
        this.shoves.delete(id)
        continue
      }
      s.at = shoveAt(s)
      const x = c.x + s.at.x * s.left
      const z = c.z + s.at.z * s.left
      if (onFootprint(this.footprints, x, z, c.y ?? 0)) continue
      marks.push({ c, x: c.x, y: c.y, z: c.z })
      if (c.figure) c.y = this.floor.follow(c.x, c.z, c.y ?? 0, x, z)
      c.x = x
      c.z = z
    }
    try {
      draw()
    } finally {
      for (const { c, x, y, z } of marks) Object.assign(c, { x, z }, c.figure && { y })
    }
  }
  bodyCue(id: string, cue: BodyCue | null) {
    this.models.bodyCue(id, this.motion ? cue : null)
  }
  // Only a figure whose face moves shows it.
  smile(id: string, on: boolean) {
    this.models.smile(id, on)
  }
  // Keep a weapon in a figure's hand between its moves, as an arrow nocked or a sword drawn, or put it away. A card
  // shows nothing of it.
  readyWeapon(id: string, what: "bow" | "blade" | WeaponId | null) {
    return this.models.ready(id, what)
  }
  // Stand a figure ready for a fight, or easy again. A card shows nothing of it.
  guard(id: string, on: boolean) {
    this.models.guard(id, on)
  }
  // A figure's move by its clip's name, such as a roar, turned toward a cast member or a place. Resolves to the seconds
  // until it lands, or null when the cast member is no figure or has no such clip.
  act(id: string, clip: string, toward?: string | [number, number]) {
    if (!this.motion) return null
    const at = typeof toward === "string" ? this.castAt(toward) : toward ? this.point(toward) : undefined
    return this.models.act(id, clip, at)
  }
  private fire(
    kind: EffectKind, from: string, to: string | [number, number] | undefined, element: Element | undefined,
    { miss, shot, cast, darts, signature, weapon, track, contact, blocked, gentle }: {
      miss: boolean; shot?: Shot; cast: boolean; darts?: string[]; signature?: SpellSignature
      weapon?: WeaponStyle; track?: EffectEnd["track"]; contact: (end: EffectEnd) => void; blocked?: boolean | "ward"; gentle?: boolean
    }
  ): Promise<void> {
    // A spell a figure has just cast flies from the hand it cast with.
    const aim = to === undefined ? undefined : this.endOf(to).at
    const hand = aim && ((cast && (kind === "bolt" || kind === "beam" || signature?.motion === "fireball")) || kind === "arrow") ? this.models.handAt(from, aim) : null
    const focus = this.effects.staffLights.release(from, element)
    const origin = focus ?? hand
    if (element === "nature") this.natureMark = signature?.mark
    const start: EffectEnd = origin ? { at: origin, id: from, hand: true, floor: this.member(from).y ?? 0 } : this.chest(from)
    start.weapon = weapon
    start.track = track
    if (darts) {
      const marks = darts.filter((id) => this.isOnStage(id)).map((id) => this.chest(id, true))
      for (const mark of marks) mark.contact = () => contact(mark)
      return this.effects.magicMissile(start, marks, element)
    }
    if (cast && (kind === "sense" || kind === "inspect")) start.source = () => this.models.handAt(from, aim ?? start.at)
    let end = to === undefined ? undefined : this.endOf(to)
    if (end && miss && !blocked) {
      const away = end.at.clone().sub(start.at).setY(0)
      const side = new THREE.Vector3(away.z, 0, -away.x).normalize()
      end = {
        floor: end.floor,
        at: end.at
          .clone()
          .addScaledVector(side, 0.9)
          .addScaledVector(away.normalize(), 1.2)
          .setY((end.floor ?? 0) + (end.at.y - (end.floor ?? 0)) * 0.8),
      }
    }
    const target: EffectEnd = end ?? (focus && kind === "burst" ? { at: focus, floor: start.floor } : this.chest(from))
    if (blocked) {
      const towardAttacker = this.chest(from).at.sub(target.at).setY(0).normalize()
      const reach = blocked === "ward" ? 0.84 * (target.height ?? 1.85) / 1.85 : 0.35
      target.intercept = target.at.clone().addScaledVector(towardAttacker, reach)
    }
    // An untargeted wave has no victim at its origin, even when the staff is off screen.
    if (blocked || gentle || (to === undefined && (kind === "burst" || signature !== undefined))) target.id = undefined
    target.contact = () => contact(target)
    return this.effects.play(kind, start, target, element, shot, signature)
  }
  // An object in a cast member's hand, handed to another when there is a receiver. As a film shows it, with no flight
  // through the air: the giver holds it out, the camera cuts to the receiver with it in their hand, and they bring it
  // in. The cut hides the moment the hands meet. Held up with no receiver, it is shown and brought down. Whoever ends
  // up with it keeps it at their side if the host says they keep it (keepObject), and puts it away if not. Someone shown
  // as a card has no hand, so the object is shown beside them (effects.ts).
  prop(kind: PropKind, holder: string, receiver?: string, use = false): Promise<void> {
    if (!this.motion) return Promise.resolve()
    // Ensure cast ids are valid before starting the hand-off.
    this.member(holder)
    if (receiver) this.member(receiver)
    if (use && !receiver && isImplement(kind) && this.models.tool(holder, kind, true)) return Promise.resolve()
    return this.handProps.prop(kind, holder, receiver)
  }
  // An empty hand put out to someone: into the purse at their hip, or for a thief's wrist. Null brings the arm back.
  handTo(id: string, to: string | null) {
    this.member(id)
    if (!to) return this.models.letGo(id, false)
    if (!this.motion) return
    const from = this.member(id)
    const c = this.member(to)
    const d = Math.hypot(from.x - c.x, from.z - c.z) || 1
    const near = Math.min(0.2, d / 2)
    this.models.reachFor(id, this.scratchA.set(c.x + ((from.x - c.x) / d) * near, (c.y ?? 0) + c.height * 0.54, c.z + ((from.z - c.z) / d) * near))
  }
  // What a cast member keeps in hand, at their side, till the host says otherwise: what they were last handed in the
  // encounter. Null empties the hand. One in the middle of a hand-off takes it up once the hand-off is over.
  keepObject(id: string, kind: PropKind | null) {
    this.handProps.keepObject(id, kind)
  }
  get outdoors() {
    return !this.heard
  }
  // A sound the story names, from where a cast member stands when it is theirs.
  sound(cue: SoundCue, from?: string) {
    if (cue === "shriek") {
      // A narration has no actor. Only give it a voice when there is one clear source.
      const beasts = this.cast.filter(c => c.voice && (!from || c.id === from) && this.isOnStage(c.id) && !this.isDown(c.id))
      if (beasts.length !== 1) return
      this.act(beasts[0].id, "Roar")
      this.body(beasts[0].id, cue)
      return
    }
    const c = from ? this.cast.find((m) => m.id === from) : undefined
    let near: number | undefined
    let pan: number | undefined
    if (c) {
      const at = this.scratchA.set(c.x, (c.y ?? 0) + c.height / 2, c.z)
      near = this.camera.position.distanceTo(at)
      pan = stereoPan(this.camera, at)
    }
    for (const l of this.effectListeners) l({ type: "sound", cue, near, pan })
  }
  // A flash and a shake on a cast member's card, as when struck. A figure flinches, or reels when a critical hit is
  // landing on it, turned toward whoever struck it.
  hit(id: string, color = "#ff5a3c", strength = 1) {
    if (!this.models.active(id)) return this.standees.hit(id, color, strength)
    const from = this.reeling.get(id)
    this.reeling.delete(id)
    const reeled = from && this.models.act(id, this.models.moveFor(id, "reel") ?? "Reel", this.castAt(from)) !== null
    this.models.hit(id, color, from ? 1.4 : strength, !reeled)
  }
  clearEffects() {
    this.endMending()
    this.effectGen++
    this.effectTimers.clear()
    this.reeling.clear()
    this.shoves.clear()
    this.magic.clearDust()
    this.models.holds.clear()
    this.slow = this.stop = 0
    this.combatCamera.clear()
    this.jolts.length = 0
    this.effects.clear()
    this.pipeline.impact.reset()
  }
  // What the stage's effects do as they play, for a host to sound them. The stage itself makes no sound.
  listen(listener: (e: EffectEvent) => void) {
    this.effectListeners.add(listener)
    return () => void this.effectListeners.delete(listener)
  }
  // Where a cast member stands (x, z, and y when raised) and faces (radians).
  castAt(id: string) {
    const c = this.member(id)
    return { x: c.x, y: c.y ?? 0, z: c.z, ry: c.ry, height: c.height }
  }
  pick(x: number, y: number) {
    const ndc = new THREE.Vector2((x / this.canvas.clientWidth) * 2 - 1, -(y / this.canvas.clientHeight) * 2 + 1)
    this.ray.setFromCamera(ndc, this.camera)
    return this.castOn(this.ray)
  }
  private castOn(ray: THREE.Raycaster) {
    for (const hit of ray.intersectObjects([this.standees.group, this.models.pickable()], true)) {
      const id = hit.object.userData.castId as string | undefined
      if (!id) continue
      // A figure is picked by its own shape, a card by its painted part.
      const card = hit.object.parent?.parent === this.standees.group
      if (card ? !this.models.active(id) && (!hit.uv || this.standees.opaqueAt(id, hit.uv)) : this.models.active(id)) return id
    }
    return null
  }
  /** Registers clickable props, places, and exits for raycasting and label projection without drawing anything at idle. */
  setHotspots(list: readonly StageHotspot[]) {
    for (const { hit } of this.hotspots.values()) {
      this.hotspotGroup.remove(hit)
      hit.geometry.dispose()
      ;(hit.material as THREE.Material).dispose()
    }
    this.hotspots.clear()
    for (const spec of list) {
      const r = spec.radius ?? (spec.kind === "exit" ? 1.8 : 1.15)
      const h = spec.height ?? (spec.kind === "exit" ? 2.0 : 1.6)
      const mat = new THREE.MeshBasicMaterial({ visible: false })
      const hit = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 10), mat)
      hit.position.set(spec.at[0], h * 0.5, spec.at[1])
      hit.userData.hotspotId = spec.id
      this.hotspotGroup.add(hit)
      this.hotspots.set(spec.id, { spec, hit, anchor: new THREE.Vector3(spec.at[0], h * 0.72, spec.at[1]) })
    }
  }
  /** Raycasts cast members first, then registered hotspots, at a canvas CSS-px point. */
  pickTarget(x: number, y: number): PickedTarget | null {
    const castId = this.pick(x, y)
    if (castId) return { kind: "cast", id: castId }
    if (!this.hotspots.size) return null
    const ndc = new THREE.Vector2((x / this.canvas.clientWidth) * 2 - 1, -(y / this.canvas.clientHeight) * 2 + 1)
    this.ray.setFromCamera(ndc, this.camera)
    return this.hotspotOn(this.ray)
  }
  private hotspotOn(ray: THREE.Raycaster): PickedTarget | null {
    for (const hit of ray.intersectObjects(this.hotspotGroup.children, false)) {
      const id = hit.object.userData.hotspotId as string | undefined
      if (id) return { kind: "hotspot", id }
    }
    return null
  }
  /** As `pickTarget`, along a ray in the world: a headset's pointer. */
  pickAlong(ray: THREE.Raycaster): PickedTarget | null {
    const id = this.castOn(ray)
    return id ? { kind: "cast", id } : this.hotspotOn(ray)
  }
  /** Projects a registered hotspot's anchor into canvas CSS px for hover and Alt-reveal labels. */
  projectHotspot(id: string) {
    const entry = this.hotspots.get(id)
    return entry ? this.projectPoint(entry.anchor) : null
  }
  /** Picks a named view that frames registered hotspots (and optional cast members) when the current camera leaves them out of view. */
  inspectShot(castIds: readonly string[] = [], preferSwitch = false): string | null {
    const points: THREE.Vector3[] = []
    for (const { anchor } of this.hotspots.values()) points.push(anchor)
    for (const id of castIds) {
      const head = this.standees.head(id)
      if (head) points.push(head)
    }
    return pickInspectShot(this.shots, points, this.camera, (fov) => this.lens(fov), { preferSwitch })
  }
  /** Picks a named view that frames one registered hotspot when the current camera leaves it out of view. */
  shotForHotspot(id: string): string | null {
    const entry = this.hotspots.get(id)
    if (!entry) return null
    return pickInspectShot(this.shots, [entry.anchor], this.camera, (fov) => this.lens(fov))
  }
  /** Shows a restrained warm ground halo under the currently hovered target, or hides it when idle. */
  setHovered(target: PickedTarget | null) {
    if (!target) {
      if (this.hoverHalo) this.hoverHalo.mesh.visible = false
      return
    }
    if (!this.hoverHalo && typeof document !== "undefined") {
      const canvas = document.createElement("canvas")
      canvas.width = 128
      canvas.height = 128
      const g = canvas.getContext("2d")
      if (g) {
        const ring = g.createRadialGradient(64, 64, 18, 64, 64, 60)
        ring.addColorStop(0, "rgba(212, 180, 124, 0)")
        ring.addColorStop(0.64, "rgba(212, 180, 124, 0.04)")
        ring.addColorStop(0.8, "rgba(224, 194, 138, 0.34)")
        ring.addColorStop(0.9, "rgba(212, 180, 124, 0.08)")
        ring.addColorStop(1, "rgba(212, 180, 124, 0)")
        g.fillStyle = ring
        g.fillRect(0, 0, 128, 128)
      }
      const texture = new THREE.CanvasTexture(canvas)
      const mat = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      })
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat)
      mesh.rotation.x = -Math.PI / 2
      mesh.renderOrder = 2
      mesh.visible = false
      this.world.add(mesh)
      this.hoverHalo = { mesh, texture, mat }
    }
    if (!this.hoverHalo) return
    if (target.kind === "cast") {
      if (this.suppressHoverHalo) {
        this.hoverHalo.mesh.visible = false
        return
      }
      const c = this.cast.find((m) => m.id === target.id)
      if (!c) {
        this.hoverHalo.mesh.visible = false
        return
      }
      this.hoverHalo.mesh.position.set(c.x, (c.y ?? 0) + 0.025, c.z)
      this.hoverHalo.mesh.scale.set(1.05, 1.05, 1)
      this.hoverHalo.mesh.visible = true
      return
    }
    const entry = this.hotspots.get(target.id)
    if (!entry) {
      this.hoverHalo.mesh.visible = false
      return
    }
    const diameter = Math.min(2.6, Math.max(1.2, (entry.spec.radius ?? 1.15) * 1.25))
    this.hoverHalo.mesh.position.set(entry.spec.at[0], 0.025, entry.spec.at[1])
    this.hoverHalo.mesh.scale.set(diameter, diameter, 1)
    this.hoverHalo.mesh.visible = true
  }
  // The current view as a plain 2D canvas, drawn now: what the stage last showed, kept on screen while the next stage
  // is built behind it.
  picture(): HTMLCanvasElement {
    this.render()
    const c = document.createElement("canvas")
    c.width = this.canvas.width
    c.height = this.canvas.height
    // Dark under the picture: a webview that hands back an empty WebGL canvas still hides what is behind it.
    const g = c.getContext("2d")
    if (g) {
      g.fillStyle = "#000"
      g.fillRect(0, 0, c.width, c.height)
      g.drawImage(this.canvas, 0, 0)
    }
    return c
  }
  // The current view drawn small, for reading its colours: dialogue tints its bands from the set behind them.
  thumbnail(width = 96): { image: ImageData; rect: DOMRect } | null {
    if (!this.canvas.width || !this.canvas.height) return null
    this.render()
    const c = document.createElement("canvas")
    c.width = width
    c.height = Math.max(1, Math.round((width * this.canvas.height) / this.canvas.width))
    const g = c.getContext("2d", { willReadFrequently: true })
    if (!g) return null
    g.drawImage(this.canvas, 0, 0, c.width, c.height)
    const image = g.getImageData(0, 0, c.width, c.height)
    c.width = 0
    c.height = 0
    return { image, rect: this.canvas.getBoundingClientRect() }
  }
  // A PNG of the current view, rendered on demand (no preserveDrawingBuffer needed: read in the same task).
  capture(): Promise<Blob | null> {
    this.rendered(0)
    return new Promise((resolve) => this.canvas.toBlob(resolve, "image/png"))
  }

  /** Subscribes to changes in `activeShot`. Returns an unsubscribe function. */
  onShotChange(listener: (shot: string | null) => void): () => void {
    this.shotListeners.add(listener)
    return () => {
      this.shotListeners.delete(listener)
    }
  }

  dispose() {
    this.leaveVR()
    this.endMending()
    this.lifecycle.dispose()
    this.readyResolve?.()
    this.readyResolve = null
    this.shotListeners.clear()
    this.waiting = null
    this.cameraTimers.clear()
    this.effectGen++
    this.effectTimers.clear()
    this.reeling.clear()
    if (this.probe) {
      this.probe.seen.depthTexture?.dispose()
      this.probe.seen.dispose()
      this.probe.read.dispose()
      this.probe.pack.material.dispose()
      this.probe.pack.dispose()
      this.probe = null
    }
    if (this.raf !== 0) {
      cancelAnimationFrame(this.raf)
      this.raf = 0
    }
    // Walks in progress end where they are, so nothing awaiting them hangs on a disposed stage.
    this.gliding?.done()
    this.gliding = null
    for (const m of this.moves.values()) m.resolve()
    this.moves.clear()
    document.removeEventListener("visibilitychange", this.onVisibility)
    this.resizeObserver.disconnect()
    this.intersection?.disconnect()
    this.cameraKeys?.dispose()
    this.controls?.dispose()
    this.look?.dispose()
    this.curtain.dispose()
    this.handProps.dispose()
    for (const { hit } of this.hotspots.values()) {
      hit.geometry.dispose()
      ;(hit.material as THREE.Material).dispose()
    }
    this.hotspots.clear()
    this.setGroundMarks([])
    this.setGroundMarks([], "pointer")
    if (this.hoverHalo) {
      this.hoverHalo.mesh.geometry.dispose()
      this.hoverHalo.mat.dispose()
      this.hoverHalo.texture.dispose()
      this.hoverHalo = null
    }
    this.cam.dispose()
    this.painted?.dispose()
    this.roofCutaway?.dispose()
    for (const m of this.statics) m.geometry.dispose()
    for (const e of this.extras)
      e.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose()
      })
    for (const l of this.life) l.dispose()
    for (const l of this.air) l.dispose()
    for (const d of this.disposables) d.dispose()
    this.crowd.dispose()
    this.standees.dispose()
    this.models.dispose()
    this.magic.clearAftermath()
    this.magic.sync([])
    this.flames?.dispose()
    this.effects.dispose()
    this.coinMesh?.geometry.dispose()
    this.materials.dispose()
    for (const m of this.plain.values()) m.dispose()
    this.shared.fireBounce?.tFireBounce.value.dispose()
    this.shared.ground?.tGroundEdge.value.dispose()
    this.litter?.dispose()
    this.shared.noiseMap.value.dispose()
    this.shared.cobbleMap.value?.dispose()
    this.pipeline.dispose()
    this.mirror?.dispose()
    this.sky.geometry.dispose()
    ;(this.sky.material as THREE.Material).dispose()
    this.skyEnvironment.dispose()
    this.undress?.()
    this.undress = null
    this.shadowCache.dispose()
    for (const sl of this.storyLights) {
      sl.removeFromParent()
      sl.dispose()
    }
    this.storyLights.length = 0
    this.spots.dispose()
    this.roomProbes?.dispose()
    this.steadyShadows.dispose()
    this.sun.shadow.map?.dispose()
    this.canvas.removeEventListener("webglcontextlost", this.onContextLost)
    this.canvas.removeEventListener("webglcontextrestored", this.onContextRestored)
    if (this.ownsRenderer) discardRenderer(this.renderer)
  }
}
