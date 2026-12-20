import type { SpellSignature } from "@d20/stage/spell-traces"
import { Effects, type EffectKind, type Element, type Shot } from "@d20/stage/effects"
import { gltfLoader } from "@d20/stage/figures/gltf"
import { TIERS, type TierName } from "@d20/stage/quality"
import { Pipeline } from "@d20/stage/render/pipeline"
import { served } from "@d20/stage/served"
import { stopBus } from "@d20/ui/sound/engine"
import { effectSound } from "@d20/ui/sound/fx"
import * as THREE from "three"
import { OrbitControls } from "three/addons/controls/OrbitControls.js"
import { attachOrbitKeys } from "./orbit-keys"

export interface Preview {
  signature?: SpellSignature
  kind: EffectKind
  darts?: number
  element?: Element
  shot?: Shot
  beforeVfx: boolean
  tier: TierName
  self: boolean
  loop: boolean
  sound: boolean
}

function discard(root: THREE.Object3D) {
  const textures = new Set<THREE.Texture>()
  const materials = new Set<THREE.Material>()
  const geometry = new Set<THREE.BufferGeometry>()
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    geometry.add(o.geometry)
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m)
  })
  for (const m of materials) {
    for (const v of Object.values(m)) if (v instanceof THREE.Texture) textures.add(v)
    m.dispose()
  }
  for (const texture of textures) texture.dispose()
  for (const g of geometry) g.dispose()
}

