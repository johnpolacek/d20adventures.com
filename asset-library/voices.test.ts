import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { assignCastVoices, KOKORO_VOICE_IDS } from "@d20/ui/sound/voices"
import { buildLibrary } from "./library"
import { sampleTalk, talkDuration, talkSource } from "./ui/speech-preview"

test("the library uses the same sheets and voices as play, including early cast aliases", async () => {
  const { characters } = await buildLibrary()
  for (const [id, path] of [
    ["thalbern", "adventures/the-midnight-summons/characters/thalbern"],
    ["lyra", "adventures/covert-cargo/characters/1749159962941"],
    ["poppen", "adventures/covert-cargo/characters/1749307435667"],
    ["garlan", "npcs/garlan-ironfist"],
    ["wollandora", "npcs/wollandora"],
  ]) {
    const speaker = characters.find(c => c.id === id)?.speaker
    const sheet = JSON.parse(readFileSync(`content/settings/realm-of-myr/${path}.json`, "utf8"))
    assert.ok(speaker, id)
    assert.equal(speaker.id, sheet.id)
    for (const narrator of ["bf_emma", "bm_george", "af_heart", "am_michael"] as const) {
      assert.deepEqual(assignCastVoices([speaker], narrator), assignCastVoices([sheet], narrator), id)
    }
  }
  assert.equal(characters.find(c => c.id === "thalbern")?.speaker?.voice, "am_onyx")
  assert.equal(characters.find(c => c.id === "poppen")?.speaker?.voice, "am_eric")
  assert.equal(characters.find(c => c.id === "draft-horse-1")?.speaker, undefined)
})

test("each game voice has its own recorded line and mouth motion, quiet at both ends", () => {
  const takes = new Set<string>()
  for (const voice of KOKORO_VOICE_IDS) {
    const audio = readFileSync("public" + talkSource(voice))
    assert.ok(audio.length > 10000, voice)
    takes.add(audio.toString("base64"))
    const duration = talkDuration(voice)
    assert.ok(duration > 3 && duration < 10, voice)
    assert.equal(sampleTalk(voice, 0).open, 0)
    assert.equal(sampleTalk(voice, duration - 0.1).open, 0)
    assert.ok(Array.from({ length: Math.floor(duration * 60) }, (_, i) => sampleTalk(voice, i / 60)).some(p => p.open > 0.2 && p.round > 0), voice)
  }
  assert.equal(takes.size, KOKORO_VOICE_IDS.length)
})
