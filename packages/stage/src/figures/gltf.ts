import type * as THREE from "three"
import { NoColorSpace } from "three"
import type { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"
import type { KTX2Loader } from "three/addons/loaders/KTX2Loader.js"
import { emitStageDiagnostic, errorDetails } from "../diagnostics"
import { served } from "../served"

type MeshoptDecoderLike = NonNullable<Parameters<GLTFLoader["setMeshoptDecoder"]>[0]>

type MeshoptModule = {
  supported: boolean
  ready?: Promise<void>
  decodeVertexBuffer?: MeshoptDecoderLike["decodeVertexBuffer"]
  decodeIndexBuffer?: MeshoptDecoderLike["decodeIndexBuffer"]
  decodeIndexSequence?: MeshoptDecoderLike["decodeIndexSequence"]
  decodeGltfBuffer?: MeshoptDecoderLike["decodeGltfBuffer"]
  decodeGltfBufferAsync?: MeshoptDecoderLike["decodeGltfBufferAsync"]
  useWorkers?: MeshoptDecoderLike["useWorkers"]
}

type MeshoptState = { ok: true; decoder: MeshoptModule } | { ok: false; error: MeshoptUnavailableError }

type Ktx2WorkerPool = {
  workerCreator: (() => Worker) | null
  setWorkerCreator: (fn: () => Worker) => void
  postMessage: (msg: unknown, transfer?: Transferable[]) => Promise<MessageEvent>
}

type Ktx2Entry = {
  loader: KTX2Loader
  waiters: Set<(err: Error) => void>
  broken: Error | null
  patched: boolean
  // How many textures the workers have given back.
  answered: number
}

const transcoders = new WeakMap<THREE.WebGLRenderer, Ktx2Entry>()
let meshoptState: Promise<MeshoptState> | null = null
let ktx2Disabled = false
let ktx2DisableReason: string | null = null
// How long the workers may give nothing back before they count as stuck.
const KTX2_TRANSCODE_TIMEOUT_MS = 5000
const KTX2_CHECK_MS = 250

const GPU_TEXTURE_EXTENSIONS = [
  "WEBGL_compressed_texture_astc",
  "EXT_texture_compression_bptc",
  "WEBGL_compressed_texture_etc",
  "WEBGL_compressed_texture_s3tc",
] as const

export class MeshoptUnavailableError extends Error {
  override readonly name = "MeshoptUnavailableError"
  constructor(message: string, options?: ErrorOptions) {
    super(message, options)
  }
}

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

export const isKtx2Disabled = () => ktx2Disabled

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

function unavailableMeshoptDecoder(error: MeshoptUnavailableError): MeshoptDecoderLike {
  const failSync = (): never => {
    throw error
  }
  return {
    supported: true,
    ready: Promise.resolve(),
    useWorkers: () => {},
    decodeVertexBuffer: failSync,
    decodeIndexBuffer: failSync,
    decodeIndexSequence: failSync,
    decodeGltfBuffer: failSync,
    decodeGltfBufferAsync: () => Promise.reject(error),
  }
}

// Minimal valid empty WebAssembly module (magic + version 1) used to probe WASM compilation
// safely inside try/catch before importing MeshoptDecoder, whose module top-level IIFE calls
// WebAssembly.instantiate() immediately and can otherwise emit an unhandled rejection under CSP.
const MINIMAL_WASM = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00])

async function ensureMeshopt(
  loadModule: () => Promise<{ MeshoptDecoder: MeshoptModule }> = () =>
    import("three/addons/libs/meshopt_decoder.module.js") as Promise<{ MeshoptDecoder: MeshoptModule }>
): Promise<MeshoptState> {
  if (typeof WebAssembly !== "object" || typeof WebAssembly.compile !== "function") {
    const error = new MeshoptUnavailableError("WebAssembly is unavailable in this environment.")
    emitStageDiagnostic({
      category: "wasm_init",
      code: "WASM_UNAVAILABLE",
      severity: "error",
      source: "stage.gltf.meshopt",
      message: error.message,
      recoverable: true,
    })
    return { ok: false, error }
  }
  try {
    await WebAssembly.compile(MINIMAL_WASM)
  } catch (err) {
    const details = errorDetails(err)
    const error = new MeshoptUnavailableError(`WebAssembly compilation is unavailable: ${errorText(err)}`, { cause: err })
    emitStageDiagnostic({
      category: "wasm_init",
      code: /csp|content security policy|unsafe-eval/i.test(details.message) ? "WASM_CSP_BLOCKED" : "WASM_COMPILE_FAILED",
      severity: "error",
      source: "stage.gltf.meshopt",
      message: error.message,
      stack: details.stack,
      recoverable: true,
    })
    return { ok: false, error }
  }
  try {
    const { MeshoptDecoder } = await loadModule()
    if (!MeshoptDecoder?.supported || !MeshoptDecoder.ready) {
      const error = new MeshoptUnavailableError("WebAssembly mesh decoder is not supported in this environment.")
      emitStageDiagnostic({
        category: "meshopt_decode",
        code: "MESHOPT_UNSUPPORTED",
        severity: "error",
        source: "stage.gltf.meshopt",
        message: error.message,
        recoverable: true,
      })
      return { ok: false, error }
    }
    await MeshoptDecoder.ready
    return { ok: true, decoder: MeshoptDecoder }
  } catch (err) {
    const details = errorDetails(err)
    const error = new MeshoptUnavailableError(`WebAssembly mesh decoder failed to initialize: ${errorText(err)}`, { cause: err })
    emitStageDiagnostic({
      category: /wasm|webassembly/i.test(details.message) ? "wasm_init" : "meshopt_decode",
      code: "MESHOPT_WASM_INIT_FAILED",
      severity: "error",
      source: "stage.gltf.meshopt",
      message: error.message,
      stack: details.stack,
      recoverable: true,
    })
    return { ok: false, error }
  }
}

