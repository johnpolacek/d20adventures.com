"use client"

import { DEFAULT_FIGURE_POLICY, DEFAULT_PORTRAIT_REPAINTS, HERO_SILHOUETTE, isHeroSilhouette, type LobbyFiguresState } from "@d20/gm-core/host/figures"
import { Button, Option } from "@d20/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@d20/ui/dialog"
import { Check, RefreshCw, Sparkles, ZoomIn } from "@d20/ui/pen-icons"
import { siteLabel } from "@d20/ui/site"
import { useEffect, useRef, useState } from "react"
import { pictureAt } from "@/lib/images"
import { cn } from "@/lib/utils"
import { HeroFigureCard, type SeatedHeroTarget } from "./lobby-figure-picker"

const wellClass = "rounded-xl border border-white/10 bg-[#0d0d13]/90 p-4 shadow-[inset_0_2px_8px_rgba(0,0,0,0.45)] sm:p-5"
const errorClass = "rounded-lg border border-red-400/30 bg-red-950/40 px-3 py-2 font-sans text-xs text-red-200"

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
}: {
  src: string
  name: string
  working: boolean
  caption?: string
  onExpand?: () => void
}) {
  const [top, setTop] = useState(src)
  const [under, setUnder] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(true)
  if (src !== top) {
    setUnder(top)
    setTop(src)
    setLoaded(false)
  }
  const arriving = Boolean(under) && !loaded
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
        onAnimationEnd={() => setUnder(null)}
        className={cn(
          picture,
          interactive && "transition-transform duration-300 ease-max group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100",
          under && (loaded ? "portrait-reveal" : "opacity-0")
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
    <div className="w-full max-w-72 shrink-0 rounded-xl border border-accent-300/45 bg-gradient-to-b from-accent-300/20 via-accent-300/5 to-accent-300/15 p-1.5 shadow-[0_10px_30px_rgba(0,0,0,0.6)]">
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
  const [view, setView] = useState<"portrait" | "front" | "back">("portrait")
  const [failed, setFailed] = useState<{ front?: boolean; back?: boolean }>({})
  useEffect(() => {
    setView("portrait")
    setFailed({})
  }, [src])

  const first = name.split(" ")[0] || name
  const working = phase === "asking" || phase === "queued" || phase === "running"
  const waitsOnHost = offline && phase !== "running"
  const canExpand = !working && Boolean(largeSrc || !isHeroSilhouette(src))
  const lightboxPortrait = largeSrc ?? src
  const standeeOptions: { id: "portrait" | "front" | "back"; label: string }[] | null = standee
    ? [
        { id: "portrait", label: "Portrait" },
        ...(!failed.front ? [{ id: "front" as const, label: "Front" }] : []),
        ...(!failed.back ? [{ id: "back" as const, label: "Back" }] : []),
      ]
    : null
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
            ? `This is how ${first} looks at the table.`
            : `${first} wears this until a portrait is painted from your description.`
  // A hero not yet painted is painted free. One already painted spends a repaint.
  const spends = painted
  const canPaint = !working && (!spends || left > 0)
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start sm:gap-6">
      <PortraitCanvas
        src={src}
        name={name}
        working={working}
        caption={phase === "running" ? "Painting" : waitsOnHost ? "Host Offline" : "In Line"}
        onExpand={
          canExpand
            ? () => {
                setView("portrait")
                setExpanded(true)
              }
            : undefined
        }
      />
      <div className="grid min-w-0 flex-1 content-start gap-3.5" aria-live="polite">
        <div className="grid gap-1.5">
          <h3 className="font-display text-lg leading-tight text-white">{title}</h3>
          <p className="font-sans text-sm text-white/70">{body}</p>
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

      {canExpand && (
        <Dialog open={expanded} onOpenChange={setExpanded}>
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
                  <img src={lightboxPortrait} alt={`${name}’s portrait`} className="mx-auto max-h-[72vh] w-full object-contain" />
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
      )}
    </div>
  )
}

// Once a guest is seated, a dialog walks them through their hero's art: the portrait the host's app paints from their
// description, then the 3D figure the host allows. It opens by itself the first time, already painting, and the lobby
// keeps one row with Edit Art to open it again.
export function HeroArtWizard({
  adventureId,
  target,
  state,
  hostOnline,
  onUpdate,
}: {
  adventureId: string
  target: SeatedHeroTarget
  state: LobbyFiguresState
  hostOnline?: boolean
  onUpdate: (next: LobbyFiguresState) => void
}) {
  const { pc, characterId } = target
  const policy = state.policy ?? DEFAULT_FIGURE_POLICY
  const paints = state.portrait === "paint"
  const steps: Step[] = [...(paints ? (["portrait"] as const) : []), ...(policy !== "none" ? (["figure"] as const) : [])]
  const doneKey = `d20:hero-art-done:${adventureId}:${characterId}`
  // Unknown until the browser's note is read, so neither face flashes first.
  const [done, setDone] = useState<boolean | null>(null)
  const [step, setStep] = useState<Step>(steps[0] ?? "portrait")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const asked = useRef(false)

  // Opens the first time a hero is seated here, and stays folded once its player has finished.
  useEffect(() => setDone(localStorage.getItem(doneKey) === "1"), [doneKey])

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
  const index = steps.indexOf(step)
  const last = index === steps.length - 1
  const offline = hostOnline === false

  const finish = (value: boolean) => {
    localStorage.setItem(doneKey, value ? "1" : "0")
    setDone(value)
    if (!value) setStep(steps[0])
  }

  const portraitNote = painting || phase === "asking" ? "Portrait Being Painted…" : phase === "failed" ? "Portrait Did Not Finish" : painted ? "Portrait Painted" : "Portrait Not Painted Yet"

  return (
    <>
      <section className={cn(wellClass, "flex flex-wrap items-center justify-between gap-3")}>
        <div className="flex min-w-0 items-center gap-3">
          <img
            src={pictureAt(portrait, 48)}
            alt=""
            className={cn("size-12 shrink-0 rounded-full border border-accent-300/60 object-cover object-[50%_15%]", painting && "animate-pulse motion-reduce:animate-none")}
          />
          <div className="min-w-0">
            <div className={siteLabel}>Your Hero’s Art</div>
            <div className="truncate font-sans text-xs text-white/65">
              {[paints && portraitNote, policy !== "none" && (figure ? `3D Figure: ${figure.label ?? "Chosen"}` : "2D Standee")].filter(Boolean).join(" · ")}
            </div>
          </div>
        </div>
        <Button variant="outline" size="xs" onClick={() => finish(false)}>
          Edit Art
        </Button>
      </section>

      <Dialog open={!done} onOpenChange={(open) => !open && finish(true)}>
        <DialogContent className="max-h-[90vh] gap-6 overflow-y-auto sm:max-w-2xl">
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
              src={pictureAt(portrait, 288)}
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
            <HeroFigureCard adventureId={adventureId} target={target} state={state} isHost={false} hostOnline={hostOnline} onUpdate={onUpdate} />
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
