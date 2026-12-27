"use client"

import type { Stage, VRBoardState, VRCameraMode, VRReport } from "@d20/stage"
import { spellSignature } from "@d20/gm-core/story/spell-visual"
import { compose, type Moment, type Outcome, planTakes } from "@d20/stage/director"
import { fightRound } from "@d20/stage/vr-fight"
import { Button } from "@d20/ui/button"
import { effectSound } from "@d20/ui/sound/fx"
import { throwDice } from "@d20/ui/stage/card-roll"
import { type RollView, thrownView } from "@d20/ui/stage/roll-view"
import { useEffect, useMemo, useRef, useState } from "react"
import { panelLook } from "@/apps/desktop/src/vr-play"
import { useVRStoryRoll } from "@/apps/desktop/src/vr-roll"
import type { FighterKit } from "./fight"

type Fight = Record<string, FighterKit>
interface Props {
  staging: string
  /** Who fights, by cast id, where the staging has foes. */
  fight: Fight | null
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
  shoot(stage, moment, count)
  // The blow waits for the light to come back up.
  if (effect && from && to) setTimeout(() => void stage.effect(effect, from, to, effect === "bolt" ? "lightning" : undefined), RISE)
}

// How long the light takes to come back up after a cut, in milliseconds.
const RISE = 700

function shoot(stage: Stage, moment: Moment, count: number) {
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
}

// How the blows fall when nobody has thrown for them.
const OUTCOMES: Outcome[] = ["hit", "hit", "miss", "hit", "crit"]
// How near a foe has to be for a blow, and how near someone walks up to give one, in metres.
const REACH = 2
const BESIDE = 1.4

// Everyone in the fight stands ready with their weapon drawn, as the game has them.
function readyAll(stage: Stage, fight: Fight) {
  for (const [id, kit] of Object.entries(fight)) {
    if (kit.gear) stage.models.equip(id, kit.gear)
    stage.readyWeapon(id, kit.ready ?? "blade")
    stage.guard(id, true)
  }
}

// Whose turn it is at `count`, whom they attack, and with what.
function turnAt(stage: Stage, fight: Fight, count: number) {
  const round = fightRound(stage.cast.flatMap((c) => (fight[c.id] && stage.isOnStage(c.id) ? [{ id: c.id, side: fight[c.id].side, x: c.x, z: c.z }] : [])))
  const turn = round[count % round.length]
  if (!turn) return null
  const from = stage.castAt(turn.from)
  const to = stage.castAt(turn.to)
  const { melee, ranged, spell } = fight[turn.from]
  const near = Math.hypot(to.x - from.x, to.z - from.z) <= REACH
  return { ...turn, near, spell, blow: spell ?? (near ? melee : ranged) ?? melee, shot: !spell && !near && Boolean(ranged) }
}
type Turn = NonNullable<ReturnType<typeof turnAt>>

async function playTurn(stage: Stage, turn: Turn, outcome: Outcome, count: number) {
  const { from, to, near, spell, blow, shot } = turn
  if (!near && !spell && !shot) {
    const foe = stage.castAt(to)
    const way = stage.route(from, stage.standingRoom(from, { x: foe.x, z: foe.z }, BESIDE), 40)
    for (const [i, p] of way.entries()) await stage.moveCast(from, [p.x, p.z], { speed: 3.2, next: way[i + 1] && { to: [way[i + 1].x, way[i + 1].z] } })
    stage.faceCast(from, to)
  }
  shoot(stage, spell ? { kind: "spell", actor: from, target: to, outcome } : { kind: "strike", actor: from, target: to, outcome, ranged: shot }, count)
  await new Promise((done) => setTimeout(done, RISE))
  const signature = spellSignature(spell?.id)
  const miss = outcome === "miss" || outcome === "fumble"
  await stage.effect(signature?.kind ?? (shot ? "arrow" : "slash"), from, to, signature?.element, {
    miss,
    outcome: outcome === "crit" || outcome === "fumble" ? outcome : undefined,
    using: blow?.name,
    signature,
    onContact: (id) => !miss && stage.react(id, "struck"),
  })
}

const thrownOutcome = (view: RollView): Outcome => (view.natural === 20 ? "crit" : view.natural === 1 ? "fumble" : view.success ? "hit" : "miss")

