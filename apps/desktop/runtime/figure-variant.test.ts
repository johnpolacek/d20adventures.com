import assert from "node:assert/strict"
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { locateBlender } from "./capabilities"
import { buildVariantFigure, resolveBaseFigureDir } from "./figure-variant"
import { extractGlbImage, inspectGlbBaseColors, replaceGlbImages, withoutFaceCard } from "./glb-texture"

function makeTestGlb(opts: { meshBytes: Buffer; baseColorBytes: Buffer; mrBytes: Buffer }): Buffer {
  const pad4 = (b: Buffer, fill = 0) => (b.length % 4 === 0 ? b : Buffer.concat([b, Buffer.alloc(4 - (b.length % 4), fill)]))
  const meshP = pad4(opts.meshBytes)
  const baseP = pad4(opts.baseColorBytes)
  const mrP = pad4(opts.mrBytes)
  const bin = Buffer.concat([meshP, baseP, mrP])
  const jsonObj = {
    asset: { version: "2.0" },
    buffers: [{ byteLength: bin.length }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: opts.meshBytes.length },
      { buffer: 0, byteOffset: meshP.length, byteLength: opts.baseColorBytes.length },
      { buffer: 0, byteOffset: meshP.length + baseP.length, byteLength: opts.mrBytes.length },
    ],
    accessors: [{ bufferView: 0, componentType: 5126, count: 1, type: "VEC3" }],
    images: [
      { bufferView: 1, mimeType: "image/png" },
      { bufferView: 2, mimeType: "image/png" },
    ],
    textures: [{ source: 0 }, { source: 1 }],
    materials: [
      {
        pbrMetallicRoughness: {
          baseColorTexture: { index: 0 },
          metallicRoughnessTexture: { index: 1 },
        },
      },
    ],
  }
  const json = pad4(Buffer.from(JSON.stringify(jsonObj), "utf8"), 0x20)
  const header = Buffer.alloc(12)
  header.writeUInt32LE(0x46546c67, 0)
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8)
  const jh = Buffer.alloc(8)
  jh.writeUInt32LE(json.length, 0)
  jh.writeUInt32LE(0x4e4f534a, 4)
  const bh = Buffer.alloc(8)
  bh.writeUInt32LE(bin.length, 0)
  bh.writeUInt32LE(0x004e4942, 4)
  return Buffer.concat([header, jh, json, bh, bin])
}

test("replaceGlbImages swaps BaseColor losslessly, updates EXT_texture_webp, and preserves mesh & MR views", () => {
  const meshBytes = Buffer.from("MESH_VERTEX_DATA_1234")
  const oldBase = Buffer.from("OLD_BASE_COLOR_IMAGE_BYTES_LONG_PAYLOAD")
  const mrBytes = Buffer.from("METALLIC_ROUGHNESS_DATA")
  const glb = makeTestGlb({ meshBytes, baseColorBytes: oldBase, mrBytes })

  const info = inspectGlbBaseColors(glb)
  assert.deepEqual(info.baseColorIndices, [0])
  assert.equal(info.metallicRoughnessByBase[0], 1)
  assert.deepEqual(extractGlbImage(glb, 0)?.bytes, oldBase)

  const newWebp = Buffer.from("RIFFxxxxWEBPVP8_NEW")
  const replaced = replaceGlbImages(glb, new Map([[0, { bytes: newWebp, mimeType: "image/webp" }]]))

  const infoAfter = inspectGlbBaseColors(replaced)
  assert.deepEqual(infoAfter.baseColorIndices, [0])
  assert.equal(infoAfter.metallicRoughnessByBase[0], 1)
  assert.deepEqual(extractGlbImage(replaced, 0), { bytes: newWebp, mimeType: "image/webp" })
  assert.deepEqual(extractGlbImage(replaced, 1)?.bytes, mrBytes)
  // Mesh data must still be intact in the BIN chunk.
  assert.ok(replaced.includes(meshBytes))
  // Orphaned old image bytes must have been compacted away.
  assert.ok(!replaced.includes(oldBase))
})

