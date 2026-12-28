import assert from "node:assert/strict"
import { test } from "node:test"
import * as THREE from "three"
import { createWeaveUniforms, patchWeave, sizeWeave } from "./weave"

const weave = { color: "#2b2942", thread: 4, strength: 1 }

test("the weave finds its places in three's own shader", () => {
  const { vertexShader, fragmentShader } = THREE.ShaderLib.standard
  const s = { uniforms: {}, vertexShader, fragmentShader }
  patchWeave(s, createWeaveUniforms(weave))
  assert.match(s.vertexShader, /vWeaveAt = position/)
  assert.match(s.fragmentShader, /uniform vec3 uWeaveHue/)
  // After the figure's own relief, and before the light.
  const at = s.fragmentShader.indexOf("vec2 wAt")
  assert.ok(at > s.fragmentShader.indexOf("#include <normal_fragment_maps>"))
  assert.ok(at < s.fragmentShader.indexOf("#include <lights_physical_fragment>"))
  assert.ok(at > 0)
})

test("threads keep their size whatever units the figure was modelled in", () => {
  const [metres, centimetres] = [createWeaveUniforms(weave), createWeaveUniforms(weave)]
  sizeWeave(metres, weave, 1)
  sizeWeave(centimetres, weave, 0.01)
  assert.equal(metres.uWeaveThreads.value, 250)
  assert.equal(centimetres.uWeaveThreads.value, 2.5)
})
