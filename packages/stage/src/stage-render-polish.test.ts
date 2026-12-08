import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { stereoPan } from "./effects"
import { disposePropObject } from "./hand-props"
import { createShared } from "./materials/atmosphere"
import { FocusPass } from "./render/focus"
import { PlanarMirror } from "./render/mirror"
import { PaintPass } from "./render/paint-pass"
import { shadowNormalBias } from "./stage"

test("shadowNormalBias scales proportionally to shadow texel size and clamps to safe bounds", () => {
  const cam = new THREE.OrthographicCamera(-14, 14, 14, -14, 10, 280)
  // Dragonbone Inn: 28 m / 2048 = 0.01367 m/texel -> ~0.034 m
  const inn = shadowNormalBias(cam, 2048)
  assert.ok(inn > 0.03 && inn < 0.04, `expected ~0.034, got ${inn}`)

  // Old Forest Path: 100 m / 4096 = 0.0244 m/texel -> ~0.061 m
  cam.left = cam.bottom = -50
  cam.right = cam.top = 50
  const forest = shadowNormalBias(cam, 4096)
  assert.ok(forest > 0.055 && forest < 0.065, `expected ~0.061, got ${forest}`)

  // Very tight painted frustum clamps at 0.02 m floor
  cam.left = cam.bottom = -8
  cam.right = cam.top = 8
  assert.equal(shadowNormalBias(cam, 4096), 0.02)

  // Very wide mobile frustum clamps at 0.35 m ceiling
  cam.left = cam.bottom = -120
  cam.right = cam.top = 120
  assert.equal(shadowNormalBias(cam, 1024), 0.35)
})

test("FocusPass shader exits early on sharp pixels and bounds spiral radius by cs * 2.0", () => {
  const cam = new THREE.PerspectiveCamera(50, 1, 0.3, 1000)
  const pass = new FocusPass(cam)
  const mat = (pass as unknown as { mat: THREE.ShaderMaterial }).mat
  assert.match(mat.fragmentShader, /float limit = min\(maxBlur, cs \* 2\.0 \+ 0\.5\);/)
  assert.match(mat.fragmentShader, /if \(cs <= 0\.01 \|\| limit <= step\)/)
  assert.match(mat.fragmentShader, /if \(r >= limit\) break;/)
  pass.dispose()
})

test("PaintPass uses IGN triangular-PDF dither and advances grain frame only when animateGrain is true", () => {
  const pass = new PaintPass()
  const mat = pass.final.material as THREE.ShaderMaterial
  assert.match(mat.fragmentShader, /float ign\(vec2 p\)/)
  assert.match(mat.fragmentShader, /max\(grain \* mix\(1\.0, \.4, m\) \* \.5, 1\.0 \/ 255\.0\)/)
  assert.equal(mat.uniforms.frame.value, 0)

  const fakeRenderer = {
    setRenderTarget() {},
    render() {},
  } as unknown as THREE.WebGLRenderer
  const fakeQuadRender = () => {}
  for (const q of [pass.down, pass.tensor, pass.blur, pass.kuwahara, pass.final]) {
    q.render = fakeQuadRender
  }
  const rt = new THREE.WebGLRenderTarget(8, 8)
  pass.strength = 0
  pass.direct = true
  pass.animateGrain = true
  pass.render(fakeRenderer, rt, rt)
  assert.equal(mat.uniforms.frame.value, 1)
  pass.render(fakeRenderer, rt, rt)
  assert.equal(mat.uniforms.frame.value, 2)

  pass.animateGrain = false
  pass.render(fakeRenderer, rt, rt)
  assert.equal(mat.uniforms.frame.value, 2)

  rt.dispose()
  pass.dispose()
})

test("PlanarMirror reuses scratch buffers and restores water/skip visibility across frames", () => {
  const shared = createShared()
  const scene = new THREE.Scene()
  const water = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial())
  const reed = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial())
  const hiddenReed = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial())
  hiddenReed.visible = false
  scene.add(water, reed, hiddenReed)

  let renderCalls = 0
  const fakeRenderer = {
    shadowMap: { autoUpdate: true },
    getRenderTarget: () => null,
    setRenderTarget() {},
    clear() {},
    render() {
      renderCalls++
      assert.equal(water.visible, false)
      assert.equal(reed.visible, false)
      assert.equal(hiddenReed.visible, false)
    },
  } as unknown as THREE.WebGLRenderer

  const mirror = new PlanarMirror(fakeRenderer, scene, shared, [water], 0, [reed, hiddenReed])
  const cam = new THREE.PerspectiveCamera(50, 1, 0.3, 100)
  cam.position.set(0, 4, 8)
  cam.lookAt(0, 0, 0)
  cam.updateMatrixWorld(true)

  mirror.render(cam)
  mirror.render(cam)
  assert.equal(renderCalls, 2)
  assert.equal(water.visible, true)
  assert.equal(reed.visible, true)
  assert.equal(hiddenReed.visible, false)
  assert.equal(shared.mirrorOn.value, 1)

  mirror.dispose()
})

