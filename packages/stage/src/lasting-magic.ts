import * as THREE from "three"
import { effectColor, type Element } from "./effects"
import { AFTERMATH_TIER, aftermathTierConfig, fireballAftermathLayout, type AftermathTierConfig } from "./fireball"
import { createRand } from "./kit/rng"
import type { TierName } from "./quality"
import { marks } from "./spell-marks"
import {
  createDustPuff,
  createGroundGlow,
  createGroundMark,
  createParticleCloud,
  DUST_SECONDS,
  EARTH_PALETTE,
  paletteOf,
  RESIDUE_STYLE,
  type GroundGlowHandle,
  type GroundMarkHandle,
  type ParticleCloudHandle,
  type ParticleSeed,
  type Residue,
} from "./spell-vfx"
import { Strokes } from "./spell-traces"

export { AFTERMATH_TIER, aftermathTierConfig, type AftermathTierConfig }

type Point = [number, number]
type Anchor = { x: number; y: number; z: number; height: number }
export type LastingMagic = {
  key: string
  kind: "wall" | "ward" | "summon" | "field"
  element: Element
  mark: keyof typeof marks
  bearer?: string
  at?: Point
  to?: Point
  radius?: number
}

/**
 * What an impact leaves on the floor. Its embers, mist and glow go within seconds. Its mark (char, ice, acid, cracks)
 * stays for the encounter, until newer ones push it out. A seal of light, shadow or the arcane goes with its glow, since
 * one left lying there would read as a spell still at work.
 */
export interface AftermathSpec {
  /** None for a blow of plain steel. */
  element?: Element
  /** The mark that stays, where it is not the element's own. Null leaves none. */
  residue?: Residue | null
  /** World-space floor anchor [x, y, z] in metres. */
  at: [number, number, number]
  radius?: number
  /** Seconds the embers, mist and glow last. */
  duration?: number
  intensity?: number
  /** Major blast (Fireball, full elemental burst) spawns extra smoldering patches and denser embers. */
  major?: boolean
}

const RESIDUE: Partial<Record<Element, Residue>> = { fire: "char", frost: "ice", nature: "acid", lightning: "cracks" }
/** Acid, venom and the green world share an element. The spell's own mark tells which of them lies on the floor. */
export const natureResidue = (mark?: keyof typeof marks): Residue | null =>
  mark === "mountain" ? "cracks" : mark === "leaf" ? null : "acid"

/** A mark's strength as it ages: whole for `from` seconds, then worn down to `least` by `to`, where it stays. */
export const WEAR = { from: 45, to: 240, least: 0.72 } as const
/** The embers left in char once its glow is gone, as a share of its first heat, and how many seconds they take to die to a third. */
const SMOULDER = { heat: 0.16, seconds: 40 }
/** The most dust puffs in the air at once. */
const MAX_DUST = 3

const tau = 2 * Math.PI
const { sin, cos } = Math
type Path = (u: number) => [number, number, number]

