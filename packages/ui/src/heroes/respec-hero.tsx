"use client"

// Mid-campaign Hero Rebuild (Respec) dialog shared across hosts. Lets a player rebuild a hero's class, background,
// ability scores (Standard Array, Point Buy, or Roll 4d6), skills, features, and spells at their current level while
// preserving their identity, story, level, gold, magic items, and carried pack gear.

import type { CreationChoices, CreationClassId, CreationPick } from "@d20/gm-core/sheet/create"
import type { LevelUpChoices, LevelUpOptions } from "@d20/gm-core/sheet/level-up"
import type { RespecChoices } from "@d20/gm-core/sheet/respec"
import type { Sheet } from "@d20/gm-core/sheet/sheet"
import type { SheetView } from "@d20/gm-core/sheet/view"
import { useEffect, useMemo, useState } from "react"
import { Button, Option } from "../button"
import { Dialog, DialogContent } from "../dialog"
import { Presence } from "../presence"
import { siteLabel } from "../site"
import { LevelUp } from "../stage/level-up"
import { Tip } from "../tooltip"
import { Heading } from "../typography/heading"
import { Group, HeroRules } from "./hero-rules"
import { HeroVitals } from "./hero-vitals"
import { useHeroRules } from "./use-hero-rules"

type RespecEngine = {
  respecSheet: (current: Sheet, choices: RespecChoices) => { sheet: Sheet; gear: string[] } | { problems: string[] }
  autoRespec: (current: Sheet, newClass?: CreationClassId, newBackground?: string) => RespecChoices
  sheetView: (sheet: Sheet) => SheetView
  createSheet: (pick: CreationPick, choices: CreationChoices) => { sheet: Sheet; gear: string[] } | { problems: string[] }
  levelUp: (sheet: Sheet, choices: LevelUpChoices) => { sheet: Sheet } | { problems: string[] }
  levelUpOptions: (sheet: Sheet) => LevelUpOptions
  autoChoices: (sheet: Sheet) => LevelUpChoices
  formatCopper: (cp: number) => string
}

function useRespecEngine(): RespecEngine | null {
  const [engine, setEngine] = useState<RespecEngine | null>(null)
  useEffect(() => {
    let live = true
    Promise.all([
      import("@d20/gm-core/sheet/respec"),
      import("@d20/gm-core/sheet/view"),
      import("@d20/gm-core/sheet/create"),
      import("@d20/gm-core/sheet/level-up"),
      import("@d20/gm-core/sheet/milestone"),
      import("@d20/gm-core/sheet/coins"),
    ])
      .then(([respec, view, create, levels, milestone, coins]) => {
        if (!live) return
        setEngine({
          respecSheet: respec.respecSheet,
          autoRespec: respec.autoRespec,
          sheetView: view.sheetView,
          createSheet: create.createSheet,
          levelUp: levels.levelUp,
          levelUpOptions: levels.levelUpOptions,
          autoChoices: milestone.autoChoices,
          formatCopper: coins.formatCopper,
        })
      })
      .catch(() => {
        if (live) setEngine(null)
      })
    return () => {
      live = false
    }
  }, [])
  return engine
}

// Re-syncs level 2..N choices after a change at level 1 or an earlier level: keeps existing level picks when they
// remain legal, and replaces any now-invalid level pick with autoChoices so the player is never trapped.
function repairLevels(engine: RespecEngine, pick: CreationPick, level1: CreationChoices, targetLevel: number, existing: readonly LevelUpChoices[]): LevelUpChoices[] {
  if (targetLevel <= 1) return []
  const made = engine.createSheet(pick, level1)
  if ("problems" in made) return [...existing].slice(0, targetLevel - 1)
  let sheet = made.sheet
  const next: LevelUpChoices[] = []
  for (let i = 0; i < targetLevel - 1; i++) {
    const candidate = existing[i]
    if (candidate) {
      const attempt = engine.levelUp(sheet, candidate)
      if ("sheet" in attempt) {
        next.push(candidate)
        sheet = attempt.sheet
        continue
      }
    }
    const auto = engine.autoChoices(sheet)
    const raised = engine.levelUp(sheet, auto)
    next.push(auto)
    if ("sheet" in raised) sheet = raised.sheet
    else break
  }
  return next
}