test("stereoPan computes camera-relative left/right pan with deadband and ±0.85 clamp", () => {
  const cam = new THREE.PerspectiveCamera(50, 1, 0.3, 100)
  cam.position.set(0, 2, 10)
  cam.lookAt(0, 2, 0)
  cam.updateMatrixWorld(true)

  assert.equal(stereoPan(cam, new THREE.Vector3(0, 2, 0)), 0)
  assert.equal(stereoPan(cam, new THREE.Vector3(0.1, 2, 10)), 0) // deadband near lens
  const right = stereoPan(cam, new THREE.Vector3(5, 2, 0))
  const left = stereoPan(cam, new THREE.Vector3(-5, 2, 0))
  assert.ok(right > 0.4 && right < 0.5, `expected ~0.447, got ${right}`)
  assert.ok(Math.abs(left + right) < 1e-6)
  assert.equal(stereoPan(cam, new THREE.Vector3(20, 2, 10)), 0.85)
  assert.equal(stereoPan(cam, new THREE.Vector3(-20, 2, 10)), -0.85)
})

test("PaintPass skips offscreen passes and shrinks targets when strength is 0, restoring on enable", () => {
  const pass = new PaintPass()
  const counts = { down: 0, tensor: 0, blur: 0, kuwahara: 0, final: 0 }
  pass.down.render = () => void counts.down++
  pass.tensor.render = () => void counts.tensor++
  pass.blur.render = () => void counts.blur++
  pass.kuwahara.render = () => void counts.kuwahara++
  pass.final.render = () => void counts.final++

  const fakeRenderer = { setRenderTarget() {} } as unknown as THREE.WebGLRenderer
  const rt = new THREE.WebGLRenderTarget(8, 8)

  pass.strength = 0
  pass.setSize(1440, 960)
  assert.equal(pass.rtS.width, 1)
  assert.equal(pass.rtA.width, 1)
  assert.equal(pass.rtK.width, 1)

  pass.render(fakeRenderer, rt, rt)
  assert.deepEqual(counts, { down: 0, tensor: 0, blur: 0, kuwahara: 0, final: 1 })
  assert.match((pass.final.material as THREE.ShaderMaterial).fragmentShader, /if \(st > \.001\)/)

  pass.strength = 1
  pass.render(fakeRenderer, rt, rt)
  assert.ok(pass.rtS.width > 1)
  assert.ok(pass.rtA.width > 1)
  assert.equal(counts.tensor, 1)
  assert.equal(counts.blur, 2)
  assert.equal(counts.kuwahara, 1)
  assert.equal(counts.final, 2)

  pass.strength = 0
  pass.render(fakeRenderer, rt, rt)
  assert.equal(pass.rtS.width, 1)
  assert.equal(counts.tensor, 1)
  assert.equal(counts.final, 3)

  rt.dispose()
  pass.dispose()
})

test("disposePropObject closes ImageBitmap images and disposes shared textures once", () => {
  let closed = 0
  let disposed = 0
  const tex = new THREE.Texture({ close: () => void closed++ } as unknown as HTMLImageElement)
  const origDispose = tex.dispose.bind(tex)
  tex.dispose = () => {
    disposed++
    origDispose()
  }
  const mat = new THREE.MeshStandardMaterial({ roughnessMap: tex, metalnessMap: tex })
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), mat)
  const parent = new THREE.Group()
  parent.add(mesh)

  disposePropObject(mesh)
  assert.equal(mesh.parent, null)
  assert.equal(closed, 1)
  assert.equal(disposed, 1)
})

test("PlanarMirror skips reflection when water is outside camera frustum and throttles stationary frames", () => {
  const shared = createShared()
  const scene = new THREE.Scene()
  const water = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial())
  water.rotation.x = -Math.PI / 2
  water.position.set(0, 0, -20)
  const farTree = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial())
  scene.add(water, farTree)

  let renderCalls = 0
  const fakeRenderer = {
    shadowMap: { autoUpdate: true },
    getRenderTarget: () => null,
    setRenderTarget() {},
    clear() {},
    render() {
      renderCalls++
      assert.equal(water.visible, false)
      assert.equal(farTree.visible, false)
    },
  } as unknown as THREE.WebGLRenderer

  const mirror = new PlanarMirror(fakeRenderer, scene, shared, [water], 0)
  mirror.addSkip([farTree])
  mirror.setThrottle(2)

  // Looking away from water at z = -20: reflection skipped completely
  const cam = new THREE.PerspectiveCamera(50, 1, 0.3, 100)
  cam.position.set(0, 4, 0)
  cam.lookAt(0, 4, 20)
  cam.updateMatrixWorld(true)
  cam.updateProjectionMatrix()
  mirror.render(cam)
  assert.equal(renderCalls, 0)
  assert.equal(shared.mirrorOn.value, 0)

  // Turn toward the water: renders immediately, then skips every other stationary frame
  cam.lookAt(0, 0, -20)
  cam.updateMatrixWorld(true)
  mirror.render(cam)
  assert.equal(renderCalls, 1)
  assert.equal(shared.mirrorOn.value, 1)
  assert.equal(farTree.visible, true)

  mirror.render(cam) // stationary frame 1 -> throttled
  assert.equal(renderCalls, 1)
  assert.equal(shared.mirrorOn.value, 1)

  mirror.render(cam) // stationary frame 2 -> updates
  assert.equal(renderCalls, 2)

  // Camera moves -> renders immediately without waiting for throttle cadence
  cam.position.set(1, 4, 0)
  cam.updateMatrixWorld(true)
  mirror.render(cam)
  assert.equal(renderCalls, 3)

  mirror.dispose()
})
