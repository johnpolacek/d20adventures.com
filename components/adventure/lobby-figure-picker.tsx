"use client"

import {
  closeStock3DFigures,
  DEFAULT_FIGURE_POLICY,
  FIGURE_POLICY_META,
  figureCaption,
  type FigureJobMaker,
  type FigureJobMode,
  type LobbyFigureJob,
  type LobbyFiguresState,
  policyAllowsSculpt,
  policyAllowsSheet,
  policyAllowsStock,
  policyAllowsVariant,
  rankStock3DFigures,
  resolveHeroFigureRef,
} from "@d20/gm-core/host/figures"
import { Button } from "@d20/ui/button"
import { Input } from "@d20/ui/input"
import { siteLabel } from "@d20/ui/site"
import { Box, ChevronDown, Sparkles } from "@d20/ui/pen-icons"
import { useState } from "react"
import { served } from "@/lib/served"
import { cn } from "@/lib/utils"
import type { PC } from "@/types/character"
import { HeroFigureStage } from "./hero-figure-stage"

const wellClass = "rounded-xl border border-white/10 bg-[#0d0d13]/90 p-4 shadow-[inset_0_2px_8px_rgba(0,0,0,0.45)] sm:p-5"

export type SeatedHeroTarget = {
  pc: PC
  characterId: string
}

function latestJobFor(jobs: LobbyFigureJob[], characterId: string): LobbyFigureJob | undefined {
  return jobs.find((j) => j.characterId === characterId)
}

function figureBadge(figure: LobbyFiguresState["figures"][string] | undefined): string {
  if (!figure) return "2D Standee"
  if (figure.kind === "variant") return `3D Variant · ${figureCaption(figure) ?? "Custom"}`
  if (figure.kind === "custom") return `Custom 3D · ${figureCaption(figure) ?? "Custom"}`
  return `Base 3D Model · ${figureCaption(figure) ?? "Figure"}`
}

