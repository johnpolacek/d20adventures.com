import { FIREBALL_RADIUS } from "./fireball"
import { FINISH_HOLD, type Finish } from "./figures/contact"
import { implementModel, isImplement } from "./figures/tools"
import { createScorchMark, disposeGroundMarks } from "./ground-marks"
import { weaponOutline } from "./figures/weapon-model"
import { disposePropObject } from "./hand-props"
import type { AftermathSpec } from "./lasting-magic"
import * as THREE from "three"
import { ELEMENTS } from "./spec/elements"
import type { StagingSpec } from "./spec/staging"
import { StaffLights } from "./staff-lights"
import { wardRipple, weaponTrace, type WeaponStyle } from "./weapon-traces"
import type { TierName } from "./quality"
import {
  createAuraVeil,
  createCrystalLance,
  createDart,
  createFireballVolume,
  createGroundGlow,
  createGroundMark,
  createLightningBolt,
  createParticleCloud,
  createScanShell,
  createShardBurst,
  createShockSprite,
  createSlashArc,
  createSpellRibbon,
  createSpellWarmup,
  groundFlare,
  groundSpread,
  ImpactLightPool,
  paletteOf,
  scaleCount,
  tierBudget,
  type ElementPalette,
  type ImpactLightKind,
  type LightningBoltHandle,
  type ParticleSeed,
  type ShardSeed,
  type WarmupPack,
} from "./spell-vfx"
import { boltWake, spellTraces, type SpellSignature } from "./spell-traces"
import type { Surface } from "./surface"
import type { OpticalImpactPulse } from "./render/impact-pass"

// What a story's actions look like on stage, built at runtime from a small fixed library: missiles and blasts for
// attacks and spells, and objects shown in a hand or passed between two people. Each one plays once and is gone. One
// point light is kept for them from the start, dark when idle, so lighting an effect never changes the shaders.
// Procedural GPU spell VFX in `spell-vfx.ts` are adapted from MIT-licensed Three.js work:
// Patch Elements / Ultra Elements (Patch, Humpalumps), Small Magic (Patch), and The Lost Storm contributors.

export const EFFECT_KINDS = ["arrow", "bolt", "beam", "burst", "aura", "sparkles", "slash", "impact", "mist", "sense", "inspect"] as const
export { ELEMENTS }
export const PROP_KINDS = ["scroll", "scrollcase", "letter", "map", "pouch", "coin", "key", "relic", "lantern", "torch", "blade", "bow", "potion", "book", "gem", "pack", "holy-symbol", "thieves-tools", "rope", "lute", "flute", "orb", "wand"] as const
export type EffectKind = (typeof EFFECT_KINDS)[number]
// What flies where an arrow would: a stone from a sling, or a thrown knife.
export type Shot = "stone" | "knife" | "handaxe" | "light-hammer" | "javelin" | "spear" | "trident" | "dart" | "bolt" | "needle"
// A blown needle has the soft sound of a small knife, and a bolt that of an arrow.
const heard = (shot: Shot): Shot | undefined => (shot === "needle" ? "knife" : shot === "bolt" ? undefined : shot)
export type Element = (typeof ELEMENTS)[number]
export type PropKind = (typeof PROP_KINDS)[number]
// Story cues. The stage turns a monster's shriek into a positioned body event and a Roar.
export const SOUND_CUES = ["door-open", "door-close", "door-creak", "chest", "splash", "crack", "rope", "shriek"] as const
export type SoundCue = (typeof SOUND_CUES)[number]

const COLORS: Record<Element | "steel" | "blood", string> = {
  fire: "#ff7a2e",
  frost: "#9fd8ff",
  lightning: "#dfe8ff",
  radiant: "#ffe08a",
  nature: "#8fdc6a",
  shadow: "#8a5cc8",
  arcane: "#b98cff",
  steel: "#f4f1ea",
  blood: "#ff5a3c",
}
export const effectColor = (element?: Element, fallback: keyof typeof COLORS = "steel") => COLORS[element ?? fallback]

// Where an effect starts and lands: a point in the world, and the cast member there when there is one, to flash.
export interface EffectEnd {
  at: THREE.Vector3
  id?: string
  // Keep the original range for flight timing, but stop at the shield surface.
  intercept?: THREE.Vector3
  // At a figure's hand, as it casts, and not its chest: a ray starts there and not out in front of it.
  hand?: boolean
  track?: (point: THREE.Vector3) => void
  contact?: () => void
  weapon?: WeaponStyle
  source?: () => THREE.Vector3 | null
  floor?: number
  // A cast member’s height above the floor, so a seal can clear their face.
  height?: number
}
// What the effects do, for a host that sounds them: an effect starting, a missile landing (`struck` when it lands on
// someone), an object taken in hand, a sound the story names (`near`: how far from the camera, in metres, when it
// comes from someone), the camera going into a room or out of one, with the beds that play there, and how near the
// camera is to open water, 0 to 1.
const _panRight = new THREE.Vector3()
const _panCam = new THREE.Vector3()
const _panDir = new THREE.Vector3()

// Stereo pan (-0.85 left .. 0.85 right) of a world point relative to the camera's facing.
export function stereoPan(camera: THREE.Camera, point: THREE.Vector3): number {
  camera.updateMatrixWorld()
  _panCam.setFromMatrixPosition(camera.matrixWorld)
  _panDir.subVectors(point, _panCam)
  const dist = _panDir.length()
  if (dist < 0.25) return 0
  _panRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize()
  const weight = Math.min(1, (dist - 0.25) / 1.5)
  return THREE.MathUtils.clamp((_panDir.dot(_panRight) / dist) * weight, -0.85, 0.85)
}

export type EffectEvent =
  | { type: "effect"; kind: EffectKind; spell?: "fireball"; element?: Element; phase: "start" | "land"; struck: boolean; shot?: Shot; pan?: number; near?: number }
  | { type: "prop"; kind: PropKind; passed: boolean; pan?: number; near?: number }
  | { type: "sound"; cue: Exclude<SoundCue, "shriek">; near?: number; pan?: number }
  | { type: "room"; ambience?: string[] }
  | { type: "place"; water: number }
  | BodyEvent
// What a cast member's own body does, for the same host: a footfall as they are seen to walk, a fall, sinking into
// cover, walking on, the move of an attack, getting out of one's way, and being struck. `height` in metres says how big
// they are, `pace` how fast they walk in metres a second, `near` how far they are from the camera, `voice` what they
// are when no person, and `surface` what they stand on (surface.ts).
export type BodyAct = "step" | "fall" | "crouch" | "enter" | "strike" | "dodge" | "struck" | "shriek" | "idle" | "retreat"
export type Voice = NonNullable<StagingSpec["cast"][number]["voice"]>
export interface BodyEvent {
  type: "body"
  act: BodyAct
  id: string
  height: number
  pace: number
  near: number
  pan?: number
  voice?: Voice
  surface: Surface
}
export interface EffectHost {
  // Exposed surfaces on scenery only. Worn and carried items never register.
  flammables?: readonly THREE.Vector3[]
  propModels?: ReadonlyMap<PropKind, THREE.Object3D>
  // A cast member struck: a flash of colour on their card and a shake.
  hit(id: string, color: string, strength: number): void
  event?(e: EffectEvent): void
  // Optional optical post-pass pulse (shockwave refraction, heat haze, aura lensing).
  impact?(pulse: OpticalImpactPulse): void
  // Optional lingering floor aftermath (scorch decals, embers, frost patches, radiant rings).
  aftermath?(spec: AftermathSpec): void
  // Where the camera is, for objects held toward it.
  camera: THREE.Camera
}

type EffectOutcome = "completed" | "cancelled"
type Live = {
  t: number
  duration: number
  update: (t: number, dt: number, self: Live) => void
  done: (outcome: EffectOutcome) => void
  objects: THREE.Object3D[]
  cleanup?: () => void
}

const ease = (t: number) => t * t * (3 - 2 * t)
const fade = (t: number, inEnd: number, outStart: number) => Math.min(THREE.MathUtils.clamp(t / inEnd, 0, 1), 1 - THREE.MathUtils.clamp((t - outStart) / (1 - outStart), 0, 1))
const rnd = (s = 1) => (Math.random() * 2 - 1) * s
const rng = (a: number, b: number) => a + Math.random() * (b - a)
// The pool of light at the feet of whoever has the limelight: the roll card's gold, and how strong. It is kept
// faint, a warmth on the ground and no disc: on a dark deck anything stronger blows out to white.
const LIMELIGHT_POOL = "#ffbf5e"
const LIMELIGHT_POOL_STRENGTH = 0.9

const FOG_PALETTE: ElementPalette = {
  core: new THREE.Color("#eef3fa"),
  primary: new THREE.Color("#bac4d4"),
  secondary: new THREE.Color("#7f8b9e"),
  dark: new THREE.Color("#495262"),
  light: "#c9ccd2",
  sigilStyle: 4,
  occlude: 0.48,
}

