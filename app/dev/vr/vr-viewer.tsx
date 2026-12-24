"use client"

import type { Stage, VRBoardState, VRCameraMode, VRReport } from "@d20/stage"
import { compose, type Moment, planTakes } from "@d20/stage/director"
import { Button } from "@d20/ui/button"
import { effectSound } from "@d20/ui/sound/fx"
import { useEffect, useRef, useState } from "react"

interface Props {
  staging: string
  stagings: string[]
  mode: VRCameraMode
  tier: "mobile" | "balanced"
  scale: number
  rate: number
}

// A short fight between the first two of the cast, a moment at a time, as the director shoots it.
const MOMENTS: ((a: string, b: string) => { moment: Moment; effect?: "slash" | "bolt"; from?: string; to?: string })[] = [
  (a, b) => ({ moment: { kind: "establish", party: [a, b] } }),
  (a, b) => ({ moment: { kind: "line", speaker: a, listener: b, tone: "tense" } }),
  (a, b) => ({ moment: { kind: "strike", actor: a, target: b, outcome: "hit" }, effect: "slash", from: a, to: b }),
  (a, b) => ({ moment: { kind: "strike", actor: b, target: a, outcome: "crit" }, effect: "slash", from: b, to: a }),
  (a, b) => ({ moment: { kind: "spell", actor: a, target: b, outcome: "hit" }, effect: "bolt", from: a, to: b }),
]

function playNext(stage: Stage, count: number) {
  const [a, b] = stage.cast.filter((c) => stage.isOnStage(c.id)).map((c) => c.id)
  if (!a || !b) return
  const { moment, effect, from, to } = MOMENTS[count % MOMENTS.length](a, b)
  const [plan] = planTakes([moment], `vr:${count}`)
  const take =
    plan &&
    compose(plan, {
      cast: stage.cast.filter((c) => stage.isOnStage(c.id)),
      clear: (who, at) => !stage.reach(who.id, at, 4).short,
      sees: (lens, height, spots) => stage.sees(lens, height, spots),
    })
  if (!take) return
  stage.shot(take.shot, { instant: true, follow: take.follow, move: take.move, impact: take.impact, light: take.light, take: take.label, planted: take.planted })
  // The blow waits for the light to come back up.
  if (effect && from && to) setTimeout(() => void stage.effect(effect, from, to, effect === "bolt" ? "lightning" : undefined), 700)
}