export function createEffectsScene(host: HTMLElement, propsFiles: string, report: (error: string) => void, manual = false) {
  const renderer = new THREE.WebGLRenderer()
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.domElement.style.cssText = "display:block;width:100%;height:100%;touch-action:none"
  host.appendChild(renderer.domElement)
  const scene = new THREE.Scene()
  scene.background = new THREE.Color("#0e0b14")
  scene.fog = new THREE.FogExp2("#15121b", 0.076)
  const camera = new THREE.PerspectiveCamera(36, 1, 0.08, 50)
  camera.position.set(0.62, 2.45, 4.96)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.target.set(0.22, 1.02, 0)
  controls.minDistance = 0.7
  controls.maxDistance = 12
  controls.maxPolarAngle = Math.PI * 0.49
  controls.update()
  const pipeline = new Pipeline(renderer, scene, camera)
  pipeline.paint.strength = 0
  const key = new THREE.PointLight("#ffc584", 19, 8)
  key.position.set(-0.4, 3.2, 1.85)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.normalBias = 0.012
  const rim = new THREE.DirectionalLight("#9dacff", 0.8)
  rim.position.set(1.4, 2, -3)
  scene.add(key, rim, new THREE.HemisphereLight("#cdd6ff", "#382823", 0.34))

  let dirty = true
  const invalidate = () => {
    dirty = true
  }
  controls.addEventListener("change", invalidate)
  let disposed = false
  const texture = (file: string) => {
    const map = new THREE.TextureLoader().load(served(`/stage/textures/wood-dark-planks${file}.jpg`), () => {
      dirty = true
    })
    map.wrapS = map.wrapT = THREE.RepeatWrapping
    map.repeat.set(8, 8)
    map.anisotropy = 4
    return map
  }
  const map = texture("")
  map.colorSpace = THREE.SRGBColorSpace
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshStandardMaterial({ map, normalMap: texture("-normal"), roughness: 0.74 }))
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  scene.add(floor)
  const brass = new THREE.MeshStandardMaterial({ color: "#c29251", metalness: 0.62, roughness: 0.42 })
  const slate = new THREE.MeshStandardMaterial({ color: "#35303b", roughness: 0.56, metalness: 0.28 })
  const stone = new THREE.MeshStandardMaterial({ color: "#515061", roughness: 0.38, metalness: 0.48 })
  const stand = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number) => {
    const piece = new THREE.Mesh(geometry, material)
    piece.position.set(x, y, 0)
    piece.castShadow = piece.receiveShadow = true
    scene.add(piece)
    return piece
  }
  const caster = -1.38
  const crate = 1.24
  for (const [x, r] of [
    [caster, 0.51],
    [crate, 0.96],
  ]) {
    const marker = stand(new THREE.RingGeometry(r, r + 0.014, 80), brass, x, 0.008)
    marker.rotation.x = -Math.PI / 2
  }
  for (const [top, base, h, y] of [
    [0.29, 0.36, 0.12, 0.06],
    [0.12, 0.22, 0.63, 0.435],
    [0.26, 0.12, 0.11, 0.805],
  ]) {
    stand(new THREE.CylinderGeometry(top, base, h, 10), slate, caster, y)
    stand(new THREE.CylinderGeometry(top + 0.008, top + 0.008, 0.026, 10), brass, caster, y + h / 2)
  }
  stand(new THREE.OctahedronGeometry(0.18), stone, caster, 1.06).scale.y = 1.4
  const origin = new THREE.Vector3(caster, 1.28, 0)
  const from = { at: origin, id: "caster", hand: true, source: () => origin }
  const target = { at: new THREE.Vector3(crate, 1.1, 0), id: "crate" }
  const flammables: THREE.Vector3[] = []
  let state: Preview | undefined
  const effects = new Effects({
    camera,
    hit() {},
    flammables,
    event: (event) => {
      if (state?.sound) effectSound(event)
    },
    impact: (pulse) => pipeline.impact.trigger(pulse),
  })
  scene.add(effects.group)
  pipeline.attachVfx(effects.group, () => effects.hasActive())

  let elapsed = 0
  let ready = false
  const reduced = matchMedia("(prefers-reduced-motion: reduce)")
  function replay() {
    if (!state || !ready || disposed) return
    if (state.sound) stopBus("fx")
    effects.clear()
    pipeline.impact.reset()
    elapsed = 0
    const { kind, self, element, shot } = state
    if (state.darts) void effects.magicMissile(from, Array(state.darts).fill(target), element)
    else void effects.play(kind, from, self ? undefined : target, element, shot, state.signature)
    dirty = true
  }
  const loaded = gltfLoader()
    .then((loader) => loader.loadAsync(served(`${propsFiles}/strongbox/lod1.glb`)))
    .then(({ scene: model }) => {
      if (disposed) return discard(model)
      model.traverse((o) => {
        if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true
      })
      const box = new THREE.Box3().setFromObject(model)
      model.position.set(crate, -box.min.y, 0)
      flammables.push(new THREE.Vector3(crate, box.max.y - box.min.y, 0))
      scene.add(model)
      dirty = true
      ready = true
      if (!reduced.matches) replay()
    })
    .catch(() => {
      if (!disposed) {
        ready = true
        if (!reduced.matches) replay()
        report("The crate could not load. A brass ring marks the target.")
      }
    })

  function resize() {
    const { clientWidth: w, clientHeight: h } = host
    if (!w || !h) return
    const ratio = Math.min(devicePixelRatio, TIERS[state?.tier ?? "high"].ratio)
    renderer.setPixelRatio(ratio)
    renderer.setSize(w, h, false)
    pipeline.setSize(w, h, ratio)
    effects.setViewportHeight(h * ratio)
    camera.aspect = w / h
    camera.fov = (2 * Math.atan(Math.tan(Math.PI / 9) * Math.max(1, 1.5 / camera.aspect)) * 180) / Math.PI
    camera.updateProjectionMatrix()
    dirty = true
  }
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  const orbitKeys = attachOrbitKeys(camera, controls, { arrows: true })
  const keyDown = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey || (event.target as HTMLElement)?.closest?.("input, textarea, select, [contenteditable]")) return
    if (event.code === "Space") {
      event.preventDefault()
      if (!event.repeat) replay()
    }
  }
  addEventListener("keydown", keyDown)
  let last = 0
  let frame = 0
  function tick(now: number) {
    frame = requestAnimationFrame(tick)
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0
    last = now
    if (document.hidden) return
    if (orbitKeys.move(dt)) dirty = true
    controls.update()
    advance(dt)
  }
  // The thumbnail camera steps the same clock, drawing only the selected frames.
  function advance(dt: number, draw = true) {
    elapsed += dt
    if (state?.loop && ready && elapsed >= 2.65) replay()
    if (!dirty && !effects.hasActive() && !pipeline.impact.isActive()) return
    dirty = false
    effects.update(dt)
    pipeline.impact.update(dt, camera)
    if (!draw) {
      dirty = true
      return
    }
    pipeline.render()
    effects.warmed()
  }
  if (!manual) frame = requestAnimationFrame(tick)
  return {
    loaded,
    advance,
    renderer,
    replay,
    configure(next: Preview) {
      // Element swaps in the studio still demonstrate the chosen base burst.
      if (next.signature?.motion === "fireball" && next.element !== "fire") next = { ...next, signature: undefined }
      const prev = state
      if (prev?.sound && !next.sound) stopBus("fx")
      state = next
      const wide = next.signature?.motion === "fireball"
      if (wide !== (prev?.signature?.motion === "fireball")) {
        if (wide) camera.position.set(1.5, 3.2, 9.8)
        else camera.position.set(.62, 2.45, 4.96)
        controls.target.set(wide ? 1 : .22, wide ? 1.35 : 1.02, 0)
        controls.update()
      }
      effects.beforeVfx = pipeline.impact.beforeVfx = next.beforeVfx
      if (prev?.tier !== next.tier) {
        effects.setTier(next.tier)
        pipeline.vfxSoftDepth = next.tier !== "mobile"
        pipeline.setAA(TIERS[next.tier].aa)
        pipeline.setTierBloom(next.tier)
        resize()
      }
      pipeline.impact.reducedMotion = reduced.matches || next.tier === "mobile"
      dirty = true
      if (
        !prev ||
        prev.kind !== next.kind ||
        prev.signature !== next.signature ||
        prev.darts !== next.darts ||
        prev.beforeVfx !== next.beforeVfx ||
        prev.element !== next.element ||
        prev.self !== next.self ||
        prev.tier !== next.tier ||
        prev.shot !== next.shot ||
        (!prev.loop && next.loop) ||
        (!prev.sound && next.sound)
      )
        replay()
    },
    dispose() {
      disposed = true
      if (state?.sound) stopBus("fx")
      cancelAnimationFrame(frame)
      observer.disconnect()
      orbitKeys.dispose()
      removeEventListener("keydown", keyDown)
      controls.removeEventListener("change", invalidate)
      controls.dispose()
      scene.remove(effects.group)
      effects.dispose()
      pipeline.dispose()
      key.shadow.dispose()
      discard(scene)
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    },
  }
}
