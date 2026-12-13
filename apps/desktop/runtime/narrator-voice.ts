import type { KokoroVoiceId } from "@d20/ui/sound/voices"

const ACCENT_GENDER_FALLBACKS: Record<string, KokoroVoiceId> = {
  af: "af_heart",
  am: "am_michael",
  bf: "bf_emma",
  bm: "bm_george",
}

const DEFAULT_FALLBACKS: readonly KokoroVoiceId[] = ["bf_emma", "bm_george", "af_heart", "am_michael"]

/**
 * Picks the requested Kokoro voice when its `.bin` embedding is bundled beside `narrator.cjs`.
 * If a voice file is somehow missing on disk, falls back to the closest bundled narrator voice
 * so spoken character dialogue is never silently skipped.
 */
export function resolveBundledVoice(voice: string, hasVoiceFile: (id: string) => boolean): string {
  if (hasVoiceFile(voice)) return voice
  const preferred = ACCENT_GENDER_FALLBACKS[voice.slice(0, 2)]
  if (preferred && hasVoiceFile(preferred)) return preferred
  for (const candidate of DEFAULT_FALLBACKS) {
    if (hasVoiceFile(candidate)) return candidate
  }
  return voice
}