export function VRViewer({ staging, stagings, mode, tier, scale, rate }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [stage, setStage] = useState<Stage | null>(null)
  const [status, setStatus] = useState("Loading")
  const [supported, setSupported] = useState<boolean | null>(null)
  const [report, setReport] = useState<VRReport | null>(null)
  const moments = useRef(0)

  useEffect(() => {
    const container = box.current
    if (!container) return
    let cancelled = false
    let made: Stage | null = null
    ;(async () => {
      const [{ createStage, vrSupported }, { SETS, STAGINGS }, { builtPlay, playedLook }] = await Promise.all([import("@d20/stage"), import("@d20/stage/sets"), import("@/asset-library/play")])
      void vrSupported().then((ok) => !cancelled && setSupported(ok))
      const staged = (await STAGINGS[staging]()) as { set: string }
      const look = playedLook(staged.set)
      if (!look) throw new Error("This scene is still a painting. Pick one built in 3D.")
      const built = await builtPlay(await SETS[staged.set](), staged, look, { tier })
      if (cancelled) return
      made = await createStage({
        container,
        set: built.set,
        staging: built.staging,
        tier,
        vr: true,
        // The headset smooths edges itself, and a still resolution is easier on the eyes than a moving one.
        flags: { ...built.flags, dynamicResolution: false },
        onProgress: (m) => !cancelled && setStatus(m),
        dress: (s) => built.dress(s),
      })
      if (cancelled) return made.dispose()
      made.listen((e) => {
        if (e.type === "effect" || e.type === "body") effectSound(e, !!made?.outdoors)
      })
      ;(window as unknown as { __stage?: Stage }).__stage = made
      await made.firstFrame
      if (!cancelled) setStage(made)
    })().catch((error) => {
      console.error(error)
      if (!cancelled) setStatus(error instanceof Error ? error.message : String(error))
    })
    return () => {
      cancelled = true
      made?.dispose()
      setStage(null)
    }
  }, [staging, tier])

  const go = (change: Record<string, string>) => {
    const q = new URLSearchParams(location.search)
    for (const [k, v] of Object.entries(change)) q.set(k, v)
    location.assign(`/dev/vr?${q}`)
  }
  const enter = () => {
    setReport(null)
    if (!stage) return
    const next = () => playNext(stage, moments.current++)
    const hero = stage.cast.find(c => stage.isOnStage(c.id))
    const board = (current: VRCameraMode): VRBoardState => ({
      sheet: hero && { name: hero.name, role: hero.role },
      title: current === "tabletop" ? "Tabletop Diorama" : "Life size",
      body: current === "tabletop" ? "Pan with the left stick. Rotate and zoom with the right. B or Y recenters the table." : "The director follows the action.",
      buttons: [
        { id: "next", label: "Next Moment", variant: "primary" },
        { id: current === "tabletop" ? "director" : "tabletop", label: current === "tabletop" ? "Life size" : "Tabletop Diorama" },
      ],
      footer: "Grip toggles this board. A or X advances the action.",
      primaryId: "next",
    })
    stage
      .enterVR({
        cameraMode: mode,
        board: mode === "tabletop" ? board(mode) : null,
        onBoardAction: id => {
          if (id === "next") next()
          else if (id === "director" || id === "tabletop") stage.setVRCameraMode(id)
        },
        onCameraModeChange: current => stage.setVRBoard(board(current)),
        onPick: target => console.info("[vr] picked", target.kind, target.id),
        scale,
        rate,
        onAction: next,
        onEnd: (r) => {
          console.info("[vr]", JSON.stringify(r))
          setReport(r)
        },
      })
      .catch((error) => setStatus(error instanceof Error ? error.message : String(error)))
  }
  const pick = "h-11 rounded border border-[#e6c89640] bg-[#0e0a06] px-3 text-[#e9dcc3]"

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-[#0e0a06] text-[#e9dcc3]">
      <div ref={box} className="absolute inset-0" />
      <section className="absolute bottom-4 left-4 z-10 max-w-lg space-y-3 rounded-md border border-[#e6c89640] bg-[#0e0a06e0] p-4 text-base">
        <h1 className="text-xl text-[#f2c97a]">Headset Test</h1>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Scene" className={`${pick} max-w-64`} value={staging} onChange={(e) => go({ staging: e.target.value })}>
            {stagings.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select aria-label="VR view" className={pick} value={mode} onChange={(e) => go({ mode: e.target.value })}>
            <option value="director">Life size, director</option>
            <option value="fixed">Life size, stay put</option>
            <option value="tabletop">Tabletop Diorama</option>
          </select>
          <select aria-label="Detail" className={pick} value={tier} onChange={(e) => go({ tier: e.target.value })}>
            <option value="mobile">Low detail</option>
            <option value="balanced">Medium detail</option>
          </select>
          <select aria-label="Sharpness" className={pick} value={scale} onChange={(e) => go({ scale: e.target.value })}>
            {[...new Set([0.6, 0.8, 1, 1.2, scale])].map((s) => (
              <option key={s} value={s}>
                Sharpness {s}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button disabled={!stage || !supported} onClick={enter}>
            Enter VR
          </Button>
          <Button variant="outline" disabled={!stage} onClick={() => stage && playNext(stage, moments.current++)}>
            Next Moment
          </Button>
        </div>
        <p role="status">{!stage ? status : supported === false ? "No headset here. Open this page in the headset’s browser, over https." : "Ready"}</p>
        {report && (
          <p>
            {report.fps} fps on average, {report.low} at its slowest, over {report.seconds} s. Up to {report.calls} draws and {(report.triangles / 1e6).toFixed(2)}M triangles, {report.eye.join(" × ")} an eye, moved {report.cuts} times.
          </p>
        )}
      </section>
    </main>
  )
}