function getMeshopt(): Promise<MeshoptState> {
  meshoptState ??= ensureMeshopt()
  return meshoptState
}

/**
 * Checks whether a Content-Security-Policy string allows Three.js's stock Basis Universal
 * KTX2 transcoder worker (`basis_transcoder.js` uses Emscripten Embind `new Function()` and
 * `KTX2Loader` spawns a `blob:` Web Worker). When any CSP `<meta>` tag omits `'unsafe-eval'`
 * or `blob:` workers (as packaged Tauri builds do by design), KTX2 transcoding must be skipped
 * rather than crashing inside the worker and hanging indefinitely.
 */
export function cspAllowsKtx2(cspPolicies?: readonly string[]): boolean {
  const policies =
    cspPolicies ??
    (typeof document !== "undefined"
      ? Array.from(document.querySelectorAll('meta[http-equiv="Content-Security-Policy" i]'))
          .map((m) => m.getAttribute("content") ?? "")
          .filter(Boolean)
      : [])
  for (const raw of policies) {
    const directives = new Map<string, string[]>()
    for (const part of raw.split(";")) {
      const tokens = part.trim().split(/\s+/).filter(Boolean)
      if (!tokens.length) continue
      const name = tokens[0].toLowerCase()
      if (!directives.has(name)) directives.set(name, tokens.slice(1).map((t) => t.toLowerCase()))
    }
    const scriptSrc = directives.get("script-src") ?? directives.get("default-src")
    if (scriptSrc && !scriptSrc.includes("'unsafe-eval'")) return false
    const workerSrc = directives.get("worker-src") ?? directives.get("child-src") ?? directives.get("script-src") ?? directives.get("default-src")
    if (workerSrc && !workerSrc.includes("blob:")) return false
  }
  return true
}

export function canUseKtx2(renderer: Pick<THREE.WebGLRenderer, "extensions"> | undefined, cspPolicies?: readonly string[]): boolean {
  if (!renderer || ktx2Disabled) return false
  if (typeof WebAssembly !== "object" || typeof Worker !== "function" || typeof Blob !== "function" || typeof URL?.createObjectURL !== "function") {
    return false
  }
  if (!cspAllowsKtx2(cspPolicies)) return false
  return GPU_TEXTURE_EXTENSIONS.some((name) => renderer.extensions.has(name))
}

function failKtx2(renderer: THREE.WebGLRenderer, err: Error) {
  ktx2Disabled = true
  ktx2DisableReason = err.message
  const details = errorDetails(err)
  const isWasm = /wasm|webassembly|csp|unsafe-eval|mime/i.test(details.message)
  emitStageDiagnostic({
    category: isWasm ? "wasm_init" : "ktx2_decode",
    code: isWasm ? "KTX2_WASM_INIT_FAILED" : /timed out/i.test(details.message) ? "KTX2_TIMEOUT" : "KTX2_WORKER_FAILED",
    severity: "warning",
    source: "stage.gltf.ktx2",
    message: details.message,
    stack: details.stack,
    recoverable: true,
  })
  const entry = transcoders.get(renderer)
  if (entry) {
    entry.broken = err
    const waiters = [...entry.waiters]
    entry.waiters.clear()
    for (const reject of waiters) reject(err)
  }
  releaseTranscoder(renderer)
}

