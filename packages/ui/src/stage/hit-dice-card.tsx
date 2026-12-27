"use client"

// The Hit Point Dice a Short Rest offers a player's own hero as it ends, by the hearth the party rests at: how many to
// spend, from none to the dice left, the die and what each adds, a roll, and what the roll gave back. Not Now sets the
// offer aside for the round. Both hosts use it. The engine reads the offer (packages/gm-core/src/sheet/rest.ts `hitDiceOffered`), and the rules data
// loads only when a Short Rest beat is in the story.

import { REST_NAMES } from "@d20/gm-core/sheet/time"
import { useEffect, useState } from "react"
import { Button } from "../button"
import { Minus, Plus } from "../pen-icons"
import { cn, type MotionProps } from "../utils"
import { BrassRule, Portrait } from "./frame"
import { Chevron, eyebrow, Pill, panel } from "./hud"
import { HearthGlow, HearthHeading, type RestHero, RestParty } from "./rest-hearth"

/** A hero's Hit Point Dice as the card shows them. `offered` is whether they may still spend any. */
export type HitDiceOffer = { heroId: string; die: number; left: number; current: number; maximum: number; con: number; offered: boolean }

type OfferTurn = {
  mode?: "exploration" | "combat"
  story: readonly { kind: string; name?: string; character?: string }[]
  characters: readonly { id: string; type: string; controlledBy?: "ai"; sheet?: unknown; hitPoints?: number; hitDiceUsed?: number }[]
}

/**
 * The first of `heroIds` a Short Rest this turn left Hit Point Dice to: offered while the engine's `hitDiceOffered`
 * says so, and kept after, at full or with none left, so the card can show what the last spend gave.
 */
export function useHitDiceOffer(turn: OfferTurn | undefined, heroIds: readonly string[]): HitDiceOffer | undefined {
  const [offer, setOffer] = useState<HitDiceOffer>()
  const rested = turn ? heroIds.find((id) => turn.story.some((beat) => beat.kind === "feature" && beat.name === REST_NAMES.short && beat.character === id)) : undefined
  const hero = rested ? turn?.characters.find((c) => c.id === rested) : undefined
  const key = turn && hero ? JSON.stringify([turn.mode, turn.story.length, hero]) : ""
  useEffect(() => {
    let live = true
    if (!key || !turn || !hero) {
      setOffer(undefined)
      return
    }
    void Promise.all([import("@d20/gm-core/sheet/rest"), import("@d20/gm-core/sheet/derive"), import("@d20/gm-core/sheet/hit-points")]).then(([rest, derive, points]) => {
      if (!live) return
      const sheeted = hero as Parameters<typeof rest.hitDiceOf>[0] & { sheet?: Parameters<typeof derive.deriveSheet>[0] }
      const dice = rest.hitDiceOf(sheeted)
      const hp = points.hitPointsOf(hero as Parameters<typeof points.hitPointsOf>[0])
      if (!dice || !hp || !sheeted.sheet || hero.type !== "pc" || hero.controlledBy === "ai") return setOffer(undefined)
      const offered = Boolean(rest.hitDiceOffered(turn as Parameters<typeof rest.hitDiceOffered>[0], hero.id))
      setOffer({ heroId: hero.id, die: dice.die, left: dice.left, current: hp.current, maximum: hp.maximum, con: derive.deriveSheet(sheeted.sheet).abilityModifiers.con, offered })
    })
    return () => {
      live = false
    }
  }, [key])
  return offer
}

