// The dice roll on the panel in a headset, played as the page's roll card plays it (@d20/ui/stage/prompt-card and
// roll-result): the same dice, timing, sums, verdicts and choices. A headset stops the page's own frames, so it runs on
// timers, and the panel draws it.

import type { VRBoardRoll, VRFill, VRRollPhase } from "@d20/stage/vr-board"
import { AUTO_ROLL_FILL, useAutoRoll } from "@d20/ui/stage/auto-roll"
import { alwaysMisses, AUTO_KEEP_WAIT, bardicAfterMiss, cardAsk, cardRollTitle, cardShown, throwAgain, throwDice } from "@d20/ui/stage/card-roll"
import type { CardMode, CardRollAssist, CardRollExtra } from "@d20/ui/stage/prompt-card"
import { QUICK, ROLL_AT, type RollPace } from "@d20/ui/stage/roll-pace"
import { againstLabel, conditionSentence, type HarmView, harmSentence, isCharred, isGolden, marginText, modeName, type RollAsk, rollHeading, rollNeed, type RollView, takenDiffers, thrownView, verdictOf } from "@d20/ui/stage/roll-view"
import { rattle, verdict as verdictSound } from "@d20/ui/sound/dice"
import { criticalMoment } from "@d20/ui/sound/moments"
import { titleCase } from "@d20/ui/utils"
import { useEffect, useRef, useState } from "react"

type CardRollMode = Extract<CardMode, { kind: "roll" }>

/** What the panel says and offers around a roll of the player's own. */
export interface VRCardRoll {
  title: string
  roll: VRBoardRoll
  resolving: boolean
  /** A failed throw waits on a choice: keep it, or spend Inspiration. */
  asking: { bardic: CardRollAssist[]; heroic: boolean; fill?: VRFill } | null
  /** Continue is offered, and may be filling. */
  leave: { fill?: VRFill } | null
}

const sum = (dice: number[], bonus: number, total: number) => `${dice.join(" + ")}${bonus ? ` ${bonus < 0 ? "−" : "+"} ${Math.abs(bonus)}` : ""} = ${total}`

function harmNote(h: HarmView) {
  const total = h.dice.reduce((n, d) => n + d, 0) + h.bonus
  return `${h.dice.length ? `${sum(h.dice, h.bonus, total)}${h.type ? ` ${titleCase(h.type)}` : ""}, ` : ""}${harmSentence(h)}`
}

/** What a roll did, a line to each thing: the damage, what the target lost, harm and healing, and conditions. */
export function rollNotes(roll: RollView): string[] {
  return [
    ...(roll.success ? (roll.damage ?? []).map((d) => `${sum(d.dice, d.bonus, d.total)} ${titleCase(d.type)} Damage`) : []),
    ...(roll.success && takenDiffers(roll) ? [harmSentence({ target: roll.target ?? "", kind: "damage", dice: [], bonus: 0, amount: roll.taken ?? 0 })] : []),
    ...(roll.harm ?? []).map(harmNote),
    ...(roll.conditions ?? []).map((c) => conditionSentence(c, roll.check)),
  ]
}

/** A roll as the panel draws it, at one moment of its play. */
export function boardRoll(view: RollAsk | RollView, play: { key: string; phase: VRRollPhase; since: number; seconds: number }): VRBoardRoll {
  const made = "natural" in view ? view : null
  const dice = made ? (made.dice && made.dice.length > 1 ? made.dice : [made.natural]) : view.mode ? [0, 0] : [0]
  const golden = made ? isGolden(made) : false
  const mod = view.modifier
  const signed = (n: number, label?: string) => ({ sign: n < 0 ? "−" : "+", n: Math.abs(n), ...(label ? { label } : {}) })
  const saves = view.kind === "death" ? (made && play.phase !== "verdict" ? undefined : view.deathSaves) : undefined
  return {
    ...play,
    heading: rollHeading(view, view.character.split(" ")[0]),
    portrait: view.portrait,
    ...(view.mode ? { mode: { name: modeName(view.mode), why: view.reasons?.join(", ") } } : {}),
    dice,
    kept: made ? Math.max(0, dice.indexOf(made.natural)) : 0,
    need: (!made && rollNeed(view)) || undefined,
    natural: made?.natural,
    terms: [
      ...(mod !== undefined ? [signed(mod)] : []),
      ...(view.inspired !== undefined ? [signed(view.inspired, "Inspiration")] : []),
      ...(view.adds ?? []).map((a) => signed(a.amount, a.from)),
    ],
    total: made?.total,
    against: { label: againstLabel(view.kind), dc: view.dc },
    ...(made ? { verdict: { word: verdictOf(made), margin: marginText(made), tone: golden ? "critical" : made.success ? "success" : "failure" }, golden, charred: isCharred(made), notes: play.phase === "verdict" ? rollNotes(made) : [] } : {}),
    ...(saves ? { saves } : {}),
  }
}

