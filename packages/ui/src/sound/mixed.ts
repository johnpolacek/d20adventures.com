import type { Tensor } from "@huggingface/transformers"
import type { KokoroTTS } from "kokoro-js"
import { mixedVoice } from "./voices"

// The mixed voices: new voices made from Kokoro's own. Kokoro reads a voice as a table of numbers, a row for each
// length of sentence, and a row added up from several voices' rows speaks as someone new. The sum is made for each
// sentence as it is said, so a mixed voice needs no file of its own, in the desktop app or in the browser.

const WIDTH = 256
const ROWS = 510
// The first half of a row is how the voice sounds, and the second how it speaks: its tune and its pace.
const HALF = WIDTH / 2

/** The row a mixed voice speaks a sentence of this many sounds with, or null for a voice that is not a mixed one. */
export async function mixedStyle(voice: string, sounds: number, read: (source: string) => Promise<Float32Array>): Promise<Float32Array | null> {
  const mixed = mixedVoice(voice)
  if (!mixed) return null
  // The sentence's length without the marks at its two ends, as kokoro-js counts it.
  const start = WIDTH * Math.min(Math.max(sounds - 2, 0), ROWS - 1)
  const row = new Float32Array(WIDTH)
  const add = (shares: Record<string, number>, first: number, end: number) =>
    Object.entries(shares).map(async ([source, share]) => {
      const from = await read(source)
      for (let i = first; i < end; i++) row[i] += share * from[start + i]
    })
  await Promise.all([...add(mixed.mix, 0, HALF), ...add("manner" in mixed ? mixed.manner : mixed.mix, HALF, WIDTH)])
  return row
}

/**
 * A sentence's sounds said with a style row, as kokoro-js says them with a voice of its own. The engine hands in its
 * Tensor, so this file loads without the model's library.
 */
export async function sayWithStyle(tts: KokoroTTS, Numbers: typeof Tensor, input_ids: Tensor, row: Float32Array, speed = 1) {
  const model = tts.model as unknown as (inputs: Record<string, Tensor>) => Promise<{ waveform: Tensor }>
  const { waveform } = await model({
    input_ids,
    style: new Numbers("float32", row, [1, WIDTH]),
    speed: new Numbers("float32", [speed], [1]),
  })
  return { audio: waveform.data as Float32Array, sampling_rate: 24000 }
}
