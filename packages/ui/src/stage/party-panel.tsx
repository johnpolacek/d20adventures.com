"use client"

import { PARTY_NAME_LIMIT } from "@d20/gm-core/story/party-name"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs"
import { type ComponentProps, useRef, useState } from "react"
import { Button } from "../button"
import { Input } from "../input"
import { ChevronRight, PackageIcon, Pencil, UsersIcon } from "../pen-icons"
import { cn, entrance, type MotionProps } from "../utils"
import { ArmorBadge, HealthBar, healthOf, PanelClose, Portrait, TurnDie, useOutsideDismiss } from "./frame"
import { eyebrow, panel, Pill } from "./hud"
import { PartyPackContents } from "./party-pack"
import type { CardCharacter } from "./prompt-card"
import { hitPointsShort, standingWords } from "./standing"

type NameProps = { name?: string; onName?: (name: string) => Promise<boolean> }

function PartyName({ name, onName }: NameProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)

  if (!onName || draft === null) {
    return (
      <h2 className="my-2 font-display text-xl leading-tight [overflow-wrap:anywhere]">
        {onName ? (
          <Button
            variant="plain"
            className="flex w-full items-center gap-2 text-left hover:text-accent"
            aria-label={name ? `Rename party, ${name}` : "Name your party"}
            onClick={() => {
              setFailed(false)
              setDraft(name ?? "")
            }}
          >
            <span className="min-w-0">{name || "Name your party"}</span>
            <Pencil aria-hidden="true" className="size-4 shrink-0 text-accent" />
          </Button>
        ) : name || "Unnamed party"}
      </h2>
    )
  }

  const save = async (value: string) => {
    if (saving) return
    setSaving(true)
    setFailed(false)
    try {
      if (await onName(value.trim())) setDraft(null)
      else setFailed(true)
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  return (
    <form
      className="my-3 space-y-2"
      onSubmit={(event) => {
        event.preventDefault()
        void save(draft)
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !saving) {
          event.stopPropagation()
          setDraft(null)
        }
      }}
    >
      <Input autoFocus aria-label="Party name" maxLength={PARTY_NAME_LIMIT} value={draft} disabled={saving} onChange={(e) => setDraft(e.target.value)} />
      <div className="flex items-center gap-2">
        <Pill type="submit" variant="primary" loading={saving} disabled={!draft.trim() || draft.trim() === name}>Save</Pill>
        <Pill type="button" disabled={saving} onClick={() => setDraft(null)}>Cancel</Pill>
        {name && <Pill type="button" variant="ghost" className="ml-auto" disabled={saving} onClick={() => void save("")}>Clear name</Pill>}
      </div>
      {failed && <p role="alert" className="text-xs text-roll-failure">Couldn’t save the party name. Try again.</p>}
    </form>
  )
}

const tabStyle =
  "-mb-px flex flex-1 items-center justify-center gap-2 border-b border-transparent py-2 font-display text-sm tracking-wide text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent data-selected:border-accent data-selected:bg-linear-to-t data-selected:from-brass/12 data-selected:to-transparent data-selected:text-accent"

export function PartyPanel({
  name, onName, tab, onTab, party, turnId = null, onSheet, onClose, compact, className, style, onAnimationEnd, ...pack
}: MotionProps & NameProps & ComponentProps<typeof PartyPackContents> & {
  tab: "party" | "pack"
  onTab: (tab: "party" | "pack") => void
  party: readonly (CardCharacter & { level?: number })[]
  // Whose turn the game is on, lit here as in the turn order.
  turnId?: string | null
  onSheet: (id: string) => void
  onClose: () => void
  compact?: boolean
}) {
  const panelRef = useRef<HTMLElement>(null)
  useOutsideDismiss(panelRef, onClose, { toggle: "party" })
  return (
    <section
      ref={panelRef}
      aria-label="Party"
      className={cn(
        panel,
        "absolute z-panel flex w-[min(390px,calc(100%-1.5rem))] flex-col overflow-y-auto overscroll-contain px-5 pt-5 pb-3",
        compact ? "top-12 right-3 max-h-[calc(100%-6rem)]" : "top-24 right-3 max-h-[calc(100%-8rem)] sm:right-10",
        entrance("enter-right", className)
      )}
      style={style}
      onAnimationEnd={onAnimationEnd}
    >
      <PanelClose label="Close party" onClick={onClose} />
      <div className={eyebrow}>Party</div>
      <PartyName name={name} onName={onName} />
      <Tabs value={tab} onValueChange={(value) => onTab(value === "pack" ? "pack" : "party")}>
        <TabsList aria-label="Party" className="mb-2 flex border-b border-brass/30">
          <TabsTab value="party" className={tabStyle}><UsersIcon aria-hidden="true" className="size-4" />Heroes</TabsTab>
          <TabsTab value="pack" className={tabStyle}><PackageIcon aria-hidden="true" className="size-4" />Inventory</TabsTab>
        </TabsList>
        <TabsPanel value="party" className="divide-y divide-brass/15">
          {party.map(({ id, name, portrait, role, level, standing }) => {
            const turn = id === turnId
            return (
              <Button
                key={id}
                variant="plain"
                onClick={() => onSheet(id)}
                className="group flex w-full items-center gap-3.5 py-3 pl-2 text-left transition-colors duration-150 hover:bg-brass/[.06] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
              >
                {/* The same frame, shield, bar and turn mark as the turn order's (./turn-order). */}
                <span className="relative shrink-0">
                  <Portrait src={portrait} name={name} lit={turn} dead={standing?.kind === "dead"} className="h-[62px] w-[50px]" />
                  {turn && (
                    <span className="pointer-events-none absolute -top-2.5 left-1/2 z-10 -translate-x-1/2">
                      <TurnDie className="size-5" />
                    </span>
                  )}
                  {standing?.kind === "hero" && (
                    <span aria-hidden="true" className="absolute -top-1.5 -left-2 z-10">
                      <ArmorBadge value={standing.armorClass} small />
                    </span>
                  )}
                </span>
                <span className="min-w-0 grow [overflow-wrap:anywhere]">
                  <span className={cn("block font-display text-base leading-tight transition-colors duration-150 group-hover:text-accent", turn && "text-accent")}>
                    {name}
                    {turn && <span className="sr-only">, their turn</span>}
                  </span>
                  <span className="block font-sans text-2xs text-muted-foreground">{level && `Level ${level} · `}{role}</span>
                  {standing?.kind === "hero" ? (
                    <span className="mt-1.5 flex items-center gap-2.5">
                      <HealthBar health={healthOf(standing)} />
                      <span className="min-w-[54px] shrink-0 text-right font-sans text-3xs tabular-nums text-accent-soft">{hitPointsShort(standing)} HP</span>
                    </span>
                  ) : (
                    standing && <span className="mt-1 block font-sans text-2xs text-roll-failure">{standingWords(standing)}</span>
                  )}
                </span>
                <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-brass/70 transition-colors duration-150 group-hover:text-accent" />
              </Button>
            )
          })}
        </TabsPanel>
        <TabsPanel value="pack" className="py-2"><PartyPackContents {...pack} /></TabsPanel>
      </Tabs>
    </section>
  )
}