const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`)

// How many dice the card starts at: enough to make up what is missing at the die's average, held to those left.
const suggested = (offer: HitDiceOffer) => Math.max(0, Math.min(offer.left, Math.ceil((offer.maximum - offer.current) / Math.max(1, (offer.die + 1) / 2 + offer.con))))

// `onSpend` resolves to whether the dice were rolled. What they gave shows once the hero's numbers change.
export function HitDiceCard({
  hero,
  portrait,
  offer,
  party = [],
  compact = false,
  className,
  style,
  onAnimationEnd,
  onSpend,
  onDismiss,
}: Omit<MotionProps, "className"> & {
  hero: string
  portrait?: string
  offer: HitDiceOffer
  /** Everyone at the rest. A hero who rests alone is told by the card itself. */
  party?: readonly RestHero[]
  compact?: boolean
  className?: string
  onSpend: (count: number) => Promise<boolean>
  onDismiss: () => void
}) {
  const [count, setCount] = useState(() => suggested(offer))
  const [working, setWorking] = useState(false)
  // The hero's numbers as the last roll found them, to tell what it gave once the new ones are in.
  const [before, setBefore] = useState<{ current: number; left: number } | null>(null)
  const gave = before && (offer.current !== before.current || offer.left !== before.left) ? { regained: offer.current - before.current, spent: before.left - offer.left } : null
  const chosen = Math.min(count, offer.left)
  const first = hero.split(" ")[0]
  const roll = async () => {
    if (working || chosen < 1) return
    setWorking(true)
    setBefore({ current: offer.current, left: offer.left })
    const ok = await onSpend(chosen).catch(() => false)
    setWorking(false)
    if (!ok) setBefore(null)
  }
  // After a spend the stepper starts again from what is still missing.
  useEffect(() => {
    if (gave) setCount(suggested(offer))
  }, [offer.current, offer.left])
  const stepper = (
    <div className="flex items-center gap-2" role="group" aria-label="Hit Point Dice to spend">
      <Pill aria-label="One Die Fewer" disabled={working || chosen <= 0} className="px-2 py-1 [&_svg]:h-3 [&_svg]:w-3" onClick={() => setCount((n) => Math.max(0, Math.min(n, offer.left) - 1))}>
        <Minus />
      </Pill>
      <span className={cn("min-w-[4.5rem] text-center font-serif font-semibold tabular-nums text-foreground", compact ? "text-sm" : "text-base")} aria-live="polite">
        {chosen} of {offer.left}
      </span>
      <Pill aria-label="One Die More" disabled={working || chosen >= offer.left} className="px-2 py-1 [&_svg]:h-3 [&_svg]:w-3" onClick={() => setCount((n) => Math.min(offer.left, n + 1))}>
        <Plus />
      </Pill>
    </div>
  )
  return (
    <section role="dialog" aria-label={`Hit Point Dice for ${hero}`} className={cn(panel, "relative isolate text-left", compact ? "px-3 py-2" : "px-5 pt-4 pb-4", className)} style={{ ...style }} onAnimationEnd={onAnimationEnd}>
      <HearthGlow />
      {party.length > 1 && (
        <>
          <HearthHeading kind="short" compact={compact} />
          <RestParty heroes={party} compact={compact} className={compact ? "mt-1.5" : "mt-3"} />
          <BrassRule className={compact ? "my-2" : "my-3.5"} />
        </>
      )}
      <div className="flex items-center gap-2.5">
        {portrait && party.length < 2 && <Portrait src={portrait} name={hero} className={compact ? "h-6 w-5" : "h-9 w-[30px]"} initialsClass="text-4xs" />}
        <span className={cn(eyebrow, "min-w-0 flex-1 truncate")}>Hit Point Dice · {first}</span>
        <span className={cn("shrink-0 font-serif font-semibold tabular-nums text-foreground", compact ? "text-xs" : "text-sm")}>
          {offer.current} / {offer.maximum}
        </span>
      </div>
      <p className={cn("font-serif text-foreground", compact ? "mt-1 text-2xs leading-snug" : "mt-2 text-sm leading-[1.5]")}>
        {offer.offered
          ? `The Short Rest ends. ${first} may spend Hit Point Dice to heal, each a d${offer.die} ${signed(offer.con)}, at least 1 a die.`
          : offer.current >= offer.maximum
            ? `${first} is at full hit points.`
            : `${first} has no Hit Point Dice left to spend.`}
      </p>
      {gave && (
        <p className={cn("font-serif text-roll-success tabular-nums", compact ? "mt-1 text-2xs" : "mt-2 text-sm")} aria-live="polite">
          Regained {gave.regained} Hit {gave.regained === 1 ? "Point" : "Points"} · {offer.left} {offer.left === 1 ? "Die" : "Dice"} Left
        </p>
      )}
      <div className={cn("flex flex-wrap items-center justify-between gap-2", compact ? "mt-1.5 [&_button]:py-1" : "mt-3")}>
        {offer.offered ? stepper : <span />}
        <div className="flex items-center gap-2">
          <Pill disabled={working} onClick={onDismiss}>
            {gave || !offer.offered ? "Done" : "Not Now"}
          </Pill>
          {offer.offered && (
            <Button variant="epic" size="xs" disabled={chosen < 1} loading={working} loadingLabel="Rolling…" className={cn("shrink-0 gap-1.5", compact ? "px-5" : "px-7 py-1.5 text-sm")} onClick={() => void roll()}>
              Roll {chosen > 0 ? `${chosen}d${offer.die}` : "Dice"}
              <Chevron />
            </Button>
          )}
        </div>
      </div>
    </section>
  )
}