test("replaceGlbImages preserves EXT_meshopt_compression bufferViews and fallback buffer offsets", () => {
  const pad4 = (b: Buffer, fill = 0) => (b.length % 4 === 0 ? b : Buffer.concat([b, Buffer.alloc(4 - (b.length % 4), fill)]))
  const oldBase = Buffer.from("OLD_BASE_COLOR_IMAGE_BYTES_LONG_PAYLOAD")
  const compressedMesh = Buffer.from("MESHOPT_COMPRESSED_CHUNK_XYZ")
  const mrBytes = Buffer.from("METALLIC_ROUGHNESS_DATA")
  const baseP = pad4(oldBase)
  const meshP = pad4(compressedMesh)
  const mrP = pad4(mrBytes)
  const bin = Buffer.concat([baseP, meshP, mrP])
  const jsonObj = {
    asset: { version: "2.0" },
    extensionsUsed: ["EXT_meshopt_compression"],
    extensionsRequired: ["EXT_meshopt_compression"],
    buffers: [
      { byteLength: bin.length },
      { byteLength: 4096, extensions: { EXT_meshopt_compression: { fallback: true } } },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: oldBase.length },
      {
        buffer: 1,
        byteOffset: 1024,
        byteLength: 2048,
        byteStride: 8,
        extensions: {
          EXT_meshopt_compression: {
            buffer: 0,
            byteOffset: baseP.length,
            byteLength: compressedMesh.length,
            byteStride: 8,
            count: 256,
            mode: "ATTRIBUTES",
          },
        },
      },
      { buffer: 0, byteOffset: baseP.length + meshP.length, byteLength: mrBytes.length },
    ],
    accessors: [{ bufferView: 1, componentType: 5122, count: 256, type: "VEC3" }],
    images: [
      { bufferView: 0, mimeType: "image/png" },
      { bufferView: 2, mimeType: "image/png" },
    ],
    textures: [{ source: 0 }, { source: 1 }],
    materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicRoughnessTexture: { index: 1 } } }],
  }
  const json = pad4(Buffer.from(JSON.stringify(jsonObj), "utf8"), 0x20)
  const header = Buffer.alloc(12)
  header.writeUInt32LE(0x46546c67, 0)
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8)
  const jh = Buffer.alloc(8)
  jh.writeUInt32LE(json.length, 0)
  jh.writeUInt32LE(0x4e4f534a, 4)
  const bh = Buffer.alloc(8)
  bh.writeUInt32LE(bin.length, 0)
  bh.writeUInt32LE(0x004e4942, 4)
  const glb = Buffer.concat([header, jh, json, bh, bin])

  const newWebp = Buffer.from("RIFFxxxxWEBPVP8_NEW")
  const replaced = replaceGlbImages(glb, new Map([[0, { bytes: newWebp, mimeType: "image/webp" }]]))

  assert.deepEqual(extractGlbImage(replaced, 0), { bytes: newWebp, mimeType: "image/webp" })
  assert.deepEqual(extractGlbImage(replaced, 1)?.bytes, mrBytes)
  assert.ok(!replaced.includes(oldBase))

  // Inspect repacked JSON to verify meshopt payload moved to offset 0 while fallback metadata stayed intact.
  const outJsonLen = replaced.readUInt32LE(12)
  const outJson = JSON.parse(replaced.subarray(20, 20 + outJsonLen).toString("utf8")) as typeof jsonObj
  const outBin = replaced.subarray(20 + outJsonLen + 8)
  const meshView = outJson.bufferViews[1]
  assert.equal(meshView.buffer, 1)
  assert.equal(meshView.byteOffset, 1024)
  assert.equal(meshView.byteLength, 2048)
  const ext = meshView.extensions!.EXT_meshopt_compression
  assert.equal(ext.buffer, 0)
  assert.equal(ext.byteOffset, 0)
  assert.equal(ext.byteLength, compressedMesh.length)
  assert.deepEqual(outBin.subarray(ext.byteOffset, ext.byteOffset + ext.byteLength), compressedMesh)
  assert.equal(outJson.buffers[1].byteLength, 4096)
})

test("resolveBaseFigureDir locates local repo stock figures when cwd is a nested desktop directory", async (t) => {
  const repoRoot = fileURLToPath(new URL("../../..", import.meta.url))
  const milosDir = join(repoRoot, "asset-library", "characters", "milos-hi3d")
  if (!existsSync(join(milosDir, "lod0.glb")) || !existsSync(join(milosDir, "lod1.glb"))) {
    t.skip("Local milos-hi3d GLBs not present on this machine.")
    return
  }
  const origCwd = process.cwd()
  const work = mkdtempSync(join(tmpdir(), "d20-base-resolve-"))
  try {
    process.chdir(join(repoRoot, "apps", "desktop", "src-tauri"))
    const found = await resolveBaseFigureDir(work, "milos-hi3d", async () => new Response(null, { status: 404 }))
    assert.equal(found, milosDir)
  } finally {
    process.chdir(origCwd)
    rmSync(work, { recursive: true, force: true })
  }
})

