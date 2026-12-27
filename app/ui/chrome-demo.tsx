"use client"

// The stage's frame for /ui: the parts in @d20/ui/stage/frame that every overlay of the game is built from, and the
// surfaces and buttons in @d20/ui/stage/hud they sit on.

import { Button } from "@d20/ui/button"
import { Input } from "@d20/ui/input"
import { Eye, Settings } from "@d20/ui/pen-icons"
import { ArmorBadge, BrassRule, HealthBar, healthOf, PanelClose, Portrait, TurnDie } from "@d20/ui/stage/frame"
import { chip, chipLit, chipPress, dock, eyebrow, IconButton, inset, JournalTrigger, panel, Pill, well } from "@d20/ui/stage/hud"
import { WOUND_TONE } from "@d20/ui/stage/standing"
import { tooltipClass } from "@d20/ui/tooltip"
import { cn } from "@d20/ui/utils"
import { type ReactNode, useState } from "react"
import { served } from "@/lib/served"

const face = (name: string) => served(`/stage/fixtures/covert-cargo/${name}-portrait.jpg`)
const LYRA = { hitPoints: 6, maximum: 8 }

function Labelled({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2">
      {children}
      <span className="font-mono text-3xs text-white/60">{name}</span>
    </div>
  )
}

export function ChromeDemo() {
  const [journal, setJournal] = useState(false)
  const [open, setOpen] = useState(true)
  const [chosen, setChosen] = useState(false)
  return (
    <div className="grid gap-5 md:grid-cols-2">
      <div className="flex min-h-64 items-start">
        {open ? (
          <section aria-label="A framed panel" className={cn(panel, "relative w-full px-6 pt-6 pb-5")}>
            <PanelClose label="Close the panel" onClick={() => setOpen(false)} />
            <div className={eyebrow}>Panel</div>
            <h3 className="mt-1.5 font-display text-xl leading-tight text-foreground">The Sealed Crate</h3>
            <BrassRule className="my-4" />
            <p className="font-serif text-sm leading-[1.5] text-soft-foreground">Cinzel for names, Literata for what is told, Rethink Sans for labels and numbers. The frame is all background, so it takes no room.</p>
            <div className="mt-4 flex gap-2">
              <Pill>Outline</Pill>
              <Pill active>Chosen</Pill>
              <Pill disabled>Disabled</Pill>
            </div>
            <div className={cn(inset, "mt-4 flex items-center justify-between gap-2 px-2.5 py-1.5")}>
              <span className="font-serif text-xs text-foreground">Inset, a Row in a Panel</span>
              <Pill>Equip</Pill>
            </div>
            <Input plain aria-label="A well" placeholder="Well, where the player writes" className={cn(well, "mt-2 w-full px-3 py-2 font-serif text-xs text-foreground placeholder:text-muted-foreground/60")} />
            <div className="mt-3 flex flex-wrap items-center gap-1.5 font-sans text-3xs">
              <span className={cn(chip, "py-1 pr-2.5 pl-1.5")}>
                <Portrait src={face("lyra")} name="Lyra Silvanus" className="h-5 w-4 p-px" />
                Chip
              </span>
              <Button variant="plain" aria-pressed={chosen} onClick={() => setChosen((was) => !was)} className={cn(chip, chipPress, chosen && chipLit, "px-3 py-1")}>
                Pressable
              </Button>
              <span className={cn(chip, chipLit, "px-3 py-1")}>Lit</span>
            </div>
          </section>
        ) : (
          <Pill onClick={() => setOpen(true)}>Open the Panel</Pill>
        )}
      </div>

      <div className="flex flex-col justify-between gap-6">
        <div className="flex flex-wrap items-end gap-6">
          <Labelled name="hero">
            <Portrait src={face("lyra")} name="Lyra Silvanus" className="h-20 w-16" />
          </Labelled>
          <Labelled name="lit">
            <span className="relative">
              <Portrait src={face("lyra")} name="Lyra Silvanus" lit className="h-20 w-16" />
              <TurnDie className="absolute -top-3 left-1/2 size-6 -translate-x-1/2" />
              <ArmorBadge value={12} small className="absolute -bottom-2 -left-2" />
            </span>
          </Labelled>
          <Labelled name="foe">
            <Portrait src={face("reinhard")} name="Reinhard" foe className="h-20 w-16" />
          </Labelled>
          <Labelled name="dead">
            <Portrait src={face("reinhard")} name="Reinhard" foe dead className="h-20 w-16" />
          </Labelled>
          <Labelled name="no picture">
            <Portrait name="Aelar Venn" className="h-20 w-16" initialsClass="text-xl" />
          </Labelled>
        </div>
        <div className="flex flex-wrap items-center gap-6">
          <ArmorBadge value={16} />
          <div className="w-40">
            <div className="mb-1.5 font-serif text-sm tabular-nums" style={{ color: WOUND_TONE.Hurt }}>
              {LYRA.hitPoints} / {LYRA.maximum}
            </div>
            <HealthBar health={healthOf(LYRA)} />
          </div>
          <IconButton label="Settings">
            <Settings aria-hidden="true" />
          </IconButton>
          <IconButton label="Look Around" active>
            <Eye aria-hidden="true" />
          </IconButton>
          <JournalTrigger open={journal} unread onClick={() => setJournal((was) => !was)} />
          <span className={cn(tooltipClass, "inline-block")}>Tooltip</span>
        </div>
      </div>

      <div className={cn(dock, "relative grid h-16 place-items-center md:col-span-2")}>
        <span className={eyebrow}>Dock</span>
      </div>
    </div>
  )
}
