"use client"

// Client half of /dev/combat-awareness: the Battle on the Boat on the game's own stage, under the game's own HUD, turn
// order and action dock, with the game's Tactics Lens over it and five moments to see it in. Almost nothing shows
// until asked: hold Alt, press T or the Tactics button, or choose someone, and everyone is tagged, the edge of the
// hero's reach is drawn on the floor, and a list opens beside the stage.

import { feet as toFeet, metres as toMetres } from "@d20/gm-core/sheet/space"
import { conditionLabel } from "@d20/gm-core/utils/condition-label"
import type { Aware } from "@d20/gm-core/sheet/awareness"
import type { Question } from "@d20/gm-core/ask"
import { useSheetViews } from "@d20/ui/adventure/use-sheet-view"
import { useTactics } from "@d20/ui/adventure/use-tactics"
import { Button } from "@d20/ui/button"
import { ActionDock } from "@d20/ui/stage/action-dock"
import { StageHud, useCompact } from "@d20/ui/stage/hud"
import type { CardCharacter } from "@d20/ui/stage/prompt-card"
import { standingOf } from "@d20/ui/stage/standing"
import { TurnStrip } from "@d20/ui/stage/tactics"
import { type OrderEntry, TurnOrder } from "@d20/ui/stage/turn-order"
import { type StageOptions, useStage } from "@d20/ui/stage/use-stage"
import { cn } from "@d20/ui/utils"
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { TacticsLayer } from "@/apps/desktop/src/tactics-layer"
import { floorFromView, type FloorView } from "@/components/floorplan/view"
import type { Fighter } from "./cast"
import { SCENARIOS } from "./scenarios"

const SET = "realm-of-myr/mordava-river-pier"
const STAGING = "covert-cargo/battle-on-the-boat"
type Look = Awaited<ReturnType<NonNullable<StageOptions<unknown>["play"]>>> extends infer P ? P : never

const first = (name: string) => name.split(" ")[0]
const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.tagName === "TEXTAREA" || el.tagName === "INPUT" || el.isContentEditable)

