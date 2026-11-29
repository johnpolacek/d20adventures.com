import assert from "node:assert/strict"
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { locateBlender } from "./capabilities"
import { buildVariantFigure } from "./figure-variant"
import { extractGlbImage, inspectGlbBaseColors, replaceGlbImages } from "./glb-texture"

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

test("buildVariantFigure runs headless Blender on a real shelf figure when Blender and local asset exist", async (t) => {
  const blender = locateBlender()
  const repoRoot = fileURLToPath(new URL("../../..", import.meta.url))
  const sampleBase = join(repoRoot, "asset-library", "characters", "lyra-hi3d")
  if (!blender || !existsSync(join(sampleBase, "lod0.glb")) || !existsSync(join(sampleBase, "lod1.glb"))) {
    t.skip("Blender or local lyra-hi3d GLBs not present on this machine.")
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
      baseId: "lyra-hi3d",
      recolor: "emerald green cloak",
      blenderPath: blender,
      progress: async (s) => {
        stages.push(s)
      },
    })
    assert.equal(baseId, "lyra-hi3d")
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
    assert.equal(meta.source?.variantOf, "lyra-hi3d")
    assert.ok(stages.length >= 3)
  } finally {
    process.chdir(origCwd)
    rmSync(work, { recursive: true, force: true })
  }
})