function build(spec: LastingMagic) {
  const { kind, at, to, mark } = spec
  const root = new THREE.Group()
  root.name = "magic:" + spec.key
  const color = new THREE.Color(effectColor(spec.element))
  const edge = color.clone().lerp(new THREE.Color("#fff6de"), 0.48)
  const lines = new Strokes()
  let flames: ParticleCloudHandle | undefined
  const draw = (path: Path, width = 0.046, ink = color, steps = 40) =>
    lines.line(Array.from({ length: steps + 1 }, (_, j) => path(j / steps)), ink, width)
  const ring = (r: number, y: number, width = 0.04) => draw(u => [r * cos(tau * u), y, r * sin(tau * u)], width)
  const veil = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
  veil.forceSinglePass = true
  if (kind === "wall" && at && to) {
    const dx = to[0] - at[0], dz = to[1] - at[1]
    const length = Math.max(0.3, Math.hypot(dx, dz))
    root.rotation.y = -Math.atan2(dz, dx)
    const n = Math.min(56, Math.max(5, Math.ceil(length * 3)))
    const flame = mark === "flame"
    if (flame) {
      const seeds: ParticleSeed[] = []
      const rand = createRand(4389)
      for (let i = 0; i < n * 17; i++) {
        const u = (i + 0.5) / (n * 17), noise = rand()
        const spark = i % 5 === 0
        seeds.push({
          x: dx * (u - 0.5), y: 0.12 + noise * 0.2, z: dz * (u - 0.5),
          vx: sin(i * 3.4) * 0.19, vy: 2.2 + 1.4 * noise, vz: cos(i * 1.7) * 0.19,
          birth: rand(), life: spark ? 1.25 : 0.46 + 0.45 * rand(),
          size0: spark ? 0.022 : 0.28 + noise * 0.23, size1: spark ? 0.005 : 0.14,
          seed: noise, kind: spark ? 1 : 0, rot: 0, spin: (rand() - 0.5) * 0.45,
        })
      }
      flames = createParticleCloud(seeds, paletteOf("fire"), { loop: true, useFireRamp: true, drag: 0.42, curl: 0.22, emissive: 1.25 })
      root.add(flames.mesh)
    } else {
      const ridge = (i: number) => 1.86 + (mark === "cube" ? 0 : 0.21 * sin(i * 4.2) + 0.13 * cos(i * 1.7))
      const curtain = new THREE.Mesh(new THREE.PlaneGeometry(length, 1.8, n, 1), veil)
      const p = curtain.geometry.attributes.position
      for (let i = 0; i <= n; i++) {
        p.setY(i, ridge(i) - 0.9)
        const x = (i / n - 0.5) * length
        draw(u => [x, ridge(i) * u, 0], 0.042, i % 2 ? color : edge, 12)
      }
      curtain.position.y = 0.9
      root.add(curtain)
    }
    for (const y of flame ? [0.08, 0.18] : [0.08, 0.18, 1.62]) draw(u => [length * (u - 0.5), y + (flame ? sin(u * 25) * 0.06 : 0), 0], 0.07)
  } else if (kind === "ward") {
    const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 18), veil)
    shell.scale.set(0.82, 1.12, 0.82)
    shell.position.y = 1
    root.add(shell)
    for (let i = 0; i < 6; i++) {
      const a = i * tau / 6
      draw(u => {
        const v = 0.47 + 2.47 * u
        return [0.82 * sin(v) * cos(a + u), 1 - 1.12 * cos(v), 0.82 * sin(v) * sin(a + u)]
      }, 0.033)
    }
    ring(0.55, 0.17)
    ring(0.57, 1.8)
  } else {
    const r = spec.radius ?? 0.74
    ring(r, 0.045, 0.065)
    ring(0.93 * r, 0.05, 0.032)
    for (let i = 0; i < 12; i++) {
      const a = i * tau / 12
      draw(u => [r * (0.8 + u * 0.2) * cos(a), 0.055 + u * 0.12, r * (0.8 + u * 0.2) * sin(a)], 0.047, edge, 2)
    }
    if (kind === "summon") {
      for (let i = 0; i < 3; i++) draw(u => {
        const a = i * tau / 3 + 4 * u
        return [0.69 * (1 - u) * cos(a), 0.05 + u * 1.12, 0.69 * (1 - u) * sin(a)]
      })
    }
  }
  const body = lines.mesh()
  root.add(body)
  const emblem = new Strokes()
  const size = kind === "summon" ? 0.45 : 0.19
  for (const stroke of marks[mark]) {
    const points: [number, number, number][] = []
    for (let j = 0; j < stroke.length; j += 2) points.push([stroke[j] * size, stroke[j + 1] * size, 0])
    emblem.line(points, edge, kind === "summon" ? 0.068 : 0.04)
  }
  const seal = emblem.mesh()
  root.add(seal)
  let age = 0
  const update = (dt: number, camera: THREE.Camera, anchor?: Anchor) => {
    root.visible = !!anchor
    if (!anchor) return
    age = dt === 0 ? Math.max(age, 0.42) : age + dt
    const pulse = sin(2.4 * age)
    const height = kind === "ward" ? anchor.height / 1.85 : 1
    root.position.set(anchor.x, anchor.y, anchor.z)
    root.scale.setScalar(height)
    if (kind !== "wall") root.rotation.y = age * 0.24
    const rise = THREE.MathUtils.smoothstep(age, 0, 0.42)
    flames?.update(age, { anchor: root.position, alpha: rise })
    body.material.uniforms.age.value = 1.1 + age * 0.35
    body.material.uniforms.power.value = (0.47 + pulse * 0.08) * rise
    veil.opacity = (kind === "wall" ? 0.22 : 0.075) * rise * (1 + pulse * 0.15)
    if (kind === "wall") body.scale.y = mark === "flame" ? 1 + pulse * 0.04 : 1
    seal.position.y = (kind === "ward" ? 2.21 : kind === "field" ? 0.33 : 1.19) + 0.05 * pulse
    seal.position.z = kind === "wall" ? 0.03 : 0
    seal.rotation.y = Math.atan2(camera.position.x - anchor.x, camera.position.z - anchor.z) - root.rotation.y
    seal.material.uniforms.age.value = 1.1 + age * 0.4
    seal.material.uniforms.power.value = (0.85 + pulse * 0.16) * rise
  }
  const dispose = () => {
    flames?.mesh.removeFromParent()
    flames?.dispose()
    root.removeFromParent()
    root.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose() })
    body.material.dispose()
    seal.material.dispose()
    veil.dispose()
  }
  return { root, update, dispose }
}

