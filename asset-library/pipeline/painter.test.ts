import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { test } from "node:test"
import { imageApiKey, locateGeminiApi, NANO_MODEL, nanoArgs, painter } from "../../lab/stage-art/gen"

function withEnv<T>(patch: Record<string, string | undefined>, fn: () => T): T {
  const saved: Record<string, string | undefined> = {}
  for (const [k, v] of Object.entries(patch)) {
    saved[k] = process.env[k]
    if (v === undefined) delete process.env[k]
    else process.env[k] = v
  }
  try {
    return fn()
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k]
      else process.env[k] = v
    }
  }
}

test("painter defaults to nano (gemini-nano-banana-3) and switches back to codex or grok", () => {
  assert.equal(NANO_MODEL, "gemini-nano-banana-3")
  withEnv({ ASSET_PAINTER: undefined }, () => {
    assert.equal(painter(), "nano")
  })
  withEnv({ ASSET_PAINTER: "codex" }, () => {
    assert.equal(painter(), "codex")
  })
  withEnv({ ASSET_PAINTER: "grok" }, () => {
    assert.equal(painter(), "grok")
  })
  withEnv({ ASSET_PAINTER: "unknown" }, () => {
    assert.throws(() => painter(), /choose nano, codex, grok/)
  })
})

test("imageApiKey isolates image billing from GOOGLE_GENERATIVE_AI_API_KEY unless fallback is allowed", () => {
  withEnv({ GEMINI_IMAGE_API_KEY: "img-key", GEMINI_API_KEY: "cli-key", GOOGLE_GENERATIVE_AI_API_KEY: "app-key" }, () => {
    assert.equal(imageApiKey(false), "img-key")
    assert.equal(imageApiKey(true), "img-key")
  })
  withEnv({ GEMINI_IMAGE_API_KEY: undefined, GEMINI_API_KEY: "cli-key", GOOGLE_GENERATIVE_AI_API_KEY: "app-key" }, () => {
    assert.equal(imageApiKey(false), "cli-key")
  })
  withEnv({ GEMINI_IMAGE_API_KEY: undefined, GEMINI_API_KEY: undefined, GOOGLE_GENERATIVE_AI_API_KEY: "app-key" }, () => {
    assert.throws(() => imageApiKey(false), /GEMINI_IMAGE_API_KEY/)
    assert.equal(imageApiKey(true), "app-key")
  })
})

test("nanoArgs builds valid gemini-api CLI flags and passes --dry-run when gemini-api is installed", () => {
  const args = nanoArgs("gemini-nano-banana-3", ["/tmp/a.jpg", "/tmp/b.png"], "3:2", "2K", "/tmp/out.png")
  assert.deepEqual(args, [
    "run",
    "--model",
    "gemini-nano-banana-3",
    "-i",
    "image:/tmp/a.jpg",
    "-i",
    "image:/tmp/b.png",
    "--response-modality",
    "image",
    "--aspect-ratio",
    "3:2",
    "--image-size",
    "2K",
    "-o",
    "/tmp/out.png",
    "-",
  ])

  let bin: string | null = null
  try {
    bin = locateGeminiApi()
  } catch {
    bin = null
  }
  if (!bin) return

  const dryArgs = [...nanoArgs("gemini-nano-banana-3", [], "3:2", "2K", "/tmp/out.png").slice(0, -1), "--dry-run", "-"]
  const res = spawnSync(bin, dryArgs, {
    input: "test prompt",
    encoding: "utf8",
    env: { ...process.env, GEMINI_API_KEY: "dummy-test-key" },
  })
  assert.equal(res.status, 0, res.stderr || res.stdout)
  assert.match(res.stdout, /"model": "gemini-nano-banana-3"/)
  assert.match(res.stdout, /"aspect_ratio": "3:2"/)
  assert.match(res.stdout, /"image_size": "2K"/)
})
