"use client"

// Prepared spell swapping offered to a player's hero when a Long Rest finishes (Cleric, Druid, Paladin, Ranger, Wizard)
// or when a level 5+ Wizard finishes a Short Rest (Memorize Spell). Both hosts use it. The engine reads the offer
// (packages/gm-core/src/sheet/rest.ts `restSpellsOffered`), and the rules data loads only when a Rest beat is in the story.

import { useEffect, useMemo, useState } from "react"
import { Button } from "../button"
import { cn, type MotionProps } from "../utils"
import { Chevron, eyebrow, Pill, panel } from "./hud"

export type RestSpellInfo = {
  id: string
  name: string
  level: number
  ritual?: boolean
  concentration?: boolean
}

export type RestSpellsCardOffer = {
  heroId: string
  rest: "short" | "long"
  classId: string
  className: string
  maxSwaps: number
  prepared: string[]
  alwaysPrepared: RestSpellInfo[]
  available: RestSpellInfo[]
}

type OfferTurn = {
  mode?: "exploration" | "combat"
  story: readonly { kind: string; name?: string; character?: string }[]
  characters: readonly { id: string; type: string; controlledBy?: "ai"; dead?: true; hitPoints?: number; sheet?: unknown }[]
}

const SHORT_REST = "Short Rest"
const LONG_REST = "Long Rest"

/**
 * The first of `heroIds` whose rest on this turn offers a prepared-spell swap (Long Rest for prepared casters, or
 * Short Rest for a level 5+ Wizard's Memorize Spell).
 */
export function useRestSpellsOffer(turn: OfferTurn | undefined, heroIds: readonly string[]): RestSpellsCardOffer | undefined {
  const [offer, setOffer] = useState<RestSpellsCardOffer>()
  const rested = turn
    ? heroIds.find((id) =>
        turn.story.some((beat) => beat.kind === "feature" && beat.character === id && (beat.name === LONG_REST || beat.name === SHORT_REST))
      )
    : undefined
  const hero = rested ? turn?.characters.find((c) => c.id === rested) : undefined
  const key = turn && hero ? JSON.stringify([turn.mode, turn.story.length, hero.id, hero.sheet]) : ""
  useEffect(() => {
    let live = true
    if (!key || !turn || !hero) {
      setOffer(undefined)
      return
    }
    void Promise.all([import("@d20/gm-core/sheet/rest"), import("@d20/srd/spells")]).then(([rest, srdSpells]) => {
      if (!live) return
      const offered = rest.restSpellsOffered(turn as Parameters<typeof rest.restSpellsOffered>[0], hero.id)
      if (!offered) {
        setOffer(undefined)
        return
      }
      const toInfo = (id: string): RestSpellInfo => {
        const spell = srdSpells.spellById.get(id)
        return {
          id,
          name: spell?.name ?? id,
          level: spell?.level ?? 1,
          ...(spell?.ritual ? { ritual: true } : {}),
          ...(spell?.duration.concentration ? { concentration: true } : {}),
        }
      }
      setOffer({
        heroId: hero.id,
        rest: offered.rest,
        classId: offered.classId,
        className: offered.className,
        maxSwaps: offered.maxSwaps,
        prepared: offered.prepared,
        alwaysPrepared: offered.alwaysPrepared.map(toInfo),
        available: offered.available.map(toInfo),
      })
    })
    return () => {
      live = false
    }
  }, [key])
  return offer
}

const ordinal = (n: number) => (n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : `${n}th`)