export function HeroFigureCard({
  adventureId,
  target,
  state,
  isHost,
  hostOnline,
  named = true,
  onUpdate,
}: {
  adventureId: string
  target: SeatedHeroTarget
  /** False where the hero's name already heads the card, as in their art dialog. */
  named?: boolean
  state: LobbyFiguresState
  isHost: boolean
  hostOnline?: boolean
  onUpdate: (next: LobbyFiguresState) => void
}) {
  const { pc, characterId } = target
  const policy = state.policy ?? DEFAULT_FIGURE_POLICY
  const current = state.figures[pc.id] ? resolveHeroFigureRef(state.figures[pc.id]) : undefined
  const sheetPreview = state.sheets[pc.id]
  const job = latestJobFor(state.jobs, characterId)
  const jobActive = job?.status === "queued" || job?.status === "running"

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showAllStock, setShowAllStock] = useState(false)
  const [colorCue, setColorCue] = useState("")

  const canStock = isHost || policyAllowsStock(policy)
  const canVariant = isHost || policyAllowsVariant(policy)
  const canSheet = isHost || policyAllowsSheet(policy)
  const canLowPoly = isHost || policyAllowsSculpt(policy, "lowpoly")
  const canHi3d = isHost || policyAllowsSculpt(policy, "hi3d")
  const offline = hostOnline === false

  const ranked = rankStock3DFigures({ race: pc.race, gender: pc.gender, archetype: pc.archetype })
  const closeFits = closeStock3DFigures({ race: pc.race, gender: pc.gender, archetype: pc.archetype })
  const currentBase = current?.baseId ? ranked.find((f) => f.id === current.baseId) : undefined
  const suggestedBase =
    currentBase && !closeFits.some((f) => f.id === currentBase.id) ? [currentBase, ...closeFits] : closeFits
  const hasMultipleFits = closeFits.length > 1
  const showBaseGrid = showAllStock || hasMultipleFits || !current
  const visibleStock = showAllStock ? ranked : suggestedBase
  const defaultBaseId = (currentBase?.id ?? ranked[0]?.id) ?? "thalbern-hand-sculpt"

  const send = async (payload: Record<string, unknown>) => {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/adventure/${adventureId}/figure`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ characterId, ...payload }),
      })
      const json = (await res.json().catch(() => ({}))) as { error?: string; lobbyFigures?: LobbyFiguresState }
      if (!res.ok) {
        setError(json.error ?? "Could not update your 3D figure.")
        return
      }
      if (json.lobbyFigures) onUpdate(json.lobbyFigures)
    } catch {
      setError("Could not reach the server. Try again in a moment.")
    } finally {
      setBusy(false)
    }
  }

  const queue = (mode: FigureJobMode, opts?: { maker?: FigureJobMaker }) => {
    void send({
      op: "queue",
      mode,
      ...(mode === "variant" ? { baseId: defaultBaseId, ...(colorCue.trim() ? { recolor: colorCue.trim() } : {}) } : {}),
      ...(mode === "sculpt" && opts?.maker ? { maker: opts.maker, ...(sheetPreview?.hash ? { sheetHash: sheetPreview.hash } : {}) } : {}),
    })
  }

  const statusNote = jobActive ? job?.progress || (job?.status === "queued" ? "Queued on host computer…" : "Building 3D figure on host computer…") : undefined

  return (
    <div className="space-y-4 rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {!current && (
            <div className="relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/15 bg-black/50">
              <Box aria-hidden="true" className="size-4 text-white/35" />
            </div>
          )}
          <div className="min-w-0">
            {named && <div className="truncate font-display text-base text-accent-200">{pc.name}</div>}
            <div className={cn("truncate font-sans", named ? "text-xs text-white/65" : "text-sm text-white/80")}>{figureBadge(current)}</div>
          </div>
        </div>
        {current && (
          <Button variant="outline" size="xs" disabled={busy || jobActive} onClick={() => void send({ op: "clear" })}>
            Use 2D Standee
          </Button>
        )}
      </div>

      {current && <HeroFigureStage figure={current} name={pc.name} compact statusNote={statusNote} />}

      {jobActive && !current && (
        <div className="flex items-center gap-2.5 rounded-lg border border-accent-300/35 bg-accent-300/10 px-3 py-2 font-sans text-xs text-accent-100">
          <span aria-hidden="true" className="size-2 shrink-0 animate-pulse rounded-full bg-accent-300" />
          <span>{statusNote}</span>
        </div>
      )}

      {!jobActive && job?.status === "failed" && job.error && (
        <div className="rounded-lg border border-red-400/30 bg-red-950/40 px-3 py-2 font-sans text-xs text-red-200">
          Last 3D build failed: {job.error}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-400/30 bg-red-950/40 px-3 py-2 font-sans text-xs text-red-200">{error}</div>
      )}

      {canStock && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className={siteLabel}>Base 3D Model</span>
              {!showBaseGrid && (
                <span className="font-sans text-xs text-white/55">
                  Auto-matched for {pc.name}
                  {currentBase ? ` (${currentBase.role})` : ""}
                </span>
              )}
            </div>
            {ranked.length > suggestedBase.length && (
              <Button
                variant="plain"
                type="button"
                className="inline-flex items-center gap-1 font-sans text-2xs text-white/60 transition-colors hover:text-white"
                onClick={() => setShowAllStock((v) => !v)}
              >
                <span>
                  {showAllStock
                    ? hasMultipleFits
                      ? "Show close fits"
                      : "Hide base models"
                    : showBaseGrid
                      ? `Show all ${ranked.length}`
                      : `Choose another (${ranked.length})`}
                </span>
                <ChevronDown aria-hidden="true" className={cn("size-3 transition-transform", showAllStock && "rotate-180")} />
              </Button>
            )}
          </div>
          {showBaseGrid && (
            <>
              <p className="font-sans text-xs text-white/55">
                {canVariant
                  ? `Choose a base body & outfit silhouette for ${pc.name} — you can recolor it and project their face below.`
                  : `Choose the closest base 3D body & outfit for ${pc.name}.`}
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {visibleStock.map((fig) => {
                  const active = current?.kind === "stock" && current.baseId === fig.id
                  return (
                    <Button
                      key={fig.id}
                      variant="plain"
                      type="button"
                      disabled={busy}
                      onClick={() => void send({ op: "stock", figureId: fig.id })}
                      className={cn(
                        "flex items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors disabled:opacity-50",
                        active
                          ? "border-accent-300/70 bg-accent-300/15 text-white"
                          : "border-white/10 bg-black/35 text-white/80 hover:border-white/25 hover:bg-white/[0.06]"
                      )}
                    >
                      <img src={served(fig.thumb)} alt="" className="size-9 shrink-0 rounded bg-black/50 object-cover" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-sans text-xs font-medium">{fig.role}</span>
                      </span>
                    </Button>
                  )
                })}
              </div>
            </>
          )}
        </div>
      )}

      {canVariant && (
        <div className="space-y-2 rounded-lg border border-white/10 bg-black/30 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Sparkles aria-hidden="true" className="size-3.5 text-accent-300/80" />
              <span className={siteLabel}>Custom Recolored 3D Variant</span>
            </div>
            <span className="font-sans text-2xs text-white/50">Free · ~20s on host</span>
          </div>
          <p className="font-sans text-xs text-white/60">
            Recolors this base model to match {pc.name}&apos;s outfit and projects their face onto it.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={colorCue}
              onChange={(e) => setColorCue(e.target.value)}
              placeholder="Optional outfit colors (e.g. crimson cloak, dark leather)"
              aria-label={`Outfit color cue for ${pc.name}`}
              disabled={busy || jobActive || offline}
              className="min-w-0 flex-1 text-xs"
            />
            <Button
              variant="outline"
              size="xs"
              disabled={busy || jobActive || offline}
              onClick={() => queue("variant")}
              className="shrink-0"
            >
              {jobActive && job?.mode === "variant" ? "Building…" : "Build 3D Variant"}
            </Button>
          </div>
          {offline && <p className="font-sans text-2xs text-accent-200/80">Host must be online to build a 3D variant.</p>}
        </div>
      )}

      {(canSheet || canLowPoly || canHi3d) && (
        <div className="space-y-2.5 rounded-lg border border-accent-300/20 bg-accent-300/[0.04] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={siteLabel}>Custom 3D Character Sculpt</span>
            <span className="font-sans text-2xs text-white/55">Enabled by host</span>
          </div>
          <p className="font-sans text-xs text-white/65">
            Preview your hero&apos;s front &amp; back A-pose reference sheet first, then generate a bespoke rigged 3D figure on the host&apos;s computer.
          </p>
          {sheetPreview && (
            <div className="overflow-hidden rounded-lg border border-white/15 bg-black/50 p-2">
              <img
                src={served(sheetPreview.sheet)}
                alt={`${pc.name} A-pose reference sheet`}
                className="mx-auto max-h-48 w-auto rounded object-contain"
              />
              <div className="mt-1.5 text-center font-sans text-3xs text-white/55">
                A-pose preview ready — happy with the look? Generate 3D below, or repaint.
              </div>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {canSheet && (
              <Button variant="outline" size="xs" disabled={busy || jobActive || offline} onClick={() => queue("sheet")}>
                {sheetPreview ? "Repaint A-Pose Sheet" : "Preview A-Pose Sheet"}
              </Button>
            )}
            {canLowPoly && (
              <Button variant="primary" size="xs" disabled={busy || jobActive || offline} onClick={() => queue("sculpt", { maker: "lowpoly" })}>
                Generate Custom 3D (Low Poly)
              </Button>
            )}
            {canHi3d && (
              <Button variant="primary" size="xs" disabled={busy || jobActive || offline} onClick={() => queue("sculpt", { maker: "hi3d" })}>
                Generate Custom 3D (Hi3D)
              </Button>
            )}
          </div>
          {offline && <p className="font-sans text-2xs text-accent-200/80">Host must be online to generate a custom 3D figure.</p>}
        </div>
      )}
    </div>
  )
}

export function LobbyFigurePicker({
  adventureId,
  targets,
  state,
  isHost,
  hostOnline,
  onUpdate,
}: {
  adventureId: string
  targets: SeatedHeroTarget[]
  state: LobbyFiguresState
  isHost: boolean
  hostOnline?: boolean
  onUpdate: (next: LobbyFiguresState) => void
}) {
  if (!targets.length) return null
  const policy = state.policy ?? DEFAULT_FIGURE_POLICY
  if (!isHost && policy === "none") return null

  return (
    <section className={wellClass}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Box aria-hidden="true" className="size-3.5 text-accent-300/85" />
          <div className={siteLabel}>Your 3D Figure{targets.length > 1 ? "s" : ""}</div>
        </div>
        <span className="font-sans text-2xs text-white/55">
          {isHost ? `Table setting: ${FIGURE_POLICY_META[policy].label}` : FIGURE_POLICY_META[policy].label}
        </span>
      </div>
      <div className="space-y-3">
        {targets.map((target) => (
          <HeroFigureCard
            key={target.characterId}
            adventureId={adventureId}
            target={target}
            state={state}
            isHost={isHost}
            hostOnline={hostOnline}
            onUpdate={onUpdate}
          />
        ))}
      </div>
    </section>
  )
}
