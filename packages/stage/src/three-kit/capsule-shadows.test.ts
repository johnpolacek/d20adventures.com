import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { buildCapsuleLightsChunk, createCapsuleShadows, MAX_SHADOW_CAPSULES } from "./capsule-shadows"

function makeSkinnedFigure(x: number, z: number, height = 1.8) {
  const geo = new THREE.BoxGeometry(0.5, height, 0.5)
  geo.translate(0, height / 2, 0)
  const mat = new THREE.MeshStandardMaterial()
  const mesh = new THREE.SkinnedMesh(geo, mat)
  const rootBone = new THREE.Bone()
  mesh.bind(new THREE.Skeleton([rootBone]))
  mesh.position.set(x, 0, z)
  return mesh
}

test("buildCapsuleLightsChunk patches point and directional lights without mutating THREE.ShaderChunk", () => {
  const before = THREE.ShaderChunk.lights_fragment_begin
  const patched = buildCapsuleLightsChunk()
  assert.ok(patched !== null)
  assert.match(patched, /capsuleShadow\( geometryPosition, directLight\.direction, distance\( pointLight\.position, geometryPosition \) \)/)
  // Lamps without a shadow map run in one real loop, not one copy each.
  assert.match(patched, /#else\nfor \( int i = 0; i < NUM_POINT_LIGHTS; i \+\+ \) \{[\s\S]*?capsuleShadow\( geometryPosition, directLight\.direction, sqrt\( lampSq \) \)/)
  assert.match(patched, /capsuleShadow\( geometryPosition, directLight\.direction, 1e4 \)/)
  assert.equal(THREE.ShaderChunk.lights_fragment_begin, before)
})

test("patch chains existing onBeforeCompile and customProgramCacheKey idempotently", () => {
  const caps = createCapsuleShadows()
  const mat = new THREE.MeshStandardMaterial()
  let prevRan = false
  mat.onBeforeCompile = (shader) => {
    prevRan = true
    shader.uniforms.uCustom = { value: 42 }
  }
  mat.customProgramCacheKey = () => "stage:masonry"

  assert.equal(caps.patch(mat), true)
  assert.equal(caps.patch(mat), false) // idempotent
  assert.equal(mat.customProgramCacheKey(), "stage:masonry|caps")

  const fakeShader = {
    uniforms: {} as Record<string, unknown>,
    vertexShader: "#include <common>",
    fragmentShader: "#include <common>\n#include <lights_fragment_begin>",
    skinning: true,
  }
  mat.onBeforeCompile(fakeShader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer)

  assert.equal(prevRan, true)
  assert.equal((fakeShader.uniforms.uCustom as { value: number }).value, 42)
  assert.equal(fakeShader.uniforms.uCapsuleCount, caps.uniforms.uCapsuleCount)
  assert.match(fakeShader.fragmentShader, /#define CAPSULE_SKINNED/)
  assert.match(fakeShader.fragmentShader, /float capsuleShadow\(/)
})

test("update computes view-space capsules nearest camera, caps at MAX_SHADOW_CAPSULES, and clears cleanly", () => {
  const caps = createCapsuleShadows()
  const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 100)
  cam.position.set(0, 2, 10)
  cam.lookAt(0, 1, 0)
  cam.updateMatrixWorld(true)

  const figures: THREE.SkinnedMesh[] = []
  for (let i = 0; i < MAX_SHADOW_CAPSULES + 4; i++) {
    figures.push(makeSkinnedFigure(0, -i * 2))
  }
  // Hidden figures are ignored
  figures[0].visible = false

  const count = caps.update(figures, cam)
  assert.equal(count, MAX_SHADOW_CAPSULES)
  assert.equal(caps.count, MAX_SHADOW_CAPSULES)
  assert.equal(caps.uniforms.uCapsuleCount.value, MAX_SHADOW_CAPSULES)
  assert.ok(caps.uniforms.uCapsuleA.value[0].w > 0.2)

  caps.clear()
  assert.equal(caps.count, 0)
  assert.equal(caps.uniforms.uCapsuleCount.value, 0)
})

test("separate CapsuleShadows instances keep independent uniform state", () => {
  const a = createCapsuleShadows()
  const b = createCapsuleShadows()
  const cam = new THREE.PerspectiveCamera()
  cam.position.set(0, 2, 5)
  const fig = makeSkinnedFigure(0, 0)

  a.update([fig], cam)
  assert.equal(a.count, 1)
  assert.equal(b.count, 0)
})