function wrapKtx2Init(renderer: THREE.WebGLRenderer, entry: Ktx2Entry) {
  const ktx = entry.loader as KTX2Loader & { workerPool?: Ktx2WorkerPool; init: () => Promise<void>; transcoderPending?: Promise<void> | null }
  const rawInit = ktx.init.bind(ktx)
  ktx.init = () => {
    if (entry.broken) return Promise.reject(entry.broken)
    return rawInit()
      .then(() => {
        if (entry.patched) return
        entry.patched = true
        const pool = ktx.workerPool
        const baseCreator = pool?.workerCreator
        if (!pool || !baseCreator) return
        const basePostMessage = pool.postMessage.bind(pool)
        pool.postMessage = (msg, transfer) => {
          if (entry.broken) return Promise.reject(entry.broken)
          let done = false
          let timer: ReturnType<typeof setTimeout> | null = null
          let rejectPending: ((err: Error) => void) | null = null
          const onCspViolation = (ev: Event) => {
            const directive = "effectiveDirective" in ev ? String((ev as SecurityPolicyViolationEvent).effectiveDirective) : ""
            if (directive.startsWith("script-src") || directive.startsWith("worker-src")) {
              failKtx2(renderer, new Error(`KTX2 transcoder blocked by Content Security Policy (${directive})`))
            }
          }
          if (typeof globalThis.addEventListener === "function") {
            globalThis.addEventListener("securitypolicyviolation", onCspViolation)
          }
          const guard = new Promise<never>((_, reject) => {
            rejectPending = reject
            entry.waiters.add(reject)
            // Counted in short steps, so a window that froze while a scene was built is not taken for a stuck worker,
            // and from the last texture given back, since most of the wait is in the queue for two workers.
            let waited = 0
            let answered = entry.answered
            const check = () => {
              waited = entry.answered === answered ? waited + KTX2_CHECK_MS : 0
              answered = entry.answered
              if (waited < KTX2_TRANSCODE_TIMEOUT_MS) {
                timer = setTimeout(check, KTX2_CHECK_MS)
                return
              }
              const err = new Error(`KTX2 transcoder timed out after ${KTX2_TRANSCODE_TIMEOUT_MS}ms`)
              failKtx2(renderer, err)
              reject(err)
            }
            timer = setTimeout(check, KTX2_CHECK_MS)
          })
          return Promise.race([
            basePostMessage(msg, transfer).then(
              (reply) => {
                entry.answered++
                return reply
              },
              (err) => {
                if (done) return undefined as never
                throw err
              }
            ),
            guard,
          ]).finally(() => {
            done = true
            if (timer !== null) clearTimeout(timer)
            if (rejectPending) entry.waiters.delete(rejectPending)
            if (typeof globalThis.removeEventListener === "function") {
              globalThis.removeEventListener("securitypolicyviolation", onCspViolation)
            }
          })
        }
        pool.setWorkerCreator(() => {
          let worker: Worker
          try {
            worker = baseCreator()
          } catch (err) {
            const failure = err instanceof Error ? err : new Error(String(err))
            failKtx2(renderer, failure)
            throw failure
          }
          const onWorkerFailure = (ev: Event) => {
            const msg = "message" in ev && typeof (ev as ErrorEvent).message === "string" && (ev as ErrorEvent).message
              ? (ev as ErrorEvent).message
              : "KTX2 transcoder worker failed"
            failKtx2(renderer, new Error(msg))
          }
          worker.addEventListener("error", onWorkerFailure)
          worker.addEventListener("messageerror", onWorkerFailure)
          return worker
        })
      })
      .catch((err: unknown) => {
        const failure = err instanceof Error ? err : new Error(String(err))
        // Allow retry or disable cleanly instead of keeping a permanently rejected transcoderPending.
        ktx.transcoderPending = null
        failKtx2(renderer, failure)
        throw failure
      })
  }
}

export function releaseTranscoder(renderer: THREE.WebGLRenderer) {
  const entry = transcoders.get(renderer)
  if (!entry) return
  transcoders.delete(renderer)
  const waiters = [...entry.waiters]
  entry.waiters.clear()
  for (const reject of waiters) reject(entry.broken ?? new Error("KTX2 transcoder released"))
  entry.loader.dispose()
}

export async function gltfLoader(renderer?: THREE.WebGLRenderer): Promise<GLTFLoader> {
  const [{ GLTFLoader }, meshopt] = await Promise.all([
    import("three/addons/loaders/GLTFLoader.js"),
    getMeshopt(),
  ])
  const loader = new GLTFLoader().setMeshoptDecoder(
    meshopt.ok ? (meshopt.decoder as MeshoptDecoderLike) : unavailableMeshoptDecoder(meshopt.error)
  )
  if (renderer && canUseKtx2(renderer)) {
    const { KTX2Loader } = await import("three/addons/loaders/KTX2Loader.js")
    let entry = transcoders.get(renderer)
    if (!entry) {
      const ktx = new KTX2Loader().setTranscoderPath(served("/stage/basis/")).setWorkerLimit(2).detectSupport(renderer)
      entry = { loader: ktx, waiters: new Set(), broken: null, patched: false, answered: 0 }
      wrapKtx2Init(renderer, entry)
      transcoders.set(renderer, entry)
    }
    loader.setKTX2Loader(entry.loader)
  }
  return loader
}

