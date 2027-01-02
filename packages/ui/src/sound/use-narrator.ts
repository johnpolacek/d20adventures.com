"use client"

import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import {
  type NarratorVoice,
  type SpeakerVoice,
  type Speaking,
  narratorAvailable,
  narratorChosen,
  narratorDownload,
  narratorFailure,
  narratorReady,
  narratorState,
  narratorVoice,
  onNarratorChange,
  prepareNarration,
  speak,
  warmNarrator,
} from "./narrator"

export function useNarratorVoice(): NarratorVoice | null {
  return useSyncExternalStore(onNarratorChange, narratorVoice, () => null)
}

// Where the narrator stands, for the setting, the story panel's speaker and the offer on the way in. A voice that
// ships with the app or comes from a host (no `download`) is only ever off, ready or failed: its loading shows nothing.
// A voice that is a download, as the website's is, also says when the browser cannot run it, and how its download goes:
// "preparing" is the pause after the last byte, while the graphics card is made ready.
export type NarratorPhase = "off" | "unsupported" | "downloading" | "preparing" | "ready" | "failed"
export type NarratorSetup = {
  available: boolean
  voice: NarratorVoice | null
  phase: NarratorPhase
  // Why it failed: it never loaded, or it loaded and then went quiet.
  failure: "load" | "stall" | null
  // Only for a voice that is a download: its size, how much has come in (0 to 1), whether this browser already keeps
  // it, and whether the player is on a phone or saving data, where it is never pushed.
  download: { megabytes: number; share: number | null; cached: boolean; metered: boolean } | null
  // Whether to ask the player on the way in. "pending" until the browser has said whether it can run the voice.
  offer: "none" | "pending" | "ask"
  // The voice has just become ready, for a line that says so and then goes.
  fresh: boolean
}

const FRESH_MS = 6000
const noShare = () => null
const never = () => () => {}

export function useNarratorSetup(): NarratorSetup {
  const voice = useNarratorVoice()
  const available = useSyncExternalStore(onNarratorChange, narratorAvailable, () => false)
  const state = useSyncExternalStore(onNarratorChange, narratorState, () => "cold" as const)
  const failure = useSyncExternalStore(onNarratorChange, narratorFailure, () => null)
  const chosen = useSyncExternalStore(onNarratorChange, narratorChosen, () => true)
  const dl = useSyncExternalStore(onNarratorChange, narratorDownload, () => null)
  const share = useSyncExternalStore(dl?.onShare ?? never, dl?.share ?? noShare, noShare)
  const [supported, setSupported] = useState<boolean | null>(null)
  const [cached, setCached] = useState(false)
  const [metered, setMetered] = useState(false)
  useEffect(() => {
    setSupported(null)
    if (!dl) return
    let live = true
    void dl.supported().then((ok) => live && setSupported(ok))
    setMetered(Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) || matchMedia("(pointer: coarse)").matches)
    return () => {
      live = false
    }
  }, [dl])
  // Asked again once the voice is ready, as it has just been kept.
  const ready = state === "ready"
  useEffect(() => {
    setCached(false)
    if (!dl) return
    let live = true
    void dl.cached().then((ok) => live && setCached(ok))
    return () => {
      live = false
    }
  }, [dl, ready])
  const [fresh, setFresh] = useState(false)
  const was = useRef(state)
  useEffect(() => {
    const before = was.current
    was.current = state
    if (before !== "loading" || state !== "ready") {
      setFresh(false)
      return
    }
    setFresh(true)
    const t = setTimeout(() => setFresh(false), FRESH_MS)
    return () => clearTimeout(t)
  }, [state])

  const phase: NarratorPhase = !dl
    ? !voice
      ? "off"
      : state === "failed"
        ? "failed"
        : "ready"
    : supported === false
      ? "unsupported"
      : !voice
        ? "off"
        : state === "failed"
          ? "failed"
          : state === "ready"
            ? "ready"
            : cached || (share !== null && share >= 0.995)
              ? "preparing"
              : "downloading"
  const offer = dl && !chosen && !metered ? (supported === null ? "pending" : supported ? "ask" : "none") : "none"
  return { available, voice, phase, failure, download: dl ? { megabytes: dl.megabytes, share, cached, metered } : null, offer, fresh }
}

