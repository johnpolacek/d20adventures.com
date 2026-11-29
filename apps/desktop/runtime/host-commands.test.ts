import assert from "node:assert/strict"
import { test } from "node:test"
import { hostCommand } from "./host-commands"

const clip = { kind: "hostVoiceClip" as const, adventureId: "adventure0001", key: "a".repeat(40), data: Buffer.from("RIFFxxxxWAVE").toString("base64"), token: "t" }
type Sent = { url: string; method?: string; body: unknown }
const site = (answer: (sent: Sent) => Response) => {
  const sent: Sent[] = []
  const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
    const one = { url: String(url), method: init?.method, body: typeof init?.body === "string" ? JSON.parse(init.body) : init?.body }
    sent.push(one)
    return answer(one)
  }) as typeof fetch
  return { sent, fetchImpl }
}

test("a narrator's clip goes to the bucket by the link the website signs", async () => {
  const { sent, fetchImpl } = site((s) => (s.method === "PUT" ? new Response(null) : Response.json({ link: "https://bucket.test/clip?signed" })))
  assert.deepEqual(await hostCommand(clip, "https://site.test", () => [], fetchImpl), {})
  assert.equal(sent.length, 2)
  assert.deepEqual(sent[0].body, { key: clip.key, size: 12 })
  assert.equal(sent[1].url, "https://bucket.test/clip?signed")
  assert.equal(Buffer.from(sent[1].body as Uint8Array).toString(), "RIFFxxxxWAVE")
})

test("the website carries the clip when it signs no link, or the bucket turns the clip away", async () => {
  const older = site((s) => ((s.body as { data?: string }).data ? Response.json({ ok: true }) : Response.json({ error: "That clip is not a WAV of a usable size." }, { status: 400 })))
  assert.deepEqual(await hostCommand(clip, "https://site.test", () => [], older.fetchImpl), {})
  assert.deepEqual(older.sent[1].body, { key: clip.key, data: clip.data })
  const refused = site((s) => (s.method === "PUT" ? new Response(null, { status: 403 }) : Response.json({ link: "https://bucket.test/clip" })))
  assert.deepEqual(await hostCommand(clip, "https://site.test", () => [], refused.fetchImpl), {})
  assert.deepEqual(refused.sent[2].body, { key: clip.key, data: clip.data })
})
