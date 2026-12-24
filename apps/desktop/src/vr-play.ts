import type { VRBoardButton, VRBoardLook, VRBoardState, VRBoardTab, VRCameraMode, VRStanding } from "@d20/stage"
import { VIEW_SLOTS } from "@d20/stage/vr-board"
import type { VoteStance } from "@d20/gm-core/host/conversation-votes"
import type { CardMode, CardTarget } from "@d20/ui/stage/prompt-card"
import { keptDie, type RollView } from "@d20/ui/stage/roll-view"
import { BookOpen, ChevronLeft, ChevronRight, ChevronsRight, Eye, Gamepad2, MessageSquare, Play, Users } from "@d20/ui/pen-icons"
import { titleCase } from "@d20/ui/utils"
import { useCallback, useEffect, useRef, useState } from "react"

export type VRTabId = "play" | "party" | "chat" | "journal" | "controls"

const PAUSE = "M8.6 5.2c.1 4.5-.1 9 0 13.6M15.5 5.1c-.1 4.6.1 9.1 0 13.7"

/** The game's faces and textures for the panel, read off the page, since the site and the app name them differently. */
export function panelLook(): VRBoardLook {
  const probe = document.body.appendChild(document.createElement("span"))
  const styled = (className: string) => {
    probe.className = className
    return getComputedStyle(probe)
  }
  const texture = (className: string) => styled(className).backgroundImage.match(/url\("?(.+?)"?\)/)?.[1]
  const look = {
    display: styled("font-display").fontFamily,
    serif: styled("font-serif").fontFamily,
    sans: styled("font-sans").fontFamily,
    paper: texture("stage-grain"),
    grain: texture("tex-buried"),
  }
  probe.remove()
  return look
}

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

// A page whose Permissions-Policy names no microphone, as the site's does, is refused without the player being asked.
function microphoneAllowed(): boolean {
  if (typeof document === "undefined") return false
  const policy = (document as unknown as { featurePolicy?: { allowsFeature: (name: string) => boolean } }).featurePolicy
  return policy?.allowsFeature("microphone") ?? true
}

// What the browser answers when there is no microphone to be had, however often it is asked.
const NO_MICROPHONE = new Set(["not-allowed", "service-not-allowed", "audio-capture"])

