"use client"

// The rules choices of a new hero: scores, skills, what their species and background ask, feature choices, spells and
// starting gear. It opens filled in with choices that need no player, and the player changes what they care about.
// The engine says what is asked and checks what is chosen. Both hosts use it.

import type { AbilityScoreMethod, CreationChoices, CreationOptions, CreationPick, EquipmentOffer } from "@d20/gm-core/sheet/create"
import type { FeatOffer, Named, PicksOffer } from "@d20/gm-core/sheet/level-up"
import type { FeaturePick } from "@d20/gm-core/sheet/sheet"
import { Check, Dices, Minus, Plus, Star } from "../pen-icons"
import { useMemo } from "react"
import { ABILITY_NAMES, type AbilityId, toggled, togglePick, unmet, withBookSpells } from "../stage/level-up-view"
import { Presence, Swap } from "../presence"
import { Button, Option } from "../button"
import { Tip } from "../tooltip"
import { cn, entrance, type MotionProps, staggered } from "../utils"
import type { HeroRulesKit } from "./use-hero-rules"

const ABILITIES = ["str", "dex", "con", "int", "wis", "cha"] as const
type FeatPicks = NonNullable<CreationChoices["backgroundFeatPicks"]>
type About = HeroRulesKit["about"]
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const signed = (n: number) => (n >= 0 ? `+${n}` : `−${-n}`)
const modifierOf = (score: number) => Math.floor((score - 10) / 2)
const spelled = (count: number) => ["no", "one", "two", "three", "four", "five", "six"][count] ?? String(count)

// A group of choices that belong together, on its own plate: its name in display type, and a line on what it is.
// `index` is the group's place down the page: the groups rise in one after another.
export function Group({
  title,
  note,
  index,
  className,
  style,
  onAnimationEnd,
  children,
}: MotionProps & {
  title: string
  note?: string
  index?: number
  children: React.ReactNode
}) {
  return (
    <section
      className={entrance("enter-rise", cn("overflow-hidden rounded-xl border border-white/10 bg-black/35", className))}
      style={index === undefined ? style : { ...staggered(index), ...style }}
      onAnimationEnd={onAnimationEnd}
    >
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-b border-white/10 bg-white/[0.03] px-4 py-2.5 sm:px-5">
        <h3 className="font-display text-base font-bold tracking-wide text-accent-300">{title}</h3>
        {note && <p className="font-sans text-xs text-white/55">{note}</p>}
      </header>
      <div className="grid gap-5 p-4 sm:p-5">{children}</div>
    </section>
  )
}

// How many of a choice are made: a tick when all are, and what is left to do when not.
function Tally({ have, of }: { have: number; of: number }) {
  const done = have === of
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 font-sans text-xs tabular-nums",
        done ? "border-roll-success/35 bg-roll-success/10 text-roll-success" : "border-accent-300/45 bg-accent-300/12 text-accent-200",
      )}
    >
      {done && <Check aria-hidden="true" className="size-3" />}
      {have} of {of}
    </span>
  )
}

// One thing the rules ask: what it is called, where it comes from, what to do, and how far along it is.
function Ask({
  title,
  from,
  note,
  have,
  of,
  className,
  style,
  onAnimationEnd,
  children,
}: MotionProps & {
  title: string
  from?: string
  note?: string
  have?: number
  of?: number
  children: React.ReactNode
}) {
  return (
    <div className={className} style={style} onAnimationEnd={onAnimationEnd}>
      <div className="mb-2 flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <h4 className="font-sans text-sm font-semibold text-white">{title}</h4>
        {from && <span className="rounded bg-white/8 px-1.5 py-0.5 font-mono text-4xs uppercase tracking-label text-primary-200">{from}</span>}
        {of !== undefined && (
          <span className="ml-auto">
            <Tally have={have ?? 0} of={of} />
          </span>
        )}
        {note && <p className="basis-full font-sans text-xs leading-snug text-white/60">{note}</p>}
      </div>
      {children}
    </div>
  )
}

// A row of options to pick `most` of. With `most` 1 it is a radio group, and a pick there cannot be taken back, only
// changed. `fixed` are had already and shown lit. `taken` are had from another choice and cannot be picked here.
// `tag` is a short mark on the option (a skill's ability) and `note` a line of the rules shown over it.
function Picks({
  label,
  from,
  picked,
  most,
  fixed,
  taken,
  tag,
  note,
  onPick,
}: {
  label: string
  from: readonly Named[]
  picked: readonly string[]
  most: number
  fixed?: readonly Named[]
  taken?: ReadonlySet<string>
  tag?: (id: string) => string | undefined
  note?: (id: string) => string | undefined
  onPick: (ids: string[]) => void
}) {
  const one = most === 1
  const face = (option: Named) => (
    <>
      {option.name}
      {tag?.(option.id) && <span className="ml-1.5 font-mono text-4xs uppercase tracking-label opacity-60">{tag(option.id)}</span>}
    </>
  )
  const options = (
    <>
      {fixed?.map((option) => (
        <Tip key={`fixed-${option.id}`} label={note?.(option.id)}>
          <Option active disabled className="opacity-70">
            {face(option)}
          </Option>
        </Tip>
      ))}
      {from.map((option) => {
        const on = picked.includes(option.id)
        const elsewhere = !on && taken?.has(option.id)
        return (
          <Tip key={option.id} label={elsewhere ? "Already Trained" : note?.(option.id)}>
            <Option
              {...(one ? { role: "radio", "aria-checked": on } : { "aria-pressed": on })}
              active={on}
              disabled={elsewhere}
              className={cn(elsewhere && "opacity-40")}
              onClick={() => onPick(one ? [option.id] : toggled(picked, option.id, most))}
            >
              {face(option)}
            </Option>
          </Tip>
        )
      })}
    </>
  )
  if (one)
    return (
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
        {options}
      </div>
    )
  return (
    <fieldset className="m-0 flex min-w-0 flex-wrap gap-2 border-0 p-0">
      <legend className="sr-only">{label}</legend>
      {options}
    </fieldset>
  )
}

