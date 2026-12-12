"use client"

// Compact stage command bar for a human player's active familiar, steed, summon, or animal companion.
// Shows the companion's name, HP, owner badge, legal SRD 5.2.1 actions (blocking familiar attacks),
// target/destination sub-pickers when needed, pocket-dimension Dismiss/Recall, and an "Auto" fallback.

import type { SummonCommand, SummonCommandOptions } from "@d20/gm-core/sheet/summoned"
import { useEffect, useState } from "react"
import { Button } from "../button"
import { Compass, RotateCcw, Shield, Sparkles, Swords, Users, X } from "../pen-icons"
import { cn, type MotionProps } from "../utils"
import { Chevron, eyebrow, Pill, panel } from "./hud"

export type SummonOffer = {
  options: SummonCommandOptions
  hp: { current: number; maximum: number }
}

type SummonTurnLike = {
  characters: readonly {
    id: string
    name: string
    type: string
    statBlock?: string
    hitPoints?: number
    healthPercent?: number
    dead?: true
    fled?: true
    position?: { x: number; y: number }
    master?: {
      id: string
      spell: string
      side: "party" | "foe" | "none"
      summoned?: true
      summonerId?: string
      companionKind?: "familiar" | "steed" | "summon" | "companion"
      persistsAcrossScenes?: boolean
      expiresOnLongRest?: boolean
      dismissed?: true
    }
  }[]
}

const KIND_LABEL: Record<SummonCommandOptions["companionKind"], string> = {
  familiar: "Familiar",
  steed: "Steed",
  summon: "Summon",
  companion: "Companion",
}

/**
 * Computes legal structured command options and HP for `summonId` in `turn` (loading SRD rules lazily).
 */
export function useSummonCommandOptions(turn: SummonTurnLike | undefined, summonId: string | undefined): SummonOffer | undefined {
  const [offer, setOffer] = useState<SummonOffer>()
  const summon = summonId ? turn?.characters.find((c) => c.id === summonId) : undefined
  const key = turn && summon ? JSON.stringify([summonId, turn.characters]) : ""

  useEffect(() => {
    let live = true
    if (!key || !turn || !summon) {
      setOffer(undefined)
      return
    }
    void Promise.all([import("@d20/gm-core/sheet/summoned"), import("@d20/gm-core/sheet/hit-points")]).then(([summoned, points]) => {
      if (!live) return
      const options = summoned.summonCommandOptions(
        summon as Parameters<typeof summoned.summonCommandOptions>[0],
        turn.characters as Parameters<typeof summoned.summonCommandOptions>[1]
      )
      const hp = points.hitPointsOf(summon as Parameters<typeof points.hitPointsOf>[0]) ?? {
        current: summon.hitPoints ?? 1,
        maximum: Math.max(1, summon.hitPoints ?? 1),
      }
      setOffer({ options, hp })
    })
    return () => {
      live = false
    }
  }, [key])

  return offer
}

type SubPanel = "attack" | "help" | "move" | null