export type NarratorStatus = "off" | "waiting" | "speaking" | "done"
export type Narrated = { status: NarratorStatus; sentence: number }
// How much of the paragraph on screen has been heard, 0 to 1.
export type Heard = Narrated & { mouth: NonNullable<Speaking["mouth"]>; progress: () => number }

// A paragraph to ready before it is reached, with whoever is quoted in it.
export type Upcoming = { text: string; speaker?: SpeakerVoice }

// Reads the paragraph on screen aloud, and readies those to come, also while a dice card shows and nothing is read. "waiting" until its first words are heard, as a
// sentence can take a moment to make, then "speaking" with the sentence being heard, by its place in sentences(text),
// and "done" once they all have. "off" when nothing is read: the narrator is off, there is no sound, or the voice is
// still loading, in which case reading starts with the first paragraph after it has. `speaker` is the resolved voice id
// (or legacy gender cue) of whoever is quoted, whose words are said in their voice.
// `paused` holds the words where they are, and they go on from there once it is let go.
export function useNarrator({
  key,
  text,
  upcoming,
  on,
  speaker,
  pan,
  paused = false,
}: {
  key: string
  text: string | undefined
  upcoming?: readonly Upcoming[]
  on: boolean
  speaker?: SpeakerVoice
  pan?: () => number
  paused?: boolean
}): Heard {
  const voice = useNarratorVoice()
  const ready = useSyncExternalStore(onNarratorChange, narratorReady, () => false)
  const [heard, setHeard] = useState<{ key: string } & Narrated>({ key: "", status: "off", sentence: -1 })
  const ahead = JSON.stringify(upcoming ?? [])
  const panRef = useRef(pan)
  panRef.current = pan
  const pausedRef = useRef(paused)
  pausedRef.current = paused
  const reading = useRef<{ key: string; speaking: Speaking } | null>(null)
  const keyRef = useRef(key)
  keyRef.current = key
  const [mouth] = useState(() => () => reading.current?.key === keyRef.current ? reading.current.speaking.mouth?.() : undefined)
  const [progress] = useState(() => () => (reading.current?.key === keyRef.current ? reading.current.speaking.progress() : 0))

  useEffect(() => {
    if (voice) warmNarrator()
  }, [voice])

  useEffect(() => {
    if (!on || !voice || !text || !ready) {
      setHeard({ key, status: "off", sentence: -1 })
      return
    }
    let live = true
    const speaking = speak(
      text,
      voice,
      (sentence) => live && setHeard({ key, status: "speaking", sentence }),
      speaker,
      panRef.current ? () => panRef.current?.() ?? 0 : undefined
    )
    if (!speaking) {
      setHeard({ key, status: "off", sentence: -1 })
      return
    }
    reading.current = { key, speaking }
    if (pausedRef.current) speaking.pause()
    setHeard({ key, status: "waiting", sentence: -1 })
    void speaking.done.then((heard) => live && setHeard({ key, status: heard ? "done" : "off", sentence: -1 }))
    return () => {
      live = false
      speaking.stop()
      if (reading.current?.speaking === speaking) reading.current = null
    }
  }, [key, text, on, voice, speaker, ready])

  // After the effect above, so the words on screen are asked for first. New paragraphs can come in while one is read.
  useEffect(() => {
    if (!on || !voice || !ready) return
    const prefetch = new AbortController()
    for (const each of JSON.parse(ahead) as Upcoming[]) prepareNarration(each.text, voice, each.speaker, prefetch.signal)
    return () => prefetch.abort()
  }, [key, ahead, on, voice, ready])

  useEffect(() => {
    if (paused) reading.current?.speaking.pause()
    else reading.current?.speaking.resume()
  }, [paused])

  if (heard.key === key) return { status: heard.status, sentence: heard.sentence, progress, mouth }
  // A new paragraph, before the effect above has started reading it: waiting, so nothing is shown ahead of the words.
  return { status: on && voice && text && ready ? "waiting" : "off", sentence: -1, progress, mouth }
}
