import type { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"

let loaderMod: Promise<typeof import("three/addons/loaders/GLTFLoader.js")> | null = null
let decoderMod: Promise<typeof import("three/addons/libs/meshopt_decoder.module.js")> | null = null

// Shared GLTFLoader configured with Three's inline WASM MeshoptDecoder so every stage, library,
// and studio viewer decodes EXT_meshopt_compression GLBs transparently.
export async function gltfLoader(): Promise<GLTFLoader> {
  const [{ GLTFLoader: Loader }, { MeshoptDecoder }] = await Promise.all([
    (loaderMod ??= import("three/addons/loaders/GLTFLoader.js")),
    (decoderMod ??= import("three/addons/libs/meshopt_decoder.module.js")),
  ])
  await MeshoptDecoder.ready
  return new Loader().setMeshoptDecoder(MeshoptDecoder)
}