interface ActiveAftermath {
  root: THREE.Group
  update: (dt: number) => boolean
  dispose: () => void
}

function buildAftermath(spec: AftermathSpec, tier: TierName, seed: number): ActiveAftermath {
  const cfg = aftermathTierConfig(tier)
  const residue = spec.residue === undefined ? (spec.element ? RESIDUE[spec.element] : "cracks") : spec.residue
  // Stone split by a blow, or by a spell of the earth, is only stone.
  const pal = spec.element && !(residue === "cracks" && spec.element !== "lightning") ? paletteOf(spec.element) : EARTH_PALETTE
  const radius = spec.radius ?? (spec.major ? 2.1 : 1.35)
  const duration = Math.max(1.8, (spec.duration ?? (spec.major ? 6.8 : 4.8)) * cfg.durationScale)
  const intensity = (spec.intensity ?? 1) * cfg.intensity
  const major = Boolean(spec.major)

  const root = new THREE.Group()
  root.name = `aftermath:${spec.element ?? "steel"}`
  root.position.set(spec.at[0], spec.at[1], spec.at[2])

  const decal: GroundMarkHandle = createGroundMark(pal, {
    style: residue ? RESIDUE_STYLE[residue] : pal.sigilStyle,
    radius,
    seed,
    intensity: intensity * (spec.element === "fire" ? 1.25 : 1.05),
    charge: spec.element === "lightning" ? 1 : 0,
  })
  decal.mesh.position.set(0, 0.032, 0)
  // A mark that stays lies under the turn ring and the tactics marks (3), and over any older one.
  decal.mesh.renderOrder = residue ? 1 + (seed % 97) / 97 : 4
  root.add(decal.mesh)

  const glows: { handle: GroundGlowHandle; strength: number; phase: number }[] = []
  let cloud: ParticleCloudHandle | null = null

  if (spec.element === "fire") {
    // Subtle smoldering coal-bed underglow + discrete charred ember patches (tier-scaled via fireball.ts).
    const layout = fireballAftermathLayout({ radius, duration, tier, major, seed })
    const coreBed = createGroundGlow("#d93d08", {
      radius: radius * 0.74,
      fill: 0.16,
      band: 0.28,
      width: radius * 0.22,
      wobble: radius * 0.26,
      grain: 0.84,
      seed,
    })
    coreBed.mesh.position.set(0, 0.036, 0)
    coreBed.mesh.renderOrder = 5
    root.add(coreBed.mesh)
    glows.push({ handle: coreBed, strength: 0.34 * intensity, phase: 0 })

    for (let i = 0; i < layout.patches.length; i++) {
      const p = layout.patches[i]
      const patch = createGroundGlow(p.color, {
        radius: p.radius,
        fill: 0.26,
        band: 0.62,
        width: Math.max(0.12, p.radius * 0.32),
        wobble: p.radius * 0.34,
        grain: 0.82,
        seed: p.seed,
      })
      patch.mesh.position.set(p.offsetX, 0.038 + i * 0.001, p.offsetZ)
      patch.mesh.renderOrder = 5
      root.add(patch.mesh)
      glows.push({ handle: patch, strength: 0.48 * intensity, phase: i * 1.9 + 0.7 })
    }

    if (layout.embers.length > 0) {
      cloud = createParticleCloud(layout.embers, pal, {
        floorY: spec.at[1],
        gravity: -0.25,
        drag: 0.85,
        curl: 0.32,
        emissive: 2.1,
        useFireRamp: true,
        puffOpacity: 0.34,
        smokeDarken: true,
        renderOrder: 6,
      })
      root.add(cloud.mesh)
    }
  } else if (spec.element === "radiant") {
    // Golden radiant floor ring + gently rising golden motes.
    const halo = createGroundGlow("#ffd870", {
      radius: radius * 0.96,
      fill: 0.16,
      band: 0.85,
      width: 0.22,
      wobble: 0.06,
      grain: 0.35,
      seed,
    })
    halo.mesh.position.set(0, 0.036, 0)
    halo.mesh.renderOrder = 5
    root.add(halo.mesh)
    glows.push({ handle: halo, strength: 0.68 * intensity, phase: 0 })

    if (cfg.emberScale > 0) {
      const rand = createRand(Math.floor(seed * 521) + 7)
      const n = Math.max(5, Math.round((major ? 28 : 16) * cfg.emberScale))
      const seeds: ParticleSeed[] = []
      for (let i = 0; i < n; i++) {
        const a = rand() * tau
        const r = radius * (0.25 + rand() * 0.65)
        seeds.push({
          x: cos(a) * r,
          y: 0.08 + rand() * 0.2,
          z: sin(a) * r,
          birth: rand() * Math.max(0.3, duration * 0.65),
          vx: 0,
          vy: 0.35 + rand() * 0.6,
          vz: 0,
          life: 0.9 + rand() * 1.1,
          size0: 0.035 + rand() * 0.045,
          size1: 0.008,
          kind: i % 3 === 0 ? 3 : 2,
          seed: rand(),
        })
      }
      cloud = createParticleCloud(seeds, pal, { floorY: spec.at[1], drag: 0.4, curl: 0.16, emissive: 1.9, renderOrder: 6 })
      root.add(cloud.mesh)
    }
  } else if (spec.element === "frost") {
    // Chilled floor shimmer + low cold mist puffs and sparkling ice crystals.
    if (cfg.emberScale > 0) {
      const rand = createRand(Math.floor(seed * 613) + 11)
      const n = Math.max(5, Math.round((major ? 26 : 14) * cfg.emberScale))
      const seeds: ParticleSeed[] = []
      for (let i = 0; i < n; i++) {
        const a = rand() * tau
        const r = radius * Math.sqrt(rand()) * 0.85
        const isMist = i % 3 === 0
        seeds.push({
          x: cos(a) * r,
          y: isMist ? 0.12 : 0.08 + rand() * 0.25,
          z: sin(a) * r,
          birth: rand() * Math.max(0.3, duration * 0.65),
          vx: (rand() - 0.5) * 0.25,
          vy: isMist ? 0.04 + rand() * 0.1 : 0.18 + rand() * 0.32,
          vz: (rand() - 0.5) * 0.25,
          life: isMist ? 1.3 + rand() * 1.0 : 0.8 + rand() * 0.9,
          size0: isMist ? 0.22 : 0.03 + rand() * 0.04,
          size1: isMist ? 0.52 : 0.008,
          kind: isMist ? 4 : 2,
          seed: rand(),
        })
      }
      cloud = createParticleCloud(seeds, pal, { floorY: spec.at[1], drag: 0.6, curl: 0.15, emissive: 1.65, puffOpacity: 0.3, renderOrder: 6 })
      root.add(cloud.mesh)
    }
  } else if (cfg.emberScale > 0 && pal !== EARTH_PALETTE) {
    // Residual static sparks (lightning), fumes (acid), leaves/spores (nature), dark wisps (shadow), or motes (arcane).
    const rand = createRand(Math.floor(seed * 733) + 23)
    const n = Math.max(5, Math.round((major ? 22 : 12) * cfg.emberScale))
    const seeds: ParticleSeed[] = []
    for (let i = 0; i < n; i++) {
      const a = rand() * tau
      const r = radius * Math.sqrt(rand()) * 0.85
      const kind: ParticleSeed["kind"] =
        spec.element === "lightning" ? 1
        : spec.element === "nature" ? (i % 2 === 0 ? (residue === "acid" ? 4 : 5) : 3)
        : spec.element === "shadow" ? (i % 2 === 0 ? 4 : 3)
        : 2
      seeds.push({
        x: cos(a) * r,
        y: 0.08 + rand() * 0.18,
        z: sin(a) * r,
        birth: rand() * Math.max(0.3, duration * 0.6),
        vx: (rand() - 0.5) * (spec.element === "lightning" ? 0.9 : 0.25),
        vy: spec.element === "lightning" ? 0.5 + rand() * 0.9 : 0.24 + rand() * 0.45,
        vz: (rand() - 0.5) * (spec.element === "lightning" ? 0.9 : 0.25),
        life: spec.element === "lightning" ? 0.35 + rand() * 0.45 : 0.9 + rand() * 1.1,
        size0: kind === 4 ? 0.22 : kind === 1 ? 0.02 : 0.045,
        size1: kind === 4 ? 0.48 : 0.008,
        spin: kind === 1 ? 0.025 : (rand() - 0.5) * 2,
        kind,
        seed: rand(),
      })
    }
    cloud = createParticleCloud(seeds, pal, {
      floorY: spec.at[1],
      drag: 0.9,
      curl: 0.22,
      emissive: 1.75,
      puffOpacity: spec.element === "shadow" ? 0.52 : 0.34,
      smokeDarken: spec.element === "shadow",
      renderOrder: 6,
    })
    root.add(cloud.mesh)
  }

  // Particles are placed in the world and not by their parent (PARTICLE_VERT), so they are told where the mark is.
  const anchor = root.position.clone()
  // The glow and the particles are freed as soon as they are spent. A mark left lying costs one quad.
  const settle = () => {
    for (const g of glows) {
      g.handle.mesh.removeFromParent()
      g.handle.dispose()
    }
    glows.length = 0
    cloud?.mesh.removeFromParent()
    cloud?.dispose()
    cloud = null
  }

  let age = 0
  const entry: ActiveAftermath = {
    root,
    update(dt: number) {
      age = dt === 0 ? Math.max(age, 0.25) : age + dt
      if (age >= duration) {
        if (!residue) return false
        settle()
      }
      const reveal = THREE.MathUtils.smoothstep(age, 0, 0.18)
      const fadeOut = 1 - THREE.MathUtils.smoothstep(age, duration * 0.62, duration)
      const cool = 1 - THREE.MathUtils.smoothstep(age, duration * 0.08, duration * 0.85)
      const worn = THREE.MathUtils.lerp(1, WEAR.least, THREE.MathUtils.smoothstep(age, WEAR.from, WEAR.to))
      const embers = residue === "char" ? SMOULDER.heat * Math.exp(-age / SMOULDER.seconds) : 0
      decal.update({
        time: age,
        reveal,
        fade: (residue ? worn : fadeOut) * 0.92,
        rot: spec.element === "radiant" || spec.element === "arcane" ? age * 0.18 : 0,
        heat: Math.max(cool, embers),
      })
      for (const g of glows) {
        const flicker = spec.element === "fire" ? 0.82 + 0.18 * sin(age * 8.5 + g.phase) : 0.9 + 0.1 * sin(age * 2.6 + g.phase)
        g.handle.update({
          time: age,
          strength: g.strength * reveal * cool * fadeOut * flicker,
          front: 1,
        })
      }
      cloud?.update(age, { anchor, alpha: fadeOut })
      return true
    },
    dispose() {
      settle()
      decal.mesh.removeFromParent()
      decal.dispose()
      root.removeFromParent()
    },
  }
  entry.update(0)
  return entry
}

