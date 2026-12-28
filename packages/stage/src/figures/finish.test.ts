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

test("every main character's eyes are whitened, on the material they are painted on, and nothing else is changed", () => {
  const main = ["branka-hi3d", "milos-hi3d", "reinhard-jerkin", "silas", "aelar", "elf-fighter", "borina", "dmitri-kaftan", "elaraen", "sister-mira", "garlan-hi3d", "lyra-scholar", "poppen-hi3d-bright", "thalbern-hand-sculpt", "wollandora-hi3d-polish"]
  for (const id of main) {
    const finish = finishOf(`/asset-library/characters/${id}/lod1.glb`)
    const u = createFinishUniforms(finish)
    const on = id === "thalbern-hand-sculpt" ? "eye" : "face-card"
    assert.match(finishKey(u, false, on), /^-eyes/, id)
    assert.doesNotMatch(finishKey(u, false, "pbr_material"), /eyes/, id)
    const { vertexShader, fragmentShader } = THREE.ShaderLib.standard
    const s = { uniforms: {} as Record<string, THREE.IUniform>, vertexShader, fragmentShader }
    patchFinish(s, u, true, on)
    assert.match(s.fragmentShader, /paintedAt = vMapUv;[^]*uEyeLids\[i\]/, id)
    for (const [cx, cy, ax] of finish?.eyes?.eyes ?? []) assert.ok(cy > 0 && cy < 1 && cx - Math.abs(ax) > 0 && cx + Math.abs(ax) < (finish?.eyes?.aspect ?? 0), id)
  }
  // John liked Thalbern better without cloth, leather and hair of a finish.
  assert.deepEqual(Object.keys(finishOf("/asset-library/characters/thalbern-hand-sculpt/lod0.glb") ?? {}), ["eyes"])
})
