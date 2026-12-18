// pnpm exec tsx asset-library/pipeline/voice-previews.ts
// Use the desktop narrator and its local model cache once, offline. The viewer
// loads just the chosen voice's recording, never the synthesis model.
import { spawn, execFileSync } from "node:child_process"
import { existsSync, mkdirSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"
import { createInterface } from "node:readline"
import { KOKORO_VOICE_IDS } from "@d20/ui/sound/voices"
import { speechTrack } from "../../packages/ui/src/sound/speech-pose"

const line = "Keep your voice down. Two more riders are coming through the woods."
const narrator = "apps/desktop/src-tauri/resources/narrator"
const runtime = process.argv[2] ?? join(homedir(), "Library/Application Support/com.d20adventures.desktop/runtime.json")
const dir = "public/voice-previews"

async function generate() {
  mkdirSync(dir, { recursive: true })
  const child = spawn(process.execPath, [join(narrator, "run/narrator.cjs"), runtime], { stdio: ["pipe", "pipe", "inherit"] })
  const replies = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
  const tracks: Record<string, number[]> = {}
  try {
    for (const voice of KOKORO_VOICE_IDS) {
      if (!existsSync(join(narrator, "voices", voice + ".bin"))) throw new Error("Missing voice " + voice)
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
    writeFileSync("asset-library/ui/voice-tracks.json", JSON.stringify(tracks).replaceAll('],"', '],\n"') + "\n")
  } finally {
    child.stdin.end()
  }
}
void generate()
