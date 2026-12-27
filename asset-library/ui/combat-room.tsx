"use client"

import { spellDirection } from "@d20/gm-core/story/spell-visual"
import type { Stage, TierName } from "@d20/stage"
import { Button } from "@d20/ui/button"
import { X } from "@d20/ui/pen-icons"
import { stopBus } from "@d20/ui/sound/engine"
import { effectSound } from "@d20/ui/sound/fx"
import { CombatCallouts, type CombatCalloutItem } from "@d20/ui/stage/combat-callouts"
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react"
import { readAim, canAim, previewAim, previewCalloutsFor, previewMagic, secondTarget, type AimPoint, castPreview, combatFields, combatOutcome, combatScene, combatScenes, type CombatOutcome } from "../combat"
import { effectCard, spellCoverage, weaponCards, type EffectCard } from "../effects"
import type { Fields } from "../types"
import { effectTiers, usePreviewSound } from "./effects-room"

const allSpells = spellCoverage.flatMap((s) => s.card ?? [])

export function CombatRoom({
  card,
  choose,
  sequence,
  write,
  params,
  attack,
  onHide,
}: {
  card: EffectCard
  choose: (card: EffectCard) => void
  sequence: EffectCard[]
  write: (fields: Fields) => void
  params: Fields
  attack: boolean
  onHide: () => void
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
  const [loaded, setLoaded] = useState<{ stage: Stage; tier: TierName; reset: () => void; arrange: typeof import("./combat-scene").arrangePreview } | null>(null)
  const live = loaded?.stage.staging?.id === scene.staging && loaded.tier === tier ? loaded : null
  // The dock floats over the bottom of the scene, so showing or hiding it never resizes the canvas (a resize clears
  // the picture for a frame and refits the lens). The camera keeps its subjects above the dock's height instead.
  const dock = useRef<HTMLDivElement>(null)
  const docked = useRef(0)
  useEffect(() => {
    const panel = dock.current
    if (!live || !panel) return
    const fit = () => {
      const height = panel.offsetHeight
      if (!height || height === docked.current) return
      docked.current = height
      live.stage.setInsets({ bottom: height })
      live.reset()
    }
    fit()
    const watch = new ResizeObserver(fit)
    watch.observe(panel)
    return () => {
      watch.disconnect()
      docked.current = 0
    }
  }, [live])
  const [loop, setLoop] = useState(false)
  const { sound, toggleSound } = usePreviewSound()
  const [replay, setReplay] = useState(0)
  const caster = reverse ? scene.target : scene.caster
  const target = reverse ? scene.caster : scene.target
  const direction = spellDirection(card.spell)
  const [cinematic, setCinematic] = useState(params.camera !== "fixed")
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) setCinematic(false)
  }, [])
  const [splitDarts, setSplitDarts] = useState(params.split === "1")
  const split = !!card.darts && splitDarts && scene.id === "cabin"
  const [aim, setAim] = useState<AimPoint | undefined>(() => readAim(params.aim))
  const initialAim = useRef({ scene, card, reverse })
  const [dismissed, setDismissed] = useState(false)
  const [callouts, setCallouts] = useState<CombatCalloutItem[]>([])
  const calloutSeq = useRef(0)
  const expireCallout = useCallback((id: string) => {
    setCallouts((was) => (was.some((c) => c.id === id) ? was.filter((c) => c.id !== id) : was))
  }, [])
  const pushCallouts = useCallback((targetId: string, list: ReturnType<typeof previewCalloutsFor>) => {
    if (!list.length) return
    const now = performance.now()
    const next: CombatCalloutItem[] = list.map((item, i) => ({
      id: `preview:${++calloutSeq.current}`,
      targetId,
      text: item.text,
      ...(item.tag ? { tag: item.tag } : {}),
      tone: item.tone,
      kind: item.kind,
      createdAt: now,
      ...(i > 0 ? { delayMs: i * 130 } : {}),
    }))
    setCallouts((was) => [...was.slice(-10), ...next])
  }, [])
  const melee = !!card.weapon && card.kind !== "arrow"
  const list = card.weapon ? weaponCards : sequence.includes(card) ? sequence : allSpells
  const index = list.indexOf(card)
  const step = (delta: number) => {
    const next = list[(index + delta + list.length) % list.length]
    if (next.weapon) pickWeapon(next)
    else choose(next)
  }

  useEffect(() => {
    write(combatFields(card, scene, reverse, outcome, { tier, split, fixed: !cinematic, aim }))
  }, [write, card, scene, reverse, outcome, tier, split, cinematic, aim])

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
        const { openCombat, frameCombat, arrangePreview } = await import("./combat-scene")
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
        setLoaded({ stage: opened, tier, arrange: arrangePreview, reset: () => frameCombat(opened, scene) })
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

  useEffect(() => {
    if (!live) return
    live.stage.setTurn(caster)
    return () => live.stage.setTurn(null)
  }, [live, caster])

  useEffect(() => {
    if (!live) return
    return live.arrange(live.stage, scene, melee, split)
  }, [live, scene, melee, split])

  useEffect(() => {
    if (!live || outcome !== "block") return
    live.stage.models.equip(target, { shield: true })
    return () => live.stage.models.equip(target, {})
  }, [live, target, outcome])

  useEffect(() => {
    const previous = initialAim.current
    if (scene !== previous.scene || card !== previous.card || reverse !== previous.reverse) setAim(undefined)
    initialAim.current = { scene, card, reverse }
  }, [scene, card, reverse])

  useEffect(() => {
    if (!live || !canAim(card)) return
    const { stage } = live
    const canvas = stage.canvas
    let start: [number, number] | undefined
    const down = (e: PointerEvent) => { start = e.isPrimary ? [e.clientX, e.clientY] : undefined }
    const up = (e: PointerEvent) => {
      if (!start || Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 5) return
      start = undefined
      const bounds = canvas.getBoundingClientRect()
      const a = stage.castAt(caster)
      const p = stage.groundAt(e.clientX - bounds.left, e.clientY - bounds.top, a.y)
      if (!p || Math.hypot(p.x - a.x, p.z - a.z) > 22) return
      setAim([p.x, p.z])
      setReplay(n => n + 1)
    }
    canvas.addEventListener("pointerdown", down)
    canvas.addEventListener("pointerup", up)
    return () => {
      canvas.removeEventListener("pointerdown", down)
      canvas.removeEventListener("pointerup", up)
    }
  }, [live, card, caster])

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
        setDismissed(false)
        const point = canAim(card) ? aim ?? previewAim(stage, caster, target, card.signature?.motion === "wall" ? 0.5 : 0.76) : undefined
        const magic = previewMagic(stage, card, caster, target, point)
        const previewItems = previewCalloutsFor(card, outcome)
        const popped = new Set<string>()
        await castPreview(stage, card, caster, target, outcome, {
          point,
          split,
          cinematic,
          magic,
          onContact: (id) => {
            if (cancelled || popped.has(id)) return
            popped.add(id)
            pushCallouts(id, previewItems)
          },
          onMiss: () => {
            if (cancelled || popped.has(target)) return
            popped.add(target)
            pushCallouts(target, previewItems)
          },
        })
        if (!cancelled && options().loop)
          timer = window.setTimeout(() => {
            if (options().loop) void play()
          }, outcome === "fall" ? 1800 : 650)
      } catch {
        if (cancelled) return
        setStatus("This action could not play.")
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
      stage.clearAftermath()
      stage.setMagic([])
      setCallouts([])
      if (outcome === "fall") stage.setDown(target, false, true)
    }
  }, [live, card, caster, target, outcome, replay, aim, split, cinematic, pushCallouts])

  const name = (id: string) => live?.stage.cast.find((c) => c.id === id)?.name
  const destination = direction?.aim === "self" ? "Self" : canAim(card) ? "Tap ground to aim"
    : split ? [name(target), name(secondTarget)].join(" + ") : name(target)
  const lastSpell = useRef(card.spell ? card : effectCard(undefined, "ray-of-frost")!)
  const pickWeapon = (weapon: EffectCard) => {
    if (card.spell) lastSpell.current = card
    setReverse(weapon.weapon === "claw" || scene.id !== "forest")
    if (weapon.weapon === "claw") setScene(combatScene("forest"))
    choose(weapon)
  }
  return (
    <div className="up-combat up-lib-dark">
      <div className="up-combat-stage">
        <div className="absolute inset-0" ref={host} />
        {live && callouts.length > 0 && (
          <CombatCallouts items={callouts} anchor={(id) => live.stage.project(id)} onExpire={expireCallout} />
        )}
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
      <div className="up-lib-panel up-combat-dock" ref={dock}>
        <button type="button" className="up-combat-close" aria-label="Hide controls" onClick={onHide}>
          <X className="size-3.5" />
        </button>
        <div className="up-combat-spell">
          <Button variant="plain" className="up-btn is-xs" aria-label={card.weapon ? "Previous weapon" : "Previous spell"} disabled={list.length < 2} onClick={() => step(-1)}>
            ←
          </Button>
          {card.weapon ? (
            <select aria-label="Weapon" value={card.weapon} onChange={e => pickWeapon(weaponCards.find(w => w.weapon === e.target.value)!)}>
              {weaponCards.map(w => <option key={w.weapon} value={w.weapon}>{w.name}</option>)}
            </select>
          ) : <select aria-label="Spell" value={card.spell} onChange={(e) => choose(effectCard(undefined, e.target.value)!)}>
            {allSpells.map((s) => (
              <option key={s.spell} value={s.spell}>
                {s.name}
              </option>
            ))}
          </select>}
          <Button variant="plain" className="up-btn is-xs" aria-label={card.weapon ? "Next weapon" : "Next spell"} disabled={list.length < 2} onClick={() => step(1)}>
            →
          </Button>
        </div>
        <div className="up-combat-play">
          <Button variant="plain" className="up-btn is-xs is-primary" disabled={!live} onClick={() => setReplay((n) => n + 1)}>
            {card.weapon ? "Attack" : "Cast"}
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
          <Button variant="plain" className="up-lib-pill" disabled={!live} onClick={() => {
            setAim(undefined)
            live?.reset()
          }}>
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
          <span>{live ? `${name(caster)} → ${destination}` : scene.name}</span>
          <Button variant="plain" className="up-lib-pill" disabled={!live} onClick={() => setReverse(!reverse)}>
            Swap
          </Button>
          {attack && (
            <select aria-label="Attack result" value={result} onChange={(e) => setResult(e.target.value as CombatOutcome)}>
              <option value="hit">Hit</option>
              <option value="miss">Miss</option>
              <option value="crit">Critical</option>
              <option value="block">Block</option>
              <option value="ward">Shield spell</option>
              <option value="fall">Fall</option>
            </select>
          )}
        </div>
        <div className="up-combat-options">
          <Button variant="plain" className="up-lib-pill" onClick={() => {
            if (card.weapon) { setReverse(false); choose(lastSpell.current) }
            else pickWeapon(weaponCards[0])
          }}>{card.weapon ? "Spells" : "Weapons"}</Button>
          <Button variant="plain" className="up-lib-pill" aria-pressed={cinematic} onClick={() => setCinematic(!cinematic)}>Cinematic</Button>
          {card.darts && <Button variant="plain" className="up-lib-pill" aria-pressed={split} onClick={() => {
            if (!split && scene.id !== "cabin") { setScene(combatScene("cabin")); setReverse(false) }
            setSplitDarts(!split)
          }}>{split ? "Single target" : "Split darts"}</Button>}
          {direction?.lingering && <Button variant="plain" className="up-lib-pill" disabled={!live || dismissed} onClick={() => {
            setLoop(false)
            live?.stage.clearEffects()
            live?.stage.clearAftermath()
            live?.stage.setMagic([])
            setCallouts([])
            setDismissed(true)
          }}>Dismiss</Button>}
        </div>
      </div>
    </div>
  )
}
