import { storyParagraphs } from "@d20/gm-core/story/render"
import { type NarratorVoice, narrationClips, narratorAvailable } from "@d20/ui/sound/narrator"
import { clipKey, wavOf } from "@d20/ui/sound/narrator-hosted"
import { useNarratorVoice } from "@d20/ui/sound/use-narrator"
import { assignCastVoices, voiceForCharacter } from "@d20/ui/sound/voices"
import { useEffect } from "react"
import type { Save } from "../runtime/store"
import { host } from "./bridge"
import { voiceQueue } from "./voice-queue"

// The narrator for a hosted game's guests. The host's choice of voice is theirs too, and each turn's story is said here,
// sentence by sentence in order, and sent to the website as it lands, so guests hear what the host hears without
// making it themselves. The clips are the narrator's own, so the host's reading of them costs nothing more.

type Turn = Save["turns"][number]

// Clips sent, by game and key, so a poll that brings the same turn sends nothing again.
const sent = new Set<string>()
const queue = voiceQueue()

function base64(bytes: Uint8Array) {
  let s = ""
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

// The paragraphs the play view reads aloud: not a roll, a class feature or a player's own words.
function readAloud(turn: Turn, narratorVoice: NarratorVoice) {
  const castVoices = assignCastVoices(turn.characters, narratorVoice)
  return storyParagraphs(turn.story).flatMap((p) => {
    const kind = p.beats[0]?.kind
    if (kind === "reply" || kind === "roll" || kind === "feature") return []
    const line = p.beats.find((b) => b.kind === "line")
    const speaker =
      line?.kind === "line"
        ? (castVoices.get(line.speaker) ?? voiceForCharacter({ characterId: line.speaker, narratorVoice, castVoices }))
        : undefined
    return [{ text: p.text, speaker }]
  })
}

export function useHostedVoice(adventureId: string | null, turn: Turn | null | undefined) {
  const voice = useNarratorVoice()
  const on = narratorAvailable()
  // The voice is set on the game, so guests split each paragraph as the host does. Off when this app has no narrator.
  useEffect(() => {
    if (adventureId) void host({ kind: "hostVoice", adventureId, voice: on ? voice : null }).catch(() => {})
  }, [adventureId, voice, on])
  const turnId = turn?._id
  useEffect(() => {
    const signal = queue.enter(adventureId && turnId && voice && on ? `${adventureId}|${turnId}|${voice}` : null)
    if (!signal || !adventureId || !turn || !voice) return
    for (const paragraph of readAloud(turn, voice)) {
      for (const piece of narrationClips(paragraph.text, voice, paragraph.speaker)) {
        queue.add(signal, async (signal) => {
          const key = await clipKey(piece.voice, piece.text)
          if (signal.aborted) return
          const id = `${adventureId}:${key}`
          if (sent.has(id)) return
          sent.add(id)
          try {
            const data = base64(wavOf(await piece.clip(signal)))
            signal.throwIfAborted()
            const res = await host({ kind: "hostVoiceClip", adventureId, key, data })
            if (res.error) sent.delete(id)
          } catch {
            sent.delete(id)
          }
        })
      }
    }
  }, [adventureId, turnId, turn?.story, voice, on])
  // Leaving the game drops whatever it still had queued.
  useEffect(() => () => void queue.enter(null), [])
}
