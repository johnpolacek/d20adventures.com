import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { CombatCamera } from "./combat-camera"
import { stereoPan } from "./effects"
import { disposePropObject } from "./hand-props"
import { createRand } from "./kit/rng"
import { bakeFireRadiance } from "./materials/fire-radiance"
import { createShared } from "./materials/atmosphere"
import { buoyancy, embers, rain, smoke } from "./life"
import { card, cloth, fire, foliage, masonry, mist, TextureBank, wood } from "./materials/surfaces"
import { TIERS } from "./quality"
import { DynamicResolution } from "./render/dynamic-resolution"
import { depthKey } from "./three-kit/steady-shadows"
import { FocusPass } from "./render/focus"
import { ImpactPass } from "./render/impact-pass"
import { PlanarMirror } from "./render/mirror"
import { PaintPass } from "./render/paint-pass"
import { Pipeline, VFX_DEPTH_LAYER } from "./render/pipeline"
import { sharedVfxDepthUniforms } from "./spell-vfx"
import { setSpecSchema } from "./spec/set"
import { shadowNormalBias, shakeAmplitude, Stage } from "./stage"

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

  // Very wide mobile frustum clamps at 0.1 m ceiling
  cam.left = cam.bottom = -120
  cam.right = cam.top = 120
  assert.equal(shadowNormalBias(cam, 1024), 0.1)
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
  assert.match(mat.fragmentShader, /max\(grain \* mix\(1\.0, \.4, m\) \* \.5 \* weight, 1\.0 \/ 255\.0\)/)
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

test("ImpactPass stays dormant at rest, projects world anchors, suppresses offscreen/reducedMotion, and decays to disabled", () => {
  const cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.3, 100)
  cam.position.set(0, 2, 8)
  cam.lookAt(0, 1, 0)
  cam.updateMatrixWorld(true)
  cam.updateProjectionMatrix()

  const pass = new ImpactPass(16 / 9)
  assert.equal(pass.enabled, false)
  assert.equal(pass.isActive(), false)

  // Trigger in front of camera
  pass.trigger({ worldPos: new THREE.Vector3(0, 1, 0), duration: 0.5, shockwave: 0.7, heatHaze: 0.6, flash: 0.3 })
  pass.update(0.1, cam)
  assert.equal(pass.enabled, true)
  const slots = pass.material.uniforms.pulses.value
  assert.ok(slots[0].shock > 0)
  assert.ok(slots[0].heat > 0)
  const uv = slots[0].target as THREE.Vector2
  assert.ok(Math.abs(uv.x - 0.5) < 0.05 && Math.abs(uv.y - 0.5) < 0.05, `expected near center UV, got ${uv.x},${uv.y}`)

  pass.reset()
  // Behind camera -> suppresses distortion & disables pass
  pass.trigger({ worldPos: new THREE.Vector3(0, 1, 20), duration: 0.5, shockwave: 0.7 })
  pass.update(0.1, cam)
  assert.equal(pass.enabled, false)
  assert.equal(pass.material.uniforms.uCount.value, 0)

  // Reduced motion -> clears and disables immediately
  pass.trigger({ worldPos: new THREE.Vector3(0, 1, 0), duration: 0.5, shockwave: 0.7 })
  pass.reducedMotion = true
  pass.update(0.05, cam)
  assert.equal(pass.enabled, false)
  assert.equal(pass.isActive(), false)

  // Full decay returns to disabled with zero uniforms
  pass.reducedMotion = false
  pass.trigger({ worldPos: new THREE.Vector3(0, 1, 0), duration: 0.4, shockwave: 0.7 })
  pass.update(0.2, cam)
  assert.equal(pass.enabled, true)
  pass.update(0.25, cam)
  assert.equal(pass.enabled, false)
  assert.equal(pass.material.uniforms.uCount.value, 0)

  pass.dispose()
})

