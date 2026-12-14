import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { createRand } from "./kit/rng"
import { cloudShadowStrength, createShared, patchStageAtmosphere } from "./materials/atmosphere"
import { rock } from "./materials/nature"
import { masonry, wood } from "./materials/surfaces"
import { TIERS } from "./quality"
import { Pipeline } from "./render/pipeline"
import { type AtmosphereSpec, RoomLightingController } from "./room-lighting"
import { RoomSpots } from "./room-spots"
import { shadowNormalBias, Stage } from "./stage"
import { createCapsuleShadows } from "./three-kit/capsule-shadows"

function pipeline(beforeShadows?: { value: boolean }) {
  const renderer = {
    toneMapping: THREE.AgXToneMapping,
    getPixelRatio: () => 1,
    getSize: (v: THREE.Vector2) => v.set(640, 360),
  } as THREE.WebGLRenderer
  const p = new Pipeline(renderer, new THREE.Scene(), new THREE.PerspectiveCamera(60, 16 / 9, .1, 600), beforeShadows)
  p.setSize(640, 360, 1)
  return p
}

test("the library switches the blur, both composites and surface lighting with one live uniform", () => {
  const shared = createShared()
  const p = pipeline(shared.beforeShadows)
  const boards = wood({ shared, rand: createRand(1) }, "boards")
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms
  boards.onBeforeCompile(shader, {} as THREE.WebGLRenderer)
  const final = p.paint.final.material as THREE.ShaderMaterial
  assert.equal(shared.beforeShadows.value, false)
  for (const material of [shader, p.gtao.blurMat, p.output.material, final]) {
    assert.equal(material.uniforms.uBeforeShadows, shared.beforeShadows)
  }
  assert.match(p.gtao.blurMat.fragmentShader, /if \(uBeforeShadows\)[\s\S]*depthAt\(vUv\)[\s\S]*return;/)
  assert.match(final.fragmentShader, /if \(!uBeforeShadows && aoStrength/)
  assert.match(final.fragmentShader, /sRGBTransferOETF[\s\S]*if \(uBeforeShadows && aoStrength[\s\S]*c \*= mix/)
  assert.match(shader.fragmentShader, /if \(uBeforeShadows\) return;/)
  assert.match(shader.fragmentShader, /if \(uBeforeShadows\) cavityAO = 1.0;/)
  boards.dispose()
  shared.noiseMap.value.dispose()
  p.dispose()
})

test("both bilateral axes reuse GTAO depth and only the final pass traces sun contacts", () => {
  const p = pipeline()
  const sun = new THREE.DirectionalLight()
  sun.position.set(0, 0, 1)
  const ao = p.gtao
  const b = ao.blurMat.uniforms
  const depth = new THREE.DepthTexture(640, 360)
  ao.gtaoMaterial.uniforms.tDepth.value = depth
  const passes: string[] = []
  Object.assign(ao, {
    _renderPass(_: unknown, mat: THREE.Material) {
      passes.push(mat === ao.gtaoMaterial ? "raw" : b.lastAxis.value ? "vertical" : "horizontal")
    },
  })
  p.setAO(TIERS.high.ao, sun)
  ao.render(p.renderer)
  assert.deepEqual(passes, ["raw", "horizontal", "vertical"])
  assert.equal(b.tDepth.value, depth)
  assert.equal(b.near.value, .1)
  assert.equal(b.far.value, 600)
  assert.equal(b.contacts.value, 1)
  assert.equal(b.sunStep.value.z, -.09)
  assert.match(String(ao.gtaoMaterial.defines.FRAGMENT_OUTPUT), /viewPos.z, dot\(viewNormal, sunView\)/)
  assert.match(ao.blurMat.fragmentShader, /exp\(-abs\(-sampleAO.g - d\)/)
  assert.match(ao.blurMat.fragmentShader, /sum.x \/ sum.y/)

  passes.length = 0
  p.setAO(TIERS.balanced.ao, sun)
  ao.render(p.renderer)
  assert.deepEqual(passes, ["vertical"])
  assert.equal(b.ambient.value, false)
  ao.outdoors = 0
  ao.render(p.renderer)
  assert.equal(b.contacts.value, 0)
  p.setAO(TIERS.ultra.ao, null)
  ao.render(p.renderer)
  assert.equal(b.ambient.value, true)
  assert.equal(b.contacts.value, 0)
  p.setAO(TIERS.mobile.ao, null)
  assert.equal(ao.enabled, false)
  assert.equal(ao.gtaoRenderTarget.width, 1)
  depth.dispose()
  p.dispose()
})

test("both output paths shade linear colour once, then add bloom and tone map", () => {
  const p = pipeline()
  p.setAO(true)
  p.setBloom(true)
  p.composer.render = () => {}
  const final = p.paint.final.material as THREE.ShaderMaterial
  for (const brush of [0, 1]) {
    p.paint.strength = brush
    p.render()
    assert.equal(p.output.enabled, brush === 1)
    assert.equal(p.paint.inlineToneMap, brush === 0)
    const mat = brush ? p.output.material : final
    assert.equal(mat.uniforms.tAO.value, p.gtao.gtaoRenderTarget.texture)
    assert.equal(mat.uniforms.tBloom.value, p.bloom.renderTargetsHorizontal[0].texture)
    assert.match(mat.fragmentShader, /float luma = dot\(color,[\s\S]*color \*=[\s\S]*color \+= texture2D\(tBloom/)
    assert.match(mat.fragmentShader, /= compositeLinear\([\s\S]*AgXToneMapping\([\s\S]*sRGBTransferOETF/)
  }
  const passes = p.composer.passes
  assert.ok(passes.indexOf(p.gtao) < passes.indexOf(p.bloom))
  assert.ok(passes.indexOf(p.bloom) < passes.indexOf(p.output))
  p.dispose()
})

test("cloud cover fades at a doorway and stays off between rooms, at night and under clear skies", () => {
  const a = {
    grade: "warm", sky: { clouds: .8, moon: 0 }, sun: { direction: [0, 1, 0], intensity: 2 },
    hemisphere: { intensity: 1 }, environment: 1, exposure: 1, lights: [],
  } as unknown as AtmosphereSpec
  const room = { ambient: .3, lights: [], spots: [] }
  const controller = new RoomLightingController<typeof room>(a)
  assert.equal(cloudShadowStrength(a, 1), .8)
  assert.equal(cloudShadowStrength(a, controller.step(room, 1 / 6, true)!.outdoors), .4)
  assert.equal(cloudShadowStrength(a, controller.step(room, 1, true)!.outdoors), 0)
  assert.equal(controller.step({ ...room }, 1 / 6, true)!.outdoors, 0)
  assert.equal(controller.step(null, 0, false)!.outdoors, 1)
  assert.equal(cloudShadowStrength({ ...a, grade: "neutral" }, 1), 0)
  assert.equal(cloudShadowStrength({ ...a, sky: { ...a.sky, clouds: 0 } }, 1), 0)
  assert.equal(cloudShadowStrength({ ...a, sun: { ...a.sun, intensity: 0 } }, 1), 0)
})

test("surface cavities compose with atmosphere, Three's AO map and capsules without replacing cache keys", () => {
  const shared = createShared()
  const ctx = { shared, rand: createRand(35) }
  const caps = createCapsuleShadows()
  const mats = [
    masonry(ctx, "wall"), masonry(ctx, "cobbles", { ground: true, stones: .3, worn: 1 }),
    masonry(ctx, "lime", { render: .5 }), wood(ctx, "boards"), rock(ctx, "rock"),
  ]
  for (const m of mats) {
    const key = m.customProgramCacheKey()
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(), m)
    assert.equal(patchStageAtmosphere(mesh, shared), 0)
    assert.equal(caps.patchTree(mesh), 1)
    const shader = { ...THREE.ShaderLib.standard, uniforms: {} } as THREE.WebGLProgramParametersWithUniforms
    m.onBeforeCompile(shader, {} as THREE.WebGLRenderer)
    assert.equal(m.customProgramCacheKey(), key + "|caps")
    assert.equal(shader.uniforms.uCloudShadow, shared.cloudShadow)
    assert.equal(shader.uniforms.uFogTime, shared.time)
    assert.match(shader.fragmentShader, /cavityAO = 1.0 - /)
    assert.match(shader.fragmentShader, /#include <aomap_fragment>\s+reflectedLight.indirectDiffuse \*= cavityAO/)
    assert.match(shader.fragmentShader, /computeSpecularOcclusion\(cavityNV, cavityAO, material.roughness\)/)
    assert.match(shader.fragmentShader, /stageDirectionalLight\(source, light, geometryNormal\)/)
    assert.match(shader.fragmentShader, /capsuleShadow\( geometryPosition/)
    mesh.geometry.dispose()
    m.dispose()
  }
  shared.noiseMap.value.dispose()
  shared.cobbleMap.value?.dispose()
})

test("a second directional key tracks its own frustum and tier map size, spot bias stays authored", () => {
  const scene = new THREE.Scene()
  const key = new THREE.DirectionalLight()
  const spot = new THREE.SpotLight()
  key.castShadow = spot.castShadow = true
  spot.shadow.normalBias = .012
  Object.assign(key.shadow.camera, { left: -28, right: 28 })
  scene.add(key, spot)
  const stage = Object.assign(Object.create(Stage.prototype), {
    scene, sun: new THREE.DirectionalLight(), spots: new RoomSpots(scene, []),
    shadowCache: { attach() {}, invalidate() {} },
  })
  for (const size of [2048, 4096]) {
    stage.syncShadowLights(size)
    assert.equal(key.shadow.normalBias, shadowNormalBias(key.shadow.camera, size))
    assert.equal(spot.shadow.normalBias, .012)
  }
})

test("the one-texel PCF shortcut preserves the three linear taps along each axis", () => {
  // Each output tap spans two texels. Check all four basis vectors across a full texel.
  for (let pixel = 0; pixel < 4; pixel++) {
    const read = (x: number) => Math.max(0, 1 - Math.abs(x - pixel))
    for (let i = 0; i <= 32; i++) {
      const f = i / 32
      const a = 2 - f
      const b = 1 + f
      const paired = a * read(1 / a) + b * read(2 + f / b)
      const original = read(f) + read(1 + f) + read(2 + f)
      assert.ok(Math.abs(paired - original) < 1e-12)
    }
  }
})
