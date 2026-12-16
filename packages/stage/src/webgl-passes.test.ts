import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { createShared } from "./materials/atmosphere"
import { GpuTimer } from "./render/gpu-timer"
import { Pipeline } from "./render/pipeline"
import { skyMaterial, skyRenderOrder } from "./sky"
import { sharedVfxDepthUniforms } from "./spell-vfx"

test("sky tests far depth after opaque geometry and before transparent domes", () => {
  const c = new THREE.Color()
  const material = skyMaterial(createShared(), { horizon: c, mid: c, zenith: c })
  assert.equal(skyRenderOrder(false), -1)
  assert.ok(skyRenderOrder() > 0)
  assert.equal(material.transparent, false)
  assert.equal(material.depthTest, true)
  assert.equal(material.depthWrite, false)
  assert.equal(material.depthFunc, THREE.LessEqualDepth)
  assert.match(material.vertexShader, /gl_Position = p\.xyww/)
  assert.doesNotMatch(material.fragmentShader, /gl_FragDepth|discard/)
  material.dispose()
})

function queries() {
  const state = { ready: true, disjoint: false, active: false, allocated: 0, deleted: 0, reads: 0, polls: 0, ms: 1 }
  const gl = {
    QUERY_RESULT_AVAILABLE: 1, QUERY_RESULT: 2,
    getExtension: () => ({ TIME_ELAPSED_EXT: 3, GPU_DISJOINT_EXT: 4 }),
    getParameter: () => state.disjoint,
    createQuery() { state.allocated++; return {} },
    deleteQuery() { state.deleted++ },
    beginQuery(target: number, query: { ms: number }) {
      assert.equal(target, 3)
      assert.ok(!state.active)
      state.active = true
      query.ms = state.ms
    },
    endQuery() { assert.ok(state.active); state.active = false },
    getQueryParameter(q: { ms: number }, key: number) {
      if (key === 1) { state.polls++; return state.ready }
      assert.ok(state.ready && !state.disjoint)
      state.reads++
      return q.ms * 1e6
    },
  } as unknown as WebGL2RenderingContext
  const timer = GpuTimer.create(gl)!
  function frame() {
    timer.beginFrame()
    timer.switchTo("scene")
    timer.switchTo("shadow")
    timer.switchTo("scene")
    timer.post("gtao")
    timer.post("paint")
    timer.endFrame()
    assert.equal(state.active, false)
  }
  return { timer, state, frame }
}

test("GPU samples wait three frames, combine segments and roll off old frames", () => {
  const { timer, state, frame } = queries()
  for (let i = 0; i < 3; i++) frame()
  assert.equal(state.polls, 0)
  frame()
  assert.deepEqual(timer.timings(), { scene: 2, shadow: 1, gtao: 1, paint: 1 })
  state.ms = 3
  for (let i = 0; i < 30; i++) frame()
  assert.ok(Math.abs(timer.timings().scene! - 6) < 1e-6)
  assert.equal(timer.timings().post, 3)
  assert.equal(state.allocated, 19)
  timer.dispose()
  assert.equal(state.deleted, state.allocated)
})

test("GPU ring skips full slots, discards disjoint frames and tolerates missing extensions", () => {
  assert.equal(GpuTimer.create({ getExtension: () => null } as unknown as WebGL2RenderingContext), undefined)
  const { timer, state, frame } = queries()
  state.ready = false
  for (let i = 0; i < 12; i++) frame()
  assert.equal(state.allocated, 19)
  assert.equal(state.reads, 0)
  state.ready = true
  frame()
  assert.equal(timer.timings().post, 1)
  state.disjoint = true
  frame()
  assert.deepEqual(timer.timings(), {})
  assert.equal(state.deleted, state.allocated)
  state.disjoint = false
  for (let i = 0; i < 5; i++) frame()
  assert.equal(timer.timings().scene, 2)
  timer.dispose()
})

function setup(pooled = true, beforePost = { value: false }) {
  let target: THREE.WebGLRenderTarget | null = null
  const renderer = {
    getPixelRatio: () => 1, toneMapping: THREE.AgXToneMapping, autoClear: true, outputColorSpace: THREE.SRGBColorSpace,
    getRenderTarget: () => target,
    setRenderTarget(t: typeof target) { target = t },
    getClearAlpha: () => 1, getClearColor: (c: THREE.Color) => c, setClearColor() {},
    clear() {}, render() {},
  } as unknown as THREE.WebGLRenderer
  const p = new Pipeline(renderer, new THREE.Scene(), new THREE.PerspectiveCamera(), undefined, beforePost, {}, pooled)
  p.setSize(640, 360, 1.5)
  p.paint.strength = 0
  return p
}

