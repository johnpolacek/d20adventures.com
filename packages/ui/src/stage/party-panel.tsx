"use client"

import { PARTY_NAME_LIMIT } from "@d20/gm-core/story/party-name"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs"
import { type ComponentProps, useState } from "react"
import { Button } from "../button"
import { Input } from "../input"
import { ChevronRight, PackageIcon, Pencil, UsersIcon, XIcon } from "../pen-icons"
import { cn, entrance, type MotionProps } from "../utils"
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

const tabStyle = "flex flex-1 items-center justify-center gap-2 border-b-2 border-transparent py-2 text-sm font-semibold text-muted-foreground hover:text-foreground data-selected:border-accent data-selected:text-accent"

export function PartyPanel({
  name, onName, tab, onTab, party, onSheet, onClose, compact, className, style, onAnimationEnd, ...pack
}: MotionProps & NameProps & ComponentProps<typeof PartyPackContents> & {
  tab: "party" | "pack"
  onTab: (tab: "party" | "pack") => void
  party: readonly (CardCharacter & { level?: number })[]
  onSheet: (id: string) => void
  onClose: () => void
  compact?: boolean
}) {
  return (
    <section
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
      <Button variant="plain" onClick={onClose} aria-label="Close party" className="absolute top-1 right-1 grid size-8 place-items-center text-muted-foreground hover:text-foreground">
        <XIcon aria-hidden="true" className="size-4" />
      </Button>
      <div className={eyebrow}>Party</div>
      <PartyName name={name} onName={onName} />
      <Tabs value={tab} onValueChange={(value) => onTab(value === "pack" ? "pack" : "party")}>
        <TabsList aria-label="Party" className="mb-2 flex border-b border-foreground/20">
          <TabsTab value="party" className={tabStyle}><UsersIcon aria-hidden="true" className="size-4" />Heroes</TabsTab>
          <TabsTab value="pack" className={tabStyle}><PackageIcon aria-hidden="true" className="size-4" />Inventory</TabsTab>
        </TabsList>
        <TabsPanel value="party" className="divide-y divide-foreground/15">
          {party.map(({ id, name, portrait, role, level, standing }) => (
            <Button key={id} variant="plain" onClick={() => onSheet(id)} className="group flex w-full items-center gap-3 py-3 text-left hover:bg-foreground/5">
              <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-full border border-accent/50 bg-black/40 font-display text-lg text-accent">
                {portrait ? <img src={portrait} alt="" className="size-full object-cover object-top" /> : name[0]}
              </span>
              <span className="min-w-0 grow [overflow-wrap:anywhere]">
                <span className="block font-display text-base leading-tight group-hover:text-accent">{name}</span>
                <span className="block text-xs text-muted-foreground">{level && `Level ${level} · `}{role}</span>
                {standing && <span className="block text-xs tabular-nums text-accent">{standing.kind === "hero" ? `${hitPointsShort(standing)} HP` : standingWords(standing)}</span>}
              </span>
              <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground group-hover:text-accent" />
            </Button>
          ))}
        </TabsPanel>
        <TabsPanel value="pack" className="py-2"><PartyPackContents {...pack} /></TabsPanel>
      </Tabs>
    </section>
  )
}