test("buildVariantFigure runs headless Blender on a real shelf figure when Blender and local asset exist", async (t) => {
  const blender = locateBlender()
  const repoRoot = fileURLToPath(new URL("../../..", import.meta.url))
  const sampleBase = join(repoRoot, "asset-library", "characters", "lyra-scholar")
  if (!blender || !existsSync(join(sampleBase, "lod0.glb")) || !existsSync(join(sampleBase, "lod1.glb"))) {
    t.skip("Blender or local lyra-scholar GLBs not present on this machine.")
    return
  }
  const origCwd = process.cwd()
  const work = mkdtempSync(join(tmpdir(), "d20-variant-live-"))
  const stages: string[] = []
  try {
    process.chdir(repoRoot)
    const { baseId, bundle } = await buildVariantFigure({
      data: work,
      scratch: work,
      hero: {
        id: "hero-test-emerald",
        name: "Sera Moss",
        race: "Human",
        gender: "female",
        archetype: "Druid",
        appearance: "Wears a deep emerald-green cloak with dark leather trim",
      },
      baseId: "lyra-scholar",
      recolor: "emerald green cloak",
      blenderPath: blender,
      progress: async (s) => {
        stages.push(s)
      },
    })
    assert.equal(baseId, "lyra-scholar")
    assert.ok(bundle.hash.length === 16)
    assert.ok(bundle.files["lod0.glb"] && bundle.files["lod0.glb"].readUInt32LE(0) === 0x46546c67)
    assert.ok(bundle.files["lod1.glb"] && bundle.files["lod1.glb"].readUInt32LE(0) === 0x46546c67)
    assert.ok(bundle.files["thumb.webp"] && bundle.files["thumb.webp"].subarray(0, 4).toString() === "RIFF")
    // Verify BaseColor bytes actually changed from the base GLB.
    const origLod0 = readFileSync(join(sampleBase, "lod0.glb"))
    assert.notDeepEqual(extractGlbImage(bundle.files["lod0.glb"], 0)?.bytes, extractGlbImage(origLod0, 0)?.bytes)
    // Verify figure.json preserves base motion & clips while tagging variantOf.
    const meta = JSON.parse(bundle.files["figure.json"]!.toString("utf8")) as {
      name: string
      motion?: { idle?: string }
      source?: { variantOf?: string }
    }
    assert.equal(meta.name, "Sera Moss")
    assert.equal(meta.motion?.idle, "Idle")
    assert.equal(meta.source?.variantOf, "lyra-scholar")
    assert.ok(stages.length >= 3)
  } finally {
    process.chdir(origCwd)
    rmSync(work, { recursive: true, force: true })
  }
})

test("withoutFaceCard hands the face part back to the body material and leaves a plain figure alone", () => {
  const plain = makeTestGlb({ meshBytes: Buffer.from("MESH"), baseColorBytes: Buffer.from("BASE"), mrBytes: Buffer.from("ROUGH") })
  assert.equal(withoutFaceCard(plain), plain)

  // The same file as the pipeline leaves it: a face part first, then the body, each with its own material.
  const jsonLen = plain.readUInt32LE(12)
  const json = JSON.parse(plain.subarray(20, 20 + jsonLen).toString("utf8")) as {
    materials: { name?: string; pbrMetallicRoughness?: { baseColorTexture?: { index: number; texCoord?: number } } }[]
    meshes?: { primitives: { material: number }[] }[]
  }
  json.materials = [
    { name: "face-card", pbrMetallicRoughness: { baseColorTexture: { index: 1, texCoord: 1 } } },
    { ...json.materials[0], name: "pbr_material" },
  ]
  json.meshes = [{ primitives: [{ material: 1 }, { material: 0 }] }]
  const raw = Buffer.from(JSON.stringify(json), "utf8")
  const chunk = Buffer.concat([raw, Buffer.alloc((4 - (raw.length % 4)) % 4, 0x20)])
  const bin = plain.subarray(20 + jsonLen)
  const head = Buffer.from(plain.subarray(0, 20))
  head.writeUInt32LE(20 + chunk.length + bin.length, 8)
  head.writeUInt32LE(chunk.length, 12)
  const carded = Buffer.concat([head, chunk, bin])
  assert.deepEqual(inspectGlbBaseColors(carded).baseColorIndices, [1, 0])

  const out = withoutFaceCard(carded)
  const outJson = JSON.parse(out.subarray(20, 20 + out.readUInt32LE(12)).toString("utf8")) as typeof json
  assert.deepEqual(
    outJson.materials.map((m) => m.name),
    ["pbr_material"]
  )
  assert.deepEqual(outJson.meshes?.[0].primitives, [{ material: 0 }, { material: 0 }])
  // Only the body's texture is left to recolour, and the images are where they were.
  assert.deepEqual(inspectGlbBaseColors(out).baseColorIndices, [0])
  assert.deepEqual(extractGlbImage(out, 0)?.bytes, Buffer.from("BASE"))
  assert.deepEqual(extractGlbImage(out, 1)?.bytes, Buffer.from("ROUGH"))
})
