// Moving by pointing at the stage (@d20/ui/stage/steps): while a hero may act, the floor under the pointer shows the way
// there, what it costs and who may strike, and a click takes it at once. Move lifts the camera over them. Jump marks the
// windows near, dim where one is out of reach, and shows the leap to anywhere else. Sneak goes quietly.
//
// What a step comes to is read from the engine's own `stepOf` (@d20/gm-core/sheet/step), so nothing is shown that the
// engine would refuse. The engine decides again as the step is taken. No model is asked anything.

import { type Aware, type AwareFloor } from "@d20/gm-core/sheet/awareness"
import type { Step, StepCommand } from "@d20/gm-core/sheet/step"
import type { Stage } from "@d20/stage"
// Not from the whole stage, which would load it with the page instead of when a scene opens.
import { type GroundMark, type GroundPoint, leapPoint } from "@d20/stage/ground-marks"
import type { StoryBeat } from "@d20/gm-core/story/beats"
import { LeapMark, type StepFacts, type StepNews, StepReadout, StepRolls } from "@d20/ui/stage/steps"
import { TACTICS_TONE } from "@d20/ui/stage/tactics"
import { type RefObject, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react"
import { Vector3 } from "three"
import { floorPath } from "./tactics-layer"

const METRES = 0.3048
// The least time between two readings of the way as the pointer moves, in milliseconds, and how far it moves first.
const PACE = 70
const STIR = 0.12
// How far off a window may be and still be marked, in metres: one out of reach says why.
const WINDOWS_WITHIN = 16
// How near a second tap falls to the first to take what it showed, in pixels.
const SAME_TAP = 34
// How long the rolls of a step stand over the hero, in milliseconds.
const NEWS_FOR = 6000

type Rules = typeof import("@d20/gm-core/sheet/step")
let loaded: Rules | null = null

type Mover = Parameters<Rules["stepper"]>[0]["hero"]
type Game = NonNullable<Parameters<Rules["stepper"]>[0]["game"]>
type Went = Extract<Step, { ok: true }>
type Aimed = { command: StepCommand; step: Step; at: GroundPoint }
type Way = { id: string; label: string; sill: GroundPoint; /** Just clear of the wall on either side, at the sill's height. */ sides: { x: number; y: number; z: number }[]; command: StepCommand; /** Why it cannot be leapt in at from here. */ refused?: string }

/** What the stage's pointer handlers ask of the layer, in the canvas's CSS pixels. */
export type StepPointer = {
  /** Whether the floor is what is pointed at now, whoever or whatever stands in the way: a leap is being picked. */
  picking: boolean
  hover: (x: number, y: number) => void
  leave: () => void
  press: (x: number, y: number, touch: boolean) => void
}

const SKILL: Record<string, string> = { str: "Strength", dex: "Dexterity" }
const titled = (word: string) => SKILL[word] ?? word.replace(/(^|-)(\w)/g, (_all, dash: string, letter: string) => (dash ? " " : "") + letter.toUpperCase())

/** What a step comes to, in the readout's words. */
export function stepFacts(command: StepCommand, step: Step): StepFacts {
  if (!step.ok) return { ok: false, reason: step.reason }
  const { move, quiet } = step
  return {
    ok: true,
    how: command.how,
    feet: Math.round(move.feet),
    short: !!step.short,
    takesAll: command.how === "jump" && !!command.via && step.left === 0,
    rolls: [...(move.checksRequired ?? []).map(({ check }) => `${titled(check.skill)} DC ${check.dc}`), ...(quiet && quiet.when !== "already" ? ["Stealth"] : [])],
    dangers: step.dangers,
    threats: step.threats.map((threat) => threat.name),
    ...(quiet?.spends ? { spends: quiet.spends === "bonus" ? "Bonus Action" : "Action" } : {}),
  }
}

/** What a hero's own steps rolled, and who noticed them, from the story's beats. The leap itself was seen. */
export function stepNews(beats: readonly StoryBeat[], heroId: string): StepNews[] {
  return beats.flatMap((beat, i): StepNews[] => {
    if (!beat.by.pointed || beat.by.character !== heroId) return []
    const key = `${i}`
    if (beat.kind === "roll" && !beat.attack) return [{ key, text: beat.check, roll: `${beat.total} / DC ${beat.dc}`, good: beat.success }]
    return beat.kind === "feature" && beat.sensed ? [{ key, text: beat.text }] : []
  })
}

// The way of a step on the floor: footsteps where it is walked, dots through the air where it is leapt, a ring where it
// ends, and a red spot where a foe may strike.
function stepMarks(stage: Stage, start: GroundPoint, step: Went): { marks: GroundMark[]; end: GroundPoint } {
  const color = TACTICS_TONE.move.hex
  const { move } = step
  const marks: GroundMark[] = []
  let from = start
  let walked: GroundPoint[] = [start]
  const lay = () => {
    if (walked.length > 1) marks.push({ kind: "steps", path: walked, color, opacity: 0.8 })
    walked = [from]
  }
  move.path.forEach((point, index) => {
    const leg = move.segments?.find((segment) => segment.fromIndex <= index && segment.toIndex >= index + 1)
    const flat = { x: point.x * METRES, z: point.y * METRES }
    const raised = point.z ? point.z * METRES : undefined
    if (leg?.method === "jump" || leg?.method === "drop") {
      lay()
      const to = { ...flat, y: raised ?? stage.landingHeight(flat, from.y) }
      const peak = leg.peakZ === undefined ? Math.max(from.y ?? 0, to.y) + 0.5 : Math.max(leg.peakZ * METRES, (from.y ?? 0) + 0.4, to.y + 0.4)
      marks.push({ kind: "arc", from, to, peak, color })
      from = to
      walked = [to]
      return
    }
    const way = raised === undefined ? floorPath(stage, from, [flat]) : [from, { ...flat, y: raised }]
    walked.push(...way.slice(1))
    from = way[way.length - 1]
  })
  lay()
  marks.push({ kind: "ring", at: from, radius: 0.44, color, opacity: 0.85, width: 0.045 })
  for (const threat of step.threats) {
    const at = { x: threat.at.x * METRES, z: threat.at.y * METRES }
    marks.push({ kind: "spot", at: { ...at, y: stage.floorHeight(start, at) }, color: TACTICS_TONE.far.hex, radius: 0.13 })
  }
  return { marks, end: from }
}

/** What the raised view looks toward: the windows near a hero while a leap is picked, else the foes or the places near them. */
export function stepGoals(stage: Stage, floor: AwareFloor, castId: string, foes: readonly string[], jump: boolean): { x: number; y: number; z: number }[] {
  const me = stage.castAt(castId)
  const near = (points: { x: number; y: number; z: number }[], within: number) =>
    points
      .map((point) => ({ point, far: Math.hypot(point.x - me.x, point.z - me.z) }))
      .filter(({ far }) => far <= within)
      .sort((a, b) => a.far - b.far)
      .map(({ point }) => point)
  const windows = jump ? near((floor.links ?? []).flatMap((link) => (link.kind === "window" ? [sillOf(stage, link, me.y ?? 0)] : [])), 14) : []
  if (windows.length) return windows
  const people = near(
    foes.map((id) => stage.castAt(id)).map((c) => ({ x: c.x, y: (c.y ?? 0) + 1, z: c.z })),
    18
  )
  if (people.length) return people.slice(0, 3)
  // With nobody to fight, the places of the scene near them, but the one they stand in.
  return near(
    (floor.places ?? []).map(({ at }) => ({ x: at.x * METRES, y: (at.z ?? 0) * METRES + 0.5, z: at.y * METRES })),
    12
  )
    .filter((place) => Math.hypot(place.x - me.x, place.z - me.z) > 1.5)
    .slice(0, 3)
}

type Link = NonNullable<AwareFloor["links"]>[number]
/** The middle of a window's sill, a little over it, in the stage's metres. */
function sillOf(stage: Stage, link: Link, from = 0) {
  const middle = { x: ((link.from.x + link.to.x) / 2) * METRES, z: ((link.from.y + link.to.y) / 2) * METRES }
  return { ...middle, y: Math.max(stage.landingHeight(middle, from), 0) + (link.height ? link.height * METRES : 1) + 0.25 }
}

// What of a character a step reads, by value: the caller's characters are new objects on every render.
const told = (c: Aware & { movementUsed?: number; image?: unknown }) =>
  JSON.stringify([c.id, c.position, c.hitPoints, c.healthPercent, c.dead, c.fled, c.actionUsed, c.bonusActionUsed, c.movementUsed, c.conditions, c.turnEffects, c.spellEffects])

export function StepLayer({
  stage,
  floor,
  heroId,
  castId,
  characters,
  fight,
  encounterId,
  game,
  story,
  jump,
  sneak,
  compact,
  pointer,
  onStep,
}: {
  stage: Stage
  floor: AwareFloor
  heroId: string
  /** The hero's figure on the stage. */
  castId: string
  /** Everyone here, as the story has told them so far. */
  characters: readonly Aware[]
  fight: boolean
  encounterId: string | undefined
  /** The state of the game that changes the floor: doors unlocked, ice laid, ropes hung. */
  game: Game | undefined
  /** The turn's story, for the rolls a step throws. */
  story: readonly StoryBeat[]
  jump: boolean
  sneak: boolean
  compact: boolean
  pointer: RefObject<StepPointer | null>
  onStep: (command: StepCommand) => void
}) {
  const [rules, setRules] = useState(loaded)
  useEffect(() => {
    if (rules) return
    let live = true
    void import("@d20/gm-core/sheet/step")
      .then((module) => {
        loaded = module
        if (live) setRules(module)
      })
      .catch((error) => console.error("[step] the rules did not load", error))
    return () => {
      live = false
    }
  }, [rules])

  const key = characters.map(told).join("|")
  const gameKey = JSON.stringify([game?.hazards, game?.worldObjects, game?.worldState?.flags])
  const read = useMemo(() => {
    const hero = characters.find((c) => c.id === heroId)
    if (!rules || !hero?.position) return null
    const others = characters.filter((c) => c.id !== heroId)
    const ready = rules.stepper({ floor, hero: hero as unknown as Mover, others: others as unknown as Mover[], fight, ...(encounterId ? { encounterId } : {}), ...(game ? { game } : {}) })
    const at = { x: hero.position.x * METRES, z: hero.position.y * METRES }
    const figure = stage.castAt(castId)
    const start: GroundPoint = { ...at, y: hero.position.z ? hero.position.z * METRES : stage.floorHeight({ x: figure.x, z: figure.z, y: figure.y }, at) }
    return { ...ready, start }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rules, key, gameKey, floor, heroId, castId, fight, encounterId, stage])

  const [aimed, setAimed] = useState<Aimed | null>(null)
  const latest = useRef({ read, jump, sneak, aimed, onStep })
  latest.current = { read, jump, sneak, aimed, onStep }
  // What was pointed at belongs to where everyone stood and to how the hero was to go.
  useEffect(() => setAimed(null), [read, jump, sneak])

  const pick = useCallback(
    (x: number, y: number) => {
      const water = latest.current.read?.floor.water
      return rules ? stage.pickFloor(x, y, (at) => rules.inWater(water, { x: at.x / METRES, y: at.z / METRES })) : null
    },
    [rules, stage]
  )
  const aimAt = useCallback(
    (x: number, y: number): Aimed | null => {
      const { read, jump, sneak } = latest.current
      const spot = read && rules && pick(x, y)
      if (!spot) return null
      const at = rules.pointedAt(read.floor, { x: spot.x / METRES, y: spot.z / METRES }, spot.y / METRES)
      const command: StepCommand = { at, how: jump ? "jump" : "walk", ...(sneak ? { sneak: true } : {}) }
      const step = read.step(command)
      return !step.ok && step.here ? null : { command, step, at: spot }
    },
    [rules, pick]
  )

  const hovering = useRef<{ timer?: ReturnType<typeof setTimeout>; at?: { x: number; y: number }; read: number; spot?: GroundPoint }>({ read: 0 })
  const stop = () => {
    clearTimeout(hovering.current.timer)
    hovering.current = { read: hovering.current.read }
  }
  useEffect(() => stop, [])
  useImperativeHandle(
    pointer,
    () => ({
      picking: jump,
      hover: (x, y) => {
        const h = hovering.current
        h.at = { x, y }
        if (h.timer) return
        h.timer = setTimeout(
          () => {
            h.timer = undefined
            if (!h.at) return
            h.read = performance.now()
            const spot = pick(h.at.x, h.at.y)
            if (spot && h.spot && latest.current.aimed && Math.hypot(spot.x - h.spot.x, spot.z - h.spot.z, spot.y - (h.spot.y ?? 0)) < STIR) return
            h.spot = spot ?? undefined
            setAimed(aimAt(h.at.x, h.at.y))
          },
          Math.max(0, h.read + PACE - performance.now())
        )
      },
      leave: () => {
        stop()
        setAimed(null)
      },
      press: (x, y, touch) => {
        stop()
        const shown = latest.current.aimed
        // A finger has no hover, so its first tap shows the way and a second on the same spot takes it.
        if (touch) {
          const was = shown && stage.projectPoint(new Vector3(shown.at.x, shown.at.y ?? 0, shown.at.z))
          if (shown?.step.ok && was && Math.hypot(was.x - x, was.y - y) < SAME_TAP) {
            setAimed(null)
            latest.current.onStep(shown.command)
          } else setAimed(aimAt(x, y))
          return
        }
        const aim = aimAt(x, y)
        if (!aim?.step.ok) return setAimed(aim)
        setAimed(null)
        latest.current.onStep(aim.command)
      },
    }),
    [stage, pick, aimAt, jump]
  )

  // ── The windows in reach, while a leap is picked: worked out one at a time between frames, the nearest first ──
  const [ways, setWays] = useState<Way[]>([])
  useEffect(() => {
    setWays([])
    if (!jump || !read) return
    const { start } = read
    const windows = (read.floor.links ?? [])
      .filter((link) => link.kind === "window" && (link.state === undefined || link.state === "open" || link.state === "broken"))
      .map((link) => {
        const ends = [link.from, link.to].map((end) => ({ end, far: Math.hypot(end.x * METRES - start.x, end.y * METRES - start.z) })).sort((a, b) => b.far - a.far)
        return { link, far: ends[0].far, to: ends[0].end }
      })
      .filter(({ far }) => far <= WINDOWS_WITHIN)
      .sort((a, b) => a.far - b.far)
    let live = true
    let timer: ReturnType<typeof setTimeout>
    const next = () => {
      const window = windows.shift()
      if (!live || !window) return
      const { link, to } = window
      const command: StepCommand = { at: to, how: "jump", via: link.id, ...(sneak ? { sneak: true } : {}) }
      const step = read.step(command)
      const sill = sillOf(stage, link, read.start.y)
      const sides = [link.from, link.to].map((end) => ({ x: end.x * METRES, y: sill.y, z: end.y * METRES }))
      setWays((was) => [...was, { id: link.id, label: link.label, sill, sides, command, ...(step.ok ? {} : { refused: step.reason }) }])
      timer = setTimeout(next, 0)
    }
    timer = setTimeout(next, 0)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [jump, sneak, read, stage])

  // ── What the pointer shows, on the floor and beside it ──
  const drawn = useMemo(() => {
    if (!aimed || !read) return null
    if (aimed.step.ok) return stepMarks(stage, read.start, aimed.step)
    return { marks: [{ kind: "ring", at: aimed.at, radius: 0.3, color: TACTICS_TONE.far.hex, opacity: 0.7, width: 0.05 }] satisfies GroundMark[], end: aimed.at }
  }, [aimed, read, stage])
  useEffect(() => {
    if (!drawn) return
    stage.setGroundMarks(drawn.marks, "pointer")
    return () => stage.setGroundMarks([], "pointer")
  }, [stage, drawn])

  // ── What a step just taken rolled, over the hero for a while ──
  const rolled = useMemo(() => stepNews(story, heroId), [story, heroId])
  const seen = useRef({ heroId, count: rolled.length })
  const [news, setNews] = useState<StepNews[]>([])
  useEffect(() => {
    const was = seen.current.heroId === heroId ? Math.min(seen.current.count, rolled.length) : rolled.length
    seen.current = { heroId, count: rolled.length }
    if (rolled.length > was) setNews(rolled.slice(was))
    else if (!rolled.length) setNews([])
  }, [rolled, heroId])
  useEffect(() => {
    if (!news.length) return
    const timer = setTimeout(() => setNews([]), NEWS_FOR)
    return () => clearTimeout(timer)
  }, [news])

  // Where the line, the rolls and the windows' marks hang on the screen, each frame.
  const line = useRef<HTMLDivElement>(null)
  const newsAt = useRef<HTMLDivElement>(null)
  const marks = useRef(new Map<string, HTMLDivElement>())
  const wayKey = ways.map((way) => way.id).join("|")
  useEffect(() => {
    const arc = drawn?.marks.find((mark) => mark.kind === "arc")
    // Over the window's mark where a leap is through one, clear of those beside it.
    const sill = ways.find((way) => way.id === aimed?.command.via)?.sill
    const top = sill ? { ...sill, y: (sill.y ?? 0) + 0.35 } : arc ? leapPoint(arc, 0.5) : null
    const hang = drawn && (top ? new Vector3(top.x, top.y + 0.15, top.z) : new Vector3(drawn.end.x, (drawn.end.y ?? 0) + 0.3, drawn.end.z))
    if (!hang && !ways.length && !news.length) return
    let frame = 0
    let count = 0
    const tick = () => {
      if (hang && line.current) {
        const p = stage.projectPoint(hang)
        line.current.style.transform = `translate(-50%, -100%) translate(${Math.round(p.x)}px, ${Math.round(p.y - 8)}px)`
        line.current.style.visibility = p.visible ? "visible" : "hidden"
      }
      if (newsAt.current) {
        const me = stage.castAt(castId)
        const p = stage.projectPoint(new Vector3(me.x, (me.y ?? 0) + me.height + 0.2, me.z))
        newsAt.current.style.transform = `translate(-50%, -100%) translate(${Math.round(p.x)}px, ${Math.round(p.y - 8)}px)`
        newsAt.current.style.visibility = p.visible ? "visible" : "hidden"
      }
      for (const way of ways) {
        const el = marks.current.get(way.id)
        if (!el) continue
        const p = stage.projectPoint(new Vector3(way.sill.x, way.sill.y ?? 0, way.sill.z))
        el.style.transform = `translate(-50%, -50%) translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`
        // Whether the hull hides it is asked a few times a second.
        if (count % 12 === 0) el.style.visibility = p.visible && way.sides.some((side) => stage.inPlainView(side)) ? "visible" : "hidden"
      }
      count++
      frame = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(frame)
    // `ways` is told of by its key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, castId, drawn, wayKey, news])

  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      {ways.map((way) => (
        <div
          key={way.id}
          className="absolute top-0 left-0"
          style={{ visibility: "hidden" }}
          ref={(el) => {
            if (el) marks.current.set(way.id, el)
            else marks.current.delete(way.id)
          }}
        >
          <LeapMark
            label={way.label}
            lit={aimed?.command.via === way.id}
            refused={way.refused}
            onHover={(over) => {
              stop()
              setAimed(over && read ? { command: way.command, step: read.step(way.command), at: way.sill } : null)
            }}
            onClick={() => {
              if (way.refused) return
              stop()
              setAimed(null)
              onStep(way.command)
            }}
          />
        </div>
      ))}
      {news.length > 0 && (
        <div ref={newsAt} className="absolute top-0 left-0" style={{ visibility: "hidden" }}>
          <StepRolls news={news} />
        </div>
      )}
      {aimed && drawn && (
        <div ref={line} className="absolute top-0 left-0" style={{ visibility: "hidden" }}>
          <StepReadout step={stepFacts(aimed.command, aimed.step)} className={compact ? "max-w-[15rem]" : undefined} />
        </div>
      )}
    </div>
  )
}
