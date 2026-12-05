"use client"

import { DEFAULT_FIGURE_POLICY, HERO_SILHOUETTE, isHeroSilhouette, type LobbyFiguresState } from "@d20/gm-core/host/figures"
import { Button } from "@d20/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@d20/ui/dialog"
import { Check } from "@d20/ui/pen-icons"
import { siteLabel } from "@d20/ui/site"
import { useEffect, useState } from "react"
import { pictureAt } from "@/lib/images"
import { cn } from "@/lib/utils"
import { HeroFigureCard, type SeatedHeroTarget } from "./lobby-figure-picker"

const wellClass = "rounded-xl border border-white/10 bg-[#0d0d13]/90 p-4 shadow-[inset_0_2px_8px_rgba(0,0,0,0.45)] sm:p-5"

type Step = "portrait" | "figure"

// Once a guest is seated, a dialog walks them through their hero's art: the portrait the host's app paints from their
// description, then the 3D figure the host allows. It opens by itself the first time, and the lobby keeps one row
// with Edit Art to open it again.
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
  const steps: Step[] = [...(state.portrait === "paint" ? (["portrait"] as const) : []), ...(policy !== "none" ? (["figure"] as const) : [])]
  const doneKey = `d20:hero-art-done:${adventureId}:${characterId}`
  // Unknown until the browser's note is read, so neither face flashes first.
  const [done, setDone] = useState<boolean | null>(null)
  const [step, setStep] = useState<Step>(steps[0] ?? "portrait")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Opens the first time a hero is seated here, and stays folded once its player has finished.
  useEffect(() => setDone(localStorage.getItem(doneKey) === "1"), [doneKey])

  if (!steps.length || done === null) return null

  const paint = state.paints?.find((j) => j.characterId === characterId)
  const painting = paint?.status === "queued" || paint?.status === "running"
  const waiting = !pc.image || isHeroSilhouette(pc.image)
  // A repaint keeps the portrait's address, so the finished job's id makes the browser fetch it again.
  const portrait = waiting ? HERO_SILHOUETTE : paint?.status === "done" ? `${pc.image}?v=${paint.id}` : pc.image!
  const figure = state.figures[pc.id]
  const index = steps.indexOf(step)
  const last = index === steps.length - 1
  const offline = hostOnline === false

  const finish = (value: boolean) => {
    localStorage.setItem(doneKey, value ? "1" : "0")
    setDone(value)
    if (!value) setStep(steps[0])
  }

  const repaint = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/adventure/${adventureId}/figure`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "paint", characterId }),
      })
      const json = (await res.json().catch(() => ({}))) as { error?: string; lobbyFigures?: LobbyFiguresState }
      if (!res.ok) setError(json.error ?? "Could not ask for a new portrait.")
      else if (json.lobbyFigures) onUpdate(json.lobbyFigures)
    } catch {
      setError("Could not reach the server. Try again in a moment.")
    } finally {
      setBusy(false)
    }
  }

  const portraitStatus = painting
    ? paint?.status === "queued"
      ? "Waiting for the host’s computer to start painting…"
      : "Painting your portrait on the host’s computer…"
    : paint?.status === "failed"
      ? `The last painting failed${paint.error ? `: ${paint.error}` : "."}`
      : waiting
        ? offline
          ? "Your portrait is painted once the host is back online."
          : "Your portrait is painted from your character description."
        : "Painted from your character description."

  return (
    <>
      <section className={cn(wellClass, "flex flex-wrap items-center justify-between gap-3")}>
        <div className="flex min-w-0 items-center gap-3">
          <img src={pictureAt(portrait, 48)} alt="" className="size-12 shrink-0 rounded-full border border-accent-300/60 object-cover object-[50%_15%]" />
          <div className="min-w-0">
            <div className={siteLabel}>Your Hero’s Art</div>
            <div className="truncate font-sans text-xs text-white/65">
              {[state.portrait === "paint" && (painting ? "Portrait painting…" : waiting ? "Portrait not painted yet" : "Portrait painted"), policy !== "none" && (figure ? `3D figure: ${figure.label ?? "chosen"}` : "2D standee")]
                .filter(Boolean)
                .join(" · ")}
            </div>
          </div>
        </div>
        <Button variant="outline" size="xs" onClick={() => finish(false)}>
          Edit Art
        </Button>
      </section>

      <Dialog open={!done} onOpenChange={(open) => !open && finish(true)}>
        <DialogContent className="max-h-[90vh] gap-5 overflow-y-auto sm:max-w-2xl">
          <div className="flex flex-wrap items-center justify-between gap-3 pr-6">
            <div>
              <div className={siteLabel}>Your Hero’s Art</div>
              <DialogTitle className="mt-0.5">{pc.name}</DialogTitle>
            </div>
            {steps.length > 1 && (
              <ol aria-label="Art steps" className="flex items-center gap-2 font-sans text-xs">
                {steps.map((s, i) => (
                  <li key={s}>
                    <button
                      type="button"
                      aria-current={s === step ? "step" : undefined}
                      onClick={() => setStep(s)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 transition-colors",
                        s === step
                          ? "border-accent-300/45 bg-accent-300/12 font-medium text-accent-200"
                          : i < index
                            ? "border-roll-success/35 bg-roll-success/10 text-roll-success"
                            : "border-white/10 bg-white/[0.02] text-white/55 hover:text-white/80"
                      )}
                    >
                      {i < index ? <Check aria-hidden="true" className="size-3" /> : <span className="text-3xs">{i + 1}</span>}
                      <span>{s === "portrait" ? "Portrait" : "3D Figure"}</span>
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </div>

          {step === "portrait" ? (
            <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
              <div className="relative shrink-0">
                <img
                  src={pictureAt(portrait, 160)}
                  alt={`${pc.name}’s portrait`}
                  className={cn("size-40 rounded-full border-2 border-accent-300 object-cover object-[50%_15%]", painting && "animate-pulse")}
                />
              </div>
              <div className="grid gap-3">
                <p className="font-sans text-sm text-white/75">{portraitStatus}</p>
                {error && <p className="rounded-lg border border-red-400/30 bg-red-950/40 px-3 py-2 font-sans text-xs text-red-200">{error}</p>}
                {!painting && (
                  <div>
                    <Button variant="outline" size="xs" disabled={busy || offline} onClick={() => void repaint()}>
                      {waiting ? "Paint Portrait" : "Paint Again"}
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <HeroFigureCard adventureId={adventureId} target={target} state={state} isHost={false} hostOnline={hostOnline} onUpdate={onUpdate} />
          )}

          <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-4">
            <Button variant="plain" size="xs" disabled={index === 0} onClick={() => setStep(steps[index - 1])} className={cn(index === 0 && "invisible")}>
              Back
            </Button>
            <Button variant="primary" size="xs" onClick={() => (last ? finish(true) : setStep(steps[index + 1]))}>
              {last ? "Done" : "Next: 3D Figure"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
