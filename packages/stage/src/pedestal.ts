// A hero on a carved pedestal by candlelight, for the page where a player picks who to play. It is a small scene of its
// own and not a set: one figure, one pedestal and no post passes, over whatever the page paints behind it.
//
// `show` changes who stands there. The light goes down on the one, the table turns, and it comes up on the other, while
// the candles burn on. A figure once loaded is kept, so going back to a hero waits for nothing.

import * as THREE from "three"
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js"
import { figureClips, isRigged } from "./figures/clips"
import { loadModel } from "./figures/gltf"
import { carry, fingered } from "./figures/hold"
import { DEFAULT_IDLE_PACE, isIdleClip } from "./figures/idle"
import { holdProps } from "./figures/props"
import { createRand } from "./kit/rng"
import { autoTier } from "./quality"
import { STAGE_EXPOSURE } from "./render/exposure"
import { served } from "./served"

export interface PedestalHero {
  id: string
  /** The figure's folder, with no slash at its end: "/asset-library/characters/thalbern-hand-sculpt". */
  folder: string
  /** How tall they are, in metres. */
  height: number
}

export interface PedestalOptions {
  /** No breathing, flicker or turning, and one hero gives way to the next at once. */
  still?: boolean
  /** The graphics context is gone, so the page should show something else. */
  onLost?: () => void
}

/** Whether this device should be given the live figure: a real GPU, a screen that is not a phone's, and data to spare. */
export function pedestalSupported(): boolean {
  if (typeof document === "undefined") return false
  const { connection, deviceMemory } = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number }
  if (connection?.saveData || (deviceMemory !== undefined && deviceMemory < 4)) return false
  const gl = document.createElement("canvas").getContext("webgl2")
  if (!gl) return false
  const tier = autoTier(gl)
  gl.getExtension("WEBGL_lose_context")?.loseContext()
  return tier === "high"
}

type Figure = {
  root: THREE.Group
  mixer: THREE.AnimationMixer | null
  held: { update: () => void; dispose: () => void } | null
}

const TAU = Math.PI * 2
// The way a hero faces when they come into the light: a little off square, so the shoulders have depth.
const REST = -0.24
// The ground, below the table the hero stands on at 0.
const GROUND = -0.46
const TABLE = 0.92

// The candle stand's wicks, as the asset library built it (candleStand in builders/library.ts: five candles at 1.7 m).
const WICKS = Array.from({ length: 5 }, (_, i) => {
  const a = (i * TAU) / 5
  return new THREE.Vector3(Math.cos(a) * 0.09, 1.7 + 0.14 + ((i * 37) % 5) * 0.02, Math.sin(a) * 0.09)
})

// A halfling drawn to scale beside a man would leave half the picture empty, and one drawn as tall would not be a
// halfling. The small are brought part of the way up.
const shownHeight = (height: number) => 1.8 * Math.pow(THREE.MathUtils.clamp(height, 0.6, 2.4) / 1.8, 0.45)

function canvasTexture(size: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = size
  draw(canvas.getContext("2d")!)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  return map
}

const radial = (stops: [number, string][]) =>
  canvasTexture(128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [at, color] of stops) g.addColorStop(at, color)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 128, 128)
  })

const flameTexture = () =>
  canvasTexture(128, (ctx) => {
    ctx.filter = "blur(3px)"
    const g = ctx.createLinearGradient(0, 120, 0, 8)
    g.addColorStop(0, "rgba(90,120,255,.35)")
    g.addColorStop(0.18, "#ffb347")
    g.addColorStop(0.45, "#fff3cf")
    g.addColorStop(1, "rgba(255,150,50,.65)")
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(64, 8)
    ctx.bezierCurveTo(74, 48, 90, 70, 86, 94)
    ctx.bezierCurveTo(84, 112, 74, 120, 64, 120)
    ctx.bezierCurveTo(54, 120, 44, 112, 42, 94)
    ctx.bezierCurveTo(38, 70, 54, 48, 64, 8)
    ctx.fill()
  })

