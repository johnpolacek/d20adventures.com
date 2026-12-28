"use client"

// Client half of /dev/stage: builds the set with the Stage runtime and shows a dense HUD for shots, tiers, the
// quality switches and render stats. three.js loads inside the effect, so nothing WebGL touches the server bundle.

import type { Element, FigureCondition, Flags, PropKind, Stage, StageStats, StoryLightSource, TierName } from "@d20/stage"
import { GESTURES as gestureNames, POSTURES as postureNames, type BodyCue } from "@d20/gm-core/story/beats"
import { compose, type Moment, planTakes } from "@d20/stage/director"
import { useEffect, useRef, useState } from "react"
import { effectSound } from "@d20/ui/sound/fx"
import { Button } from "@d20/ui/button"
import { Tip } from "@d20/ui/tooltip"

interface Props {
  setKey: string
  stagingKey: string | null
  params: Record<string, string | undefined>
  sets: string[]
  stagings: string[]
}
interface Speaker {
  id: string
  name: string
  role: string
  portrait?: string
}

const TIERS: TierName[] = ["mobile", "balanced", "high", "ultra"]
const pill = (on: boolean) => `rounded border px-1.5 py-0.5 ${on ? "border-[#f2c97a] bg-[#f2c97a33] text-[#f2c97a]" : "border-[#e6c89640] text-[#e9dcc3b0] hover:border-[#f2c97a99]"}`

const pick = "rounded border border-[#e6c89640] bg-[#0e0a06] px-1 text-[#e9dcc3]"

const CONDITIONS: FigureCondition[] = ["poisoned", "burning", "frozen", "invisible", "blessed", "stunned", "petrified"]

