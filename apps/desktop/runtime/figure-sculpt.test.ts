import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { PNG } from "pngjs"
import { locateBlender } from "./capabilities"
import { falQueue } from "./fal-client"
import { buildAPosePrompt, buildSculptFigure, motionFromClips, pickHyper3DClips } from "./figure-sculpt"
import { extractGlbImage, renameGlbAnimations } from "./glb-texture"

function makePng(w: number, h: number, rgb: [number, number, number]): Buffer {
  const png = new PNG({ width: w, height: h })
  for (let i = 0; i < w * h; i++) {
    png.data[i * 4] = rgb[0]
    png.data[i * 4 + 1] = rgb[1]
    png.data[i * 4 + 2] = rgb[2]
    png.data[i * 4 + 3] = 255
  }
  return PNG.sync.write(png)
}

function makeAnimatedGlb(pngBytes: Buffer, animNames: string[]): Buffer {
  const pad4 = (b: Buffer, fill = 0) => (b.length % 4 === 0 ? b : Buffer.concat([b, Buffer.alloc(4 - (b.length % 4), fill)]))
  const bin = pad4(pngBytes)
  const jsonObj = {
    asset: { version: "2.0" },
    buffers: [{ byteLength: bin.length }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: pngBytes.length }],
    images: [{ bufferView: 0, mimeType: "image/png" }],
    textures: [{ source: 0 }],
    materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }],
    animations: animNames.map((name) => ({ name, channels: [], samplers: [] })),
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

test("falQueue submits, polls until COMPLETED, and scrubs secret key on error", async () => {
  let polls = 0
  const okFetch = (async (url: string | URL | Request) => {
    const s = String(url)
    if (s.includes("queue.fal.run")) return Response.json({ status_url: "https://fal.test/status", response_url: "https://fal.test/result" })
    if (s.endsWith("/status")) return Response.json({ status: ++polls < 2 ? "IN_PROGRESS" : "COMPLETED" })
    return Response.json({ model_mesh: { url: "https://fal.test/model.glb" } })
  }) as typeof fetch

  const result = await falQueue<{ model_mesh: { url: string } }>({
    key: "secret-fal-key-123",
    endpoint: "hyper3d/lowpoly/image-to-3d",
    input: { prompt: "ranger" },
    label: "test",
    fetchImpl: okFetch,
    pollMs: 1,
  })
  assert.equal(result.model_mesh.url, "https://fal.test/model.glb")
  assert.equal(polls, 2)

  const errFetch = (async () => new Response("rejected key secret-fal-key-123", { status: 401 })) as typeof fetch
  await assert.rejects(
    falQueue({
      key: "secret-fal-key-123",
      endpoint: "hyper3d/lowpoly/image-to-3d",
      input: {},
      label: "auth",
      fetchImpl: errFetch,
    }),
    (err: Error) => {
      assert.ok(!err.message.includes("secret-fal-key-123"), "API key must be scrubbed from errors")
      assert.match(err.message, /\*\*\*/)
      return true
    }
  )
})

test("pickHyper3DClips, renameGlbAnimations, motionFromClips, and buildAPosePrompt map hero clips cleanly", () => {
  const picks = pickHyper3DClips([
    { animation_id: "anim_idle_01", display_name: "Idle Standing", loop: true },
    { animation_id: "anim_walk_02", display_name: "Walk Forward", loop: true },
    { animation_id: "anim_sword_03", display_name: "Sword Slash", loop: false },
    { animation_id: "anim_cast_04", display_name: "Cast Spell", loop: false },
    { animation_id: "anim_hit_05", display_name: "Hit Reaction", loop: false },
  ])
  assert.equal(picks.Idle, "anim_idle_01")
  assert.equal(picks.Walk, "anim_walk_02")
  assert.equal(picks.Swing, "anim_sword_03")
  assert.equal(picks.Cast, "anim_cast_04")
  assert.equal(picks.Hit, "anim_hit_05")

  const png = makePng(16, 16, [120, 90, 60])
  const glb = makeAnimatedGlb(png, ["anim_idle_01", "anim_walk_02", "anim_sword_03", "anim_cast_04"])
  const stockToRole = Object.fromEntries(Object.entries(picks).map(([r, id]) => [id, r]))
  const { clips } = renameGlbAnimations(glb, stockToRole)
  assert.deepEqual(clips, ["Idle", "Walk", "Swing", "Cast"])
  assert.deepEqual(motionFromClips(clips), {
    idle: "Idle",
    walk: "Walk",
    moves: { melee: "Swing", cast: "Cast" },
  })
  assert.match(buildAPosePrompt({ name: "Kael", race: "Half-Orc", gender: "male", archetype: "Paladin" }), /40 degrees/)
})

