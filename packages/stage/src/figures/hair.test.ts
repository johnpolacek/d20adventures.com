import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import {
  applyFigureHair,
  createHairUniforms,
  HAIR_PROXY_ATTR,
  HAIR_TANGENT_ATTR,
  hasHairAttributes,
  meshHasHairAttributes,
  patchHairShader,
} from "./hair"

function makeHairMesh(withAttrs: boolean): THREE.Mesh {
  const geo = new THREE.BufferGeometry()
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 3))
  geo.setAttribute("normal", new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 3))
  if (withAttrs) {
    geo.setAttribute(HAIR_TANGENT_ATTR, new THREE.BufferAttribute(new Float32Array([0, -1, 0, 1, 0, -1, 0, 1, 0, -1, 0, 1]), 4))
    geo.setAttribute(HAIR_PROXY_ATTR, new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0.2, 0, 0, 1, 0.2, 0, 0, 1, 0.2]), 4))
  }
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: "#443322" }))
}

test("hasHairAttributes detects baked flow attributes only when both exist", () => {
  const plain = makeHairMesh(false)
  const hair = makeHairMesh(true)
  assert.equal(meshHasHairAttributes(plain), false)
  assert.equal(meshHasHairAttributes(hair), true)

  const group = new THREE.Group()
  group.add(plain)
  assert.equal(hasHairAttributes(group), false)
  group.add(hair)
  assert.equal(hasHairAttributes(group), true)
})

test("patchHairShader injects skinning, Kajiya-Kay specular, and uniform bindings", () => {
  const shader = {
    uniforms: {} as Record<string, { value: unknown }>,
    vertexShader: [
      "#include <common>",
      "#include <beginnormal_vertex>",
      "#include <skinnormal_vertex>",
      "#include <defaultnormal_vertex>",
    ].join("\n"),
    fragmentShader: [
      "#include <common>",
      "#include <color_fragment>",
      "#include <roughnessmap_fragment>",
      "#include <normal_fragment_maps>",
      "#include <lights_fragment_end>",
    ].join("\n"),
  }
  const uniforms = createHairUniforms({ enabled: true })
  patchHairShader(shader, uniforms)

  assert.equal(shader.uniforms.uHairEnable, uniforms.uHairEnable)
  assert.match(shader.vertexShader, /attribute vec4 _hair_tangent;/)
  assert.match(shader.vertexShader, /skinMatrix \* vec4\(hairTan, 0\.0\)/)
  assert.match(shader.fragmentShader, /d20KajiyaKay/)
  assert.match(shader.fragmentShader, /NUM_DIR_LIGHTS/)
  assert.match(shader.fragmentShader, /NUM_SPOT_LIGHTS/)
  assert.match(shader.fragmentShader, /NUM_POINT_LIGHTS/)
})

test("applyFigureHair toggles uHairEnable without recompiling and preserves prior onBeforeCompile", () => {
  const group = new THREE.Group()
  const mesh = makeHairMesh(true)
  const mat = mesh.material as THREE.MeshStandardMaterial
  let priorRan = false
  mat.customProgramCacheKey = () => "base-key"
  mat.onBeforeCompile = () => {
    priorRan = true
  }
  group.add(mesh)

  const ctrl = applyFigureHair(group, { enabled: false })
  assert.equal(ctrl.hasHair, true)
  assert.equal(ctrl.uniforms.uHairEnable.value, 0)
  assert.equal(mat.customProgramCacheKey(), "base-key|d20-hair-v1")

  ctrl.setEnabled(true)
  assert.equal(ctrl.uniforms.uHairEnable.value, 1)

  const fakeShader = {
    uniforms: {},
    vertexShader: "#include <common>\n#include <beginnormal_vertex>\n#include <skinnormal_vertex>\n#include <defaultnormal_vertex>",
    fragmentShader: "#include <common>\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <lights_fragment_end>",
  }
  mat.onBeforeCompile(fakeShader as never, {} as never)
  assert.equal(priorRan, true)
  assert.ok("uHairAnisotropy" in fakeShader.uniforms)
})
