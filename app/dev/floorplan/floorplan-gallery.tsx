"use client"

import type { MoveDestination } from "@d20/gm-core/sheet/floor-move"
import type { SpellAimDestination } from "@d20/gm-core/sheet/floor-spell-aim"
import type { Sheet } from "@d20/gm-core/sheet/sheet"
import { spellById } from "@d20/srd/spells"
import type { Spell } from "@d20/srd/schema/spells"
import { useExamine } from "@d20/ui/adventure/use-examine"
import { useSheetViews } from "@d20/ui/adventure/use-sheet-view"
import { Button } from "@d20/ui/button"
import { Presence } from "@d20/ui/presence"
import { ExamineCard, type ExamineInfo } from "@d20/ui/stage/examine-card"
import { standingOf } from "@d20/ui/stage/standing"
import { useState } from "react"
import { FloorPlanRailPanel } from "@/components/floorplan/floor-plan-panel"
import type { FloorToken, FloorView } from "@/components/floorplan/view"

/** A token, with what the rules read of it where this page knows it: a hero's sheet, a monster's stat block. */
export type GalleryCharacter = FloorToken & { sheet?: Sheet; statBlock?: string }
export type GalleryState = { id: string; title: string; floor: FloorView; characters: GalleryCharacter[]; moved?: GalleryCharacter[]; activeId?: string }

const SAMPLE_AIM_SPELLS: Spell[] = ["fireball", "burning-hands", "web", "lightning-bolt", "moonbeam"]
  .map((id) => spellById.get(id))
  .filter((spell): spell is Spell => Boolean(spell))

function GalleryCard({ state }: { state: GalleryState }) {
  const [moved, setMoved] = useState(Boolean(state.moved))
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({})
  const [lastAction, setLastAction] = useState<{ text: string; targetId: string } | null>(null)
  const baseCharacters = moved && state.moved ? state.moved : state.characters
  const characters = baseCharacters.map((character) => (positions[character.id] ? { ...character, position: positions[character.id] } : character))
  // The token picked is examined, with the odds of the hero whose turn it is.
  const [pickedId, setPickedId] = useState<string>()
  const picked = characters.find((character) => character.id === pickedId)
  const heroes = characters.filter((character) => character.type === "pc")
  const viewer = heroes.find((character) => character.id === state.activeId) ?? heroes[0]
  const rules = useExamine(characters, picked?.id, viewer?.id)
  const sheets = useSheetViews(characters)
  const info: ExamineInfo | null =
    picked && rules
      ? {
          ...rules,
          id: picked.id,
          name: picked.name,
          role: picked.type === "pc" ? "Hero" : "Creature",
          portrait: picked.image,
          npc: picked.type !== "pc",
          standing: standingOf(picked, sheets[picked.id]),
          ...(viewer && rules.odds.length ? { viewer: viewer.name.split(" ")[0] } : {}),
        }
      : null
  const pick = (id: string) => setPickedId((was) => (was === id ? undefined : id))
  const activeMoverId = state.activeId ?? viewer?.id
  const handleMove = (destination: MoveDestination) => {
    if (!activeMoverId) return
    setPositions((prev) => ({ ...prev, [activeMoverId]: destination.at }))
    setLastAction({ text: destination.text, targetId: destination.target.id })
  }
  const handleCastSpell = (destination: SpellAimDestination) => {
    setLastAction({ text: destination.text, targetId: destination.target.id })
  }
  return (
    <div className="flex flex-col gap-2">
      <FloorPlanRailPanel
        floor={state.floor}
        characters={characters}
        activeId={state.activeId}
        title={state.title}
        pickedId={pickedId}
        onPick={pick}
        onMove={handleMove}
        aimableSpells={SAMPLE_AIM_SPELLS}
        onCastSpell={handleCastSpell}
        aside={
          <Presence show={Boolean(info)} motion="right" asChild>
            {info && <ExamineCard info={info} onClose={() => setPickedId(undefined)} className="top-4 right-4 max-h-[calc(100%-2rem)]" />}
          </Presence>
        }
      />
      {lastAction && (
        <div className="rounded-sm border border-white/15 bg-black/70 px-2.5 py-1.5 font-mono text-4xs text-zinc-300">
          {lastAction.text} ({lastAction.targetId})
        </div>
      )}
      {state.moved && (
        <Button
          size="sm"
          variant="outline"
          className="self-start"
          onClick={() => {
            setMoved((value) => !value)
            setPositions({})
            setLastAction(null)
          }}
        >
          {moved ? "Move Back" : "Move"}
        </Button>
      )}
      <Presence show={Boolean(info)} motion="rise" asChild>
        {info && <ExamineCard info={info} docked={false} onClose={() => setPickedId(undefined)} />}
      </Presence>
    </div>
  )
}

export function FloorPlanGallery({ states }: { states: GalleryState[] }) {
  return (
    <main className="min-h-screen bg-black px-4 py-10 sm:px-8">
      <div className="mx-auto max-w-[1400px]">
        <h1 className="mb-2 font-display text-2xl text-accent-300">Floor Plans</h1>
        <p className="mb-6 font-sans text-sm text-muted-foreground">Pick a token to examine it. The odds are those of the hero whose turn it is, or of the first hero on the plan.</p>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 2xl:grid-cols-3">
          {states.map((state) => (
            <GalleryCard key={state.id} state={state} />
          ))}
        </div>
        <h2 className="mb-4 mt-10 font-display text-xl text-accent-300">Rail Width</h2>
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-[repeat(auto-fill,360px)]">
          {states.map((state) => (
            <GalleryCard key={state.id} state={state} />
          ))}
        </div>
      </div>
    </main>
  )
}
