import { existsSync, mkdirSync } from "node:fs"
import { readFile } from "node:fs/promises"
import { availableParallelism, setPriority } from "node:os"
import { dirname, join } from "node:path"
import { createInterface } from "node:readline"
import { AutoTokenizer, env, StyleTextToSpeech2Model, Tensor } from "@huggingface/transformers"
import { accentOf, alterSpeech, baseVoice, speedOf } from "@d20/ui/sound/altered"
import { mixedStyle, sayWithStyle } from "@d20/ui/sound/mixed"
import type { Pronunciations } from "@d20/ui/sound/pronunciations"
import { KokoroTTS } from "kokoro-js"
import { phonemize } from "@d20/ui/sound/phonemize"
import { mixedVoice, mixSources } from "@d20/ui/sound/voices"
import { resolveBundledVoice } from "./narrator-voice"

// The narrator's voice for the desktop app: Kokoro on the processor, kept running while the app is open so the model
// loads once. Each line in is a request, and each line out answers it, in turn:
//   {"kind":"load"} → {"ready":true}
//   {"kind":"names","names":{…}} → {"ok":true}   the adventure's pronunciations, for each sentence after
//   {"kind":"speak","text":"…","voice":"bf_emma"} → {"audio":"<base64 16-bit PCM>","rate":24000}
// Any failure answers {"error":"…"}. The model (about 90 MB) is fetched once into the app's data folder.

// Background synthesis runs while the current sentence plays and 3D WebGL renders: lower OS priority and cap ONNX
// threads so CPU prefetch never starves CoreAudio's real-time render thread.
try {
  setPriority(10)
} catch {}

console.log = console.warn = console.error = () => {}
const MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX"
const models = join(dirname(process.argv[2]), "models")
mkdirSync(models, { recursive: true })
env.cacheDir = models

const THREADS = Math.max(1, Math.min(2, Math.floor(availableParallelism() / 2)))
// Unload Kokoro (~446 MB) by exiting cleanly when idle; Rust's ask_piped restarts narrator.cjs on the next request.
const IDLE_MS = (() => {
  const raw = process.env.D20_NARRATOR_IDLE_MS
  if (raw === undefined) return 3 * 60 * 1000
  const n = Number(raw)
  return Number.isFinite(n) && n >= 0 ? n : 3 * 60 * 1000
})()

let model: Promise<KokoroTTS> | null = null
let idleTimer: ReturnType<typeof setTimeout> | null = null
const disarmIdle = () => {
  if (idleTimer !== null) {
    clearTimeout(idleTimer)
    idleTimer = null
  }
}
const armIdle = () => {
  disarmIdle()
  if (IDLE_MS > 0 && model !== null) {
    idleTimer = setTimeout(() => {
      // Same immediate exit as EOF: onnxruntime-node crashes on normal shutdown.
      process.kill(process.pid, "SIGKILL")
    }, IDLE_MS)
  }
}
const load = () => {
  model ??= Promise.all([
    StyleTextToSpeech2Model.from_pretrained(MODEL, {
      dtype: "q8",
      device: "cpu",
      session_options: { intraOpNumThreads: THREADS, interOpNumThreads: 1 },
    }),
    AutoTokenizer.from_pretrained(MODEL),
  ]).then(([ttsModel, tokenizer]) => new KokoroTTS(ttsModel as StyleTextToSpeech2Model, tokenizer))
  model.catch(() => (model = null))
  return model
}

function pcm16(audio: Float32Array): string {
  const out = new Int16Array(audio.length)
  for (let i = 0; i < audio.length; i++) out[i] = Math.max(-1, Math.min(1, audio[i])) * 0x7fff
  return Buffer.from(out.buffer).toString("base64")
}

type Voice = NonNullable<Parameters<KokoroTTS["generate_from_ids"]>[1]>["voice"]
let names: Pronunciations = {}
const voicesDir = typeof __dirname !== "undefined" ? join(__dirname, "..", "voices") : null
const hasVoiceFile = (id: string) => (voicesDir ? existsSync(join(voicesDir, `${id}.bin`)) : true)

// A mixed voice's sources, each read once.
const sources = new Map<string, Promise<Float32Array>>()
function readSource(source: string) {
  let table = sources.get(source)
  if (!table) {
    table = readFile(join(voicesDir ?? "", `${source}.bin`)).then((b) => new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)))
    table.catch(() => sources.delete(source))
    sources.set(source, table)
  }
  return table
}

// A sentence spoken: its sounds made by @d20/ui/sound/phonemize.ts, so a listed name is said as listed, then given to Kokoro.
async function speak(tts: KokoroTTS, text: string, voice: string) {
  const mixed = mixedVoice(voice)
  // A mixed voice with a source missing is said by the voice it is mostly made of.
  const whole = mixed && mixSources(mixed).every(hasVoiceFile)
  const chosen = whole ? voice : resolveBundledVoice(mixed ? Object.keys(mixed.mix)[0] : baseVoice(voice), hasVoiceFile)
  const sounds = await phonemize(text, accentOf(chosen), names)
  const { input_ids } = tts.tokenizer(sounds, { truncation: true })
  const style = await mixedStyle(chosen, input_ids.dims.at(-1) ?? 0, readSource)
  const out = style ? await sayWithStyle(tts, Tensor, input_ids, style, speedOf(chosen)) : await tts.generate_from_ids(input_ids, { voice: chosen as Voice })
  return { audio: alterSpeech(out.audio as Float32Array, out.sampling_rate, voice, text), rate: out.sampling_rate }
}

const reply = (value: unknown) => process.stdout.write(`${JSON.stringify(value)}\n`)

async function main() {
  for await (const line of createInterface({ input: process.stdin })) {
    disarmIdle()
    try {
      const input = JSON.parse(line)
      if (input.kind === "names") {
        names = input.names && typeof input.names === "object" ? input.names : {}
        reply({ ok: true })
        armIdle()
        continue
      }
      if (input.names && typeof input.names === "object") names = input.names
      const cold = model === null
      const started = Date.now()
      const tts = await load()
      if (input.kind === "load") reply({ ready: true, cold, ms: Date.now() - started })
      else {
        const out = await speak(tts, String(input.text), String(input.voice))
        reply({ audio: pcm16(out.audio), rate: out.rate, cold, ms: Date.now() - started })
      }
    } catch (error) {
      reply({ error: error instanceof Error ? error.message : "The narrator failed." })
    }
    armIdle()
  }
  disarmIdle()
  // The app closed the input. The model's library crashes in a normal exit, so the process ends at once.
  process.kill(process.pid, "SIGKILL")
}
void main()
