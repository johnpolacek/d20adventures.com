import assert from "node:assert/strict"
import test from "node:test"
import {
  _internal,
  canUseKtx2,
  cspAllowsKtx2,
  MeshoptUnavailableError,
  resetGltfLoadersForTest,
} from "./gltf"

function fakeRenderer(exts: string[]) {
  const set = new Set(exts)
  return {
    extensions: {
      has: (name: string) => set.has(name),
    },
  } as unknown as Parameters<typeof canUseKtx2>[0]
}

test("cspAllowsKtx2 rejects strict packaged CSPs that omit unsafe-eval or blob workers", () => {
  // Packaged Tauri CSP: allows WASM via 'wasm-unsafe-eval' and blob workers, but rightly omits 'unsafe-eval'.
  // Three.js's stock basis_transcoder.js uses Emscripten Embind new Function(), so it must not run under this CSP.
  const tauriCsp =
    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src ipc: http://ipc.localhost 'self' blob: http://127.0.0.1:*"
  assert.equal(cspAllowsKtx2([tauriCsp]), false)

  // Allowing 'unsafe-eval' without blob: worker-src still blocks KTX2Loader's Blob Web Worker.
  assert.equal(cspAllowsKtx2(["default-src 'self'; script-src 'self' 'unsafe-eval'"]), false)
  assert.equal(cspAllowsKtx2(["default-src 'self'; script-src 'self' 'unsafe-eval'; worker-src 'self'"]), false)

  // Both 'unsafe-eval' and blob: workers permit stock basis_transcoder.js.
  assert.equal(
    cspAllowsKtx2(["default-src 'self'; script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval'; worker-src 'self' blob:"]),
    true
  )

  // Website-style frame/base/object CSP imposes no script-src or worker-src restriction.
  assert.equal(cspAllowsKtx2(["frame-ancestors 'self'; base-uri 'self'; object-src 'none'"]), true)
  assert.equal(cspAllowsKtx2([]), true)

  // Multiple policies intersect: a single strict policy disables KTX2.
  assert.equal(
    cspAllowsKtx2([
      "frame-ancestors 'self'",
      "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:",
    ]),
    false
  )
})

test("canUseKtx2 requires GPU compressed texture support and a compatible CSP", () => {
  resetGltfLoadersForTest()
  const origWorker = globalThis.Worker
  const origCreateObjectURL = URL.createObjectURL
  try {
    // Stub browser Worker/URL globals for Node test environment.
    Object.defineProperty(globalThis, "Worker", { value: function Worker() {}, configurable: true })
    URL.createObjectURL = () => "blob:test"

    const withBptc = fakeRenderer(["EXT_texture_compression_bptc"])
    const withoutExt = fakeRenderer([])

    assert.equal(canUseKtx2(withoutExt, []), false)
    assert.equal(canUseKtx2(withBptc, []), true)
    assert.equal(
      canUseKtx2(withBptc, ["default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:"]),
      false
    )
  } finally {
    Object.defineProperty(globalThis, "Worker", { value: origWorker, configurable: true })
    URL.createObjectURL = origCreateObjectURL
    resetGltfLoadersForTest()
  }
})

test("ensureMeshopt succeeds against Three's bundled MeshoptDecoder in Node", async () => {
  const result = await _internal.ensureMeshopt()
  assert.equal(result.ok, true)
  if (result.ok) {
    assert.equal(result.decoder.supported, true)
  }
})

test("ensureMeshopt captures CSP CompileError or unsupported WebAssembly without throwing unhandled rejections", async () => {
  const cspErr = new WebAssembly.CompileError(
    `WebAssembly.instantiate(): Compiling or instantiating WebAssembly module violates Content Security Policy "script-src 'self'".`
  )
  const failed = await _internal.ensureMeshopt(async () => ({
    MeshoptDecoder: {
      supported: true,
      ready: Promise.reject(cspErr),
    },
  }))
  assert.equal(failed.ok, false)
  if (!failed.ok) {
    assert.ok(failed.error instanceof MeshoptUnavailableError)
    assert.match(failed.error.message, /WebAssembly mesh decoder failed to initialize/)
    assert.equal(failed.error.cause, cspErr)

    const shim = _internal.unavailableMeshoptDecoder(failed.error)
    assert.equal(shim.supported, true)
    await assert.rejects(
      () => shim.decodeGltfBufferAsync(1, 4, new Uint8Array(4), "ATTRIBUTES"),
      (err: unknown) => err === failed.error
    )
  }

  const unsupported = await _internal.ensureMeshopt(async () => ({
    MeshoptDecoder: { supported: false },
  }))
  assert.equal(unsupported.ok, false)
  if (!unsupported.ok) {
    assert.ok(unsupported.error instanceof MeshoptUnavailableError)
    assert.match(unsupported.error.message, /not supported/)
  }
})