test("scratch follows actual offscreen writers across AA, focus, brush, impact and resize", () => {
  const p = setup()
  const { renderTarget1: a, renderTarget2: b } = p.composer
  const sizes = (x: number, y: number) => {
    p.render()
    assert.deepEqual([a.width, b.width], [x, y])
    assert.equal(p.sceneTarget.width, 960)
    assert.equal(p.mask.depth, p.sceneTarget.depthTexture)
  }
  p.setAA("msaa")
  sizes(1, 1)
  p.focus.enabled = true
  p.focus.willRun = () => true
  sizes(960, 1)
  p.impact.enabled = true
  sizes(960, 960)
  p.focus.enabled = p.impact.enabled = false
  p.focus.willRun = () => false
  p.setAA("fxaa", true)
  sizes(960, 1)
  p.setAA("fxaa")
  sizes(960, 960)
  p.setAA("off")
  p.paint.strength = 1
  sizes(960, 1)
  assert.equal(p.paint.rtK, p.paint.rtB)
  assert.equal(p.mask.rt.texture.format, THREE.RedFormat)
  p.setSize(720, 480, 1)
  p.render()
  assert.equal(a.width, 720)
  assert.equal(p.paint.rtK.height, 480)
  p.paint.strength = 0
  p.render()
  for (const target of [a, b, ...p.paint.targets, p.mask.rt, p.mask.rtB]) assert.equal(target.width, 1)
  let disposals = 0
  p.paint.rtB.addEventListener("dispose", () => disposals++)
  p.dispose()
  assert.equal(disposals, 1)
  const legacy = setup(false)
  legacy.render()
  assert.equal(legacy.composer.readBuffer.width, 960)
  assert.notEqual(legacy.paint.rtB, legacy.paint.rtK)
  legacy.dispose()
})

test("soft depth borrows the first writer only until post starts, including beforePost", () => {
  const beforePost = { value: false }
  const p = setup(true, beforePost)
  const group = new THREE.Group()
  const mesh = new THREE.Mesh()
  mesh.userData.vfxSoftDepth = true
  group.add(mesh)
  p.scene.add(group)
  let active = true
  p.attachVfx(group, () => active)
  let copied: THREE.WebGLRenderTarget | null = null
  p.vfxDepthQuad.render = r => { copied = r.getRenderTarget() }
  const depth = sharedVfxDepthUniforms().tVfxDepth.value
  p.render()
  assert.equal(copied, p.vfxDepthTarget)
  assert.equal(p.vfxDepthTarget.texture.format, THREE.RedFormat)
  p.setAA("fxaa")
  for (const before of [true, false]) {
    beforePost.value = before
    p.setTierBloom("balanced")
    p.render()
    assert.equal(copied, p.composer.renderTarget1)
    assert.equal(p.vfxDepthTarget.width, 1)
    assert.equal(sharedVfxDepthUniforms().tVfxDepth.value, depth)
  }
  active = false
  copied = null
  p.render()
  assert.equal(copied, null)
  p.dispose()
})

test("target meter excludes unallocated buffers and counts aliased storage only once", () => {
  const p = setup()
  p.setAA("msaa")
  p.paint.strength = 1
  p.render()
  const live = new Set([p.sceneTarget, p.paint.rtK, p.mask.rtB])
  Object.assign(p.renderer, {
    properties: {
      has: (target: THREE.WebGLRenderTarget) => live.has(target),
      get: () => ({ __webglFramebuffer: {} }),
    },
  })
  assert.equal(p.targetMiB(), 960 * 540 * (12 * 5 + 8 + 1) / 1048576)
  live.clear()
  assert.equal(p.targetMiB(), 0)
  p.dispose()
})

test("shafts use resolved depth without a brush, fade at the edge and switch off inside or behind", () => {
  const before = { value: false }
  const p = setup(true, before)
  const u = (p.paint.final.material as THREE.ShaderMaterial).uniforms
  const sun = new THREE.Vector3(0, 0, -1)
  p.paint.sunDirection = sun
  p.camera.position.set(12, 2, 8)
  p.camera.updateMatrixWorld()
  p.render()
  assert.equal(u.tDepth.value, p.sceneTarget.depthTexture)
  assert.deepEqual(u.uShafts.value.toArray(), [.5, .5, 1])
  sun.x = .87 / p.camera.projectionMatrix.elements[0]
  p.render()
  assert.ok(Math.abs(u.uShafts.value.z - .5) < .001)
  sun.x = 0
  p.gtao.outdoors = .25
  p.render()
  assert.equal(u.uShafts.value.z, .25)
  p.gtao.outdoors = 0
  p.render()
  assert.equal(u.uShafts.value.z, 0)
  p.gtao.outdoors = 1
  before.value = true
  p.render()
  assert.equal(u.uShafts.value.z, 0)
  before.value = false
  sun.z = 1
  p.render()
  assert.equal(u.uShafts.value.z, 0)
  p.dispose()
})
