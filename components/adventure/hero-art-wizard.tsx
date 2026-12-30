"use client"

import { DEFAULT_FIGURE_POLICY, DEFAULT_PORTRAIT_REPAINTS, HERO_SILHOUETTE, isHeroSilhouette, type LobbyFiguresState } from "@d20/gm-core/host/figures"
import { Button, Option } from "@d20/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@d20/ui/dialog"
import { Box, Check, Palette, RefreshCw, ScrollText, Sparkles, ZoomIn } from "@d20/ui/pen-icons"
import { siteLabel } from "@d20/ui/site"
import { useEffect, useRef, useState } from "react"
import { pictureAt } from "@/lib/images"
import { cn } from "@/lib/utils"
import { HeroFigureStage } from "./hero-figure-stage"
import { HeroFigureCard, type SeatedHeroTarget } from "./lobby-figure-picker"

const wellClass = "rounded-xl border border-white/10 bg-[#0d0d13]/90 p-4 shadow-[inset_0_2px_8px_rgba(0,0,0,0.45)] sm:p-5"
const errorClass = "rounded-lg border border-red-400/30 bg-red-950/40 px-3 py-2 font-sans text-xs text-red-200"
// The dialog a hero's art is made in, wide enough for the portrait with the standee's front and back beside it.
const artDialogClass ="max-h-[90vh] gap-6 overflow-y-auto sm:max-w-4xl"
// The gold frame a hero's picture sits in.
const goldFrame = "rounded-xl border border-accent-300/45 bg-gradient-to-b from-accent-300/20 via-accent-300/5 to-accent-300/15 p-1.5 shadow-[0_10px_30px_rgba(0,0,0,0.6)]"

type Step = "portrait" | "figure"

/**
 * Where a hero's portrait stands. `asking` is the moment before the host's computer has the job, `queued` and `running`
 * follow the job, `failed` is a painting that did not finish, and `shown` is a portrait at rest, painted or the hero's own.
 */
export type PortraitPhase = "asking" | "queued" | "running" | "failed" | "shown"

const repaintsLeft = (n: number) => (n === 1 ? "1 repaint left" : `${n} repaints left`)

// The picture on its canvas. A sheen crosses it while the host's computer works, and a new picture comes up over the
// one before it once it has loaded, so the canvas is never empty. Clicking a finished portrait opens a larger view.
function PortraitCanvas({
  src,
  name,
  working,
  caption,
  onExpand,
  className = "max-w-72",
}: {
  src: string
  name: string
  working: boolean
  caption?: string
  onExpand?: () => void
  // How wide the canvas may grow, or where it sits in a grid.
  className?: string
}) {
  const [top, setTop] = useState(src)
  const [under, setUnder] = useState<string | null>(null)
  const [loaded, setLoaded] = useState<boolean | "failed">(true)
  if (src !== top) {
    // One that never loaded is not what the next comes up over. The picture still showing under it is.
    if (loaded !== "failed" || !under) setUnder(top)
    setTop(src)
    setLoaded(false)
  }
  const arriving = Boolean(under) && loaded === false
  const busy = working || arriving
  const interactive = Boolean(onExpand) && !busy
  const picture = "absolute inset-0 size-full object-cover object-[50%_15%]"
  const frameClass = "relative aspect-[512/403] overflow-hidden rounded-lg bg-[#3b4256] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.5)]"
  const inner = (
    <>
      {under && <img src={under} alt="" className={picture} />}
      <img
        key={top}
        src={top}
        alt={`${name}’s portrait`}
        onLoad={() => setLoaded(true)}
        onError={() => setLoaded("failed")}
        onAnimationEnd={() => setUnder(null)}
        className={cn(
          picture,
          interactive && "transition-transform duration-300 ease-max group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100",
          under && (loaded === true ? "portrait-reveal" : "opacity-0")
        )}
      />
      {busy && (
        <div aria-hidden="true" className="absolute inset-0 bg-black/35">
          <div className="portrait-sheen absolute inset-0" />
        </div>
      )}
      {caption && busy && (
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1.5 bg-gradient-to-t from-black/85 to-transparent px-3 pt-6 pb-2.5 font-mono text-3xs tracking-label text-accent-100 uppercase">
          <span aria-hidden="true" className="size-1.5 animate-pulse rounded-full bg-accent-300 motion-reduce:animate-none" />
          {caption}
        </div>
      )}
      {interactive && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/70 px-2 py-0.5 font-sans text-3xs text-white/80 backdrop-blur-xs transition-colors group-hover:border-accent-300/50 group-hover:text-accent-200"
        >
          <ZoomIn className="size-3" />
          <span>Larger</span>
        </span>
      )}
    </>
  )
  return (
    <div className={cn(goldFrame, "w-full shrink-0", className)}>
      {interactive ? (
        <Button
          variant="plain"
          type="button"
          onClick={onExpand}
          aria-label={`View larger portrait of ${name}`}
          className={cn(frameClass, "group block w-full cursor-zoom-in text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-300/80")}
        >
          {inner}
        </Button>
      ) : (
        <div className={frameClass}>{inner}</div>
      )}
    </div>
  )
}

