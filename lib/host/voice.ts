import { isClipKey } from "@d20/ui/sound/narrator-hosted"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import { convex } from "@/lib/convex/server"
import { serverSecret } from "@/lib/convex/server-secret"
import { privateFileLink, privateUploadLink, putPrivateFile, readPrivateFile } from "@/lib/s3-utils"
import { HostError } from "./server"

// The narrator in a hosted game: the host's app sends each sentence as a WAV clip, kept in the private data bucket by
// the game and the clip's key (@d20/ui/sound/narrator-hosted.ts), and guests fetch them by the same key.

const clipPath = (adventureId: string, key: string) => `hosted-voice/${adventureId}/${key}.wav`

/** Records the host's choice of voice, or null for none. */
export async function saveHostVoice(adventureId: string, voice: unknown) {
  if (voice !== null && (typeof voice !== "string" || !/^[a-z]{2}_[a-z]{2,20}$/.test(voice))) throw new HostError(400, "That is not a narrator's voice.")
  await convex.mutation(api.hosting.setHostVoice, { secret: serverSecret(), adventureId: adventureId as Id<"adventures">, voice })
}

/** Keeps a sentence the host's app said. Base64 of a WAV starts with UklGR, and the website's body limit is about 4.5 MB. */
export async function saveVoiceClip(adventureId: string, key: unknown, data: unknown) {
  if (!isClipKey(key)) throw new HostError(400, "That is not a clip's key.")
  if (typeof data !== "string" || !data.startsWith("UklGR") || data.length > 4_400_000) throw new HostError(400, "That clip is not a WAV of a usable size.")
  await putPrivateFile(clipPath(adventureId, key), Buffer.from(data, "base64"), "audio/wav")
}

// The longest clip kept: what fits the website's body limit as base64, about a minute of speech.
const CLIP_BYTES = 3_300_000

/** A link the host's app sends a sentence's WAV to the bucket by, so the audio does not pass through the website. */
export async function voiceClipUploadLink(adventureId: string, key: unknown, size: unknown) {
  if (!isClipKey(key)) throw new HostError(400, "That is not a clip's key.")
  if (typeof size !== "number" || !Number.isInteger(size) || size < 44 || size > CLIP_BYTES) throw new HostError(400, "That clip is not a WAV of a usable size.")
  return privateUploadLink(clipPath(adventureId, key), "audio/wav", size, 5 * 60)
}

/** A sentence the host's app sent, or null when it has not yet. */
export async function readVoiceClip(adventureId: string, key: string) {
  if (!isClipKey(key)) return null
  return readPrivateFile(clipPath(adventureId, key))
}

// A guest's browser keeps the website's answer for LINK_KEPT_SECONDS, and so asks the bucket by the same link, which
// outlasts it. A clip never changes once sent, so the browser keeps that too.
export const LINK_KEPT_SECONDS = 5 * 60 * 60
const LINK_SECONDS = 6 * 60 * 60

/** A link to a sentence the host's app sent, fetched from the bucket itself, or null when it has not yet. */
export async function voiceClipLink(adventureId: string, key: string) {
  if (!isClipKey(key)) return null
  return privateFileLink(clipPath(adventureId, key), LINK_SECONDS, "private, max-age=86400, immutable")
}