// One throw from its tumble to its verdict. `key` names the throw, and is null while there is none.
function useThrow(key: string | null, view: RollAsk | RollView | null, pace: RollPace, onVerdict?: () => void) {
  const [at, setAt] = useState<{ key: string; phase: VRRollPhase; since: number } | null>(null)
  const now = useRef({ view, onVerdict })
  now.current = { view, onVerdict }
  const speed = pace === "quick" && view?.kind !== "death" ? QUICK : 1
  useEffect(() => {
    if (key === null) return
    const step = (phase: VRRollPhase) => setAt({ key, phase, since: performance.now() })
    // Read as each part comes: the engine's answer can change a verdict the dice made.
    const golden = () => {
      const { view } = now.current
      return Boolean(view && "natural" in view && isGolden(view))
    }
    const hush = rattle()
    step("rolling")
    let timer = setTimeout(() => {
      hush()
      step("landed")
      const slow = golden() ? 1 : speed
      timer = setTimeout(() => {
        step("totalled")
        timer = setTimeout(() => {
          step("verdict")
          const { view, onVerdict } = now.current
          const gold = golden()
          verdictSound(gold ? "critical-success" : view && "natural" in view && view.success ? "success" : "failure")
          if (gold) criticalMoment()
          onVerdict?.()
        }, ((ROLL_AT.verdict - ROLL_AT.total) * 1000) / slow)
      }, ((ROLL_AT.total - ROLL_AT.land) * 1000) / slow)
    }, (ROLL_AT.land * 1000) / speed)
    return () => {
      hush()
      clearTimeout(timer)
    }
  }, [key])
  const phase: VRRollPhase = key === null ? "waiting" : at?.key === key ? at.phase : "rolling"
  return { key: key ?? "", phase, since: at?.key === key ? (at?.since ?? 0) : performance.now(), seconds: ROLL_AT.land / speed }
}

// The same object until what it says changes, so the panel is drawn again only when there is something new on it.
function useSame<T>(value: T): T {
  const was = useRef({ value, said: JSON.stringify(value) })
  const said = JSON.stringify(value)
  if (said !== was.current.said) was.current = { value, said }
  return was.current.value
}

// Whether the scene is running in front of the player. Putting on the headset can hold the page still for many seconds
// while the scene is made ready, and a roll timed through that would throw itself before anyone saw it.
function useAwake(inside: boolean) {
  const [awake, setAwake] = useState(false)
  useEffect(() => {
    setAwake(false)
    if (!inside) return
    let onTime = 0
    let last = performance.now()
    const ticks = setInterval(() => {
      const now = performance.now()
      onTime = now - last < 500 ? onTime + 1 : 0
      last = now
      if (onTime < 5) return
      clearInterval(ticks)
      setAwake(true)
    }, 200)
    return () => clearInterval(ticks)
  }, [inside])
  return awake
}

// When a button began to fill, so the panel can draw how far it is.
function useFill(filling: boolean): VRFill | undefined {
  const from = useRef(0)
  if (!filling) from.current = 0
  else if (!from.current) from.current = performance.now()
  return filling ? { from: from.current, ms: AUTO_ROLL_FILL } : undefined
}

/** The paragraph's roll, thrown again each time its paragraph comes up. */
export function useVRStoryRoll(key: string | null, view: RollView | undefined, pace: RollPace): VRBoardRoll | undefined {
  const play = useThrow(view ? key : null, view ?? null, pace)
  return useSame(view && key !== null ? boardRoll(view, play) : undefined)
}