test("buildSculptFigure runs mocked fal + real headless Blender texture compression and thumb cropping", async (t) => {
  const blender = locateBlender()
  if (!blender) {
    t.skip("Blender not installed on this machine.")
    return
  }
  const work = mkdtempSync(join(tmpdir(), "d20-sculpt-test-"))
  try {
    const frontPng = makePng(64, 128, [80, 120, 95])
    const backPng = makePng(64, 128, [70, 100, 85])
    const texPng = makePng(128, 128, [160, 70, 55])
    const riggedGlb = makeAnimatedGlb(texPng, ["stk_idle", "stk_walk", "stk_swing"])

    const mockFetch = (async (url: string | URL | Request) => {
      const s = String(url)
      if (s.endsWith("/hyper3d/rigging/animations")) return Response.json({ status_url: "https://fal.test/s/list", response_url: "https://fal.test/r/list" })
      if (s.endsWith("/hyper3d/lowpoly/image-to-3d")) return Response.json({ status_url: "https://fal.test/s/model", response_url: "https://fal.test/r/model" })
      if (s.endsWith("/hyper3d/rigging")) return Response.json({ status_url: "https://fal.test/s/rig", response_url: "https://fal.test/r/rig" })
      if (s.includes("/s/")) return Response.json({ status: "COMPLETED" })
      if (s.endsWith("/r/list")) {
        return Response.json({
          animations: [
            { animation_id: "stk_idle", display_name: "Idle", loop: true },
            { animation_id: "stk_walk", display_name: "Walk", loop: true },
            { animation_id: "stk_swing", display_name: "Sword Swing", loop: false },
          ],
        })
      }
      if (s.endsWith("/r/model")) return Response.json({ model_mesh: { url: "https://fal.test/raw.glb" } })
      if (s.endsWith("/r/rig")) return Response.json({ model_mesh: { url: "https://fal.test/rigged.glb" } })
      if (s.endsWith("/rigged.glb")) return new Response(new Uint8Array(riggedGlb), { status: 200 })
      return new Response("not found", { status: 404 })
    }) as typeof fetch

    const bundle = await buildSculptFigure({
      hero: { id: "hero-sculpt-1", name: "Kael", race: "Half-Orc", gender: "male", archetype: "Paladin", appearance: "Steel plate" },
      maker: "lowpoly",
      falKey: "test-key",
      scratch: work,
      frontPng,
      backPng,
      blenderPath: blender,
      fetchImpl: mockFetch,
      pollMs: 1,
    })

    assert.equal(bundle.label, "Kael")
    assert.equal(bundle.height, 1.95)
    assert.equal(bundle.hash.length, 16)
    assert.equal(extractGlbImage(bundle.files["lod0.glb"]!, 0)?.mimeType, "image/webp")
    assert.equal(extractGlbImage(bundle.files["lod1.glb"]!, 0)?.mimeType, "image/webp")
    assert.equal(bundle.files["thumb.webp"]?.subarray(0, 4).toString(), "RIFF")
    const meta = JSON.parse(bundle.files["figure.json"]!.toString("utf8")) as {
      clips: string[]
      motion: { idle?: string; walk?: string; moves?: { melee?: string } }
      source: { generator: string }
    }
    assert.deepEqual(meta.clips, ["Idle", "Walk", "Swing"])
    assert.equal(meta.motion.idle, "Idle")
    assert.equal(meta.motion.moves?.melee, "Swing")
    assert.match(meta.source.generator, /Hyper3D Low Poly/)
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
})
