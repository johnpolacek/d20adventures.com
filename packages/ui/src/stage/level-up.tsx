"use client"

// The level a finished adventure gives a hero: what the level brings, and each choice it asks of the player. The
// engine says what is asked and checks what is chosen. Both hosts use it.

import type { ClassOffer, LevelUpChoices, LevelUpOptions, Named, PickOffer, PicksOffer } from "@d20/gm-core/sheet/level-up"
import type { FeaturePick, Sheet } from "@d20/gm-core/sheet/sheet"
import { useEffect, useMemo, useState } from "react"
import { Presence } from "../presence"
import { Tip } from "../tooltip"
import { cn, entrance, type MotionProps, staggered } from "../utils"
import { eyebrow, Pill, panel } from "./hud"
import { ABILITY_NAMES, type AbilityId, emptyPicks, fromChoices, missing, type Picks, preparable, raiseOf, spellsToPick, toChoices, toggled, togglePick, unmet, withBookSpells } from "./level-up-view"

type ClassId = Sheet["class"]

type Rules = {
  options: LevelUpOptions
  /** Options for taking the next level in a specific class (continuing or multiclassing). */
  optionsFor: (classId?: ClassId) => LevelUpOptions
  /** Choices that need no player (for the primary or selected class). */
  auto: (classId?: ClassId) => LevelUpChoices
  /** What stops the level with these choices. Empty when it can be taken. */
  problems: (choices: LevelUpChoices) => string[]
  /** A class's spells of one level, for a feat that picks from another class's list. */
  listSpells: (classId: string, level: number) => Named[]
}

/** The rules of a hero's next level. They load on first use, in their own chunk. Null while loading. */
export function useLevelUp(sheet: Sheet | undefined): Rules | null {
  const [rules, setRules] = useState<Rules | null>(null)
  const key = sheet ? JSON.stringify(sheet) : ""
  useEffect(() => {
    let live = true
    setRules(null)
    if (!key) return
    const hero = JSON.parse(key) as Sheet
    Promise.all([import("@d20/gm-core/sheet/level-up"), import("@d20/gm-core/sheet/milestone"), import("@d20/gm-core/sheet/spells")])
      .then(([levels, milestone, spells]) => {
        if (!live) return
        setRules({
          options: levels.levelUpOptions(hero),
          optionsFor: (classId) => levels.levelUpOptions(hero, classId),
          auto: (classId) => milestone.autoChoices(hero, classId),
          problems: (choices) => {
            const result = levels.levelUp(hero, choices)
            return "problems" in result ? result.problems : []
          },
          listSpells: (classId, level) =>
            spells
              .classSpells(classId, level)
              .filter((id) => spells.spellById.get(id)?.level === level)
              .map((id) => ({ id, name: spells.spellById.get(id)?.name ?? id })),
        })
      })
      .catch(() => {
        if (live) setRules(null)
      })
    return () => {
      live = false
    }
  }, [key])
  return rules
}

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

// `index` is the section's place down the panel: the sections rise in one after another as it opens.
function Section({ title, count, index, children }: { title: string; count?: string; index: number; children: React.ReactNode }) {
  return (
    <section className="enter-rise mt-4" style={staggered(index)}>
      <h3 className={cn(eyebrow, "mb-2 flex items-baseline justify-between gap-3")}>
        <span>{title}</span>
        {count && <span className="tabular-nums tracking-label text-foreground/70">{count}</span>}
      </h3>
      {children}
    </section>
  )
}

function Labeled({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={className}>
      <div className="mb-1 font-sans text-4xs uppercase tracking-label text-foreground/60">{label}</div>
      {children}
    </div>
  )
}

// A row of options to pick `most` of. With `most` 1 it is a radio group.
function Options({ label, from, picked, most, onPick }: { label: string; from: readonly (Named & { note?: string })[]; picked: readonly string[]; most: number; onPick: (ids: string[]) => void }) {
  const one = most === 1
  const pills = from.map((option) => {
    const on = picked.includes(option.id)
    return (
      <Tip key={option.id} label={option.note}>
        <Pill
          {...(one ? { role: "radio", "aria-checked": on } : { "aria-pressed": on })}
          active={on}
          onClick={() => onPick(one ? (on ? [] : [option.id]) : toggled(picked, option.id, most))}
        >
          {option.name}
        </Pill>
      </Tip>
    )
  })
  if (one)
    return (
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
        {pills}
      </div>
    )
  return (
    <fieldset className="m-0 flex min-w-0 flex-wrap gap-1.5 border-0 p-0">
      <legend className="sr-only">{label}</legend>
      {pills}
    </fieldset>
  )
}