function disposeGltfScene(scene: THREE.Object3D, textures?: Array<THREE.Texture | null>) {
  if (textures) {
    for (const t of textures) t?.dispose()
  }
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    mesh.geometry.dispose()
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      for (const v of Object.values(m)) {
        if (v && typeof v === "object" && "isTexture" in v) (v as THREE.Texture).dispose()
      }
      m.dispose()
    }
  })
}

function isLikelyMissingSibling(err: unknown): boolean {
  const msg = errorText(err)
  return /\b404\b|Not Found/i.test(msg)
}

async function loadPlainGlb(loader: GLTFLoader, url: string) {
  try {
    return await loader.loadAsync(url)
  } catch (error) {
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
  }
}

export async function loadModel(url: string, renderer?: THREE.WebGLRenderer) {
  const key = url.match(/\/asset-library\/(.+)\.glb$/)?.[1]
  const useBasis = Boolean(renderer && key && hasPackedModel(key) && canUseKtx2(renderer))
  const loader = await gltfLoader(useBasis ? renderer : undefined)
  let model
  if (useBasis && renderer) {
    try {
      model = await loadPacked(loader, url, renderer)
    } catch (err) {
      if (!isLikelyMissingSibling(err)) {
        console.warn(`[stage] KTX2 model failed for ${url}, falling back to standard GLB:`, errorText(err))
        const details = errorDetails(err)
        emitStageDiagnostic({
          category: /wasm|webassembly|csp|unsafe-eval|mime/i.test(details.message) ? "wasm_init" : "ktx2_decode",
          code: details.message.includes("Incomplete KTX2") ? "KTX2_INCOMPLETE_TEXTURES" : "KTX2_TRANSCODE_FAILED",
          severity: "warning",
          source: "stage.gltf.ktx2",
          message: details.message,
          assetPath: url.replace(/\.glb$/, ".ktx2.glb"),
          stack: details.stack,
          recoverable: true,
          context: { fallbackToPlainGlb: true, assetKey: key ?? "" },
        })
      }
      const fallbackLoader = await gltfLoader()
      model = await loadPlainGlb(fallbackLoader, url)
    }
  } else {
    model = await loadPlainGlb(loader, url)
  }
  if (renderer) {
    const level = Math.min(4, renderer.capabilities.getMaxAnisotropy())
    model.scene.traverse((obj) => {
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

// GLTFLoader resolves a failed image as null, and KTX2Loader's BasisWorker can wedge
// indefinitely if WASM or Embind fails inside the worker. Guard with worker-error rejection
// and a bounded timeout so any transcoder failure falls back promptly to the standard GLB.
async function loadPacked(loader: GLTFLoader, url: string, renderer: THREE.WebGLRenderer) {
  const entry = transcoders.get(renderer)
  let settled = false
  let rejectGuard: ((err: Error) => void) | null = null

  const work = loader
    .loadAsync(url.replace(/\.glb$/, ".ktx2.glb"))
    .then(async (model) => {
      const maps = (await model.parser.getDependencies("texture")) as Array<THREE.Texture | null>
      if (settled) {
        disposeGltfScene(model.scene, maps)
        throw new Error(`Late KTX2 load discarded for ${url}`)
      }
      if (maps.some((t) => !t)) {
        disposeGltfScene(model.scene, maps)
        throw new Error(`Incomplete KTX2 textures for ${url}`)
      }
      return model
    })
    .catch((err) => {
      if (settled) return undefined as never
      throw err
    })

  const guard = new Promise<never>((_, reject) => {
    rejectGuard = reject
    if (entry) {
      if (entry.broken) {
        reject(entry.broken)
        return
      }
      entry.waiters.add(reject)
    }
  })

  try {
    return await Promise.race([work, guard])
  } finally {
    settled = true
    if (entry && rejectGuard) entry.waiters.delete(rejectGuard)
  }
}

export function resetGltfLoadersForTest() {
  meshoptState = null
  ktx2Disabled = false
  ktx2DisableReason = null
}

export const getKtx2DisableReason = () => ktx2DisableReason

// Exported for unit testing Meshopt initialization fallbacks without touching global Three state.
export const _internal = { ensureMeshopt, unavailableMeshoptDecoder }