// Reconcile the rules snapshot separately from transient casts. Reading another
// sentence clears missiles, while lasting walls/wards and what impacts leave on the
// floor live here until they expire, are pushed out by newer ones, or the stage is cleared.
export class MagicLayer {
  readonly group = new THREE.Group()
  private items = new Map<string, { spec: LastingMagic; view: ReturnType<typeof build>; anchor?: Anchor }>()
  private aftermaths: ActiveAftermath[] = []
  private tier: TierName = "high"
  private aftermathSeq = 1
  private puffs: { cloud: ParticleCloudHandle; age: number }[] = []

  constructor(private bearer: (id: string) => Anchor | undefined, private ground: (x: number, z: number) => number) {}

  setTier(tier: TierName) {
    this.tier = tier
    const cap = aftermathTierConfig(tier).maxActive
    while (this.aftermaths.length > cap) {
      const oldest = this.aftermaths.shift()
      oldest?.dispose()
    }
  }

  /** Carries what lies where `there` says by a step: a scorched bank going past a boat adrift. */
  carryAftermath(dx: number, dz: number, there: (x: number, z: number) => boolean) {
    for (const { root } of this.aftermaths) if (there(root.position.x, root.position.z)) root.position.set(root.position.x + dx, root.position.y, root.position.z + dz)
  }
  get aftermathCount(): number {
    return this.aftermaths.length
  }

