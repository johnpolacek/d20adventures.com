import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { createShadowCache, cullToLight, SHADOW_MOVING_LAYER } from "./shadow-cache"

function makeFakeRenderer() {
  let boundTarget: THREE.WebGLRenderTarget | null = null
  const props = new WeakMap<object, Record<string, unknown>>()
  const calls: { pass: number; cameraMask: number; movingVisible: boolean; blitted: boolean }[] = []
  let blitCalls = 0
  let clearCalls = 0
  let passCount = 0
  let movingRootRef: THREE.Object3D | null = null

  const gl = {
    READ_FRAMEBUFFER: 0x8ca8,
    DRAW_FRAMEBUFFER: 0x8ca9,
    DEPTH_ATTACHMENT: 0x8d00,
    TEXTURE_2D: 0x0de1,
    DEPTH_BUFFER_BIT: 0x00000100,
    NEAREST: 0x2600,
    createFramebuffer: () => ({ fbo: true }),
    deleteFramebuffer: () => {},
    framebufferTexture2D: () => {},
    blitFramebuffer: () => {
      blitCalls++
    },
  }

  const renderer = {
    getContext: () => gl,
    getRenderTarget: () => boundTarget,
    setRenderTarget: (rt: THREE.WebGLRenderTarget | null) => {
      boundTarget = rt
    },
    properties: {
      get: (obj: object) => {
        let entry = props.get(obj)
        if (!entry) {
          entry = { __webglTexture: { tex: obj } }
          props.set(obj, entry)
        }
        return entry
      },
    },
    state: {
      bindFramebuffer: () => {},
    },
    clear: () => {
      clearCalls++
    },
    shadowMap: {
      enabled: true,
      render(lights: THREE.Light[], _scene: THREE.Scene, camera: THREE.Camera) {
        passCount++
        const beforeBlit = blitCalls
        for (const light of lights) {
          const shadow = (light as THREE.DirectionalLight).shadow
          if (!shadow.map) {
            const rt = new THREE.WebGLRenderTarget(shadow.mapSize.x, shadow.mapSize.y)
            rt.depthTexture = new THREE.DepthTexture(shadow.mapSize.x, shadow.mapSize.y)
            shadow.map = rt
          }
          renderer.setRenderTarget(shadow.map as THREE.WebGLRenderTarget)
          renderer.clear()
        }
        calls.push({
          pass: passCount,
          cameraMask: camera.layers.mask,
          movingVisible: movingRootRef ? movingRootRef.visible : true,
          blitted: blitCalls > beforeBlit,
        })
      },
    },
  }

  return {
    renderer: renderer as unknown as THREE.WebGLRenderer,
    calls,
    setMovingRef: (root: THREE.Object3D) => {
      movingRootRef = root
    },
    get clearCalls() {
      return clearCalls
    },
    get blitCalls() {
      return blitCalls
    },
  }
}

test("ShadowCache bakes static casters once, then blits depth and renders only moving layer on subsequent frames", () => {
  const fake = makeFakeRenderer()
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera()
  const sun = new THREE.DirectionalLight(0xffffff, 1)
  sun.shadow.mapSize.set(2048, 2048)
  scene.add(sun, sun.target)

  const moving = new THREE.Group()
  const figure = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial())
  moving.add(figure)
  scene.add(moving)
  fake.setMovingRef(moving)

  const cache = createShadowCache(fake.renderer)
  cache.attach(sun)
  cache.addMovingRoot(moving)

  // Frame 1: bakes static (moving hidden), then runs live pass (moving layer + blit)
  fake.renderer.shadowMap.render([sun], scene, camera)
  assert.equal(cache.stats().staticBakes, 1)
  assert.equal(cache.stats().livePasses, 1)
  assert.equal(cache.stats().blits, 1)
  assert.equal(fake.calls.length, 2)
  assert.equal(fake.calls[0].movingVisible, false)
  assert.equal(fake.calls[1].movingVisible, true)
  assert.equal(fake.calls[1].cameraMask, (1 << SHADOW_MOVING_LAYER) >>> 0)
  assert.equal(fake.calls[1].blitted, true)
  assert.equal(figure.layers.isEnabled(SHADOW_MOVING_LAYER), true)

  // Frame 2: skips static bake completely, only blits and renders movers
  fake.renderer.shadowMap.render([sun], scene, camera)
  assert.equal(cache.stats().staticBakes, 1)
  assert.equal(cache.stats().livePasses, 2)
  assert.equal(cache.stats().blits, 2)
  assert.equal(fake.calls.length, 3)

  // Invalidate triggers one new static bake
  cache.invalidate()
  fake.renderer.shadowMap.render([sun], scene, camera)
  assert.equal(cache.stats().staticBakes, 2)
  assert.equal(cache.stats().livePasses, 3)

  cache.dispose()
})

