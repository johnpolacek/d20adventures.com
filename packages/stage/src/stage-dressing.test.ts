import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { createShared, patchStageAtmosphere, patchStageAtmosphereMaterial, stageMaterial } from "./materials/atmosphere"
import { createCapsuleShadows } from "./three-kit/capsule-shadows"

function fakeLitShader() {
  return {
    uniforms: {} as Record<string, unknown>,
    vertexShader: "#include <common>\n#include <fog_pars_vertex>\n#include <begin_vertex>\n#include <project_vertex>\n#include <fog_vertex>",
    fragmentShader:
      "#include <common>\n#include <shadowmap_pars_fragment>\n#include <fog_pars_fragment>\n#include <color_fragment>\n#include <lights_fragment_begin>\n#include <opaque_fragment>\n#include <fog_fragment>",
  }
}

test("patchStageAtmosphere chains onto dressed materials idempotently and injects mist + fixed PCF", () => {
  const shared = createShared()
  const mat = new THREE.MeshStandardMaterial()
  let prevRan = 0
  mat.onBeforeCompile = (shader) => {
    prevRan++
    shader.uniforms.uLeafMean = { value: new THREE.Color("#3a5a2a") }
    shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n// custom leaf")
  }
  mat.customProgramCacheKey = () => "lab-leaves-smooth"

  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), mat)
  const group = new THREE.Group()
  group.add(mesh)

  assert.equal(patchStageAtmosphere(group, shared), 1)
  assert.equal(patchStageAtmosphere(group, shared), 0) // idempotent
  assert.equal(mat.customProgramCacheKey(), "lab-leaves-smooth|atmo")

  const shader = fakeLitShader()
  mat.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer)

  assert.equal(prevRan, 1)
  assert.ok(shader.uniforms.uLeafMean)
  assert.equal(shader.uniforms.uGroundMist, shared.groundMist)
  assert.equal(shader.uniforms.uFogStart, shared.fogStart)
  assert.match(shader.vertexShader, /varying vec3 vFogView;/)
  assert.match(shader.fragmentShader, /\/\/ custom leaf/)
  assert.match(shader.fragmentShader, /uGroundMist/)
  assert.match(shader.fragmentShader, /shadow \/= 9\.0;/)
})

test("patchStageAtmosphere skips stageMaterial, MeshBasicMaterial, ShaderMaterial, and fog:false", () => {
  const shared = createShared()
  const already = stageMaterial(new THREE.MeshStandardMaterial(), shared, "masonry")
  const basic = new THREE.MeshBasicMaterial({ color: "#000", transparent: true })
  const shaderMat = new THREE.ShaderMaterial()
  const noFog = new THREE.MeshStandardMaterial({ fog: false })
  const dressed = new THREE.MeshStandardMaterial()

  const root = new THREE.Group()
  root.add(
    new THREE.Mesh(new THREE.BoxGeometry(), already),
    new THREE.Mesh(new THREE.BoxGeometry(), basic),
    new THREE.Mesh(new THREE.BoxGeometry(), shaderMat),
    new THREE.Mesh(new THREE.BoxGeometry(), noFog),
    new THREE.Mesh(new THREE.BoxGeometry(), dressed)
  )

  assert.equal(patchStageAtmosphere(root, shared), 1)
  assert.equal(already.customProgramCacheKey(), "stage:masonry")
  assert.equal(patchStageAtmosphereMaterial(dressed, shared), false)
  assert.equal(dressed.customProgramCacheKey(), "|atmo")
})

test("patchStageAtmosphere composes cleanly with capsuleShadows.patchTree on dressed bark/props", () => {
  const shared = createShared()
  const caps = createCapsuleShadows()
  const bark = new THREE.MeshStandardMaterial()
  bark.onBeforeCompile = (shader) => {
    shader.uniforms.uRim = { value: new THREE.Color("#8fa8c8") }
    shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", "outgoingLight += uRim;\n#include <opaque_fragment>")
  }
  bark.customProgramCacheKey = () => "lab-bark-night"

  const root = new THREE.Group()
  root.add(new THREE.Mesh(new THREE.BoxGeometry(), bark))

  assert.equal(patchStageAtmosphere(root, shared), 1)
  assert.equal(caps.patchTree(root), 1)
  assert.equal(bark.customProgramCacheKey(), "lab-bark-night|atmo|caps")

  const shader = fakeLitShader()
  bark.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer)

  assert.ok(shader.uniforms.uRim)
  assert.equal(shader.uniforms.uGroundMist, shared.groundMist)
  assert.equal(shader.uniforms.uCapsuleCount, caps.uniforms.uCapsuleCount)
  assert.match(shader.fragmentShader, /outgoingLight \+= uRim;/)
  assert.match(shader.fragmentShader, /uGroundMist/)
  assert.match(shader.fragmentShader, /shadow \/= 9\.0;/)
  assert.match(shader.fragmentShader, /float capsuleShadow\(/)
})