// One side of the hero's full-body standee, in the portrait's gold frame and as tall as the portrait beside it.
// Clicking it opens the larger view on that side.
function StandeeTile({
  src,
  name,
  side,
  working,
  onExpand,
  onError,
}: {
  src: string
  name: string
  side: "front" | "back"
  working: boolean
  onExpand: () => void
  onError: () => void
}) {
  const wellClass =
    "relative aspect-[3/5] w-full overflow-hidden rounded-lg bg-[radial-gradient(circle_at_50%_40%,#4c556e_0%,#2b3142_100%)] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.5)] sm:aspect-auto"
  const inner = (
    <>
      <img
        src={src}
        alt={`${name}’s ${side} view`}
        onError={onError}
        className={cn(
          "absolute inset-0 size-full object-contain p-2",
          !working && "transition-transform duration-300 ease-max group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
        )}
      />
      <span className="absolute top-2 left-2 rounded-full border border-white/15 bg-black/65 px-2 py-0.5 font-mono text-4xs tracking-label text-accent-200 uppercase backdrop-blur-xs">
        {side}
      </span>
      {working && (
        <div aria-hidden="true" className="absolute inset-0 bg-black/35">
          <div className="portrait-sheen absolute inset-0" />
        </div>
      )}
    </>
  )
  return (
    <div className={cn(goldFrame, "flex")}>
      {working ? (
        <div className={wellClass}>{inner}</div>
      ) : (
        <Button
          variant="plain"
          type="button"
          onClick={onExpand}
          aria-label={`View larger ${side} view of ${name}`}
          className={cn(wellClass, "group block cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-300/80")}
        >
          {inner}
        </Button>
      )}
    </div>
  )
}

