"use client"

import { type RefObject, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react"
import { duck } from "./engine"

// Speaking into a text field, by the browser's own speech recognition. It costs nothing and needs no download. The
// browser decides where the words are worked out: Safari and the Mac app use Apple's, Chrome uses Google's.

interface SpeechRecognitionEventLike {
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>
}

export interface SpeechRecognitionLike {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((e: SpeechRecognitionEventLike) => void) | null
  onerror: ((e: { error?: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike

export function speechRecognition(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null
  const w = window as unknown as { SpeechRecognition?: SpeechRecognitionCtor; webkitSpeechRecognition?: SpeechRecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

// A page whose Permissions-Policy names no microphone is refused without the player being asked.
export function microphoneAllowed(): boolean {
  if (typeof document === "undefined") return false
  const policy = (document as unknown as { featurePolicy?: { allowsFeature: (name: string) => boolean } }).featurePolicy
  return policy?.allowsFeature("microphone") ?? true
}

// What the browser answers when there is no microphone to be had, however often it is asked.
export const NO_MICROPHONE = new Set(["not-allowed", "service-not-allowed", "audio-capture"])

// The player's own English, for their accent and spelling. The game is in English, so any other language hears American.
export const speechLang = () => (navigator.language?.startsWith("en") ? navigator.language : "en-US")

/** Spoken words set between what the field already held, with a space wherever two words would touch. */
export function placeSpeech(before: string, spoken: string, after: string, limit = Infinity): { text: string; caret: number } {
  const words = spoken.replace(/\s+/g, " ").trim()
  const lead = before && !/\s$/.test(before) ? " " : ""
  const trail = after && !/^[\s.,!?;:”’)]/.test(after) ? " " : ""
  const room = Math.max(0, limit - before.length - after.length - lead.length - trail.length)
  const fitted = words.slice(0, room)
  if (!fitted) return { text: before + after, caret: before.length }
  const head = before + lead + fitted
  return { text: head + trail + after, caret: head.length }
}

const never = () => () => {}
// Only one field listens at a time.
let stopOther: (() => void) | null = null

export type SpeechField = HTMLTextAreaElement | HTMLInputElement

export function useSpeechInput({ field, value, onChange, disabled, onProblem }: {
  field: RefObject<SpeechField | null>
  value: string
  onChange: (text: string) => void
  disabled?: boolean
  onProblem: (message: string) => void
}) {
  // False on the server and in the first render, so the button never differs between the two.
  const supported = useSyncExternalStore(never, () => speechRecognition() !== null && microphoneAllowed(), () => false)
  const [listening, setListening] = useState(false)
  const session = useRef<{ stop: () => void; cancel: () => void; ours: (text: string) => boolean } | null>(null)
  const latest = useRef({ onChange, onProblem })
  useEffect(() => {
    latest.current = { onChange, onProblem }
  })

  const start = useCallback(() => {
    const Recognition = speechRecognition()
    const el = field.current
    if (!Recognition || !el) return
    stopOther?.()
    // Words go in at the caret, over anything selected.
    const before = el.value.slice(0, el.selectionStart ?? el.value.length)
    const after = el.value.slice(el.selectionEnd ?? el.value.length)
    const limit = el.maxLength > 0 ? el.maxLength : Infinity
    const release = duck()
    const rec = new Recognition()
    const began = el.value
    const written = new Set<string>()
    let over = false
    const finish = () => {
      if (over) return
      over = true
      release()
      if (stopOther === cancel) stopOther = null
      if (session.current?.cancel === cancel) session.current = null
      setListening(false)
    }
    const cancel = () => {
      finish()
      rec.abort()
    }
    rec.lang = speechLang()
    rec.interimResults = true
    rec.continuous = true
    rec.onresult = (e) => {
      if (over) return
      const spoken = Array.from(e.results, (r) => r[0].transcript.trim()).join(" ")
      if (!spoken.trim()) return
      const { text, caret } = placeSpeech(before, spoken, after, limit)
      written.add(text)
      latest.current.onChange(text)
      requestAnimationFrame(() => {
        if (el.value !== text) return
        el.setSelectionRange(caret, caret)
        if (!after) el.scrollTop = el.scrollHeight
      })
    }
    rec.onerror = (e) => {
      if (over || e.error === "aborted") return
      if (e.error === "service-not-allowed") latest.current.onProblem("Speech recognition isn’t available. Check that dictation is on in your system settings.")
      else if (NO_MICROPHONE.has(e.error ?? "")) latest.current.onProblem("The microphone is off. Allow it for D20 Adventures in your browser or system settings.")
      else if (e.error === "no-speech") latest.current.onProblem("No speech was heard.")
      else latest.current.onProblem("Speech could not be heard just now. Try again, or type instead.")
      finish()
    }
    rec.onend = finish
    session.current = { stop: () => rec.stop(), cancel, ours: (text) => (written.size ? written.has(text) : text === began) }
    stopOther = cancel
    setListening(true)
    try {
      rec.start()
    } catch {
      finish()
      latest.current.onProblem("The microphone could not start.")
    }
  }, [field])

  // The player typed, picked a suggestion or sent the text: their words stand, and later speech must not overwrite them.
  useEffect(() => {
    const s = session.current
    if (s && (disabled || !s.ours(value))) s.cancel()
  }, [value, disabled])
  useEffect(() => () => session.current?.cancel(), [])

  const toggle = useCallback(() => {
    // Stopping still lets the last words arrive.
    if (session.current) session.current.stop()
    else start()
  }, [start])

  return { supported, listening, toggle }
}
