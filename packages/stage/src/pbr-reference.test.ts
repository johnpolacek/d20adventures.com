import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { createRand, hashSeed } from "./kit/rng"
import { createShared } from "./materials/atmosphere"
import { createMaterialLibrary } from "./materials/library"
import { materialSpec } from "./spec/set"
import { auditMaterial, auditMeshes, PBR_MATERIALS, pbrPrior } from "./materials/pbr-reference"
import { masonry, metal, plain, wood } from "./materials/surfaces"

test("PBR material reference covers canonical families with valid defaults inside their ranges", () => {
  const entries = Object.values(PBR_MATERIALS)
  assert.equal(entries.length, 24)
  for (const entry of entries) {
    for (const [prop, spec] of Object.entries(entry.props)) {
      assert.ok(spec.default >= spec.range[0] && spec.default <= spec.range[1], `${entry.id}.${prop} default out of range`)
    }
  }
  assert.equal(pbrPrior("wood.unfinished").props.roughness?.default, 0.72)
  assert.equal(pbrPrior("metal.brass").props.metalness?.default, 1)
})

test("auditMaterial catches wrong texture colorSpace, out-of-range scalars, and transmissive opacity bugs", () => {
  const colorTex = new THREE.Texture()
  colorTex.colorSpace = THREE.NoColorSpace // wrong for diffuse map
  const normalTex = new THREE.Texture()
  normalTex.colorSpace = THREE.SRGBColorSpace // wrong for normal data map

  const broken = new THREE.MeshPhysicalMaterial({
    name: "broken-glass",
    map: colorTex,
    normalMap: normalTex,
    roughness: 1.4,
    ior: 3.0,
    transmission: 0.9,
    opacity: 0.5,
  })

  const report = auditMaterial(broken, "glass.clear")
  assert.equal(report.ok, false)
  const codes = report.findings.map((f) => `${f.severity}:${f.code}:${f.property}`)
  assert.ok(codes.includes("error:color-space:map"))
  assert.ok(codes.includes("error:color-space:normalMap"))
  assert.ok(codes.includes("error:legal-range:roughness"))
  assert.ok(codes.includes("error:legal-range:ior"))
  assert.ok(codes.includes("error:transmission-opacity:opacity"))
  assert.ok(codes.includes("warn:prior-range:roughness"))
})

test("auditMaterial warns when dielectric material has metalness or plastic-low roughness", () => {
  const plasticWood = new THREE.MeshStandardMaterial({
    name: "bad-oak",
    metalness: 0.4,
    roughness: 0.15,
  })
  const report = auditMaterial(plasticWood, "wood.unfinished")
  assert.equal(report.ok, true) // renderer-legal, but physically off-prior
  assert.equal(report.findings.length, 2)
  assert.ok(report.findings.every((f) => f.severity === "warn" && f.code === "prior-range"))
})

test("stage surface builders satisfy the Three.js PBR contract", () => {
  const ctx = { shared: createShared(), rand: createRand(hashSeed("pbr-audit")) }

  const stoneMat = masonry(ctx, "wall-stone")
  const stoneAudit = auditMaterial(stoneMat, "stone.natural")
  assert.equal(stoneAudit.ok, true)
  assert.deepEqual(stoneAudit.findings, [])

  const woodMat = wood(ctx, "timber")
  const woodAudit = auditMaterial(woodMat, "wood.unfinished")
  assert.equal(woodAudit.ok, true)
  assert.deepEqual(woodAudit.findings, [])

  const ironMat = metal(ctx, "iron", "#666", 0.35, 1)
  const metalAudit = auditMaterial(ironMat, "metal.steel-brushed")
  assert.equal(metalAudit.ok, true)
  assert.deepEqual(metalAudit.findings, [])

  const albedo = new THREE.Texture()
  albedo.colorSpace = THREE.SRGBColorSpace
  const normal = new THREE.Texture()
  normal.colorSpace = THREE.NoColorSpace
  const painted = plain(ctx, "painted-leather", "#fff", 0.65, { map: albedo, normalMap: normal, metalness: 0 })
  const paintedAudit = auditMaterial(painted, "leather.matte")
  assert.equal(paintedAudit.ok, true)
  assert.deepEqual(paintedAudit.findings, [])
})

