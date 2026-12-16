"use client"

import type { TierName } from "@d20/stage"
import { BeatPlayer, lineSeconds, readingSeconds } from "@d20/stage/beats"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Button } from "@d20/ui/button"
import { type CardInfo, CharacterCard } from "@d20/ui/stage/character-card"
import { ExamineCard } from "@d20/ui/stage/examine-card"
import { EncounterTitle } from "@d20/ui/stage/encounter-title"
import { InitiativeReveal } from "@d20/ui/stage/initiative-reveal"
import { LevelGained } from "@d20/ui/stage/level-gained"
import { RollResult } from "@d20/ui/stage/roll-result"
import { IconButton, Pill, panel, StageHud, useCompact } from "@d20/ui/stage/hud"
import { type ChatLine, Journal, type JournalTab, type JournalTurn } from "@d20/ui/stage/journal"
import { Narration } from "@d20/ui/stage/narration"
import { type CardCharacter, type CardMode, PromptCard } from "@d20/ui/stage/prompt-card"
import { ROLL_SECONDS } from "@d20/ui/stage/roll-result"
import type { RollView } from "@d20/ui/stage/roll-view"
import { RotatePrompt, requestLandscape, usePhonePortrait } from "@d20/ui/stage/rotate-gate"
import { type Bubble, Bubbles, Plate, type PlateLine } from "@d20/ui/stage/stage-dialogue"
import { type OrderEntry, TurnOrder } from "@d20/ui/stage/turn-order"
import { useStage } from "@d20/ui/stage/use-stage"
import { cn } from "@/lib/utils"
import { type ExamineCastMember, HERO_SHEETS, useExamineInfo } from "@/app/ui/examine-demo"
import { CRITICAL_HIT } from "@/app/ui/moments-demo"
import { ABOUT, FORCED_ROLL, type MockHold, type MockRoll, PARTY, type Story, TURNS } from "./gates-mock"
import { loreBook, turnJournal } from "./journal-mock"

// The built looks the game plays its sets in, loaded with the stage.
const loadPlay = () => import("@/asset-library/play")

type Phase = "title" | "beats" | "hold" | "roll" | "thinking" | "done"
type RollOutcome = { total: number; success: boolean } | null
type SpokenBubble = Bubble & { speaker: string }
const CHAT: ChatLine[] = [
  { from: "Cassia", text: "I'm getting my folio out, obviously." },
  { from: "Yeva", text: "nobody tell Garlan about the purse" },
  { from: "Milos", text: "I have the marks, let's not start a riot on day one" },
]
const TIERS: TierName[] = ["balanced", "high", "ultra"]
// Narration pace: how long paragraphs and spoken lines stay up, relative to their reading time.
const PACES = { slow: 1.35, normal: 1, fast: 0.75 } as const
type Pace = keyof typeof PACES
// The stage's moments of drama, played over the scene from the settings panel.
type MomentName = "encounter" | "initiative" | "critical" | "level"
const MOMENTS: [MomentName, string][] = [
  ["encounter", "Encounter Title"],
  ["initiative", "Initiative"],
  ["critical", "Critical Hit"],
  ["level", "Level Gained"],
]
// What each of the gate's cast rolled, for the reveal.
const ROLLED: Record<string, number> = { yeva: 19, garlan: 15, branka: 12, cassia: 9, milos: 5 }