  /** Marks the floor where a blow landed, scaled by quality tier. At the tier's cap the oldest mark goes. */
  addAftermath(spec: AftermathSpec) {
    const cap = aftermathTierConfig(this.tier).maxActive
    while (this.aftermaths.length >= cap) {
      const oldest = this.aftermaths.shift()
      oldest?.dispose()
    }
    // Kept small: the shader's hash loses its grain on large numbers.
    const seed = (this.aftermathSeq++ * 13.37) % 97
    const entry = buildAftermath(spec, this.tier, seed)
    this.group.add(entry.root)
    this.aftermaths.push(entry)
  }

  clearAftermath() {
    for (const a of this.aftermaths) a.dispose()
    this.aftermaths.length = 0
    this.clearDust()
  }

  /** A low puff of dust at someone's feet, blown along `dir`. */
  addDust(at: THREE.Vector3, dir: { x: number; z: number }, strength = 1) {
    while (this.puffs.length >= MAX_DUST) this.settleDust(this.puffs.shift()!)
    const cloud = createDustPuff(at, dir, this.tier, strength)
    this.group.add(cloud.mesh)
    this.puffs.push({ cloud, age: 0 })
  }
  clearDust() {
    for (const puff of this.puffs) this.settleDust(puff)
    this.puffs.length = 0
  }
  private settleDust({ cloud }: { cloud: ParticleCloudHandle }) {
    cloud.mesh.removeFromParent()
    cloud.dispose()
  }

