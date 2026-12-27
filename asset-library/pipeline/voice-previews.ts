// pnpm exec tsx asset-library/pipeline/voice-previews.ts [voice…], every voice when none is named
// Use the desktop narrator and its local model cache once, offline. The viewer
// loads just the chosen voice's recording, never the synthesis model.
import { spawn, execFileSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"
import { createInterface } from "node:readline"
import { baseVoice } from "@d20/ui/sound/altered"
import { isVoice, mixedVoice, mixSources, VOICE_IDS } from "@d20/ui/sound/voices"
import { speechTrack } from "../../packages/ui/src/sound/speech-pose"

const line = "Keep your voice down. Two more riders are coming through the woods."
const narrator = "apps/desktop/src-tauri/resources/narrator"
const runtime = join(homedir(), "Library/Application Support/com.d20adventures.desktop/runtime.json")
const named = process.argv.slice(2)
const unknown = named.find((id) => !isVoice(id))
if (unknown) throw new Error("Unknown voice " + unknown)
const wanted = named.length ? VOICE_IDS.filter((id) => named.includes(id)) : VOICE_IDS
const tracksFile = "asset-library/ui/voice-tracks.json"
const dir = "public/voice-previews"

async function generate() {
  mkdirSync(dir, { recursive: true })
  const child = spawn(process.execPath, [join(narrator, "run/narrator.cjs"), runtime], { stdio: ["pipe", "pipe", "inherit"] })
  const replies = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
  const tracks: Record<string, number[]> = named.length ? JSON.parse(readFileSync(tracksFile, "utf8")) : {}
  try {
    for (const voice of wanted) {
      const mixed = mixedVoice(voice)
      const files = mixed ? mixSources(mixed) : [baseVoice(voice)]
      if (!files.every((file) => existsSync(join(narrator, "voices", file + ".bin")))) throw new Error("Missing voice " + voice)
      child.stdin.write(JSON.stringify({ kind: "speak", voice, text: line }) + "\n")
      const { value } = await replies.next()
      if (!value) throw new Error("Desktop narrator stopped")
      const { audio, rate, error } = JSON.parse(value)
      if (!audio) throw new Error(error)
      const file = join(dir, voice + ".mp3")
      execFileSync("ffmpeg", [
        "-v", "error", "-y", "-f", "s16le", "-ar", String(rate), "-ac", "1", "-i", "-",
        "-af", "adelay=250:all=1,apad=pad_dur=0.60", "-b:a", "80k", file,
      ], { input: Buffer.from(audio, "base64") })
      // Sample the encoded take, including its pauses, with the game's jaw and rounding estimator.
      const pcm = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-f", "f32le", "-"])
      const samples = new Float32Array(pcm.buffer, pcm.byteOffset, pcm.byteLength / 4)
      const pose = speechTrack(samples, rate)
      const frames = []
      for (let i = 0; i < samples.length * 60 / rate; i++) {
        const p = pose((i + 0.5) / 60)!
        frames.push(Math.round(p.open * 100), Math.round(p.round * 100))
      }
      console.log(voice, frames.length / 120)
      tracks[voice] = frames
    }
    writeFileSync(tracksFile, JSON.stringify(tracks).replaceAll('],"', '],\n"') + "\n")
  } finally {
    child.stdin.end()
  }
}
void generate()