export function SummonCommandBar({
  offer,
  compact = false,
  busy = false,
  className,
  style,
  onAnimationEnd,
  onCommand,
  onClose,
}: Omit<MotionProps, "className"> & {
  offer: SummonOffer
  compact?: boolean
  busy?: boolean
  className?: string
  onCommand: (command: SummonCommand) => Promise<boolean>
  onClose?: () => void
}) {
  const { options, hp } = offer
  const [working, setWorking] = useState(false)
  const [panelOpen, setPanelOpen] = useState<SubPanel>(null)
  const [moveMode, setMoveMode] = useState<"move" | "dash" | "disengage">("move")

  useEffect(() => {
    setPanelOpen(null)
    setMoveMode("move")
  }, [options.summonId, options.dismissed])

  const disabled = busy || working
  const ownerFirst = options.summonerName.split(" ")[0]
  const kindLabel = KIND_LABEL[options.companionKind]

  const run = async (command: SummonCommand) => {
    if (disabled) return
    setWorking(true)
    try {
      const ok = await onCommand(command)
      if (ok) setPanelOpen(null)
    } finally {
      setWorking(false)
    }
  }

  const readyAttacks = options.attacks.filter((a) => a.targets.length > 0)
  const readyBlockActions = options.blockActions.filter((a) => a.targets.length > 0)
  const singleAttack =
    readyAttacks.length === 1 && readyAttacks[0].targets.length === 1 && readyBlockActions.length === 0
      ? { weaponId: readyAttacks[0].weaponId, name: readyAttacks[0].name, target: readyAttacks[0].targets[0] }
      : null
  const singleHelp = options.help.length === 1 ? options.help[0] : null

  return (
    <section
      role="region"
      aria-label={`Command ${options.summonName}`}
      className={cn(panel, "border-accent/40 text-left", compact ? "px-3 py-2" : "px-4 py-3", className)}
      style={style}
      onAnimationEnd={onAnimationEnd}
    >
      <div className="flex items-center gap-2">
        <Sparkles className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className={cn("truncate font-display text-foreground", compact ? "text-xs" : "text-sm")}>{options.summonName}</span>
            <span className={cn(eyebrow, "rounded-sm border border-primary/40 bg-primary/15 px-1.5 py-0.5 text-4xs text-foreground/90")}>
              {kindLabel}
            </span>
            <span className="rounded-sm border border-accent/35 bg-accent/10 px-1.5 py-0.5 font-sans text-4xs tracking-wide text-accent">
              {ownerFirst}’s
            </span>
          </div>
        </div>
        <span className={cn("shrink-0 font-mono font-semibold tabular-nums text-foreground/90", compact ? "text-2xs" : "text-xs")}>
          {hp.current}/{hp.maximum} HP
        </span>
        {onClose && (
          <Button variant="plain" size="xs" aria-label={`Close ${options.summonName} controls`} disabled={disabled} className="p-1 text-muted-foreground hover:text-foreground" onClick={onClose}>
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        )}
      </div>

      {options.dismissed ? (
        <div className={cn("flex flex-wrap items-center justify-between gap-2", compact ? "mt-1.5" : "mt-2.5")}>
          <p className={cn("font-serif text-muted-foreground italic", compact ? "text-2xs" : "text-xs")}>
            Waiting in its pocket dimension.
          </p>
          {options.canRecall && (
            <Button
              variant="epic"
              size="xs"
              disabled={disabled}
              loading={working}
              loadingLabel="Recalling…"
              className="gap-1.5 px-4 py-1 text-xs"
              onClick={() => void run({ kind: "recall" })}
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Recall
            </Button>
          )}
        </div>
      ) : (
        <>
          {options.attackBlockedReason && (
            <p className={cn("font-serif text-muted-foreground italic", compact ? "mt-1 text-4xs" : "mt-1.5 text-2xs")}>
              {options.attackBlockedReason}
            </p>
          )}

          <div className={cn("flex flex-wrap items-center gap-1.5", compact ? "mt-1.5" : "mt-2.5")}>
            {options.canAttack && singleAttack && (
              <Button
                variant="epic"
                size="xs"
                disabled={disabled}
                loading={working}
                loadingLabel="Acting…"
                className="gap-1 px-2.5 py-1 text-2xs"
                onClick={() => void run({ kind: "attack", weaponId: singleAttack.weaponId, targetId: singleAttack.target.id })}
              >
                <Swords className="h-3.5 w-3.5" aria-hidden="true" />
                {singleAttack.name} · {singleAttack.target.name}
              </Button>
            )}
            {options.canAttack && !singleAttack && (readyAttacks.length > 0 || readyBlockActions.length > 0) && (
              <Pill
                disabled={disabled}
                active={panelOpen === "attack"}
                className="gap-1 px-2.5 py-1 text-2xs"
                onClick={() => setPanelOpen((cur) => (cur === "attack" ? null : "attack"))}
              >
                <Swords className="h-3 w-3" aria-hidden="true" />
                Attack
              </Pill>
            )}

            {singleHelp ? (
              <Pill
                disabled={disabled}
                className="gap-1 px-2.5 py-1 text-2xs"
                onClick={() =>
                  void run({
                    kind: "help",
                    targetId: singleHelp.targetId,
                    ...(singleHelp.skill ? { skill: singleHelp.skill } : {}),
                  })
                }
              >
                <Users className="h-3 w-3" aria-hidden="true" />
                {singleHelp.kind === "attack" ? `Help vs ${singleHelp.targetName}` : `Help ${singleHelp.targetName} (${singleHelp.skillName})`}
              </Pill>
            ) : (
              options.help.length > 1 && (
                <Pill
                  disabled={disabled}
                  active={panelOpen === "help"}
                  className="gap-1 px-2.5 py-1 text-2xs"
                  onClick={() => setPanelOpen((cur) => (cur === "help" ? null : "help"))}
                >
                  <Users className="h-3 w-3" aria-hidden="true" />
                  Help
                </Pill>
              )
            )}

            {options.moves.length > 0 && (
              <Pill
                disabled={disabled}
                active={panelOpen === "move"}
                className="gap-1 px-2.5 py-1 text-2xs"
                onClick={() => setPanelOpen((cur) => (cur === "move" ? null : "move"))}
              >
                <Compass className="h-3 w-3" aria-hidden="true" />
                Move
              </Pill>
            )}

            {options.canDash && options.moves.length === 0 && (
              <Pill disabled={disabled} className="px-2.5 py-1 text-2xs" onClick={() => void run({ kind: "dash" })}>
                Dash
              </Pill>
            )}

            {options.canDisengage && (
              <Pill disabled={disabled} className="px-2.5 py-1 text-2xs" onClick={() => void run({ kind: "disengage" })}>
                Disengage
              </Pill>
            )}

            {options.canDodge && (
              <Pill disabled={disabled} className="gap-1 px-2.5 py-1 text-2xs" onClick={() => void run({ kind: "dodge" })}>
                <Shield className="h-3 w-3" aria-hidden="true" />
                Dodge
              </Pill>
            )}

            {options.canDismiss && (
              <Pill disabled={disabled} className="px-2.5 py-1 text-2xs text-muted-foreground" onClick={() => void run({ kind: "dismiss" })}>
                {options.dismissToPocket ? "Pocket" : "Dismiss"}
              </Pill>
            )}

            {options.canAuto && (
              <Button
                variant="epic"
                size="xs"
                disabled={disabled}
                loading={working}
                loadingLabel="Acting…"
                className="ml-auto gap-1 px-3 py-1 text-2xs"
                onClick={() => void run({ kind: "auto" })}
              >
                Auto
                <Chevron />
              </Button>
            )}
          </div>

          {panelOpen === "attack" && (
            <div className="mt-2 flex flex-wrap gap-1.5 border-t border-foreground/10 pt-2">
              {readyAttacks.flatMap((attack) =>
                attack.targets.map((target) => (
                  <Pill
                    key={`${attack.weaponId}:${target.id}`}
                    disabled={disabled}
                    className="px-2.5 py-1 text-2xs"
                    onClick={() => void run({ kind: "attack", weaponId: attack.weaponId, targetId: target.id })}
                  >
                    {attack.name} → {target.name}
                    {target.distance !== undefined ? ` (${target.distance} ft)` : ""}
                  </Pill>
                ))
              )}
              {readyBlockActions.map((action) => (
                <Pill
                  key={action.actionId}
                  disabled={disabled}
                  className="px-2.5 py-1 text-2xs"
                  onClick={() => void run({ kind: "action", actionId: action.actionId, targets: action.targets.map((t) => t.id) })}
                >
                  {action.name} ({action.targets.length})
                </Pill>
              ))}
            </div>
          )}

          {panelOpen === "help" && (
            <div className="mt-2 flex flex-wrap gap-1.5 border-t border-foreground/10 pt-2">
              {options.help.map((h) => (
                <Pill
                  key={`${h.kind}:${h.targetId}:${h.skill ?? ""}`}
                  disabled={disabled}
                  className="px-2.5 py-1 text-2xs"
                  onClick={() => void run({ kind: "help", targetId: h.targetId, ...(h.skill ? { skill: h.skill } : {}) })}
                >
                  {h.kind === "attack"
                    ? `Distract ${h.targetName}${h.distance !== undefined ? ` (${h.distance} ft)` : ""}`
                    : `${h.targetName} · ${h.skillName}`}
                </Pill>
              ))}
            </div>
          )}

          {panelOpen === "move" && (
            <div className="mt-2 space-y-1.5 border-t border-foreground/10 pt-2">
              <div className="flex items-center gap-1.5">
                <span className={cn(eyebrow, "text-4xs")}>Pace</span>
                {(["move", "dash", "disengage"] as const).map((mode) => (
                  <Pill
                    key={mode}
                    active={moveMode === mode}
                    disabled={disabled}
                    className="px-2 py-0.5 text-4xs capitalize"
                    onClick={() => setMoveMode(mode)}
                  >
                    {mode}
                  </Pill>
                ))}
                <span className="ml-auto font-mono text-4xs text-muted-foreground tabular-nums">
                  {moveMode === "dash" ? options.speed * 2 : options.speed} ft
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {options.moves.map((dest) => (
                  <Pill
                    key={`${dest.kind}:${dest.id}`}
                    disabled={disabled}
                    className="px-2.5 py-1 text-2xs"
                    onClick={() => void run({ kind: moveMode, to: dest.id })}
                  >
                    {dest.label}
                    {dest.distance !== undefined ? ` (${dest.distance} ft)` : ""}
                  </Pill>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  )
}