// Spells to pick from, a row for each spell level.
function SpellOptions({
  label,
  from,
  picked,
  most,
  onPick,
}: {
  label: string
  from: readonly (Named & { level: number; school?: string })[]
  picked: readonly string[]
  most: number
  onPick: (ids: string[]) => void
}) {
  const levels = [...new Set(from.map((spell) => spell.level))].sort((a, b) => b - a)
  return (
    <div className="space-y-2">
      {levels.map((level) => (
        <div key={level} className="flex gap-2">
          <span className="w-12 shrink-0 pt-1 font-sans text-4xs uppercase tracking-label text-foreground/60">Level {level}</span>
          <Options
            label={`${label}, level ${level}`}
            from={from.filter((spell) => spell.level === level).map((spell) => ({ ...spell, note: spell.school ? sentence(spell.school) : undefined }))}
            picked={picked}
            most={most}
            onPick={onPick}
          />
        </div>
      ))}
    </div>
  )
}

// A feature's picks of spells, a row for each spell level. Slots of one level each (Mystic Arcanum) take one spell a
// row, and slots that take any level (Magical Discoveries) take the feature's count across the rows.
function SpellPicks({ offer, picked, onPick }: { offer: PicksOffer; picked: readonly FeaturePick[]; onPick: (picks: FeaturePick[]) => void }) {
  const from = offer.options.map((option) => ({ ...option, level: option.level ?? 0 }))
  const ids = picked.map((pick) => pick.option)
  const levelOf = (id: string) => from.find((option) => option.id === id)?.level
  if (!offer.slots?.every((slot) => slot.length === 1))
    return <SpellOptions label={offer.feature.name} from={from} picked={ids} most={offer.count} onPick={(chosen) => onPick(chosen.map((option) => ({ option })))} />
  return (
    <div className="space-y-2">
      {offer.slots.map(([level]) => (
        <div key={level} className="flex gap-2">
          <span className="w-12 shrink-0 pt-1 font-sans text-4xs uppercase tracking-label text-foreground/60">Level {level}</span>
          <Options
            label={`${offer.feature.name}, level ${level}`}
            from={from.filter((option) => option.level === level)}
            picked={ids.filter((id) => levelOf(id) === level)}
            most={1}
            onPick={(chosen) => onPick([...ids.filter((id) => levelOf(id) !== level), ...chosen].map((option) => ({ option })))}
          />
        </div>
      ))}
    </div>
  )
}

// A feature's picks of several from its list. An option whose prerequisite is not met shows it and cannot be picked.
// One that works with a cantrip or gives a feat is picked once for each cantrip or feat taken under it.
function FeaturePicks({ offer, picked, level, known, onPick }: { offer: PicksOffer; picked: readonly FeaturePick[]; level: number; known: readonly string[]; onPick: (picks: FeaturePick[]) => void }) {
  if (offer.slots) return <SpellPicks offer={offer} picked={picked} onPick={onPick} />
  return (
    <div className="space-y-2">
      <fieldset className="m-0 flex min-w-0 flex-wrap gap-1.5 border-0 p-0">
        <legend className="sr-only">{offer.feature.name}</legend>
        {offer.options.map((option) => {
          const on = picked.some((pick) => pick.option === option.id)
          const blocked = on ? undefined : unmet(option, picked, level, known)
          const nested = !!(option.cantrips || option.feats)
          return (
            <Pill
              key={option.id}
              aria-pressed={on}
              active={on}
              disabled={!!blocked}
              onClick={() => {
                if (on) onPick(picked.filter((pick) => pick.option !== option.id))
                else if (!nested) onPick(togglePick(offer, picked, option.id))
                else {
                  const first = option.cantrips ? option.cantrips.find((cantrip) => known.includes(cantrip.id)) : option.feats?.[0]
                  if (first) onPick(togglePick(offer, picked, option.id, first.id))
                }
              }}
            >
              {option.name}
              {blocked && <span className="ml-1 text-foreground/50">· {blocked}</span>}
            </Pill>
          )
        })}
      </fieldset>
      {offer.options
        .filter((option) => (option.cantrips || option.feats) && picked.some((pick) => pick.option === option.id))
        .map((option) => {
          const under = (option.cantrips ?? []).filter((cantrip) => known.includes(cantrip.id)).concat(option.feats ?? [])
          const mine = picked.filter((pick) => pick.option === option.id).map((pick) => pick.cantrip ?? pick.feat ?? "")
          return (
            <Labeled key={option.id} label={option.name} className="enter-rise">
              <Options
                label={option.name}
                from={under}
                picked={mine}
                most={option.repeatable ? under.length : 1}
                onPick={(ids) => {
                  const others = picked.filter((pick) => pick.option !== option.id)
                  const room = Math.max(0, offer.count - others.length)
                  onPick([...others, ...ids.slice(0, room).map((id) => (option.cantrips ? { option: option.id, cantrip: id } : { option: option.id, feat: id }))])
                }}
              />
            </Labeled>
          )
        })}
      {picked.map((pick) => {
        const option = offer.options.find((entry) => entry.id === pick.option)
        return option?.book ? (
          <BookPicks key={`${option.id}-book`} name={option.name} book={option.book} chosen={pick.spells ?? []} known={known} onPick={(spells) => onPick(withBookSpells(picked, option.id, spells))} />
        ) : null
      })}
    </div>
  )
}

