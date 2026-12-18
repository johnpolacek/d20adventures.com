import * as THREE from "three"
import { effectColor, type Element } from "./effects"
import { createRand } from "./kit/rng"
import { marks } from "./spell-marks"
import { createParticleCloud, paletteOf, type ParticleCloudHandle, type ParticleSeed } from "./spell-vfx"
import { Strokes } from "./spell-traces"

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

// Reconcile the rules snapshot separately from transient casts. Reading another
// sentence clears missiles, but a wall belongs to the encounter until it expires.
export class MagicLayer {
  readonly group = new THREE.Group()
  private items = new Map<string, { spec: LastingMagic; view: ReturnType<typeof build>; anchor?: Anchor }>()
  constructor(private bearer: (id: string) => Anchor | undefined, private ground: (x: number, z: number) => number) {}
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
  }
}
