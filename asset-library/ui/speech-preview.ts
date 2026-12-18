import type { KokoroVoiceId } from "@d20/ui/sound/voices"
import tracks from "./voice-tracks.json"

// Interleaved jaw opening and rounding in percent at 60 Hz, made from the
// corresponding MP3 by pipeline/voice-previews.ts. The audio is the clock.
export const talkSource = (voice: KokoroVoiceId) => `/voice-previews/${voice}.mp3`
export const talkDuration = (voice: KokoroVoiceId) => tracks[voice].length / 120

export function sampleTalk(voice: KokoroVoiceId, seconds: number) {
  const track = tracks[voice]
  const i = Math.floor(seconds * 60) * 2
  const blink = Math.max(0, 1 - Math.abs(seconds - 1.65) / 0.1)
  return { open: (track[i] ?? 0) / 100, round: (track[i + 1] ?? 0) / 100, blink }
}