// Full-size viewer for a hero's portrait and, when painted, their full-body front and back standee art.
function PortraitLightbox({
  open,
  onOpenChange,
  name,
  portraitSrc,
  standee,
  initialView = "portrait",
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  name: string
  portraitSrc: string
  standee?: { front: string; back: string }
  initialView?: "portrait" | "front" | "back"
}) {
  const [view, setView] = useState<"portrait" | "front" | "back">(initialView)
  const [failed, setFailed] = useState<{ front?: boolean; back?: boolean }>({})

  useEffect(() => {
    if (open) setView(initialView)
  }, [open, initialView])

  useEffect(() => {
    setView("portrait")
    setFailed({})
  }, [portraitSrc])

  const standeeOptions: { id: "portrait" | "front" | "back"; label: string }[] | null = standee
    ? [
        { id: "portrait", label: "Portrait" },
        ...(!failed.front ? [{ id: "front" as const, label: "Front" }] : []),
        ...(!failed.back ? [{ id: "back" as const, label: "Back" }] : []),
      ]
    : null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] w-[min(46rem,94vw)] max-w-none gap-4 overflow-y-auto p-5 sm:max-w-none sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pr-8">
          <DialogTitle className="text-xl">{name}</DialogTitle>
          {standeeOptions && standeeOptions.length > 1 && (
            <div role="group" aria-label="Art view" className="flex items-center gap-1.5">
              {standeeOptions.map((opt) => (
                <Option key={opt.id} size="xs" active={view === opt.id} aria-pressed={view === opt.id} onClick={() => setView(opt.id)}>
                  {opt.label}
                </Option>
              ))}
            </div>
          )}
        </div>
        <div className="rounded-xl border border-accent-300/45 bg-gradient-to-b from-accent-300/20 via-accent-300/5 to-accent-300/15 p-1.5 shadow-[0_16px_48px_rgba(0,0,0,0.75)]">
          {view === "portrait" || !standee ? (
            <div className="overflow-hidden rounded-lg bg-[#3b4256] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.5)]">
              <img src={portraitSrc} alt={`${name}’s portrait`} className="mx-auto max-h-[72vh] w-full object-contain" />
            </div>
          ) : (
            <div className="flex items-center justify-center overflow-hidden rounded-lg bg-[radial-gradient(circle_at_50%_40%,#4c556e_0%,#2b3142_100%)] p-4 shadow-[inset_0_0_0_1px_rgba(0,0,0,0.5)] sm:p-6">
              <img
                src={standee[view]}
                alt={`${name}’s ${view} view`}
                onError={() => {
                  setFailed((f) => ({ ...f, [view]: true }))
                  setView("portrait")
                }}
                className="max-h-[72vh] w-auto object-contain"
              />
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** The portrait step of a hero's art: the canvas, what is happening to it, and painting it again while the host allows. */
export function PortraitStep({
  name,
  appearance,
  src,
  largeSrc,
  standee,
  phase,
  painted,
  left,
  limit,
  offline,
  failure,
  error,
  busy,
  onPaint,
}: {
  name: string
  appearance?: string
  src: string
  /** Larger resolution address for the lightbox; defaults to `src`. */
  largeSrc?: string
  /** Full-body painted front and back standee art, when available beside the portrait. */
  standee?: { front: string; back: string }
  phase: PortraitPhase
  // Whether the picture shown was painted for this hero, not a silhouette or art of their own.
  painted: boolean
  // Repaints the host still allows this hero, of how many.
  left: number
  limit: number
  offline?: boolean
  // Why the last painting did not finish.
  failure?: string
  // Why asking for a painting failed.
  error?: string | null
  busy?: boolean
  onPaint: () => void
}) {
  const [expanded, setExpanded] = useState(false)
  // Which picture the larger view opens on.
  const [view, setView] = useState<"portrait" | "front" | "back">("portrait")
  // Standee pictures that did not load, by address, so a repaint's new ones are tried afresh.
  const [missing, setMissing] = useState<string[]>([])

  const first = name.split(" ")[0] || name
  const working = phase === "asking" || phase === "queued" || phase === "running"
  const waitsOnHost = offline && phase !== "running"
  const canExpand = !working && Boolean(largeSrc || !isHeroSilhouette(src))
  const lightboxPortrait = largeSrc ?? src
  const title =
    phase === "running"
      ? `Painting ${first}…`
      : working
        ? waitsOnHost
          ? "Waiting for the Host"
          : "Next in Line"
        : phase === "failed"
          ? "The Painting Did Not Finish"
          : painted
            ? "Your Portrait"
            : "Your Portrait So Far"
  const body =
    phase === "running"
      ? `The host’s computer is painting ${name} from your description. It takes a minute or two, and you can keep going while it works.`
      : working
        ? waitsOnHost
          ? `The host is offline. ${first} is painted as soon as they are back.`
          : `The host’s computer paints one hero at a time. ${first} is up in a moment.`
        : phase === "failed"
          ? painted
            ? `${first} keeps the portrait they have. Trying again does not use a repaint.`
            : `${first} is still waiting on a portrait.`
          : painted
            ? ""
            : `${first} wears this until a portrait is painted from your description.`
  // A hero not yet painted is painted free. One already painted spends a repaint.
  const spends = painted
  const canPaint = !working && (!spends || left > 0)
  const expand = (to: "portrait" | "front" | "back") => {
    setView(to)
    setExpanded(true)
  }
  // The sides of the standee that loaded. A side whose picture is missing leaves the row.
  const sides = standee ? (["front", "back"] as const).filter((side) => !missing.includes(standee[side])) : []
  const canvas = (
    <PortraitCanvas
      src={src}
      name={name}
      working={working}
      caption={phase === "running" ? "Painting" : waitsOnHost ? "Host Offline" : "In Line"}
      onExpand={canExpand ? () => expand("portrait") : undefined}
      className={sides.length ? "col-span-2 sm:col-span-1" : undefined}
    />
  )
  return (
    <div className={sides.length ? "grid gap-5" : "flex flex-col items-center gap-5 sm:flex-row sm:items-start sm:gap-6"}>
      {standee && sides.length ? (
        // The portrait with the standee's front and back beside it, all one height.
        <div
          className={cn(
            "grid grid-cols-2 gap-3",
            sides.length === 2 ? "sm:grid-cols-[minmax(0,127fr)_minmax(0,60fr)_minmax(0,60fr)]" : "sm:grid-cols-[minmax(0,127fr)_minmax(0,60fr)]"
          )}
        >
          {canvas}
          {sides.map((side) => (
            <StandeeTile
              key={side}
              src={standee[side]}
              name={name}
              side={side}
              working={working}
              onExpand={() => expand(side)}
              onError={() => setMissing((gone) => [...gone, standee[side]])}
            />
          ))}
        </div>
      ) : (
        canvas
      )}
      <div className="grid min-w-0 flex-1 content-start gap-3.5" aria-live="polite">
        <div className="grid gap-1.5">
          <h3 className="font-display text-lg leading-tight text-white">{title}</h3>
          {body && <p className="font-sans text-sm text-white/70">{body}</p>}
        </div>
        {appearance && (
          <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2.5">
            <div className="font-mono text-3xs tracking-label text-white/45 uppercase">From Your Description</div>
            <p className="mt-1 line-clamp-4 font-sans text-xs text-white/65 italic">{appearance}</p>
          </div>
        )}
        {phase === "failed" && failure && <p className="font-sans text-2xs text-white/45">What happened: {failure}</p>}
        {error && <p className={errorClass}>{error}</p>}
        {!working && (
          <div className="grid justify-items-start gap-2">
            {canPaint && (
              <Button variant="outline" size="xs" loading={busy} loadingLabel="Asking…" disabled={busy} onClick={onPaint}>
                {phase === "failed" ? <RefreshCw aria-hidden="true" className="size-3.5" /> : <Sparkles aria-hidden="true" className="size-3.5" />}
                {phase === "failed" ? "Try Again" : painted ? "Paint Again" : "Paint Portrait"}
              </Button>
            )}
            {spends && (
              <span className="font-sans text-2xs text-white/55">
                {limit === 0 ? "The host allows one painting for each hero." : left > 0 ? `${repaintsLeft(left)}, on the host’s image credits.` : "No repaints left at this table."}
              </span>
            )}
          </div>
        )}
      </div>

      {canExpand && <PortraitLightbox open={expanded} onOpenChange={setExpanded} name={name} portraitSrc={lightboxPortrait} standee={standee} initialView={view} />}
    </div>
  )
}

// Once a guest is seated, a dialog walks them through their hero's art: the portrait the host's app paints from their
// description, then the 3D figure the host allows. It opens by itself the first time, already painting, and the lobby
// showcases their live 3D figure (or painted standee) alongside their portrait and art controls.
export function HeroArtWizard({
  adventureId,
  target,
  state,
  hostOnline,
  onUpdate,
  onOpenSheet,
}: {
  adventureId: string
  target: SeatedHeroTarget
  state: LobbyFiguresState
  hostOnline?: boolean
  onUpdate: (next: LobbyFiguresState) => void
  onOpenSheet?: () => void
}) {
  const { pc, characterId } = target
  const policy = state.policy ?? DEFAULT_FIGURE_POLICY
  const paints = state.portrait === "paint"
  const steps: Step[] = [...(paints ? (["portrait"] as const) : []), ...(policy !== "none" ? (["figure"] as const) : [])]
  const doneKey = `d20:hero-art-done:${adventureId}:${characterId}`
  // Unknown until the browser's note is read, so neither face flashes first.
  const [done, setDone] = useState<boolean | null>(null)
  const [chosen, setStep] = useState<Step>(steps[0] ?? "portrait")
  // The host may stop offering the step a guest is on.
  const step = steps.includes(chosen) ? chosen : (steps[0] ?? "portrait")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lightboxOpen, setLightboxOpen] = useState(false)
  const [lightboxView, setLightboxView] = useState<"portrait" | "front" | "back">("portrait")
  const [standeeSide, setStandeeSide] = useState<"front" | "back">("front")
  const asked = useRef(false)

  // Opens the first time a hero is seated here, and stays folded once its player has finished.
  useEffect(() => {
    try {
      setDone(localStorage.getItem(doneKey) === "1")
    } catch {
      // A browser that keeps nothing opens it each time.
      setDone(false)
    }
  }, [doneKey])

  const paint = state.paints?.find((j) => j.characterId === characterId)
  const waiting = !pc.image || isHeroSilhouette(pc.image)
  const painted = Boolean(pc.image?.startsWith("/hero-art/"))
  const noJob = paints && waiting && !paint

  // `first` asks only for a hero's first portrait, so asking twice never spends a repaint.
  const askPaint = async (first: boolean) => {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/adventure/${adventureId}/figure`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "paint", characterId, ...(first ? { first: true } : {}) }),
      })
      const json = (await res.json().catch(() => ({}))) as { error?: string; lobbyFigures?: LobbyFiguresState }
      if (!res.ok) setError(json.error ?? "Could not ask for a portrait.")
      else if (json.lobbyFigures) onUpdate(json.lobbyFigures)
    } catch {
      setError("Could not reach the server. Try again in a moment.")
    } finally {
      setBusy(false)
    }
  }

  // A hero seated with no painting on its way is painted without being asked. It waits there if the host is away.
  useEffect(() => {
    if (!noJob || asked.current) return
    asked.current = true
    void askPaint(true)
  }, [noJob])

  if (!steps.length || done === null) return null

  const painting = paint?.status === "queued" || paint?.status === "running"
  const phase: PortraitPhase = painting ? (paint.status as "queued" | "running") : noJob && !error ? "asking" : paint?.status === "failed" ? "failed" : "shown"
  // A repaint keeps the portrait's address, so the finished job's id makes the browser fetch it again.
  const portrait = waiting ? HERO_SILHOUETTE : paint?.status === "done" ? `${pc.image}?v=${paint.id}` : pc.image!
  const standee =
    painted && /\/portrait\.png(\?|$)/.test(portrait)
      ? {
          front: pictureAt(portrait.replace(/\/portrait\.png(\?|$)/, "/front.png$1"), 960),
          back: pictureAt(portrait.replace(/\/portrait\.png(\?|$)/, "/back.png$1"), 960),
        }
      : undefined
  const limit = state.repaints?.limit ?? DEFAULT_PORTRAIT_REPAINTS
  const left = Math.max(0, limit - (state.repaints?.used[pc.id] ?? 0))
  const figure = state.figures[pc.id]
  const figureJob = state.jobs.find((j) => j.characterId === characterId && (j.status === "queued" || j.status === "running"))
  const figureJobNote = figureJob ? figureJob.progress || (figureJob.status === "queued" ? "3D figure queued on host…" : "Building 3D figure on host…") : undefined
  const index = steps.indexOf(step)
  const last = index === steps.length - 1
  const offline = hostOnline === false
  const largePortrait = waiting ? undefined : pictureAt(portrait, 960)
  const workingPortrait = phase === "asking" || phase === "queued" || phase === "running"
  const canInspectPortrait = !workingPortrait && Boolean(largePortrait)

  const finish = (value: boolean, targetStep?: Step) => {
    try {
      localStorage.setItem(doneKey, value ? "1" : "0")
    } catch {}
    setDone(value)
    if (!value) setStep(targetStep && steps.includes(targetStep) ? targetStep : steps[0])
  }

  const openLightbox = (initial: "portrait" | "front" | "back" = "portrait") => {
    setLightboxView(initial)
    setLightboxOpen(true)
  }

  return (
    <>
      <section className={cn(wellClass, "border-accent-300/25 bg-[radial-gradient(ellipse_at_22%_0%,rgba(252,211,77,0.08),rgba(13,13,19,0.96)_62%)] shadow-[0_20px_50px_rgba(0,0,0,0.55)]")}>
        <div className="grid items-stretch gap-5 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:gap-6">
          {/* Left stage: live interactive 3D figure pedestal, or full-body painted standee */}
          <div className="min-w-0">
            {figure ? (
              <HeroFigureStage figure={figure} name={pc.name} active={Boolean(done) && !lightboxOpen} statusNote={figureJobNote} />
            ) : standee ? (
              <div className="relative flex h-80 flex-col items-center justify-center overflow-hidden rounded-xl border border-accent-300/30 bg-[radial-gradient(ellipse_at_50%_20%,rgba(252,211,77,0.12)_0%,rgba(74,83,110,0.28)_44%,rgba(8,8,14,0.96)_82%)] p-5 shadow-[inset_0_0_40px_rgba(0,0,0,0.65)] sm:h-[22rem]">
                <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/65 px-2.5 py-1 font-mono text-4xs tracking-label text-accent-200 uppercase backdrop-blur-xs">
                  <Sparkles aria-hidden="true" className="size-3 text-accent-300" />
                  <span>2D Standee</span>
                </span>
                <div role="group" aria-label="Standee side" className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1">
                  {(["front", "back"] as const).map((side) => (
                    <Button
                      key={side}
                      variant="plain"
                      type="button"
                      aria-pressed={standeeSide === side}
                      onClick={() => setStandeeSide(side)}
                      className={cn(
                        "rounded-full border px-2 py-0.5 font-mono text-4xs tracking-label uppercase backdrop-blur-xs transition-colors",
                        standeeSide === side
                          ? "border-accent-300/55 bg-accent-300/20 text-accent-100"
                          : "border-white/15 bg-black/60 text-white/65 hover:border-white/30 hover:text-white"
                      )}
                    >
                      {side}
                    </Button>
                  ))}
                </div>
                <Button
                  variant="plain"
                  type="button"
                  onClick={() => openLightbox(standeeSide)}
                  aria-label={`View larger ${standeeSide} standee of ${pc.name}`}
                  className="group relative flex h-full w-full cursor-zoom-in items-center justify-center"
                >
                  <img
                    src={standee[standeeSide]}
                    alt={`${pc.name}’s ${standeeSide} standee`}
                    className="max-h-full w-auto object-contain drop-shadow-[0_14px_24px_rgba(0,0,0,0.75)] transition-transform duration-300 ease-max group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                  />
                </Button>
                {policy !== "none" && (
                  <Button
                    variant="outline"
                    size="xs"
                    onClick={() => finish(false, "figure")}
                    className="absolute right-3 bottom-3 gap-1.5 border-accent-300/40 bg-black/75 backdrop-blur-xs hover:border-accent-300/70"
                  >
                    <Box aria-hidden="true" className="size-3.5 text-accent-300" />
                    <span>Pick a 3D Figure</span>
                  </Button>
                )}
              </div>
            ) : (
              <div className="flex h-full min-h-64 flex-col items-center justify-center rounded-xl border border-white/10 bg-black/40 p-5">
                <PortraitCanvas
                  src={pictureAt(portrait, 288)}
                  name={pc.name}
                  working={workingPortrait}
                  caption={phase === "running" ? "Painting" : offline ? "Host Offline" : "In Line"}
                  onExpand={canInspectPortrait ? () => openLightbox("portrait") : undefined}
                />
              </div>
            )}
          </div>

          {/* Right column: hero identity, clickable portrait, appearance & art controls */}
          <div className="flex min-w-0 flex-col justify-between gap-4">
            <div className="grid gap-3.5">
              <div>
                <div className={siteLabel}>Your Hero at the Table</div>
                <h2 className="mt-1 font-display text-2xl leading-tight text-accent-200">{pc.name}</h2>
                <p className="mt-0.5 font-sans text-xs text-white/65">
                  {[pc.race, pc.archetype].filter(Boolean).join(" ")}
                  {pc.sheet?.level ? <span className="text-white/45"> · Lv. {pc.sheet.level}</span> : null}
                </p>
              </div>

              {(figure || standee) && (
                <div className="flex items-start gap-3.5">
                  <div className="w-36 shrink-0 rounded-xl border border-accent-300/45 bg-gradient-to-b from-accent-300/20 via-accent-300/5 to-accent-300/15 p-1 shadow-[0_8px_24px_rgba(0,0,0,0.5)] sm:w-40">
                    {canInspectPortrait ? (
                      <Button
                        variant="plain"
                        type="button"
                        onClick={() => openLightbox("portrait")}
                        aria-label={`View larger portrait of ${pc.name}`}
                        className="group relative block aspect-[512/403] w-full cursor-zoom-in overflow-hidden rounded-lg bg-[#3b4256] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-300/80"
                      >
                        <img
                          src={pictureAt(portrait, 288)}
                          alt={`${pc.name}’s portrait`}
                          className="size-full object-cover object-[50%_15%] transition-transform duration-300 ease-max group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                        />
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute right-1.5 bottom-1.5 inline-flex items-center gap-0.5 rounded-full border border-white/15 bg-black/70 px-1.5 py-0.5 font-sans text-4xs text-white/80 backdrop-blur-xs transition-colors group-hover:border-accent-300/50 group-hover:text-accent-200"
                        >
                          <ZoomIn className="size-2.5" />
                          <span>Larger</span>
                        </span>
                      </Button>
                    ) : (
                      <div className="relative aspect-[512/403] w-full overflow-hidden rounded-lg bg-[#3b4256]">
                        <img src={pictureAt(portrait, 288)} alt={`${pc.name}’s portrait`} className="size-full object-cover object-[50%_15%]" />
                        {workingPortrait && (
                          <div aria-hidden="true" className="absolute inset-0 bg-black/35">
                            <div className="portrait-sheen absolute inset-0" />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5 pt-0.5">
                    <div className="font-mono text-4xs tracking-label text-white/45 uppercase">Portrait &amp; Figure</div>
                    <p className="font-sans text-xs text-white/75">
                      {workingPortrait ? "Painting your portrait on the host…" : painted ? "Custom painted portrait" : "Table portrait"}
                    </p>
                    {policy !== "none" && (
                      <p className="font-sans text-xs text-white/55">
                        {figure ? `3D Figure: ${figure.label ?? "Chosen"}` : "Standing as 2D standee"}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {pc.appearance && (
                <p className="line-clamp-3 rounded-lg border border-white/10 bg-white/[0.025] px-3 py-2 font-serif text-xs leading-relaxed text-white/60 italic">
                  “{pc.appearance}”
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
              {policy !== "none" && (
                <Button variant="outline" size="xs" onClick={() => finish(false, "figure")} className="gap-1.5">
                  <Box aria-hidden="true" className="size-3.5 text-accent-300" />
                  <span>{figure ? "Change 3D Figure" : "Choose 3D Figure"}</span>
                </Button>
              )}
              {paints && (
                <Button variant="outline" size="xs" onClick={() => finish(false, "portrait")} className="gap-1.5">
                  <Palette aria-hidden="true" className="size-3.5 text-accent-300" />
                  <span>Edit Portrait</span>
                </Button>
              )}
              {onOpenSheet && (
                <Button variant="ghost" size="xs" onClick={onOpenSheet} className="gap-1.5 text-white/65">
                  <ScrollText aria-hidden="true" className="size-3.5" />
                  <span>Sheet</span>
                </Button>
              )}
            </div>
          </div>
        </div>
      </section>

      {canInspectPortrait && largePortrait && (
        <PortraitLightbox
          open={lightboxOpen}
          onOpenChange={setLightboxOpen}
          name={pc.name}
          portraitSrc={largePortrait}
          standee={standee}
          initialView={lightboxView}
        />
      )}

      <Dialog open={!done} onOpenChange={(open) => !open && finish(true)}>
        <DialogContent className={artDialogClass}>
          <div className="flex flex-wrap items-end justify-between gap-3 pr-6">
            <div>
              <div className={siteLabel}>Your Hero’s Art</div>
              <DialogTitle className="mt-1 text-2xl">{pc.name}</DialogTitle>
            </div>
            {steps.length > 1 && (
              <ol aria-label="Art Steps" className="flex items-center gap-2 font-sans text-xs">
                {steps.map((s, i) => {
                  const settled = s === "portrait" ? painted && !painting : i < index
                  return (
                    <li key={s}>
                      <button
                        type="button"
                        aria-current={s === step ? "step" : undefined}
                        onClick={() => setStep(s)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 transition-colors",
                          s === step
                            ? "border-accent-300/45 bg-accent-300/12 font-medium text-accent-200"
                            : settled
                              ? "border-roll-success/35 bg-roll-success/10 text-roll-success"
                              : "border-white/10 bg-white/[0.02] text-white/55 hover:text-white/80"
                        )}
                      >
                        {s === "portrait" && painting ? (
                          <span aria-hidden="true" className="size-1.5 animate-pulse rounded-full bg-accent-300 motion-reduce:animate-none" />
                        ) : settled ? (
                          <Check aria-hidden="true" className="size-3" />
                        ) : (
                          <span className="text-3xs">{i + 1}</span>
                        )}
                        <span>{s === "portrait" ? "Portrait" : "3D Figure"}</span>
                      </button>
                    </li>
                  )
                })}
              </ol>
            )}
          </div>

          {step === "portrait" ? (
            <PortraitStep
              name={pc.name}
              appearance={pc.appearance}
              src={pictureAt(portrait, standee ? 448 : 288)}
              largeSrc={waiting ? undefined : pictureAt(portrait, 960)}
              standee={standee}
              phase={phase}
              painted={painted}
              left={left}
              limit={limit}
              offline={offline}
              failure={paint?.error}
              error={error}
              busy={busy}
              onPaint={() => void askPaint(false)}
            />
          ) : (
            <HeroFigureCard adventureId={adventureId} target={target} state={state} isHost={false} hostOnline={hostOnline} named={false} onUpdate={onUpdate} />
          )}

          <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-4">
            <Button variant="caps" size="sm" disabled={index === 0} onClick={() => setStep(steps[index - 1])} className={cn(index === 0 && "invisible")}>
              Back
            </Button>
            <Button variant="epic" size="sm" className="scale-100 hover:scale-[1.02]" onClick={() => (last ? finish(true) : setStep(steps[index + 1]))}>
              {last ? "Done" : "Next: 3D Figure"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
