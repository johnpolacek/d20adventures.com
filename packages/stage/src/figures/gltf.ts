import type * as THREE from "three"
import { NoColorSpace } from "three"
import type { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import type { KTX2Loader } from "three/addons/loaders/KTX2Loader.js"
import { emitStageDiagnostic, errorDetails } from "../diagnostics"
import { served } from "../served"

const transcoders = new WeakMap<THREE.WebGLRenderer, KTX2Loader>()

// Only request published siblings. No speculative requests for other
// characters, custom shelves, or ordinary WebP and PNG props.
const packed = new Set([
  "characters/thalbern-hand-sculpt/lod0",
  "characters/thalbern-hand-sculpt/lod1",
  "characters/thalbern-scabbard/lod0",
  "characters/thalbern-scabbard/lod1",
  "characters/thalbern-skintokens/lod0",
  "characters/thalbern-skintokens/lod1",
  "characters/garlan-hi3d/lod1",
  "characters/branka-hi3d/lod1",
  "characters/lyra-hi3d/lod1",
  "characters/milos-hi3d/lod1",
  "characters/poppen-hi3d-bright/lod1",
  "props/strongbox/lod0",
  "props/barrel/lod0",
  "props/barrel/lod1",
])

export const hasPackedModel = (key: string) => packed.has(key)

export function releaseTranscoder(renderer: THREE.WebGLRenderer) {
  transcoders.get(renderer)?.dispose()
  transcoders.delete(renderer)
}

export async function gltfLoader(renderer?: THREE.WebGLRenderer): Promise<GLTFLoader> {
  const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([
    import("three/addons/loaders/GLTFLoader.js"),
    import("three/addons/libs/meshopt_decoder.module.js"),
  ])
  try {
    await MeshoptDecoder.ready
  } catch (error) {
    const details = errorDetails(error)
    const isWasm = /wasm|webassembly|csp|unsafe-eval/i.test(details.message)
    emitStageDiagnostic({
      category: isWasm ? "wasm_init" : "meshopt_decode",
      code: isWasm ? "MESHOPT_WASM_INIT_FAILED" : "MESHOPT_INIT_FAILED",
      severity: "error",
      source: "stage.gltf.meshopt",
      message: details.message,
      stack: details.stack,
      recoverable: false,
      context: { hasWebAssembly: typeof WebAssembly !== "undefined" },
    })
    throw error
  }
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  if (renderer) {
    const { KTX2Loader } = await import("three/addons/loaders/KTX2Loader.js")
    let ktx = transcoders.get(renderer)
    if (!ktx) {
      ktx = new KTX2Loader().setTranscoderPath(served("/stage/basis/")).setWorkerLimit(2).detectSupport(renderer)
      transcoders.set(renderer, ktx)
    }
    loader.setKTX2Loader(ktx)
  }
  return loader
}

export async function loadModel(url: string, renderer?: THREE.WebGLRenderer) {
  const key = url.match(/\/asset-library\/(.+)\.glb$/)?.[1]
  const useBasis = renderer && key && hasPackedModel(key) && ["WEBGL_compressed_texture_astc", "EXT_texture_compression_bptc",
    "WEBGL_compressed_texture_etc", "WEBGL_compressed_texture_s3tc"].some(name => renderer.extensions.has(name))
  const loader = await gltfLoader(useBasis ? renderer : undefined)
  const model = useBasis
    ? await loadPacked(loader, url).catch((error) => {
        const details = errorDetails(error)
        const isWasm = /wasm|webassembly|csp|unsafe-eval|mime/i.test(details.message)
        emitStageDiagnostic({
          category: isWasm ? "wasm_init" : "ktx2_decode",
          code: isWasm
            ? "KTX2_WASM_INIT_FAILED"
            : details.message.includes("Incomplete KTX2")
              ? "KTX2_INCOMPLETE_TEXTURES"
              : "KTX2_TRANSCODE_FAILED",
          severity: isWasm ? "error" : "warning",
          source: "stage.gltf.ktx2",
          message: details.message,
          assetPath: url.replace(/\.glb$/, ".ktx2.glb"),
          stack: details.stack,
          recoverable: true,
          context: { fallbackToPlainGlb: true, assetKey: key ?? "" },
        })
        return loader.loadAsync(url)
      })
    : await loader.loadAsync(url).catch((error) => {
        const details = errorDetails(error)
        const isMeshopt = /meshopt/i.test(details.message)
        const isWasm = /wasm|webassembly/i.test(details.message)
        emitStageDiagnostic({
          category: isWasm ? "wasm_init" : isMeshopt ? "meshopt_decode" : "missing_asset",
          code: isWasm ? "WASM_INIT_FAILED" : isMeshopt ? "MESHOPT_DECODE_FAILED" : "MISSING_MODEL",
          severity: isWasm || isMeshopt ? "error" : "warning",
          source: "stage.gltf.load",
          message: details.message,
          assetPath: url,
          stack: details.stack,
          recoverable: true,
        })
        throw error
      })
  if (renderer) {
    const level = Math.min(4, renderer.capabilities.getMaxAnisotropy())
    model.scene.traverse(obj => {
      const mesh = obj as THREE.Mesh
      if (!mesh.isMesh) return
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        const m = material as THREE.MeshStandardMaterial
        // KTX2 records a linear transfer function even for non-color channels.
        for (const t of [m.normalMap, m.roughnessMap, m.metalnessMap, m.aoMap]) {
          if (t) t.colorSpace = NoColorSpace
        }
        for (const t of [m.map, m.emissiveMap, m.normalMap, m.roughnessMap, m.metalnessMap, m.aoMap]) {
          if (t) t.anisotropy = level
        }
      }
    })
  }
  return model
}

// GLTFLoader resolves a failed image as null. Missing WASM or a rejected
// transcode must fall back to the original instead of showing an unpainted mesh.
async function loadPacked(loader: GLTFLoader, url: string) {
  const model = await loader.loadAsync(url.replace(/\.glb$/, ".ktx2.glb"))
  const maps = await model.parser.getDependencies("texture")
  if (maps.some(t => !t)) {
    for (const t of maps) t?.dispose()
    model.scene.traverse(o => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.geometry.dispose()
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) m.dispose()
    })
    throw new Error(`Incomplete KTX2 textures for ${url}`)
  }
  return model
}