test("Pipeline defers soft-depth VFX without feedback loops and shrinks vfxDepthTarget when idle", () => {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color("#101420")
  const cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.3, 100)
  const vfxGroup = new THREE.Group()
  const softMesh = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial())
  softMesh.userData.vfxSoftDepth = true
  const light = new THREE.PointLight("#ff8040", 3)
  vfxGroup.add(softMesh, light)
  scene.add(vfxGroup)

  const events: { kind: string; softVisible?: boolean; lightVisible?: boolean; hasDepth?: number; layerMask?: number; bgNull?: boolean; target?: unknown }[] = []
  let activeTarget: unknown = null
  const fakeRenderer = {
    autoClear: true,
    toneMapping: THREE.AgXToneMapping,
    toneMappingExposure: 1,
    getPixelRatio: () => 1,
    getSize: (v: THREE.Vector2) => v.set(640, 360),
    getRenderTarget: () => activeTarget,
    setRenderTarget(t: unknown) {
      activeTarget = t
    },
    clear() {},
    render(drawn: THREE.Scene) {
      events.push({
        kind: "render",
        softVisible: softMesh.visible,
        lightVisible: light.visible,
        hasDepth: sharedVfxDepthUniforms().uVfxHasDepth.value,
        layerMask: cam.layers.mask,
        bgNull: drawn.background === null,
        target: activeTarget,
      })
    },
  } as unknown as THREE.WebGLRenderer

  const pipeline = new Pipeline(fakeRenderer, scene, cam)
  let depthCopies = 0
  pipeline.vfxDepthQuad.render = () => {
    depthCopies++
    // Depth copy must target vfxDepthTarget, never the scene render target (prevents WebGL feedback loop)
    assert.equal(activeTarget, pipeline.vfxDepthTarget)
  }

  let vfxPlaying = false
  pipeline.attachVfx(vfxGroup, () => vfxPlaying)

  const rb = new THREE.WebGLRenderTarget(640, 360, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(640, 360) })
  const wb = new THREE.WebGLRenderTarget(640, 360, { type: THREE.HalfFloatType })

  // Idle: single scene pass, zero depth copies, vfxDepthTarget stays 1x1
  pipeline.scenePass.render(fakeRenderer, wb, rb, 0.016, false)
  assert.equal(depthCopies, 0)
  assert.equal(pipeline.vfxDepthTarget.width, 1)
  assert.equal(events.length, 1)
  assert.equal(events[0].softVisible, true)
  assert.equal(events[0].hasDepth, 0)

  // Active: opaque pass hides softMesh (keeping light on), copies depth to vfxDepthTarget, then draws VFX_DEPTH_LAYER with uVfxHasDepth=1
  events.length = 0
  vfxPlaying = true
  pipeline.scenePass.render(fakeRenderer, wb, rb, 0.016, false)
  assert.equal(depthCopies, 1)
  assert.equal(pipeline.vfxDepthTarget.width, 640)
  assert.equal(events.length, 2)
  assert.equal(events[0].softVisible, false)
  assert.equal(events[0].lightVisible, true)
  assert.equal(events[1].softVisible, true)
  assert.equal(events[1].hasDepth, 1)
  assert.equal(events[1].layerMask, (1 << VFX_DEPTH_LAYER) >>> 0)
  assert.equal(events[1].bgNull, true)
  assert.equal(events[1].target, pipeline.sceneTarget)
  assert.equal(pipeline.paint.depth, pipeline.sceneTarget.depthTexture)
  assert.equal(pipeline.mask.depth, pipeline.sceneTarget.depthTexture)
  assert.equal(pipeline.composer.readBuffer.depthBuffer, false)
  assert.equal(pipeline.composer.writeBuffer.depthBuffer, false)
  // State restored cleanly after pass
  assert.equal(softMesh.visible, true)
  assert.notEqual(scene.background, null)
  assert.equal(cam.layers.mask, 1)
  assert.equal(sharedVfxDepthUniforms().uVfxHasDepth.value, 0)

  // Returning to idle shrinks vfxDepthTarget back to 1x1
  vfxPlaying = false
  pipeline.scenePass.render(fakeRenderer, wb, rb, 0.016, false)
  assert.equal(pipeline.vfxDepthTarget.width, 1)

  // Ambient cards must work without a cast. Only a visible, in-frustum
  // card incurs a depth copy. Layer 30 must never leak into the next frame.
  pipeline.softSet.push(softMesh)
  softMesh.position.z = -3
  softMesh.updateMatrixWorld()
  pipeline.scenePass.render(fakeRenderer, wb, rb, 0, false)
  assert.equal(depthCopies, 2)
  assert.equal(softMesh.layers.mask, 1)
  pipeline.impact.beforeVfx = true
  pipeline.scenePass.render(fakeRenderer, wb, rb, 0, false)
  pipeline.impact.beforeVfx = false
  pipeline.vfxSoftDepth = false
  pipeline.scenePass.render(fakeRenderer, wb, rb, 0, false)
  pipeline.vfxSoftDepth = true
  softMesh.visible = false
  pipeline.scenePass.render(fakeRenderer, wb, rb, 0, false)
  softMesh.visible = true
  softMesh.position.z = 4
  softMesh.updateMatrixWorld()
  pipeline.scenePass.render(fakeRenderer, wb, rb, 0, false)
  assert.equal(depthCopies, 2)
  assert.equal(pipeline.vfxDepthTarget.width, 1)
  rb.dispose()
  wb.dispose()
  pipeline.dispose()
})

