import { isClipKey } from "@d20/ui/sound/narrator-hosted"
import { api } from "@/convex/_generated/api"
import type { Id } from "@/convex/_generated/dataModel"
import { convex } from "@/lib/convex/server"
import { serverSecret } from "@/lib/convex/server-secret"
import { putPrivateFile, readPrivateFile } from "@/lib/s3-utils"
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

/** A sentence the host's app sent, or null when it has not yet. */
export async function readVoiceClip(adventureId: string, key: string) {
  if (!isClipKey(key)) return null
  return readPrivateFile(clipPath(adventureId, key))
}