// The spells an option holds of its own (Pact of the Tome's Book of Shadows): its cantrips and its level 1 spells, a row each.
function BookPicks({
  name,
  book,
  chosen,
  known,
  onPick,
}: {
  name: string
  book: NonNullable<PickOffer["book"]>
  chosen: readonly string[]
  known: readonly string[]
  onPick: (spells: string[]) => void
}) {
  const rows = [
    { level: 0, label: "Cantrips", most: book.cantrips },
    { level: 1, label: "Rituals", most: book.rituals },
  ]
  const of = (level: number) => book.from.filter((spell) => spell.level === level && !(level === 0 && known.includes(spell.id) && !chosen.includes(spell.id)))
  return (
    <Labeled label={name} className="enter-rise">
      <div className="space-y-2">
        {rows.map((row) => {
          const from = of(row.level)
          const mine = chosen.filter((id) => from.some((spell) => spell.id === id))
          return (
            <div key={row.level} className="flex gap-2">
              <span className="w-16 shrink-0 pt-1 font-sans text-4xs uppercase tracking-label text-foreground/60">
                {row.label} {mine.length}/{row.most}
              </span>
              <Options
                label={`${name} ${row.label}`}
                from={from}
                picked={mine}
                most={row.most}
                onPick={(ids) => onPick([...chosen.filter((id) => !from.some((spell) => spell.id === id)), ...ids.slice(0, row.most)])}
              />
            </div>
          )
        })}
      </div>
    </Labeled>
  )
}

// Class picker: hero's current class(es) plus an expandable Multiclass list showing prerequisite status.
function ClassPicker({
  offers,
  selected,
  expanded,
  onToggleExpand,
  onSelect,
}: {
  offers: readonly ClassOffer[]
  selected: ClassId
  expanded: boolean
  onToggleExpand: () => void
  onSelect: (classId: ClassId) => void
}) {
  const existing = offers.filter((offer) => offer.existing)
  const additional = offers.filter((offer) => !offer.existing)
  const pickedNew = additional.some((offer) => offer.id === selected)
  const showNew = expanded || pickedNew

  const tipFor = (offer: ClassOffer): string | undefined => {
    if (!offer.eligible) return offer.reason
    const parts = [`d${offer.hitDie} Hit Die`, ...(offer.proficiencies ?? [])]
    return parts.join(" · ")
  }

  return (
    <div className="space-y-2">
      <div role="radiogroup" aria-label="Class" className="flex flex-wrap gap-1.5">
        {existing.map((offer) => {
          const on = offer.id === selected
          return (
            <Tip key={offer.id} label={`d${offer.hitDie} Hit Die`}>
              <Pill role="radio" aria-checked={on} active={on} onClick={() => onSelect(offer.id)}>
                {offer.name} {offer.nextLevel}
              </Pill>
            </Tip>
          )
        })}
        {additional.length > 0 && (
          <Pill aria-pressed={showNew} active={showNew && !pickedNew} onClick={onToggleExpand}>
            {showNew ? "Hide Multiclass" : "Multiclass…"}
          </Pill>
        )}
      </div>
      <Presence show={showNew && additional.length > 0} initial={false} asChild>
        {showNew && additional.length > 0 && (
          <Labeled label="Add a New Class" className="enter-rise">
            <div role="radiogroup" aria-label="New Class" className="flex flex-wrap gap-1.5">
              {additional.map((offer) => {
                const on = offer.id === selected
                return (
                  <Tip key={offer.id} label={tipFor(offer)}>
                    <Pill
                      role="radio"
                      aria-checked={on}
                      active={on}
                      disabled={!offer.eligible}
                      onClick={() => offer.eligible && onSelect(offer.id)}
                    >
                      {offer.name} 1
                      {!offer.eligible && offer.reason && <span className="ml-1 text-foreground/50">· {offer.reason}</span>}
                    </Pill>
                  </Tip>
                )
              })}
            </div>
          </Labeled>
        )}
      </Presence>
    </div>
  )
}

