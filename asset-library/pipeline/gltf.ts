// Shared glTF I/O and Meshopt packing for the asset-library pipeline.
// Every reader registers MeshoptDecoder so compressed GLBs work across pilot, armcheck, legcheck, weightcheck,
// facing, and parts. packMeshopt applies vertex reordering, quantization (14-bit UVs for 4K faces), and
// EXT_meshopt_compression in QUANTIZE mode (visually lossless, ~3-4x smaller figure GLBs).

import { execFileSync } from "node:child_process"
import { tmpdir } from "node:os"
import { join } from "node:path"
import sharp from "sharp"
import { mkdtemp, readFile, rm, stat } from "node:fs/promises"
import { type Document, NodeIO } from "@gltf-transform/core"
import { ALL_EXTENSIONS, KHRTextureBasisu } from "@gltf-transform/extensions"
import { dequantize, listTextureSlots, meshopt } from "@gltf-transform/functions"
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer"

export async function gltfIO(): Promise<NodeIO> {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready])
  return new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder })
}

// Reads a GLB and converts any quantized attributes back to float32 so UV padding, welding,
// and simplification operate in float space without double-quantizing on repeated `--lods` runs.
export async function readUnpacked(io: NodeIO, file: string): Promise<Document> {
  const doc = await io.read(file)
  const quantized = doc
    .getRoot()
    .listExtensionsUsed()
    .some((ext) => ext.extensionName === "KHR_mesh_quantization")
  if (quantized) await doc.transform(dequantize())
  return doc
}

export async function packMeshopt(doc: Document): Promise<Document> {
  await MeshoptEncoder.ready
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: "medium", quantizeTexcoord: 14 }))
  return doc
}

export async function packGlbFile(file: string, opts: { io?: NodeIO; force?: boolean } = {}): Promise<{ before: number; after: number; skipped: boolean }> {
  const io = opts.io ?? (await gltfIO())
  const before = (await stat(file)).size
  const doc = await io.read(file)
  const exts = doc.getRoot().listExtensionsUsed()
  if (!opts.force && exts.some((ext) => ext.extensionName === "EXT_meshopt_compression")) {
    return { before, after: before, skipped: true }
  }
  if (exts.some((ext) => ext.extensionName === "KHR_mesh_quantization")) {
    await doc.transform(dequantize())
  }
  await packMeshopt(doc)
  await io.write(file, doc)
  const after = (await stat(file)).size
  return { before, after, skipped: false }
}

// A separate GLB leaves the original WebP/PNG and the offline shelf untouched.
// Never run simplification or quantization twice. Keep the source's Meshopt extension.
export async function packKtx2(file: string) {
  const target = file.replace(/\.glb$/, ".ktx2.glb")
  if (target === file || file.endsWith(".ktx2.glb")) throw new Error("Expected a source GLB")
  const io = await gltfIO()
  const doc = await io.read(file)
  const dir = await mkdtemp(join(tmpdir(), "stage-basis-"))
  const png = join(dir, "in.png")
  const out = join(dir, "out.ktx2")
  try {
    for (const texture of doc.getRoot().listTextures()) {
      const slots = listTextureSlots(texture)
      const color = slots.some(s => ["baseColorTexture", "emissiveTexture", "specularColorTexture"].includes(s))
      const normal = slots.includes("normalTexture")
      const src = sharp(texture.getImage()!)
      const { width, height } = await src.metadata()
      // KHR_texture_basisu requires complete 4x4 blocks. Keep normalized UVs.
      const align = (n: number) => Math.ceil(n / 4) * 4
      await src.resize(align(width!), align(height!), { fit: "fill" }).png().toFile(png)
      // Quality over download size for this review, including bevels and facial detail.
      execFileSync(process.env.BASISU || "basisu", [
        "-ktx2", "-uastc", "-uastc_level", "2", "-ktx2_zstandard_level", "9",
        "-max_threads", "2", "-mipmap", "-mip_clamp",
        ...(normal ? ["-normal_map"] : color ? [] : ["-linear"]),
        "-file", png, "-output_file", out,
      ])
      texture.setImage(await readFile(out)).setMimeType("image/ktx2")
    }
    for (const ext of doc.getRoot().listExtensionsUsed()) if (ext.extensionName === "EXT_texture_webp") ext.dispose()
    doc.createExtension(KHRTextureBasisu).setRequired(true)
    await io.write(target, doc)
    console.log(target, (await stat(file)).size, "->", (await stat(target)).size)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
