import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import {
  createAuraVeil,
  createCrystalLance,
  createGroundGlow,
  createGroundMark,
  createParticleCloud,
  createShardBurst,
  createShockSprite,
  createSlashArc,
  createSpellRibbon,
  createSpellWarmup,
  groundFlare,
  groundSpread,
  paletteOf,
  sharedVfxDepthUniforms,
} from "./spell-vfx"
import { createRand } from "./kit/rng"
import { embers } from "./life"
import { createVfxTextureAtlas } from "./vfx-textures"

const seed = { x: 0, y: 0, z: 0, birth: 0, vx: 0, vy: 1, vz: 0, life: 1, size: 1 }

// The renderer's WebGLGeometries frees the GL buffer of every attribute still on a geometry when it is disposed.
// Record those attributes the same way, so a burst cannot take down the shard base the lance and other bursts share.
function freedOnDispose(geo: THREE.BufferGeometry): Set<unknown> {
  const freed = new Set<unknown>()
  geo.addEventListener("dispose", () => {
    for (const name in geo.attributes) freed.add(geo.attributes[name])
  })
  return freed
}

test("disposing a shard burst leaves the shared shard base buffers alive", () => {
  const palette = paletteOf("fire")
  const lance = createCrystalLance(palette)
  const other = createShardBurst([seed], palette)
  const burst = createShardBurst([seed, seed], palette)
  const freed = freedOnDispose(burst.mesh.geometry)
  burst.dispose()
  const shared = lance.mesh.geometry.attributes
  assert.equal(freed.has(shared.position), false)
  assert.equal(freed.has(shared.normal), false)
  assert.equal(other.mesh.geometry.attributes.position, shared.position)
  assert.ok(freed.size > 0)
  other.dispose()
  lance.dispose()
})

test("createSlashArc and createGroundGlow share geometries safely and update uniforms cleanly", () => {
  const s1 = createSlashArc("#f4f1ea", { reach: 0.92 })
  const s2 = createSlashArc("#ff7a2e", { reach: 1.1 })
  assert.equal(s1.mesh.geometry, s2.mesh.geometry)
  const freedSlash = freedOnDispose(s1.mesh.geometry)
  s1.update(0.25)
  s1.dispose()
  assert.equal(freedSlash.size, 0)
  s2.dispose()

  const g1 = createGroundGlow("#ff7a1f", { radius: 1.4 })
  const g2 = createGroundGlow("#ffd088", { radius: 1.6 })
  assert.equal(g1.mesh.geometry, g2.mesh.geometry)
  const freedGlow = freedOnDispose(g1.mesh.geometry)
  g1.update({ strength: groundFlare(0.2), time: 0.2, front: groundSpread(0.2) })
  g1.dispose()
  assert.equal(freedGlow.size, 0)
  g2.dispose()
})

test("embers attaches to root, follows focus, and disposes cleanly", () => {
  const root = new THREE.Group()
  let fx = 1
  const update = embers(root, createRand(42), { count: 24, span: 12, height: 5 }, () => ({ x: fx, y: 1.5, z: -2 }))
  assert.equal(root.children.length, 1)
  assert.equal(root.children[0].name, "embers")
  fx = 4
  update(1.25)
  update.dispose()
  assert.equal(root.children.length, 0)
})

test("createVfxTextureAtlas bakes 4 non-trivial NoColorSpace DataTextures and disposes cleanly", () => {
  const atlas = createVfxTextureAtlas(true)
  try {
    for (const [name, tex] of [
      ["noise", atlas.noise],
      ["flowmap", atlas.flowmap],
      ["smokePuff", atlas.smokePuff],
      ["starGlint", atlas.starGlint],
    ] as const) {
      assert.equal(tex.colorSpace, THREE.NoColorSpace, `${name} must use NoColorSpace`)
      const data = tex.image.data as Uint8Array
      assert.ok(data.length > 0)
      let min = 255
      let max = 0
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] < min) min = data[i]
        if (data[i] > max) max = data[i]
      }
      assert.ok(max - min > 80, `${name} R channel should have meaningful contrast (min=${min}, max=${max})`)
    }
    assert.equal(atlas.noise.wrapS, THREE.RepeatWrapping)
    assert.equal(atlas.flowmap.wrapS, THREE.RepeatWrapping)
    assert.equal(atlas.smokePuff.wrapS, THREE.ClampToEdgeWrapping)
    assert.equal(atlas.starGlint.wrapS, THREE.ClampToEdgeWrapping)
  } finally {
    atlas.dispose()
  }
})

