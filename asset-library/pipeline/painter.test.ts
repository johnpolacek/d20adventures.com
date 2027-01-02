import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { imageApiKey, locateGeminiApi, NANO_MODEL, nanoArgs, painter, parseNanoOutput } from "../../lab/stage-art/gen"
import { analyzeArgs } from "../../scripts/content-video"
import { geminiImageArgs } from "../../scripts/gemini-image"
import { paintedBy, shapeOf } from "../../scripts/render-image"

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

test("painter defaults to codex and switches to nano (gemini-nano-banana-3) or grok", () => {
  assert.equal(NANO_MODEL, "gemini-nano-banana-3")
  withEnv({ ASSET_PAINTER: undefined }, () => {
    assert.equal(painter(), "codex")
  })
  withEnv({ ASSET_PAINTER: "nano" }, () => {
    assert.equal(painter(), "nano")
    assert.equal(paintedBy("gemini-3-pro-image"), process.env.GEMINI_IMAGE_MODEL?.trim() || "gemini-3-pro-image")
  })
  withEnv({ ASSET_PAINTER: "grok" }, () => {
    assert.equal(painter(), "grok")
  })
  withEnv({ ASSET_PAINTER: "unknown" }, () => {
    assert.throws(() => painter(), /choose codex, nano, grok/)
  })
})

test("scripts ask Codex for a shape that ends with its ratio", () => {
  withEnv({ ASSET_PAINTER: undefined }, () => assert.equal(paintedBy("gemini-3-pro-image"), "codex image tool"))
  assert.equal(shapeOf("21:9"), "landscape 21:9")
  assert.equal(shapeOf("1:1"), "square 1:1")
  assert.equal(shapeOf("9:16"), "portrait 9:16")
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

test("nanoArgs builds valid gemini-api v0.7+ CLI flags and passes --dry-run when gemini-api is installed", () => {
  const args = nanoArgs("gemini-nano-banana-3", ["/tmp/a.jpg", "/tmp/b.png"], "3:2", "2K", "/tmp/out.png")
  assert.deepEqual(args, [
    "image",
    "--model",
    "gemini-nano-banana-3",
    "-i",
    "/tmp/a.jpg",
    "-i",
    "/tmp/b.png",
    "--aspect-ratio",
    "3:2",
    "--image-size",
    "2K",
    "--output-mime-type",
    "image/png",
    "--out",
    "/tmp/out.png",
    "--stdin",
    "--output-format",
    "json",
    "--no-interactive",
  ])

  assert.deepEqual(parseNanoOutput('{"kind":"image","path":"/tmp/out.png","response_id":"v1_abc"}'), {
    path: "/tmp/out.png",
    responseId: "v1_abc",
  })
  assert.deepEqual(parseNanoOutput("not json"), {})

  let bin: string | null = null
  try {
    bin = locateGeminiApi()
  } catch {
    bin = null
  }
  if (!bin) return

  const scratch = mkdtempSync(join(tmpdir(), "painter-test-"))
  try {
    const refFile = join(scratch, "ref.png")
    writeFileSync(refFile, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    const dryArgs = [...nanoArgs("gemini-nano-banana-3", [refFile], "3:2", "2K", join(scratch, "out.png")), "--dry-run"]
    const res = spawnSync(bin, dryArgs, {
      input: "test prompt",
      encoding: "utf8",
      env: { ...process.env, GEMINI_API_KEY: "dummy-test-key" },
    })
    assert.equal(res.status, 0, res.stderr || res.stdout)
    const preview = JSON.parse(res.stdout) as {
      dry_run?: boolean
      request?: {
        body?: {
          model?: string
          response_format?: { aspect_ratio?: string; image_size?: string; mime_type?: string; type?: string }
          input?: Array<{ content?: Array<{ type?: string; text?: string; mime_type?: string }> }>
        }
      }
    }
    assert.equal(preview.dry_run, true)
    assert.equal(preview.request?.body?.model, "gemini-nano-banana-3")
    assert.deepEqual(preview.request?.body?.response_format, {
      aspect_ratio: "3:2",
      image_size: "2K",
      mime_type: "image/png",
      type: "image",
    })
    const parts = preview.request?.body?.input?.[0]?.content ?? []
    assert.equal(parts.some((p) => p.type === "image" && p.mime_type === "image/png"), true)
    assert.equal(parts.some((p) => p.type === "text" && p.text === "test prompt"), true)
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
})

test("geminiImageArgs and analyzeArgs pass --dry-run on gemini-api v0.7+", () => {
  let bin: string | null = null
  try {
    bin = locateGeminiApi()
  } catch {
    bin = null
  }
  if (!bin) return

  const imgArgs = [...geminiImageArgs({ model: "gemini-3.1-flash-image", files: [], aspectRatio: "3:4", imageSize: "2K", outPath: "/tmp/cover.png" }), "--dry-run"]
  const imgRes = spawnSync(bin, imgArgs, {
    input: "cover prompt",
    encoding: "utf8",
    env: { ...process.env, GEMINI_API_KEY: "dummy-test-key" },
  })
  assert.equal(imgRes.status, 0, imgRes.stderr || imgRes.stdout)
  const imgPreview = JSON.parse(imgRes.stdout) as { request?: { body?: { model?: string; response_format?: { aspect_ratio?: string; image_size?: string } } } }
  assert.equal(imgPreview.request?.body?.model, "gemini-3.1-flash-image")
  assert.equal(imgPreview.request?.body?.response_format?.aspect_ratio, "3:4")
  assert.equal(imgPreview.request?.body?.response_format?.image_size, "2K")

  const vidArgs = [...analyzeArgs("https://youtu.be/dQw4w9WgXcQ", "Find highlights"), "-o", "json", "--dry-run"]
  const vidRes = spawnSync(bin, vidArgs, {
    encoding: "utf8",
    env: { ...process.env, GEMINI_API_KEY: "dummy-test-key" },
  })
  assert.equal(vidRes.status, 0, vidRes.stderr || vidRes.stdout)
  const vidPreview = JSON.parse(vidRes.stdout) as { dry_run?: boolean; request?: { body?: { input?: Array<{ content?: Array<{ type?: string; uri?: string }> }> } } }
  assert.equal(vidPreview.dry_run, true)
  const parts = vidPreview.request?.body?.input?.[0]?.content ?? []
  assert.equal(parts.some((p) => p.type === "video" && p.uri === "https://youtu.be/dQw4w9WgXcQ"), true)
})
