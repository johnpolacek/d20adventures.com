"use client"

import type { Stage, TierName } from "@d20/stage"
import { Button } from "@d20/ui/button"
import { stopBus } from "@d20/ui/sound/engine"
import { effectSound } from "@d20/ui/sound/fx"
import { useEffect, useEffectEvent, useRef, useState } from "react"
import { castPreview, combatOutcome, combatQuery, combatScene, combatScenes, type CombatOutcome } from "../combat"
import { effectCard, spellCoverage, type EffectCard } from "../effects"
import { effectTiers, usePreviewSound } from "./effects-room"

const allSpells = spellCoverage.flatMap((s) => s.card ?? [])

export function CombatRoom({
  card,
  choose,
  sequence,
  home,
  params,
  attack,
}: {
  card: EffectCard
  choose: (card: EffectCard) => void
  sequence: EffectCard[]
  home: string
  params: Record<string, string | undefined>
  attack: boolean
}) {
  const host = useRef<HTMLDivElement>(null)
  const queue = useRef(Promise.resolve())
  const [scene, setScene] = useState(() => combatScene(params.scene))
  const [reverse, setReverse] = useState(params.swap === "1")
  const [result, setResult] = useState<CombatOutcome>(() => combatOutcome(params.outcome))
  const outcome = attack ? result : "hit"
  const [tier, setTier] = useState<TierName>(() => effectTiers.find(([value]) => value === params.tier)?.[0] ?? "balanced")
  const [status, setStatus] = useState("Loading encounter")
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const [loaded, setLoaded] = useState<{ stage: Stage; tier: TierName; reset: () => void } | null>(null)
  const live = loaded?.stage.staging?.id === scene.staging && loaded.tier === tier ? loaded : null
  const [loop, setLoop] = useState(false)
  const { sound, toggleSound } = usePreviewSound()
  const [replay, setReplay] = useState(0)
  const caster = reverse ? scene.target : scene.caster
  const target = reverse ? scene.caster : scene.target
  const list = sequence.includes(card) ? sequence : allSpells
  const index = list.indexOf(card)
  const step = (delta: number) => choose(list[(index + delta + list.length) % list.length])

  useEffect(() => {
    const query = combatQuery(card, scene, reverse, outcome)
    if (tier !== "balanced") query.set("tier", tier)
    history.replaceState(null, "", `${home}?${query}`)
  }, [home, card, scene, reverse, outcome, tier])

  useEffect(() => {
    const container = host.current!
    const controller = new AbortController()
    const { signal } = controller
    let stage: Stage | undefined
    setLoaded(null)
    setFailed(false)
    setStatus("Loading encounter")
    // Serialize rapid scene changes. A completed load owns exactly one canvas.
    queue.current = queue.current
      .then(async () => {
        if (signal.aborted) return
        const { openCombat, frameCombat } = await import("./combat-scene")
        if (signal.aborted) return
        const opened = await openCombat(
          container,
          scene,
          tier,
          (message) => {
            if (!signal.aborted) setStatus(message)
          },
          signal
        )
        if (signal.aborted) return opened.dispose()
        stage = opened
        await opened.firstFrame
        if (signal.aborted) return
        setLoaded({ stage: opened, tier, reset: () => frameCombat(opened, scene) })
        setStatus("")
      })
      .catch((e) => {
        if (signal.aborted) return
        setStatus(e instanceof Error ? e.message : "Could not load the encounter.")
        setFailed(true)
      })
    return () => {
      controller.abort()
      stage?.dispose()
    }
  }, [scene, tier, retry])

  useEffect(() => {
    if (!live || !sound) return
    const off = live.stage.listen((event) => effectSound(event, scene.id !== "cabin"))
    return () => {
      off()
      stopBus("fx")
    }
  }, [live, sound, scene])

  // Turning Loop or Sound off should not start another cast.
  const options = useEffectEvent(() => ({ loop, sound }))
  const lastReplay = useRef(0)
  useEffect(() => {
    if (!live) return
    const { stage } = live
    let cancelled = false
    let timer: number | undefined
    const play = async () => {
      if (options().sound) stopBus("fx")
      try {
        await castPreview(stage, card, caster, target, outcome)
        if (!cancelled && options().loop)
          timer = window.setTimeout(() => {
            if (options().loop) void play()
          }, 650)
      } catch {
        if (cancelled) return
        setStatus("This spell could not play.")
        setFailed(true)
      }
    }
    if (lastReplay.current !== replay || options().loop || !matchMedia("(prefers-reduced-motion: reduce)").matches) void play()
    lastReplay.current = replay
    const key = (event: KeyboardEvent) => {
      if (
        event.code !== "Space" ||
        event.altKey ||
        event.metaKey ||
        event.ctrlKey ||
        (event.target as HTMLElement)?.closest?.("input,select,textarea,button,[contenteditable]")
      )
        return
      event.preventDefault()
      if (!event.repeat) setReplay((n) => n + 1)
    }
    addEventListener("keydown", key)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      removeEventListener("keydown", key)
      stage.clearEffects()
    }
  }, [live, card, caster, target, outcome, replay])

  const name = (id: string) => live?.stage.cast.find((c) => c.id === id)?.name
  return (
    <div className="up-combat up-lib-dark">
      <div className="up-combat-stage">
        <div className="absolute inset-0" ref={host} />
        {status && (
          <div className="up-combat-status" role={failed ? "alert" : "status"}>
            {status}
            {failed && (
              <Button variant="plain" className="up-btn is-xs" onClick={() => setRetry((n) => n + 1)}>
                Retry
              </Button>
            )}
          </div>
        )}
      </div>
      <div className="up-lib-panel up-combat-dock">
        <div className="up-combat-spell">
          <Button variant="plain" className="up-btn is-xs" aria-label="Previous spell" disabled={list.length < 2} onClick={() => step(-1)}>
            ←
          </Button>
          <select aria-label="Spell" value={card.spell} onChange={(e) => choose(effectCard(undefined, e.target.value)!)}>
            {allSpells.map((s) => (
              <option key={s.spell} value={s.spell}>
                {s.name}
              </option>
            ))}
          </select>
          <Button variant="plain" className="up-btn is-xs" aria-label="Next spell" disabled={list.length < 2} onClick={() => step(1)}>
            →
          </Button>
        </div>
        <div className="up-combat-play">
          <Button variant="plain" className="up-btn is-xs is-primary" disabled={!live} onClick={() => setReplay((n) => n + 1)}>
            Cast
          </Button>
          <Button
            variant="plain"
            className="up-lib-pill"
            aria-pressed={loop}
            onClick={() => {
              if (!loop) setReplay((n) => n + 1)
              setLoop(!loop)
            }}
          >
            Loop
          </Button>
          <Button
            variant="plain"
            className="up-lib-pill"
            aria-pressed={sound}
            onClick={() => {
              if (!sound) setReplay((n) => n + 1)
              toggleSound()
            }}
          >
            Sound
          </Button>
          <Button variant="plain" className="up-lib-pill" disabled={!live} onClick={() => live?.reset()}>
            Reset view
          </Button>
        </div>
        <div className="up-combat-place">
          <select
            aria-label="Encounter"
            value={scene.id}
            onChange={(e) => {
              setScene(combatScene(e.target.value))
              setReverse(false)
            }}
          >
            {combatScenes.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select aria-label="Quality" value={tier} onChange={(e) => setTier(e.target.value as TierName)}>
            {effectTiers.map(([id, label]) => (
              <option value={id} key={id}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="up-combat-pair">
          <span>{live ? `${name(caster)} → ${name(target)}` : scene.name}</span>
          <Button variant="plain" className="up-lib-pill" disabled={!live} onClick={() => setReverse(!reverse)}>
            Swap
          </Button>
          {attack && (
            <select aria-label="Attack result" value={result} onChange={(e) => setResult(e.target.value as CombatOutcome)}>
              <option value="hit">Hit</option>
              <option value="miss">Miss</option>
              <option value="crit">Critical</option>
            </select>
          )}
        </div>
      </div>
    </div>
  )
}
