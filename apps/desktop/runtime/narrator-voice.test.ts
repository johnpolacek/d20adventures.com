import assert from "node:assert/strict"
import { existsSync, realpathSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { KOKORO_VOICES } from "@d20/ui/sound/voices"
import { resolveBundledVoice } from "./narrator-voice"

test("every Kokoro voice in KOKORO_VOICES exists in kokoro-js/voices", () => {
  const kokoroVoices = join(realpathSync(fileURLToPath(new URL("../node_modules/kokoro-js", import.meta.url))), "voices")
  const missing = KOKORO_VOICES.map((v) => v.id).filter((id) => !existsSync(join(kokoroVoices, `${id}.bin`)))
  assert.deepEqual(missing, [], `Missing voice files in kokoro-js/voices: ${missing.join(", ")}`)
})

test("prepared desktop narrator resources bundle every Kokoro character voice", () => {
  const bundledVoices = fileURLToPath(new URL("../src-tauri/resources/narrator/voices", import.meta.url))
  assert.ok(existsSync(bundledVoices), `Expected prepared narrator voices directory at ${bundledVoices}`)
  const missing = KOKORO_VOICES.map((v) => v.id).filter((id) => !existsSync(join(bundledVoices, `${id}.bin`)))
  assert.deepEqual(missing, [], `Unbundled Kokoro voices in src-tauri/resources/narrator/voices: ${missing.join(", ")}`)
})

test("resolveBundledVoice keeps requested voice when present and falls back by accent/gender when missing", () => {
  const allPresent = () => true
  assert.equal(resolveBundledVoice("bf_lily", allPresent), "bf_lily")
  assert.equal(resolveBundledVoice("am_liam", allPresent), "am_liam")

  const onlyNarrators = (id: string) => ["bf_emma", "bm_george", "af_heart", "am_michael"].includes(id)
  assert.equal(resolveBundledVoice("bf_lily", onlyNarrators), "bf_emma")
  assert.equal(resolveBundledVoice("bm_lewis", onlyNarrators), "bm_george")
  assert.equal(resolveBundledVoice("af_bella", onlyNarrators), "af_heart")
  assert.equal(resolveBundledVoice("am_liam", onlyNarrators), "am_michael")
  assert.equal(resolveBundledVoice("unknown_voice", onlyNarrators), "bf_emma")
})
