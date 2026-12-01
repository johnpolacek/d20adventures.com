import assert from "node:assert/strict"
import { test } from "node:test"
import { clipKey, clipOfWav, hostedNarrator, isClipKey, wavOf } from "./narrator-hosted"

test("a clip survives the trip through a WAV within 16-bit rounding", () => {
  const audio = new Float32Array([0, 0.5, -0.5, 1, -1, 0.25])
  const back = clipOfWav(wavOf({ audio, rate: 24000 }).buffer as ArrayBuffer)
  assert.ok(back)
  assert.equal(back.rate, 24000)
  assert.equal(back.audio.length, audio.length)
  for (let i = 0; i < audio.length; i++) assert.ok(Math.abs(back.audio[i] - audio[i]) < 1e-3)
  assert.equal(clipOfWav(new ArrayBuffer(10)), null)
})

test("clipKey is the same for the same voice and words, and differs by voice", async () => {
  const a = await clipKey("bf_emma", "The road bends north.")
  assert.ok(isClipKey(a))
  assert.equal(a, await clipKey("bf_emma", "The road bends north."))
  assert.notEqual(a, await clipKey("bm_george", "The road bends north."))
})

test("the hosted narrator asks again until the host has sent the clip", async () => {
  const wav = wavOf({ audio: new Float32Array([0.1, 0.2]), rate: 24000 })
  let asks = 0
  const engine = hostedNarrator((key) => `/clip/${key}`, {
    fetch: async () => {
      asks++
      return asks < 3 ? new Response(null, { status: 404 }) : new Response(new Blob([wav as Uint8Array<ArrayBuffer>]))
    },
    wait: async () => {},
  })
  await engine.load()
  const clip = await engine.say("Well met.", "bf_emma")
  assert.equal(asks, 3)
  assert.equal(clip.audio.length, 2)
})

test("the hosted narrator gives up after a minute, and at once on a refusal", async () => {
  let t = 0
  const waiting = hostedNarrator(() => "/clip", { fetch: async () => new Response(null, { status: 404 }), wait: async (ms) => void (t += ms), now: () => t })
  await assert.rejects(waiting.say("Well met.", "bf_emma"))
  assert.ok(t >= 60_000)
  const refused = hostedNarrator(() => "/clip", { fetch: async () => new Response(null, { status: 403 }), wait: async () => assert.fail("no retry") })
  await assert.rejects(refused.say("Well met.", "bf_emma"))
})

test("a browser the bucket turns away has the website relay the clip, and asks that way from then on", async () => {
  const wav = wavOf({ audio: new Float32Array([0.1, 0.2]), rate: 24000 })
  const asked: string[] = []
  const engine = hostedNarrator((key, relayed) => (relayed ? "/relay" : "/link"), {
    fetch: async (url) => {
      asked.push(String(url))
      if (url === "/link") throw new TypeError("Failed to fetch")
      return new Response(new Blob([wav as Uint8Array<ArrayBuffer>]))
    },
    wait: async () => {},
  })
  assert.equal((await engine.say("Well met.", "bf_emma")).audio.length, 2)
  await engine.say("The road bends north.", "bf_emma")
  assert.deepEqual(asked, ["/link", "/relay", "/relay"])
})

test("an aborted say stops asking at once, mid-wait or before the next fetch", async () => {
  let asks = 0
  const abort = new AbortController()
  const engine = hostedNarrator(() => "/clip", {
    fetch: async () => {
      asks++
      return new Response(null, { status: 404 })
    },
    // The real wait: aborting must end it rather than let the 1 s retry run out.
    wait: (ms, signal) =>
      new Promise<void>((resolve, reject) => {
        const timer = setTimeout(resolve, ms)
        signal?.addEventListener("abort", () => {
          clearTimeout(timer)
          reject(signal.reason)
        })
      }),
  })
  const saying = engine.say("Well met.", "bf_emma", abort.signal)
  await new Promise((r) => setTimeout(r, 20))
  const started = Date.now()
  abort.abort()
  await assert.rejects(saying)
  assert.ok(Date.now() - started < 200)
  assert.equal(asks, 1)
})