export function CombatLab({ view, cast, params }: { view: FloorView; cast: Fighter[]; params: Record<string, string | undefined> }) {
  const compact = useCompact()
  const [sceneId, setSceneId] = useState(SCENARIOS.some((s) => s.id === params.scene) ? params.scene! : SCENARIOS[0].id)
  const scenario = SCENARIOS.find((s) => s.id === sceneId)!
  const [selected, setSelected] = useState<string | null>(params.select === "focus" ? scenario.focus : (params.select ?? null))
  const [hovered, setHovered] = useState<string | null>(null)
  const [lens, setLens] = useState(params.lens === "1")
  const [held, setHeld] = useState(false)
  const [draft, setDraft] = useState("")
  const chrome = params.chrome !== "0"

  // ── The fight as the rules read it ──
  const floor = useMemo(() => ({ ...floorFromView(view), places: view.places }), [view])
  const everyone = useMemo<Fighter[]>(
    () =>
      cast.map((c) => ({
        ...c,
        ...(scenario.at?.[c.id] ? { position: { x: toFeet(scenario.at[c.id][0]), y: toFeet(scenario.at[c.id][1]) } } : {}),
        ...scenario.change?.[c.id],
      })),
    [cast, scenario]
  )
  const hero = everyone.find((c) => c.id === scenario.heroId)!
  const asked = lens || held
  const tactics = useTactics(everyone as unknown as readonly Aware[], hero.id, floor, { on: true, walks: asked || Boolean(selected) })
  const known = (id: string | null) => (id && tactics?.targets.some((t) => t.id === id) ? id : null)
  const chosenId = known(selected)
  const focusId = known(hovered)
  const chosen = tactics?.targets.find((t) => t.id === chosenId)
  const lensUp = Boolean(tactics) && (asked || Boolean(chosenId))
  const marked = tactics?.targets.find((t) => t.marks.some((m) => m.mine))
  const portraits = useMemo(() => Object.fromEntries(everyone.map((c) => [c.id, c.image])), [everyone])
  const choose = useCallback((id: string) => setSelected((was) => (was === id ? null : id)), [])

  const pickScene = (id: string) => {
    setSceneId(id)
    setSelected(null)
    setHovered(null)
    setDraft("")
  }
  useEffect(() => {
    const q = new URLSearchParams(location.search)
    q.set("scene", sceneId)
    history.replaceState(null, "", `${location.pathname}?${q}`)
  }, [sceneId])

  // ── The stage ──
  const containerRef = useRef<HTMLDivElement>(null)
  const [specs, setSpecs] = useState<StageOptions<Look> | null>(null)
  useEffect(() => {
    let live = true
    void (async () => {
      const { SETS, STAGINGS } = await import("@d20/stage/sets")
      const [set, staging] = await Promise.all([SETS[SET](), STAGINGS[STAGING]()])
      if (live) setSpecs({ set, staging, tier: "balanced", play: (() => import("@/asset-library/play")) as unknown as StageOptions<Look>["play"] })
    })()
    return () => {
      live = false
    }
  }, [])
  const { stage, status, error } = useStage(containerRef, specs)
  const [shot, setShot] = useState<string | null>(null)
  const views = useMemo(() => (stage ? Object.entries(stage.shots).map(([id, s]) => ({ id, label: s.label ?? id })) : []), [stage])

  // Everyone where the moment has them, the hero's ring on the floor, and the moment's view.
  useEffect(() => {
    if (!stage) return
    for (const c of everyone) {
      if (!c.position || !stage.cast.some((m) => m.id === c.id)) continue
      stage.placeCast(c.id, [toMetres(c.position.x), toMetres(c.position.y)])
      stage.setLow(c.id, false, true)
    }
    stage.faceCast(hero.id, scenario.focus)
    stage.setTurn(hero.id)
    const named = params.shot && stage.shots[params.shot] ? params.shot : scenario.view ? null : scenario.shot
    stage.shot(named ?? (scenario.view as Parameters<typeof stage.shot>[0]), { instant: true })
    setShot(named)
  }, [stage, everyone, hero.id, scenario, params.shot])

  // A figure under the pointer, and a figure clicked. A drag is the camera's.
  useEffect(() => {
    const el = containerRef.current
    if (!el || !stage) return
    let frame = 0
    let down: { x: number; y: number } | null = null
    const under = (e: PointerEvent | MouseEvent) => {
      const r = el.getBoundingClientRect()
      const id = stage.pick(e.clientX - r.left, e.clientY - r.top)
      return id && id !== hero.id ? id : null
    }
    const move = (e: PointerEvent) => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const id = under(e)
        setHovered(id)
        el.style.cursor = id ? "pointer" : ""
      })
    }
    const leave = () => setHovered(null)
    const press = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY })
    const click = (e: MouseEvent) => {
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return
      const id = under(e)
      setSelected((was) => (id === was ? null : id))
    }
    el.addEventListener("pointermove", move)
    el.addEventListener("pointerleave", leave)
    el.addEventListener("pointerdown", press)
    el.addEventListener("click", click)
    return () => {
      cancelAnimationFrame(frame)
      el.removeEventListener("pointermove", move)
      el.removeEventListener("pointerleave", leave)
      el.removeEventListener("pointerdown", press)
      el.removeEventListener("click", click)
      el.style.cursor = ""
    }
  }, [stage, hero.id])

  // The stage's own warm halo under whoever is looked at, from a figure, a portrait or the list alike.
  useEffect(() => {
    stage?.setHovered(focusId ? { kind: "cast", id: focusId } : null)
  }, [stage, focusId])

  // The keyboard: T and Alt raise the lens, Escape lets go.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Alt") return setHeld(true)
      if (typing(e.target)) return
      if (e.key === "Escape") {
        setSelected(null)
        setLens(false)
      } else if (e.key.toLowerCase() === "t") setLens((on) => !on)
    }
    const up = (e: KeyboardEvent) => e.key === "Alt" && setHeld(false)
    const blur = () => setHeld(false)
    window.addEventListener("keydown", key)
    window.addEventListener("keyup", up)
    window.addEventListener("blur", blur)
    return () => {
      window.removeEventListener("keydown", key)
      window.removeEventListener("keyup", up)
      window.removeEventListener("blur", blur)
    }
  }, [])

  // ── The dock, and the room it takes from the picture ──
  const dock = useRef<HTMLElement>(null)
  const [dockTop, setDockTop] = useState(0)
  useLayoutEffect(() => {
    const el = dock.current
    if (!el) return
    const measure = () => setDockTop(Math.round(window.innerHeight - el.getBoundingClientRect().top))
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    window.addEventListener("resize", measure)
    measure()
    return () => {
      observer.disconnect()
      window.removeEventListener("resize", measure)
    }
  }, [])
  useEffect(() => {
    stage?.setInsets({ bottom: dockTop })
  }, [stage, dockTop])
  // ── What the game's own parts are told ──
  const sheets = useSheetViews(everyone)
  const order: OrderEntry[] = [...everyone]
    .sort((a, b) => (b.initiative ?? 0) - (a.initiative ?? 0))
    .map((c) => ({
      id: c.id,
      name: c.name,
      portrait: c.image,
      npc: c.type !== "pc",
      standing: standingOf(c, sheets[c.id]),
      conditions: conditionLabel(c as Parameters<typeof conditionLabel>[0]) || undefined,
    }))
  const card = (c: Fighter): CardCharacter => ({ id: c.id, name: c.name, role: c.role ?? "", portrait: c.image, standing: standingOf(c, sheets[c.id]) })
  const recent = scenario.recent.map((line) => {
    const speaker = line.speaker ? everyone.find((c) => c.id === line.speaker) : undefined
    return { text: line.text, ...(speaker ? { speaker: { name: speaker.name, portrait: speaker.image } } : {}) }
  })
  const open = chosen?.odds.find((o) => !o.barred)
  const turn = tactics?.turn
  const suggestions =
    chosen?.foe && turn
      ? [
          ...(open && !turn.actionUsed ? [{ label: `Attack With ${open.name}`, text: `${first(hero.name)} attacks ${chosen.name} with ${open.name.toLowerCase()}.` }] : []),
          ...(chosen.approach && !chosen.approach.blocked && chosen.approach.needs !== "more"
            ? [{ label: chosen.approach.needs === "move" ? "Close The Distance" : "Dash Toward Them", text: `${first(hero.name)} ${chosen.approach.needs === "move" ? "moves up to" : "dashes toward"} ${chosen.name}.` }]
            : []),
          { label: "Hold And Watch", text: `${first(hero.name)} holds where they are and watches.` },
        ]
      : [
          { label: "Look For An Opening", text: `${first(hero.name)} looks for an opening.` },
          { label: "Call Out A Warning", text: `${first(hero.name)} shouts a warning.` },
        ]
  const answer = async (request: Question) => {
    if ("topic" in request && turn) {
      if (request.topic === "movement") return `You have ${turn.left} ft left.${turn.actionUsed ? "" : ` With Dash, you could move ${turn.dashLeft} ft.`}`
      if (request.topic === "actions") return `Action ${turn.actionUsed ? "spent" : "unspent"} · Bonus Action ${turn.bonusUsed ? "spent" : "unspent"} · Reaction ${turn.reactionOpen ? "available" : "spent"}`
      return turn.concentration ? `You are concentrating on ${turn.concentration}${marked ? `, on ${marked.name}` : ""}.` : "Nothing is affecting you."
    }
    return "This page has no GM behind it. In the game this question goes to the GM, privately."
  }

  return (
    <StageHud
      containerRef={containerRef}
      title={{ eyebrow: `Battle On The Boat · Round ${scenario.round}`, text: "Quiet Pier At Dawn" }}
      location={{ name: "Riverboat Cabin", hidden: true }}
      views={views}
      activeView={shot}
      onView={(id) => {
        stage?.shot(id)
        setShot(id)
      }}
      docked
      compact={compact}
      bottomLeft={tactics ? <TurnStrip turn={tactics.turn} on={marked?.name} onShow={marked ? () => setSelected(marked.id) : undefined} lens={lensUp} onLens={() => setLens((on) => !on)} compact={compact} /> : undefined}
    >
      {/* Next's own dev badge sits on the corner the views start from. Gone for a screenshot. */}
      {!chrome && <style>{"nextjs-portal{display:none}"}</style>}
      {!stage && <div className="pointer-events-none absolute inset-0 grid place-items-center font-display text-sm tracking-wide text-accent-soft">{error ?? `${status}…`}</div>}

      {stage && tactics && (
        <TacticsLayer
          stage={stage}
          tactics={tactics}
          castOf={(id) => id}
          portraits={portraits}
          up={lensUp}
          focusId={focusId}
          chosenId={chosenId}
          rail
          compact={compact}
          dockHeight={dockTop}
          onChoose={choose}
          onHover={setHovered}
        />
      )}

      <TurnOrder
        order={order}
        activeId={hero.id}
        turnId={hero.id}
        label={hero.name}
        compact={compact}
        onPick={(id) => id !== hero.id && choose(id)}
        litId={focusId ?? chosenId}
        onHover={(id) => setHovered(id === hero.id ? null : id)}
      />

      {/* The game's action dock, as it is. */}
      <section ref={dock} className={cn("stage-grain absolute inset-x-0 z-raised border-y border-roll-critical/30 bg-panel/95 shadow-float", compact ? "bottom-11" : "bottom-14")}>
        <ActionDock
          key={hero.id + sceneId}
          mode={{ kind: "hold", prompt: `What does ${first(hero.name)} do?`, recent, suggestions }}
          actor={card(hero)}
          party={everyone.filter((c) => c.type === "pc").map(card)}
          compact={compact}
          onReply={() => setDraft("")}
          onAsk={answer}
          onPick={() => {}}
          draft={draft}
          onDraft={setDraft}
          target={chosen ? { id: chosen.id, kind: "npc", label: chosen.name } : null}
          onClearTarget={() => setSelected(null)}
        />
      </section>

      {/* The page's own switcher. Not part of the game. */}
      {chrome && (
        <nav aria-label="Moments" className={cn("absolute left-3 z-overlay w-[236px] rounded-md border border-dashed border-foreground/30 bg-black/80 p-2 font-sans text-2xs text-soft-foreground", compact ? "top-14" : "top-28")}>
          <div className="flex items-center gap-1">
            <span className="w-12 text-4xs tracking-label text-muted-foreground uppercase">Moment</span>
            {SCENARIOS.map((s, i) => (
              <Button key={s.id} variant="plain" type="button" aria-label={s.title} aria-pressed={sceneId === s.id} onClick={() => pickScene(s.id)} className="grid size-7 place-items-center rounded-hud border border-foreground/20 font-medium hover:bg-white/5 aria-pressed:border-accent aria-pressed:text-accent">
                {i + 1}
              </Button>
            ))}
          </div>
          <p className="mt-1.5 text-3xs leading-snug text-foreground">Tactics Lens · {scenario.title}</p>
          <p className="text-4xs leading-snug text-muted-foreground">Almost nothing until asked. Hold Alt, or press T.</p>
          <p className="mt-1 font-serif text-4xs leading-snug text-muted-foreground italic">“{scenario.asks}”</p>
        </nav>
      )}
    </StageHud>
  )
}