/** The player's own roll. `id` names the card it is on, and a new one starts over. */
export function useVRCardRoll(o: {
  id: string | null
  /** The player is in the headset, and the scene is up. */
  inside: boolean
  mode: CardRollMode | null
  actor?: { name: string; portrait?: string } | null
  forced?: number[]
  pace: RollPace
  onRoll: (dice: number[], rerolled?: number, extra?: CardRollExtra) => void
  onContinue?: () => void
}) {
  const { id, mode, actor } = o
  const fresh = { id, dice: null as number[] | null, throws: 0, choice: "none" as "none" | "asking" | "spent", setAside: undefined as number | undefined, bardic: undefined as number | undefined, sent: false }
  const [kept, setKept] = useState(fresh)
  // One card's throw is never shown on the next.
  const mine = id !== null && kept.id === id ? kept : fresh
  useEffect(() => {
    if (id === null) setKept(fresh)
  }, [id])
  const change = (next: Partial<typeof fresh>) => setKept({ ...mine, ...next })
  const roll = mode?.roll
  const ask = roll && actor ? cardAsk(roll, actor, mine.bardic) : null
  const dice = mode?.made ?? mine.dice
  const view = roll && ask ? cardShown(ask, roll, dice, mode?.result) : null
  const bardic = roll && ask ? bardicAfterMiss(roll, ask) : []
  const rescuable = Boolean(roll?.inspiration || bardic.length)
  const send = (thrown: number[], next: Partial<typeof fresh> = {}, rerolled?: number, extra?: CardRollExtra) => {
    if (mine.sent) return
    change({ ...next, sent: true })
    o.onRoll(thrown, rerolled, extra)
  }
  const play = useThrow(id !== null && dice ? `${id}:${mine.throws}:${dice.join()}` : null, view, o.pace, () => {
    if (!roll || !ask || !mine.dice || mine.sent || !rescuable) return
    const now = thrownView(ask, mine.dice)
    // A throw again with Heroic Inspiration stands. A first throw that succeeds, or cannot be rescued, is sent as it is.
    if (mine.choice === "spent") return send(mine.dice, {}, mine.setAside)
    if (now.success || !(roll.inspiration || (!alwaysMisses(now) && bardic.length))) return send(mine.dice, {}, undefined, !now.success && bardic.length ? { keepInspiration: true } : undefined)
    change({ choice: "asking" })
  })

  // While the story before it is still being told, the roll is known but has no card yet.
  const toThrow = Boolean(id !== null && view && !dice)
  const throwIt = () => {
    if (!roll || !toThrow) return
    const thrown = throwDice(roll, o.forced)
    if (rescuable) change({ dice: thrown })
    else send(thrown, { dice: thrown })
  }
  const asking = mine.choice === "asking" && mine.dice !== null && !mode?.made
  const keep = () => {
    if (asking && mine.dice) send(mine.dice, { choice: "none" }, undefined, bardic.length ? { keepInspiration: true } : undefined)
  }
  const spendHeroic = () => {
    if (!asking || !mine.dice) return
    const again = throwAgain(mine.dice)
    change({ dice: again.dice, setAside: again.setAside, choice: "spent", throws: mine.throws + 1 })
  }
  const spendBardic = (assistId: string) => {
    const assist = bardic.find((a) => a.id === assistId)
    if (!asking || !mine.dice || !assist) return
    const rolled = 1 + Math.floor(Math.random() * (assist.die ?? 6))
    send(mine.dice, { choice: "spent", bardic: rolled }, undefined, { bardicAssist: { assistId, rolled } })
  }
  const awake = useAwake(o.inside)
  const waitsOnHelp = Boolean(roll?.assists?.length || roll?.appliedAssists?.length)
  const throwFill = useFill(useAutoRoll(awake && toThrow && !waitsOnHelp, throwIt))
  const keepFill = useFill(useAutoRoll(asking, keep, AUTO_KEEP_WAIT))
  const done = Boolean(view && dice && play.phase === "verdict" && mode?.made && !mode.resolving && o.onContinue)
  const leaveFill = useFill(useAutoRoll(done, () => o.onContinue?.(), 1000))

  let card: VRCardRoll | undefined
  if (roll && view && mode) {
    const drawn = boardRoll(view, play)
    const { versus } = roll
    card = {
      title: `${cardRollTitle(roll)}${dice ? "" : " Needed"}`,
      roll: {
        ...drawn,
        prompt: mode.prompt,
        // A contest is rolled against what the other side made.
        ...(versus
          ? { mode: { name: `${versus.name} · ${versus.skill}`, why: sum([versus.natural], versus.modifier, versus.natural + versus.modifier) }, against: { label: "vs", dc: roll.dc } }
          : {}),
        ...(toThrow ? { action: "roll:throw", fill: throwFill } : {}),
      },
      resolving: Boolean(dice && play.phase === "verdict" && mode.resolving),
      asking: asking && ask && mine.dice ? { bardic: alwaysMisses(thrownView(ask, mine.dice)) ? [] : bardic, heroic: Boolean(roll.inspiration), fill: keepFill } : null,
      leave: done ? { fill: leaveFill } : null,
    }
  }
  return { card: useSame(card), throwIt, keep, spendHeroic, spendBardic }
}
