import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import {
  describeStageError,
  isStageErrorBlocking,
  shouldShowDialoguePlate,
  shouldShowStoryBackdrop,
} from "./stage-error"

function parseCsp(csp: string): Map<string, string[]> {
  const map = new Map<string, string[]>()
  for (const part of csp.split(";")) {
    const tokens = part.trim().split(/\s+/).filter(Boolean)
    if (tokens.length) map.set(tokens[0].toLowerCase(), tokens.slice(1))
  }
  return map
}

test("tauri.conf.json CSP permits WebAssembly and blob workers while excluding unsafe-eval", () => {
  const conf = JSON.parse(readFileSync(new URL("../src-tauri/tauri.conf.json", import.meta.url), "utf8")) as {
    app: { security: { csp: string } }
  }
  const directives = parseCsp(conf.app.security.csp)

  const scriptSrc = directives.get("script-src") ?? []
  assert.ok(scriptSrc.includes("'self'"), "script-src must include 'self'")
  assert.ok(scriptSrc.includes("'wasm-unsafe-eval'"), "script-src must include 'wasm-unsafe-eval' for MeshoptDecoder WASM")
  assert.ok(!scriptSrc.includes("'unsafe-eval'"), "script-src must not weaken CSP with 'unsafe-eval'")
  assert.ok(!scriptSrc.includes("'unsafe-inline'"), "script-src must not weaken CSP with 'unsafe-inline'")

  const workerSrc = directives.get("worker-src") ?? []
  assert.ok(workerSrc.includes("'self'"), "worker-src must include 'self'")
  assert.ok(workerSrc.includes("blob:"), "worker-src must include blob:")

  const connectSrc = directives.get("connect-src") ?? []
  assert.ok(connectSrc.includes("http://127.0.0.1:*"), "connect-src must keep local asset server access")
})

test("vite.config.mjs maps wasm and js stage asset MIME types", () => {
  const viteConfig = readFileSync(new URL("../vite.config.mjs", import.meta.url), "utf8")
  assert.match(viteConfig, /"\.wasm":\s*"application\/wasm"/)
  assert.match(viteConfig, /"\.js":\s*"text\/javascript; charset=utf-8"/)
  assert.match(viteConfig, /"\.ktx2":\s*"image\/ktx2"/)
})

test("describeStageError classifies WebAssembly, WebGL, asset, and unknown failures cleanly", () => {
  const wasmChrome = describeStageError(
    `WebAssembly.instantiate(): Compiling or instantiating WebAssembly module violates Content Security Policy "script-src 'self'".`
  )
  assert.equal(wasmChrome.kind, "wasm")
  assert.match(wasmChrome.body, /adventure state is safe/i)
  assert.match(wasmChrome.body, /Story View/i)

  const wasmWebkit = describeStageError(
    `CompileError: Refused to create a WebAssembly object because 'wasm-unsafe-eval' is not allowed`
  )
  assert.equal(wasmWebkit.kind, "wasm")

  const meshopt = describeStageError("MeshoptUnavailableError: WebAssembly mesh decoder failed to initialize")
  assert.equal(meshopt.kind, "wasm")

  const webgl = describeStageError("WebGL graphics context lost.")
  assert.equal(webgl.kind, "webgl")
  assert.equal(webgl.title, "3D graphics paused")

  const asset = describeStageError('fetch for "http://127.0.0.1:51234/stage/trees/trees.json" responded with 404: Not Found')
  assert.equal(asset.kind, "asset")

  const longErr = describeStageError(`Unexpected failure:\n${"x".repeat(300)}`)
  assert.equal(longErr.kind, "unknown")
  assert.ok(longErr.detail.length <= 180)
  assert.ok(!longErr.detail.includes("\n"))
})

test("stage error blocks unintended story advancement until player enters Story View", () => {
  // Active play with a 3D stage failure blocks auto-advance and auto-continue.
  assert.equal(
    isStageErrorBlocking({ hasSave: true, overlay: false, stageError: "WebAssembly error", storyFallback: false }),
    true
  )
  // Switching to Story View unblocks playback while preserving save state.
  assert.equal(
    isStageErrorBlocking({ hasSave: true, overlay: false, stageError: "WebAssembly error", storyFallback: true }),
    false
  )
  // No block when on home/setup overlay or when no stage error is active.
  assert.equal(
    isStageErrorBlocking({ hasSave: true, overlay: true, stageError: "WebAssembly error", storyFallback: false }),
    false
  )
  assert.equal(
    isStageErrorBlocking({ hasSave: false, overlay: false, stageError: "WebAssembly error", storyFallback: false }),
    false
  )
  assert.equal(
    isStageErrorBlocking({ hasSave: true, overlay: false, stageError: null, storyFallback: false }),
    false
  )
})

test("illustrated backdrop and 2D dialogue plate activate when 3D stage fails or Story View fallback is chosen", () => {
  // Normal 3D play: no StoryArt backdrop, dialogue uses 3D bubbles.
  assert.equal(shouldShowStoryBackdrop({ hasScene: true, hasSave: true, stageError: null, storyFallback: false }), false)
  assert.equal(shouldShowDialoguePlate({ hasScene: true, hasStage: true, stageError: null, storyFallback: false }), false)

  // Stage error on a 3D scene: StoryArt replaces black void, Plate shows spoken lines.
  assert.equal(shouldShowStoryBackdrop({ hasScene: true, hasSave: true, stageError: "WebGL failed", storyFallback: false }), true)
  assert.equal(shouldShowDialoguePlate({ hasScene: true, hasStage: false, stageError: "WebGL failed", storyFallback: false }), true)

  // Story View fallback: StoryArt and Plate stay active cleanly.
  assert.equal(shouldShowStoryBackdrop({ hasScene: true, hasSave: true, stageError: null, storyFallback: true }), true)
  assert.equal(shouldShowDialoguePlate({ hasScene: true, hasStage: false, stageError: null, storyFallback: true }), true)
})