  sync(specs: readonly LastingMagic[]) {
    const keep = new Set<string>()
    for (const spec of specs) {
      const key = JSON.stringify(spec)
      keep.add(key)
      if (this.items.has(key)) continue
      const view = build(spec)
      view.root.visible = false
      this.group.add(view.root)
      const { at, to = at } = spec
      const x = at && to ? (at[0] + to[0]) / 2 : 0
      const z = at && to ? (at[1] + to[1]) / 2 : 0
      this.items.set(key, { spec, view, anchor: at ? { x, y: this.ground(x, z), z, height: 1.85 } : undefined })
    }
    for (const [key, { view }] of this.items) if (!keep.has(key)) {
      view.dispose()
      this.items.delete(key)
    }
  }

  update(dt: number, camera: THREE.Camera) {
    for (const { spec, view, anchor } of this.items.values()) view.update(dt, camera, anchor ?? (spec.bearer ? this.bearer(spec.bearer) : undefined))
    if (this.puffs.length)
      this.puffs = this.puffs.filter((puff) => {
        puff.age += dt
        if (puff.age >= DUST_SECONDS) {
          this.settleDust(puff)
          return false
        }
        puff.cloud.update(puff.age)
        return true
      })
    if (this.aftermaths.length)
      this.aftermaths = this.aftermaths.filter((a) => {
        if (a.update(dt)) return true
        a.dispose()
        return false
      })
  }
}
