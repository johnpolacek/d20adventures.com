import assert from "node:assert/strict"
import test from "node:test"
import * as THREE from "three"
import { createRand, hashSeed } from "./kit/rng"
import { createShared } from "./materials/atmosphere"
import { auditMaterial, PBR_MATERIALS, pbrPrior } from "./materials/pbr-reference"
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