function BodyPreview({ stage }: { stage: Stage }) {
  const figures = stage.cast.filter(c => stage.isOnStage(c.id) && stage.models.active(c.id) && stage.models.items.get(c.id)?.body)
  const [subject, choose] = useState("")
  const [gesture, setGesture] = useState<BodyCue["gesture"]>("nod")
  const [posture, setPosture] = useState<BodyCue["posture"]>()
  const id = figures.find(c => c.id === subject)?.id ?? figures[0]?.id
  useEffect(() => () => { if (id) stage.bodyCue(id, null) }, [stage, id])
  if (!id) return null
  return (
    <div className="flex flex-wrap items-center gap-1">
      <span>Body language</span>
      <select aria-label="Actor" className={pick} value={id} onChange={e => choose(e.target.value)}>
        {figures.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      <select aria-label="Posture" className={pick} value={posture ?? ""} onChange={e => setPosture(postureNames.find(p => p === e.target.value))}>
        <option value="">neutral</option>
        {postureNames.map(p => <option key={p}>{p}</option>)}
      </select>
      <select aria-label="Gesture" className={pick} value={gesture ?? ""} onChange={e => setGesture(gestureNames.find(g => g === e.target.value))}>
        <option value="">no gesture</option>
        {gestureNames.map(g => <option key={g}>{g}</option>)}
      </select>
      <Button variant="plain" className={pill(false)} disabled={!stage.motion} onClick={() => stage.bodyCue(id, { gesture, posture })}>Play pose</Button>
      <Button variant="plain" className={pill(false)} onClick={() => stage.bodyCue(id, null)}>Reset pose</Button>
    </div>
  )
}

function ConditionPreview({ stage, demo }: { stage: Stage; demo: boolean }) {
  const figures = stage.cast.filter((c) => stage.models.active(c.id) && stage.isOnStage(c.id))
  const [subject, choose] = useState("")
  const [marks, setMarks] = useState<Record<string, FigureCondition[]>>(() =>
    demo ? Object.fromEntries(figures.map((c, i) => [c.id, [CONDITIONS[i % CONDITIONS.length]]])) : {}
  )
  useEffect(() => {
    for (const c of stage.cast) stage.setConditions(c.id, marks[c.id] ?? [])
  }, [stage, marks])
  const id = figures.find((c) => c.id === subject)?.id ?? figures[0]?.id
  if (!id) return null
  const current = marks[id] ?? []
  return (
    <div className="flex flex-wrap items-center gap-1">
      <span>Conditions</span>
      <select aria-label="Figure" className={pick} value={id} onChange={(e) => choose(e.target.value)}>
        {figures.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      {CONDITIONS.map((key) => {
        const on = current.includes(key)
        return (
          <Button key={key} variant="plain" aria-pressed={on} className={pill(on)}
            onClick={() => setMarks({ ...marks, [id]: on ? current.filter((k) => k !== key) : [...current, key] })}>
            {key}
          </Button>
        )
      })}
      <Button variant="plain" className={pill(false)} onClick={() => setMarks({})}>Clear all</Button>
    </div>
  )
}
// Keys such as covert-cargo/battle-on-the-boat, grouped by what comes before the slash.
function byAdventure(keys: string[]) {
  const groups: Record<string, string[]> = {}
  for (const k of keys) (groups[k.split("/")[0]] ??= []).push(k)
  return groups
}
// To another staging or set, keeping the played look when it is on, so the cast stay figures.
function go(to: { staging: string; set?: string }) {
  if (!to.staging && !to.set) return
  const q = new URLSearchParams(to.set ? { set: to.set, staging: to.staging } : { staging: to.staging })
  if (new URLSearchParams(location.search).get("look") === "play") q.set("look", "play")
  location.assign(`/dev/stage?${q}`)
}

// The director's takes, played by whoever is picked in the from and to lists, or the staging's first two cast members
// (a acts, b is acted on), with the effect or the fall the moment would bring, so the impact and the move can be judged
// as they play. A bolt, a ray and a burst take the element picked beside them, or their own when none is.
type Play = "reach" | "grab" | "purse" | "slash" | "bolt" | "beam" | "burst" | "fall" | null
const ELEMENTS: Element[] = ["fire", "frost", "lightning", "radiant", "nature", "shadow", "arcane"]
const TAKES: { key: string; moment: (a: string, b: string, s: Stage) => Moment; play: Play }[] = [
  { key: "establish", moment: (a, b) => ({ kind: "establish", party: [a, b] }), play: null },
  { key: "introduce", moment: (a) => ({ kind: "introduction", who: a }), play: null },
  { key: "calm", moment: (a, b) => ({ kind: "line", speaker: a, listener: b, tone: "calm" }), play: null },
  { key: "reply", moment: (a, b) => ({ kind: "line", speaker: b, listener: a, tone: "calm" }), play: null },
  { key: "tense", moment: (a, b) => ({ kind: "line", speaker: a, listener: b, tone: "tense" }), play: null },
  { key: "hushed", moment: (a, b) => ({ kind: "line", speaker: a, listener: b, tone: "hushed" }), play: null },
  { key: "shout", moment: (a, b) => ({ kind: "line", speaker: a, listener: b, tone: "loud" }), play: null },
  { key: "windup", moment: (a, b) => ({ kind: "windup", actor: a, target: b, outcome: "hit" }), play: null },
  { key: "hit", moment: (a, b) => ({ kind: "strike", actor: a, target: b, outcome: "hit" }), play: "slash" },
  { key: "crit windup", moment: (a, b) => ({ kind: "windup", actor: a, target: b, outcome: "crit", ours: true }), play: null },
  { key: "crit", moment: (a, b) => ({ kind: "strike", actor: a, target: b, outcome: "crit" }), play: "slash" },
  { key: "miss", moment: (a, b) => ({ kind: "strike", actor: a, target: b, outcome: "miss" }), play: null },
  { key: "fumble", moment: (a, b) => ({ kind: "strike", actor: a, target: b, outcome: "fumble" }), play: null },
  { key: "bolt", moment: (a, b) => ({ kind: "spell", actor: a, target: b, outcome: "hit" }), play: "bolt" },
  { key: "ray", moment: (a, b) => ({ kind: "spell", actor: a, target: b, outcome: "hit" }), play: "beam" },
  { key: "burst", moment: (a) => ({ kind: "spell", actor: a, area: true, outcome: "hit" }), play: "burst" },
  { key: "kill", moment: (a, b) => ({ kind: "kill", victim: b, killer: a }), play: "fall" },
  { key: "death save", moment: (a) => ({ kind: "deathSave", hero: a, success: false }), play: null },
  { key: "nat 20", moment: (a) => ({ kind: "check", actor: a, success: true, natural: 20, ours: true }), play: null },
  { key: "pickpocket", moment: (a, b) => ({ kind: "theft", thief: a, mark: b, part: "try" }), play: "reach" },
  { key: "purse lifted", moment: (a, b) => ({ kind: "theft", thief: a, mark: b, part: "lifted" }), play: "purse" },
  { key: "caught", moment: (a, b) => ({ kind: "theft", thief: a, mark: b, part: "caught" }), play: "grab" },
  { key: "heal", moment: (a, b) => ({ kind: "heal", actor: a, target: b }), play: null },
  {
    key: "monster",
    moment: (a, b, s) => {
      const c = s.castAt(b)
      return { kind: "entrance", who: b, monster: true, from: [c.x + Math.sin(c.ry) * 8, c.z + Math.cos(c.ry) * 8], home: [c.x, c.z] }
    },
    play: null,
  },
  {
    key: "prowl",
    moment: (a, b, s) => {
      const c = s.castAt(b)
      return { kind: "entrance", who: b, monster: true, from: [c.x + Math.sin(c.ry) * 8, c.z + Math.cos(c.ry) * 8], home: [c.x, c.z], speed: 0.45 }
    },
    play: null,
  },
]
let takeCount = 0
function playTake(stage: Stage, t: (typeof TAKES)[number], from: string, to: string, element: Element | "") {
  const [first, second] = stage.cast.filter((c) => stage.isOnStage(c.id)).map((c) => c.id)
  const a = from || (to === first ? second : first)
  const b = to || (a === first ? second : first)
  if (!a || !b || a === b) return
  for (const id of [a, b]) if (stage.isDown(id)) stage.setDown(id, false, true)
  const moment = t.moment(a, b, stage)
  // An entrance is walked: from where they come on to where they stood, a moment after the shot opens.
  if (moment.kind === "entrance") stage.placeCast(moment.who, [moment.from[0], moment.from[1]], [moment.home[0], moment.home[1]])
  const [plan] = planTakes([moment], `dev:${takeCount++}`)
  const take =
    plan &&
    compose(plan, {
      cast: stage.cast.filter((c) => stage.isOnStage(c.id)),
      clear: (from, at) => !stage.reach(from.id, at, 4).short,
      sees: (lens, height, spots) => stage.sees(lens, height, spots),
    })
  if (!take) return
  stage.shot(take.shot, { instant: take.cut, follow: take.follow, duration: take.duration, ease: take.ease, move: take.move, impact: take.impact, light: take.light, take: take.label, planted: take.planted, portrait: take.portrait })
  if (moment.kind === "entrance") setTimeout(() => void stage.moveCast(moment.who, [moment.home[0], moment.home[1]], { speed: moment.speed }), 1400)
  void stage.shotSettled().then(() => {
    if (t.play === "reach") stage.handTo(a, b)
    if (t.play === "grab") {
      stage.handTo(a, null)
      stage.faceCast(b, a)
      stage.handTo(b, a)
    }
    if (t.play === "purse") void stage.prop("pouch", a)
    if (t.play === "slash") void stage.effect("slash", a, b)
    if (t.play === "bolt") void stage.effect("bolt", a, b, element || "lightning")
    if (t.play === "beam") void stage.effect("beam", a, b, element || "frost")
    if (t.play === "burst") void stage.effect("burst", a, undefined, element || "fire")
    if (t.play === "fall") {
      void stage.effect("slash", a, b)
      setTimeout(() => stage.setDown(b, true), 900)
    }
  })
}

// An object handed from one cast member to another, picked beside the button: the staging's first two unless chosen.
// &prop=<kind> picks the object, scrollcase if not.
function handOff(stage: Stage, from: string, to: string) {
  const [a, b] = stage.cast.filter((c) => stage.isOnStage(c.id) && !stage.isDown(c.id)).map((c) => c.id)
  const giver = from || a
  const receiver = to || b
  if (!giver || !receiver || giver === receiver) return
  void stage.prop((new URLSearchParams(location.search).get("prop") ?? "scrollcase") as PropKind, giver, receiver)
}

function flagsFrom(p: Props["params"]): Partial<Flags> {
  const f: Partial<Flags> = { optimized: p.opt !== "before", gpuProfile: p.gpu === "on" }
  if (p.crowd === "procedural" || p.crowd === "cards" || p.crowd === "hybrid") f.crowd = p.crowd
  if (p.aa === "off" || p.aa === "fxaa" || p.aa === "smaa" || p.aa === "msaa") f.aa = p.aa
  if (p.ao === "on" || p.ao === "off") f.ao = p.ao === "on"
  if (p.bloom === "on" || p.bloom === "off") f.bloom = p.bloom === "on"
  if (p.dof === "on" || p.dof === "off") f.dof = p.dof === "on"
  if (p.paint === "uniform" || p.paint === "depth") f.paint = p.paint
  if (p.drs === "on" || p.drs === "off") f.dynamicResolution = p.drs === "on"
  if (p.dpr && Number(p.dpr) > 0) f.dpr = Number(p.dpr)
  if (p.cardr && Number(p.cardr) > 0) f.cardRadius = Number(p.cardr)
  if (p.brush && Number(p.brush) >= 0) f.brush = Number(p.brush)
  if (p.figures === "on" || p.figures === "off") f.figures = p.figures === "on"
  if (p.shadowcache === "on" || p.shadowcache === "off") f.shadowCache = p.shadowcache === "on"
  if (p.contacts === "on" || p.contacts === "off") f.contactShadows = p.contacts === "on"
  if (p.capsules === "on" || p.capsules === "off") f.capsuleShadows = p.capsules === "on"
  return f
}

export function StageViewer({ setKey, stagingKey, params, sets, stagings }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<Stage | null>(null)
  const [status, setStatus] = useState("Loading")
  const [ready, setReady] = useState(false)
  const [title, setTitle] = useState("")
  // Whether the staged set has a played look, so its cast can stand as the adventure's figures (&look=play).
  const [playable, setPlayable] = useState(false)
  const [shots, setShots] = useState<[string, string | undefined][]>([])
  const [stats, setStats] = useState<StageStats | null>(null)
  // &panel=0 starts with the panel put away, as h does: for a page that frames this one.
  const [hidden, setHidden] = useState(params.panel === "0")
  // Everything below the shot buttons sits in a collapsed section; whether it was left open is remembered per browser.
  const [more, setMore] = useState(false)
  useEffect(() => {
    try {
      setMore(localStorage.getItem("stage-viewer-more") === "1")
    } catch {}
  }, [])
  const [speaker, setSpeaker] = useState<Speaker | null>(null)
  // Who hands the object over and who takes it, for the hand-off button, and who acts and who is acted on in a take.
  // The element a bolt, a ray or a burst takes.
  const [giver, setGiver] = useState("")
  const [receiver, setReceiver] = useState("")
  const [element, setElement] = useState<Element | "">("")
  const bubbleRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    let cancelled = false
    let stage: Stage | null = null
    let interval: ReturnType<typeof setInterval> | null = null
    ;(async () => {
      const [{ createStage }, { SETS, STAGINGS }, threeKit] = await Promise.all([import("@d20/stage"), import("@d20/stage/sets"), import("@d20/stage/three-kit")])
      const loaded = stagingKey ? await STAGINGS[stagingKey]?.() : null
      // &painted=0: the set as built, under the brush filter, where a staging would show its paintings.
      const staging = loaded && params.painted === "0" ? { ...(loaded as object), painted: false } : loaded
      const stagedSet = staging && typeof staging === "object" && "set" in staging ? String((staging as { set: string }).set) : null
      const key = params.set ? setKey : stagedSet && SETS[stagedSet] ? stagedSet : setKey
      const set = await SETS[key]()
      if (cancelled) return
      const tier = TIERS.includes(params.tier as TierName) ? (params.tier as TierName) : "auto"
      // &look=play: the game's own stage in the set's played look, as components/stage/use-stage.ts builds it.
      const { builtPlay, playedLook } = await import("@/asset-library/play")
      const played = stagedSet === key ? playedLook(key) : null
      setPlayable(!!played)
      const look = params.look === "play" ? played : null
      let selected = look
      if (params.alternative && params.look === "play" && !played && stagedSet === key) {
        const { comparisonPreview } = await import("@/asset-library/alternatives")
        selected = await comparisonPreview(key, params.alternative)
        if (!selected) throw new Error("Unknown preview for this set")
      } else if (params.alternative) {
        const { alternativesFor } = await import("@/asset-library/alternatives")
        const choices = look ? alternativesFor(key) : []
        if (!choices.some((c) => c.previousId === params.alternative)) {
          const choice = choices.find((c) => c.id === params.alternative)
          if (!choice) throw new Error("Unknown alternative for this played set")
          const alternative = await choice.load()
          if (!alternative.look.buildId) throw new Error("This comparison is only available in the Asset Library")
          selected = alternative.look
        }
      }
      const { auditMeshes } = await import("@d20/stage/materials/pbr-reference")
      const built = selected ? await builtPlay(set, staging, selected, { tier, changes: params.changes?.split(",") }) : null
      stage = await createStage({
        container,
        // &ambient=leaves,mist: try presets on any set, in place of its own.
        set: params.ambient === undefined ? (built?.set ?? set) : { ...((built?.set ?? set) as object), ambientMotion: { layers: params.ambient.split(",").filter(Boolean).map((preset) => ({ preset })) } },
        staging: built?.staging ?? (stagedSet === key ? staging : null),
        tier,
        flags: { ...built?.flags, ...flagsFrom(params) },
        motion: params.motion !== "0",
        onProgress: setStatus,
        dress: built ? (s) => built.dress(s) : undefined,
      })
      if (cancelled) {
        stage.dispose()
        return
      }
      // The DOM-free set check cannot see the materials supplied by loaded models.
      for (const group of ["hero-props", "lab:trees"]) {
        const root = stage.scene.getObjectByName(group)
        if (!root) continue
        const failures = auditMeshes(root)
        if (failures.length) throw new Error(failures.join("\n"))
      }
      stage.listen((event) => { if (event.type === "effect" || event.type === "body") effectSound(event, !!stage?.outdoors) })
      stageRef.current = stage
      if (params.shot) stage.shot(params.shot, { instant: true })
      ;(window as unknown as { __stage?: Stage; __threeKit?: typeof threeKit }).__stage = stage
      ;(window as unknown as { __threeKit?: typeof threeKit }).__threeKit = threeKit
      setTitle(stage.set.title)
      setShots(Object.entries(stage.shots).map(([k, s]) => [k, s.label]))
      await stage.firstFrame
      setReady(true)
      interval = setInterval(() => setStats(stage?.stats() ?? null), 500)
    })().catch((error) => {
      console.error(error)
      setStatus(`Failed: ${error instanceof Error ? error.message : String(error)}`)
      ;(window as unknown as { __stageError?: string }).__stageError = String(error instanceof Error ? error.message : error)
    })
    return () => {
      cancelled = true
      if (interval) clearInterval(interval)
      stage?.dispose()
      stageRef.current = null
      ;(window as unknown as { __stage?: Stage }).__stage = undefined
    }
  }, [setKey, stagingKey])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches?.("input,textarea,select")) return
      if (e.key === "h" || e.key === "H") setHidden((h) => !h)
      if (e.key === "Escape") setSpeaker(null)
      const i = Number(e.key) - 1
      if (i >= 0 && i < shots.length) stageRef.current?.shot(shots[i][0])
    }
    addEventListener("keydown", onKey)
    return () => removeEventListener("keydown", onKey)
  }, [shots])

  // The speaker's bubble follows their head.
  useEffect(() => {
    if (!speaker) return
    let raf = 0
    const follow = () => {
      raf = requestAnimationFrame(follow)
      const p = stageRef.current?.project(speaker.id)
      const el = bubbleRef.current
      if (!p || !el) return
      el.style.opacity = p.visible ? "1" : "0"
      el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%) scale(${Math.min(1, Math.max(0.6, 16 / p.distance)).toFixed(3)})`
    }
    follow()
    return () => cancelAnimationFrame(raf)
  }, [speaker])

  const stage = stageRef.current
  const set = (fn: (s: Stage) => void) => {
    if (stageRef.current) fn(stageRef.current)
    setStats(stageRef.current?.stats() ?? null)
  }
  const onPointer = (() => {
    let down: [number, number] | null = null
    return {
      onPointerDown: (e: React.PointerEvent) => {
        down = [e.clientX, e.clientY]
      },
      onPointerUp: (e: React.PointerEvent) => {
        const s = stageRef.current
        if (!s || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return
        const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
        const id = s.pick(e.clientX - r.left, e.clientY - r.top)
        const c = id ? s.cast.find((m) => m.id === id) : null
        setSpeaker(c ? { id: c.id, name: c.name, role: c.role, portrait: c.art.portrait } : null)
      },
    }
  })()

  return (
    <div className="fixed inset-0 z-screen overflow-hidden bg-[#0d0b09] font-serif text-[#e9dcc3]">
      <div ref={containerRef} className="absolute inset-0" {...onPointer} />
      {!ready && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#0d0b09]">
          <div className="text-2xl tracking-label text-[#f2c97a]">{(title || setKey).toUpperCase()}</div>
          <div className="mt-3 text-sm opacity-70">{status}</div>
        </div>
      )}
      {speaker && (
        <>
          <div
            ref={bubbleRef}
            className="pointer-events-none absolute top-0 left-0 z-20 max-w-[260px] rounded-lg border border-[#e6c89660] bg-[#f4ead6] px-3 py-1.5 text-xs text-[#2a1f14] shadow-lg"
          >
            {speaker.name}
          </div>
          <div className="absolute right-4 bottom-4 z-20 flex w-[340px] items-center gap-3 rounded-md border border-[#e6c89640] bg-[#0e0a06d0] p-2 backdrop-blur-sm">
            {speaker.portrait && <img src={speaker.portrait} alt="" className="h-20 w-20 rounded object-cover object-top" />}
            <div className="text-xs">
              <div className="text-sm text-[#f2c97a]">{speaker.name}</div>
              <div className="opacity-70">{speaker.role}</div>
            </div>
          </div>
        </>
      )}
      {ready && stage && (
        <div hidden={hidden} className="absolute top-3 left-3 z-20 max-w-[520px] space-y-1.5 rounded-md border border-[#e6c89640] bg-[#0e0a06b0] px-3 py-2 text-3xs leading-snug backdrop-blur-sm">
          <div className="flex items-baseline gap-2">
            <span className="text-sm tracking-wide text-[#f2c97a]">{title}</span>
          </div>
          <div className="flex flex-wrap gap-1">
            <select value={stagingKey ?? ""} onChange={(e) => go({ staging: e.target.value })} className={`${pick} max-w-[280px]`}>
              <option value="">staging</option>
              {Object.entries(byAdventure(stagings)).map(([adventure, keys]) => (
                <optgroup key={adventure} label={adventure}>
                  {keys.map((k) => (
                    <option key={k} value={k}>
                      {k.slice(adventure.length + 1)}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <select value={stagingKey ? "" : setKey} onChange={(e) => go({ set: e.target.value, staging: "none" })} className={`${pick} max-w-[200px]`}>
              <option value="">set alone</option>
              {Object.entries(byAdventure(sets)).map(([world, keys]) => (
                <optgroup key={world} label={world}>
                  {keys.map((k) => (
                    <option key={k} value={k}>
                      {k.slice(world.length + 1)}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap gap-1">
            {shots.map(([k, label], i) => (
              <Tip key={k} label={label}>
                <Button variant="plain" className={pill(stats?.shot === k)} onClick={() => set((s) => s.shot(k))}>
                  {i + 1} {k}
                </Button>
              </Tip>
            ))}
          </div>
          <div className="flex flex-wrap gap-1">
            {stage.set.marks.crate && stage.cast.some((c) => c.id === "lyra") && stage.isOnStage("lyra") && (["sense", "inspect"] as const).map((kind) => (
              <Button variant="plain" key={kind} className={pill(false)} onClick={() => {
                const point = stage.set.marks.crate.at
                const [plan] = planTakes([{ kind: "spell", actor: "lyra", point, outcome: "hit" }], "divination")
                const take = plan && compose(plan, { cast: stage.cast, sees: (lens, height, spots) => stage.sees(lens, height, spots) })
                stage.clearEffects()
                if (take) stage.shot(take.shot, { instant: true })
                void stage.effect(kind, "lyra", point, "arcane")
              }}>
                {kind === "sense" ? "Detect Magic" : "Identify"}
              </Button>
            ))}
            {TAKES.map((t) => (
              <Button variant="plain" key={t.key} className={pill(false)} onClick={() => set((s) => playTake(s, t, giver, receiver, element))}>
                {t.key}
              </Button>
            ))}
            <Button variant="plain" className={pill(false)} onClick={() => set((s) => handOff(s, giver, receiver))}>
              hand-off
            </Button>
            {(
              [
                [giver, setGiver, "from"],
                [receiver, setReceiver, "to"],
              ] as const
            ).map(([value, choose, label]) => (
              <select key={label} value={value} onChange={(e) => choose(e.target.value)} className="rounded border border-[#e6c89640] bg-[#0e0a06] px-1 text-[#e9dcc3]">
                <option value="">{label}</option>
                {stage.cast
                  .filter((c) => stage.isOnStage(c.id))
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            ))}
            <select value={element} onChange={(e) => setElement(e.target.value as Element | "")} className="rounded border border-[#e6c89640] bg-[#0e0a06] px-1 text-[#e9dcc3]">
              <option value="">element</option>
              {ELEMENTS.map((el) => (
                <option key={el} value={el}>
                  {el}
                </option>
              ))}
            </select>
            {stats?.take && <span className="self-center opacity-60">{stats.take}</span>}
          </div>
          <BodyPreview stage={stage} />
          <ConditionPreview stage={stage} demo={params.conditions === "on"} />
          <StoryLightingPreview stage={stage} initialHour={params.hour} initialLight={params.light} />
          <details
            open={more}
            onToggle={(e) => {
              const open = e.currentTarget.open
              setMore(open)
              try {
                localStorage.setItem("stage-viewer-more", open ? "1" : "0")
              } catch {}
            }}
          >
            <summary className="cursor-pointer opacity-60 select-none">More</summary>
            <div className="mt-1.5 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1">
                <span className="w-10 opacity-60">tier</span>
                {TIERS.map((t) => (
                  <Button variant="plain" key={t} className={pill(stats?.tier === t)} onClick={() => set((s) => s.setTier(t))}>
                    {t}
                  </Button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <span className="w-10 opacity-60">crowd</span>
                {(["procedural", "cards", "hybrid"] as const).map((m) => (
                  <Button variant="plain" key={m} className={pill(stage.flags.crowd === m)} onClick={() => set((s) => s.setFlags({ crowd: m }))}>
                    {m}
                  </Button>
                ))}
                <span className="ml-2 w-6 opacity-60">aa</span>
                {(["off", "fxaa", "smaa", "msaa"] as const).map((m) => (
                  <Button variant="plain" key={m} className={pill(stats?.aa === m)} onClick={() => set((s) => s.setFlags({ aa: m }))}>
                    {m}
                  </Button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <span className="w-10 opacity-60">paint</span>
                {(["uniform", "depth"] as const).map((m) => (
                  <Button variant="plain" key={m} className={pill(stage.flags.paint === m)} onClick={() => set((s) => s.setFlags({ paint: m }))}>
                    {m}
                  </Button>
                ))}
                <Button variant="plain" className={pill(stage.flags.brush > 0.01)} onClick={() => set((s) => s.setFlags({ brush: s.flags.brush > 0.01 ? 0 : 1 }))}>
                  brush
                </Button>
                <Button variant="plain" className={pill(!!stats?.dynamicResolution)} onClick={() => set((s) => s.setFlags({ dynamicResolution: !s.stats().dynamicResolution }))}>
                  drs
                </Button>
                <Button variant="plain" className={pill(!!stats?.ao)} onClick={() => set((s) => s.setFlags({ ao: !s.pipeline.gtao.ambient }))}>
                  ao
                </Button>
                <Button variant="plain" className={pill(!!stats?.bloom)} onClick={() => set((s) => s.setFlags({ bloom: !s.pipeline.bloom.enabled }))}>
                  bloom
                </Button>
                <Button variant="plain" className={pill(!!stats?.dof)} onClick={() => set((s) => s.setFlags({ dof: !s.pipeline.focus.enabled }))}>
                  dof
                </Button>
                <Button variant="plain" className={pill(stage.flags.shadowCache !== false)} onClick={() => set((s) => s.setFlags({ shadowCache: s.flags.shadowCache === false }))}>
                  shadow cache
                </Button>
                <Button variant="plain" className={pill(stage.flags.capsuleShadows !== false)} onClick={() => set((s) => s.setFlags({ capsuleShadows: s.flags.capsuleShadows === false }))}>
                  capsules
                </Button>
                <Button
                  variant="plain"
                  className={pill(stage.flags.figures)}
                  onClick={() => {
                    // The adventure's figures are dressed on as the stage is built, so they come and go by reloading in
                    // the played look. A set with none turns the flag alone.
                    if (!playable) return set((s) => s.setFlags({ figures: !s.flags.figures }))
                    const url = new URL(location.href)
                    if (stage.flags.figures) url.searchParams.delete("look")
                    else url.searchParams.set("look", "play")
                    location.assign(url)
                  }}
                >
                  figures
                </Button>
                <Button variant="plain" className={pill(stage.motion)} onClick={() => set((s) => (s.motion = !s.motion))}>
                  motion
                </Button>
                <Button
                  variant="plain"
                  className={pill(false)}
                  onClick={async () => {
                    const blob = await stageRef.current?.capture()
                    if (!blob) return
                    const a = document.createElement("a")
                    a.href = URL.createObjectURL(blob)
                    a.download = `stage-${stats?.shot ?? "view"}.png`
                    a.click()
                    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
                  }}
                >
                  capture
                </Button>
              </div>
              {stats && (
                <div className="font-mono text-4xs opacity-75">
                  {stats.fps} fps · {stats.calls} calls · {(stats.triangles / 1e6).toFixed(2)}M tris · {stats.people} people / {stats.cards} cards · dpr {stats.dpr} · paint {stats.paintHeight}px ·{" "}
                  {stats.programs} programs
                </div>
              )}
            </div>
          </details>
        </div>
      )}
    </div>
  )
}

const TIME_PRESETS: readonly { label: string; hour: number | null }[] = [
  { label: "set", hour: null },
  { label: "dawn", hour: 6.25 },
  { label: "noon", hour: 13 },
  { label: "dusk", hour: 19.25 },
  { label: "night", hour: 22.5 },
]

type PreviewLightKey = "torch" | "light" | "daylight" | "darkness"
const LIGHT_PRESETS: readonly PreviewLightKey[] = ["torch", "light", "daylight", "darkness"]

function StoryLightingPreview({ stage, initialHour, initialLight }: { stage: Stage; initialHour?: string; initialLight?: string }) {
  const parsedHour = initialHour !== undefined && initialHour !== "" && Number.isFinite(Number(initialHour)) ? Number(initialHour) : null
  const parsedLight = LIGHT_PRESETS.includes(initialLight as PreviewLightKey) ? (initialLight as PreviewLightKey) : null
  const [hour, setHour] = useState<number | null>(parsedHour)
  const [light, setLight] = useState<PreviewLightKey | null>(parsedLight)
  // A Long Rest from the set's own hour, its eight hours going by as the game shows them.
  const [rested, setRested] = useState(false)

  useEffect(() => {
    const leadCast = stage.cast.find((c) => stage.isOnStage(c.id))?.id
    if (hour === null && light === null && !rested) {
      // The set's own hour, which a rest then passes from.
      stage.setStoryLighting({ clockSeconds: 0, sources: [] })
      return
    }
    const sources: StoryLightSource[] = []
    if (light === "torch") {
      sources.push({ id: "dev:torch", kind: "torch", castId: leadCast, brightMeters: 6.1, dimMeters: 12.2 })
    } else if (light === "light") {
      sources.push({ id: "dev:light", kind: "light-spell", castId: leadCast, brightMeters: 6.1, dimMeters: 12.2, spellLevel: 0 })
    } else if (light === "daylight") {
      sources.push({ id: "dev:daylight", kind: "daylight", castId: leadCast, brightMeters: 18.3, dimMeters: 36.6, sunlight: true, spellLevel: 3 })
    } else if (light === "darkness") {
      sources.push({ id: "dev:darkness", kind: "darkness", castId: leadCast, brightMeters: 0, dimMeters: 4.5, spellLevel: 2 })
    }
    stage.setStoryLighting({
      ...(hour !== null ? { hourOfDay: hour } : {}),
      ...(rested ? { clockSeconds: 8 * 3600, passSeconds: 7 } : {}),
      sources,
    })
  }, [stage, hour, light, rested])

  return (
    <div className="flex flex-wrap items-center gap-1">
      <span className="opacity-60">story light</span>
      {TIME_PRESETS.map((p) => (
        <Button variant="plain" key={p.label} className={pill(hour === p.hour)} onClick={() => setHour(p.hour)}>
          {p.label}
        </Button>
      ))}
      <Button variant="plain" className={pill(rested)} onClick={() => setRested((was) => !was)}>
        long rest
      </Button>
      <span className="opacity-30">|</span>
      {LIGHT_PRESETS.map((k) => (
        <Button variant="plain" key={k} className={pill(light === k)} onClick={() => setLight((prev) => (prev === k ? null : k))}>
          {k}
        </Button>
      ))}
    </div>
  )
}