/** A flat ring whose texture runs round it, `repeats` times, with its foot toward the middle. */
function carvedRing(inner: number, outer: number, repeats: number) {
  const g = new THREE.RingGeometry(inner, outer, 128, 1)
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) {
    const row = Math.floor(i / 129)
    uv.setXY(i, ((i % 129) / 128) * repeats, row)
  }
  return g.rotateX(-Math.PI / 2)
}

function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.Sprite)) return
    o.geometry.dispose()
    for (const m of (Array.isArray(o.material) ? o.material : [o.material]) as THREE.Material[]) {
      for (const v of Object.values(m)) {
        if (!(v instanceof THREE.Texture)) continue
        // A model's pictures are bitmaps, whose memory waits on this and not on the texture.
        if (typeof ImageBitmap !== "undefined" && v.image instanceof ImageBitmap) v.image.close()
        v.dispose()
      }
      m.dispose()
    }
  })
}

export class HeroPedestal {
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(26, 1, 0.1, 40)
  private readonly table = new THREE.Group()
  // What lights the hero, each at its full strength. It goes down as one hero gives way to the next.
  private readonly lamps: [THREE.Light, number][] = []
  private readonly glows: [THREE.PointLight, number][] = []
  private readonly flames: { sprite: THREE.Sprite; tall: number; seed: number }[] = []
  private motes: THREE.Points | null = null
  private readonly environment: THREE.WebGLRenderTarget
  private readonly figures = new Map<string, Promise<Figure>>()
  private readonly loaded = new Set<Figure>()
  private readonly watchers: (() => void)[] = []
  private readonly still: boolean

  private standing: Figure | null = null
  // Who comes next: undefined while nobody is waiting to.
  private next: Figure | null | undefined
  private turn = 0
  private light = 0
  private lit = false
  private yaw = REST
  private spin = 0
  private settling = false
  private dragging = false
  private time = 0
  private last = 0
  private frame = 0
  private inView = true
  private slow = 0
  private disposed = false

  constructor(
    private readonly host: HTMLElement,
    { still = false, onLost }: PedestalOptions = {}
  ) {
    this.still = still
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" })
    this.renderer = renderer
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.toneMapping = THREE.AgXToneMapping
    renderer.toneMappingExposure = STAGE_EXPOSURE * 1.15
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    // A finger moving up or down still scrolls the page.
    renderer.domElement.style.cssText = "display:block;width:100%;height:100%;touch-action:pan-y"

    const pmrem = new THREE.PMREMGenerator(renderer)
    const room = new RoomEnvironment()
    this.environment = pmrem.fromScene(room, 0.04)
    room.dispose()
    pmrem.dispose()
    this.scene.environment = this.environment.texture

    this.buildLights()
    this.buildPedestal()
    this.buildCandles()
    this.buildMotes()
    this.scene.add(this.table)

    host.replaceChildren(renderer.domElement)
    this.resize()
    this.watch(onLost)
    this.frame = requestAnimationFrame(this.tick)
  }

  /**
   * Puts a hero on the pedestal. Answers false when another was asked for before this one came. Throws when the figure
   * cannot be loaded, and leaves the pedestal empty.
   */
  async show(hero: PedestalHero): Promise<boolean> {
    const turn = ++this.turn
    this.lit = false
    this.next = undefined
    let figure: Figure
    try {
      figure = await this.load(hero)
    } catch (error) {
      if (turn === this.turn) this.next = null
      throw error
    }
    if (this.disposed || turn !== this.turn) return false
    this.next = figure
    return true
  }

  /** Loads a hero's figure ahead of time. */
  async warm(hero: PedestalHero) {
    if (!this.disposed) await this.load(hero).catch(() => undefined)
  }

  dispose() {
    if (this.disposed) return
    this.disposed = true
    cancelAnimationFrame(this.frame)
    for (const stop of this.watchers) stop()
    for (const figure of this.loaded) this.release(figure)
    this.loaded.clear()
    disposeTree(this.scene)
    this.environment.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
  }

  private release(figure: Figure) {
    figure.mixer?.stopAllAction()
    figure.held?.dispose()
    figure.root.removeFromParent()
    disposeTree(figure.root)
  }