export function TurnMock() {
  const containerRef = useRef<HTMLDivElement>(null)
  const [specs, setSpecs] = useState<{ set: unknown; staging: unknown } | null>(null)
  useEffect(() => {
    import("@d20/stage/sets").then(async ({ SETS, STAGINGS }) => {
      const staging = await STAGINGS["welcome-to-kordavos/the-gates-of-kordavos"]()
      const set = await SETS["realm-of-myr/kordavos-south-gate"]()
      setSpecs({ set, staging })
    })
  }, [])
  const { stage, status: loading, error } = useStage(containerRef, useMemo(() => specs && { ...specs, play: loadPlay }, [specs]))
  const portrait = usePhonePortrait()
  const compact = useCompact()

  const [phase, setPhase] = useState<Phase>("title")
  const phaseRef = useRef<Phase>("title")
  phaseRef.current = phase
  const [turnIndex, setTurnIndex] = useState(0)
  const [narrated, setNarrated] = useState(0)
  const [paragraphs, setParagraphs] = useState<string[]>([])
  const paragraphsRef = useRef<string[]>([])
  const [pace, setPace] = useState<Pace>("normal")
  const paceRef = useRef<Pace>("normal")
  paceRef.current = pace
  const [drafts, setDrafts] = useState<Record<number, string>>({})
  // Step through (each paragraph and line waits for Continue) or play on its own at reading pace.
  const [stepMode, setStepMode] = useState(true)
  // What earlier rolls decided, for the scripted branches.
  const storyRef = useRef<Story>({})
  const [journal, setJournal] = useState<JournalTurn[]>([])
  const [bubbles, setBubbles] = useState<SpokenBubble[]>([])
  const [plates, setPlates] = useState<{ left: PlateLine | null; right: PlateLine | null }>({ left: null, right: null })
  const [open, setOpen] = useState<"journal" | "settings" | "card" | "examine" | null>(null)
  const [journalTab, setJournalTab] = useState<JournalTab>("story")
  const [unread, setUnread] = useState<{ quests?: boolean; lore?: boolean }>({})
  const [card, setCard] = useState<CardInfo | null>(null)
  const [examineId, setExamineId] = useState<string | null>(null)
  const [moment, setMoment] = useState<{ name: MomentName; run: number } | null>(null)
  const [hideUi, setHideUi] = useState(false)
  const [, setTick] = useState(0)
  const player = useRef<BeatPlayer | null>(null)
  const key = useRef(0)
  const pendingReply = useRef<string | null>(null)
  // The roll on the card: the one the GM asks for after a reply, or a contest partway through the turn's beats.
  const [rolling, setRolling] = useState<{ actor: string; roll: MockRoll; prompt?: string } | null>(null)
  const contestRoll = useRef<((base: number) => void) | null>(null)
  const focused = useRef<string | null>(null)

  const party: CardCharacter[] = useMemo(
    () => (stage ? stage.cast.filter((c) => (PARTY as readonly string[]).includes(c.id)).map((c) => ({ id: c.id, name: c.name, role: c.role, portrait: c.art.portrait })) : []),
    [stage]
  )
  const nameOf = useCallback((id: string) => stage?.cast.find((c) => c.id === id)?.name ?? id, [stage])

  // Stage set-up: the line waits behind the title card; lines spoken on stage become bubbles and, for named characters, plates.
  useEffect(() => {
    if (!stage) return
    const loop = stage.loops.get("gate-line")
    if (loop) loop.paused = true
    stage.shot("gate", { instant: true })
    player.current = new BeatPlayer(stage, {
      onNarrate: setNarrated,
      narrationSeconds: (n) => readingSeconds(paragraphsRef.current[n] ?? "") * PACES[paceRef.current],
      lineSeconds: (_, text) => lineSeconds(text) * PACES[paceRef.current],
    })
    const off = stage.on("line", (l) => {
      const k = ++key.current
      const c = l.castId ? stage.cast.find((m) => m.id === l.castId) : null
      const point = l.point
      const anchor = c ? () => stage.project(c.id) : point ? () => stage.projectPoint(point()) : null
      if (!anchor) return
      const speaker = c?.id ?? `crowd-${k}`
      setBubbles((bs) => [...bs.filter((b) => b.speaker !== speaker), { key: k, anchor, text: l.text, named: !!c, speaker }])
      setTimeout(() => setBubbles((bs) => bs.filter((b) => b.key !== k)), (l.seconds + 0.3) * 1000)
      if (c) {
        const side = c.id === "garlan" ? "right" : "left"
        setPlates((p) => ({ ...p, [side]: { key: k, side, name: c.name, role: c.role, portrait: c.art.portrait, text: l.text } }))
        setTimeout(() => setPlates((p) => (p[side]?.key === k ? { ...p, [side]: null } : p)), (l.seconds + 0.35) * 1000)
      }
    })
    const poll = setInterval(() => setTick((t) => t + 1), 500)
    return () => {
      off()
      clearInterval(poll)
    }
  }, [stage])
  useEffect(() => {
    if (!stage) return
    if (portrait) stage.pause()
    else stage.resume()
  }, [stage, portrait])
  // The player is created with the stage, so it takes the mode once it exists too.
  useEffect(() => {
    if (player.current) player.current.mode = stepMode ? "step" : "auto"
  }, [stepMode, stage])
  const holdOf = (index: number): MockHold | null => {
    const h = TURNS[index].hold
    return typeof h === "function" ? h(storyRef.current) : h
  }

  const runTurn = useCallback(
    async (index: number, reply: string | null, roll: RollOutcome, replyFrom: string | null, rollInfo: RollView | undefined) => {
      if (!stage || !player.current) return
      const t = TURNS[index]
      const ps = t.narrative(reply, roll, storyRef.current)
      setTurnIndex(index)
      paragraphsRef.current = ps
      setParagraphs(ps)
      setNarrated(0)
      setJournal((j) => [
        ...j,
        {
          number: index,
          title: t.title,
          paragraphs: rollInfo ? [{ roll: rollInfo }, ...ps] : ps,
          reply: reply && replyFrom ? { name: replyFrom, text: reply } : undefined,
        },
      ])
      setPhase("beats")
      focused.current = null
      await player.current.play(t.beats(reply, roll, storyRef.current))
      const c = t.contest
      if (c) {
        // The beats stop for the contest; the rest of the turn plays out with its result.
        const base = await new Promise<number>((resolve) => {
          contestRoll.current = resolve
          setRolling({ actor: c.actor, roll: c.roll, prompt: c.prompt })
          setPhase("roll")
        })
        const versus = c.roll.versus
        const total = base + c.roll.modifier
        const success = total >= c.roll.dc
        const outcome = { total, success }
        await new Promise((r) => setTimeout(r, 1600))
        const more = c.narrative(reply, outcome)
        const all = [...ps, ...more]
        paragraphsRef.current = all
        setParagraphs(all)
        setJournal((j) =>
          j.map((e) =>
            e.number === index
              ? {
                  ...e,
                  paragraphs: [
                    ...ps,
                    {
                      roll: {
                        kind: "check",
                        character: nameOf(c.actor),
                        check: c.roll.skill,
                        dc: c.roll.dc,
                        natural: base,
                        modifier: c.roll.modifier,
                        total,
                        success,
                        versus: versus ? `${versus.name}’s ${versus.natural + versus.modifier}` : undefined,
                      },
                    },
                    ...more,
                  ],
                }
              : e
          )
        )
        setRolling(null)
        setPhase("beats")
        const offset = ps.length
        await player.current.play(
          c.beats(reply, outcome).map((b) => ("narrate" in b ? { narrate: b.narrate + offset } : b)),
          { append: true }
        )
      }
      afterBeats(index)
    },
    [stage, nameOf]
  )
  // When the beats end, the GM asks the next character (framed on them) or the encounter is over.
  const afterBeats = (index: number) => {
    const hold = holdOf(index)
    if (hold) {
      stage?.shot(hold.shot)
      setPhase("hold")
    } else setPhase("done")
  }

  const start = () => {
    requestLandscape()
    const loop = stage?.loops.get("gate-line")
    if (loop) loop.paused = false
    runTurn(0, null, null, null, undefined)
  }
  const clearDialogue = () => {
    setBubbles([])
    setPlates({ left: null, right: null })
  }
  const clearDialogueRef = useRef(clearDialogue)
  clearDialogueRef.current = clearDialogue
  const skip = () => {
    player.current?.skip()
    setNarrated(paragraphs.length - 1)
    clearDialogue()
  }
  const back = () => {
    clearDialogue()
    player.current?.back()
  }
  const next = () => {
    clearDialogue()
    player.current?.next()
  }
  // Continue: past the paragraph or line being read (step), or on to the next paragraph (auto).
  const advanceStep = () => {
    clearDialogue()
    player.current?.continue()
  }
  const advanceRef = useRef(advanceStep)
  advanceRef.current = advanceStep
  // Replay the turn: from the narration it jumps back to the first paragraph; from the GM's question it plays the turn
  // again and returns to the question (the reply being written is kept).
  const replay = async () => {
    const p = player.current
    if (!p) return
    clearDialogue()
    if (p.playing) {
      p.replay()
      return
    }
    setOpen(null)
    focused.current = null
    setPhase("beats")
    await p.replay()
    afterBeats(turnIndex)
  }
  // While the GM card is up, shots compose in the space above it (the character being asked stays in view).
  // As in the app's play screen: a tall card leaves the column beside it, a short one the top of the screen.
  const onCardTop = useCallback(
    (px: number, rect?: DOMRect) => {
      if (px > innerHeight * 0.45 && rect && rect.left > innerWidth * 0.22) stage?.setInsets({ right: innerWidth - rect.left + 12, bottom: 0 })
      else stage?.setInsets({ bottom: px > 0 ? px + 12 : 0 })
    },
    [stage]
  )
  const advance = (reply: string, roll: RollOutcome, rollInfo: RollView | undefined, wait = 1600) => {
    const from = holdOf(turnIndex)?.actor
    setPhase("thinking")
    setTimeout(() => runTurn(turnIndex + 1, reply, roll, from ? nameOf(from) : null, rollInfo), wait)
  }
  const onReply = (text: string) => {
    const hold = holdOf(turnIndex)
    if (!hold) return
    setPhase("thinking")
    if (hold.roll) {
      pendingReply.current = text
      setRolling({ actor: hold.actor, roll: hold.roll, prompt: hold.rollPrompt })
      setPhase("roll")
    } else advance(text, null, undefined, 700)
  }
  const onRoll = (dice: number[]) => {
    const base = dice[0]
    if (contestRoll.current) {
      const resolve = contestRoll.current
      contestRoll.current = null
      resolve(base)
      return
    }
    const hold = holdOf(turnIndex)
    const roll = hold?.roll
    if (!hold || !roll) return
    const total = base + roll.modifier
    const success = total >= roll.dc
    if (roll.key) storyRef.current = { ...storyRef.current, [roll.key]: success }
    const versus = roll.versus ? `${roll.versus.name}’s ${roll.versus.natural + roll.versus.modifier}` : undefined
    // The card rolls from the click: the turn goes on once its verdict is in.
    setTimeout(
      () =>
        advance(
          pendingReply.current ?? "",
          { total, success },
          { kind: "check", character: nameOf(hold.actor), check: roll.skill, dc: roll.dc, natural: base, modifier: roll.modifier, total, success, versus }
        ),
      ROLL_SECONDS * 1000
    )
  }
  // Clicking a character takes the camera to them; clicking them again opens their card.
  const focus = useCallback(
    (id: string) => {
      const c = stage?.cast.find((m) => m.id === id)
      if (!stage || !c) return
      // A second click examines them. Their card is one button further, on the plate.
      if (focused.current === id) {
        setExamineId(id)
        setOpen("examine")
        return
      }
      focused.current = id
      setOpen((o) => (o === "card" || o === "examine" ? null : o))
      stage.shot({ subject: id, distance: 2.6 + c.height * 0.8, angle: 18, height: Math.min(1.8, c.height * 0.95), lookHeight: c.height * 0.7, fov: 40 })
    },
    [stage]
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches?.("input,textarea,select")) return
      if (e.key === "h" || e.key === "H") setHideUi((h) => !h)
      if (e.key === "Escape") setOpen(null)
      if (phaseRef.current === "beats" && e.key === "ArrowLeft") {
        clearDialogueRef.current()
        player.current?.back()
      }
      if (phaseRef.current === "beats" && (e.key === "ArrowRight" || e.key === " " || e.key === "Enter")) {
        e.preventDefault()
        advanceRef.current()
      }
      const views = stage ? Object.keys(stage.shots) : []
      const i = Number(e.key) - 1
      if (i >= 0 && i < views.length) stage?.shot(views[i])
    }
    addEventListener("keydown", onKey)
    return () => removeEventListener("keydown", onKey)
  }, [stage])

  // Clicking a character focuses them (and opens their card on a second click); a drag orbits the camera instead.
  useEffect(() => {
    const el = containerRef.current
    if (!el || !stage) return
    let down: [number, number] | null = null
    const local = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      return [e.clientX - r.left, e.clientY - r.top] as const
    }
    const pd = (e: PointerEvent) => {
      down = [e.clientX, e.clientY]
    }
    const pm = (e: PointerEvent) => {
      if (e.buttons) return
      const [x, y] = local(e)
      el.style.cursor = stage.pick(x, y) ? "pointer" : ""
    }
    const pu = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return
      const [x, y] = local(e)
      const id = stage.pick(x, y)
      if (id) focus(id)
      // A click on the scene while the story is playing moves it on, like Continue.
      else if (phaseRef.current === "beats") advanceRef.current()
    }
    el.addEventListener("pointerdown", pd)
    el.addEventListener("pointermove", pm)
    el.addEventListener("pointerup", pu)
    return () => {
      el.removeEventListener("pointerdown", pd)
      el.removeEventListener("pointermove", pm)
      el.removeEventListener("pointerup", pu)
    }
  }, [stage, focus])

  // The journal's Quests and Lore pages, as far as the script has come. What changes off the page in view gets its
  // brass dot, which clears once that page is opened.
  const { pickpocket, talkedOut } = storyRef.current
  const told = phase === "title" ? -1 : turnIndex
  const book = useMemo(() => turnJournal(told, { pickpocket, talkedOut }), [told, pickpocket, talkedOut])
  const lore = useMemo(() => loreBook(new Set(book.found)), [book])
  const questMark = `${book.quests.objective?.title}|${book.quests.facts.map((f) => f.id).join()}|${book.quests.standings.map((s) => s.score).join()}`
  const loreMark = book.found.join()
  const marks = useRef({ quests: questMark, lore: loreMark })
  const showing = open === "journal" ? journalTab : null
  useEffect(() => {
    const changed = { quests: questMark !== marks.current.quests, lore: loreMark !== marks.current.lore }
    marks.current = { quests: questMark, lore: loreMark }
    if (changed.quests || changed.lore) setUnread((u) => ({ quests: u.quests || (changed.quests && showing !== "quests"), lore: u.lore || (changed.lore && showing !== "lore") }))
  }, [questMark, loreMark, showing])
  useEffect(() => {
    if (showing === "quests" || showing === "lore") setUnread((u) => (u[showing] ? { ...u, [showing]: false } : u))
  }, [showing, unread])

  const hold = holdOf(turnIndex)
  const actorId = phase === "roll" ? (rolling?.actor ?? null) : phase === "hold" ? (hold?.actor ?? null) : null
  const actor = party.find((c) => c.id === actorId) ?? null
  let mode: CardMode | null = null
  if (phase === "hold" && hold) mode = { kind: "hold", prompt: hold.prompt, suggestion: hold.suggestion }
  else if (phase === "roll" && rolling) mode = { kind: "roll", roll: { kind: "check", ...rolling.roll }, prompt: rolling.prompt }
  else if (phase === "thinking") mode = { kind: "thinking" }
  else if (phase === "done") mode = { kind: "done", next: "Next: The Harvest Festival" }
  const order: OrderEntry[] = [
    ...party.map((c) => ({ id: c.id, name: c.name, portrait: c.portrait })),
    ...(stage ? stage.cast.filter((c) => c.id === "garlan").map((c) => ({ id: c.id, name: c.name, portrait: c.art.portrait, npc: true })) : []),
  ]
  const activeId = actorId ?? (phase === "beats" ? (TURNS[turnIndex].npc ?? null) : null)
  // Examine: the party with the premade heroes' sheets and the gate's guard with his stat block, so the plate's
  // numbers are the engine's. The odds are those of the hero whose turn it is, or the first of the party.
  const examineCast: ExamineCastMember[] = useMemo(
    () =>
      (stage?.cast ?? []).flatMap((c): ExamineCastMember[] => {
        const hero = HERO_SHEETS[c.id]
        if (hero) return [{ id: c.id, name: c.name, type: "pc", role: c.role ?? hero.role, portrait: c.art.portrait, sheet: hero.sheet, hitPoints: hero.hitPoints }]
        if (c.id === "garlan") return [{ id: c.id, name: c.name, type: "npc", role: c.role ?? "Gate Guard", portrait: c.art.portrait, statBlock: "guard", attitude: "indifferent", healthPercent: 100 }]
        return []
      }),
    [stage]
  )
  const examineInfo = useExamineInfo(examineCast, open === "examine" ? examineId : null, actorId ?? PARTY[0])
  const openCard = (id: string) => {
    const c = stage?.cast.find((m) => m.id === id)
    if (!c) return
    setCard({ id, name: c.name, role: c.role, portrait: c.art.portrait, ...ABOUT[id] })
    setOpen("card")
  }
  const examine = (id: string) => {
    setExamineId(id)
    setOpen("examine")
  }
  const revealing = moment?.name === "initiative"
  const orderLabel = actor ? `${actor.name.split(" ")[0]}'s turn` : activeId === "garlan" ? "Garlan" : undefined
  const views = stage ? Object.entries(stage.shots).map(([id, s]) => ({ id, label: s.label ?? id })) : []

  return (
    <StageHud
      containerRef={containerRef}
      title={{ eyebrow: "Welcome to Kordavos  ·  Arrival", text: "The Gates of Kordavos" }}
      location={{ name: "Arrival at Kordavos", hidden: !!plates.right }}
      views={views}
      activeView={stage?.activeShot ?? null}
      onView={(id) => {
        focused.current = null
        stage?.shot(id)
      }}
      hidden={hideUi || phase === "title"}
      compact={compact}
      actions={
        <>
          <IconButton label="Journal" active={open === "journal"} onClick={() => setOpen(open === "journal" ? null : "journal")}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.35" aria-hidden="true">
              <path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" />
              <path d="M5 17a3 3 0 0 1 3-3h10M9 8h6" />
            </svg>
          </IconButton>
          <IconButton label="Scene settings" active={open === "settings"} onClick={() => setOpen(open === "settings" ? null : "settings")}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.35" aria-hidden="true">
              <path d="M5 3v18M12 3v18M19 3v18" />
              <path d="M2 8h6M9 16h6M16 9h6" strokeWidth="3" />
            </svg>
          </IconButton>
          <IconButton
            label="Fullscreen"
            onClick={() => {
              if (document.fullscreenElement) document.exitFullscreen()
              else document.documentElement.requestFullscreen?.().catch(() => {})
            }}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.35" aria-hidden="true">
              <path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5" />
            </svg>
          </IconButton>
        </>
      }
    >
      {stage && !hideUi && phase !== "title" && !revealing && <TurnOrder order={order} activeId={activeId} turnId={actorId ?? null} label={orderLabel} compact={compact} onPick={focus} onExamine={examine} />}
      {!hideUi && revealing && (
        <InitiativeReveal
          key={moment.run}
          title="Trouble at the Gate"
          order={[...order].sort((a, b) => (ROLLED[b.id] ?? 0) - (ROLLED[a.id] ?? 0)).map((entry) => ({ ...entry, initiative: ROLLED[entry.id] }))}
          compact={compact}
          onDone={() => setMoment(null)}
        />
      )}
      {!hideUi && moment?.name === "encounter" && (
        <EncounterTitle key={moment.run} title="The Dragonbone Inn" label="Kordavos · Dusk" subtitle="Hearth smoke and quiet wagers" compact={compact} onDone={() => setMoment(null)} />
      )}
      {!hideUi && moment?.name === "level" && <LevelGained key={moment.run} hero="Branka Stoneveil" level={2} kind="Fighter" compact={compact} onDone={() => setMoment(null)} />}
      {!hideUi && moment?.name === "critical" && (
        <div className={cn(panel, "absolute top-1/2 left-1/2 z-panel flex w-[min(420px,calc(100%-24px))] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 px-6 py-5")}>
          <RollResult key={moment.run} roll={CRITICAL_HIT} compact={compact} />
          <Pill className="self-center" onClick={() => setMoment(null)}>
            Close
          </Pill>
        </div>
      )}
      {stage && !hideUi && <Bubbles bubbles={bubbles} compact={compact} moving={() => stage.cameraMoving} backdrop={() => stage.thumbnail()} />}
      {!hideUi && phase !== "title" && (
        <div className={cn("pointer-events-none absolute z-20 flex flex-col gap-3", compact ? "bottom-[52px] left-4 w-[min(380px,48vw)]" : "bottom-[84px] left-10 w-[min(440px,34vw)]")}>
          {/* On phones the bubble carries the line; a plate over the narration would cover half the screen. */}
          {plates.left && !compact && <Plate line={plates.left} compact={compact} docked />}
          <Narration
            heading={`${TURNS[turnIndex].intro ? "Intro" : `Round ${TURNS[turnIndex].round}`}  ·  ${TURNS[turnIndex].title}`}
            text={paragraphs[narrated]}
            index={narrated}
            count={paragraphs.length}
            hidden={phase !== "beats"}
            compact={compact}
            onReplay={replay}
            onBack={back}
            onNext={next}
            onSkip={skip}
            step={stepMode}
            onContinue={advanceStep}
          />
        </div>
      )}
      {!hideUi && phase === "hold" && (
        <div className={cn("absolute z-20", compact ? "bottom-[52px] left-4" : "bottom-[84px] left-10")}>
          <Pill className="fade-in flex items-center gap-2 rounded-full px-4" onClick={replay}>
            <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true" className="h-3 w-3">
              <path d="M2.2 6a3.8 3.8 0 1 0 1.2-2.8" />
              <path d="M2 1.4v2.4h2.4" />
            </svg>
            Replay turn
          </Pill>
        </div>
      )}
      {!hideUi && plates.right && <Plate line={plates.right} compact={compact} />}
      {!hideUi && mode && (
        <PromptCard
          mode={mode}
          actor={actor}
          party={party}
          compact={compact}
          onReply={onReply}
          onRoll={onRoll}
          onPick={focus}
          onTop={mode.kind === "hold" || mode.kind === "roll" ? onCardTop : undefined}
          forcedRoll={FORCED_ROLL === null ? undefined : [FORCED_ROLL]}
          demo
          draft={drafts[turnIndex] ?? ""}
          onDraft={(text) => setDrafts((d) => ({ ...d, [turnIndex]: text }))}
        />
      )}
      {!hideUi && open === "journal" && (
        <Journal turns={journal} chat={CHAT} quests={book.quests} lore={lore} unread={unread} tab={journalTab} onTab={setJournalTab} compact={compact} onClose={() => setOpen(null)} />
      )}
      {!hideUi && open === "card" && card && <CharacterCard info={card} compact={compact} onClose={() => setOpen(null)} />}
      {!hideUi && open === "examine" && examineInfo && <ExamineCard info={examineInfo} compact={compact} onClose={() => setOpen(null)} onSheet={() => openCard(examineInfo.id)} />}
      {!hideUi && open === "settings" && stage && (
        <section className={`${panel} fade-in absolute right-10 z-panel w-[292px] overflow-y-auto p-6 ${compact ? "top-12 max-h-[calc(100%-56px)]" : "top-[86px] max-h-[calc(100%-110px)]"}`}>
          <h2 className="mb-2 font-serif text-xl font-normal">Set the scene</h2>
          <div className="mt-5 border-t border-foreground/25 pt-4">
            <div className="mb-3 text-4xs tracking-wide">Render quality</div>
            <div className="flex gap-2">
              {TIERS.map((t) => (
                <Pill
                  key={t}
                  className="flex-1 capitalize"
                  active={stage.tier === t}
                  onClick={() => {
                    stage.setTier(t)
                    setTick((x) => x + 1)
                  }}
                >
                  {t}
                </Pill>
              ))}
            </div>
          </div>
          <div className="mt-5 border-t border-foreground/25 pt-4">
            <div className="mb-3 text-4xs tracking-wide">Story</div>
            <div className="flex gap-2">
              <Pill className="flex-1" active={stepMode} onClick={() => setStepMode(true)}>
                Step through
              </Pill>
              <Pill className="flex-1" active={!stepMode} onClick={() => setStepMode(false)}>
                Auto
              </Pill>
            </div>
          </div>
          <div className={cn("mt-5 border-t border-foreground/25 pt-4", stepMode && "hidden")}>
            <div className="mb-3 text-4xs tracking-wide">Narration pace</div>
            <div className="flex gap-2">
              {(Object.keys(PACES) as Pace[]).map((p) => (
                <Pill key={p} className="flex-1 capitalize" active={pace === p} onClick={() => setPace(p)}>
                  {p}
                </Pill>
              ))}
            </div>
          </div>
          <div className="mt-5 border-t border-foreground/25 pt-4">
            <div className="mb-3 text-4xs tracking-wide">Moments</div>
            <div className="flex flex-wrap gap-2">
              {MOMENTS.map(([name, label]) => (
                <Pill
                  key={name}
                  className="flex-1 whitespace-nowrap"
                  onClick={() => {
                    setMoment((m) => ({ name, run: (m?.run ?? 0) + 1 }))
                    setOpen(null)
                  }}
                >
                  {label}
                </Pill>
              ))}
            </div>
          </div>
          <div className="mt-5 flex gap-2 border-t border-foreground/25 pt-4">
            <Pill
              className="flex-1"
              active={stage.motion}
              onClick={() => {
                stage.motion = !stage.motion
                setTick((x) => x + 1)
              }}
            >
              {stage.motion ? "Motion on" : "Motion off"}
            </Pill>
            <Pill className="flex-1" onClick={() => setHideUi(true)}>
              Hide interface
            </Pill>
          </div>
        </section>
      )}
      {hideUi && phase !== "title" && (
        <Button variant="plain" type="button" onClick={() => setHideUi(false)} className="absolute right-4 bottom-4 z-panel rounded border border-white/25 bg-panel/50 px-3 py-2 text-4xs text-foreground">
          Show interface · H
        </Button>
      )}
      {phase === "title" && (
        <div className="absolute inset-0 z-overlay flex flex-col items-center justify-center gap-5 bg-background/45 text-center">
          <svg viewBox="0 0 60 72" aria-hidden="true" className="h-[70px] w-14 fill-none stroke-accent" strokeWidth="1">
            <path d="m30 2 25 15v37L30 70 5 54V17Z" />
            <path d="M15 50V25h9v25m12 0V25h9v25M24 50V34l6-8 6 8v16M11 25h17m4 0h17M20 20v-6m20 6v-6M30 9v9M25 13h10M11 55h38" />
          </svg>
          <div className="font-display text-[clamp(28px,3.6vw,46px)] [text-shadow:0_2px_25px_#000]">Arrival at Kordavos</div>
          <div className="text-4xs tracking-label text-soft-foreground">WELCOME TO KORDAVOS</div>
          {stage ? (
            <Button variant="plain" type="button" onClick={start} className="stage-stone mt-3 rounded-full border px-11 py-3 font-display text-sm font-bold tracking-label transition-[filter]">
              Play
            </Button>
          ) : (
            <>
              <div className="h-px w-44 overflow-hidden bg-primary/30">
                <div className="h-full w-3/5 animate-pulse bg-accent" />
              </div>
              <div className="text-4xs tracking-label text-muted-foreground">{(error ?? loading).toUpperCase()}</div>
            </>
          )}
        </div>
      )}
      {portrait && <RotatePrompt />}
    </StageHud>
  )
}
