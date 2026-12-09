import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { createRand } from "./kit/rng"
import { createShared, NOISE, NOISE_TEX } from "./materials/atmosphere"
import { meadow, rock, water } from "./materials/nature"
import { createStageNoiseTexture, getStageNoiseData, STAGE_NOISE_SIZE } from "./materials/noise"
import { masonry, metal, wood } from "./materials/surfaces"

test("getStageNoiseData produces a cached, seamless 256x256 RGBA noise atlas with full channel range", () => {
  const data = getStageNoiseData()
  assert.equal(data.length, STAGE_NOISE_SIZE * STAGE_NOISE_SIZE * 4)
  assert.equal(getStageNoiseData(), data)

  const N = STAGE_NOISE_SIZE
  for (let ch = 0; ch < 4; ch++) {
    let min = 255
    let max = 0
    let seamSum = 0
    let interiorSum = 0
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const v = data[(y * N + x) * 4 + ch]
        if (v < min) min = v
        if (v > max) max = v
      }
      // Horizontal seam (col 0 vs col N-1) vs interior step (col 127 vs col 128)
      seamSum += Math.abs(data[(y * N + 0) * 4 + ch] - data[(y * N + (N - 1)) * 4 + ch])
      interiorSum += Math.abs(data[(y * N + 127) * 4 + ch] - data[(y * N + 128) * 4 + ch])
    }
    // Vertical seam (row 0 vs row N-1)
    let vSeamSum = 0
    let vInteriorSum = 0
    for (let x = 0; x < N; x++) {
      vSeamSum += Math.abs(data[(0 * N + x) * 4 + ch] - data[((N - 1) * N + x) * 4 + ch])
      vInteriorSum += Math.abs(data[(127 * N + x) * 4 + ch] - data[(128 * N + x) * 4 + ch])
    }

    assert.ok(min <= 15, `channel ${ch} min too high: ${min}`)
    assert.ok(max >= 230, `channel ${ch} max too low: ${max}`)

    const hSeamAvg = seamSum / N
    const hIntAvg = interiorSum / N
    const vSeamAvg = vSeamSum / N
    const vIntAvg = vInteriorSum / N
    assert.ok(hSeamAvg < Math.max(12, hIntAvg * 2.5), `channel ${ch} has horizontal seam: ${hSeamAvg} vs ${hIntAvg}`)
    assert.ok(vSeamAvg < Math.max(12, vIntAvg * 2.5), `channel ${ch} has vertical seam: ${vSeamAvg} vs ${vIntAvg}`)
  }
})

test("createStageNoiseTexture configures repeat mipmapped linear DataTexture", () => {
  const tex = createStageNoiseTexture()
  assert.equal(tex.wrapS, THREE.RepeatWrapping)
  assert.equal(tex.wrapT, THREE.RepeatWrapping)
  assert.equal(tex.colorSpace, THREE.NoColorSpace)
  assert.equal(tex.magFilter, THREE.LinearFilter)
  assert.equal(tex.minFilter, THREE.LinearMipmapLinearFilter)
  assert.equal(tex.generateMipmaps, true)
  tex.dispose()
})

test("NOISE uses C2 quintic interpolation and procedural materials bind tStageNoise", () => {
  assert.match(NOISE, /f \* 6\.0 - 15\.0/)
  assert.match(NOISE, /float mridge\(vec2 p\)/)
  assert.match(NOISE, /float mwarp\(vec2 p\)/)
  assert.match(NOISE_TEX, /uniform sampler2D tStageNoise;/)

  const shared = createShared()
  const ctx = { shared, rand: createRand(42) }
  const materials = [
    rock(ctx, "rock"),
    meadow(ctx, "meadow", {
      path: [
        [0, 0],
        [4, 2],
        [8, 6],
      ],
    }),
    water(ctx, "water", { rain: 0.4 }),
    masonry(ctx, "wall"),
    masonry(ctx, "cobble", { ground: true, stones: 0.25, worn: 1 }),
    masonry(ctx, "render", { render: 0.6 }),
    wood(ctx, "wood"),
    metal(ctx, "iron", "#3a3a3e", 0.65, 0.85),
  ]

  const stubShader = () =>
    ({
      uniforms: {},
      vertexShader: "#include <common>\n#include <fog_pars_vertex>\n#include <fog_vertex>",
      fragmentShader:
        "#include <common>\n#include <shadowmap_pars_fragment>\n#include <fog_pars_fragment>\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <lights_fragment_maps>\n#include <fog_fragment>",
    }) as unknown as THREE.WebGLProgramParametersWithUniforms

  for (const mat of materials) {
    const s = stubShader()
    mat.onBeforeCompile(s, {} as THREE.WebGLRenderer)
    assert.equal(s.uniforms.tStageNoise, shared.noiseMap, `${mat.name} should bind tStageNoise`)
    assert.match(s.fragmentShader, /uniform sampler2D tStageNoise;/, `${mat.name} should declare tStageNoise`)
    assert.match(s.fragmentShader, /sNoise/, `${mat.name} should sample sNoise`)
    mat.dispose()
  }
  shared.noiseMap.value.dispose()
})