function softTexture() {
  const c = document.createElement("canvas")
  c.width = c.height = 64
  const g = c.getContext("2d")!
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  r.addColorStop(0, "rgba(255,255,255,1)")
  r.addColorStop(0.25, "rgba(255,255,255,0.7)")
  r.addColorStop(1, "rgba(255,255,255,0)")
  g.fillStyle = r
  g.fillRect(0, 0, 64, 64)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export class Effects {
  readonly group = new THREE.Group()
  readonly staffLights = new StaffLights(this.group)
  readonly light = new THREE.PointLight("#ffffff", 0, 9, 1.6)
  readonly impactLights = new ImpactLightPool(this.light)
  private live: Live[] = []
  private readonly liveSnap: Live[] = []
  private soft: THREE.Texture | null = null
  private disposed = false
  private lightOwner: Live | null = null
  // Existing clouds keep their spawn physics, but their shape switches mid-flight.
  private readonly roundSparks = { value: false }
  get beforeVfx() { return this.roundSparks.value }
  set beforeVfx(value: boolean) { this.roundSparks.value = value }
  private tier: TierName = "high"
  private viewportH = 900
  private warmup: WarmupPack

  constructor(private host: EffectHost) {
    this.group.name = "effects"
    this.group.add(this.light)
    this.warmup = createSpellWarmup()
    this.group.add(this.warmup.group)
  }

  private soundPosition(at: THREE.Vector3) {
    const camera = this.host.camera
    return { pan: stereoPan(camera, at), near: camera.position.distanceTo(at) }
  }

  private ground(at: EffectEnd) {
    return this.beforeVfx ? 0 : (at.floor ?? 0)
  }
  private physics(at: EffectEnd) {
    return { floorY: this.ground(at), beforeVfx: this.beforeVfx, roundSparks: this.roundSparks }
  }
  setTier(tier: TierName) {
    this.tier = tier
  }
  setViewportHeight(height: number) {
    if (height > 0) this.viewportH = height
  }
  hasActive(): boolean {
    return this.live.length > 0 || this.staffLights.active || this.impactLights.active
  }
  // Called after the first pipeline render: hides the zero-area warmup meshes so idle draw calls stay zero while
  // keeping all compiled spell shader programs referenced and hot in Three's cache.
  warmed() {
    if (this.warmup.group.visible) {
      this.warmup.group.visible = false
      this.warmup.group.rest()
    }
  }

  private glow(color: string, opacity = 1) {
    this.soft ??= softTexture()
    return new THREE.SpriteMaterial({ map: this.soft, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false })
  }
  // The shared light, lent to one effect at a time: the latest takes it.
  private lamp(owner: Live, at: THREE.Vector3, color: string, intensity: number) {
    this.lightOwner = owner
    this.impactLights.setAmbient(at, color, intensity)
    if (!this.impactLights.active || intensity >= this.light.intensity) {
      this.light.position.copy(at)
      this.light.color.set(color)
      this.light.intensity = intensity
    }
  }
  // Pooled transient impact light burst (0.35–0.8s smooth decay, zero shader recompile).
  private burstLight(
    at: THREE.Vector3,
    kind: ImpactLightKind,
    opts?: { color?: string; peak?: number; distance?: number; duration?: number; scale?: number }
  ) {
    this.impactLights.burst({ at, kind, ...opts })
  }

  private add(duration: number, objects: THREE.Object3D[], update: Live["update"], cleanup?: () => void): Promise<EffectOutcome> {
    // Nothing updates a disposed set of effects, so one started late is freed and cancelled rather than left hanging.
    if (this.disposed) {
      return new Promise((resolve) => this.finish({ t: 0, duration, update, objects, done: resolve, cleanup }, "cancelled"))
    }
    for (const o of objects) this.group.add(o)
    return new Promise((resolve) => {
      const live: Live = { t: 0, duration, update, objects, done: resolve, cleanup }
      this.live.push(live)
      update(0, 0, live)
    })
  }

  update(dt: number, extraLights?: readonly THREE.PointLight[]) {
    if (this.live.length === 0 && !this.impactLights.active) return
    this.impactLights.clearAmbient()
    const snap = this.liveSnap
    snap.length = 0
    for (let i = 0; i < this.live.length; i++) snap.push(this.live[i])
    for (let i = 0; i < snap.length; i++) {
      const l = snap[i]
      l.t += dt
      const t = Math.min(1, l.t / l.duration)
      l.update(t, dt, l)
      if (t >= 1) this.finish(l, "completed")
    }
    snap.length = 0
    this.impactLights.update(dt, extraLights)
  }
  private finish(l: Live, outcome: EffectOutcome = "completed") {
    this.live = this.live.filter((x) => x !== l)
    for (const o of l.objects) this.group.remove(o)
    if (l.cleanup) {
      l.cleanup()
    } else {
      for (const o of l.objects) {
        o.traverse((m) => {
          const mesh = m as THREE.Mesh
          mesh.geometry?.dispose()
          const mat = mesh.material as THREE.Material | THREE.Material[] | undefined
          for (const x of Array.isArray(mat) ? mat : mat ? [mat] : []) x.dispose()
        })
      }
    }
    if (this.lightOwner === l) {
      this.impactLights.clearAmbient()
      if (!this.impactLights.active) this.light.intensity = 0
      this.lightOwner = null
    }
    l.done(outcome)
  }
  // End one-shots on a paragraph change. The reader separately restores any held staff light.
  clear() {
    this.staffLights.clearReleased()
    this.impactLights.clear()
    for (const l of [...this.live]) this.finish(l, "cancelled")
  }
  dispose() {
    this.disposed = true
    this.clear()
    this.impactLights.clear()
    this.staffLights.sync(new Map())
    this.group.remove(this.warmup.group)
    this.warmup.dispose()
    this.soft?.dispose()
    this.soft = null
  }

  // ── Effects ──
  // `shot`: what an arrow's flight carries instead, a stone from a sling or a thrown knife (stage.ts).
  async play(kind: EffectKind, from: EffectEnd, to: EffectEnd | undefined, element?: Element, shot?: Shot, signature?: SpellSignature): Promise<void> {
    if (this.disposed) return
    if (signature?.motion === "fireball") return this.fireball(from, to ?? { at: from.at, floor: from.floor })
    const base = this.playBase(kind, from, to, element, shot, signature)
    if (from.weapon && to && kind !== "arrow") {
      const trace = weaponTrace(from.weapon, from, to)
      await Promise.all([base, this.add(0.46, [trace.mesh], t => trace.update(t))])
      return
    }
    if (to?.intercept || !signature || signature.motion === "scan" || signature.motion === "darts") return base
    const target = { ...(to ?? from), floor: to?.floor ?? from.floor ?? 0 }
    const traces = spellTraces(signature, from, target, element ?? "arcane", this.host.camera, this.tier === "mobile")
    const delay = kind === "bolt" ? Math.max(0.22, from.at.distanceTo(target.at) / 14.5) : kind === "beam" ? 0.15 : 0
    const duration = kind === "burst" || kind === "slash" || kind === "impact" ? 1.05 : kind === "mist" ? 2.2 : 1.65
    const wake = kind === "bolt" ? boltWake(from, target, element ?? "arcane", delay) : undefined
    const ink = this.add(delay + duration, wake ? [traces.root, wake.mesh] : [traces.root], (t) => {
      wake?.update(t * (delay + duration))
      const age = (t * (delay + duration) - delay) / duration
      traces.root.visible = age > 0
      if (traces.root.visible) traces.update(Math.min(1, age))
    })
    await Promise.all([base, ink])
  }

  private async playBase(kind: EffectKind, from: EffectEnd, to: EffectEnd | undefined, element: Element | undefined, shot: Shot | undefined, signature?: SpellSignature): Promise<void> {
    if (this.disposed) return
    const target = { ...(to ?? from), floor: to?.floor ?? from.floor ?? 0 }
    if (kind !== "arrow" && kind !== "bolt" && kind !== "beam" && kind !== "slash") target.contact?.()
    const stone = element === "nature" && signature?.mark === "mountain"
    const flies = kind === "arrow" ? shot : undefined
    const panAt = kind === "arrow" || kind === "bolt" || kind === "aura" || kind === "sparkles" ? from.at : target.at
    this.host.event?.({ type: "effect", kind, element, phase: "start", struck: !!target.id, ...this.soundPosition(panAt), ...(flies ? { shot: heard(flies) } : {}) })
    switch (kind) {
      case "sense":
      case "inspect":
        await this.divination(from, target, kind === "inspect", element)
        return
      case "arrow":
        await this.missile(from, target, element, flies ?? "arrow")
        return
      case "bolt":
        await this.spellBolt(from, target, element)
        return
      case "beam":
        await this.beam(from, target, element)
        return
      case "burst":
        if (stone) await this.impact(target, undefined, 1.3, "#ffd28c")
        else await this.burst(target, element)
        return
      case "aura":
        if (stone) await this.impact(target, undefined, 0.75, "#ffd28c")
        else await this.aura(target, element, !!signature)
        return
      case "sparkles":
        await this.sparkles(target, element)
        return
      case "slash":
        if (from.weapon === "stab" || from.weapon === "claw" || from.weapon === "heavy") {
          target.contact?.()
          await this.impact(target, element, from.weapon === "heavy" ? 1.22 : 0.56)
        } else await this.slash(target, element)
        return
      case "impact":
        await this.impact(target, element)
        return
      case "mist":
        await this.mist(target, element, !!signature)
        return
    }
  }

  // One clock and one lifetime for the cast, travelling wave or tether, and afterglow.
  private divination(from: EffectEnd, to: EffectEnd, inspect: boolean, element?: Element) {
    const arcane = !element || element === "arcane"
    const pal = arcane ? {
      ...paletteOf("arcane"),
      primary: new THREE.Color(inspect ? "#aa85ff" : "#786aff"),
      core: new THREE.Color(inspect ? "#fff4ca" : "#d6ffff"),
      secondary: new THREE.Color(inspect ? "#f6c480" : "#54edff"),
      light: inspect ? "#d4aeff" : "#8977ff",
    } : paletteOf(element)
    const accent = { ...pal, primary: pal.secondary }
    const floor = from.at.clone().setY((from.floor ?? 0) + 0.038)
    const focus = to.at.clone()
    const self = from === to || from.at.distanceToSquared(to.at) < 0.01
    const hand = from.at.clone().add(new THREE.Vector3(-0.21, 0.19, 0))
    if (self) focus.y += 0.3
    else if (!to.id) focus.y += 0.12
    const seal = inspect ? null : createGroundMark(pal, { style: 1, radius: 0.89 })
    seal?.mesh.position.copy(floor)
    const budget = tierBudget(this.tier)
    const shell = inspect ? null : createScanShell(pal, budget.particles < 0.6 ? 40 : 80)
    shell?.mesh.position.copy(floor)
    const wake = inspect ? null : createShockSprite(pal, 3)
    wake?.mesh.position.copy(floor)
    const ribbon = inspect ? createSpellRibbon(pal, { helix: true }) : null
    const halo = createShockSprite(pal, 1)
    halo.mesh.position.copy(hand)
    const lock = createShockSprite(accent, inspect ? 2 : 1)
    lock.mesh.position.copy(focus)
    const rings = Array.from({ length: inspect ? (budget.particles >= 1 ? 3 : 2) : 1 }, (_, i) => {
      const ring = createGroundMark(i === 1 || !inspect ? accent : pal, { style: 7, upright: true, seed: 8 + i })
      ring.mesh.name = "resonance-ring"
      ring.mesh.position.copy(focus)
      return ring
    })
    const stars = createParticleCloud(Array.from({ length: scaleCount(inspect ? 58 : 34, this.tier) }, (_, i): ParticleSeed => {
      const orbit = inspect && i % 3 !== 0
      return {
        kind: 2, x: 0, z: 0, y: rng(-0.48, 0.18),
        birth: orbit ? rng(0.25, 0.68) : rng(inspect ? 1.22 : 0.7, 1.54),
        life: orbit ? 1.03 : rng(0.5, 0.93),
        vx: 0, vy: orbit ? 0.36 : rng(0.45, 1.18), vz: 0,
        size0: rng(0.03, 0.125), size1: 0.008, spin: rnd(0.5),
        swirlR: orbit ? -rng(0.58, 0.92) : rng(0.18, 0.57), swirlW: orbit ? 5 : 0.66,
      }
    }), accent, { curl: 0.07, emissive: 2.2 })
    const parts = [halo, lock, stars, ...rings, ...[seal, shell, wake, ribbon].filter((p) => p !== null)]
    const ramp = (s: number, start: number, end: number) => THREE.MathUtils.smoothstep(s, start, end)
    let pulsed = false
    const bounce = new THREE.Vector3()
    return this.add(2.2, parts.map((p) => p.mesh), (_, _dt, live) => {
      const s = live.t
      const cast = ramp(s, 0, 0.17) * (1 - ramp(s, 0.36, 0.79))
      const echo = ramp(s, 0.73, 1.18) * (1 - ramp(s, 1.55, 2.19))
      const snap = Math.exp(-(((s - 1.37) / 0.105) ** 2))
      const palm = s <= 0.81 && from.source?.()
      if (palm) hand.copy(palm)
      halo.mesh.position.copy(hand)
      halo.update({ time: s, progress: 0, scale: 0.25 + 0.11 * cast, intensity: 1.02 * cast })
      stars.update(s, { anchor: focus, viewportH: this.viewportH, alpha: 1 - ramp(s, 1.81, 2.2) })
      if (inspect) {
        const align = ramp(s, 0.78, 1.37)
        ribbon?.set({ a: hand, b: focus, time: s, power: cast * 0.64, head: ramp(s, 0, 0.46), tail: ramp(s, 0.38, 0.81),
          lift: self ? 0.13 : 0.22, wide0: 0.014, wide1: 0.05, wave: 0.015, turbulence: 0.32, helixRadius: 0.065, flowSpeed: 4 })
        rings.forEach((ring, i) => {
          const dir = i === 1 ? -1 : 1
          ring.mesh.rotation.set(-1.28 + (1 - align) * [0.81, -0.82, 0.14][i], (1 - align) * dir * 0.62, dir * s)
          ring.update({ time: s, reveal: ramp(s, 0.24 + i * 0.09, 0.73 + i * 0.08), fade: 1 - ramp(s, 1.43, 1.87),
            scale: (self ? 0.68 : 0.89) * (1 - i * 0.16 - 0.24 * align), rot: dir * s * 1.4, intensity: 0.84 + snap * 1.4 })
        })
        lock.update({ time: s, progress: ramp(s, 1.32, 1.92), intensity: s < 1.32 ? 0 : 0.96, scale: 0.51 })
        this.lamp(live, bounce.lerpVectors(hand, focus, ramp(s, 0.12, 0.58)), pal.light, cast * 1.55 + echo * 0.75 + snap * 2.1)
      } else {
        seal?.update({ time: s, reveal: ramp(s, 0, 0.34), rot: s * 1.5, fade: 1 - ramp(s, 0.49, 1.32), intensity: 1.15 })
        const sweep = THREE.MathUtils.clamp((s - 0.25) / 1.1, 0, 1)
        const radius = 0.38 + 7 * sweep
        const power = ramp(s, 0.25, 0.34) * (1 - ramp(s, 0.94, 1.37))
        shell?.update(s, radius, power)
        wake?.update({ time: s, progress: 0.45, intensity: power * 1.15, scale: radius * 1.22 })
        rings[0].mesh.rotation.x = -1.41
        rings[0].mesh.position.y = focus.y + 0.1 * s
        rings[0].update({ time: s, reveal: ramp(s, 0.72, 1.22), fade: echo, rot: s * 0.64, scale: 0.55, intensity: 0.52 })
        lock.update({ time: s, progress: 0, intensity: echo * 0.24, scale: 0.54 })
        this.lamp(live, bounce.lerpVectors(hand, floor, 0.36), pal.light, cast * 2.5 + power * 0.55)
      }
      if (!pulsed && s >= (inspect ? 1.32 : 0.25)) {
        pulsed = true
        this.host.impact?.(inspect
          ? { worldPos: focus, duration: 0.46, bubble: 0.27, bubbleRadius: 0.2, flash: 0.065, colorB: pal.core }
          : { worldPos: from.at, duration: 0.64, shockwave: 0.24, chroma: 0.0025, colorWash: 0.028, colorA: pal.primary, colorB: pal.secondary })
      }
    }, () => parts.forEach((part) => part.dispose()))
  }

  // Physical missiles: arrows, sling stones, and thrown knives.
  private missile(from: EffectEnd, to: EffectEnd, element: Element | undefined, kind: "arrow" | Shot) {
    const a = from.at.clone()
    const b = to.intercept ?? to.at
    const d = a.distanceTo(to.at)
    const color = effectColor(element, "steel")
    const lift = d * 0.05
    const pointAt = (t: number, out: THREE.Vector3) => out.lerpVectors(a, b, t).setY(THREE.MathUtils.lerp(a.y, b.y, t) + Math.sin(Math.PI * t) * lift)
    const body = new THREE.Group()
    const objects: THREE.Object3D[] = [body]
    if (kind === "arrow") {
      const wood = new THREE.MeshStandardMaterial({ color: "#6b4a2b", roughness: 0.8 })
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.8, 6), wood)
      shaft.rotation.x = Math.PI / 2
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.09, 6), new THREE.MeshStandardMaterial({ color: "#9aa0a6", metalness: 0.6, roughness: 0.4 }))
      head.rotation.x = Math.PI / 2
      head.position.z = 0.44
      const fletch = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.14), new THREE.MeshStandardMaterial({ color: "#d8d2c4", side: THREE.DoubleSide }))
      fletch.position.z = -0.34
      fletch.rotation.y = Math.PI / 2
      const streak = new THREE.Sprite(this.glow(element ? color : "#fff4dc", element ? 0.9 : 0.35))
      streak.scale.set(0.25, 0.25, 1)
      body.add(shaft, head, fletch, streak)
    } else if (kind === "stone") {
      // A grey stone the size of a walnut, too quick to see but for a faint streak.
      const stone = new THREE.Mesh(new THREE.IcosahedronGeometry(0.03, 1), new THREE.MeshStandardMaterial({ color: "#8a8478", roughness: 0.9 }))
      const streak = new THREE.Sprite(this.glow(element ? color : "#fff4dc", element ? 0.9 : 0.25))
      streak.scale.set(0.18, 0.18, 1)
      body.add(stone, streak)
    } else if (kind === "bolt" || kind === "needle") {
      // A crossbow's short thick bolt, or a blowgun's needle on its tuft.
      const [long, thick] = kind === "bolt" ? [0.42, 0.011] : [0.13, 0.004]
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(thick, thick, long, 6), new THREE.MeshStandardMaterial({ color: "#7a5a38", roughness: 0.8 }))
      const head = new THREE.Mesh(new THREE.ConeGeometry(thick * 2.4, thick * 8, 4), new THREE.MeshStandardMaterial({ color: "#9aa0a6", metalness: 0.6, roughness: 0.4 }))
      shaft.rotation.x = head.rotation.x = Math.PI / 2
      head.position.z = long / 2 + thick * 3
      const tail = new THREE.Mesh(new THREE.ConeGeometry(thick * 3, thick * 9, 5), new THREE.MeshStandardMaterial({ color: "#d8d2c4", roughness: 0.95 }))
      tail.rotation.x = Math.PI / 2
      tail.position.z = -long / 2
      const streak = new THREE.Sprite(this.glow(element ? color : "#fff4dc", element ? 0.9 : 0.3))
      streak.scale.set(0.2, 0.2, 1)
      body.add(shaft, head, tail, streak)
    } else if (kind !== "knife") {
      const projectile = weaponOutline(kind)
      projectile.rotation.x = Math.PI / 2
      if (kind === "handaxe" || kind === "light-hammer") projectile.name = "spin"
      body.add(projectile)
    } else {
      // A knife turning end over end as it flies: a short bright blade on a dark grip, spun about its width.
      const spin = new THREE.Group()
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.005, 0.17), new THREE.MeshStandardMaterial({ color: "#c9ccd1", metalness: 0.9, roughness: 0.25 }))
      blade.position.z = 0.06
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.1, 6), new THREE.MeshStandardMaterial({ color: "#2b2019", roughness: 0.8 }))
      grip.rotation.x = Math.PI / 2
      grip.position.z = -0.07
      spin.add(blade, grip)
      spin.name = "spin"
      const streak = new THREE.Sprite(this.glow(element ? color : "#fff4dc", element ? 0.9 : 0.25))
      streak.scale.set(0.2, 0.2, 1)
      body.add(spin, streak)
    }
    const speed = kind === "arrow" || kind === "bolt" ? 30 : kind === "stone" ? 24 : 18
    const spin = body.getObjectByName("spin")
    const p = new THREE.Vector3()
    const ahead = new THREE.Vector3()
    const trail = from.weapon ? weaponTrace(from.weapon, from, to, kind === "arrow" ? undefined : kind) : null
    if (trail) body.add(trail.mesh)
    trail?.mesh.position.set(0, 0, 0)
    trail?.mesh.rotation.set(0, 0, 0)
    const flight = this.add(Math.max(0.2, d / speed), objects, (t) => {
      trail?.update(t)
      pointAt(t, p)
      from.track?.(p)
      body.position.copy(p)
      pointAt(Math.min(1, t + 0.02), ahead)
      if (ahead.distanceToSquared(p) > 1e-6) body.lookAt(ahead)
      // Three turns a second through the air.
      if (spin) spin.rotation.x = t * Math.max(0.2, d / speed) * Math.PI * 6
    })
    return flight.then((outcome) => {
      if (outcome === "cancelled") return
      to.contact?.()
      this.host.event?.({ type: "effect", kind: "arrow", element, phase: "land", struck: !!to.id, ...this.soundPosition(b), ...(kind !== "arrow" ? { shot: heard(kind) } : {}) })
      return this.impact(to, element, kind === "arrow" ? 0.6 : 0.5)
    })
  }

  // One target per dart, including repeats. All darts arrive together, even across different distances.
  async magicMissile(from: EffectEnd, targets: readonly EffectEnd[], element: Element = "arcane") {
    if (this.disposed || !targets.length) return
    const pal = element === "arcane" ? {
      ...paletteOf(element), core: new THREE.Color("#95dfff"), primary: new THREE.Color("#336bff"),
      secondary: new THREE.Color("#9538ff"), light: "#757aff",
    } : paletteOf(element)
    const origin = from.at
    const range = Math.max(...targets.map((target) => origin.distanceTo(target.at)))
    const flight = THREE.MathUtils.clamp(0.38 + range * 0.033, 0.44, 0.94)
    const release = 0.115
    const arrival = release + flight
    const muzzle = createShockSprite(pal, 2, { scale: 0.5 })
    muzzle.mesh.position.copy(origin)
    const marks = new Map<string | EffectEnd, { target: EffectEnd; pop: ReturnType<typeof createShockSprite> }>()
    const seeds: ParticleSeed[] = []
    const progress = (u: number) => u * (0.65 + 0.35 * u)
    const darts = targets.map((target, i) => {
      const key = target.id ?? target
      if (!marks.has(key)) marks.set(key, { target, pop: createShockSprite(pal, 2, { scale: 0.93 }) })
      const end = marks.get(key)!.pop.mesh.position.copy(target.at)
      const delta = end.clone().sub(origin)
      const spread = THREE.MathUtils.clamp(delta.length() * 0.18, 0.5, 1.2)
      const angle = (i / targets.length) * Math.PI * 2 - 0.72
      const bend = new THREE.Vector3(-delta.z, 0, delta.x).normalize().multiplyScalar(Math.sin(angle) * spread)
      bend.y = Math.max((target.floor ?? 0) + 0.18 - Math.min(origin.y, end.y), 0.2 + spread * Math.cos(angle))
      const start = origin.clone().addScaledVector(bend, 0.46)
      const delay = (i % 3) * 0.028
      const pointAt = (t: number, out: THREE.Vector3) => out.lerpVectors(start, end, t).addScaledVector(bend, 4 * t * (1 - t))
      const count = scaleCount(16, this.tier)
      for (let j = 0; j < count; j++) {
        const u = (j + Math.random()) / count
        const { x, y, z } = pointAt(progress(u), delta)
        seeds.push({ x, y, z, birth: release + delay + u * (flight - delay), life: rng(0.14, 0.32),
          vx: rnd(0.45), vy: rnd(0.68), vz: rnd(0.45), size0: rng(0.035, 0.078), size1: 0.005, spin: rnd(3), kind: 2 })
      }
      const head = createDart(pal)
      const glow = createShockSprite(pal, 1, { scale: 0.36 })
      const ribbon = createSpellRibbon(pal, { seed: i })
      return { head, glow, ribbon, start, end, bend, delay, pointAt }
    })
    const stars = createParticleCloud(seeds, pal, { ...this.physics(from), emissive: 2.1 })
    const parts = [muzzle, stars, ...darts.flatMap((d) => [d.head, d.glow, d.ribbon]), ...Array.from(marks.values(), (m) => m.pop)]
    const ahead = new THREE.Vector3()
    let landed = false
    this.host.event?.({ type: "effect", kind: "bolt", element, phase: "start", struck: true, ...this.soundPosition(origin) })
    await this.add(arrival + 0.36, parts.map((p) => p.mesh), (_, _dt, live) => {
      const s = live.t
      const impact = THREE.MathUtils.clamp((s - arrival) / 0.36, 0, 1)
      muzzle.update({ time: s, progress: Math.min(1, s / 0.24), intensity: 1.25 })
      stars.update(s, { viewportH: this.viewportH })
      for (const { target, pop } of marks.values()) {
        const at = pop.mesh.position
        if (!landed) at.copy(target.source?.() ?? target.at)
        pop.update({ time: s, progress: impact, intensity: s < arrival ? 0 : 1.8 })
        if (!landed && s >= arrival) {
          target.contact?.()
          this.burstLight(at, element, { color: pal.light, scale: 0.9, duration: 0.48 })
          if (target.id) this.host.hit(target.id, pal.light, 0.75)
          this.host.event?.({ type: "effect", kind: "bolt", element, phase: "land", struck: !!target.id, ...this.soundPosition(at) })
        }
      }
      landed = s >= arrival
      for (const { head, glow, ribbon, start, end, bend, delay, pointAt } of darts) {
        const snap = THREE.MathUtils.smoothstep(s, delay, delay + 0.054)
        const u = THREE.MathUtils.clamp((s - release - delay) / (flight - delay), 0, 1)
        const t = progress(u)
        const p = pointAt(t, head.mesh.position)
        if (head === darts[0].head && s <= arrival) from.track?.(p)
        // The derivative of the same quadratic the ribbon draws, including the final turn into the mark.
        ahead.subVectors(end, start).addScaledVector(bend, 4 * (1 - 2 * t)).add(p)
        head.mesh.lookAt(ahead)
        head.mesh.visible = !landed
        head.mesh.scale.setScalar(snap * (1 - THREE.MathUtils.smoothstep(t, 0.88, 1)))
        glow.mesh.position.copy(p)
        glow.update({ time: s, progress: t, intensity: landed ? 0 : 0.55 * snap })
        ribbon.set({ a: start, b: end, bend, time: s, power: 0.93 * (1 - impact), head: t,
          tail: Math.max(0, t - 0.54 + impact * 1.4), wide0: 0.009, wide1: 0.062, wave: 0.004, turbulence: 0.4 })
      }
      this.lamp(live, darts[0].head.mesh.position, pal.light, landed ? 4 * (1 - impact) ** 2 : 2.2)
    }, () => parts.forEach((part) => part.dispose()))
  }

  // Elemental spell bolt: muzzle pop, plasma/crystal/arc head, scrolling ribbon wake, and GPU particle trail.
  private spellBolt(from: EffectEnd, to: EffectEnd, element?: Element) {
    const el: Element = element ?? "arcane"
    const pal = paletteOf(el)
    const a = from.at.clone()
    const b = to.intercept ?? to.at
    const d = Math.max(0.2, a.distanceTo(to.at))
    const D = Math.max(0.22, d / 14.5)
    const lift = d * 0.055
    const pointAt = (t: number, out: THREE.Vector3) => out.lerpVectors(a, b, t).setY(THREE.MathUtils.lerp(a.y, b.y, t) + 4 * t * (1 - t) * lift)
    const dir = b.clone().sub(a).normalize()

    const disposers: (() => void)[] = []
    const objects: THREE.Object3D[] = []

    // Caster muzzle pop
    const muzzle = createShockSprite(pal, 2, { scale: 0.52 })
    muzzle.mesh.position.copy(a)
    objects.push(muzzle.mesh)
    disposers.push(() => muzzle.dispose())

    // Head: crystal ice lance for frost, plasma orb + micro-arc for lightning, plasma/void knot for the rest
    const headOrb = createShockSprite(pal, 1, { scale: el === "frost" ? 0.42 : el === "fire" ? 0.62 : 0.54 })
    objects.push(headOrb.mesh)
    disposers.push(() => headOrb.dispose())

    let lance: { mesh: THREE.Mesh; dispose: () => void } | null = null
    if (el === "frost") {
      lance = createCrystalLance(pal)
      objects.push(lance.mesh)
      disposers.push(() => lance!.dispose())
    }

    let boltArc: LightningBoltHandle | null = null
    if (el === "lightning") {
      boltArc = createLightningBolt(pal, { branches: 2, subBranches: 1 })
      objects.push(boltArc.mesh)
      disposers.push(() => boltArc!.dispose())
    }

    // Comet ribbon wake along the arc
    const ribbon = createSpellRibbon(pal, { helix: el === "arcane" || el === "radiant" || el === "nature" })
    objects.push(ribbon.mesh)
    disposers.push(() => ribbon.dispose())

    // Shed trail particles born along the flight path at u * D
    const count = scaleCount(44, this.tier, 14)
    const seeds: ParticleSeed[] = []
    const tmp = new THREE.Vector3()
    for (let i = 0; i < count; i++) {
      const u = (i + Math.random()) / count
      pointAt(u, tmp)
      const jitter = 0.08
      const ox = tmp.x + rnd(jitter)
      const oy = tmp.y + rnd(jitter)
      const oz = tmp.z + rnd(jitter)
      const birth = u * D * 0.94
      const life = rng(0.18, 0.36)
      if (el === "fire") {
        const roll = Math.random()
        if (roll < 0.38) {
          seeds.push({ x: ox, y: oy, z: oz, birth, vx: -dir.x * rng(0.3, 1.1) + rnd(0.45), vy: rng(0.4, 1.3), vz: -dir.z * rng(0.3, 1.1) + rnd(0.45), life: rng(0.16, 0.28), size0: rng(0.16, 0.26), size1: rng(0.05, 0.12), kind: 0 })
        } else if (roll < 0.78) {
          seeds.push({ x: ox, y: oy, z: oz, birth, vx: -dir.x * rng(0.6, 2.2) + rnd(1.2), vy: rng(0.2, 1.5), vz: -dir.z * rng(0.6, 2.2) + rnd(1.2), life: rng(0.2, 0.4), size0: rng(0.02, 0.036), size1: 0.008, spin: 0.035, kind: 1 })
        } else {
          seeds.push({ x: ox, y: oy, z: oz, birth, vx: rnd(0.35), vy: rng(0.4, 0.9), vz: rnd(0.35), life: rng(0.26, 0.42), size0: 0.12, size1: rng(0.3, 0.45), kind: 4 })
        }
      } else if (el === "frost") {
        const isMist = Math.random() < 0.4
        seeds.push({
          x: ox,
          y: oy,
          z: oz,
          birth,
          vx: rnd(0.45),
          vy: isMist ? rng(-0.5, -0.1) : rng(-0.2, 0.5),
          vz: rnd(0.45),
          life: isMist ? rng(0.24, 0.42) : rng(0.18, 0.34),
          size0: isMist ? 0.12 : rng(0.05, 0.09),
          size1: isMist ? 0.34 : 0.015,
          kind: isMist ? 4 : 2,
        })
      } else if (el === "lightning") {
        const isSpark = Math.random() < 0.72
        seeds.push({
          x: ox,
          y: oy,
          z: oz,
          birth,
          vx: rnd(2.2) - dir.x * 0.6,
          vy: rnd(1.8),
          vz: rnd(2.2) - dir.z * 0.6,
          life: rng(0.12, 0.26),
          size0: isSpark ? rng(0.018, 0.032) : rng(0.06, 0.12),
          size1: 0.008,
          spin: 0.03,
          kind: isSpark ? 1 : 3,
        })
      } else if (el === "nature") {
        const isLeaf = Math.random() < 0.55
        seeds.push({
          x: ox,
          y: oy,
          z: oz,
          birth,
          vx: rnd(0.85) - dir.x * 0.4,
          vy: rng(-0.2, 0.8),
          vz: rnd(0.85) - dir.z * 0.4,
          life: rng(0.22, 0.4),
          size0: isLeaf ? rng(0.06, 0.1) : rng(0.05, 0.1),
          size1: isLeaf ? rng(0.05, 0.08) : 0.015,
          kind: isLeaf ? 5 : 3,
        })
      } else if (el === "shadow") {
        const isDark = Math.random() < 0.58
        seeds.push({
          x: ox,
          y: oy,
          z: oz,
          birth,
          vx: rnd(0.55) - dir.x * 0.3,
          vy: rng(-0.15, 0.55),
          vz: rnd(0.55) - dir.z * 0.3,
          life: rng(0.24, 0.42),
          size0: isDark ? 0.14 : rng(0.06, 0.11),
          size1: isDark ? 0.38 : 0.02,
          kind: isDark ? 4 : 3,
        })
      } else {
        // radiant & arcane
        const isStar = Math.random() < 0.58
        seeds.push({
          x: ox,
          y: oy,
          z: oz,
          birth,
          vx: rnd(0.95) - dir.x * 0.4,
          vy: rng(-0.1, 0.85),
          vz: rnd(0.95) - dir.z * 0.4,
          life,
          size0: isStar ? rng(0.055, 0.105) : rng(0.02, 0.035),
          size1: 0.012,
          spin: isStar ? rnd(3) : 0.03,
          kind: isStar ? 2 : 1,
        })
      }
    }
    const cloud = createParticleCloud(seeds, pal, {
      ...this.physics(to),
      gravity: el === "fire" ? -0.4 : el === "frost" ? 0.6 : 0.3,
      drag: 1.6,
      curl: el === "lightning" ? 0.15 : 0.35,
      emissive: el === "shadow" ? 1.5 : 1.9,
      useFireRamp: el === "fire",
      puffOpacity: el === "shadow" ? 0.72 : 0.42,
      smokeDarken: el === "fire" || el === "shadow",
    })
    objects.push(cloud.mesh)
    disposers.push(() => cloud.dispose())

    const p = new THREE.Vector3()
    const ahead = new THREE.Vector3()
    const tailPos = new THREE.Vector3()
    const baseSeed = Math.random() * 100

    const flight = this.add(
      D,
      objects,
      (t, _dt, self) => {
        const s = t * D
        pointAt(t, p)
        from.track?.(p)
        headOrb.mesh.position.copy(p)
        headOrb.update({ time: s, progress: t, intensity: 1.65 * (1 - 0.15 * t) })

        if (lance) {
          lance.mesh.position.copy(p)
          pointAt(Math.min(1, t + 0.03), ahead)
          if (ahead.distanceToSquared(p) > 1e-6) {
            lance.mesh.lookAt(ahead)
            lance.mesh.rotateX(Math.PI / 2)
            lance.mesh.rotateY(s * 9)
          }
        }

        if (boltArc) {
          pointAt(Math.max(0, t - 0.28), tailPos)
          const step = Math.floor(s / 0.06)
          boltArc.set({
            a: tailPos,
            b: p,
            reveal: 1,
            intensity: 1.75,
            width: 0.026,
            jag: 0.16,
            seed: baseSeed + step * 13.7,
            branchSeed: baseSeed + 4.3 + step * 7.1,
            viewportH: this.viewportH,
          })
        }

        const mp = Math.min(1, s / 0.18)
        muzzle.update({ time: s, progress: mp, intensity: mp < 1 ? 1.5 : 0 })

        ribbon.set({
          a,
          b,
          time: s,
          power: el === "lightning" ? 0.55 : 1.3,
          tail: Math.max(0, t - 0.24),
          head: Math.min(1, t + 0.005),
          wide0: 0.018,
          wide1: el === "fire" ? 0.18 : 0.12,
          lift,
          wave: el === "fire" ? 0.035 : 0.018,
          flowSpeed: el === "fire" ? 12 : 9.5,
          helixRadius: 0.08,
        })

        cloud.update(s, { alpha: 1, viewportH: this.viewportH })
        this.lamp(self, p, pal.light, 2.8)
      },
      () => {
        for (const fn of disposers) fn()
      }
    )

    return flight.then((outcome) => {
      if (outcome === "cancelled") return
      this.host.event?.({ type: "effect", kind: "bolt", element, phase: "land", struck: !!to.id, ...this.soundPosition(b) })
      to.contact?.()
      if (to.intercept) {
        this.burstLight(b, el, { color: pal.light, scale: 0.72, duration: 0.42 })
        this.host.impact?.({ worldPos: b, duration: 0.2, shockwave: 0.1, flash: 0.08, chroma: 0.001, colorB: pal.core })
        return
      }
      return this.burst(to, element, 0.62)
    })
  }

  // Elemental beam: branching GPU lightning for lightning; dual-stream scrolling ribbon, upright cast sigils,
  // 3D frost shards, and element-tailored GPU particle clouds for all other elements.
  private beam(from: EffectEnd, to: EffectEnd, element?: Element) {
    const el: Element = element ?? "arcane"
    const pal = paletteOf(el)
    const color = effectColor(element, "arcane")
    const D = 1.35
    const ARRIVE = 0.18
    // From the caster's hand, or in front of their chest, to the near side of the target's, not from body to body.
    const flat = to.at.clone().sub(from.at).setY(0)
    const reach = flat.length()
    if (reach > 1e-4) flat.normalize()
    const a = from.at.clone().addScaledVector(flat, from.hand ? 0.05 : Math.min(0.3, reach * 0.2))
    const b = to.intercept ?? to.at.clone().addScaledVector(flat, -Math.min(0.22, reach * 0.15))
    const dir = b.clone().sub(a)
    const len = Math.max(0.2, dir.length())
    dir.normalize()

    const disposers: (() => void)[] = []
    const objects: THREE.Object3D[] = []
    const budget = tierBudget(this.tier)
    const baseSeed = Math.random() * 100

    // Caster muzzle charge orb
    const muzzleOrb = createShockSprite(pal, 1, { scale: 0.44 })
    muzzleOrb.mesh.position.copy(a)
    objects.push(muzzleOrb.mesh)
    disposers.push(() => muzzleOrb.dispose())

    // Target impact plasma pop (triggered at ARRIVE)
    const impactPop = createShockSprite(pal, 2, { scale: 1.05 })
    impactPop.mesh.position.copy(b)
    objects.push(impactPop.mesh)
    disposers.push(() => impactPop.dispose())

    // Upright casting sigil at the caster's hand for arcane, radiant, and shadow beams
    const castSigil = el === "arcane" || el === "radiant" || el === "shadow" ? createGroundMark(pal, { upright: true, radius: 0.56, intensity: 1.45 }) : null
    if (castSigil) {
      castSigil.mesh.position.copy(a)
      castSigil.mesh.lookAt(b)
      objects.push(castSigil.mesh)
      disposers.push(() => castSigil.dispose())
    }

    // Ground mark under the target for elemental beams that scorch/freeze/bloom/hex the earth
    const targetGround =
      el === "fire" || el === "frost" || el === "lightning" || el === "shadow" || el === "nature"
        ? createGroundMark(pal, { radius: el === "frost" ? 1.15 : 1.05, intensity: 1.3 })
        : null
    if (targetGround) {
      targetGround.mesh.position.set(b.x, this.ground(to) + 0.035, b.z)
      objects.push(targetGround.mesh)
      disposers.push(() => targetGround.dispose())
    }

    // Main channel: branching GPU lightning for lightning, scrolling dual-stream ribbon for all other elements
    let mainBolt: LightningBoltHandle | null = null
    let auxBolt: LightningBoltHandle | null = null
    let ribbon: ReturnType<typeof createSpellRibbon> | null = null
    if (el === "lightning") {
      mainBolt = createLightningBolt(pal, { branches: budget.branches, subBranches: budget.subBranches })
      auxBolt = createLightningBolt(pal, { branches: Math.max(2, Math.floor(budget.branches / 2)), subBranches: 1 })
      objects.push(mainBolt.mesh, auxBolt.mesh)
      disposers.push(
        () => mainBolt!.dispose(),
        () => auxBolt!.dispose()
      )
    } else {
      ribbon = createSpellRibbon(pal, { helix: el === "arcane" || el === "radiant" || el === "nature" || el === "shadow", seed: baseSeed })
      objects.push(ribbon.mesh)
      disposers.push(() => ribbon!.dispose())
    }

    // 3D faceted ice shards along the frost ray and shattering at the target
    let shardBurst: ReturnType<typeof createShardBurst> | null = null
    if (el === "frost") {
      const nAlong = Math.max(8, Math.round(22 * budget.shards))
      const nImpact = Math.max(8, Math.round(18 * budget.shards))
      const shardSeeds: ShardSeed[] = []
      for (let i = 0; i < nAlong; i++) {
        const u = Math.random()
        const px = a.x + dir.x * u * len + rnd(0.08)
        const py = a.y + dir.y * u * len + rnd(0.08)
        const pz = a.z + dir.z * u * len + rnd(0.08)
        shardSeeds.push({ x: px, y: py, z: pz, birth: u * ARRIVE + rng(0, 0.2), vx: rnd(0.7) + dir.x * 0.4, vy: rng(0.1, 0.7), vz: rnd(0.7) + dir.z * 0.4, life: rng(0.45, 0.85), size: rng(0.07, 0.15) })
      }
      for (let i = 0; i < nImpact; i++) {
        const v = new THREE.Vector3(rnd(1), rng(0.1, 1.1), rnd(1)).normalize().multiplyScalar(rng(1.2, 2.8)).addScaledVector(dir, 0.6)
        shardSeeds.push({ x: b.x, y: b.y, z: b.z, birth: ARRIVE + rng(0, 0.14), vx: v.x, vy: v.y, vz: v.z, life: rng(0.55, 0.95), size: rng(0.09, 0.18) })
      }
      shardBurst = createShardBurst(shardSeeds, pal, { ...this.physics(to), gravity: 4.2 })
      objects.push(shardBurst.mesh)
      disposers.push(() => shardBurst!.dispose())
    }

    // Element-tailored GPU particle cloud along the beam and erupting at the target
    const nCloud = scaleCount(68, this.tier, 20)
    const seeds: ParticleSeed[] = []
    for (let i = 0; i < nCloud; i++) {
      const atTarget = i >= nCloud * 0.48
      const u = atTarget ? 1 : Math.random()
      const ox = (atTarget ? b.x : a.x + dir.x * u * len) + rnd(atTarget ? 0.14 : 0.1)
      const oy = (atTarget ? b.y : a.y + dir.y * u * len) + rnd(atTarget ? 0.14 : 0.1)
      const oz = (atTarget ? b.z : a.z + dir.z * u * len) + rnd(atTarget ? 0.14 : 0.1)
      const birth = atTarget ? ARRIVE + rng(0, 0.58) : u * ARRIVE + rng(0, 0.5)
      const spray = atTarget ? rng(0.9, 2.4) : rng(0.25, 0.9)
      const vx = rnd(spray) + (atTarget ? -dir.x * 0.4 : dir.x * 0.6)
      const vy = rnd(spray * 0.8) + (el === "fire" ? 1.1 : el === "frost" ? -0.35 : 0.35)
      const vz = rnd(spray) + (atTarget ? -dir.z * 0.4 : dir.z * 0.6)

      if (el === "fire") {
        const roll = Math.random()
        if (roll < 0.42) {
          seeds.push({ x: ox, y: oy, z: oz, birth, vx: vx * 0.55, vy: rng(0.6, 1.8), vz: vz * 0.55, life: rng(0.28, 0.52), size0: rng(0.18, 0.32), size1: rng(0.08, 0.16), kind: 0 })
        } else if (roll < 0.8) {
          seeds.push({ x: ox, y: oy, z: oz, birth, vx: vx * 1.15, vy: rng(0.5, 2.0), vz: vz * 1.15, life: rng(0.35, 0.72), size0: rng(0.022, 0.042), size1: 0.008, spin: 0.04, kind: 1 })
        } else {
          seeds.push({ x: ox, y: oy + 0.1, z: oz, birth: birth + 0.06, vx: rnd(0.45), vy: rng(0.5, 1.2), vz: rnd(0.45), life: rng(0.5, 0.85), size0: 0.18, size1: rng(0.45, 0.68), kind: 4 })
        }
      } else if (el === "frost") {
        const isMist = Math.random() < 0.44
        seeds.push({
          x: ox,
          y: oy,
          z: oz,
          birth,
          vx: vx * (isMist ? 0.35 : 0.6),
          vy: isMist ? rng(-0.55, -0.1) : rng(-0.25, 0.35),
          vz: vz * (isMist ? 0.35 : 0.6),
          life: isMist ? rng(0.55, 0.95) : rng(0.4, 0.85),
          size0: isMist ? 0.18 : rng(0.05, 0.1),
          size1: isMist ? rng(0.46, 0.68) : 0.015,
          kind: isMist ? 4 : 2,
        })
      } else if (el === "lightning") {
        const isSpark = Math.random() < 0.76
        seeds.push({
          x: ox,
          y: oy,
          z: oz,
          birth,
          vx: vx * 1.45,
          vy: rng(-0.5, 2.1),
          vz: vz * 1.45,
          life: rng(0.22, 0.52),
          size0: isSpark ? rng(0.02, 0.036) : rng(0.07, 0.14),
          size1: 0.008,
          spin: 0.032,
          kind: isSpark ? 1 : 3,
        })
      } else if (el === "nature") {
        const roll = Math.random()
        if (roll < 0.52) {
          seeds.push({ x: ox, y: oy, z: oz, birth, vx: vx * 0.75, vy: rng(0.05, 1.1), vz: vz * 0.75, life: rng(0.48, 0.9), size0: rng(0.065, 0.11), size1: rng(0.05, 0.09), kind: 5 })
        } else {
          seeds.push({ x: ox, y: oy, z: oz, birth, vx: vx * 0.55, vy: rng(0.2, 0.95), vz: vz * 0.55, life: rng(0.45, 0.82), size0: rng(0.055, 0.11), size1: 0.015, kind: roll < 0.78 ? 3 : 2 })
        }
      } else if (el === "shadow") {
        const isDark = Math.random() < 0.54
        seeds.push({
          x: ox,
          y: oy,
          z: oz,
          birth,
          vx: vx * 0.45,
          vy: rng(-0.2, 0.75),
          vz: vz * 0.45,
          life: rng(0.5, 0.92),
          size0: isDark ? 0.18 : rng(0.065, 0.13),
          size1: isDark ? rng(0.48, 0.72) : 0.02,
          kind: isDark ? 4 : 3,
        })
      } else {
        // radiant & arcane
        const isStar = Math.random() < 0.55
        seeds.push({
          x: ox,
          y: oy,
          z: oz,
          birth,
          vx: vx * (isStar ? 0.65 : 1.1),
          vy: rng(0.05, 1.25),
          vz: vz * (isStar ? 0.65 : 1.1),
          life: rng(0.38, 0.8),
          size0: isStar ? rng(0.06, 0.12) : rng(0.02, 0.036),
          size1: 0.012,
          spin: isStar ? rnd(3) : 0.032,
          kind: isStar ? 2 : 1,
        })
      }
    }
    const cloud = createParticleCloud(seeds, pal, {
      ...this.physics(to),
      gravity: el === "lightning" ? 3.2 : el === "fire" ? -0.35 : el === "frost" ? 0.45 : 0.5,
      drag: el === "lightning" ? 1.8 : 1.25,
      curl: el === "lightning" ? 0.15 : 0.38,
      emissive: el === "shadow" ? 1.65 : 1.9,
      useFireRamp: el === "fire",
      puffOpacity: el === "shadow" ? 0.76 : 0.46,
      smokeDarken: el === "fire" || el === "shadow",
    })
    objects.push(cloud.mesh)
    disposers.push(() => cloud.dispose())

    const tipPos = new THREE.Vector3()
    let struck = false

    return this.add(
      D,
      objects,
      (t, _dt, self) => {
        const s = t * D
        const head = ease(THREE.MathUtils.clamp(s / ARRIVE, 0, 1))
        const tail = ease(THREE.MathUtils.clamp((t - 0.58) / 0.3, 0, 1))
        const k = 1 - THREE.MathUtils.clamp((t - 0.72) / 0.25, 0, 1)
        const flicker = 1 + 0.14 * Math.sin(s * 47) + 0.07 * Math.sin(s * 113)

        if (mainBolt && auxBolt) {
          // Discrete stepped restrike seeds driven strictly by dt-accumulated `s`
          const strikeIdx = Math.floor(s / 0.19)
          const subIdx = Math.floor(s / 0.11)
          const res = THREE.MathUtils.clamp((t - 0.64) / 0.34, 0, 1)
          const boltPower = (t < 0.72 ? 2.15 : 2.15 * (1 - (t - 0.72) / 0.28)) * (0.82 + 0.28 * Math.abs(Math.sin(s * 54)))
          mainBolt.set({
            a,
            b,
            reveal: Math.min(1, s / 0.14),
            intensity: boltPower,
            width: 0.034,
            jag: 0.09,
            seed: baseSeed + strikeIdx * 17.3,
            branchSeed: baseSeed + 5.1 + subIdx * 11.9,
            residual: res,
            branchLevel: 0.9,
            viewportH: this.viewportH,
          })
          auxBolt.set({
            a,
            b,
            reveal: Math.min(1, s / 0.16),
            intensity: boltPower * 0.58 * (1 - res),
            width: 0.02,
            jag: 0.135,
            seed: baseSeed + 41.7 + subIdx * 9.3,
            branchSeed: baseSeed + 83.2 + strikeIdx * 13.1,
            residual: res,
            branchLevel: 0.58,
            viewportH: this.viewportH,
          })
        } else if (ribbon) {
          ribbon.set({
            a,
            b,
            time: s,
            power: 1.55 * k * flicker,
            tail,
            head,
            wide0: el === "fire" ? 0.1 : 0.075,
            wide1: el === "fire" ? 0.34 : 0.24,
            lift: 0,
            wave: el === "fire" ? 0.055 : 0.025,
            flowSpeed: el === "fire" ? 12 : 9.5,
            turbulence: el === "fire" ? 1.3 : 1.0,
            helixRadius: 0.15,
          })
        }

        muzzleOrb.update({ time: s, progress: t, intensity: 1.45 * k * (1 - tail) * flicker })
        if (castSigil) {
          castSigil.update({
            time: s,
            reveal: Math.min(1, s / 0.22),
            fade: k * (1 - tail * 0.85),
            rot: s * 1.15,
          })
        }
        if (targetGround) {
          const gt = Math.max(0, s - ARRIVE)
          targetGround.update({
            time: s,
            reveal: Math.min(1, gt / 0.28),
            fade: s < ARRIVE ? 0 : fade(gt / (D - ARRIVE), 0.1, 0.52),
            rot: s * 0.45,
            heat: 1 - THREE.MathUtils.clamp(gt / (D - ARRIVE), 0, 1) * 0.75,
          })
        }

        const popP = s < ARRIVE ? 0 : Math.min(1, (s - ARRIVE) / 0.42)
        impactPop.update({ time: s, progress: popP, intensity: s < ARRIVE || popP >= 1 ? 0 : 1.85 })

        shardBurst?.update(s)
        cloud.update(s, { alpha: 1, viewportH: this.viewportH })

        tipPos.copy(a).addScaledVector(dir, head * len)
        this.lamp(self, tipPos, pal.light, 3.6 * k * flicker)

        if (!struck && head >= 1) {
          struck = true
          this.burstLight(b, el, { color: pal.light, scale: 1.05 })
          if (!to.intercept) {
            this.host.aftermath?.({
              element: el,
              at: [b.x, this.ground(to), b.z],
              radius: el === "frost" ? 1.25 : 1.15,
              duration: 4.5,
              intensity: 0.9,
              major: false,
            })
          }
          if (!this.beforeVfx) this.host.impact?.({ worldPos: b, duration: 0.32, shockwave: 0.18, flash: 0.12, chroma: 0.0016, colorB: pal.core })
          to.contact?.()
          if (to.id) this.host.hit(to.id, color, 0.9)
        }
      },
      () => {
        for (const fn of disposers) fn()
      }
    )
  }

  // Keep the streak, detonation and falling embers on one cancellable clock.
  private async fireball(from: EffectEnd, to: EffectEnd) {
    const a = from.at.clone(), b = to.at.clone()
    const floor = this.ground(to)
    const flight = Math.min(.58, .18 + a.distanceTo(b) / 58)
    const pal = paletteOf("fire")
    const volume = createFireballVolume(this.tier)
    const streak = createSpellRibbon(pal)
    const bed = createGroundGlow("#ff5914", { radius: 2.4, fill: .35, band: .1, grain: .86, wobble: .68 })
    bed.mesh.position.set(b.x, floor + .025, b.z)
    const seeds: ParticleSeed[] = []
    const trail = scaleCount(68, this.tier)
    for (let i = 0; i < trail; i++) {
      const u = i / trail
      const p = a.clone().lerp(b, u)
      if (i % 2 === 0) seeds.push({ x: p.x, y: p.y, z: p.z, birth: u * flight,
        vx: rnd(.5), vy: rng(.4, 1.5), vz: rnd(.5), kind: 0, life: rng(.08, .19), size0: rng(.045, .105), size1: .012 })
      seeds.push({ x: p.x, y: p.y, z: p.z, birth: u * flight, vx: rnd(.9), vy: rnd(1.15), vz: rnd(.9),
        kind: 1, life: rng(.12, .41), size0: rng(.006, .021), size1: .002, spin: .05 })
    }
    for (let i = 0; i < scaleCount(340, this.tier); i++) {
      const angle = rng(0, Math.PI * 2), y = rng(-.6, 1)
      const speed = rng(5, 21), radial = speed * Math.sqrt(1 - y * y)
      seeds.push({ x: b.x, y: b.y, z: b.z, birth: flight + rng(0, .18), vx: Math.cos(angle) * radial, vy: speed * y, vz: Math.sin(angle) * radial,
        kind: 1, life: rng(.38, 1.84), size0: rng(.008, .034), size1: .004, spin: rng(.012, .044) })
    }
    const sparks = createParticleCloud(seeds, pal, { floorY: floor, gravity: 9.8, drag: 3.4, emissive: 3.6, useFireRamp: true })
    const flames: ParticleSeed[] = []
    for (const p of this.host.flammables ?? []) {
      if (p.distanceToSquared(b) > FIREBALL_RADIUS ** 2) continue
      const count = scaleCount(24, this.tier)
      const ignition = flight + .08 + .24 * p.distanceTo(b) / FIREBALL_RADIUS
      for (let i = 0; i < count; i++) {
        flames.push({ x: p.x + rnd(.14), y: p.y + .06, z: p.z + rnd(.14),
          birth: ignition + (1.46 - ignition + flight) * i / count, life: rng(.42, .58), kind: 0,
          vx: rnd(.32), vy: rng(.85, 1.66), vz: rnd(.32), size0: rng(.21, .39), size1: .055 })
      }
    }
    const burns = flames.length ? createParticleCloud(flames, pal, { useFireRamp: true, curl: .18 }) : null
    if (burns) burns.mesh.name = "fireball:ignition"
    const layers = [volume, streak, bed, sparks, ...(burns ? [burns] : [])]
    const cue = (phase: "start" | "land", at: THREE.Vector3) => this.host.event?.({
      type: "effect", kind: "burst", spell: "fireball", element: "fire", phase, struck: !!to.id, ...this.soundPosition(at),
    })
    cue("start", a)
    let landed = false
    await this.add(flight + 2.04, layers.map(l => l.mesh), (_, _dt, live) => {
      const t = live.t, age = t - flight
      const head = volume.mesh.position.lerpVectors(a, b, Math.min(1, t / flight))
      volume.update(age)
      streak.mesh.visible = age < .14
      if (streak.mesh.visible) streak.set({
        a, b, time: t, head: Math.min(1, t / flight), tail: Math.max(0, (t - .18) / flight),
        wide0: .035, wide1: .134, power: 4.8 * (1 - Math.max(0, age) / .14), turbulence: 1.4, wave: .007,
      })
      sparks.update(t, { viewportH: this.viewportH })
      burns?.update(t, { viewportH: this.viewportH })
      bed.mesh.visible = age >= 0 && age < 1
      if (age < 0) {
        from.track?.(head)
        this.lamp(live, head, "#ff9d42", 3.4)
        return
      }
      if (!landed) {
        landed = true
        to.contact?.()
        if (to.id) this.host.hit(to.id, pal.light, .85)
        cue("land", b)
        this.burstLight(b, "fire", { color: "#ff852b", peak: 48, distance: 16, duration: 0.8 })
        this.host.aftermath?.({
          element: "fire",
          at: [b.x, floor, b.z],
          radius: 2.5,
          duration: 7.5,
          intensity: 1.2,
          major: true,
        })
        this.host.impact?.({ worldPos: b, duration: .63, shockwave: .63, heatHaze: .88, flash: .15, chroma: .003 })
      }
      if (bed.mesh.visible) bed.update({ time: age, strength: 1.35 * (1 - age) ** 2, front: groundSpread(age / .36) })
      this.lamp(live, b, "#ff7a22", 6 * Math.exp(-age * 2.1))
    }, () => layers.forEach(layer => layer.dispose()))
  }

  // Fire burst (adapted from The Lost Storm fire-look.ts + fire-burst.ts + ground-light.ts, MIT):
  // organic FBM glowing fire bed, expanding golden flare ring, and rising clumps of hot flame & ember dots.
  private fireBurst(at: EffectEnd, scale = 1) {
    const pal = paletteOf("fire")
    const color = effectColor("fire", "steel")
    const center = at.at.clone()
    const floor = this.ground(at)
    const D = 1.05
    const radius = 1.35 * scale
    const disposers: (() => void)[] = []
    const objects: THREE.Object3D[] = []

    const fireBed = createGroundGlow("#ff7a1f", {
      radius: 1.4 * scale,
      fill: 0.35,
      band: 0.7,
      width: 0.4 * scale,
      wobble: 0.45 * scale,
      grain: 0.65,
    })
    fireBed.mesh.position.set(center.x, this.ground(at) + 0.035, center.z)
    objects.push(fireBed.mesh)
    disposers.push(() => fireBed.dispose())

    const flareRing = createGroundGlow("#ffd088", {
      radius: 1.55 * scale,
      fill: 0.18,
      band: 1.0,
      width: 0.26 * scale,
      wobble: 0.14 * scale,
    })
    flareRing.mesh.position.set(center.x, this.ground(at) + 0.05, center.z)
    objects.push(flareRing.mesh)
    disposers.push(() => flareRing.dispose())

    const fireCloudPal: ElementPalette = {
      ...pal,
      dark: new THREE.Color("#ff6a1f"),
      primary: new THREE.Color("#ffb347"),
      core: new THREE.Color("#ffe2a6"),
    }
    const seeds: ParticleSeed[] = []
    const nFlareClumps = Math.max(5, Math.round(scaleCount(12, this.tier, 5)))
    for (let c = 0; c < nFlareClumps; c++) {
      const ang = ((c + Math.random() * 0.8) / nFlareClumps) * Math.PI * 2
      const reach = radius * (0.28 + 0.72 * Math.random())
      const sx = center.x + Math.sin(ang) * reach
      const sz = center.z + Math.cos(ang) * reach
      for (let k = 0; k < 4; k++) {
        const a = Math.random() * Math.PI * 2
        const spd = rng(0.3, 1.4) * scale
        const s0 = rng(0.24, 0.42) * scale
        seeds.push({
          x: sx + rnd(0.22 * scale),
          y: floor + 0.18 + rnd(0.1 * scale),
          z: sz + rnd(0.22 * scale),
          birth: rng(0, 0.08),
          vx: Math.sin(a) * spd,
          vy: rng(1.8, 3.6) * scale,
          vz: Math.cos(a) * spd,
          life: rng(0.35, 0.65),
          size0: s0,
          size1: s0 * 0.35,
          kind: 6,
          seed: Math.random() < 0.55 ? rng(0.55, 0.95) : rng(0.05, 0.45),
        })
      }
    }
    const lickSteps = Math.max(8, Math.round(scaleCount(18, this.tier, 8)))
    for (let step = 0; step < lickSteps; step++) {
      const birth = (step / lickSteps) * 0.65
      const ang = Math.random() * Math.PI * 2
      const reach = radius * (0.68 + 0.32 * Math.random())
      const sx = center.x + Math.sin(ang) * reach
      const sz = center.z + Math.cos(ang) * reach
      for (let k = 0; k < 3; k++) {
        const a = Math.random() * Math.PI * 2
        const spd = rng(0.1, 0.6) * scale
        const s0 = rng(0.16, 0.32) * scale
        seeds.push({
          x: sx + rnd(0.18 * scale),
          y: floor + 0.14 + rnd(0.08 * scale),
          z: sz + rnd(0.18 * scale),
          birth,
          vx: Math.sin(a) * spd,
          vy: rng(1.5, 2.9) * scale,
          vz: Math.cos(a) * spd,
          life: rng(0.3, 0.52),
          size0: s0,
          size1: s0 * 0.35,
          kind: 6,
          seed: rng(0.15, 0.72),
        })
      }
      if (Math.random() < 0.7) {
        const a = Math.random() * Math.PI * 2
        const spd = rng(0.2, 0.9) * scale
        const es = rng(0.045, 0.085) * scale
        seeds.push({
          x: sx + rnd(0.3 * scale),
          y: floor + 0.15,
          z: sz + rnd(0.3 * scale),
          birth,
          vx: Math.sin(a) * spd,
          vy: rng(2.0, 3.8) * scale,
          vz: Math.cos(a) * spd,
          life: rng(0.6, 1.0),
          size0: es,
          size1: es * 0.35,
          kind: 6,
          seed: rng(0.75, 1.0),
        })
      }
    }
    // Keep the clump distribution and eruption timing. The trailing puffs
    // expand into the space left by the flames as their tips burn away.
    const smoke: ParticleSeed[] = []
    if (!this.beforeVfx) {
      for (const [i, seed] of seeds.entries()) {
        if (seed.size0 < 0.1 * scale || i % 5 === 0) {
          seed.kind = 1
          seed.size0 = 0.034 * scale
          seed.size1 = 0.009 * scale
          seed.spin = 0.046
          seed.vx *= 3
          seed.vz *= 3
          seed.vy *= 1.45
        } else {
          seed.kind = 0
          seed.size0 *= 1.48
          seed.spin = rnd(1.25)
          if (i % 4 === 1) smoke.push({
            ...seed, kind: 4, birth: seed.birth + 0.08, y: seed.y + 0.26 * scale,
            vy: seed.vy * 0.74, size0: 0.24 * scale, size1: 0.84 * scale, life: 0.78,
          })
        }
      }
    }
    const plume = smoke.length ? createParticleCloud(smoke, {
      ...pal, dark: new THREE.Color("#211c21"), primary: new THREE.Color("#775344"),
    }, { ...this.physics(at), smokeDarken: true, puffOpacity: 0.58, curl: 0.4, renderOrder: 7 }) : null
    if (plume) {
      objects.push(plume.mesh)
      disposers.push(() => plume.dispose())
    }
    const cloud = createParticleCloud(seeds, fireCloudPal, {
      useFireRamp: !this.beforeVfx,
      ...this.physics(at),
      gravity: -1.65,
      drag: 1.45,
      curl: 0.22,
      emissive: 1.35,
    })
    objects.push(cloud.mesh)
    disposers.push(() => cloud.dispose())

    if (at.id) this.host.hit(at.id, color, 1)
    this.burstLight(center, "fire", { color: pal.light, scale: Math.max(0.75, scale) })
    this.host.aftermath?.({
      element: "fire",
      at: [center.x, floor, center.z],
      radius: 1.45 * scale,
      duration: 5.2,
      intensity: 1.0,
      major: scale >= 0.85,
    })
    this.host.impact?.({
      worldPos: center,
      duration: 0.78,
      shockwave: 0.55 * scale,
      heatHaze: 0.85,
      flash: 0.35,
      chroma: 0.004,
      colorA: pal.primary,
      colorB: pal.core,
    })
    return this.add(
      D,
      objects,
      (t, _dt, self) => {
        const s = t * D
        const rt = Math.min(1, s / 0.7)
        fireBed.update({ strength: Math.exp(-s / 0.15) * 1.1 + 0.55 * fade(t, 0.05, 0.55), time: s, front: 1 })
        flareRing.update({ strength: 0.85 * groundFlare(rt), time: s, front: groundSpread(rt) })
        plume?.update(s, { alpha: fade(t, 0.02, 0.78), viewportH: this.viewportH })
        cloud.update(s, { alpha: 1, viewportH: this.viewportH })
        this.lamp(self, center, pal.light, 5.0 * scale * Math.pow(1 - t, 1.3))
      },
      () => {
        for (const fn of disposers) fn()
      }
    )
  }

  // Elemental burst: exact-chord shockwave shell, sharp ground shock ring, plasma pop, elemental ground mark
  // (creeping frost, Lichtenberg veins, SDF rune sigil, bloom ring), particle eruption, and shards/arcs.
  // Fire uses the Lost Storm organic fire bed + flare ring + rising flame clumps (`fireBurst`).
  private burst(at: EffectEnd, element?: Element, scale = 1) {
    const el: Element = element ?? "arcane"
    if (el === "fire") return this.fireBurst(at, scale)
    const pal = paletteOf(el)
    const color = effectColor(element, "steel")
    const center = at.at.clone()
    const D = 0.98
    const budget = tierBudget(this.tier)
    const disposers: (() => void)[] = []
    const objects: THREE.Object3D[] = []

    // 1. Spherical shockwave shell
    const shell = createShockSprite(pal, 0, { scale: 0.3 * scale })
    shell.mesh.position.copy(center)
    objects.push(shell.mesh)
    disposers.push(() => shell.dispose())

    // 2. Ground shock ring
    const ring = createShockSprite(pal, 3, { scale: 0.4 * scale })
    ring.mesh.position.set(center.x, this.ground(at) + 0.05, center.z)
    objects.push(ring.mesh)
    disposers.push(() => ring.dispose())

    // 3. Core plasma impact pop (flash + 24 radial spark streaks)
    const pop = createShockSprite(pal, 2, { scale: 1.35 * scale })
    pop.mesh.position.copy(center)
    objects.push(pop.mesh)
    disposers.push(() => pop.dispose())

    // 4. Elemental ground mark (scorch / frost fern / Lichtenberg / SDF sigil / nature bloom)
    const mark = createGroundMark(pal, { radius: 1.55 * scale, intensity: 1.35 })
    mark.mesh.position.set(center.x, this.ground(at) + 0.035, center.z)
    objects.push(mark.mesh)
    disposers.push(() => mark.dispose())

    // 5. Erupting GPU particle cloud
    const nCloud = scaleCount(74, this.tier, 22)
    const seeds: ParticleSeed[] = []
    for (let i = 0; i < nCloud; i++) {
      const th = Math.random() * Math.PI * 2
      const phi = Math.acos(rng(-0.45, 0.95))
      const dx = Math.sin(phi) * Math.cos(th)
      const dy = Math.cos(phi)
      const dz = Math.sin(phi) * Math.sin(th)
      const spd = rng(1.4, 4.4) * scale
      const ox = center.x + dx * 0.14 * scale
      const oy = Math.max(this.ground(at) + 0.1, center.y + dy * 0.14 * scale)
      const oz = center.z + dz * 0.14 * scale
      const birth = rng(0, 0.08)

      if (el === "frost") {
        const roll = Math.random()
        if (roll < 0.4) {
          seeds.push({ x: ox, y: oy, z: oz, birth, vx: dx * spd * 0.45, vy: rng(-0.2, 0.45), vz: dz * spd * 0.45, life: rng(0.52, 0.92), size0: 0.22 * scale, size1: rng(0.55, 0.82) * scale, kind: 4 })
        } else if (roll < 0.78) {
          seeds.push({ x: ox, y: oy, z: oz, birth, vx: dx * spd * 0.75, vy: rng(-0.1, 0.9), vz: dz * spd * 0.75, life: rng(0.42, 0.82), size0: rng(0.06, 0.12) * scale, size1: 0.015, kind: 2 })
        } else {
          seeds.push({ x: ox, y: oy, z: oz, birth, vx: dx * spd * 1.1, vy: Math.abs(dy) * spd * 0.8 + 0.5, vz: dz * spd * 1.1, life: rng(0.35, 0.65), size0: rng(0.022, 0.036) * scale, size1: 0.008, spin: 0.032, kind: 1 })
        }
      } else if (el === "lightning") {
        const isSpark = Math.random() < 0.78
        seeds.push({
          x: ox,
          y: oy,
          z: oz,
          birth,
          vx: dx * spd * 1.35,
          vy: Math.abs(dy) * spd * 0.85 + 0.6,
          vz: dz * spd * 1.35,
          life: rng(0.28, 0.65),
          size0: (isSpark ? rng(0.022, 0.04) : rng(0.08, 0.16)) * scale,
          size1: 0.008,
          spin: 0.034,
          kind: isSpark ? 1 : 3,
        })
      } else if (el === "nature") {
        const roll = Math.random()
        if (roll < 0.52) {
          seeds.push({ x: ox, y: oy, z: oz, birth, vx: dx * spd * 0.75, vy: Math.abs(dy) * spd * 0.6 + 0.7, vz: dz * spd * 0.75, life: rng(0.5, 0.92), size0: rng(0.075, 0.125) * scale, size1: rng(0.06, 0.1) * scale, kind: 5 })
        } else {
          seeds.push({ x: ox, y: oy, z: oz, birth, vx: dx * spd * 0.6, vy: rng(0.3, 1.3), vz: dz * spd * 0.6, life: rng(0.45, 0.85), size0: rng(0.06, 0.13) * scale, size1: 0.015, kind: roll < 0.78 ? 3 : 2 })
        }
      } else if (el === "shadow") {
        const roll = Math.random()
        if (roll < 0.52) {
          seeds.push({ x: ox, y: oy, z: oz, birth, vx: dx * spd * 0.45, vy: rng(0.15, 0.85), vz: dz * spd * 0.45, life: rng(0.52, 0.92), size0: 0.24 * scale, size1: rng(0.62, 0.92) * scale, kind: 4 })
        } else {
          seeds.push({ x: ox, y: oy, z: oz, birth, vx: dx * spd * 1.0, vy: rng(0.1, 1.4), vz: dz * spd * 1.0, life: rng(0.38, 0.75), size0: (roll < 0.78 ? rng(0.024, 0.04) : rng(0.08, 0.16)) * scale, size1: 0.012, spin: 0.035, kind: roll < 0.78 ? 1 : 3 })
        }
      } else {
        // radiant & arcane
        const roll = Math.random()
        const kind = roll < 0.42 ? 1 : roll < 0.8 ? 2 : 3
        seeds.push({
          x: ox,
          y: oy,
          z: oz,
          birth,
          vx: dx * spd * (kind === 1 ? 1.2 : 0.75),
          vy: Math.abs(dy) * spd * 0.75 + 0.6,
          vz: dz * spd * (kind === 1 ? 1.2 : 0.75),
          life: rng(0.42, 0.85),
          size0: (kind === 1 ? rng(0.022, 0.04) : rng(0.065, 0.14)) * scale,
          size1: 0.012,
          spin: kind === 1 ? 0.035 : rnd(3),
          kind,
        })
      }
    }
    const cloud = createParticleCloud(seeds, pal, {
      ...this.physics(at),
      gravity: el === "frost" ? 1.1 : el === "lightning" ? 3.5 : 1.4,
      drag: 1.75,
      curl: 0.35,
      emissive: el === "shadow" ? 1.7 : 2.0,
      useFireRamp: false,
      puffOpacity: el === "shadow" ? 0.78 : 0.48,
      smokeDarken: el === "shadow",
    })
    objects.push(cloud.mesh)
    disposers.push(() => cloud.dispose())

    // 6. Signature extras: 3D shattering shards (frost / shadow) or radial ground-crawling arcs (lightning)
    let shardBurst: ReturnType<typeof createShardBurst> | null = null
    if ((el === "frost" || el === "shadow") && this.tier !== "mobile") {
      const nShards = Math.max(10, Math.round(24 * budget.shards))
      const shardSeeds: ShardSeed[] = []
      for (let i = 0; i < nShards; i++) {
        const a = Math.random() * Math.PI * 2
        const spd = rng(1.5, 4.2) * scale
        shardSeeds.push({
          x: center.x + rnd(0.12),
          y: Math.max(this.ground(at) + 0.15, center.y + rnd(0.12)),
          z: center.z + rnd(0.12),
          birth: rng(0, 0.05),
          vx: Math.cos(a) * spd,
          vy: rng(1.2, 3.6) * scale,
          vz: Math.sin(a) * spd,
          life: rng(0.55, 0.9),
          size: rng(0.09, 0.2) * scale,
        })
      }
      shardBurst = createShardBurst(shardSeeds, pal, { ...this.physics(at), gravity: 6.2 })
      objects.push(shardBurst.mesh)
      disposers.push(() => shardBurst!.dispose())
    }

    const groundArcs: { bolt: LightningBoltHandle; end: THREE.Vector3; seed: number }[] = []
    if (el === "lightning") {
      const nArcs = this.tier === "mobile" ? 2 : 3
      for (let i = 0; i < nArcs; i++) {
        const ang = (i / nArcs) * Math.PI * 2 + rng(-0.4, 0.4)
        const rad = rng(1.15, 1.75) * scale
        const end = new THREE.Vector3(center.x + Math.cos(ang) * rad, this.ground(at) + 0.08, center.z + Math.sin(ang) * rad)
        const bolt = createLightningBolt(pal, { branches: 2, subBranches: 1 })
        objects.push(bolt.mesh)
        disposers.push(() => bolt.dispose())
        groundArcs.push({ bolt, end, seed: Math.random() * 100 })
      }
    }

    if (at.id) this.host.hit(at.id, color, 1)
    this.burstLight(center, el, { color: pal.light, scale: Math.max(0.75, scale) })
    this.host.aftermath?.({
      element: el,
      at: [center.x, this.ground(at), center.z],
      radius: 1.45 * scale,
      duration: 5.0,
      intensity: 0.95,
      major: scale >= 0.85,
    })
    this.host.impact?.({
      worldPos: center,
      duration: 0.62,
      shockwave: 0.68 * scale,
      flash: 0.28,
      chroma: 0.005,
      colorA: pal.primary,
      colorB: pal.core,
    })
    return this.add(
      D,
      objects,
      (t, _dt, self) => {
        const s = t * D
        const sp = Math.min(1, s / 0.56)
        shell.update({ time: s, progress: sp, intensity: sp < 1 ? 1.55 : 0, scale: (0.28 + 1.7 * ease(sp)) * scale })

        const rp = Math.min(1, s / 0.64)
        ring.update({ time: s, progress: rp, intensity: rp < 1 ? 1.45 : 0, scale: (0.4 + 2.35 * ease(rp)) * scale })

        const pp = Math.min(1, s / 0.42)
        pop.update({ time: s, progress: pp, intensity: pp < 1 ? 2.0 : 0 })

        mark.update({
          time: s,
          reveal: Math.min(1, s / 0.24),
          fade: fade(t, 0.08, 0.45),
          rot: s * 0.5,
          heat: 1 - t * 0.82,
        })

        cloud.update(s, { alpha: 1, viewportH: this.viewportH })
        shardBurst?.update(s)

        for (const arc of groundArcs) {
          const ap = Math.min(1, s / 0.46)
          const step = Math.floor(s / 0.09)
          arc.bolt.set({
            a: center,
            b: arc.end,
            reveal: Math.min(1, s / 0.1),
            intensity: ap < 1 ? 1.85 * (1 - ap) : 0,
            width: 0.026,
            jag: 0.16,
            seed: arc.seed + step * 11.3,
            branchSeed: arc.seed + 5.7 + step * 7.9,
            residual: Math.max(0, (ap - 0.55) / 0.45),
            viewportH: this.viewportH,
          })
        }

        this.lamp(self, center, pal.light, 5.2 * scale * Math.pow(1 - t, 1.3))
      },
      () => {
        for (const fn of disposers) fn()
      }
    )
  }

  // Elemental aura: clockwise procedural ground sigil, Fresnel streaming energy veil, and orbiting GPU motes.
  private aura(at: EffectEnd, element?: Element, signed = false) {
    const el: Element = element ?? "radiant"
    const pal = paletteOf(el)
    const color = effectColor(element, "radiant")
    const base = new THREE.Vector3(at.at.x, this.ground(at), at.at.z)
    const height = Math.max(1.65, (at.at.y - base.y) * 1.75)
    const D = 1.9
    const disposers: (() => void)[] = []
    const objects: THREE.Object3D[] = []

    // 1. Ground sigil / elemental seal at feet
    const sigil = createGroundMark(pal, { radius: 0.95, intensity: 1.35 })
    sigil.mesh.position.set(base.x, base.y + 0.035, base.z)
    objects.push(sigil.mesh)
    disposers.push(() => sigil.dispose())

    // 2. Fresnel streaming energy veil
    const veil = createAuraVeil(pal, height)
    veil.mesh.position.copy(base)
    objects.push(veil.mesh)
    disposers.push(() => veil.dispose())

    // 3. Orbiting & rising GPU particle cloud
    const nCloud = scaleCount(52, this.tier, 18)
    const seeds: ParticleSeed[] = []
    for (let i = 0; i < nCloud; i++) {
      const birth = rng(0, 0.65)
      const life = rng(0.85, 1.45)
      const swirlR = rng(0.45, 0.88)
      const swirlW = rng(1.6, 3.2) * (i % 2 === 0 ? 1 : -1)
      const oy = rng(0.06, 0.55)
      if (el === "fire") {
        const isFlame = i % 3 === 0
        seeds.push({ x: base.x, y: oy, z: base.z, birth, vx: 0, vy: rng(0.85, 1.65), vz: 0, life, size0: isFlame ? rng(0.14, 0.24) : rng(0.022, 0.038), size1: isFlame ? 0.05 : 0.008, spin: isFlame ? rnd(2) : 0.035, kind: isFlame ? 0 : 1, swirlR, swirlW })
      } else if (el === "frost") {
        const isMist = i % 3 === 0
        seeds.push({ x: base.x, y: isMist ? rng(0.1, 0.4) : rng(0.2, 1.3), z: base.z, birth, vx: 0, vy: isMist ? rng(0.15, 0.45) : rng(0.25, 0.8), vz: 0, life, size0: isMist ? 0.16 : rng(0.055, 0.105), size1: isMist ? 0.42 : 0.015, kind: isMist ? 4 : 2, swirlR, swirlW: swirlW * 0.7 })
      } else if (el === "lightning") {
        const isSpark = i % 4 !== 0
        seeds.push({ x: base.x, y: oy, z: base.z, birth, vx: 0, vy: rng(0.8, 1.7), vz: 0, life: rng(0.5, 1.0), size0: isSpark ? rng(0.02, 0.034) : rng(0.065, 0.12), size1: 0.008, spin: 0.03, kind: isSpark ? 1 : 3, swirlR, swirlW: swirlW * 1.4 })
      } else if (el === "nature") {
        const isLeaf = i % 2 === 0
        seeds.push({ x: base.x, y: oy, z: base.z, birth, vx: 0, vy: rng(0.55, 1.25), vz: 0, life, size0: isLeaf ? rng(0.065, 0.105) : rng(0.055, 0.11), size1: isLeaf ? 0.055 : 0.015, kind: isLeaf ? 5 : 3, swirlR, swirlW: swirlW * 0.85 })
      } else if (el === "shadow") {
        const isDark = i % 2 === 0
        seeds.push({ x: base.x, y: oy, z: base.z, birth, vx: 0, vy: rng(0.45, 1.05), vz: 0, life, size0: isDark ? 0.18 : rng(0.065, 0.12), size1: isDark ? 0.46 : 0.02, kind: isDark ? 4 : 3, swirlR, swirlW: swirlW * 0.8 })
      } else {
        // radiant & arcane
        const isStar = i % 3 !== 0
        seeds.push({ x: base.x, y: oy, z: base.z, birth, vx: 0, vy: rng(0.65, 1.35), vz: 0, life, size0: isStar ? rng(0.06, 0.12) : rng(0.065, 0.12), size1: 0.015, kind: isStar ? 2 : 3, swirlR, swirlW })
      }
    }
    for (const seed of seeds) seed.y += this.ground(at)
    const cloud = createParticleCloud(seeds, pal, {
      ...this.physics(at),
      gravity: 0,
      drag: 0.2,
      curl: 0.18,
      emissive: 1.85,
      useFireRamp: el === "fire",
      puffOpacity: el === "shadow" ? 0.72 : 0.4,
      smokeDarken: el === "shadow",
    })
    objects.push(cloud.mesh)
    disposers.push(() => cloud.dispose())

    // Optional crackling vertical arc for lightning aura
    let auraArc: LightningBoltHandle | null = null
    if (el === "lightning") {
      auraArc = createLightningBolt(pal, { branches: 2, subBranches: 1 })
      objects.push(auraArc.mesh)
      disposers.push(() => auraArc!.dispose())
    }
    const arcA = new THREE.Vector3()
    const arcB = new THREE.Vector3()
    const baseSeed = Math.random() * 100

    if (at.id) this.host.hit(at.id, color, 0.45)
    if (el === "radiant" || el === "fire" || el === "frost") {
      this.host.aftermath?.({
        element: el,
        at: [base.x, base.y, base.z],
        radius: 1.05,
        duration: 4.2,
        intensity: 0.8,
        major: false,
      })
    }
    this.host.impact?.({
      worldPos: at.at,
      duration: 1.1,
      bubble: 0.42,
      bubbleRadius: 0.24,
      colorA: pal.primary,
      colorB: pal.core,
    })
    return this.add(
      D,
      objects,
      (t, _dt, self) => {
        const s = t * D
        const k = fade(t, 0.18, 0.65)
        const pulse = 0.88 + 0.12 * Math.sin(s * 14)

        sigil.update({
          time: s,
          reveal: Math.min(1, s / 0.42),
          fade: k,
          rot: s * 0.55,
          heat: 0.85,
        })
        veil.update(s, k * pulse * (signed ? 0.2 : 1))
        cloud.update(s, { alpha: fade(t, 0.1, 0.72), viewportH: this.viewportH })

        if (auraArc) {
          const step = Math.floor(s / 0.14)
          const ang = step * 2.1
          arcA.set(base.x + Math.cos(ang) * 0.62, base.y + 0.12, base.z + Math.sin(ang) * 0.62)
          arcB.set(base.x + Math.cos(ang + 1.3) * 0.52, base.y + height * 0.88, base.z + Math.sin(ang + 1.3) * 0.52)
          auraArc.set({
            a: arcA,
            b: arcB,
            reveal: 1,
            intensity: 1.35 * k,
            width: 0.022,
            jag: 0.18,
            seed: baseSeed + step * 13.7,
            branchSeed: baseSeed + 9.1 + step * 7.3,
            viewportH: this.viewportH,
          })
        }

        this.lamp(self, at.at, pal.light, 2.4 * k * pulse)
      },
      () => {
        for (const fn of disposers) fn()
      }
    )
  }

  // Elemental sparkles: spiraling 4-point twinkling stars, glowing wisps, element accents, and soft halo pulse.
  private sparkles(at: EffectEnd, element?: Element) {
    const el: Element = element ?? "radiant"
    const pal = paletteOf(el)
    const color = effectColor(element, "radiant")
    const D = 1.85
    const disposers: (() => void)[] = []
    const objects: THREE.Object3D[] = []

    const nCloud = scaleCount(66, this.tier, 22)
    const seeds: ParticleSeed[] = []
    for (let i = 0; i < nCloud; i++) {
      const birth = rng(0, 0.42)
      const life = rng(0.95, 1.45)
      const swirlR = rng(0.22, 0.75)
      const swirlW = rng(1.4, 2.8) * (i % 3 === 0 ? -1 : 1)
      const oy = rng(0.15, 0.95)
      const vy = el === "frost" ? rng(0.15, 0.75) : rng(0.55, 1.3)
      if (el === "nature" && i % 3 === 0) {
        seeds.push({ x: at.at.x, y: oy, z: at.at.z, birth, vx: 0, vy: vy * 0.8, vz: 0, life, size0: rng(0.042, 0.072), size1: 0.035, kind: 5, swirlR, swirlW })
      } else if ((el === "fire" || el === "lightning") && i % 3 === 0) {
        seeds.push({ x: at.at.x, y: oy, z: at.at.z, birth, vx: rnd(0.35), vy: vy * 1.15, vz: rnd(0.35), life: rng(0.55, 1.05), size0: rng(0.02, 0.036), size1: 0.008, spin: 0.032, kind: 1, swirlR, swirlW: swirlW * 1.2 })
      } else if (el === "shadow" && i % 4 === 0) {
        seeds.push({ x: at.at.x, y: oy, z: at.at.z, birth, vx: 0, vy: vy * 0.6, vz: 0, life, size0: 0.14, size1: 0.36, kind: 4, swirlR, swirlW: swirlW * 0.7 })
      } else {
        const isStar = i % 3 !== 0
        seeds.push({ x: at.at.x, y: oy, z: at.at.z, birth, vx: 0, vy, vz: 0, life, size0: isStar ? rng(0.065, 0.135) : rng(0.06, 0.12), size1: 0.015, kind: isStar ? 2 : 3, swirlR, swirlW })
      }
    }
    for (const seed of seeds) seed.y += this.ground(at)
    const cloud = createParticleCloud(seeds, pal, {
      ...this.physics(at),
      gravity: 0,
      drag: 0.25,
      curl: 0.22,
      emissive: 1.95,
      useFireRamp: el === "fire",
      puffOpacity: 0.65,
      smokeDarken: el === "shadow",
    })
    objects.push(cloud.mesh)
    disposers.push(() => cloud.dispose())

    // Gentle chest-height luminous halo pulse
    const halo = createShockSprite(pal, 1, { scale: 0.75 })
    halo.mesh.position.copy(at.at)
    objects.push(halo.mesh)
    disposers.push(() => halo.dispose())

    // Subtle ground shimmer ring
    const ring = createGroundMark(pal, { radius: 0.72, intensity: 0.75 })
    ring.mesh.position.set(at.at.x, this.ground(at) + 0.035, at.at.z)
    objects.push(ring.mesh)
    disposers.push(() => ring.dispose())

    if (at.id) this.host.hit(at.id, color, 0.35)
    return this.add(
      D,
      objects,
      (t, _dt, self) => {
        const s = t * D
        const k = fade(t, 0.16, 0.6)
        cloud.update(s, { alpha: fade(t, 0.12, 0.72), viewportH: this.viewportH })
        halo.update({ time: s, progress: t, intensity: 0.72 * k, scale: 0.55 + 0.3 * Math.sin(t * Math.PI) })
        ring.update({ time: s, reveal: Math.min(1, s / 0.35), fade: k * 0.7, rot: s * 0.7 })
        this.lamp(self, at.at, pal.light, 1.8 * k)
      },
      () => {
        for (const fn of disposers) fn()
      }
    )
  }

  // The light a roll takes with the gold (stage.ts `limelight`): a pool of gold light at a cast member's feet and slow
  // motes rising about them. The stage dims the place and keeps the one lit as bright as they were: no lamp could, in
  // sun and at night alike. It holds for `seconds` or until `release`, and fades away in under half a second either
  // way. No sigil, no veil and no flash on the figure: this is no spell. The motes are the sparkles' own cloud and
  // the pool a ground glow, so no shader is new.
  limelight(at: EffectEnd, seconds: number): { done: Promise<void>; release: () => void } {
    const pal = paletteOf("radiant")
    const floor = this.ground(at)
    // The chest is 0.62 of the way up (stage.ts `chest`).
    const tall = Math.max(1.1, (at.at.y - floor) / 0.62)
    const IN = 0.5
    const OUT = 0.45
    const seeds: ParticleSeed[] = []
    const n = scaleCount(44, this.tier, 16)
    for (let i = 0; i < n; i++) {
      const star = i % 3 !== 0
      seeds.push({
        x: at.at.x,
        y: floor + rng(0.05, tall * 0.8),
        z: at.at.z,
        birth: rng(0, Math.max(0.2, seconds - 1.3)),
        vx: 0,
        vy: rng(0.18, 0.5),
        vz: 0,
        life: rng(1.1, 1.7),
        size0: star ? rng(0.035, 0.075) : rng(0.04, 0.08),
        size1: 0.01,
        kind: star ? 2 : 3,
        swirlR: rng(0.3, 0.8),
        swirlW: rng(0.3, 0.9) * (i % 2 ? 1 : -1),
      })
    }
    const cloud = createParticleCloud(seeds, pal, { ...this.physics(at), gravity: 0, drag: 0.2, curl: 0.18, emissive: 2.6 })
    const pool = createGroundGlow(LIMELIGHT_POOL, { radius: 1.05, fill: 0.6, band: 0.3, width: 0.5, wobble: 0.06, grain: 0.25 })
    pool.mesh.position.set(at.at.x, floor + 0.035, at.at.z)
    let live: Live | null = null
    const done = this.add(
      seconds,
      [cloud.mesh, pool.mesh],
      (_t, _dt, self) => {
        live = self
        const k = Math.min(ease(THREE.MathUtils.clamp(self.t / IN, 0, 1)), ease(THREE.MathUtils.clamp((self.duration - self.t) / OUT, 0, 1)))
        cloud.update(self.t, { alpha: k, viewportH: this.viewportH })
        pool.update({ strength: LIMELIGHT_POOL_STRENGTH * k, time: self.t })
      },
      () => {
        cloud.dispose()
        pool.dispose()
      }
    )
    return {
      done: done.then(() => {}),
      release: () => {
        if (live) live.duration = Math.min(live.duration, live.t + OUT)
      },
    }
  }

  deflect(from: EffectEnd, at: EffectEnd, ward: boolean) {
    this.burstLight(at.intercept ?? at.at, ward ? "ward" : "steel", { scale: ward ? 1.0 : 0.9 })
    if (ward) {
      const ripple = wardRipple(from, at)
      return this.add(0.62, ripple.waves, ripple.update)
    }
    const sparks = weaponTrace("block", from, at)
    return this.add(0.46, [sparks.mesh], t => sparks.update(t))
  }

  // An element's last word on someone it fells, over whatever the blow itself showed (Stage.setDown). Embers and char at
  // once for fire. Frost shatters off them as its hold on the figure ends, and lightning crawls over them for as long as
  // it has them (FINISH_HOLD).
  killingBlow(at: EffectEnd, element: Finish) {
    const pal = paletteOf(element)
    const { x, z } = at.at
    const floor = this.ground(at)
    const tall = at.height ?? 1.8
    const hold = FINISH_HOLD[element]
    const root = new THREE.Group()
    root.name = `finish:${element}`
    const disposers: (() => void)[] = []
    const seeds: ParticleSeed[] = []
    const count = scaleCount(element === "fire" ? 46 : 26, this.tier, 10)
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2
      const out = rng(0.1, 0.3)
      const from = { x: x + Math.cos(a) * out, y: floor + tall * rng(0.12, 0.92), z: z + Math.sin(a) * out }
      const push = (speed: number, vy: number) => ({ vx: Math.cos(a) * speed, vy, vz: Math.sin(a) * speed })
      if (element === "fire") {
        const flame = i % 4 === 0
        seeds.push({ ...from, ...push(rng(0.4, flame ? 0.9 : 2.4), rng(1.1, flame ? 2 : 3.6)), birth: rng(0, 0.16), life: flame ? rng(0.25, 0.45) : rng(0.6, 1.4),
          size0: flame ? rng(0.18, 0.3) : rng(0.012, 0.03), size1: flame ? 0.05 : 0.005, spin: 0.035, kind: flame ? 0 : 1 })
      } else if (element === "frost") {
        const mist = i % 3 === 0
        seeds.push({ ...from, ...push(rng(0.4, mist ? 0.9 : 2), rng(-0.1, 0.8)), birth: hold + rng(0, 0.05), life: rng(0.4, 0.8),
          size0: mist ? 0.16 : rng(0.05, 0.1), size1: mist ? rng(0.4, 0.62) : 0.012, kind: mist ? 4 : 2 })
      } else {
        seeds.push({ ...from, ...push(rng(1, 3.2), rng(0.2, 2)), birth: rng(0, hold), life: rng(0.14, 0.34), size0: rng(0.018, 0.034), size1: 0.006, spin: 0.03, kind: 1 })
      }
    }
    const cloud = createParticleCloud(seeds, pal, { ...this.physics(at), gravity: element === "fire" ? -0.5 : 3.5, drag: 1.6, curl: 0.3, emissive: 2.2, useFireRamp: element === "fire" })
    root.add(cloud.mesh)
    disposers.push(() => cloud.dispose())

    const scorch = element === "fire" ? createScorchMark({ x, z, y: floor }, 0.36 + tall * 0.2) : null
    if (scorch) {
      root.add(scorch.group)
      disposers.push(() => disposeGroundMarks(scorch.group))
    }
    const shards = element === "frost" ? createShardBurst(
      Array.from({ length: Math.max(10, Math.round(26 * tierBudget(this.tier).shards)) }, () => {
        const a = Math.random() * Math.PI * 2
        const speed = rng(0.9, 3)
        return { x: x + Math.cos(a) * 0.2, y: floor + tall * rng(0.1, 0.95), z: z + Math.sin(a) * 0.2, birth: hold,
          vx: Math.cos(a) * speed, vy: rng(0.4, 2.6), vz: Math.sin(a) * speed, life: rng(0.55, 0.9), size: rng(0.07, 0.17) }
      }), pal, { ...this.physics(at), gravity: 7 }) : null
    if (shards) {
      root.add(shards.mesh)
      disposers.push(() => shards.dispose())
    }
    const arcs = element === "lightning" ? [0, 1].map(() => createLightningBolt(pal, { branches: 2, subBranches: 1 })) : []
    for (const arc of arcs) {
      root.add(arc.mesh)
      disposers.push(() => arc.dispose())
    }
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()
    const seed = Math.random() * 100
    let leap = -1
    let burst = false
    const D = { fire: 2.4, frost: hold + 0.95, lightning: hold + 0.36 }[element]
    return this.add(D, [root], (t) => {
      const s = t * D
      cloud.update(s, { viewportH: this.viewportH })
      shards?.update(s)
      scorch?.update(fade(t, 0.05, 0.6))
      if (!burst && s >= (element === "frost" ? hold : 0)) {
        burst = true
        this.burstLight(at.at, element, { color: pal.light, scale: 0.7, duration: 0.4 })
      }
      const step = Math.floor(s / 0.05)
      if (step === leap) return
      leap = step
      arcs.forEach((arc, i) => {
        arc.mesh.visible = s < hold
        // Down one flank from a shoulder to the ground, outside the body, somewhere new at each leap.
        const turn = seed + step * 2.4 + i * Math.PI
        a.set(x + Math.cos(turn) * 0.3, floor + tall * 0.94, z + Math.sin(turn) * 0.3)
        b.set(x + Math.cos(turn + 0.7) * 0.46, floor + 0.05, z + Math.sin(turn + 0.7) * 0.46)
        arc.set({ a, b, reveal: 1, intensity: 1.7, width: 0.02, jag: 0.2, seed: seed + step * 13.7 + i, branchSeed: seed + step * 7.1, viewportH: this.viewportH })
      })
    }, () => disposers.forEach((free) => free()))
  }

  // Sweeping tapered blade slash (adapted from The Lost Storm effect-shapes.ts slashMesh, MIT).
  private slash(at: EffectEnd, element?: Element) {
    const color = effectColor(element, "steel")
    const arc = createSlashArc(color, { reach: 0.92 })
    const center = at.intercept ?? at.at
    const toCam = this.host.camera.position.clone().sub(center).setY(0)
    const yaw = toCam.lengthSq() > 1e-6 ? Math.atan2(toCam.x, toCam.z) : 0
    if (toCam.lengthSq() > 1e-6) toCam.normalize()
    // Positioned slightly above chest and tilted across the torso so the sweeping front edge cuts right through `at.at`.
    arc.mesh.position.set(center.x - toCam.x * 0.08, center.y + 0.36, center.z - toCam.z * 0.08)
    arc.mesh.rotation.set(0.62, yaw, -0.35, "YXZ")
    const D = 0.42
    let struck = false
    return this.add(
      D,
      [arc.mesh],
      (t, _dt, self) => {
        const s = t * D
        arc.mesh.visible = s <= 0.38
        arc.update(Math.min(1, s / 0.36))
        this.lamp(self, center, color, 1.8 * (1 - t))
        if (!struck && t > 0.35) {
          struck = true
          this.burstLight(center, element ?? "steel", { color: element ? color : "#ffdfaa", scale: 0.95, duration: 0.38 })
          at.contact?.()
          if (at.id && !this.beforeVfx) this.host.impact?.({ worldPos: at.at, duration: 0.23, shockwave: 0.14, flash: 0.08, chroma: 0.0012, colorB: color })
          if (at.id) this.host.hit(at.id, element ? color : COLORS.blood, 1)
        }
      },
      () => arc.dispose()
    )
  }

  // Hit & finishing-blow burst (adapted from The Lost Storm death-bursts.ts + ground-light.ts, MIT):
  // directional debris spray + rising wisps/embers + expanding organic ground glow ring + flash light.
  private impact(at: EffectEnd, element?: Element, scale = 1, flash = effectColor(element, "blood")) {
    if (at.intercept) return
    const center = at.at.clone()
    const D = 0.85
    const disposers: (() => void)[] = []
    const objects: THREE.Object3D[] = []

    const ringColor = element ? effectColor(element) : "#ff7a1a"
    const ring = createGroundGlow(ringColor, {
      radius: 1.9 * scale,
      fill: 0.18,
      band: 1.0,
      width: 0.3 * scale,
      wobble: 0.15 * scale,
    })
    ring.mesh.position.set(center.x, this.ground(at) + 0.045, center.z)
    objects.push(ring.mesh)
    disposers.push(() => ring.dispose())

    // Knockback axis angles slightly away from the camera so directional debris fans across the frame cleanly.
    const toCam = this.host.camera.position.clone().sub(center).setY(0)
    const baseAngle = toCam.lengthSq() > 1e-6 ? Math.atan2(-toCam.x, -toCam.z) + 0.55 : Math.PI * 0.35

    const basePal = element ? paletteOf(element) : paletteOf("fire")
    const debrisPal: ElementPalette = element
      ? { ...basePal, dark: basePal.secondary, primary: basePal.primary, core: basePal.core }
      : { ...basePal, dark: new THREE.Color("#8a2822"), primary: new THREE.Color("#ff7a1a"), core: new THREE.Color("#e9e2cf") }

    const legacy = this.beforeVfx
    const nDebris = legacy ? scaleCount(26, this.tier, 10) : Math.round(22 * tierBudget(this.tier).shards)
    const debrisSeeds: ParticleSeed[] = []
    for (let i = 0; i < nDebris; i++) {
      const a = baseAngle + rnd(1.2)
      const spd = rng(1.8, 6.2) * scale
      const s0 = rng(0.08, 0.2) * scale
      debrisSeeds.push({
        x: center.x + rnd(0.15 * scale),
        y: Math.max(this.ground(at) + 0.2, center.y + rnd(0.15 * scale)),
        z: center.z + rnd(0.15 * scale),
        birth: 0,
        vx: Math.sin(a) * spd,
        vy: rng(1.2, 4.8) * scale,
        vz: Math.cos(a) * spd,
        life: rng(0.35, 0.8),
        size0: s0,
        size1: s0 * 0.35,
        kind: 6,
        seed: rng(0.0, 0.35),
      })
    }
    const debrisCloud = legacy ? createParticleCloud(debrisSeeds, debrisPal, {
      ...this.physics(at), gravity: 9.5, drag: 2.2, curl: 0.08, emissive: 1.25,
    }) : null
    const earth = { ...basePal, dark: new THREE.Color("#352b2a"), primary: new THREE.Color("#bd9c74") }
    const chunks = legacy ? null : createShardBurst(debrisSeeds.map(seed => ({
      ...seed, vx: seed.vx * 0.68, vz: seed.vz * 0.68, vy: seed.vy * 0.62,
      size: seed.size0 * 1.18, life: rng(0.72, 0.88),
    })), earth, { ...this.physics(at), gravity: 14, matte: true })
    const sparks = legacy ? null : createParticleCloud(debrisSeeds.slice(0, scaleCount(9, this.tier)).map(seed => ({
      ...seed, kind: 1, spin: 0.045, size0: 0.028 * scale, size1: 0.008, vy: seed.vy - 2.2, life: 0.74,
    })), { ...debrisPal, primary: new THREE.Color("#ffb35a"), core: new THREE.Color("#fff7df") },
    { ...this.physics(at), gravity: 12, drag: 0.7, emissive: 3.6, curl: 0 })

    const nWisps = legacy ? scaleCount(34, this.tier, 12) : scaleCount(15, this.tier)
    const wispSeeds: ParticleSeed[] = []
    for (let i = 0; i < nWisps; i++) {
      const a = Math.random() * Math.PI * 2
      const isEmber = legacy && i < nWisps * 0.55
      const spd = (isEmber ? rng(1.0, 4.0) : rng(0.4, 2.1)) * scale
      const s0 = (isEmber ? rng(0.055, 0.13) : rng(0.11, 0.26)) * scale
      wispSeeds.push({
        x: center.x + rnd((isEmber ? 0.28 : 0.16) * scale),
        y: Math.max(this.ground(at) + 0.25, center.y + rnd(0.2 * scale)),
        z: center.z + rnd((isEmber ? 0.28 : 0.16) * scale),
        birth: 0,
        vx: Math.sin(a) * spd,
        vy: (isEmber ? rng(1.8, 5.0) : rng(1.2, 3.8)) * scale,
        vz: Math.cos(a) * spd,
        life: isEmber ? rng(0.35, 0.82) : rng(0.42, 0.85),
        size0: s0,
        size1: legacy ? s0 * 0.35 : rng(0.38, 0.7) * scale,
        kind: legacy ? 6 : 4,
        seed: isEmber ? rng(0.45, 0.85) : rng(0.75, 1.0),
      })
    }
    const wispCloud = createParticleCloud(wispSeeds, legacy ? debrisPal : earth, {
      ...this.physics(at),
      smokeDarken: !legacy,
      puffOpacity: 0.48,
      gravity: !legacy ? 0 : element === "lightning" || element === "frost" ? 3.5 : -1.6,
      drag: 1.35,
      curl: 0.22,
      emissive: 1.4,
    })
    for (const part of [debrisCloud, chunks, sparks, wispCloud]) {
      if (!part) continue
      objects.push(part.mesh)
      disposers.push(() => part.dispose())
    }

    if (at.id) this.host.hit(at.id, flash, scale)
    this.burstLight(center, element ?? "blood", { color: ringColor, scale: Math.max(0.7, scale), duration: 0.48 })
    this.host.impact?.({
      worldPos: center,
      duration: 0.42,
      shockwave: 0.42 * scale,
      flash: 0.22,
      chroma: 0.0035,
      colorA: ringColor,
      colorB: "#fff2d6",
    })
    return this.add(
      D,
      objects,
      (t, _dt, self) => {
        const s = t * D
        const rt = Math.min(1, s / 0.4)
        ring.update({ strength: 0.95 * groundFlare(rt), time: s, front: groundSpread(rt) })
        chunks?.update(s)
        sparks?.update(s, { viewportH: this.viewportH })
        debrisCloud?.update(s, { alpha: 1, viewportH: this.viewportH })
        wispCloud.update(s, { alpha: 1, viewportH: this.viewportH })
        this.lamp(self, center, ringColor, 4.0 * scale * Math.exp(-s / 0.14))
      },
      () => {
        for (const fn of disposers) fn()
      }
    )
  }

  // Elemental mist: noise-eroded volumetric puffs (premultiplied so shadow/smoke actually darken) + elemental accents.
  private mist(at: EffectEnd, element?: Element, signed = false) {
    const pal = element ? paletteOf(element) : FOG_PALETTE
    const color = element ? effectColor(element) : "#c9ccd2"
    const D = 2.5
    const disposers: (() => void)[] = []
    const objects: THREE.Object3D[] = []

    const nPuffs = scaleCount(34, this.tier, 12)
    const nAccents = scaleCount(26, this.tier, 8)
    const seeds: ParticleSeed[] = []
    for (let i = 0; i < nPuffs; i++) {
      const ang = (i / nPuffs) * Math.PI * 2 + rnd(0.35)
      const rad = rng(0.15, 0.9)
      const outSpd = rng(0.35, 0.95)
      seeds.push({
        x: at.at.x + Math.cos(ang) * rad,
        y: rng(0.28, 1.35),
        z: at.at.z + Math.sin(ang) * rad,
        birth: rng(0, 0.45),
        vx: Math.cos(ang) * outSpd,
        vy: element === "frost" ? rng(-0.18, 0.08) : element === "fire" ? rng(0.3, 0.75) : rng(0.05, 0.35),
        vz: Math.sin(ang) * outSpd,
        life: rng(1.5, 2.25),
        size0: rng(0.42, 0.72),
        size1: rng(1.05, 1.65),
        spin: rnd(0.55),
        kind: 4,
      })
    }
    for (let i = 0; i < nAccents; i++) {
      const ang = Math.random() * Math.PI * 2
      const rad = rng(0.2, 1.35)
      const birth = rng(0.05, 0.75)
      const life = rng(0.95, 1.65)
      const ox = at.at.x + Math.cos(ang) * rad
      const oy = rng(0.2, 1.55)
      const oz = at.at.z + Math.sin(ang) * rad
      if (element === "fire") {
        const isFlame = i % 3 === 0
        seeds.push({ x: ox, y: oy * 0.65, z: oz, birth, vx: rnd(0.45), vy: rng(0.6, 1.4), vz: rnd(0.45), life: rng(0.6, 1.1), size0: isFlame ? rng(0.15, 0.25) : rng(0.022, 0.038), size1: 0.01, spin: 0.035, kind: isFlame ? 0 : 1 })
      } else if (element === "lightning") {
        seeds.push({ x: ox, y: oy, z: oz, birth, vx: rnd(1.5), vy: rnd(0.9), vz: rnd(1.5), life: rng(0.35, 0.7), size0: rng(0.02, 0.034), size1: 0.008, spin: 0.03, kind: 1 })
      } else if (element === "nature") {
        const isLeaf = i % 2 === 0
        seeds.push({ x: ox, y: oy, z: oz, birth, vx: rnd(0.45), vy: rng(0.15, 0.65), vz: rnd(0.45), life, size0: isLeaf ? rng(0.065, 0.1) : rng(0.055, 0.1), size1: isLeaf ? 0.055 : 0.015, kind: isLeaf ? 5 : 3 })
      } else if (element === "shadow") {
        seeds.push({ x: ox, y: oy, z: oz, birth, vx: rnd(0.35), vy: rng(0.15, 0.55), vz: rnd(0.35), life, size0: rng(0.07, 0.14), size1: 0.02, kind: 3 })
      } else {
        // frost, radiant, arcane, or neutral fog
        seeds.push({ x: ox, y: oy, z: oz, birth, vx: rnd(0.3), vy: element === "frost" ? rng(-0.2, 0.15) : rng(0.15, 0.55), vz: rnd(0.3), life, size0: rng(0.05, 0.105), size1: 0.015, kind: i % 2 === 0 ? 2 : 3 })
      }
    }

    const darkMist = element === "shadow" || element === "fire" || element === "lightning"
    for (const seed of seeds) seed.y += this.ground(at)
    const cloud = createParticleCloud(seeds, pal, {
      ...this.physics(at),
      gravity: element === "frost" ? 0.12 : 0,
      drag: 0.55,
      curl: 0.35,
      emissive: element === "shadow" ? 1.45 : element ? 1.5 : 0.6,
      useFireRamp: element === "fire",
      puffOpacity: signed ? 0.19 : element === "shadow" ? 0.64 : darkMist ? 0.58 : element === "frost" ? 0.5 : 0.44,
      smokeDarken: darkMist,
      renderOrder: 7,
    })
    objects.push(cloud.mesh)
    disposers.push(() => cloud.dispose())

    // Subtle ground fog/elemental ring beneath the mist
    const ground = createGroundMark(pal, { radius: 1.75, intensity: element ? 0.75 : 0.35 })
    ground.mesh.position.set(at.at.x, this.ground(at) + 0.035, at.at.z)
    objects.push(ground.mesh)
    disposers.push(() => ground.dispose())

    // Brief internal storm flash arc for lightning mist
    let stormArc: LightningBoltHandle | null = null
    if (element === "lightning") {
      stormArc = createLightningBolt(pal, { branches: 2, subBranches: 1 })
      objects.push(stormArc.mesh)
      disposers.push(() => stormArc!.dispose())
    }
    const arcA = new THREE.Vector3()
    const arcB = new THREE.Vector3()
    const baseSeed = Math.random() * 100

    if (at.id) this.host.hit(at.id, color, 0.25)
    return this.add(
      D,
      objects,
      (t, _dt, self) => {
        const s = t * D
        const k = fade(t, 0.18, 0.6)
        cloud.update(s, { alpha: fade(t, 0.14, 0.72), viewportH: this.viewportH })
        ground.update({ time: s, reveal: Math.min(1, s / 0.55), fade: k * 0.75, rot: s * 0.22, heat: 0.55 * (1 - t * 0.6) })
        if (stormArc) {
          const step = Math.floor(s / 0.36)
          const phase = (s % 0.36) / 0.36
          const flash = phase < 0.38 ? (1 - phase / 0.38) * k : 0
          arcA.set(at.at.x + Math.cos(step * 2.3) * 0.9, this.ground(at) + 0.6 + (step % 2) * 0.5, at.at.z + Math.sin(step * 2.3) * 0.9)
          arcB.set(at.at.x - Math.cos(step * 2.3) * 0.9, this.ground(at) + 1.1, at.at.z - Math.sin(step * 2.3) * 0.9)
          stormArc.set({
            a: arcA,
            b: arcB,
            reveal: 1,
            intensity: 1.5 * flash,
            width: 0.022,
            jag: 0.2,
            seed: baseSeed + step * 19.1,
            branchSeed: baseSeed + 7.3 + step * 11.7,
            viewportH: this.viewportH,
          })
        }
        if (element) this.lamp(self, at.at, pal.light, (element === "shadow" ? 1.1 : 1.5) * k)
      },
      () => {
        for (const fn of disposers) fn()
      }
    )
  }

  // ── Objects ──
  // An object held up before someone shown as a card, with no hand to hold it. Handed on, it is shown beside them,
  // then beside the receiver from `handed` seconds, as the camera cuts between the two (stage.ts, prop).
  prop(kind: PropKind, holder: EffectEnd, receiver?: EffectEnd, handed = 1.6): Promise<void> {
    this.announce(kind, !!receiver, holder.at)
    const item = propMesh(kind, this.host.propModels?.get(kind))
    const hand = (end: EffectEnd, out: THREE.Vector3) => {
      const toCam = this.host.camera.position.clone().sub(end.at).setY(0).normalize()
      const side = new THREE.Vector3(toCam.z, 0, -toCam.x)
      return out.copy(end.at).addScaledVector(toCam, 0.35).addScaledVector(side, 0.3)
    }
    const a = hand(holder, new THREE.Vector3())
    const b = receiver ? hand(receiver, new THREE.Vector3()) : a
    const seconds = receiver ? handed + 2.4 : 3
    const lit = kind === "lantern" || kind === "torch"
    return this.add(seconds, [item], (t, _dt, self) => {
      item.position.copy(t * seconds < handed ? a : b)
      if (item.userData.borrowedProp) item.quaternion.copy(this.host.camera.quaternion)
      const k = fade(t, 0.06, 0.9)
      item.scale.setScalar(k)
      item.visible = k > 0.02
      if (lit) this.lamp(self, item.position, "#ffb35c", 1.8 * k)
    }, () => disposePropObject(item)).then(() => {})
  }
  // An object taken in hand or handed over, for the host to sound.
  announce(kind: PropKind, passed: boolean, at?: THREE.Vector3) {
    this.host.event?.({ type: "prop", kind, passed, ...(at ? this.soundPosition(at) : {}) })
  }
}