/**
 * The level-up screen for one hero. `onTake` sends the choices to the host, and answers with what stopped the level,
 * or nothing when it was taken.
 */
export function LevelUp({
  hero,
  portrait,
  sheet,
  compact = false,
  className,
  style,
  onAnimationEnd,
  onTake,
  onClose,
}: Omit<MotionProps, "className"> & {
  hero: string
  portrait?: string
  sheet: Sheet
  compact?: boolean
  className?: string
  onTake: (choices: LevelUpChoices) => Promise<string | undefined>
  onClose: () => void
}) {
  const rules = useLevelUp(sheet)
  const [selectedClass, setSelectedClass] = useState<ClassId>(sheet.class)
  const [showMulticlass, setShowMulticlass] = useState(false)
  useEffect(() => {
    setSelectedClass(sheet.class)
    setShowMulticlass(false)
  }, [sheet])
  const options = useMemo(() => (rules ? rules.optionsFor(selectedClass) : null), [rules, selectedClass])
  const [picks, setPicks] = useState<Picks | null>(null)
  const [sending, setSending] = useState(false)
  const [stopped, setStopped] = useState<string | null>(null)
  useEffect(() => {
    setPicks(options ? emptyPicks(options) : null)
    setStopped(null)
  }, [options])
  const left = useMemo(() => (options && picks ? missing(options, picks, sheet.spells) : []), [options, picks, sheet.spells])

  if (!rules || !options || !picks) {
    return (
      <section key="loading" className={cn(panel, "p-6 text-center font-serif text-foreground", entrance("enter-pop", className))} style={style} onAnimationEnd={onAnimationEnd} aria-label={`${hero} Levels Up`}>
        Loading…
      </section>
    )
  }

  const set = (changed: Partial<Picks>) => {
    setStopped(null)
    setPicks({ ...picks, ...changed })
  }
  const feat = options.feat?.feats.find((offer) => offer.id === picks.feat)
  const raise = raiseOf(feat)
  const spent = Object.values(picks.abilities).reduce((sum, amount) => sum + (amount ?? 0), 0)
  const raiseAbility = (ability: AbilityId) => {
    if (!raise || !feat?.abilityScoreIncrease) return
    const now = picks.abilities[ability] ?? 0
    const room = feat.abilityScoreIncrease.maximum - sheet.abilityScores[ability]
    // One more point, or back to none when the score or the feat allows no more.
    const next = now < Math.min(raise.most, room) && spent < raise.total ? now + 1 : 0
    set({ abilities: { ...picks.abilities, [ability]: next } })
  }
  const book = sheet.spellbook
  const toPick = spellsToPick(options, picks, sheet.spells)
  const toPrepare = preparable(options, book, picks).filter((spell) => !toPick.kept.has(spell.id))
  // The lists the spells to prepare come from: the levelled class's own, and those Magical Secrets adds.
  const lists = [...new Set(toPrepare.map((spell) => spell.list ?? options.classId))]
  const known = [...(sheet.cantrips ?? []), ...picks.cantrips]
  // Each section's place down the panel, counted as they are drawn.
  let place = 0
  const take = async () => {
    const choices = toChoices(options, picks, sheet.class)
    const faults = rules.problems(choices)
    if (faults.length) return setStopped(faults.map(sentence).join(". "))
    setSending(true)
    const refused = await onTake(choices).catch((error: unknown) => (error instanceof Error ? error.message : "The level could not be taken."))
    setSending(false)
    if (refused) setStopped(refused)
  }

  return (
    // A panel the caller places, not a modal: the desktop app dims the stage behind it, and the lab draws it inline.
    <section
      key="choices"
      className={cn(panel, "flex max-h-full flex-col text-foreground", compact ? "p-4" : "p-6", entrance("enter-pop", className))}
      style={style}
      onAnimationEnd={onAnimationEnd}
      aria-label={`${hero} Levels Up`}
    >
      <header className="flex items-center gap-3">
        {portrait && (
          <img src={portrait} alt="" className="h-12 w-12 shrink-0 rounded-full border border-accent/60 object-cover object-top" />
        )}
        <div className="min-w-0">
          <div className={eyebrow}>Level Up</div>
          <h2 className={cn("font-display leading-tight", compact ? "text-xl" : "text-2xl")}>
            {hero} Reaches Level {options.level}
          </h2>
        </div>
      </header>

      <div className="mt-3 min-h-0 flex-1 overflow-y-auto pr-1">
        <p className="font-serif text-xs text-foreground/85">
          <span className="text-accent">{options.classSummary}</span> · Hit Point Maximum {options.hitPointMaximum}
          {options.features.length > 0 && <> · {options.features.map((feature) => feature.name).join(", ")}</>}
        </p>
        {options.multiclassProficiencies && options.multiclassProficiencies.length > 0 && (
          <p className="mt-1 font-serif text-2xs text-foreground/70">
            Multiclass Proficiencies: {options.multiclassProficiencies.join(", ")}
          </p>
        )}

        <Section index={place++} title="Class">
          <ClassPicker
            offers={options.classes}
            selected={selectedClass}
            expanded={showMulticlass}
            onToggleExpand={() => setShowMulticlass((open) => !open)}
            onSelect={(classId) => {
              setSelectedClass(classId)
              setStopped(null)
            }}
          />
        </Section>

        {options.subclass && (
          <Section index={place++} title="Subclass">
            <Options label="Subclass" from={options.subclass} picked={picks.subclass ? [picks.subclass] : []} most={1} onPick={([id]) => set({ subclass: id ?? picks.subclass })} />
          </Section>
        )}

        {options.feat && (
          <Section index={place++} title={options.feat.feature.name}>
            <Options
              label="Feat"
              from={options.feat.feats}
              picked={picks.feat ? [picks.feat] : []}
              most={1}
              onPick={([id]) => set({ feat: id, abilities: {}, featList: undefined, featAbility: undefined, featCantrips: [], featSpell: undefined, featSkills: [] })}
            />
            <Presence show={Boolean(raise && feat?.abilityScoreIncrease)} initial={false} asChild>
              {raise && feat?.abilityScoreIncrease && (
                <fieldset className="m-0 mt-2 flex min-w-0 flex-wrap gap-1.5 border-0 p-0">
                  <legend className="sr-only">Ability Scores</legend>
                  {feat.abilityScoreIncrease.from.map((ability) => {
                    const added = picks.abilities[ability as AbilityId] ?? 0
                    return (
                      <Pill
                        key={ability}
                        active={added > 0}
                        className="tabular-nums"
                        aria-label={`${ABILITY_NAMES[ability as AbilityId]} ${sheet.abilityScores[ability]} plus ${added}`}
                        onClick={() => raiseAbility(ability as AbilityId)}
                      >
                        {ABILITY_NAMES[ability as AbilityId]} {sheet.abilityScores[ability] + added}
                        {added > 0 && ` (+${added})`}
                      </Pill>
                    )
                  })}
                </fieldset>
              )}
            </Presence>
            <Presence show={Boolean(feat?.skillPicks)} initial={false} asChild>
              {feat?.skillPicks && (
                <div className="mt-3">
                  <Labeled label={`Skills · ${picks.featSkills.length} of ${feat.skillPicks.count}`}>
                    <Options label="Skills" from={feat.skillPicks.from} picked={picks.featSkills} most={feat.skillPicks.count} onPick={(ids) => set({ featSkills: ids })} />
                  </Labeled>
                </div>
              )}
            </Presence>
            <Presence show={Boolean(feat?.spellPicks)} initial={false} asChild>
              {feat?.spellPicks && (
                <div className="mt-3 space-y-2">
                  <Labeled label="Spell List">
                    <Options
                      label="Spell List"
                      from={feat.spellPicks.spellLists.map((id) => ({ id, name: sentence(id) }))}
                      picked={picks.featList ? [picks.featList] : []}
                      most={1}
                      onPick={([id]) => set({ featList: id, featCantrips: [], featSpell: undefined })}
                    />
                  </Labeled>
                  <Labeled label="Spellcasting Ability">
                    <Options
                      label="Spellcasting Ability"
                      from={feat.spellPicks.spellAbility.map((id) => ({ id, name: ABILITY_NAMES[id as AbilityId] }))}
                      picked={picks.featAbility ? [picks.featAbility] : []}
                      most={1}
                      onPick={([id]) => set({ featAbility: id as AbilityId | undefined })}
                    />
                  </Labeled>
                  <Presence show={Boolean(picks.featList)} initial={false} className="space-y-2">
                    {picks.featList && (
                      <>
                        <Labeled label={`Cantrips · ${picks.featCantrips.length} of ${feat.spellPicks.cantrips}`}>
                          <Options label="Cantrips" from={rules.listSpells(picks.featList, 0)} picked={picks.featCantrips} most={feat.spellPicks.cantrips} onPick={(ids) => set({ featCantrips: ids })} />
                        </Labeled>
                        <Labeled label={`Level ${feat.spellPicks.spellLevel} Spell`}>
                          <Options
                            label="Spell"
                            from={rules.listSpells(picks.featList, feat.spellPicks.spellLevel)}
                            picked={picks.featSpell ? [picks.featSpell] : []}
                            most={1}
                            onPick={([id]) => set({ featSpell: id })}
                          />
                        </Labeled>
                      </>
                    )}
                  </Presence>
                </div>
              )}
            </Presence>
          </Section>
        )}

        {options.expertise?.map((entry) => {
          const mine = picks.expertise[entry.feature.id] ?? []
          return (
            <Section key={entry.feature.id} index={place++} title={entry.feature.name === "Expertise" ? "Expertise" : `Expertise · ${entry.feature.name}`} count={`${mine.length} of ${entry.count}`}>
              <Options label="Expertise" from={entry.from} picked={mine} most={entry.count} onPick={(ids) => set({ expertise: { ...picks.expertise, [entry.feature.id]: ids } })} />
            </Section>
          )
        })}

        {options.skills && (
          <Section index={place++} title={`Skills · ${options.skills.feature.name}`} count={`${picks.skills.length} of ${options.skills.count}`}>
            <Options label="Skills" from={options.skills.from} picked={picks.skills} most={options.skills.count} onPick={(ids) => set({ skills: ids })} />
          </Section>
        )}

        {options.tools && (
          <Section index={place++} title={`Tools · ${options.tools.feature.name}`} count={`${picks.tools.length} of ${options.tools.count}`}>
            <Options label="Tools" from={options.tools.from} picked={picks.tools} most={options.tools.count} onPick={(ids) => set({ tools: ids })} />
          </Section>
        )}

        {options.featureChoices?.map((entry) => {
          const chosen = entry.options.find((option) => option.id === picks.featureChoices[entry.feature.id])
          const extra = picks.optionCantrips[entry.feature.id] ?? []
          return (
            <Section key={entry.feature.id} index={place++} title={entry.feature.name}>
              <Options
                label={entry.feature.name}
                from={entry.options}
                picked={chosen ? [chosen.id] : []}
                most={1}
                onPick={([id]) => {
                  const { [entry.feature.id]: _, ...others } = picks.featureChoices
                  set({ featureChoices: id ? { ...others, [entry.feature.id]: id } : others, optionCantrips: { ...picks.optionCantrips, [entry.feature.id]: [] } })
                }}
              />
              <Presence show={Boolean(chosen?.cantrips)} initial={false} asChild>
                {chosen?.cantrips && (
                  <div className="mt-2">
                    <Options
                      label={`${chosen.name} Cantrips`}
                      from={chosen.cantrips.from}
                      picked={extra}
                      most={chosen.cantrips.count}
                      onPick={(ids) => set({ optionCantrips: { ...picks.optionCantrips, [entry.feature.id]: ids } })}
                    />
                  </div>
                )}
              </Presence>
            </Section>
          )
        })}

        {options.featurePicks?.map((offer) => {
          const picked = picks.featurePicks[offer.feature.id] ?? []
          return (
            <Section key={offer.feature.id} index={place++} title={offer.feature.name} count={`${picked.length} of ${offer.count}`}>
              <FeaturePicks offer={offer} picked={picked} level={options.classLevel} known={known} onPick={(ids) => set({ featurePicks: { ...picks.featurePicks, [offer.feature.id]: ids } })} />
            </Section>
          )
        })}

        {options.cantrips && (
          <Section index={place++} title="Cantrips" count={`${picks.cantrips.length} of ${options.cantrips.count}`}>
            <Options label="Cantrips" from={options.cantrips.from} picked={picks.cantrips} most={options.cantrips.count} onPick={(ids) => set({ cantrips: ids })} />
          </Section>
        )}

        {options.spellbook && (
          <Section index={place++} title={options.spellbook.evocation ? `Spellbook · ${options.spellbook.evocation} Evocation` : "Spellbook"} count={`${picks.spellbook.length} of ${options.spellbook.count}`}>
            <SpellOptions
              label="Spellbook"
              from={options.spellbook.from}
              picked={picks.spellbook}
              most={options.spellbook.count}
              onPick={(ids) => set({ spellbook: ids, spells: picks.spells.filter((id) => (book ?? []).includes(id) || ids.includes(id)) })}
            />
          </Section>
        )}

        {options.spells && (
          <Section index={place++} title="Prepared Spells" count={`${picks.spells.length} of ${toPick.count}`}>
            {(options.spells.dropped || toPick.kept.size > 0) && (
              <p className="mb-2 font-serif text-2xs text-foreground/70">
                Now always prepared:{" "}
                {[
                  ...(options.spells.dropped ?? []).map((spell) => spell.name),
                  ...(options.featureChoices ?? []).flatMap(
                    (entry) => entry.options.find((option) => option.id === picks.featureChoices[entry.feature.id])?.prepares?.map((spell) => spell.name) ?? []
                  ),
                ].join(", ")}
              </p>
            )}
            {lists.length > 1 ? (
              <div className="space-y-3">
                {lists.map((list) => (
                  <Labeled key={list} label={`${sentence(list)} List`}>
                    <SpellOptions
                      label={`${sentence(list)} List`}
                      from={toPrepare.filter((spell) => (spell.list ?? options.classId) === list)}
                      picked={picks.spells}
                      most={toPick.count}
                      onPick={(ids) => set({ spells: ids })}
                    />
                  </Labeled>
                ))}
              </div>
            ) : (
              <SpellOptions label="Prepared Spells" from={toPrepare} picked={picks.spells} most={toPick.count} onPick={(ids) => set({ spells: ids })} />
            )}
          </Section>
        )}

        {options.weaponMasteries && (
          <Section index={place++} title="Weapon Mastery" count={`${picks.weaponMasteries.length} of ${options.weaponMasteries.count}`}>
            <Options label="Weapon Mastery" from={options.weaponMasteries.from} picked={picks.weaponMasteries} most={options.weaponMasteries.count} onPick={(ids) => set({ weaponMasteries: ids })} />
          </Section>
        )}
      </div>

      <footer className="mt-4 border-t border-foreground/20 pt-3">
        <Presence show={Boolean(stopped) || left.length > 0} motion="fade" initial={false} asChild>
          <p className={cn("mb-2 font-serif text-2xs", stopped ? "text-roll-failure" : "text-foreground/70")} role={stopped ? "alert" : undefined}>
            {stopped ?? `Still to choose: ${left.join(", ")}.`}
          </p>
        </Presence>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex gap-2">
            <Pill disabled={sending} onClick={onClose}>
              Later
            </Pill>
            <Pill disabled={sending} onClick={() => set(fromChoices(options, rules.auto(selectedClass)))}>
              Choose For Me
            </Pill>
          </span>
          <Pill loading={sending} loadingLabel="Taking…" variant="primary" disabled={sending || left.length > 0} onClick={() => void take()}>
            Take Level {options.level}
          </Pill>
        </div>
      </footer>
    </section>
  )
}