/** Lightweight Web Speech push-to-talk for speaking custom actions or table chat inside Quest Browser. */
export function useVRVoice(): VRVoiceState {
  const [supported, setSupported] = useState(() => getSpeechCtor() !== null && microphoneAllowed())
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
      // Voice is only ever an extra. Refused once, its button goes and the moves on the panel are left.
      if (NO_MICROPHONE.has(e.error ?? "")) return setSupported(false)
      setError("Could not hear voice input.")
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

export interface VRHeroSummary {
  id: string
  name: string
  role: string
  hp?: string
  ac?: number
  conditions?: string[]
  portrait?: string
  active?: boolean
}

export interface VRJournalEntry {
  title: string
  text: string
}

export interface VRChatLine {
  from: string
  text: string
}

export interface VRListenState {
  speakerId: string
  speakerName: string
  targetLabel?: string
  myStance?: VoteStance
  canVote: boolean
  canStepIn: boolean
}

export interface VRListenable {
  heroId: string
  heroName: string
  targetLabel?: string
}

// Moves for a hero with none suggested, so there is always one to point at: a headset has no keyboard.
export const BASIC_MOVES = {
  fight: [
    { label: "Attack the Nearest Foe", text: "I attack the nearest enemy." },
    { label: "Dodge", text: "I take the Dodge action and watch for an opening." },
    { label: "Fall Back", text: "I move away from the enemy to a safer spot." },
  ],
  explore: [
    { label: "Look Around", text: "I look around carefully." },
    { label: "Listen and Wait", text: "I keep still and listen." },
    { label: "Press On", text: "I press on." },
  ],
} as const

export interface VRPlayInput {
  tab: VRTabId
  adventureTitle: string
  sceneTitle: string
  combatRound?: number
  turnOrder?: string[]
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
  canSkipTurn?: boolean
  reaction?: { heroName: string; label: string }
  hitDice?: { heroName: string; remaining: number }
  replyTarget?: CardTarget | null
  draft?: string
  // The suggested moves failed or are long in coming, so the basic ones stand in.
  basicMoves?: boolean
  canRetrySuggestions?: boolean
  // Why the last action was not taken. The page shows it too, but a headset does not show the page.
  problem?: string | null
  voice: { supported: boolean; listening: boolean; transcript: string; error: string | null }
  party: VRHeroSummary[]
  chatEnabled?: boolean
  chatLines?: VRChatLine[]
  listening?: VRListenState | null
  listenables?: VRListenable[]
  objective?: string
  journalEntries: VRJournalEntry[]
  journalIndex: number
  cameraMode: VRCameraMode
  narratorOn: boolean
  narratorAvailable: boolean
  soundOn: boolean
  views: { id: string; label: string }[]
  // Which screenful of views is up, where there are more than fit.
  viewPage?: number
  // Where the player stands: a view by its place in `views`, the story's own camera, or a spot they walked to.
  view?: VRStanding
  paused?: boolean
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

// The menu at the card's top. The card itself is Play, so a lit button goes back to it.
function buildTabs(active: VRTabId, chatEnabled: boolean): VRBoardTab[] {
  const tabs = [
    { id: "party", label: "Party", icon: Users.d },
    ...(chatEnabled ? [{ id: "chat", label: "Chat", icon: MessageSquare.d }] : []),
    { id: "journal", label: "Journal", icon: BookOpen.d },
    { id: "controls", label: "Controls", icon: Gamepad2.d },
  ]
  return tabs.map((t) => (t.id === active ? { ...t, id: "tab:back", label: "Back to Play", active: true } : { ...t, id: `tab:${t.id}` }))
}

function heroLine(hero: VRHeroSummary): string {
  return [hero.hp, hero.ac !== undefined ? `AC ${hero.ac}` : undefined, hero.conditions?.slice(0, 2).join(", ")].filter(Boolean).join(" · ")
}

// The way back to the story's own camera, then the views of the scene, a page at a time where they do not all fit.
function viewButtons({ views, viewPage = 0, view }: VRPlayInput): VRBoardButton[] {
  if (!views.length) return []
  const paged = views.length > VIEW_SLOTS - 1
  const fits = paged ? VIEW_SLOTS - 2 : VIEW_SLOTS - 1
  const from = (viewPage % Math.ceil(views.length / fits)) * fits
  return [
    { id: "ctrl:director", label: "Follow the Story", icon: Eye.d, active: view === "story" },
    ...views.slice(from, from + fits).map((v, i) => ({
      id: `view:${v.id}`,
      label: titleCase(v.label),
      mark: String(from + i + 1).padStart(2, "0"),
      active: view === from + i,
    })),
    ...(paged ? [{ id: "views:more", label: "More Views", icon: ChevronsRight.d }] : []),
  ]
}

/** Maps live StagePlay state into the tabbed floating 3D VR board shown inside the headset. */
export function buildVRBoard(input: VRPlayInput): VRBoardState {
  const hero = input.party.find((h) => h.active) ?? input.party[0]
  const board = currentTab(input)
  board.hero = hero ? { name: hero.name, line: heroLine(hero), portrait: hero.portrait } : { name: input.adventureTitle }
  if (input.tab === "play") board.views = viewButtons(input)
  else board.flushLeft = true
  if (input.cameraMode === "tabletop" && hero) board.sheet = hero
  return board
}

function currentTab(input: VRPlayInput): VRBoardState {
  const tabletop = input.cameraMode === "tabletop"
  const tabs = buildTabs(input.tab, Boolean(input.chatEnabled))
  const roundPrefix = input.combatRound ? `Round ${input.combatRound} · ` : ""

  // ── CHAT TAB (Hosted Table Chat) ──
  if (input.tab === "chat" && input.chatEnabled) {
    const recentChat = (input.chatLines ?? []).slice(-4)
    const body = recentChat.length
      ? recentChat.map((line) => `${line.from}: ${line.text}`).join("\n")
      : "No table chat yet. Speak a message or send a quick reply to your party."

    if (input.voice.listening) {
      return {
        tabs,
        eyebrow: "Table Chat · Listening",
        title: "Speak Your Message…",
        badge: input.voice.transcript ? `“${input.voice.transcript}”` : "Microphone active",
        body,
        primaryId: "voice:stop",
        buttons: [
          { id: "voice:stop", label: "Stop Listening", variant: "primary" },
          { id: "voice:clear", label: "Cancel", variant: "subtle" },
        ],
      }
    }

    if (input.voice.transcript) {
      return {
        tabs,
        eyebrow: "Table Chat · Voice Message",
        title: "Send to Table Chat?",
        badge: `“${input.voice.transcript}”`,
        body,
        primaryId: "chat:sendvoice",
        buttons: [
          { id: "chat:sendvoice", label: `Send: ${short(input.voice.transcript, 24)}`, variant: "primary" },
          { id: "voice:start", label: "Speak Again" },
          { id: "voice:clear", label: "Clear", variant: "subtle" },
          { id: "tab:play", label: "Back to Play", variant: "subtle" },
        ],
      }
    }

    const buttons: VRBoardButton[] = []
    if (input.voice.supported) {
      buttons.push({ id: "voice:start", label: "Speak Message", variant: "primary" })
    }
    buttons.push(
      { id: "chat:quick:Ready!", label: "“Ready!”" },
      { id: "chat:quick:Nice roll!", label: "“Nice roll!”" },
      { id: "chat:quick:Wait up a moment", label: "“Wait up”" },
      { id: "chat:quick:Let's check it out", label: "“Let’s check it out”" },
      { id: "tab:play", label: "Back to Play", variant: "subtle" }
    )
    return {
      tabs,
      eyebrow: "Table Chat",
      title: recentChat.length ? `Latest Messages (${input.chatLines?.length ?? 0})` : "Table Chat",
      badge: input.voice.error ?? undefined,
      body,
      buttons: buttons.slice(0, 6),
    }
  }

  // ── PARTY TAB ──
  if (input.tab === "party") {
    const lines = input.party.map((h) => {
      const stats = heroLine(h)
      return `${h.name} (${h.role})${stats ? ` · ${stats}` : ""}`
    })
    const buttons: VRBoardButton[] = []
    if (input.listenables?.length) {
      const first = input.listenables[0]
      buttons.push({ id: `listen:start:${first.heroId}`, label: `Listen In: ${first.heroName}`, variant: "primary" })
    }
    input.party.slice(0, buttons.length ? 3 : 4).forEach((h) => {
      buttons.push({
        id: `party:pick:${h.id}`,
        label: h.active ? `${h.name} (Active)` : `Focus ${h.name}`,
        variant: h.active && !buttons.length ? "primary" : "default",
      })
    })
    buttons.push({ id: "tab:play", label: "Back to Play", variant: "subtle" })
    return {
      tabs,
      eyebrow: "Party Roster",
      title: input.party.length ? `${input.party.length} in Party` : "Party",
      badge: input.turnOrder?.length ? `Turn Order: ${input.turnOrder.slice(0, 5).join(" → ")}` : undefined,
      body: lines.length ? lines.join("\n") : "No party members on stage yet.",
      buttons: buttons.slice(0, 6),
    }
  }

  // ── JOURNAL TAB ──
  if (input.tab === "journal") {
    const count = input.journalEntries.length
    const idx = Math.max(0, Math.min(input.journalIndex, Math.max(0, count - 1)))
    const entry = input.journalEntries[idx]
    const buttons: VRBoardButton[] = []
    if (idx > 0) buttons.push({ id: "journal:prev", label: "Earlier Turn" })
    if (idx < count - 1) buttons.push({ id: "journal:next", label: "Later Turn" })
    buttons.push({ id: "tab:play", label: "Back to Play", variant: "primary" })
    return {
      tabs,
      eyebrow: count ? `Story Log · ${idx + 1} / ${count}` : "Journal",
      title: entry?.title || input.sceneTitle || input.adventureTitle,
      badge: input.objective ? `Objective: ${input.objective}` : undefined,
      body: entry?.text || "The adventure has just begun.",
      buttons: buttons.slice(0, 6),
    }
  }

  // ── CONTROLS TAB ──
  if (input.tab === "controls") {
    const buttons: VRBoardButton[] = [
      { id: "ctrl:tabletop", label: tabletop ? "Return to Life Size" : "Tabletop Diorama", variant: "primary" },
    ]
    if (!tabletop) {
      buttons.push({ id: "ctrl:camera", label: input.cameraMode === "fixed" ? "Camera: Stay Put" : "Camera: Follow the Story" })
    }
    if (input.narratorAvailable) {
      buttons.push({ id: "ctrl:narrator", label: input.narratorOn ? "Narrator Voice: On" : "Narrator Voice: Off" })
    }
    buttons.push({ id: "ctrl:sound", label: input.soundOn ? "Sound: On" : "Sound: Muted" })
    buttons.push({ id: "vr:leave", label: "Leave VR", variant: "subtle" }, { id: "tab:play", label: "Back to Play", variant: "subtle" })
    return {
      tabs,
      eyebrow: "VR Settings & Camera",
      title: "Headset Controls",
      badge: tabletop ? "Tabletop Diorama" : input.cameraMode === "fixed" ? "Stay Put keeps you in place between shots." : "Follow the Story fades from shot to shot.",
      body: tabletop
        ? "Pan with the left stick. Push the right stick sideways to rotate or up and down to zoom. Press B or Y to recenter the table.\nPoint and pull the trigger to choose a figure or place. Press Grip to hide or show this panel."
        : "Walk with the left stick. Use the right stick to turn or change views.\nPress Grip to hide or show this panel. Hold Grip on it, or drag it by any empty part, to move it. The stick then brings it nearer or sizes it.",
      buttons,
    }
  }

  // ── PLAY TAB ──

  // 1. Reaction prompt (time-sensitive)
  if (input.reaction) {
    return {
      tabs,
      eyebrow: `Reaction · ${input.reaction.heroName}`,
      title: input.reaction.label,
      body: "Choose whether to use your reaction before the round continues.",
      urgent: true,
      primaryId: "react:yes",
      buttons: [
        { id: "react:yes", label: "Use Reaction", variant: "primary" },
        { id: "react:no", label: "Pass" },
      ],
    }
  }

  // 2. Short Rest Hit Dice prompt
  if (input.hitDice) {
    return {
      tabs,
      eyebrow: `Short Rest · ${input.hitDice.heroName}`,
      title: `Spend Hit Dice (${input.hitDice.remaining} left)`,
      body: "Recover hit points during the short rest, or continue on.",
      urgent: true,
      primaryId: "hitdice:spend",
      buttons: [
        { id: "hitdice:spend", label: "Spend 1 Hit Die", variant: "primary" },
        { id: "hitdice:done", label: "Done Resting" },
      ],
    }
  }

  // 3. Listening in on a teammate's conversation (with vote stance controls!)
  if (input.listening && !input.reading) {
    const l = input.listening
    const buttons: VRBoardButton[] = []
    if (l.canVote) {
      buttons.push(
        { id: "vote:back-up", label: l.myStance === "back-up" ? "✓ Back Up" : "Back Up", variant: l.myStance === "back-up" ? "primary" : "default" },
        { id: "vote:caution", label: l.myStance === "caution" ? "✓ Caution" : "Caution", variant: l.myStance === "caution" ? "primary" : "default" },
        { id: "vote:press", label: l.myStance === "press" ? "✓ Press" : "Press", variant: l.myStance === "press" ? "primary" : "default" },
        { id: "vote:step-in", label: l.myStance === "step-in" ? "✓ Step In" : "Vote Step In", variant: l.myStance === "step-in" ? "primary" : "default" }
      )
    }
    if (l.canStepIn) {
      buttons.push({ id: "listen:stepin", label: "Step In Now", variant: "primary" })
    }
    buttons.push({ id: "listen:return", label: "Return to My Hero", variant: "subtle" })
    return {
      tabs,
      eyebrow: "Listening In",
      title: l.targetLabel ? `${l.speakerName} & ${l.targetLabel}` : `${l.speakerName}’s Conversation`,
      badge: l.myStance ? `Your stance: ${l.myStance}` : "Send a stance signal to your teammate",
      body: "You are watching your teammate’s exchange. Choose a stance or step in when ready.",
      buttons: buttons.slice(0, 6),
    }
  }

  // 4. Reading narration
  if (input.reading && input.paragraphText) {
    const isLast = input.paragraphIndex >= input.paragraphCount - 1
    return {
      tabs,
      eyebrow: input.combatRound ? `Round ${input.combatRound}` : input.adventureTitle,
      title: titleCase(input.sceneTitle || input.adventureTitle),
      badge: input.paragraphRoll ? summarizeRoll(input.paragraphRoll) : undefined,
      body: input.paragraphText,
      progress: { at: input.paragraphIndex, of: input.paragraphCount },
      primaryId: "read:next",
      buttons: [
        { id: "read:back", label: "Previous", icon: ChevronLeft.d, side: "left", disabled: input.paragraphIndex === 0 },
        { id: "read:pause", label: input.paused ? "Play" : "Pause", icon: input.paused ? Play.d : PAUSE, side: "left" },
        { id: "read:next", label: isLast ? "Continue" : "Next", variant: "primary", after: ChevronRight.d },
        ...(isLast ? [] : [{ id: "read:skip", label: "Skip to Action", icon: ChevronsRight.d, side: "right" as const }]),
      ],
    }
  }

  // 5. Dice roll (pending, resolving, or resolved)
  if (input.mode?.kind === "roll") {
    const r = input.mode.roll
    if (input.held && input.result) {
      const verdict = input.result.critical ? "Critical!" : input.result.success ? "Success!" : "Failed:"
      return {
        tabs,
        eyebrow: `${input.held.actorName} · ${r.skill}`,
        title: `${verdict} ${input.result.total} vs ${input.held.dc}`,
        tone: input.result.critical ? "critical" : input.result.success ? "success" : "failure",
        badge: `Natural ${input.result.natural} ${signed(input.held.modifier)} = ${input.result.total}`,
        body: input.result.taken !== undefined ? `Dealt ${input.result.taken} damage.` : "Ready to continue the story.",
        urgent: true,
        primaryId: "roll:continue",
        buttons: [
          { id: "roll:continue", label: "Continue", variant: "primary", after: ChevronRight.d },
        ],
      }
    }
    if (input.held) {
      const die = keptDie(input.held.mode, input.held.dice)
      return {
        tabs,
        eyebrow: `${input.held.actorName} · ${r.skill}`,
        title: `Rolled ${die} ${signed(input.held.modifier)} = ${die + input.held.modifier}`,
        badge: `Against ${r.kind === "attack" ? "AC" : "DC"} ${input.held.dc}`,
        body: "Waiting for the Game Master to resolve the roll…",
        idle: true,
        buttons: [],
      }
    }
    const modeTag = r.mode ? ` · ${r.mode === "advantage" ? "Advantage" : "Disadvantage"}` : ""
    const targetLabel = r.target ? ` vs ${r.target}` : ""
    const buttons: VRBoardButton[] = [{ id: "roll:throw", label: "Roll d20", variant: "primary" }]
    if (r.inspiration) {
      buttons.push({ id: "roll:inspired", label: "Roll with Inspiration" })
    }
    if (r.assists?.length) {
      r.assists.slice(0, 2).forEach((a) => {
        buttons.push({ id: `assist:${a.id}`, label: short(`${a.byName}: ${a.label}`, 30) })
      })
    }
    return {
      tabs,
      eyebrow: `${input.actorName ?? "Your Hero"} · ${r.kind === "attack" ? "Attack Roll" : r.kind === "death" ? "Death Save" : "Check"}`,
      title: `${r.skill}${targetLabel}`,
      badge: `${r.kind === "attack" ? "AC" : "DC"} ${r.dc} · Modifier ${signed(r.modifier)}${modeTag}`,
      body: r.reasons?.length ? r.reasons.join(" · ") : "Press A or pull the trigger on Roll d20.",
      urgent: true,
      primaryId: "roll:throw",
      buttons: buttons.slice(0, 6),
    }
  }

  // 6. Player decision (hold)
  if (input.mode?.kind === "hold") {
    const lastLine = input.mode.recent?.at(-1)
    const recentText = lastLine ? (lastLine.speaker ? `${lastLine.speaker.name}: ${lastLine.text}` : lastLine.text) : undefined
    const suggestions = Array.isArray(input.mode.suggestions) ? input.mode.suggestions : []

    if (input.voice.listening) {
      return {
        tabs,
        eyebrow: `${input.actorName ?? "Your Turn"} · Listening`,
        title: "Speak Your Action…",
        badge: input.voice.transcript ? `“${input.voice.transcript}”` : "Microphone active",
        body: recentText,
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
        tabs,
        eyebrow: `${input.actorName ?? "Your Turn"} · Voice Action`,
        title: titleCase(input.mode.prompt),
        badge: `“${input.voice.transcript}”`,
        body: input.replyTarget ? `Target: ${input.replyTarget.label}` : recentText,
        urgent: true,
        primaryId: "voice:send",
        buttons: [
          { id: "voice:send", label: `Send: ${short(input.voice.transcript, 24)}`, variant: "primary" },
          { id: "voice:start", label: "Speak Again" },
          { id: "voice:clear", label: "Clear", variant: "subtle" },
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
    } else if (input.basicMoves) {
      BASIC_MOVES[input.combatRound ? "fight" : "explore"].forEach((m, i) => {
        buttons.push({ id: `move:${i}`, label: m.label })
      })
      if (input.canRetrySuggestions) buttons.push({ id: "suggest:retry", label: "Suggest Moves Again" })
    } else {
      buttons.push({ id: "suggest:loading", label: "Loading suggestions…", disabled: true })
    }

    if (input.voice.supported) {
      buttons.push({ id: "voice:start", label: "Speak Action" })
    }
    if (input.replyTarget) {
      buttons.push({ id: "target:clear", label: "Clear Target", variant: "subtle" })
    } else if (input.canSkipTurn) {
      buttons.push({ id: "turn:skip", label: "Skip Turn", variant: "subtle" })
    }

    const badge = input.problem || input.voice.error
      ? input.problem || input.voice.error || undefined
      : input.replyTarget
        ? `Target: ${input.replyTarget.label}`
        : undefined

    return {
      tabs,
      eyebrow: `${roundPrefix}${input.actorName ? "Your Turn" : input.sceneTitle}`,
      title: titleCase(input.mode.prompt),
      badge,
      body: recentText,
      urgent: true,
      primaryId,
      buttons: buttons.slice(0, 6),
    }
  }

  // 7. Adventure ended
  if (input.ended && !input.busy) {
    return {
      tabs,
      eyebrow: "The End",
      title: input.adventureTitle,
      body: "You reached the end of this adventure.",
      primaryId: "vr:leave",
      buttons: [{ id: "vr:leave", label: "Leave VR", variant: "primary" }],
    }
  }

  // 8. Thinking / waiting on GM or other players (auto-hides smoothly so you watch the scene!)
  const note =
    input.mode?.kind === "thinking"
      ? input.mode.who
        ? `${input.mode.who.name} is acting…`
        : input.mode.note || "The Game Master is thinking…"
      : "Watching the scene…"

  const waitButtons: VRBoardButton[] = []
  if (input.listenables?.length) {
    const first = input.listenables[0]
    waitButtons.push({ id: `listen:start:${first.heroId}`, label: `Listen In: ${first.heroName}`, variant: "primary" })
  }

  return {
    tabs,
    eyebrow: `${roundPrefix}${input.sceneTitle || input.adventureTitle}`,
    title: titleCase(note),
    body: "Glance at your left wrist or press Grip to bring this panel back.",
    idle: true,
    buttons: waitButtons,
  }
}