const mat = (color: string, o: { metal?: number; rough?: number; glow?: string } = {}) =>
  new THREE.MeshStandardMaterial({ color, metalness: o.metal ?? 0, roughness: o.rough ?? 0.75, emissive: o.glow ?? "#000000", emissiveIntensity: o.glow ? 1.2 : 0 })
const PARCHMENT = "#e9dab4"
const LEATHER = "#6e4a2e"

// Each object at a size that reads beside a figure: about half again its real size.
export function propMesh(kind: PropKind, template?: THREE.Object3D): THREE.Object3D {
  const g = new THREE.Group()
  if (template) {
    g.userData.borrowedProp = true
    g.add(template.clone())
    return g
  }
  if (isImplement(kind)) {
    const item = implementModel(kind)
    item.scale.setScalar(1 / 0.45)
    g.add(item)
    return g
  }
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geo, m)
    mesh.position.set(x, y, z)
    g.add(mesh)
    return mesh
  }
  switch (kind) {
    case "scrollcase": {
      // A leather tube with brass bands, its cap held shut by a black wax seal across the seam.
      const brass = mat("#b08a3a", { metal: 0.8, rough: 0.35 })
      add(new THREE.CylinderGeometry(0.07, 0.07, 0.4, 18), mat("#3a2618", { rough: 0.6 }), -0.03).rotation.z = Math.PI / 2
      add(new THREE.CylinderGeometry(0.076, 0.076, 0.12, 18), mat("#2c1c12", { rough: 0.55 }), 0.2).rotation.z = Math.PI / 2
      for (const x of [-0.236, 0.262]) add(new THREE.CylinderGeometry(0.062, 0.062, 0.012, 18), brass, x).rotation.z = Math.PI / 2
      for (const x of [-0.19, -0.05]) add(new THREE.TorusGeometry(0.073, 0.008, 6, 22), brass, x).rotation.y = Math.PI / 2
      add(new THREE.CylinderGeometry(0.038, 0.042, 0.016, 16), mat("#141012", { rough: 0.3 }), 0.14, 0, 0.074).rotation.x = Math.PI / 2
      add(new THREE.CylinderGeometry(0.022, 0.022, 0.006, 12), mat("#2a2226", { rough: 0.25 }), 0.14, 0, 0.084).rotation.x = Math.PI / 2
      break
    }
    case "letter":
      add(new THREE.BoxGeometry(0.32, 0.22, 0.01), mat(PARCHMENT))
      add(new THREE.CylinderGeometry(0.03, 0.03, 0.012, 12), mat("#9a2222"), 0, 0, 0.01).rotation.x = Math.PI / 2
      break
    case "map":
      add(new THREE.BoxGeometry(0.55, 0.4, 0.008), mat(PARCHMENT))
      add(new THREE.BoxGeometry(0.4, 0.012, 0.01), mat("#7a5a3a"), 0, 0.05, 0.005)
      add(new THREE.BoxGeometry(0.012, 0.25, 0.01), mat("#7a5a3a"), -0.08, 0, 0.005)
      break
    case "pouch":
      add(new THREE.SphereGeometry(0.12, 14, 10), mat(LEATHER)).scale.set(1, 1.15, 0.9)
      add(new THREE.CylinderGeometry(0.035, 0.06, 0.06, 10), mat(LEATHER), 0, 0.15)
      break
    case "coin":
      add(new THREE.CylinderGeometry(0.06, 0.06, 0.012, 20), mat("#e0b44a", { metal: 0.9, rough: 0.3 })).rotation.x = Math.PI / 2
      break
    case "key":
      add(new THREE.TorusGeometry(0.05, 0.012, 8, 18), mat("#b08a3a", { metal: 0.8, rough: 0.35 }), 0, 0.1)
      add(new THREE.BoxGeometry(0.018, 0.2, 0.018), mat("#b08a3a", { metal: 0.8, rough: 0.35 }), 0, -0.03)
      add(new THREE.BoxGeometry(0.05, 0.02, 0.018), mat("#b08a3a", { metal: 0.8, rough: 0.35 }), 0.025, -0.11)
      break
    case "relic":
      add(new THREE.OctahedronGeometry(0.13), mat("#dff4ff", { glow: "#6fb8ff", rough: 0.2 })).scale.set(0.8, 1.3, 0.8)
      add(new THREE.CylinderGeometry(0.06, 0.08, 0.06, 8), mat("#8a6a3a", { metal: 0.7 }), 0, -0.19)
      break
    case "lantern":
      add(new THREE.BoxGeometry(0.16, 0.24, 0.16), mat("#2e2a26", { metal: 0.6, rough: 0.5 })).scale.set(1, 1, 1)
      add(new THREE.BoxGeometry(0.12, 0.18, 0.12), mat("#ffd08a", { glow: "#ffb35c" }))
      add(new THREE.TorusGeometry(0.05, 0.008, 6, 14), mat("#2e2a26", { metal: 0.6 }), 0, 0.17)
      break
    case "torch":
      add(new THREE.CylinderGeometry(0.025, 0.03, 0.45, 8), mat("#5a3a22"), 0, -0.1)
      add(new THREE.ConeGeometry(0.07, 0.18, 10), mat("#ffb347", { glow: "#ff7a2e" }), 0, 0.2)
      break
    case "blade":
      add(new THREE.BoxGeometry(0.05, 0.62, 0.012), mat("#c9ced4", { metal: 0.9, rough: 0.25 }), 0, 0.2)
      add(new THREE.BoxGeometry(0.2, 0.03, 0.03), mat("#8a6a3a", { metal: 0.6 }), 0, -0.12)
      add(new THREE.CylinderGeometry(0.02, 0.02, 0.14, 8), mat(LEATHER), 0, -0.2)
      break
    case "bow": {
      add(new THREE.TorusGeometry(0.42, 0.016, 6, 24, Math.PI * 0.75), mat("#7a5232"), 0, 0).rotation.z = Math.PI * 0.625
      const s = Math.sin(Math.PI * 0.375) * 0.42
      add(new THREE.BoxGeometry(0.004, s * 2, 0.004), mat("#e8e0d0"), -Math.cos(Math.PI * 0.375) * 0.42 + 0.02, 0)
      break
    }
    case "gem":
      add(new THREE.IcosahedronGeometry(0.08), mat("#7fe3ff", { glow: "#2aa8d8", rough: 0.1 }))
      break
    case "pack":
      add(new THREE.BoxGeometry(0.36, 0.44, 0.2), mat(LEATHER))
      add(new THREE.BoxGeometry(0.37, 0.16, 0.22), mat("#5a3a22"), 0, 0.16)
      add(new THREE.BoxGeometry(0.04, 0.4, 0.02), mat("#3a2616"), -0.1, 0, 0.11)
      add(new THREE.BoxGeometry(0.04, 0.4, 0.02), mat("#3a2616"), 0.1, 0, 0.11)
      break
  }
  g.traverse((o) => {
    o.castShadow = true
  })
  return g
}
