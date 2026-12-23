import type { VRBoardButton, VRBoardState } from "@d20/stage"
import type { CardMode, CardTarget } from "@d20/ui/stage/prompt-card"
import { keptDie, type RollView } from "@d20/ui/stage/roll-view"
import { useCallback, useEffect, useRef, useState } from "react"

export interface VRVoiceState {
  supported: boolean
  listening: boolean
  transcript: string
  error: string | null
  start: () => void
  stop: () => void
  clear: () => void
}

interface SpeechRecognitionResultLike {
  isFinal: boolean
  0: { transcript: string }
}

interface SpeechRecognitionEventLike {
  resultIndex: number
  results: ArrayLike<SpeechRecognitionResultLike>
}

interface SpeechRecognitionLike {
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

function getSpeechCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null
  const w = window as unknown as { SpeechRecognition?: SpeechRecognitionCtor; webkitSpeechRecognition?: SpeechRecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

/** Lightweight Web Speech push-to-talk for speaking custom actions inside Quest Browser. */
export function useVRVoice(): VRVoiceState {
  const [supported] = useState(() => getSpeechCtor() !== null)
  const [listening, setListening] = useState(false)
  const [transcript, setTranscript] = useState("")
  const [error, setError] = useState<string | null>(null)
  const recRef = useRef<SpeechRecognitionLike | null>(null)

  const stop = useCallback(() => {
    try {
      recRef.current?.stop()
    } catch {
      // Already stopped.
    }
    setListening(false)
  }, [])

  const clear = useCallback(() => {
    setTranscript("")
    setError(null)
  }, [])

  const start = useCallback(() => {
    const Ctor = getSpeechCtor()
    if (!Ctor) {
      setError("Voice input is not available in this browser.")
      return
    }
    try {
      recRef.current?.abort()
    } catch {
      // Ignore.
    }
    const rec = new Ctor()
    rec.lang = "en-US"
    rec.interimResults = true
    rec.continuous = false
    rec.onresult = (e) => {
      let text = ""
      for (let i = 0; i < e.results.length; i++) {
        text += e.results[i][0].transcript
      }
      setTranscript(text.trim())
    }
    rec.onerror = (e) => {
      setListening(false)
      setError(e.error === "not-allowed" ? "Microphone permission denied." : "Could not hear voice input.")
    }
    rec.onend = () => {
      setListening(false)
    }
    recRef.current = rec
    setError(null)
    setTranscript("")
    setListening(true)
    try {
      rec.start()
    } catch {
      setListening(false)
      setError("Could not start microphone.")
    }
  }, [])

  useEffect(() => {
    return () => {
      try {
        recRef.current?.abort()
      } catch {
        // Ignore.
      }
    }
  }, [])

  return { supported, listening, transcript, error, start, stop, clear }
}

export interface VRPlayInput {
  adventureTitle: string
  sceneTitle: string
  combatRound?: number
  reading: boolean
  paragraphText?: string
  paragraphIndex: number
  paragraphCount: number
  paragraphRoll?: RollView
  mode: CardMode | null
  actorName?: string
  held?: { actorName: string; dice: number[]; modifier: number; dc: number; skill: string; mode?: "advantage" | "disadvantage" }
  result?: RollView
  busy?: boolean
  ended?: boolean
  reaction?: { heroName: string; label: string }
  replyTarget?: CardTarget | null
  draft?: string
  voice: { supported: boolean; listening: boolean; transcript: string; error: string | null }
}

function signed(n: number) {
  return n >= 0 ? `+${n}` : `${n}`
}

function short(text: string, max = 38) {
  const clean = text.trim().replace(/\s+/g, " ")
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trimEnd()}…`
}

function summarizeRoll(roll: RollView): string {
  const verdict = roll.critical ? "Critical Hit!" : roll.success ? "Success" : "Failed"
  const parts = [`${roll.character}: ${roll.check} · ${roll.total} vs ${roll.dc} (${verdict})`]
  if (roll.taken !== undefined) parts.push(`${roll.taken} damage`)
  return parts.join(" · ")
}

const FOOTER = "Trigger: Pick · A/X: Confirm · Grip: Hide panel · Stick: Turn / Views"

/** Maps live StagePlay state into the floating 3D VR board shown inside the headset. */
export function buildVRBoard(input: VRPlayInput): VRBoardState {
  const roundPrefix = input.combatRound ? `Round ${input.combatRound} · ` : ""

  // 1. Reaction prompt (time-sensitive)
  if (input.reaction) {
    return {
      eyebrow: `Reaction · ${input.reaction.heroName}`,
      title: input.reaction.label,
      body: "Choose whether to use your reaction before the round continues.",
      footer: FOOTER,
      urgent: true,
      primaryId: "react:yes",
      buttons: [
        { id: "react:yes", label: "Use Reaction", variant: "primary" },
        { id: "react:no", label: "Pass" },
      ],
    }
  }

  // 2. Reading narration
  if (input.reading && input.paragraphText) {
    const isLast = input.paragraphIndex >= input.paragraphCount - 1
    const buttons: VRBoardButton[] = [{ id: "read:next", label: isLast ? "Continue" : "Next", variant: "primary" }]
    if (input.paragraphIndex > 0) buttons.push({ id: "read:back", label: "Previous" })
    if (!isLast) buttons.push({ id: "read:skip", label: "Skip to Action", variant: "subtle" })
    buttons.push({ id: "vr:leave", label: "Leave VR", variant: "subtle" })
    return {
      eyebrow: `${roundPrefix}${input.sceneTitle} · ${input.paragraphIndex + 1} / ${Math.max(1, input.paragraphCount)}`,
      title: input.sceneTitle || input.adventureTitle,
      badge: input.paragraphRoll ? summarizeRoll(input.paragraphRoll) : undefined,
      body: input.paragraphText,
      footer: FOOTER,
      primaryId: "read:next",
      buttons,
    }
  }

  // 3. Dice roll (pending, resolving, or resolved)
  if (input.mode?.kind === "roll") {
    const r = input.mode.roll
    if (input.held && input.result) {
      const verdict = input.result.critical ? "Critical!" : input.result.success ? "Success!" : "Failed"
      return {
        eyebrow: `${input.held.actorName} · ${r.skill}`,
        title: `${verdict} (${input.result.total} vs ${input.held.dc})`,
        badge: `Natural ${input.result.natural} ${signed(input.held.modifier)} = ${input.result.total}`,
        body: input.result.taken !== undefined ? `Dealt ${input.result.taken} damage.` : "Ready to continue the story.",
        footer: FOOTER,
        urgent: true,
        primaryId: "roll:continue",
        buttons: [
          { id: "roll:continue", label: "Continue", variant: "primary" },
          { id: "vr:leave", label: "Leave VR", variant: "subtle" },
        ],
      }
    }
    if (input.held) {
      const die = keptDie(input.held.mode, input.held.dice)
      return {
        eyebrow: `${input.held.actorName} · ${r.skill}`,
        title: `Rolled ${die} ${signed(input.held.modifier)} = ${die + input.held.modifier}`,
        badge: `Against ${r.kind === "attack" ? "AC" : "DC"} ${input.held.dc}`,
        body: "Waiting for the Game Master to resolve the roll…",
        footer: FOOTER,
        buttons: [{ id: "vr:leave", label: "Leave VR", variant: "subtle" }],
      }
    }
    const modeTag = r.mode ? ` · ${r.mode === "advantage" ? "Advantage" : "Disadvantage"}` : ""
    const targetLabel = r.target ? ` vs ${r.target}` : ""
    return {
      eyebrow: `${input.actorName ?? "Your Hero"} · ${r.kind === "attack" ? "Attack Roll" : r.kind === "death" ? "Death Save" : "Check"}`,
      title: `${r.skill}${targetLabel}`,
      badge: `${r.kind === "attack" ? "AC" : "DC"} ${r.dc} · Modifier ${signed(r.modifier)}${modeTag}`,
      body: r.reasons?.length ? r.reasons.join(" · ") : "Press A or pull the trigger on Roll d20 to make your roll.",
      footer: FOOTER,
      urgent: true,
      primaryId: "roll:throw",
      buttons: [
        { id: "roll:throw", label: "Roll d20", variant: "primary" },
        { id: "vr:leave", label: "Leave VR", variant: "subtle" },
      ],
    }
  }

  // 4. Player decision (hold)
  if (input.mode?.kind === "hold") {
    const lastLine = input.mode.recent?.at(-1)
    const recentText = lastLine ? (lastLine.speaker ? `${lastLine.speaker.name}: ${lastLine.text}` : lastLine.text) : undefined
    const suggestions = Array.isArray(input.mode.suggestions) ? input.mode.suggestions : []

    // Voice listening or ready to send
    if (input.voice.listening) {
      return {
        eyebrow: `${input.actorName ?? "Your Turn"} · Listening`,
        title: "Speak your action…",
        badge: input.voice.transcript ? `"${input.voice.transcript}"` : "Microphone active",
        body: recentText,
        footer: FOOTER,
        urgent: true,
        primaryId: "voice:stop",
        buttons: [
          { id: "voice:stop", label: "Stop Listening", variant: "primary" },
          { id: "voice:clear", label: "Cancel", variant: "subtle" },
        ],
      }
    }

    if (input.voice.transcript) {
      return {
        eyebrow: `${input.actorName ?? "Your Turn"} · Voice Action`,
        title: input.mode.prompt,
        badge: `"${input.voice.transcript}"`,
        body: input.replyTarget ? `Target: ${input.replyTarget.label}` : recentText,
        footer: FOOTER,
        urgent: true,
        primaryId: "voice:send",
        buttons: [
          { id: "voice:send", label: `Send: ${short(input.voice.transcript, 24)}`, variant: "primary" },
          { id: "voice:start", label: "Speak Again" },
          { id: "voice:clear", label: "Clear", variant: "subtle" },
          { id: "vr:leave", label: "Leave VR", variant: "subtle" },
        ],
      }
    }

    const buttons: VRBoardButton[] = []
    let primaryId: string | undefined

    if (input.replyTarget && input.draft?.trim()) {
      buttons.push({ id: "draft:send", label: short(input.draft, 34), variant: "primary" })
      primaryId = "draft:send"
    }

    const maxSuggestions = buttons.length > 0 ? 3 : 4
    if (suggestions.length > 0) {
      suggestions.slice(0, maxSuggestions).forEach((s, idx) => {
        buttons.push({
          id: `suggest:${idx}`,
          label: short(s.label || s.text, 34),
          variant: idx === 0 && !primaryId ? "primary" : "default",
        })
      })
      if (!primaryId) primaryId = "suggest:0"
    } else if (input.mode.suggestions === "loading") {
      buttons.push({ id: "suggest:loading", label: "Loading suggestions…", disabled: true })
    }

    if (input.voice.supported) {
      buttons.push({ id: "voice:start", label: "Speak Action" })
    }
    if (input.replyTarget) {
      buttons.push({ id: "target:clear", label: "Clear Target", variant: "subtle" })
    } else {
      buttons.push({ id: "vr:leave", label: "Leave VR", variant: "subtle" })
    }

    const badge = input.voice.error
      ? input.voice.error
      : input.replyTarget
        ? `Target: ${input.replyTarget.label}`
        : undefined

    return {
      eyebrow: `${roundPrefix}${input.actorName ?? input.sceneTitle}`,
      title: input.mode.prompt,
      badge,
      body: recentText,
      footer: FOOTER,
      urgent: true,
      primaryId,
      buttons: buttons.slice(0, 6),
    }
  }

  // 5. Adventure ended
  if (input.ended && !input.busy) {
    return {
      eyebrow: "The End",
      title: input.adventureTitle,
      body: "You reached the end of this adventure.",
      footer: FOOTER,
      primaryId: "vr:leave",
      buttons: [{ id: "vr:leave", label: "Leave VR", variant: "primary" }],
    }
  }

  // 6. Thinking / waiting on GM or other players
  const note =
    input.mode?.kind === "thinking"
      ? input.mode.who
        ? `${input.mode.who.name} is acting…`
        : input.mode.note || "The Game Master is thinking…"
      : "Waiting for the next beat…"

  return {
    eyebrow: `${roundPrefix}${input.sceneTitle || input.adventureTitle}`,
    title: note,
    body: "Look around the scene while the next moment unfolds.",
    footer: FOOTER,
    buttons: [{ id: "vr:leave", label: "Leave VR", variant: "subtle" }],
  }
}
