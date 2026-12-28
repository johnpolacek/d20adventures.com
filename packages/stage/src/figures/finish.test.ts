import assert from "node:assert/strict"
import { test } from "node:test"
import * as THREE from "three"
import { createFinishUniforms, finishKey, finishOf, patchFinish, sizeFinish } from "./finish"

test("a finish is found by the figure's folder, wherever its file is served from", () => {
  const finish = finishOf("/asset-library/characters/garlan-hi3d/lod1.glb")
  assert.ok(finish?.metal)
  assert.equal(finishOf("https://host.test/asset-library/characters/garlan-hi3d/lod0.glb"), finish)
  assert.equal(finishOf("/asset-library/characters/garlan-hi3d"), finish)
  assert.equal(finishOf("/shelf/someone/figures/garlan-hi3d/lod1.glb"), undefined)
  assert.equal(finishOf("/asset-library/characters/constructor/lod1.glb"), undefined)
})

test("every part finds its place in three's own shader, and after the metal is known", () => {
  const { vertexShader, fragmentShader } = THREE.ShaderLib.standard
  const s = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader, fragmentShader }
  const uniforms = createFinishUniforms(finishOf("/asset-library/characters/garlan-hi3d/lod0.glb"))
  patchFinish(s, uniforms, true)
  const at = s.fragmentShader.indexOf("float mAmount")
  assert.ok(at > s.fragmentShader.indexOf("#include <metalnessmap_fragment>"))
  assert.ok(at < s.fragmentShader.indexOf("#include <lights_physical_fragment>"))
  assert.match(s.fragmentShader, /vec2 wAt/)
  assert.match(s.fragmentShader, /_hStrand/)
  assert.equal(finishKey(uniforms, true), "-hair-weave-metal")
})

test("a figure with no finish keeps the hair every other figure has", () => {
  const plain = createFinishUniforms(undefined)
  assert.equal(plain.hair.uHairStrands.value, 0)
  assert.equal(finishKey(plain, false), "")
})

test("strands keep their width whatever units the figure was modelled in", () => {
  const finish = { hair: { width: 2, strength: 1 } }
  const uniforms = createFinishUniforms(finish)
  sizeFinish(uniforms, finish, 0.01)
  assert.equal(uniforms.hair.uHairStrandFreq.value, 5)
})

test("Lyra alone tries whiter eyes, and Thalbern is left as he was painted", () => {
  assert.equal(createFinishUniforms(finishOf("/asset-library/characters/lyra-scholar")).eyes?.value, 1)
  assert.equal(createFinishUniforms(finishOf("/asset-library/characters/garlan-hi3d")).eyes, undefined)
  assert.equal(finishOf("/asset-library/characters/thalbern-hand-sculpt/lod0.glb"), undefined)
})
