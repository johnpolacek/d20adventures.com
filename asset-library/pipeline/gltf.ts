// Shared glTF I/O and Meshopt packing for the asset-library pipeline.
// Every reader registers MeshoptDecoder so compressed GLBs work across pilot, armcheck, legcheck, weightcheck,
// facing, and parts. packMeshopt applies vertex reordering, quantization (14-bit UVs for 4K faces), and
// EXT_meshopt_compression in QUANTIZE mode (visually lossless, ~3-4x smaller figure GLBs).

import { type Document, NodeIO } from "@gltf-transform/core"
import { ALL_EXTENSIONS } from "@gltf-transform/extensions"
import { dequantize, meshopt } from "@gltf-transform/functions"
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