export function RespecHero({
  hero,
  portrait,
  sheet,
  open = true,
  onClose,
  onSave,
}: {
  hero: string
  portrait?: string
  sheet: Sheet
  open?: boolean
  onClose: () => void
  /** Sends the rebuild choices to the host. Resolves to an error string if refused, or undefined on success. */
  onSave: (choices: RespecChoices) => Promise<string | undefined>
}) {
  const kit = useHeroRules()
  const engine = useRespecEngine()
  const [cls, setCls] = useState<CreationClassId>(sheet.class as CreationClassId)
  const [background, setBackground] = useState<string>(sheet.background)
  const [level1, setLevel1] = useState<CreationChoices | null>(null)
  const [levels, setLevels] = useState<LevelUpChoices[]>([])
  const [editingLevel, setEditingLevel] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const pick: CreationPick = useMemo(
    () => ({ class: cls, species: sheet.species, background }),
    [cls, sheet.species, background]
  )

  useEffect(() => {
    if (!engine || level1) return
    const auto = engine.autoRespec(sheet, cls, background)
    setLevel1(auto.level1)
    setLevels(auto.levels ?? [])
  }, [engine, level1, sheet, cls, background])

  const resetFor = (nextClass: CreationClassId, nextBackground: string) => {
    setCls(nextClass)
    setBackground(nextBackground)
    setEditingLevel(null)
    setError(null)
    if (engine) {
      const auto = engine.autoRespec(sheet, nextClass, nextBackground)
      setLevel1(auto.level1)
      setLevels(auto.levels ?? [])
    } else {
      setLevel1(null)
      setLevels([])
    }
  }

  const updateLevel1 = (nextLevel1: CreationChoices) => {
    setLevel1(nextLevel1)
    setError(null)
    if (engine && sheet.level > 1) {
      setLevels((prev) => repairLevels(engine, pick, nextLevel1, sheet.level, prev))
    }
  }

  const respecChoices: RespecChoices | null = useMemo(
    () =>
      level1
        ? {
            class: cls,
            ...(background !== sheet.background ? { background } : {}),
            level1,
            ...(sheet.level > 1 ? { levels } : {}),
          }
        : null,
    [cls, background, sheet.background, sheet.level, level1, levels]
  )

  const preview = useMemo(() => {
    if (!engine || !respecChoices) return undefined
    const res = engine.respecSheet(sheet, respecChoices)
    return "problems" in res ? res : { ...res, view: engine.sheetView(res.sheet) }
  }, [engine, sheet, respecChoices])

  // Intermediate sheet right before `editingLevel` so the shared LevelUp screen can edit that level cleanly.
  const sheetBeforeEditing = useMemo(() => {
    if (!engine || !level1 || editingLevel === null || editingLevel < 2) return undefined
    const made = engine.createSheet(pick, level1)
    if ("problems" in made) return undefined
    let cur = made.sheet
    for (let i = 0; i < editingLevel - 2; i++) {
      const raised = engine.levelUp(cur, levels[i] ?? engine.autoChoices(cur))
      if ("problems" in raised) return undefined
      cur = raised.sheet
    }
    return cur
  }, [engine, pick, level1, levels, editingLevel])

  const problems = preview && "problems" in preview ? preview.problems : []
  const view = preview && "view" in preview ? preview.view : undefined
  const selectedClass = kit?.menu.classes.find((c) => c.id === cls)
  const selectedBg = kit?.menu.backgrounds.find((b) => b.id === background)

  const submit = async () => {
    if (!respecChoices || problems.length > 0 || busy) return
    setBusy(true)
    setError(null)
    try {
      const refused = await onSave(respecChoices)
      if (refused) setError(refused)
      else onClose()
    } finally {
      setBusy(false)
    }
  }

  const preservedParts = [
    `Level ${sheet.level}`,
    engine && sheet.copper !== undefined ? engine.formatCopper(sheet.copper) : undefined,
    sheet.items?.length ? `${sheet.items.length} magic ${sheet.items.length === 1 ? "item" : "items"}` : undefined,
    sheet.pack?.length ? `${sheet.pack.length} pack ${sheet.pack.length === 1 ? "entry" : "entries"}` : undefined,
    "story & identity",
  ].filter(Boolean)

  return (
    <Dialog
      open={open}
      closeOnOutsidePress={false}
      onOpenChange={(next) => {
        if (!next && !busy) onClose()
      }}
    >
      <DialogContent
        aria-label={`Rebuild ${hero}`}
        initialFocus="content"
        closeClassName="top-3 text-white/60 opacity-100 hover:text-white [&_svg:not([class*='size-'])]:size-6"
        className="flex max-h-[90vh] w-[min(58rem,95vw)] max-w-none flex-col gap-5 overflow-x-hidden overflow-y-auto rounded-lg border border-primary-600 bg-transparent bg-gradient-to-br from-primary-900/95 via-primary-800/95 to-primary-900/95 p-7 text-left font-serif text-white shadow-lg sm:max-w-none"
      >
        <div className="pr-8">
          <div className={siteLabel}>Rebuild Hero · Level {sheet.level}</div>
          <Heading variant="h2" className="mt-0.5">
            {hero}
          </Heading>
          <p className="mt-1 font-sans text-xs text-white/65">Preserves {preservedParts.join(" · ")}.</p>
        </div>

        {!kit || !engine || !level1 ? (
          <p className="font-sans text-sm text-white/70 italic">Loading rules…</p>
        ) : editingLevel !== null && sheetBeforeEditing ? (
          <div className="grid gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-sans text-xs text-white/70">Customizing Level {editingLevel} choices</span>
              <Button variant="caps" size="xs" onClick={() => setEditingLevel(null)}>
                Back to Rebuild
              </Button>
            </div>
            <LevelUp
              hero={hero}
              portrait={portrait}
              sheet={sheetBeforeEditing}
              onClose={() => setEditingLevel(null)}
              onTake={async (lvlChoices) => {
                const check = engine.levelUp(sheetBeforeEditing, lvlChoices)
                if ("problems" in check) return check.problems.join(". ")
                const updated = [...levels]
                updated[editingLevel - 2] = lvlChoices
                const repaired = repairLevels(engine, pick, level1, sheet.level, updated)
                setLevels(repaired)
                setEditingLevel(null)
                return undefined
              }}
            />
          </div>
        ) : (
          <>
            <HeroVitals view={view} title={view ? `Level ${view.level} ${view.speciesName} ${view.className}${view.subclassName ? ` · ${view.subclassName}` : ""}` : undefined} />

            <Group title="Class & Background" note="Switch class or background; your species and level stay intact.">
              <div>
                <div className={`${siteLabel} mb-2`}>Class</div>
                <div role="radiogroup" aria-label="Class" className="flex flex-wrap gap-2">
                  {kit.menu.classes.map((c) => (
                    <Tip key={c.id} label={c.summary}>
                      <Option role="radio" aria-checked={c.id === cls} active={c.id === cls} onClick={() => resetFor(c.id as CreationClassId, background)}>
                        {c.name}
                      </Option>
                    </Tip>
                  ))}
                </div>
                {selectedClass?.summary && <p className="mt-2 max-w-[68ch] font-sans text-xs leading-snug text-white/65">{selectedClass.summary}</p>}
              </div>
              <div>
                <div className={`${siteLabel} mb-2`}>Background</div>
                <div role="radiogroup" aria-label="Background" className="flex flex-wrap gap-2">
                  {kit.menu.backgrounds.map((b) => (
                    <Tip key={b.id} label={b.summary}>
                      <Option role="radio" aria-checked={b.id === background} active={b.id === background} onClick={() => resetFor(cls, b.id)}>
                        {b.name}
                      </Option>
                    </Tip>
                  ))}
                </div>
                {selectedBg?.summary && <p className="mt-2 max-w-[68ch] font-sans text-xs leading-snug text-white/65">{selectedBg.summary}</p>}
              </div>
            </Group>

            {sheet.level > 1 && (
              <Group title={`Levels 2–${sheet.level} Progression`} note="Auto-filled with legal recommendations; click any level to customize its subclass, feat, or spells.">
                <div className="flex flex-wrap gap-2">
                  {Array.from({ length: sheet.level - 1 }, (_, idx) => {
                    const lvl = idx + 2
                    const choice = levels[idx]
                    const tag = [choice?.subclass, choice?.feat].filter(Boolean).join(" · ")
                    return (
                      <Button key={lvl} variant="outline" size="xs" type="button" onClick={() => setEditingLevel(lvl)}>
                        Level {lvl}
                        {tag ? ` · ${tag}` : ""}
                      </Button>
                    )
                  })}
                </div>
              </Group>
            )}

            <HeroRules kit={kit} pick={pick} choices={level1} onChange={updateLevel1} />

            <div className="sticky -bottom-7 z-10 -mx-7 -mb-7 flex flex-wrap items-center justify-end gap-3 border-t border-primary-700 bg-primary-900 px-7 py-4">
              <Presence show={Boolean(error || problems.length > 0)} motion="fade" asChild>
                <p role="alert" className="mr-auto max-w-[32rem] font-sans text-xs text-red-300">
                  {error ?? `${problems.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(". ")}.`}
                </p>
              </Presence>
              <Button variant="caps" disabled={busy} onClick={onClose}>
                Cancel
              </Button>
              <Button variant="ring" disabled={busy} onClick={() => resetFor(cls, background)}>
                Reset To Recommended
              </Button>
              <Button variant="epic" loading={busy} loadingLabel="Rebuilding…" disabled={busy || problems.length > 0} onClick={() => void submit()}>
                Rebuild Hero
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