test("spell VFX shaders guard pow() for HDR NaN safety and wire shared depth uniforms on soft-depth meshes", () => {
  const warmup = createSpellWarmup()
  try {
    const pal = paletteOf("arcane")
    const ribbon = createSpellRibbon(pal)
    const cloud = createParticleCloud([{ x: 0, y: 0, z: 0, birth: 0, vx: 0, vy: 1, vz: 0, life: 1, size0: 0.2, size1: 0.4, kind: 4 }], pal)
    const shock = createShockSprite(pal, 0)
    const groundRing = createShockSprite(pal, 3)
    const veil = createAuraVeil(pal, 1.8)
    const mark = createGroundMark(pal)
    const depth = sharedVfxDepthUniforms()

    try {
      for (const softMesh of [ribbon.mesh, cloud.mesh, shock.mesh, veil.mesh]) {
        assert.equal(softMesh.userData.vfxSoftDepth, true)
        const mat = softMesh.material as THREE.ShaderMaterial
        assert.equal(mat.uniforms.tVfxDepth, depth.tVfxDepth)
        assert.equal(mat.uniforms.uVfxHasDepth, depth.uVfxHasDepth)
      }
      assert.equal(groundRing.mesh.userData.vfxSoftDepth, undefined)
      assert.equal(mark.mesh.userData.vfxSoftDepth, undefined)

      // Every custom spell shader must avoid pow(x - y, 2.0) / unguarded pow() patterns that can emit NaN under HalfFloatType bloom.
      const shaders: string[] = []
      warmup.group.traverse((obj) => {
        const mat = (obj as THREE.Mesh).material as THREE.ShaderMaterial | undefined
        if (mat?.isShaderMaterial) {
          shaders.push(mat.vertexShader, mat.fragmentShader)
        }
      })
      assert.ok(shaders.length >= 16)
      for (const src of shaders) {
        assert.doesNotMatch(src, /pow\([^,]+,\s*2\.0\s*\)/, "use x * x instead of pow(x, 2.0) to avoid negative-base NaN")
        for (const m of src.matchAll(/pow\(([^,]+),/g)) {
          assert.match(m[1], /max\(/, `pow() base must be guarded with max(..., eps): ${m[0]}`)
        }
      }
    } finally {
      ribbon.dispose()
      cloud.dispose()
      shock.dispose()
      groundRing.dispose()
      veil.dispose()
      mark.dispose()
    }
  } finally {
    warmup.dispose()
  }
})

test("particles and matte shards share a floor-relative, single-rebound path and warm shader programs", () => {
  const pal = paletteOf("fire")
  const cloud = createParticleCloud([{ ...seed, kind: 1, size0: 0.1, size1: 0.02 }], pal, { floorY: 3, gravity: 10 })
  const matte = createShardBurst([seed], pal, { floorY: 3, matte: true })
  const crystal = createShardBurst([seed], pal, { beforeVfx: true })
  const old = crystal.mesh.material as THREE.ShaderMaterial
  const solid = matte.mesh.material as THREE.ShaderMaterial
  assert.equal(old.uniforms.uBeforeVfx.value, true)
  assert.equal(old.uniforms.uMatte.value, false)
  assert.equal(solid.uniforms.uMatte.value, true)
  assert.equal(solid.fragmentShader, old.fragmentShader)
  assert.equal(solid.customProgramCacheKey(), old.customProgramCacheKey())
  for (const { mesh } of [matte, cloud]) {
    const m = mesh.material as THREE.ShaderMaterial
    assert.equal(m.uniforms.uFloorY.value, 3)
    assert.equal(m.uniforms.uBeforeVfx.value, false)
    assert.match(m.vertexShader, /float ground = uFloorY \+ clearance/)
    assert.match(m.vertexShader, /float hit = \(vy \+ speed\) \/ g/)
    assert.match(m.vertexShader, /float up = 0.32 \* speed/)
    assert.match(m.vertexShader, /min\(age - hit, 2.0 \* up \/ g\)/)
  }
  cloud.dispose()
  matte.dispose()
  crystal.dispose()
})