export function VRViewer({ staging, fight, stagings, mode, tier, scale, rate }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [stage, setStage] = useState<Stage | null>(null)
  const [status, setStatus] = useState("Loading")
  const [supported, setSupported] = useState<boolean | null>(null)
  const [report, setReport] = useState<VRReport | null>(null)
  const moments = useRef(0)
  const [inside, setInside] = useState(false)
  const [view, setView] = useState<VRCameraMode>(mode)
  // The throw on the panel, for the blow that comes next.
  const [thrown, setThrown] = useState<{ key: string; roll: RollView } | null>(null)
  const throws = useRef(0)
  const playing = useRef(false)
  const roll = useVRStoryRoll(inside && thrown ? thrown.key : null, thrown?.roll, "full")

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
      if (fight) readyAll(made, fight)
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
  }, [staging, tier, fight])

  const go = (change: Record<string, string>) => {
    const q = new URLSearchParams(location.search)
    for (const [k, v] of Object.entries(change)) q.set(k, v)
    location.assign(`/dev/vr?${q}`)
  }
  const next = () => {
    if (!stage || playing.current) return
    const turn = fight && turnAt(stage, fight, moments.current)
    if (!turn) return playNext(stage, moments.current++)
    const count = moments.current++
    playing.current = true
    setThrown(null)
    void playTurn(stage, turn, thrown ? thrownOutcome(thrown.roll) : OUTCOMES[count % OUTCOMES.length], count).finally(() => {
      playing.current = false
    })
  }
  // Throws for the next hero to act. Their blow then lands or misses by it.
  const throwNext = () => {
    if (!stage || !fight || playing.current || (roll && roll.phase !== "verdict")) return
    let turn = turnAt(stage, fight, moments.current)
    while (turn && fight[turn.from].side !== "party") turn = turnAt(stage, fight, ++moments.current)
    if (!turn?.blow) return
    const { from, to, spell, blow } = turn
    const name = (id: string) => stage.cast.find((c) => c.id === id)?.name ?? id
    const ask = { kind: "attack" as const, character: name(from), check: blow.name, modifier: blow.bonus, dc: fight[to].armorClass, target: name(to), ...(spell ? { spell: spell.name } : {}) }
    const dice = throwDice({ kind: "attack", skill: blow.name, dc: ask.dc, modifier: blow.bonus })
    setThrown({ key: `throw:${++throws.current}`, roll: thrownView(ask, dice) })
  }
  const act = (id: string) => {
    if (id === "next") next()
    else if (id === "roll") throwNext()
    else if (id === "director" || id === "tabletop") stage?.setVRCameraMode(id)
  }
  const acting = useRef({ act, next })
  acting.current = { act, next }

  const board = useMemo((): VRBoardState => {
    const table = view === "tabletop"
    const hero = stage?.cast.find((c) => stage.isOnStage(c.id))
    const settled = !roll || roll.phase === "verdict"
    return {
      sheet: hero && { name: hero.name, role: hero.role },
      title: table ? "Tabletop Diorama" : "Life Size",
      body: table ? "Pan with the left stick. Rotate and zoom with the right. B or Y recenters the table. Grip hides this panel." : "The director follows the action. Grip hides this panel.",
      ...(roll ? { roll, eyebrow: thrown?.roll.spell ? "Spell Attack" : "Attack Roll", title: roll.heading, urgent: true } : {}),
      buttons: [
        { id: "next", label: "Next Moment", variant: "primary", disabled: !settled },
        ...(fight ? [{ id: "roll", label: "Roll d20", disabled: !settled }] : []),
        { id: table ? "director" : "tabletop", label: table ? "Life Size" : "Tabletop Diorama" },
      ],
      primaryId: "next",
    }
  }, [stage, fight, view, roll, thrown])
  // Life size opens with no panel, unless there is a fight to play from it.
  const paneled = mode === "tabletop" || view !== mode || fight !== null
  useEffect(() => {
    if (inside && paneled) stage?.setVRBoard(board)
  }, [stage, inside, paneled, board])

  const enter = () => {
    setReport(null)
    if (!stage) return
    setView(mode)
    setThrown(null)
    stage
      .enterVR({
        cameraMode: mode,
        board: paneled ? board : null,
        boardLook: panelLook(),
        onBoardAction: (id) => acting.current.act(id),
        onCameraModeChange: setView,
        onPick: (target) => console.info("[vr] picked", target.kind, target.id),
        scale,
        rate,
        onAction: () => acting.current.next(),
        onEnd: (r) => {
          console.info("[vr]", JSON.stringify(r))
          setInside(false)
          setReport(r)
        },
      })
      .then(() => setInside(true))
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
            <option value="director">Life Size, director</option>
            <option value="fixed">Life Size, stay put</option>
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
          <Button variant="outline" disabled={!stage} onClick={next}>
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