const card = (on: boolean) =>
  cn(
    "flex items-start gap-2.5 rounded-lg border-2 px-3 py-2.5 text-left transition-[border-color,background-color,scale] duration-150 ease-snap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400/70 active:scale-[.99]",
    on ? "border-primary-400 bg-primary-600/35" : "border-action-200/15 bg-action-950/60 hover:border-action-200/35 hover:bg-action-950/90",
  )

// A few options told apart by what they do, each on a card with a line of the rules. One is chosen.
function Cards({ label, from, picked, onPick }: { label: string; from: readonly (Named & { mark?: string; detail?: string })[]; picked?: string; onPick: (id: string) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-2 sm:grid-cols-2">
      {from.map((option) => {
        const on = option.id === picked
        return (
          <Button variant="plain" type="button" key={option.id} role="radio" aria-checked={on} onClick={() => onPick(option.id)} className={card(on)}>
            <span
              aria-hidden="true"
              className={cn(
                "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border font-mono text-4xs",
                on ? "border-primary-300 bg-primary-400 text-white" : "border-white/25 text-white/60",
              )}
            >
              {on ? <Check className="size-3" /> : option.mark}
            </span>
            <span className="grid gap-0.5">
              <span className="font-sans text-sm font-medium text-white">{option.name}</span>
              {option.detail && <span className="font-sans text-xs leading-snug text-white/65">{option.detail}</span>}
            </span>
          </Button>
        )
      })}
    </div>
  )
}

function Sub({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("mt-3", className)}>
      <div className="mb-1.5 font-mono text-4xs uppercase tracking-label text-white/55">{label}</div>
      {children}
    </div>
  )
}

// What a feat asks beyond taking it: Magic Initiate's list, ability, cantrips and spell, or Skilled's skills.
function FeatChoices({ feat, picks, kit, taken, onChange }: { feat: FeatOffer; picks: FeatPicks; kit: HeroRulesKit; taken?: ReadonlySet<string>; onChange: (picks: FeatPicks) => void }) {
  const spells = feat.spellPicks
  const list = spells ? (spells.spellLists.length === 1 ? spells.spellLists[0] : picks.spellList) : undefined
  return (
    <>
      {spells && spells.spellLists.length > 1 && (
        <Sub label="Spell List">
          <Picks
            label="Spell List"
            from={spells.spellLists.map((id) => ({ id, name: sentence(id) }))}
            picked={picks.spellList ? [picks.spellList] : []}
            most={1}
            onPick={([id]) =>
              onChange({
                ...picks,
                spellList: id as FeatPicks["spellList"],
                cantrips: [],
                spell: undefined,
              })
            }
          />
        </Sub>
      )}
      {spells && (
        <Sub label="Spellcasting Ability">
          <Picks
            label="Spellcasting Ability"
            from={spells.spellAbility.map((id) => ({
              id,
              name: ABILITY_NAMES[id as AbilityId],
            }))}
            picked={picks.spellAbility ? [picks.spellAbility] : []}
            most={1}
            onPick={([id]) => onChange({ ...picks, spellAbility: id as AbilityId })}
          />
        </Sub>
      )}
      <Presence show={Boolean(spells && list)} initial={false}>
        {spells && list && (
          <>
            <Sub label={`Cantrips · ${picks.cantrips?.length ?? 0} of ${spells.cantrips}`}>
              <Picks
                label="Cantrips"
                from={kit.listSpells(list, 0)}
                picked={picks.cantrips ?? []}
                most={spells.cantrips}
                note={kit.about.spell}
                onPick={(ids) => onChange({ ...picks, cantrips: ids })}
              />
            </Sub>
            <Sub label={`Level ${spells.spellLevel} Spell`}>
              <Picks
                label="Spell"
                from={kit.listSpells(list, spells.spellLevel)}
                picked={picks.spell ? [picks.spell] : []}
                most={1}
                note={kit.about.spell}
                onPick={([id]) => onChange({ ...picks, spell: id })}
              />
            </Sub>
          </>
        )}
      </Presence>
      {feat.skillPicks && (
        <Sub label={`Skills · ${picks.skills?.length ?? 0} of ${feat.skillPicks.count}`}>
          <Picks
            label="Skills"
            from={feat.skillPicks.from}
            picked={picks.skills ?? []}
            most={feat.skillPicks.count}
            taken={taken}
            tag={(id) => kit.about.skill(id)?.ability}
            note={(id) => kit.about.skill(id)?.text}
            onPick={(ids) => onChange({ ...picks, skills: ids as FeatPicks["skills"] })}
          />
        </Sub>
      )}
    </>
  )
}