function postPipeline() {
  const renderer = {
    toneMapping: THREE.AgXToneMapping,
    getPixelRatio: () => 1,
    getSize: (v: THREE.Vector2) => v.set(640, 360),
  } as THREE.WebGLRenderer
  const shared = createShared()
  const post = setSpecSchema.shape.atmosphere.shape.post.parse({
    temperature: 0.5, tint: -0.5, contrast: 0.2, saturation: 1.05, gradeStrength: 0.7,
    vignette: 0.25, hud: 0.6, bloomStrength: 0.24, bloomThreshold: 1.25,
  })
  const p = new Pipeline(renderer, new THREE.Scene(), new THREE.PerspectiveCamera(), shared.beforeShadows, shared.beforePost, post)
  p.composer.render = () => {}
  p.setSize(640, 360, 1)
  return { p, shared }
}

test("Post switches contrast-adaptive sharpening on the FXAA result only for live FXAA, without another pass", () => {
  const { p, shared } = postPipeline()
  assert.equal(shared.beforePost.value, false)
  const shader = p.fxaa.material.fragmentShader
  assert.equal(shader.match(/return resolveDetail\(Sample/g)?.length, 2)
  assert.match(shader, /l.n \+ l.e \+ l.s \+ l.w/)
  assert.match(shader, /clamp\(detail \* gain/)
  for (const [mode, brush, before, expected] of [
    ["fxaa", 0, false, true], ["fxaa", 0, true, false], ["fxaa", 0.01, false, true],
    ["fxaa", 0.02, false, false], ["msaa", 0, false, false], ["off", 0, false, false],
  ] as const) {
    p.setAA(mode)
    p.paint.strength = brush
    shared.beforePost.value = before
    p.render()
    assert.equal(p.fxaa.uniforms.uSharpen.value, expected)
  }
  assert.equal(shared.beforeShadows.value, false)
  assert.equal(shared.beforeMaterials.value, false)
  p.dispose()
})

test("AA resolves display colour before the brush, with the original order and fusion available live", () => {
  const { p, shared } = postPipeline()
  assert.deepEqual(Object.values(TIERS).map(t => t.aa), ["off", "fxaa", "smaa", "msaa"])
  assert.equal(shared.beforeAA.value, false)
  for (const brush of [0, 1]) {
    p.paint.strength = brush
    for (const before of [false, true, false]) {
      p.setAA("fxaa", before)
      p.render()
      const active = p.composer.passes.filter(pass => pass.enabled)
      assert.deepEqual(active.slice(1), before
        ? [...(brush ? [p.output] : []), p.paint, p.fxaa]
        : [p.output, p.fxaa, p.paint])
      assert.equal(p.paint.inlineToneMap, before && !brush)
      assert.equal(p.composer.passes.at(-1), p.impact)
      p.setAA("msaa", before)
      p.render()
      assert.equal(p.sceneTarget.samples, before ? 2 : 4)
      assert.equal(p.paint.inlineToneMap, !brush)
      assert.equal(p.output.enabled, !!brush)
      assert.equal(p.fxaa.enabled, false)
    }
  }
  p.dispose()
})

test("SMAA uses physical pixels and releases its targets, LUTs and materials on comparison and teardown", () => {
  const { p } = postPipeline()
  // Three loads the two embedded lookup textures with browser Images.
  const image = Object.getOwnPropertyDescriptor(globalThis, "Image")
  Object.defineProperty(globalThis, "Image", { configurable: true, value: class {} })
  try {
    for (const before of [true, false]) {
      p.setAA("smaa")
      p.render()
      assert.ok(p.smaa)
      assert.deepEqual(p.composer.passes.slice(-4), [p.output, p.smaa, p.paint, p.impact])
      const pass = p.smaa as unknown as {
        _edgesRT: THREE.WebGLRenderTarget
        _weightsRT: THREE.WebGLRenderTarget
        _areaTexture: THREE.Texture
        _searchTexture: THREE.Texture
        _materialEdges: THREE.ShaderMaterial
        _materialWeights: THREE.ShaderMaterial
        _materialBlend: THREE.ShaderMaterial
      }
      const targets = [pass._edgesRT, pass._weightsRT]
      const materials = [pass._materialEdges, pass._materialWeights, pass._materialBlend]
      for (const dpr of [1.5, 1.125]) {
        p.setSize(641, 361, dpr)
        const w = Math.floor(641 * dpr), h = Math.floor(361 * dpr)
        for (const rt of targets) assert.deepEqual([rt.width, rt.height], [w, h])
        for (const m of materials) assert.deepEqual(m.uniforms.resolution.value.toArray(), [1 / w, 1 / h])
      }
      const disposed = new Set()
      for (const resource of [...targets, ...materials, pass._areaTexture, pass._searchTexture]) {
        resource.addEventListener("dispose", () => disposed.add(resource))
      }
      if (before) {
        p.setAA("smaa", true)
        assert.equal(p.aa, "fxaa")
        assert.equal(p.composer.passes.at(-2), p.fxaa)
      } else p.dispose()
      assert.equal(disposed.size, 7)
    }
  } finally {
    if (image) Object.defineProperty(globalThis, "Image", image)
    else Reflect.deleteProperty(globalThis, "Image")
  }
})

test("only cutouts opt into MSAA coverage and remain opaque and outside the steady shadow pool", () => {
  const ctx = { shared: createShared(), rand: createRand(42) }
  const bank = new TextureBank(ctx.rand)
  const map = new THREE.Texture()
  bank.leaves = () => map
  const cutouts = [
    foliage(ctx, bank, "crown", "#ffffff"),
    foliage(ctx, bank, "leaves", "#ffffff", 0.9, map),
    card(ctx, "moss", map),
    cloth(ctx, bank, "flag", "#ffffff", { map, alphaMap: map }),
  ]
  const solid = cloth(ctx, bank, "canvas", "#ffffff", { map })
  const scene = new THREE.Scene()
  const geo = new THREE.PlaneGeometry()
  const meshes = cutouts.map(m => new THREE.Mesh(geo, m))
  scene.add(...meshes, new THREE.Mesh(geo, solid))
  const stage = Object.assign(Object.create(Stage.prototype), {
    scene, shared: ctx.shared, crowd: {}, standees: { setAlphaToCoverage() {} }, shadowCache: { invalidate() {} },
  })
  for (const [msaa, before] of [[true, false], [true, true], [true, false], [false, false]]) {
    ctx.shared.beforeAA.value = before
    stage.syncAlphaToCoverage(msaa)
    for (const mesh of meshes) {
      assert.equal(mesh.material.userData.alphaToCoverageOnMsaa, true)
      assert.equal(mesh.material.alphaToCoverage, msaa && !before)
      assert.equal(mesh.material.transparent, false)
      assert.equal(mesh.material.depthWrite, true)
      assert.equal(depthKey(mesh), null)
    }
    assert.equal(solid.alphaToCoverage, false)
  }
  for (const m of [...cutouts, solid]) m.dispose()
  geo.dispose()
  map.dispose()
  ctx.shared.noiseMap.value.dispose()
})

test("resolution defaults respect mobile, explicit DPR and AA Before, even after live flag changes", () => {
  const shared = createShared()
  const resolution = new DynamicResolution()
  let resized = 0
  const stage = Object.assign(Object.create(Stage.prototype), {
    tier: "mobile", flags: {}, resolution, shared, resizeBuffers: () => resized++,
  })
  assert.equal(stage.dynamicResolution, false)
  for (const tier of ["balanced", "high", "ultra"]) {
    stage.tier = tier
    assert.equal(stage.dynamicResolution, true)
  }
  resolution.scale = 0.75
  stage.setFlags({ dynamicResolution: false })
  assert.equal(stage.dynamicResolution, false)
  assert.equal(resolution.scale, 1)
  assert.equal(resized, 1)
  stage.setFlags({ dynamicResolution: undefined, dpr: 1.25 })
  assert.equal(stage.dynamicResolution, false)
  stage.setFlags({ dynamicResolution: true })
  assert.equal(stage.dynamicResolution, true)
  shared.beforeAA.value = true
  assert.equal(stage.dynamicResolution, false)
  shared.noiseMap.value.dispose()
})

test("dynamic resolution ignores spikes, steps down under load and needs sustained headroom to recover", () => {
  const drs = new DynamicResolution()
  const run = (fps: number, seconds: number) => {
    let changes = 0
    for (let i = 0; i < fps * seconds; i++) if (drs.sample(1 / fps)) changes++
    return changes
  }
  run(60, 2)
  drs.sample(0.2)
  assert.equal(run(60, 2), 0)
  assert.equal(drs.scale, 1)
  assert.equal(run(24, 1), 1)
  assert.equal(run(24, 0.5), 0)
  assert.equal(run(24, 8), 1)
  assert.equal(drs.scale, 0.75)
  assert.equal(run(45, 6), 0)
  assert.equal(run(60, 3), 0)
  drs.sample(5)
  assert.equal(run(60, 3), 0)
  assert.equal(run(60, 2), 1)
  assert.equal(drs.scale, 0.8125)
  assert.equal(run(60, 24), 3)
  assert.equal(drs.scale, 1)
  run(20, 4)
  drs.reset()
  assert.equal(drs.scale, 1)
})

test("validated grade preserves the black floor and separates the radial vignette from the HUD", () => {
  const { p, shared } = postPipeline()
  const mat = p.paint.final.material as THREE.ShaderMaterial
  const u = mat.uniforms
  assert.equal(u.uBeforePost, shared.beforePost)
  assert.equal(u.uBeforeShadows, shared.beforeShadows)
  assert.deepEqual([u.contrast.value, u.saturation.value, u.grade.value, u.radial.value, u.hud.value], [0.2, 1.05, 0.7, 0.25, 0.6])
  assert.ok(u.whiteBalance.value.x > u.whiteBalance.value.z)
  assert.ok(u.whiteBalance.value.y > 1)
  assert.match(mat.fragmentShader, /toe = uBeforePost \? 1.0 : smoothstep\(0.0, .18, l\)/)
  assert.match(mat.fragmentShader, /\* toe \*/)
  assert.match(mat.fragmentShader, /uBeforePost \? vignette : hud/)
  for (const invalid of [{ tint: -2 }, { hud: 1.01 }, { contrast: -1 }, { bloomThreshold: Infinity }, { typo: 1 }]) {
    assert.equal(setSpecSchema.shape.atmosphere.shape.post.safeParse(invalid).success, false)
  }
  p.dispose()
})

test("tier bloom honors look overrides, sizes the pyramid and restores the old gate and parameters", () => {
  const { p, shared } = postPipeline()
  const width = () => p.bloom.renderTargetsHorizontal[0].width
  p.setTierBloom("high")
  assert.equal(width(), 120)
  assert.equal(p.bloom.strength, 0.24)
  assert.equal(p.bloom.threshold, 1.25)
  p.setTierBloom("high", false)
  assert.equal(width(), 1)
  p.setTierBloom("balanced")
  assert.equal(p.bloom.enabled, false)
  p.setTierBloom("balanced", true)
  assert.equal(width(), 80)
  shared.beforePost.value = true
  p.setTierBloom("balanced", true)
  assert.equal(p.bloom.enabled, false)
  p.setTierBloom("high")
  assert.equal(p.bloom.enabled, false)
  p.setTierBloom("high", true)
  assert.equal(width(), 160)
  assert.equal(p.bloom.strength, 0.18)
  assert.equal(p.bloom.threshold, 1.1)
  for (const before of [false, true]) {
    shared.beforePost.value = before
    p.setTierBloom("ultra")
    assert.equal(width(), 160)
    p.setTierBloom("mobile")
    assert.equal(p.bloom.enabled, false)
  }
  p.dispose()
})

test("jolts decay with trauma squared, add smooth roll and restore the lens even if interrupted", () => {
  assert.equal(shakeAmplitude(0.5, 0), 0.25)
  assert.equal(shakeAmplitude(1, (0.28 + 0.55) / 2), 0.25)
  assert.equal(shakeAmplitude(0.25, 0.5), 0)
  assert.ok(shakeAmplitude(1, 0.5) > 0)
  const camera = new THREE.PerspectiveCamera()
  camera.zoom = 1.2
  const shared = createShared()
  const poses: THREE.Quaternion[] = []
  const stage = Object.assign(Object.create(Stage.prototype), {
    motion: true, camera, shared, cam: {}, combatCamera: new CombatCamera(), roll: 0, jolts: [], scratchQ: new THREE.Quaternion(),
    render: () => { poses.push(camera.quaternion.clone()) },
  })
  stage.jolt(1, 0.5)
  stage.jolts[0].seed = 10
  shared.time.value = 0.05
  stage.rendered(0.016)
  assert.ok(Math.abs(new THREE.Euler().setFromQuaternion(poses[0], "YXZ").z) > 1e-5)
  assert.equal(camera.zoom, 1.2)
  assert.ok(camera.quaternion.equals(new THREE.Quaternion()))
  shared.time.value += 0.00001
  stage.rendered(0.016)
  assert.ok(poses[0].angleTo(poses[1]) < 0.0001)
  shared.beforePost.value = true
  stage.rendered(0.016)
  assert.ok(Math.abs(new THREE.Euler().setFromQuaternion(poses[2], "YXZ").z) < 1e-8)
  stage.motion = false
  stage.jolt(1)
  assert.equal(stage.jolts.length, 1)
  stage.rendered(0.016)
  assert.equal(stage.jolts.length, 0)
  assert.ok(poses[3].equals(camera.quaternion))

  stage.motion = true
  shared.beforePost.value = false
  stage.jolt(0.75, 0.5)
  shared.time.value += 0.05
  stage.render = () => {
    assert.ok(camera.zoom > 1.2)
    throw new Error("interrupted draw")
  }
  assert.throws(() => stage.rendered(0.016), /interrupted draw/)
  assert.equal(camera.zoom, 1.2)
  assert.ok(camera.quaternion.equals(new THREE.Quaternion()))
})

test("three optical pulses overlap, hold, cull and expire independently with a single legacy slot", () => {
  const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 50)
  const pass = new ImpactPass()
  const u = pass.material.uniforms
  const hit = (x: number, duration = 1, z = -6) => pass.trigger({
    worldPos: new THREE.Vector3(x, 0, z), duration, shockwave: 0.6, bubble: 0.3, heatHaze: 0.4, chroma: 0.002, flash: 0.2,
  })
  hit(-1)
  hit(0, 0.25)
  hit(1)
  pass.update(0.1, cam)
  assert.equal(u.uCount.value, 3)
  const [a, b, c] = u.pulses.value
  assert.ok(a.target.x < b.target.x && b.target.x < c.target.x)
  assert.ok(a.shock > b.shock && b.bubble > 0 && c.heat > 0 && c.chroma > 0 && a.flash > 0)
  const still = JSON.stringify(u.pulses.value)
  pass.update(0, cam)
  assert.equal(JSON.stringify(u.pulses.value), still)
  pass.update(0.2, cam)
  assert.equal(u.uCount.value, 2)
  hit(0, 0.2, 6)
  pass.update(0, cam)
  assert.equal(u.uCount.value, 2)
  hit(0)
  pass.update(0.01, cam)
  assert.ok(a.target.x > 0.5)
  pass.beforeVfx = true
  hit(-1)
  hit(1)
  pass.update(0.01, cam)
  assert.equal(u.uCount.value, 1)
  assert.ok(a.target.x > 0.5)
  pass.update(1, cam)
  assert.equal(u.uCount.value, 0)
  assert.equal(pass.enabled, false)
  pass.dispose()
})

test("smoke and rain use one tier-scaled draw each and only the supplied clock", () => {
  const root = new THREE.Group()
  const rand = createRand(2)
  const life = setSpecSchema.shape.life.parse({
    smoke: { count: 24, span: 0.9, height: 2, sources: [[1, 2, 3]] },
    rain: { count: 900, span: 20, height: 12 },
  })
  const plume = smoke(root, rand, life.smoke!)
  const focus = new THREE.Vector3(1, 2, 3)
  const drops = rain(root, rand, life.rain!, () => focus)
  assert.equal(root.children.length, 2)
  for (const layer of [plume, drops]) {
    const mat = layer.points.material as THREE.ShaderMaterial
    assert.equal(mat.premultipliedAlpha, true)
    assert.equal(mat.depthWrite, false)
    let last = 0
    for (const tier of ["mobile", "balanced", "high", "ultra"] as const) {
      layer.budget(tier)
      const n = layer.points.geometry.drawRange.count
      assert.ok(n > last && n <= layer.points.geometry.attributes.seed.count)
      last = n
    }
    layer(0.5)
    layer(0.5)
    assert.equal(mat.uniforms.uTime.value, 0.5)
    assert.match(mat.vertexShader, /(?:gl_PointSize|float len) = clamp/)
  }
  assert.ok(plume.points.userData.vfxSoftDepth)
  assert.equal((plume.points.material as THREE.ShaderMaterial).uniforms.tVfxDepth, sharedVfxDepthUniforms().tVfxDepth)
  assert.deepEqual((drops.points.material as THREE.ShaderMaterial).uniforms.uFocus.value, focus)
  plume.dispose()
  drops.dispose()
  assert.equal(root.children.length, 0)
})

test("fire, mist and wet boards keep a shared program across the VFX switch", () => {
  const ctx = { shared: createShared(), rand: createRand(1) }
  const bank = new TextureBank(ctx.rand)
  const map = new THREE.Texture()
  bank.mist = () => map
  const boards = wood(ctx, "pier", { wetness: 0.8, rain: 0.7 })
  for (const m of [fire(ctx, "fire"), fire(ctx, "fire", undefined, 1, "tongues"), mist(ctx, bank, "fog", "#777777"), boards]) {
    const shader = {
      uniforms: {}, vertexShader: THREE.ShaderLib.basic.vertexShader,
      fragmentShader: THREE.ShaderLib[m === boards ? "standard" : "basic"].fragmentShader,
    } as THREE.WebGLProgramParametersWithUniforms
    m.onBeforeCompile(shader, {} as THREE.WebGLRenderer)
    const key = m.customProgramCacheKey()
    ctx.shared.beforeVfx.value = true
    assert.equal(shader.uniforms.uBeforeVfx.value, true)
    if (m === boards) assert.match(shader.fragmentShader, /!uBeforeMaterials && !uBeforeVfx/)
    else {
      assert.equal(m.userData.vfxSoftDepth, true)
      assert.equal(shader.uniforms.uVfxHasDepth, sharedVfxDepthUniforms().uVfxHasDepth)
      assert.match(shader.fragmentShader, /smoothstep\(0.0, [0-9.]+, vfxSceneDepthDiff\(\)\)/)
    }
    ctx.shared.beforeVfx.value = false
    assert.equal(m.customProgramCacheKey(), key)
    m.dispose()
  }
  map.dispose()
})

test("mooring motion is deterministic and restores baked deck coordinates exactly", () => {
  const hull = new THREE.Mesh()
  const pivot = new THREE.Vector3(5, -1, 8)
  const move = buoyancy([hull], pivot, true)
  move(0.75, true)
  const pose = hull.matrix.clone()
  const shift = pivot.clone().applyMatrix4(pose).distanceTo(pivot)
  assert.ok(shift > 0 && shift <= 0.045)
  move(0.75, true)
  assert.deepEqual(hull.matrix, pose)
  move(1.5, false)
  assert.deepEqual(hull.matrix, new THREE.Matrix4())
})

test("fire bounce is local, height-banded and absent from fireless shaders", () => {
  const ctx = { shared: createShared(), rand: createRand(1) }
  const paving = masonry(ctx, "paving", { ground: true, stones: .2 })
  const compile = () => {
    const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms
    paving.onBeforeCompile(shader, {} as THREE.WebGLRenderer)
    return shader
  }
  const door = { tag: "door", x: 1, y: 0, z: 0 }
  assert.equal(bakeFireRadiance([door]), null)
  assert.doesNotMatch(compile().fragmentShader, /tFireBounce/)
  const coldKey = paving.customProgramCacheKey()
  const bake = bakeFireRadiance([{ ...door, tag: "fire" }], [[1, .1, 0]])
  assert.ok(bake)
  ctx.shared.fireBounce = bake
  const tex = bake.tFireBounce.value
  assert.equal(tex.type, THREE.UnsignedByteType)
  const center = (128 * 256 + 128) * 4
  const pixels = tex.image.data as Uint8Array
  assert.ok(pixels[center + 1] > 190 && pixels[center + 1] <= 220, "a brazier and its own embers count once")
  assert.equal(pixels[center + 3], 0)
  assert.equal(pixels[1], 0)
  const shader = compile()
  const litKey = paving.customProgramCacheKey()
  assert.notEqual(litKey, coldKey)
  assert.equal(shader.uniforms.tFireBounce.value, tex)
  assert.match(shader.fragmentShader, /dFdx\(vMWorld.xz\)/)
  ctx.shared.beforeMaterials.value = true
  assert.equal(shader.uniforms.uBeforeMaterials.value, true)
  assert.equal(paving.customProgramCacheKey(), litKey)
  tex.dispose()
  paving.dispose()
  ctx.shared.noiseMap.value.dispose()
  ctx.shared.cobbleMap.value?.dispose()
})

test("local ember streaks keep the same particle budget and depth sampler across comparisons", () => {
  const before = { value: false }
  const layer = embers(new THREE.Group(), createRand(2), { count: 40, sources: [[0, 1, 0]] }, undefined, before)
  const mat = layer.points.material as THREE.ShaderMaterial
  const high = layer.points.geometry.drawRange.count
  assert.equal(mat.uniforms.tVfxDepth, sharedVfxDepthUniforms().tVfxDepth)
  assert.ok(layer.points.userData.vfxSoftDepth)
  before.value = true
  assert.equal(mat.uniforms.uBeforeVfx.value, true)
  assert.equal(layer.points.geometry.drawRange.count, high)
  layer.budget("mobile")
  assert.ok(layer.points.geometry.drawRange.count < high)
  layer.dispose()
})
