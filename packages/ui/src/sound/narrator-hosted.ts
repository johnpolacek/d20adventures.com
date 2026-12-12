import type { NarratorClip, NarratorEngine } from "./narrator"
import type { KokoroVoiceId } from "./voices"

// The narrator for a guest in a hosted game: the host's app says each sentence in the host's voice and sends it to the
// website, and the guest plays the same clip. Nothing is made or downloaded on the guest's machine. A clip is found by
// clipKey, which the host and every guest work out alike from the voice and the words.

/** A sentence's clip name: the SHA-1 of its voice and words, in hex. */
export async function clipKey(voice: string, text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(`${voice}|${text}`))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("")
}
export const isClipKey = (key: unknown): key is string => typeof key === "string" && /^[0-9a-f]{40}$/.test(key)

/** A clip as a WAV file: mono, 16-bit. */
export function wavOf({ audio, rate }: NarratorClip): Uint8Array {
  const out = new Uint8Array(44 + audio.length * 2)
  const view = new DataView(out.buffer)
  const ascii = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  ascii(0, "RIFF")
  view.setUint32(4, 36 + audio.length * 2, true)
  ascii(8, "WAVE")
  ascii(12, "fmt ")
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, rate, true)
  view.setUint32(28, rate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  ascii(36, "data")
  view.setUint32(40, audio.length * 2, true)
  for (let i = 0; i < audio.length; i++) view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, audio[i])) * 0x7fff, true)
  return out
}

/** A WAV file wavOf made, back as a clip. Null for anything else. */
export function clipOfWav(bytes: ArrayBuffer): NarratorClip | null {
  if (bytes.byteLength < 44) return null
  const view = new DataView(bytes)
  const tag = (at: number) => String.fromCharCode(...new Uint8Array(bytes, at, 4))
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE" || view.getUint16(22, true) !== 1 || view.getUint16(34, true) !== 16) return null
  const rate = view.getUint32(24, true)
  const samples = Math.floor((bytes.byteLength - 44) / 2)
  const audio = new Float32Array(samples)
  for (let i = 0; i < samples; i++) audio[i] = view.getInt16(44 + i * 2, true) / 0x8000
  return { audio, rate }
}

// The host's app makes a sentence in about 3 s, and the turn reaches guests and host alike, so a clip not there yet is
// asked for again each second, for up to a minute.
const RETRY_MS = 1000
const WAIT_MS = 60_000

// The website answers with a link to the clip in its bucket, and the browser fetches it from there. A browser the bucket
// turns away gets no answer at all, so it asks for the clip relayed through the website, and asks that way from then on.
// A sentence no one wants any more, as when the paragraph is skipped or the page left, stops being asked for at once.
function abortableWait(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason)
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      reject(signal?.reason)
    }
    signal?.addEventListener("abort", onAbort, { once: true })
  })
}

export function hostedNarrator(
  clipUrl: (key: string, relayed?: boolean) => string,
  opts: { fetch?: (url: string, init?: RequestInit) => Promise<Response>; wait?: (ms: number, signal?: AbortSignal) => Promise<void>; now?: () => number } = {}
): NarratorEngine {
  const get = opts.fetch ?? ((url: string, init?: RequestInit) => fetch(url, init))
  const wait = opts.wait ?? abortableWait
  const now = opts.now ?? Date.now
  let relayed = false
  return {
    load: async () => {},
    say: async (text: string, voice: KokoroVoiceId, signal?: AbortSignal) => {
      const key = await clipKey(voice, text)
      const until = now() + WAIT_MS
      for (;;) {
        signal?.throwIfAborted()
        let res = await get(clipUrl(key, relayed), { signal }).catch(() => null)
        signal?.throwIfAborted()
        if (!res && !relayed) {
          res = await get(clipUrl(key, true), { signal }).catch(() => null)
          signal?.throwIfAborted()
          if (res) relayed = true
        }
        if (res?.ok) {
          const clip = clipOfWav(await res.arrayBuffer())
          if (!clip) throw new Error("The host's clip could not be read.")
          return clip
        }
        // Only a clip not made yet is worth asking for again.
        if (res && res.status !== 404) throw new Error("The host's clip could not be fetched.")
        if (now() >= until) throw new Error("The host's app has not sent this sentence.")
        await wait(RETRY_MS, signal)
      }
    },
  }
}