// A feature's picks of several from its list. An option whose prerequisite is not met shows it and cannot be picked.
// One that works with a cantrip or gives a feat is picked once for each cantrip or feat taken under it.
function FeaturePicks({ offer, picked, known, about, onPick }: { offer: PicksOffer; picked: readonly FeaturePick[]; known: readonly string[]; about: About; onPick: (picks: FeaturePick[]) => void }) {
  const rows = offer.options.map((option) => {
    const on = picked.some((pick) => pick.option === option.id)
    return { option, on, blocked: on ? undefined : unmet(option, picked, 1, known) }
  })
  const open = rows.filter((row) => !row.blocked)
  const locked = rows.filter((row) => row.blocked)
  return (
    <>
      <fieldset className="m-0 flex min-w-0 flex-wrap gap-2 border-0 p-0">
        <legend className="sr-only">{offer.feature.name}</legend>
        {open.map(({ option, on }) => {
          const nested = !!(option.cantrips || option.feats)
          return (
            <Tip key={option.id} label={about.option(offer.feature.id, option.id)}>
              <Option
                aria-pressed={on}
                active={on}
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
              </Option>
            </Tip>
          )
        })}
      </fieldset>
      {/* What the hero cannot take yet, set apart and quiet, each with what it waits on. */}
      {locked.length > 0 && (
        <Sub label="Locked">
          <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 font-sans text-xs text-white/45">
            {locked.map(({ option, blocked }) => (
              <li key={option.id}>
                <span className="text-white/65">{option.name}</span> · {blocked}
              </li>
            ))}
          </ul>
        </Sub>
      )}
      {offer.options
        .filter((option) => (option.cantrips || option.feats) && picked.some((pick) => pick.option === option.id))
        .map((option) => {
          const under = (option.cantrips ?? []).filter((cantrip) => known.includes(cantrip.id)).concat(option.feats ?? [])
          const others = picked.filter((pick) => pick.option !== option.id)
          return (
            <Sub key={option.id} label={option.name} className="enter-rise">
              <Picks
                label={option.name}
                from={under}
                picked={picked.filter((pick) => pick.option === option.id).map((pick) => pick.cantrip ?? pick.feat ?? "")}
                most={option.repeatable ? under.length : 1}
                onPick={(ids) =>
                  onPick([...others, ...ids.slice(0, Math.max(0, offer.count - others.length)).map((id) => (option.cantrips ? { option: option.id, cantrip: id } : { option: option.id, feat: id }))])
                }
              />
            </Sub>
          )
        })}
      {picked.map((pick) => {
        const option = offer.options.find((entry) => entry.id === pick.option)
        const book = option?.book
        if (!option || !book) return null
        const chosen = pick.spells ?? []
        return [
          { level: 0, label: "Cantrips", most: book.cantrips },
          { level: 1, label: "Rituals", most: book.rituals },
        ].map((row) => {
          const from = book.from.filter((spell) => spell.level === row.level && !(row.level === 0 && known.includes(spell.id) && !chosen.includes(spell.id)))
          const mine = chosen.filter((id) => from.some((spell) => spell.id === id))
          return (
            <Sub key={`${option.id}-${row.level}`} label={`${option.name} ${row.label} · ${mine.length} of ${row.most}`} className="enter-rise">
              <Picks
                label={`${option.name} ${row.label}`}
                from={from}
                picked={mine}
                most={row.most}
                note={about.spell}
                onPick={(ids) => onPick(withBookSpells(picked, option.id, [...chosen.filter((id) => !from.some((spell) => spell.id === id)), ...ids.slice(0, row.most)]))}
              />
            </Sub>
          )
        })
      })}
    </>
  )
}

// One side's starting equipment: the lettered options, and the items a line leaves to the player.
function Gear({
  label,
  offers,
  option,
  picks,
  about,
  onChange,
}: {
  label: string
  offers: EquipmentOffer[]
  option: string
  picks: Record<string, string>
  about: About
  onChange: (option: string, picks: Record<string, string>) => void
}) {
  const chosen = offers.find((offer) => offer.option === option)
  return (
    <Ask title={label} note={offers.length > 1 ? "Choose one pack." : chosen?.summary}>
      {offers.length === 1 ? (
        <p className="m-0 rounded-lg border border-white/10 bg-black/30 px-3 py-2.5 font-sans text-sm text-white/85">
          {[...offers[0].gear, ...(offers[0].picks ?? []).map((pick) => pick.name)].join(", ")}
        </p>
      ) : (
        <Cards
          label={label}
          from={offers.map((offer) => ({
            id: offer.option,
            name: [...offer.gear, ...(offer.picks ?? []).map((pick) => pick.name)].join(", "),
            detail: offer.summary,
            mark: offer.option.toUpperCase(),
          }))}
          picked={option}
          onPick={(id) => onChange(id, {})}
        />
      )}
      {chosen?.picks?.map((pick) => {
        const pickedId = picks[pick.id]
        const pickedSummary = pickedId ? (pick.from.find((item) => item.id === pickedId)?.summary ?? about.equipment(pickedId)) : undefined
        return (
          <Sub key={pick.id} label={pick.name} className="enter-rise">
            <Picks
              label={pick.name}
              from={pick.from}
              picked={pickedId ? [pickedId] : []}
              most={1}
              note={(id) => pick.from.find((item) => item.id === id)?.summary ?? about.equipment(id)}
              onPick={([id]) => onChange(option, { ...picks, [pick.id]: id })}
            />
            {pickedSummary && <p className="mt-1.5 font-sans text-xs leading-snug text-white/60">{pickedSummary}</p>}
          </Sub>
        )
      })}
    </Ask>
  )
}