  private load(hero: PedestalHero): Promise<Figure> {
    const known = this.figures.get(hero.folder)
    if (known) return known
    const loading = this.make(hero)
    this.figures.set(hero.folder, loading)
    // One that failed may be asked for again.
    loading.catch(() => this.figures.delete(hero.folder))
    return loading
  }

  private async make(hero: PedestalHero): Promise<Figure> {
    // The middle level of detail: a megabyte or two, and what the game shows a hero in from across a room.
    const model = await loadModel(served(`${hero.folder}/lod1.glb`))
    const root = model.scene
    if (this.disposed) {
      disposeTree(root)
      throw new Error("The pedestal is gone.")
    }
    root.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(root, true)
    const tall = Math.max(box.max.y - box.min.y, 1e-3)
    // A staff is put in the hand before any clip has moved it.
    const own = isRigged(root)
    const held = own ? holdProps(root, box.min.y) : fingered(root) ? carry(root, box.min.y) : null
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      o.castShadow = o.receiveShadow = true
      o.frustumCulled = false
      const material = o.material as THREE.MeshStandardMaterial
      if (material.map) material.map.anisotropy = 8
    })
    const clips = own ? figureClips(root, tall) : model.animations
    const idle = clips.find((clip) => clip.name === "Idle") ?? clips.find((clip) => isIdleClip(clip.name))
    let mixer: THREE.AnimationMixer | null = null
    if (idle) {
      mixer = new THREE.AnimationMixer(root)
      mixer.clipAction(idle).setEffectiveTimeScale(DEFAULT_IDLE_PACE).play()
      mixer.update(0)
      held?.update()
    }
    const scale = shownHeight(hero.height) / tall
    root.scale.setScalar(scale)
    root.position.set((-(box.min.x + box.max.x) / 2) * scale, -box.min.y * scale, 0)
    const figure: Figure = { root, mixer, held }
    this.loaded.add(figure)
    await this.renderer.compileAsync(root, this.camera, this.scene)
    return figure
  }

  private buildLights() {
    const key = new THREE.DirectionalLight("#ffdcae", 3.1)
    key.position.set(-2.4, 4.2, 4.2)
    key.target.position.set(0, 0.8, 0)
    key.castShadow = true
    key.shadow.mapSize.set(2048, 2048)
    Object.assign(key.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 1, far: 12 })
    key.shadow.normalBias = 0.015
    key.shadow.bias = -0.0004
    key.shadow.radius = 4
    // Firelight along both edges, and a breath of cool from the front so the warm has something to be warm against.
    const left = new THREE.DirectionalLight("#ff9a48", 3)
    left.position.set(-3.4, 2.4, -2.8)
    const right = new THREE.DirectionalLight("#ff8436", 3.6)
    right.position.set(3.2, 2, -2.6)
    const fill = new THREE.DirectionalLight("#9db8e6", 0.5)
    fill.position.set(3, 1.4, 4)
    const sky = new THREE.HemisphereLight("#c3cbe0", "#3a2212", 0.35)
    for (const light of [key, left, right, fill, sky]) this.lamps.push([light, light.intensity])
    this.scene.add(key, key.target, left, right, fill, sky)
  }

  private buildPedestal() {
    const textures = new THREE.TextureLoader()
    const load = (name: string, color: boolean) => {
      const t = textures.load(served(`/stage/textures/${name}`))
      t.wrapS = t.wrapT = THREE.RepeatWrapping
      t.anisotropy = 8
      t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace
      return t
    }
    const granite = load("inn-granite.webp", true)
    const stone = new THREE.MeshStandardMaterial({ map: granite, bumpMap: granite, bumpScale: 1.2, color: "#77716a", roughness: 0.82 })
    const carving = new THREE.MeshStandardMaterial({
      map: load("dock-carving.webp", true),
      normalMap: load("dock-carving-normal.webp", false),
      normalScale: new THREE.Vector2(1.4, 1.4),
      color: "#7d6a4e",
      roughness: 0.5,
      metalness: 0.45,
    })
    const brass = new THREE.MeshStandardMaterial({ color: "#c08d46", roughness: 0.34, metalness: 0.9 })
    const solid = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D = this.scene) => {
      const mesh = new THREE.Mesh(g, m)
      mesh.castShadow = mesh.receiveShadow = true
      parent.add(mesh)
      return mesh
    }
    // Turned stone, from the foot to the lip. Its texture runs round at about the size it has on a wall.
    const turned = (profile: [number, number][]) => {
      const g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 96)
      const uv = g.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 5, uv.getY(i) * 0.6)
      return g
    }
    const T = TABLE
    solid(turned([[T + 0.31, GROUND], [T + 0.31, GROUND + 0.1], [T + 0.28, GROUND + 0.135], [T + 0.02, GROUND + 0.14]]), stone)
    solid(turned([[T + 0.07, GROUND + 0.14], [T + 0.06, GROUND + 0.17], [T, GROUND + 0.19], [T, -0.05], [T + 0.035, -0.035], [T + 0.035, -0.01], [T + 0.02, 0]]), stone)
    const band = new THREE.CylinderGeometry(T + 0.006, T + 0.006, 0.21, 128, 1, true)
    const around = band.attributes.uv
    for (let i = 0; i < around.count; i++) around.setX(i, around.getX(i) * 18)
    solid(band.translate(0, -0.16, 0), carving)
    const hoop = (r: number, y: number, thick: number, parent?: THREE.Object3D) => solid(new THREE.TorusGeometry(r, thick, 10, 128).rotateX(Math.PI / 2).translate(0, y, 0), brass, parent)
    hoop(T + 0.03, -0.004, 0.011)
    hoop(T + 0.29, GROUND + 0.132, 0.01)

    // The table turns with whoever stands on it.
    const top = new THREE.CircleGeometry(T + 0.02, 96).rotateX(-Math.PI / 2)
    const face = top.attributes.uv
    for (let i = 0; i < face.count; i++) face.setXY(i, face.getX(i) * 1.4, face.getY(i) * 1.4)
    solid(top, stone, this.table)
    solid(carvedRing(T - 0.25, T - 0.04, 16).translate(0, 0.002, 0), carving, this.table).castShadow = false
    solid(carvedRing(0.3, 0.46, 8).translate(0, 0.002, 0), carving, this.table).castShadow = false
    for (const r of [T - 0.03, T - 0.26, 0.47, 0.29]) hoop(r, 0.001, 0.005, this.table)

    // The ground gives out into the dark, and the page's own picture is behind it.
    const paving = load("fair-stone.webp", true)
    paving.repeat.set(7, 7)
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(6, 64).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({
        map: paving,
        color: "#3d3a38",
        roughness: 0.92,
        transparent: true,
        depthWrite: false,
        alphaMap: radial([[0, "#fff"], [0.32, "#fff"], [0.55, "#777"], [0.8, "#1a1a1a"], [1, "#000"]]),
      })
    )
    ground.position.y = GROUND
    ground.receiveShadow = true
    ground.renderOrder = -1
    this.scene.add(ground)
  }

  private buildCandles() {
    const rand = createRand(41)
    const flame = flameTexture()
    const halo = radial([[0, "rgba(255,255,255,.9)"], [0.3, "rgba(255,255,255,.2)"], [0.65, "rgba(255,255,255,.04)"], [1, "rgba(255,255,255,0)"]])
    const fire = new THREE.SpriteMaterial({ map: flame, color: "#ffd9a0", blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    const glow = new THREE.SpriteMaterial({ map: halo, color: "#ff9a44", opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    const wax = new THREE.MeshStandardMaterial({ color: "#e9d9b8", roughness: 0.6, emissive: "#8a4a18", emissiveIntensity: 0.4 })
    const burn = (at: THREE.Vector3, tall: number, spread: number) => {
      const sprite = new THREE.Sprite(fire)
      sprite.center.set(0.5, 0.08)
      sprite.position.copy(at)
      sprite.scale.set(tall * 0.62, tall, 1)
      this.scene.add(sprite)
      this.flames.push({ sprite, tall, seed: rand(0, 50) })
      if (!spread) return
      const ring = new THREE.Sprite(glow)
      ring.position.copy(at)
      ring.scale.setScalar(spread)
      this.scene.add(ring)
    }
    const lamp = (at: THREE.Vector3, strength: number, reach: number) => {
      const light = new THREE.PointLight("#ff8f3c", strength, reach, 2)
      light.position.copy(at)
      this.scene.add(light)
      this.glows.push([light, strength])
    }

    const stands = [new THREE.Vector3(-1.52, GROUND, -0.62), new THREE.Vector3(1.52, GROUND, -0.62)]
    for (const at of stands) {
      WICKS.forEach((wick, i) => burn(wick.clone().add(at), 0.1, i === 0 ? 0.95 : 0))
      lamp(at.clone().add(new THREE.Vector3(0, 1.95, 0.1)), 5, 5)
    }
    // The library's own candle stand. The flames burn without it until it comes.
    void loadModel(served("/asset-library/props/candle-stand/lod1.glb"))
      .then(({ scene }) => {
        if (this.disposed) return disposeTree(scene)
        scene.traverse((o) => {
          if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true
        })
        for (const [i, at] of stands.entries()) {
          const stand = i ? scene.clone(true) : scene
          stand.position.copy(at)
          this.scene.add(stand)
        }
      })
      .catch(() => undefined)

    // Candles set down in two clusters at the pedestal's foot.
    for (const side of [-1, 1]) {
      const at = new THREE.Vector3(side * 1.36, GROUND, 0.42)
      for (const [x, z, h] of [[0, 0, 0.2], [0.09, 0.07, 0.12], [-0.05, 0.1, 0.08]]) {
        const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.033, h, 16).translate(0, h / 2, 0), wax)
        candle.position.copy(at).add(new THREE.Vector3(side * x, 0, z))
        candle.castShadow = true
        this.scene.add(candle)
        burn(candle.position.clone().add(new THREE.Vector3(0, h + 0.005, 0)), 0.085, h > 0.15 ? 0.6 : 0)
      }
      lamp(at.clone().add(new THREE.Vector3(0, 0.36, 0.12)), 1.3, 2.4)
    }
  }

  private buildMotes() {
    const rand = createRand(7)
    const points = Array.from({ length: 46 }, () => [rand(-2.2, 2.2), rand(GROUND, 2.2), rand(-1.4, 1.6)]).flat()
    const g = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(points, 3))
    const map = radial([[0, "#fff"], [0.4, "rgba(255,255,255,.35)"], [1, "rgba(255,255,255,0)"]])
    this.motes = new THREE.Points(g, new THREE.PointsMaterial({ map, color: "#ffb866", size: 0.026, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }))
    this.motes.frustumCulled = false
    this.scene.add(this.motes)
  }

  private watch(onLost?: () => void) {
    const canvas = this.renderer.domElement
    const on = <K extends keyof HTMLElementEventMap>(type: K, hear: (e: HTMLElementEventMap[K]) => void) => {
      canvas.addEventListener(type, hear)
      this.watchers.push(() => canvas.removeEventListener(type, hear))
    }
    let x = 0
    on("pointerdown", (e) => {
      if (e.button !== 0) return
      this.dragging = true
      this.settling = false
      this.spin = 0
      x = e.clientX
      canvas.setPointerCapture(e.pointerId)
    })
    on("pointermove", (e) => {
      if (!this.dragging) return
      const turned = (e.clientX - x) * 0.009
      x = e.clientX
      this.yaw += turned
      this.spin = THREE.MathUtils.clamp(turned * 60, -5, 5)
    })
    const letGo = () => {
      this.dragging = false
      if (this.still) this.spin = 0
    }
    on("pointerup", letGo)
    on("pointercancel", letGo)
    const lost = (e: Event) => {
      if (this.disposed) return
      e.preventDefault()
      onLost?.()
    }
    canvas.addEventListener("webglcontextlost", lost)
    const size = new ResizeObserver(() => this.resize())
    size.observe(this.host)
    const view = new IntersectionObserver(([entry]) => {
      this.inView = entry.isIntersecting
    })
    view.observe(this.host)
    this.watchers.push(
      () => canvas.removeEventListener("webglcontextlost", lost),
      () => size.disconnect(),
      () => view.disconnect()
    )
  }

  private resize() {
    const width = this.host.clientWidth || 1
    const height = this.host.clientHeight || 1
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    // The hero fills half the height, with room over the head for the page's title and under the pedestal for its rail.
    // A narrow page stands further off, so its panels leave the pedestal its edges.
    const off = Math.max(1, Math.min(1.25, 1.6 / this.camera.aspect))
    const target = new THREE.Vector3(0, 0.74, 0)
    this.camera.position.set(0, 0.74 + 1.2 * off, 8.6 * off)
    this.camera.lookAt(target)
    this.camera.updateProjectionMatrix()
  }

  private readonly tick = (now: number) => {
    if (this.disposed) return
    this.frame = requestAnimationFrame(this.tick)
    const passed = this.last ? now - this.last : 16
    this.last = now
    if (document.hidden || !this.inView) return
    // A screen too large for its graphics card is drawn at its plain size.
    this.slow = passed > 34 && passed < 250 ? this.slow + 1 : Math.max(0, this.slow - 1)
    if (this.slow > 90 && this.renderer.getPixelRatio() > 1) {
      this.renderer.setPixelRatio(1)
      this.resize()
      this.slow = 0
    }
    this.step(Math.min(passed / 1000, 0.05))
    this.renderer.render(this.scene, this.camera)
  }

  private step(dt: number) {
    if (!this.still) this.time += dt
    this.changeOver(dt)

    if (!this.dragging) {
      if (this.settling) {
        this.yaw += (REST - this.yaw) * (1 - Math.exp(-dt * 4.2))
        if (Math.abs(this.yaw - REST) < 0.001) this.settling = false
      } else {
        this.yaw += this.spin * dt
        this.spin *= Math.exp(-dt * 3.4)
      }
    }
    this.table.rotation.y = this.yaw

    if (this.standing && !this.still) {
      this.standing.mixer?.update(dt)
      this.standing.held?.update()
    }

    const up = this.light * this.light * (3 - 2 * this.light)
    for (const [lamp, full] of this.lamps) lamp.intensity = full * up
    this.scene.environmentIntensity = 0.06 + 0.3 * up
    const t = this.time
    for (const [i, [glow, full]] of this.glows.entries()) glow.intensity = full * (0.88 + 0.08 * Math.sin(t * 7.1 + i * 2.3) + 0.06 * Math.sin(t * 12.7 + i * 5.1))
    for (const { sprite, tall, seed } of this.flames) {
      const lick = this.still ? 1 : 0.94 + 0.07 * Math.sin(t * 9 + seed) + 0.05 * Math.sin(t * 15.3 + seed * 1.7)
      sprite.scale.set(tall * 0.62 * (2 - lick), tall * lick, 1)
    }
    if (this.motes && !this.still) {
      const at = this.motes.geometry.attributes.position
      for (let i = 0; i < at.count; i++) {
        const y = at.getY(i) + dt * (0.03 + (i % 5) * 0.012)
        at.setY(i, y > 2.2 ? GROUND : y)
        at.setX(i, at.getX(i) + Math.sin(t * 0.6 + i) * dt * 0.03)
      }
      at.needsUpdate = true
    }
  }

  // The light down on whoever stands there, then the next one in, turning to face the player as it comes up.
  private changeOver(dt: number) {
    if (this.still) this.light = this.lit || this.next === undefined ? this.light : 0
    if (!this.lit && this.standing && !this.still) {
      this.light = Math.max(0, this.light - dt / 0.2)
      this.settling = false
      if (!this.dragging) this.spin = 2.6
    }
    if (this.next !== undefined && (this.light === 0 || !this.standing)) {
      if (this.standing !== this.next) this.standing?.root.removeFromParent()
      this.standing = this.next
      if (this.standing) this.table.add(this.standing.root)
      this.next = undefined
      this.lit = true
      this.spin = 0
      this.yaw = this.still ? REST : REST - 1.15
      this.settling = true
    }
    if (this.lit) this.light = this.still ? 1 : Math.min(1, this.light + dt / 0.6)
  }
}