test("image maps share primary UVs but separate colour from linear data", () => {
  const map = "/stage/textures/stone-field-arm.jpg"
  const image = { type: "image", map, glow: 1, normal: map, roughnessMap: map, metalnessMap: map, aoMap: map, aoIntensity: 0.7, size: [2, 4], antiTile: true }
  for (const slot of ["map", "normal", "roughnessMap", "metalnessMap", "aoMap"]) {
    assert.equal(materialSpec.safeParse({ ...image, [slot]: "/stage/textures/../outside.jpg" }).success, false)
  }
  for (const bad of [{ antiTile: 1.01 }, { aoIntensity: -1 }, { aoIntensity: 2.1 }, { clearcoat: 2 }, { sheen: 1 }]) {
    assert.equal(materialSpec.safeParse({ ...image, ...bad }).success, false)
  }
  const shared = createShared()
  const lib = createMaterialLibrary({ image: materialSpec.parse(image) }, shared, createRand(1))
  const m = lib.get("image") as THREE.MeshStandardMaterial
  assert.equal(m.map, m.emissiveMap)
  assert.equal(m.map?.colorSpace, THREE.SRGBColorSpace)
  assert.notEqual(m.map, m.aoMap)
  for (const t of [m.aoMap, m.roughnessMap, m.metalnessMap, m.normalMap]) {
    assert.equal(t, m.aoMap)
    assert.equal(t?.channel, 0)
    assert.equal(t?.colorSpace, THREE.NoColorSpace)
    assert.deepEqual(t?.repeat.toArray(), [0.5, 0.25])
  }
  assert.equal(m.aoMapIntensity, 0.7)
  assert.deepEqual(auditMaterial(m).findings, [])
  lib.dispose()
  shared.noiseMap.value.dispose()
})

test("only active finishes upgrade the shader and the live switch covers every surface", () => {
  const color = "#887766"
  const map = "/stage/textures/stone-field.jpg"
  const shared = createShared()
  const lib = createMaterialLibrary({
    matte: { type: "plain", color, clearcoat: 0 },
    linen: { type: "cloth", color, sheen: 0 },
    oak: { type: "wood", a: color, b: color, c: color, clearcoat: 0.4 },
    panel: { type: "painted", map, clearcoat: 0.2 },
    glaze: { type: "plain", color, clearcoat: 0.5 },
    velvet: { type: "cloth", color, sheen: 0.5, sheenColor: color },
    weave: { type: "burlap", color, sheen: 0.2 },
    tile: { type: "image", map, clearcoat: 0.4, roughnessMap: map, aoMap: map, antiTile: true },
    leaves: { type: "foliage", color, map, sway: 0.5 },
    paving: materialSpec.parse({ type: "masonry", a: color, b: color, c: color, mortar: color, ground: true, wetness: 1, rain: 1 }),
    moss: { type: "rock", a: color, b: color, wetness: 0.7 },
    turf: materialSpec.parse({ type: "meadow", grass: color, grassDark: color, dirt: color, wetness: 0.6 }),
    soot: { type: "decal", color, opacity: 0.6 },
  }, shared, createRand(2))
  assert.equal(shared.beforeMaterials.value, false)
  for (const name of lib.names()) {
    const m = lib.get(name)!
    const physical = ["oak", "panel", "glaze", "velvet", "weave", "tile"].includes(name)
    assert.equal(m instanceof THREE.MeshPhysicalMaterial, physical, name)
    assert.deepEqual(auditMaterial(m).findings, [])
    const shader = { ...THREE.ShaderLib[physical ? "physical" : "standard"], uniforms: {} } as THREE.WebGLProgramParametersWithUniforms
    m.onBeforeCompile(shader, {} as THREE.WebGLRenderer)
    assert.equal(shader.uniforms.uBeforeMaterials, shared.beforeMaterials)
    if (!["matte", "linen"].includes(name)) assert.match(shader.fragmentShader, /if \(!?uBeforeMaterials(?: && !uBeforeVfx)?\)/, name)
    if (["paving", "moss", "turf"].includes(name)) assert.match(shader.fragmentShader, /float pool =/)
    if (name === "paving") assert.match(shader.fragmentShader, /wRainSlope/)
    if (name === "leaves") assert.equal(shader.uniforms.uLeafSun, shared.sun)
    if (name === "tile") assert.match(shader.fragmentShader, /sNoiseDual\(plane/)
  }
  const soot = lib.get("soot")!
  assert.ok(soot.userData.noShadow && soot.polygonOffset && !soot.depthWrite)
  lib.dispose()
  shared.noiseMap.value.dispose()
})

test("auditing a dressed group reports errors on shared prop materials once", () => {
  const group = new THREE.Group()
  const m = new THREE.MeshStandardMaterial({ map: new THREE.Texture(), name: "bark" })
  group.add(new THREE.Mesh(undefined, m), new THREE.Mesh(undefined, [m, m]))
  const issues = auditMeshes(group)
  assert.equal(issues.length, 1)
  assert.match(issues[0], /bark.*color-space/)
})