/** The rules choices for one class, species and background. `choices` starts as the kit's `auto(pick)`. */
export function HeroRules({ kit, pick, choices, onChange }: { kit: HeroRulesKit; pick: CreationPick; choices: CreationChoices; onChange: (choices: CreationChoices) => void }) {
  const options: CreationOptions = useMemo(() => kit.options(pick), [kit, pick])
  const about = kit.about
  const primary = useMemo(() => about.primary(pick.class), [about, pick.class])
  const set = (changed: Partial<CreationChoices>) => onChange({ ...choices, ...changed })
  const scores = options.abilityScores
  const method: AbilityScoreMethod = choices.scoreMethod ?? "standard-array"
  const pool = method === "rolled" && choices.rolledScores?.length === 6 ? choices.rolledScores : scores.standardArray
  const ladder = [...new Set(pool)].sort((a, b) => a - b)
  const spentPoints = method === "point-buy" ? (kit.pointBuyCost(choices.abilityScores) ?? 0) : 0
  const pointsLeft = scores.pointBuy.budget - spentPoints

  const switchMethod = (next: AbilityScoreMethod) => {
    if (next === method) return
    if (next === "standard-array") {
      set({ scoreMethod: "standard-array", rolledScores: undefined, abilityScores: { ...scores.suggested } })
      return
    }
    if (next === "point-buy") {
      const currentCost = kit.pointBuyCost(choices.abilityScores)
      const keep = currentCost !== undefined && currentCost <= scores.pointBuy.budget
      set({ scoreMethod: "point-buy", rolledScores: undefined, abilityScores: keep ? { ...choices.abilityScores } : { ...scores.suggested } })
      return
    }
    const rolled = kit.rollAbilityArray()
    set({ scoreMethod: "rolled", rolledScores: rolled, abilityScores: kit.assignAbilityArray(rolled, pick.class) })
  }

  const rerollScores = () => {
    const rolled = kit.rollAbilityArray()
    set({ scoreMethod: "rolled", rolledScores: rolled, abilityScores: kit.assignAbilityArray(rolled, pick.class) })
  }

  // A score taken from another ability changes places with it, so the array (or rolled set) stays placed once each.
  const place = (ability: AbilityId, value: number | undefined) => {
    if (value === undefined) return
    const other = ABILITIES.find((each) => each !== ability && choices.abilityScores[each] === value)
    if (!other) return
    set({
      abilityScores: {
        ...choices.abilityScores,
        [other]: choices.abilityScores[ability],
        [ability]: value,
      },
    })
  }
  const adjustPointBuy = (ability: AbilityId, delta: 1 | -1) => {
    const current = choices.abilityScores[ability]
    const next = current + delta
    if (next < scores.pointBuy.min || next > scores.pointBuy.max) return
    const deltaCost = (scores.pointBuy.costs[next] ?? 0) - (scores.pointBuy.costs[current] ?? 0)
    if (deltaCost > pointsLeft) return
    set({ abilityScores: { ...choices.abilityScores, [ability]: next } })
  }
  // The next distinct score up or down the pool from the one an ability holds.
  const beside = (ability: AbilityId, by: 1 | -1) => ladder[ladder.indexOf(choices.abilityScores[ability]) + by]
  const canStep = (ability: AbilityId, by: 1 | -1): boolean => {
    if (method === "point-buy") {
      const current = choices.abilityScores[ability]
      const next = current + by
      if (next < scores.pointBuy.min || next > scores.pointBuy.max) return false
      const deltaCost = (scores.pointBuy.costs[next] ?? 0) - (scores.pointBuy.costs[current] ?? 0)
      return deltaCost <= pointsLeft
    }
    return beside(ability, by) !== undefined
  }
  const stepAbility = (ability: AbilityId, by: 1 | -1) => {
    if (method === "point-buy") adjustPointBuy(ability, by)
    else place(ability, beside(ability, by))
  }
  const scoreNote =
    method === "point-buy"
      ? `Spend up to ${scores.pointBuy.budget} points across scores ${scores.pointBuy.min}–${scores.pointBuy.max} before background bonuses.`
      : method === "rolled"
        ? "Rolled 4d6 drop lowest six times. Raising one trades places with the ability that held that roll."
        : "Each score is placed once. Raising one trades places with the ability that held it."
  // The background's increase: the most its rule gives in all, and the most to one ability.
  const increaseInAll = Math.max(...scores.increase.choices.map((choice) => choice.reduce((sum, amount) => sum + amount, 0)))
  const increased = Object.values(choices.abilityIncrease).reduce((sum: number, amount) => sum + (amount ?? 0), 0)
  // Setting one ability's increase keeps the others inside the rule: a second +2 drops to +1, and what no longer fits is dropped.
  const raise = (ability: AbilityId, amount: number) => {
    const now = choices.abilityIncrease
    const next: Partial<Record<AbilityId, number>> = now[ability] === amount ? {} : { [ability]: amount }
    let left = increaseInAll - (next[ability] ?? 0)
    for (const other of scores.increase.from) {
      const had = now[other] ?? 0
      if (other === ability || !had || left <= 0) continue
      const keep = Math.min(had, left, amount === 2 && next[ability] ? 1 : 2)
      next[other] = keep
      left -= keep
    }
    set({ abilityIncrease: next as CreationChoices["abilityIncrease"] })
  }

  // Every skill the hero has so far. Expertise chooses among them, and a skill had from one choice is not offered by another.
  const held = [
    ...options.skills.background.map((skill) => skill.id),
    ...choices.classSkills,
    ...(choices.speciesSkills ?? []),
    ...(choices.speciesFeatPicks?.skills ?? []),
    ...(choices.backgroundFeatPicks?.skills ?? []),
  ]
  const proficient = new Set<string>(held)
  const heldBeside = (mine: readonly string[]) => new Set<string>(held.filter((id) => !mine.includes(id)))
  const skillTag = (id: string) => about.skill(id)?.ability
  const skillNote = (id: string) => about.skill(id)?.text
  // Species skills are sent in trait order: each trait's own slice of the list.
  const speciesSkillsOf = (index: number) => {
    const start = (options.speciesSkills ?? []).slice(0, index).reduce((sum, entry) => sum + entry.count, 0)
    return (choices.speciesSkills ?? []).slice(start, start + (options.speciesSkills?.[index].count ?? 0))
  }
  const setSpeciesSkills = (index: number, ids: string[]) => {
    const all = (options.speciesSkills ?? []).flatMap((_, each) => (each === index ? ids : speciesSkillsOf(each)))
    set({ speciesSkills: all as CreationChoices["speciesSkills"] })
  }

  // Cantrips an option adds (a Thaumaturge's) are chosen with the class's own.
  const extra = (options.featureChoices ?? []).flatMap((entry) => {
    const option = entry.options.find((each) => each.id === choices.featureChoices?.[entry.feature.id])
    return option?.cantrips ? [option.cantrips] : []
  })
  const cantripCount = (options.cantrips?.count ?? 0) + extra.reduce((sum, each) => sum + each.count, 0)
  const cantripFrom = [...new Map([...(options.cantrips?.from ?? []), ...extra.flatMap((each) => each.from)].map((spell) => [spell.id, spell])).values()]
  // A Wizard prepares from the spellbook.
  const preparable = options.spellbook ? (options.spells?.from ?? []).filter((spell) => choices.spellbook?.includes(spell.id)) : (options.spells?.from ?? [])
  const speciesFeat = options.speciesFeat?.feats.find((feat) => feat.id === choices.speciesFeat)
  const backgroundFeatAsks = Boolean(options.backgroundFeat.spellPicks || options.backgroundFeat.skillPicks)
  const languages = [...options.languages.standardFrom, ...(options.languages.rareFrom ?? [])]
  const speciesTrait = `${options.species.name} Trait`
  const classFeature = `${options.class.name} Feature`
  const named = (list: readonly Named[]) => list.map((each) => each.name).join(" and ")
  // Each group's place down the page, counted as they are drawn.
  let nth = 0

  return (
    // Another class, species or background brings a new set of choices in the place of the old.
    <Swap id={`${pick.class}:${pick.species}:${pick.background}`} asChild>
      <div className="grid gap-4">
        <Group index={nth++} title="Ability Scores" note={scoreNote}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div role="radiogroup" aria-label="Ability score method" className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "standard-array", label: "Standard Array" },
                  { id: "point-buy", label: "Point Buy (27)" },
                  { id: "rolled", label: "Roll 4d6" },
                ] as const
              ).map((entry) => (
                <Tip key={entry.id} label={scores.methodSummaries[entry.id]}>
                  <Option
                    size="xs"
                    role="radio"
                    aria-checked={method === entry.id}
                    active={method === entry.id}
                    onClick={() => switchMethod(entry.id)}
                  >
                    {entry.label}
                  </Option>
                </Tip>
              ))}
            </div>
            {method === "point-buy" && (
              <div className="flex items-center gap-2">
                <Tally have={spentPoints} of={scores.pointBuy.budget} />
                <span className="font-sans text-xs text-white/60 tabular-nums">{pointsLeft} pts left</span>
              </div>
            )}
            {method === "rolled" && (
              <div className="flex flex-wrap items-center gap-2">
                {choices.rolledScores && (
                  <span className="font-mono text-4xs uppercase tracking-label text-white/60 tabular-nums">
                    Rolls: {[...choices.rolledScores].sort((a, b) => b - a).join(", ")}
                  </span>
                )}
                <Button variant="outline" size="xs" type="button" className="gap-1.5" onClick={rerollScores}>
                  <Dices aria-hidden="true" className="size-3.5 text-accent-300" />
                  <span>Roll Again</span>
                </Button>
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-6">
            {ABILITIES.map((ability) => {
              const name = ABILITY_NAMES[ability]
              const base = choices.abilityScores[ability]
              const added = choices.abilityIncrease[ability] ?? 0
              const total = base + added
              const key = primary.includes(ability)
              const canLower = canStep(ability, -1)
              const canRaise = canStep(ability, 1)
              const raiseCost = method === "point-buy" && base < scores.pointBuy.max ? (scores.pointBuy.costs[base + 1] ?? 0) - (scores.pointBuy.costs[base] ?? 0) : undefined
              return (
                <div
                  key={ability}
                  className={cn("grid content-start justify-items-center gap-1.5 rounded-lg border px-1.5 py-3", key ? "border-accent-300/40 bg-accent-300/[0.07]" : "border-white/10 bg-black/30")}
                >
                  <span className="flex items-center gap-1 font-mono text-4xs uppercase tracking-label text-white/75">
                    {key && <Star aria-hidden="true" className="size-3 fill-accent-300 text-accent-300" />}
                    {name}
                    {key && <span className="sr-only">, a key ability</span>}
                  </span>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="icon"
                      type="button"
                      className="size-6 rounded-full border"
                      aria-label={`Lower ${name}`}
                      disabled={!canLower}
                      onClick={() => stepAbility(ability, -1)}
                    >
                      <Minus aria-hidden="true" className="size-3.5" />
                    </Button>
                    <span className="min-w-10 text-center font-display text-3xl leading-none font-bold text-accent-300 tabular-nums">
                      <span className="sr-only">{name} </span>
                      {total}
                    </span>
                    <Tip label={raiseCost !== undefined ? `Costs ${raiseCost} ${raiseCost === 1 ? "point" : "points"}` : undefined}>
                      <Button
                        variant="outline"
                        size="icon"
                        type="button"
                        className="size-6 rounded-full border"
                        aria-label={`Raise ${name}`}
                        disabled={!canRaise}
                        onClick={() => stepAbility(ability, 1)}
                      >
                        <Plus aria-hidden="true" className="size-3.5" />
                      </Button>
                    </Tip>
                  </div>
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-sans text-xs font-medium tabular-nums text-white/90">
                    <span className="sr-only">Modifier </span>
                    {signed(modifierOf(total))}
                  </span>
                  {method === "point-buy" && (
                    <span className="font-mono text-4xs text-white/45 tabular-nums">
                      Base {base} · {scores.pointBuy.costs[base] ?? 0} pt
                    </span>
                  )}
                  {scores.increase.from.includes(ability) && (
                    <fieldset className="m-0 mt-1 flex min-w-0 gap-1 border-0 p-0">
                      <legend className="sr-only">{name} Bonus</legend>
                      {[1, 2].map((amount) => (
                        <Option key={amount} size="xs" active={added === amount} aria-pressed={added === amount} className="px-2 tabular-nums" onClick={() => raise(ability, amount)}>
                          +{amount}
                        </Option>
                      ))}
                    </fieldset>
                  )}
                </div>
              )
            })}
          </div>
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
            <div className="grid max-w-[62ch] gap-1 font-sans text-xs leading-snug text-white/60">
              <p>
                <span className="font-medium text-white/85">{options.background.name} Bonus.</span> Add +2 to one of {scores.increase.from.map((ability) => ABILITY_NAMES[ability]).join(", ")} and +1
                to another, or +1 to all three.
              </p>
              <p>
                The small number is the modifier, added to every roll with that ability.
                {primary.length > 0 && (
                  <>
                    {" "}
                    <Star aria-hidden="true" className="inline size-3 -translate-y-px fill-accent-300 text-accent-300" /> marks what a {options.class.name} leans on most.
                  </>
                )}
              </p>
            </div>
            <Tally have={increased} of={increaseInAll} />
          </div>
        </Group>

        <Group index={nth++} title="Skills" note="A trained skill adds your Proficiency Bonus to its checks.">
          <Ask
            title={`${options.class.name} Skills`}
            note={`Choose ${spelled(options.skills.count)}. ${named(options.skills.background)} come with the ${options.background.name} background.`}
            have={choices.classSkills.length}
            of={options.skills.count}
          >
            <Picks
              label="Skills"
              fixed={options.skills.background}
              from={options.skills.from}
              picked={choices.classSkills}
              most={options.skills.count}
              taken={heldBeside(choices.classSkills)}
              tag={skillTag}
              note={skillNote}
              onPick={(ids) => set({ classSkills: ids as CreationChoices["classSkills"] })}
            />
          </Ask>
          {options.speciesSkills?.map((entry, index) => (
            <Ask key={entry.trait.id} title={entry.trait.name} from={speciesTrait} note={about.trait(pick.species, entry.trait.name)} have={speciesSkillsOf(index).length} of={entry.count}>
              <Picks
                label={entry.trait.name}
                from={entry.from}
                picked={speciesSkillsOf(index)}
                most={entry.count}
                taken={heldBeside(speciesSkillsOf(index))}
                tag={skillTag}
                note={skillNote}
                onPick={(ids) => setSpeciesSkills(index, ids)}
              />
            </Ask>
          ))}
          {options.expertise?.map((entry) => (
            <Ask key={entry.feature.id} title="Expertise" from={classFeature} note="Double your Proficiency Bonus in skills you are trained in." have={choices.expertise?.length ?? 0} of={entry.count}>
              <Picks
                label="Expertise"
                from={entry.from.filter((skill) => proficient.has(skill.id))}
                picked={choices.expertise ?? []}
                most={entry.count}
                tag={skillTag}
                note={skillNote}
                onPick={(ids) => set({ expertise: ids as CreationChoices["expertise"] })}
              />
            </Ask>
          ))}
        </Group>

        <Group index={nth++} title={`${options.species.name} & ${options.background.name}`} note={`${options.species.summary} ${options.background.summary}`}>
            {options.size && (
              <Ask title="Size" from={speciesTrait} note={choices.size ? options.sizeSummaries?.[choices.size] : undefined}>
                <Picks
                  label="Size"
                  from={options.size.map((size) => ({ id: size, name: size }))}
                  picked={choices.size ? [choices.size] : []}
                  most={1}
                  note={(id) => options.sizeSummaries?.[id as keyof typeof options.sizeSummaries]}
                  onPick={([id]) => set({ size: id as CreationChoices["size"] })}
                />
              </Ask>
            )}
            {options.speciesChoices?.map((entry) => {
              const picked = choices.speciesChoices?.[entry.choice]
              const onPick = (id: string) =>
                set({
                  speciesChoices: {
                    ...choices.speciesChoices,
                    [entry.choice]: id,
                  },
                })
              const labelOf = (option: (typeof entry.options)[number]) => {
                const extras = [
                  option.damageType ? sentence(option.damageType) : undefined,
                  option.resistances?.length ? `${option.resistances.map(sentence).join("/")} resist` : undefined,
                  option.cantrips?.length ? option.cantrips.map((spell) => spell.name).join(", ") : undefined,
                ].filter(Boolean)
                return extras.length ? `${option.name} · ${extras.join(" · ")}` : option.name
              }
              return (
                <Ask key={entry.choice} title={entry.trait.name} from={speciesTrait} note={about.trait(pick.species, entry.trait.name)}>
                  {entry.options.length <= 6 && entry.options.some((opt) => opt.summary) ? (
                    <Cards
                      label={entry.trait.name}
                      from={entry.options.map((option) => ({
                        id: option.id,
                        name: labelOf(option),
                        detail: option.summary,
                      }))}
                      picked={picked}
                      onPick={onPick}
                    />
                  ) : (
                    <Picks
                      label={entry.trait.name}
                      from={entry.options.map((option) => ({
                        id: option.id,
                        name: option.name,
                      }))}
                      picked={picked ? [picked] : []}
                      most={1}
                      tag={(id) => entry.options.find((opt) => opt.id === id)?.damageType}
                      note={(id) => entry.options.find((opt) => opt.id === id)?.summary}
                      onPick={([id]) => onPick(id)}
                    />
                  )}
                </Ask>
              )
            })}
            {options.speciesSpellAbility && (
              <Ask title="Spellcasting Ability" from={speciesTrait} note={`The ability your ${options.species.name} spells are cast with.`}>
                <Picks
                  label="Species Spellcasting Ability"
                  from={options.speciesSpellAbility.from.map((id) => ({
                    id,
                    name: ABILITY_NAMES[id],
                  }))}
                  picked={choices.speciesSpellAbility ? [choices.speciesSpellAbility] : []}
                  most={1}
                  onPick={([id]) => set({ speciesSpellAbility: id as AbilityId })}
                />
              </Ask>
            )}
            {options.speciesFeat && (
              <Ask title={options.speciesFeat.trait.name} from={speciesTrait} note="Choose one feat.">
                <Cards
                  label="Feat"
                  from={options.speciesFeat.feats.map((feat) => ({
                    id: feat.id,
                    name: feat.name,
                    detail: about.feat(feat.id),
                  }))}
                  picked={choices.speciesFeat}
                  onPick={(id) => set({ speciesFeat: id, speciesFeatPicks: undefined })}
                />
                <Presence show={Boolean(speciesFeat)} initial={false}>
                  {speciesFeat && (
                    <FeatChoices
                      feat={speciesFeat}
                      picks={choices.speciesFeatPicks ?? {}}
                      kit={kit}
                      taken={heldBeside(choices.speciesFeatPicks?.skills ?? [])}
                      onChange={(picks) => set({ speciesFeatPicks: picks })}
                    />
                  )}
                </Presence>
              </Ask>
            )}
            <Ask title={options.backgroundFeat.name} from={`${options.background.name} Feat`} note={options.backgroundFeat.summary ?? about.feat(options.backgroundFeat.id)}>
              {backgroundFeatAsks ? (
                <FeatChoices
                  feat={options.backgroundFeat}
                  picks={choices.backgroundFeatPicks ?? {}}
                  kit={kit}
                  taken={heldBeside(choices.backgroundFeatPicks?.skills ?? [])}
                  onChange={(picks) => set({ backgroundFeatPicks: picks })}
                />
              ) : null}
            </Ask>
          </Group>

        {(options.featureChoices || options.featurePicks || options.weaponMasteries) && (
          <Group index={nth++} title={`${options.class.name} Features`} note={`What a level 1 ${options.class.name} chooses.`}>
            {options.featureChoices?.map((entry) => {
              const picked = choices.featureChoices?.[entry.feature.id]
              const onPick = (id: string) =>
                set({
                  featureChoices: {
                    ...choices.featureChoices,
                    [entry.feature.id]: id,
                  },
                })
              return (
                <Ask key={entry.feature.id} title={entry.feature.name} note={about.feature(entry.feature.id)}>
                  {entry.options.length <= 6 ? (
                    <Cards
                      label={entry.feature.name}
                      from={entry.options.map((option) => ({
                        ...option,
                        detail: about.option(entry.feature.id, option.id),
                      }))}
                      picked={picked}
                      onPick={onPick}
                    />
                  ) : (
                    <Picks label={entry.feature.name} from={entry.options} picked={picked ? [picked] : []} most={1} note={(id) => about.option(entry.feature.id, id)} onPick={([id]) => onPick(id)} />
                  )}
                </Ask>
              )
            })}
            {options.featurePicks?.map((offer) => {
              const picked = choices.featurePicks?.[offer.feature.id] ?? []
              return (
                <Ask key={offer.feature.id} title={offer.feature.name} note={about.feature(offer.feature.id)} have={picked.length} of={offer.count}>
                  <FeaturePicks
                    offer={offer}
                    picked={picked}
                    known={choices.cantrips ?? []}
                    about={about}
                    onPick={(ids) =>
                      set({
                        featurePicks: {
                          ...choices.featurePicks,
                          [offer.feature.id]: ids,
                        },
                      })
                    }
                  />
                </Ask>
              )
            })}
            {options.weaponMasteries && (
              <Ask title="Weapon Mastery" note="A weapon you master gains its mastery property in your hands." have={choices.weaponMasteries?.length ?? 0} of={options.weaponMasteries.count}>
                <Picks
                  label="Weapon Mastery"
                  from={options.weaponMasteries.from}
                  picked={choices.weaponMasteries ?? []}
                  most={options.weaponMasteries.count}
                  note={about.weapon}
                  onPick={(ids) => set({ weaponMasteries: ids })}
                />
              </Ask>
            )}
          </Group>
        )}

        {(cantripCount > 0 || options.spellbook || options.spells) && (
          <Group index={nth++} title="Spells" note="Cantrips are cast at will. Prepared spells spend spell slots.">
            <Presence show={cantripCount > 0} asChild>
              <Ask title="Cantrips" have={choices.cantrips?.length ?? 0} of={cantripCount}>
                <Picks label="Cantrips" from={cantripFrom} picked={choices.cantrips ?? []} most={cantripCount} note={about.spell} onPick={(ids) => set({ cantrips: ids })} />
              </Ask>
            </Presence>
            {options.spellbook && (
              <Ask title="Spellbook" note="The spells written in your book. You prepare from these." have={choices.spellbook?.length ?? 0} of={options.spellbook.count}>
                <Picks
                  label="Spellbook"
                  from={options.spellbook.from}
                  picked={choices.spellbook ?? []}
                  most={options.spellbook.count}
                  note={about.spell}
                  onPick={(ids) =>
                    set({
                      spellbook: ids,
                      spells: (choices.spells ?? []).filter((id) => ids.includes(id)),
                    })
                  }
                />
              </Ask>
            )}
            {options.spells && (
              <Ask title="Prepared Spells" note="Ready to cast today. You can change them after a Long Rest." have={choices.spells?.length ?? 0} of={options.spells.count}>
                <Picks label="Prepared Spells" from={preparable} picked={choices.spells ?? []} most={options.spells.count} note={about.spell} onPick={(ids) => set({ spells: ids })} />
              </Ask>
            )}
          </Group>
        )}

        <Group index={nth++} title="Gear & Languages" note="What you carry and speak as the adventure begins.">
          <Gear
            label={`${options.class.name} Gear`}
            offers={options.equipment.class}
            option={choices.equipment.class}
            picks={choices.equipment.classPicks ?? {}}
            about={about}
            onChange={(option, picks) =>
              set({
                equipment: {
                  ...choices.equipment,
                  class: option,
                  classPicks: picks,
                },
              })
            }
          />
          <Gear
            label={`${options.background.name} Gear`}
            offers={options.equipment.background}
            option={choices.equipment.background}
            picks={choices.equipment.backgroundPicks ?? {}}
            about={about}
            onChange={(option, picks) =>
              set({
                equipment: {
                  ...choices.equipment,
                  background: option,
                  backgroundPicks: picks,
                },
              })
            }
          />
          <Ask title="Languages" note={`You speak ${named(options.languages.known)}. Choose ${spelled(options.languages.count)} more.`} have={choices.languages.length} of={options.languages.count}>
            <Picks
              label="Languages"
              fixed={options.languages.known}
              from={languages}
              picked={choices.languages}
              most={options.languages.count}
              note={(id) => languages.find((lang) => lang.id === id)?.summary ?? options.languages.known.find((lang) => lang.id === id)?.summary ?? about.language(id)}
              onPick={(ids) => set({ languages: ids })}
            />
          </Ask>
        </Group>
      </div>
    </Swap>
  )
}