test("ShadowCache re-bakes automatically when sun shadow mapSize or position changes and restores renderer on dispose", () => {
  const fake = makeFakeRenderer()
  const origRender = fake.renderer.shadowMap.render
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera()
  const sun = new THREE.DirectionalLight(0xffffff, 1)
  sun.shadow.mapSize.set(2048, 2048)
  const moving = new THREE.Group()
  scene.add(sun, sun.target, moving)

  const cache = createShadowCache(fake.renderer)
  cache.attach(sun)
  cache.addMovingRoot(moving)

  fake.renderer.shadowMap.render([sun], scene, camera)
  assert.equal(cache.stats().staticBakes, 1)

  // Moving the sun position triggers automatic re-bake
  sun.position.set(10, 20, 5)
  fake.renderer.shadowMap.render([sun], scene, camera)
  assert.equal(cache.stats().staticBakes, 2)

  // Changing shadow map size disposes old targets and re-bakes
  sun.shadow.mapSize.set(1024, 1024)
  fake.renderer.shadowMap.render([sun], scene, camera)
  assert.equal(cache.stats().staticBakes, 3)

  cache.dispose()
  assert.equal(fake.renderer.shadowMap.render, origRender)
})

test("a spot reuses static depth through fades and moving cast, rebaking only for projection, aim or resolution", () => {
  const fake = makeFakeRenderer()
  const scene = new THREE.Scene()
  const eye = new THREE.PerspectiveCamera()
  const spot = new THREE.SpotLight(0xffbb77, 10, 6)
  spot.castShadow = true
  const root = new THREE.Group()
  scene.add(spot, spot.target, root)
  fake.setMovingRef(root)
  const cache = createShadowCache(fake.renderer)
  cache.attach(spot)
  cache.addMovingRoot(root)
  const render = () => fake.renderer.shadowMap.render([spot], scene, eye)
  render()
  assert.equal(fake.calls[0].movingVisible, false)
  assert.equal(fake.calls[1].cameraMask, (1 << SHADOW_MOVING_LAYER) >>> 0)
  spot.shadow.updateMatrices(spot)
  spot.intensity *= 0.5
  root.position.x++
  render()
  assert.deepEqual(cache.stats(), { staticBakes: 1, livePasses: 2, blits: 2 })
  cache.setLiveFrozen(true)
  render()
  assert.equal(cache.stats().livePasses, 2)
  for (const change of [
    () => { spot.angle *= 0.9 },
    () => { spot.distance++ },
    () => { spot.target.position.x++ },
    () => { spot.shadow.mapSize.setScalar(1024) },
  ]) {
    const before = cache.stats()
    change()
    render()
    spot.shadow.updateMatrices(spot)
    render()
    assert.equal(cache.stats().staticBakes, before.staticBakes + 1)
    assert.equal(cache.stats().blits, before.blits + 1)
  }
  cache.dispose()
  assert.equal(spot.shadow.map, null)
})

test("a spot leaves out whoever stands in the corners of its map, and nobody its cone touches", () => {
  const spot = new THREE.SpotLight(0xffffff, 1, 6.5, Math.PI / 4)
  spot.position.set(0, 5, 0)
  spot.target.position.set(0, 0, 0.001)
  spot.updateMatrixWorld()
  spot.target.updateMatrixWorld()
  cullToLight(spot)
  spot.shadow.updateMatrices(spot)
  const seen = (x: number, z: number, r = 0.5) => spot.shadow.getFrustum().intersectsSphere(new THREE.Sphere(new THREE.Vector3(x, 0, z), r))
  assert.equal(seen(0, 0), true)
  assert.equal(seen(4, 0), true)
  // Its reach just touches them.
  assert.equal(seen(4.6, 0, 0.6), true)
  // In the cone and the map, past its reach.
  assert.equal(seen(4.8, 0, 0.3), false)
  // Inside the square map, outside the round light, within reach of it or not.
  spot.distance = 20
  spot.shadow.updateMatrices(spot)
  assert.equal(seen(4.8, 0, 0.3), true)
  assert.equal(seen(4.8, 4.8), false)
  assert.equal(seen(4.8, 4.8, 2), true)
  assert.equal(seen(20, 0), false)
})