export function PrepareSpellsCard({
  hero,
  portrait,
  offer,
  compact = false,
  className,
  style,
  onAnimationEnd,
  onSave,
  onDismiss,
}: Omit<MotionProps, "className"> & {
  hero: string
  portrait?: string
  offer: RestSpellsCardOffer
  compact?: boolean
  className?: string
  onSave: (spells: string[], classId: string) => Promise<boolean>
  onDismiss: () => void
}) {
  const [selected, setSelected] = useState<string[]>(() => [...offer.prepared])
  const [working, setWorking] = useState(false)

  useEffect(() => {
    setSelected([...offer.prepared])
  }, [offer.heroId, offer.classId, offer.rest, offer.prepared.join(",")])

  const initialSet = useMemo(() => new Set(offer.prepared), [offer.prepared])
  const selectedSet = useMemo(() => new Set(selected), [selected])
  const targetCount = offer.prepared.length
  const removed = useMemo(() => offer.prepared.filter((id) => !selectedSet.has(id)), [offer.prepared, selectedSet])
  const added = useMemo(() => selected.filter((id) => !initialSet.has(id)), [selected, initialSet])
  const swapsUsed = Math.max(removed.length, added.length)
  const changed = added.length > 0 || removed.length > 0
  const valid = changed && selected.length === targetCount && removed.length <= offer.maxSwaps && added.length <= offer.maxSwaps

  const byLevel = useMemo(() => {
    const map = new Map<number, RestSpellInfo[]>()
    for (const spell of offer.available) {
      const list = map.get(spell.level) ?? []
      list.push(spell)
      map.set(spell.level, list)
    }
    return [...map.entries()].sort(([a], [b]) => a - b)
  }, [offer.available])

  const nameById = useMemo(() => new Map(offer.available.map((s) => [s.id, s.name])), [offer.available])
  const first = hero.split(" ")[0]
  const isWizard = offer.classId === "wizard"
  const title = offer.rest === "short" ? `Memorize Spell · ${first}` : `Prepared Spells · ${first}`
  const caption =
    offer.rest === "short"
      ? `The Short Rest ends. ${first} may replace 1 prepared spell with another from their spellbook.`
      : offer.maxSwaps === 1
        ? `The Long Rest ends. ${first} may replace 1 prepared ${offer.className} spell.`
        : `The Long Rest ends. Choose ${targetCount} prepared ${offer.className} spells${isWizard ? " from their spellbook" : ""}.`

  const toggle = (id: string) => {
    if (working) return
    if (selectedSet.has(id)) {
      if (initialSet.has(id) && removed.length >= offer.maxSwaps) return
      setSelected((cur) => cur.filter((entry) => entry !== id))
      return
    }
    if (selected.length >= targetCount) return
    if (!initialSet.has(id) && added.length >= offer.maxSwaps) return
    setSelected((cur) => [...cur, id])
  }

  const save = async () => {
    if (working || !valid) return
    setWorking(true)
    const ok = await onSave(selected, offer.classId).catch(() => false)
    setWorking(false)
    if (ok) onDismiss()
  }

  return (
    <section
      role="dialog"
      aria-label={`${title}`}
      className={cn(panel, "border-primary/50 text-left", compact ? "px-3 py-2" : "px-5 pt-4 pb-4", className)}
      style={{ ...style }}
      onAnimationEnd={onAnimationEnd}
    >
      <div className="flex items-center gap-2.5">
        {portrait && <img src={portrait} alt="" className={cn("shrink-0 rounded-full border border-accent/60 object-cover object-top", compact ? "h-5 w-5" : "h-7 w-7")} />}
        <span className={cn(eyebrow, "min-w-0 flex-1 truncate")}>{title}</span>
        <span className={cn("shrink-0 font-serif font-semibold tabular-nums text-foreground", compact ? "text-xs" : "text-sm")}>
          {selected.length} / {targetCount}
        </span>
      </div>
      <p className={cn("font-serif text-foreground", compact ? "mt-1 text-2xs leading-snug" : "mt-2 text-sm leading-[1.5]")}>{caption}</p>
      <div className={cn("mt-2 overflow-y-auto pr-1 space-y-2", compact ? "max-h-36" : "max-h-56")}>
        {byLevel.map(([level, spells]) => (
          <div key={level}>
            <div className="mb-1 font-sans text-4xs uppercase tracking-label text-accent/80">{ordinal(level)} Level</div>
            <div className="flex flex-wrap gap-1.5">
              {spells.map((spell) => {
                const active = selectedSet.has(spell.id)
                const lockedOut = !active && (selected.length >= targetCount || (!initialSet.has(spell.id) && added.length >= offer.maxSwaps))
                const lockedIn = active && initialSet.has(spell.id) && removed.length >= offer.maxSwaps
                return (
                  <Pill
                    key={spell.id}
                    aria-pressed={active}
                    disabled={working || lockedOut || lockedIn}
                    className={cn(
                      "px-2.5 py-1 text-2xs",
                      active && "border-primary bg-primary/20 text-foreground font-medium"
                    )}
                    onClick={() => toggle(spell.id)}
                  >
                    {spell.name}
                    {spell.concentration ? " · C" : ""}
                    {spell.ritual ? " · R" : ""}
                  </Pill>
                )
              })}
            </div>
          </div>
        ))}
        {offer.alwaysPrepared.length > 0 && (
          <p className="font-sans text-3xs text-muted-foreground">
            Always prepared: {offer.alwaysPrepared.map((s) => s.name).join(", ")}
          </p>
        )}
      </div>
      <div className={cn("mt-2 font-serif text-xs text-muted-foreground", compact && "text-2xs")} aria-live="polite">
        {selected.length < targetCount
          ? `Pick ${targetCount - selected.length} more ${targetCount - selected.length === 1 ? "spell" : "spells"} to prepare.`
          : swapsUsed > offer.maxSwaps
            ? `You may swap at most ${offer.maxSwaps} ${offer.maxSwaps === 1 ? "spell" : "spells"} on this rest.`
            : changed
              ? `Swapping ${removed.map((id) => nameById.get(id) ?? id).join(", ")} → ${added.map((id) => nameById.get(id) ?? id).join(", ")}`
              : "Uncheck a prepared spell to swap it out."}
      </div>
      <div className={cn("flex flex-wrap items-center justify-end gap-2", compact ? "mt-2 [&_button]:py-1" : "mt-3")}>
        <Pill disabled={working} onClick={onDismiss}>
          Not Now
        </Pill>
        <Button variant="epic" size="xs" disabled={!valid} loading={working} loadingLabel="Saving…" className={cn("shrink-0 gap-1.5", compact ? "px-4" : "px-6 py-1.5 text-sm")} onClick={() => void save()}>
          Save Spells
          <Chevron />
        </Button>
      </div>
    </section>
  )
}
