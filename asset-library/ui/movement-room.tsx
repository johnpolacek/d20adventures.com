"use client"

import type { Stage } from "@d20/stage"
import { STOCK_3D_FIGURES } from "@d20/gm-core/host/figures"
import { served } from "@d20/stage/served"
import { Button } from "@d20/ui/button"
import { useEffect, useEffectEvent, useRef, useState } from "react"
import { crossingOver, OBSTACLES, type Obstacle, ownClip, standing, yard } from "../movement"
import type { Fields, Figure } from "../types"

const heroes = STOCK_3D_FIGURES
type Hero = (typeof heroes)[number]
export const obstacleCount = OBSTACLES.length
const SLOW = 0.3
// The view keeps its place as they walk through it.
const still = { instant: true, planted: true }

// A hero and something in their way, on the game's own stage, so they cross it as they do in play.
export function MovementRoom({ params, write, files, clipsOf }: {
  params: Fields
  write: (fields: Fields) => void
  files: string
  /** The clips each figure carries, by its id. */
  clipsOf: (figure: string) => readonly string[]
}) {
  const host = useRef<HTMLDivElement>(null)
  const queue = useRef(Promise.resolve())
  const [hero, setHero] = useState<Hero>(heroes.find((h) => h.id === params.hero) ?? heroes[0])
  const [obstacle, setObstacle] = useState(OBSTACLES.find((o) => o.id === params.over) ?? OBSTACLES[0])
  const [loop, setLoop] = useState(true)
  const [slow, setSlow] = useState(params.slow === "1")
  const [paused, setPaused] = useState(false)
  const [replay, setReplay] = useState(0)
  const [retry, setRetry] = useState(0)
  const [status, setStatus] = useState("Loading figure…")
  const [stage, setStage] = useState<Stage | null>(null)
  const own = ownClip(obstacle, clipsOf(hero.id))

  useEffect(() => {
    write({ tab: "movement", hero: hero === heroes[0] ? undefined : hero.id, over: obstacle === OBSTACLES[0] ? undefined : obstacle.id, slow: slow ? "1" : undefined })
  }, [hero, obstacle, slow, write])

  const first = useEffectEvent(() => obstacle)
  useEffect(() => {
    const container = host.current!
    const abort = new AbortController()
    const { signal } = abort
    let opened: Stage | undefined
    setStage(null)
    setStatus("Loading figure…")
    // One after another, so a quick change of hero never leaves two canvases.
    queue.current = queue.current
      .then(async () => {
        if (signal.aborted) return
        const folder = `${files}/${hero.id}`
        const [{ createStage }, figure] = await Promise.all([
          import("@d20/stage"),
          fetch(served(`${folder}/figure.json`), { signal }).then((r) => {
            if (!r.ok) throw new Error("Missing figure")
            return r.json() as Promise<Figure>
          }),
        ])
        if (signal.aborted) return
        const { id, name, role, height } = hero
        const made = await createStage({ container, set: yard(), staging: standing({ id, name, role, height }, figure, folder, crossingOver(first(), 1).start), tier: "balanced", motion: true, flags: { figures: true } })
        if (signal.aborted) return made.dispose()
        opened = made
        if (!made.models.active(id)) throw new Error("The figure did not load")
        made.shot(first().id, still)
        await made.firstFrame
        if (signal.aborted) return
        setStage(made)
        setStatus("")
      })
      .catch(() => {
        if (!signal.aborted) setStatus("Couldn’t load this figure.")
      })
    return () => {
      abort.abort()
      opened?.dispose()
    }
  }, [hero, files, retry])

  useEffect(() => {
    if (stage) stage.playRate = paused ? 0 : slow ? SLOW : 1
  }, [stage, slow, paused])

  const looping = useEffectEvent(() => loop)
  useEffect(() => {
    stage?.shot(obstacle.id, still)
  }, [stage, obstacle])
  useEffect(() => {
    if (!stage || !stage.models.active(hero.id)) return
    let stopped = false
    let timer: number | undefined
    const cross = async (side: 1 | -1) => {
      const { start, legs } = crossingOver(obstacle, side)
      stage.placeCast(hero.id, start, legs[0].to, 0)
      for (const [i, { to, ...leg }] of legs.entries()) {
        await stage.moveCast(hero.id, to, { ...leg, next: legs[i + 1] })
        if (stopped) return
      }
      const again = () => {
        // A pause holds the wait as well.
        if (stage.playRate === 0) timer = window.setTimeout(again, 200)
        else if (looping()) void cross(side === 1 ? -1 : 1)
      }
      timer = window.setTimeout(again, 700)
    }
    if (looping() && matchMedia("(prefers-reduced-motion: reduce)").matches && !replay) return
    void cross(1)
    return () => {
      stopped = true
      window.clearTimeout(timer)
    }
  }, [stage, hero, obstacle, replay])

  const play = () => {
    setPaused(false)
    setReplay((n) => n + 1)
  }
  const pick = (next: Obstacle) => {
    setObstacle(next)
    setPaused(false)
  }
  const has = heroes.filter((h) => ownClip(obstacle, clipsOf(h.id)))
  const option = (h: Hero) => <option key={h.id} value={h.id}>{h.name} · {h.role}</option>
  return (
    <section className="up-armory up-desk" aria-label="Movement preview">
      <aside>
        <select className="up-field w-full self-start" aria-label="Hero" value={hero.id} onChange={(e) => {
          setHero(heroes.find((h) => h.id === e.target.value)!)
          setPaused(false)
        }}>
          <optgroup label="Own Move">{has.map(option)}</optgroup>
          <optgroup label="No Move Yet">{heroes.filter((h) => !has.includes(h)).map(option)}</optgroup>
        </select>
        <div>
          <div className="hidden md:block"><h3 className="up-meta">Obstacles</h3></div>
          <div className="up-chips">
            {OBSTACLES.map((o) => <Button key={o.id} variant="plain" className="up-chip" aria-pressed={o === obstacle} onClick={() => pick(o)}>{o.name}</Button>)}
          </div>
          <div className="hidden md:block">
            <p className="up-meta mt-3">{obstacle.note}</p>
            <p className="up-meta mt-2">{has.length} of {heroes.length} heroes have a move of their own here.</p>
          </div>
        </div>
      </aside>
      <div className="up-armory-stage">
        <div ref={host} className="up-armory-canvas" role="img" aria-label={`${hero.name} crossing the ${obstacle.name.toLowerCase()}`} />
        {status && <div role="status" className="up-armory-loading">{status}
          {status.startsWith("Couldn") && <Button variant="plain" className="up-btn is-xs" onClick={() => setRetry((n) => n + 1)}>Retry</Button>}
        </div>}
        <div className="up-armory-caption">
          <strong>{obstacle.name}</strong>
          <span>{hero.name} · {own ?? "No Move Yet"}</span>
        </div>
      </div>
      <div className="up-armory-actions">
        <Button variant="plain" className="up-btn is-primary" disabled={!stage} onClick={play}>Cross</Button>
        <div className="up-chips">
          <Button variant="plain" className="up-chip" aria-pressed={loop} onClick={() => {
            if (!loop) play()
            setLoop(!loop)
          }}>Loop</Button>
          <Button variant="plain" className="up-chip" aria-pressed={slow} onClick={() => setSlow(!slow)}>Slow</Button>
          <Button variant="plain" className="up-chip" onClick={() => setPaused(!paused)}>{paused ? "Play" : "Pause"}</Button>
          <Button variant="plain" className="up-chip" disabled={!stage} onClick={() => stage?.shot(obstacle.id, still)}>Reset View</Button>
        </div>
      </div>
    </section>
  )
}
