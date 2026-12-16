import { Heading } from "@d20/ui/typography/heading"
import type { HeroConcept } from "@d20/gm-core/character/hero-draft"
import { peopleOf, peoplesFor } from "@d20/gm-core/character/peoples"
import type { CreationChoices, CreationPick } from "@d20/gm-core/sheet/create"
import { ArrowLeft, Check, Dices, Play, X } from "@d20/ui/pen-icons"
import { type ReactNode, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import { useSheetView } from "@d20/ui/adventure/use-sheet-view"
import { Group, HeroRules } from "@d20/ui/heroes/hero-rules"
import { HeroDetails, HeroScores } from "@d20/ui/heroes/hero-sheet"
import { HeroVitals } from "@d20/ui/heroes/hero-vitals"
import { useHeroRules } from "@d20/ui/heroes/use-hero-rules"
import { Button, Option } from "@d20/ui/button"
import { Dialog, DialogContent } from "@d20/ui/dialog"
import { Input } from "@d20/ui/input"
import { Label } from "@d20/ui/label"
import { Presence, Swap } from "@d20/ui/presence"
import { siteLabel } from "@d20/ui/site"
import { type Speaking, narratorAvailable, narratorReady, narratorVoice, onNarratorChange, speak, warmNarrator } from "@d20/ui/sound/narrator"
import { CASTABLE_VOICES, type KokoroVoiceId, isKokoroVoice, parseVoiceGender, voiceById, voiceForCharacter, voicePreviewLine } from "@d20/ui/sound/voices"
import { Textarea } from "@d20/ui/textarea"
import { Tip } from "@d20/ui/tooltip"
import { cn } from "@/lib/utils"
import type { Arrival, Hero, HeroDraft } from "../runtime/heroes"
import { HERO_SILHOUETTE } from "@d20/gm-core/host/figures"
import { defaultFigure, type FigureArt, figuresFor } from "./figures"

// The races and classes an adventure allows, by name.
type Options = { races: string[]; archetypes: string[] }
/** What the player says of a new hero beside their rules. */
// `people` is the id of the people of Myr they come from, or empty for none. `voice` is a Kokoro voice id or empty for automatic.
export type HeroIdea = { name: string; gender: string; voice: string; idea: string; hook: string; people: string }
/** A new hero's rules as the player chose them. The host builds the sheet from these and checks it. */
export type HeroMaking = { pick: CreationPick; choices: CreationChoices }
type Edited = HeroDraft & { id?: string; figure: string; painted?: boolean }
// A figure to choose: ringed in the primary colour when chosen.
const figure = (chosen: boolean) =>
  cn(
    "rounded-md border bg-black/30 p-1 transition-[opacity,border-color,box-shadow,scale] duration-150 ease-snap active:scale-[.98]",
    chosen ? "border-primary-400 ring-2 ring-primary-500" : "border-white/10 opacity-70 hover:opacity-100"
  )
// A hero's species with the people they come from: "Valkaran Human".
const kind = (hero: { race: string; people?: string }) => [peopleOf(hero.people, hero.race)?.name, hero.race].filter(Boolean).join(" ")
const pickOne = <T,>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)]
// Pick a different item when more than one exists, so clicking Randomize always rolls something fresh.
const pickAnother = <T,>(items: readonly T[], current?: T): T => {
  if (items.length <= 1 || current === undefined) return pickOne(items)
  const others = items.filter((item) => item !== current)
  return pickOne(others.length ? others : items)
}

// Default mechanical background suggested for each class; the player can pick any of the 14 backgrounds on Step 1.
const CLASS_BACKGROUND: Record<CreationPick["class"], string> = {
  barbarian: "soldier",
  bard: "entertainer",
  cleric: "acolyte",
  druid: "hermit",
  fighter: "soldier",
  monk: "hermit",
  paladin: "noble",
  ranger: "guide",
  rogue: "criminal",
  sorcerer: "wayfarer",
  warlock: "sage",
  wizard: "sage",
}

function backgroundForClass(classId: CreationPick["class"], backgrounds: readonly { id: string }[]): string {
  const preferred = CLASS_BACKGROUND[classId]
  return backgrounds.some((b) => b.id === preferred) ? preferred : (backgrounds[0]?.id ?? preferred)
}

const STEPS = ["pick", "rules", "review"] as const
const RANDOM_GENDERS = ["Male", "Female"] as const
const STEP_LABELS: Record<(typeof STEPS)[number], string> = { pick: "Identity", rules: "Abilities", review: "Story" }
const dialogFooter = "sticky -bottom-7 z-10 -mx-7 -mb-7 flex flex-wrap items-center justify-end gap-3 border-t border-primary-700 bg-primary-900 px-7 py-4"
const inlineWell = "rounded-xl border border-white/10 bg-black/40 p-4 shadow-[inset_0_2px_8px_rgba(0,0,0,0.45)] sm:p-5"

// Making a hero in three steps. The player picks a species and a class and describes who the hero is (with optional
// adventure hooks folded into their background, or Auto Generate via the GM Host's AI). The rules then ask their
// choices, filled in to begin with, on the step the player sees as Abilities. Last, one GM call writes the hero's story to fit those rules, and the player
// reads it on the Story step, changes what they like and picks a figure before saving. Editing a roster hero opens
// on that step, with their sheet read back below.
export function HeroCreator(props: {
  options: Options
  // The adventure the hero is made for, from its party screen.
  adventure?: { id: string; hooks: string[]; hookPrompt?: string }
  editing?: Hero
  // Art painted for the hero being edited, offered beside the stock figures.
  painted?: FigureArt
  // False where the stage does not read a chosen figure yet, as on the website.
  figures?: boolean
  // True renders inline inside a lobby page instead of opening a floating modal dialog.
  inline?: boolean
  // What art the hero gets at the hosted table they join, as its host set it, read on the last step.
  artNote?: string[]
  // The label of the last button, and its short one while it saves: "Join Adventure" and "Joining…".
  saveLabel?: string
  savingLabel?: string
  // False closes the dialog while it stays mounted, so it is seen to go. `onClosed` runs once it has.
  open?: boolean
  onClosed?: () => void
  busy: boolean
  // Auto-generates a starting name and background using the GM Host's AI (leaving race, class, and gender untouched).
  onGenerate?: (input: { race: string; archetype: string; gender?: string; hook?: string; people?: string }) => Promise<HeroConcept | undefined>
  // Builds the hero from the rules choices and writes their story. Nothing is saved yet.
  onDraft: (idea: HeroIdea, making: HeroMaking) => Promise<HeroDraft | undefined>
  // `making` is given for a new hero, whose rules the host builds again and checks.
  onSave: (hero: Edited, making?: HeroMaking) => Promise<boolean>
  onClose: () => void
  // False leaves Back to Heroes out of the inline header, for a page that draws its own.
  back?: boolean
}) {
  const kit = useHeroRules()
  const [idea, setIdea] = useState<HeroIdea>({ name: "", gender: "", voice: "", idea: "", hook: "", people: "" })
  const [pick, setPick] = useState<CreationPick | null>(null)
  const [pickedBackground, setPickedBackground] = useState(false)
  const [choices, setChoices] = useState<CreationChoices | null>(null)
  const [generating, setGenerating] = useState(false)
  const [step, setStep] = useState<(typeof STEPS)[number]>(props.editing ? "review" : "pick")
  const inlineRef = useRef<HTMLElement>(null)
  // A later step comes in from the right and an earlier one from the left.
  const [back, setBack] = useState(false)
  const go = (to: (typeof STEPS)[number]) => {
    setBack(STEPS.indexOf(to) < STEPS.indexOf(step))
    setStep(to)
    if (props.inline) {
      requestAnimationFrame(() => inlineRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }))
    }
  }
  const [hero, setHero] = useState<Edited | null>(props.editing ?? null)

  // What the adventure allows of what the rules can make.
  const menu = useMemo(
    () =>
      kit && {
        species: kit.menu.species.filter((entry) => props.options.races.includes(entry.name)),
        classes: kit.menu.classes.filter((entry) => props.options.archetypes.includes(entry.name)),
        backgrounds: kit.menu.backgrounds,
      },
    [kit, props.options]
  )
  useEffect(() => {
    if (!menu || pick || !menu.species.length || !menu.classes.length || !menu.backgrounds.length) return
    const classId = pickOne(menu.classes).id as CreationPick["class"]
    const species = pickOne(menu.species).id
    setPick({
      species,
      class: classId,
      background: backgroundForClass(classId, menu.backgrounds),
    })
    setIdea((current) => ({ ...current, gender: current.gender || pickOne(RANDOM_GENDERS), people: peopleFor(species) }))
  }, [menu, pick])
  // A people of Myr for a species, at random: each species comes from one, and the player can change it.
  const peopleFor = (speciesId: string) => {
    const name = menu?.species.find((s) => s.id === speciesId)?.name
    const peoples = name ? peoplesFor(name) : []
    return peoples.length ? pickOne(peoples).id : ""
  }
  const speciesName = menu && pick ? menu.species.find((s) => s.id === pick.species)?.name : undefined
  const peoples = speciesName ? peoplesFor(speciesName) : []
  const built = useMemo(() => (kit && pick && choices ? kit.build(pick, choices) : undefined), [kit, pick, choices])
  const problems = built && "problems" in built ? built.problems : []
  const view = built && "view" in built ? built.view : undefined
  const sheet = useSheetView(step === "review" ? hero?.sheet : undefined, undefined, undefined)

  const set = <K extends keyof HeroIdea>(key: K, value: HeroIdea[K]) => setIdea((i) => ({ ...i, [key]: value }))
  const repick = (changed: Partial<CreationPick>) => {
    if (!pick || !menu) return
    const nextClass = (changed.class ?? pick.class) as CreationPick["class"]
    if (changed.background !== undefined) setPickedBackground(true)
    setPick({
      ...pick,
      ...changed,
      background:
        changed.background ?? (changed.class && !pickedBackground ? backgroundForClass(nextClass, menu.backgrounds) : pick.background),
    })
    if (changed.species && changed.species !== pick.species) set("people", peopleFor(changed.species))
    setChoices(null)
  }
  const randomize = () => {
    if (!menu || !menu.species.length || !menu.classes.length || !menu.backgrounds.length) return
    const nextClass = pickAnother(menu.classes, menu.classes.find((c) => c.id === pick?.class)).id as CreationPick["class"]
    const species = pickAnother(menu.species, menu.species.find((s) => s.id === pick?.species)).id
    const background = pickAnother(menu.backgrounds, menu.backgrounds.find((b) => b.id === pick?.background)).id
    setPickedBackground(false)
    setPick({
      species,
      class: nextClass,
      background,
    })
    setIdea((current) => ({ ...current, gender: pickOne(RANDOM_GENDERS), people: peopleFor(species) }))
    setChoices(null)
  }
  const autoGenerate = async () => {
    if (!props.onGenerate || !menu || !pick || generating || props.busy) return
    const speciesName = menu.species.find((s) => s.id === pick.species)?.name
    const className = menu.classes.find((c) => c.id === pick.class)?.name
    if (!speciesName || !className) return
    setGenerating(true)
    try {
      const concept = await props.onGenerate({
        race: speciesName,
        archetype: className,
        gender: idea.gender.trim() || undefined,
        people: idea.people || undefined,
      })
      if (!concept) return
      setIdea((current) => ({
        ...current,
        name: concept.name,
        idea: concept.background.slice(0, 1200),
        ...(concept.hook ? { hook: concept.hook.slice(0, 300) } : {}),
      }))
    } finally {
      setGenerating(false)
    }
  }
  const toRules = () => {
    if (!kit || !pick) return
    // The rules start filled in. Coming back to the same picks keeps what the player changed.
    if (!choices) setChoices(kit.auto(pick))
    go("rules")
  }
  const write = async () => {
    if (!pick || !choices) return
    const draft = await props.onDraft(idea, { pick, choices })
    if (!draft) return
    const voice = draft.voice || idea.voice || undefined
    setHero({ ...draft, ...(voice ? { voice } : {}), figure: defaultFigure(draft.race, draft.gender) })
    go("review")
  }
  const arrival = props.adventure && hero?.arrivals?.[props.adventure.id]
  const setArrival = (key: keyof Arrival, value: string) => {
    if (props.adventure && arrival && hero) setHero({ ...hero, arrivals: { ...hero.arrivals, [props.adventure.id]: { ...arrival, [key]: value } } })
  }
  const hooks = props.adventure?.hooks ?? []
  const showHook = Boolean(props.adventure && (hooks.length > 0 || props.adventure.hookPrompt))
  const hookLabel = props.adventure?.hookPrompt ?? "Why They Came"
  const hookPlaceholder = hooks[0] ? `e.g. ${hooks[0]}` : "What brings them to this adventure…"
  // What Save Hero still waits on, said beside it.
  const arrivalLabels: Record<string, string> = { intro: "Arrival", reason: hookLabel, tell: "What Others Notice" }
  const missing = hero
    ? [
        !hero.name.trim() && "Name",
        !hero.appearance.trim() && "Appearance",
        ...(arrival ? Object.entries(arrival).map(([key, value]) => !String(value).trim() && (arrivalLabels[key] ?? key)) : []),
      ].filter((label): label is string => Boolean(label))
    : []
  // The last step is the story the GM wrote, for a new hero. A hero being edited opens on it with their sheet below.
  const title = step === "pick" ? "New Hero" : step === "rules" ? "Abilities" : props.editing ? "Edit Hero" : "Story"
  const stepIndex = STEPS.indexOf(step)
  const saveLabel = props.saveLabel ?? "Save Hero"
  const savingLabel = props.savingLabel ?? "Saving…"

  const autoGenerateButton = props.onGenerate && (
    <Button
      variant="ai"
      size="xs"
      type="button"
      loading={generating}
      loadingLabel="Generating…"
      disabled={!menu || !pick || generating || props.busy}
      onClick={() => void autoGenerate()}
      className="shrink-0 gap-1.5 px-3"
    >
      Auto Generate
    </Button>
  )

  // The last step, the same on the lobby's page and in the dialog: who the hero is, the story the GM wrote and how
  // they come into the adventure, both of which the player may change. A hero being edited has their sheet read back last.
  const story = [
    { key: "appearance", label: "Appearance", wide: true },
    { key: "personality", label: "Personality", wide: false },
    { key: "behavior", label: "Behavior", wide: false },
    { key: "background", label: "Past", wide: false },
    { key: "motivation", label: "Motivation", wide: false },
  ] as const
  // The hero's painted portrait, or a silhouette until the host paints theirs.
  const standIn = hero && ((hero.painted && props.painted?.portrait) || HERO_SILHOUETTE)
  const artNote = props.artNote?.length ? props.artNote : undefined
  const review = hero && (
    <div className="grid gap-4">
      <div className={cn(inlineWell, "grid gap-5", (props.figures !== false || artNote) && "md:grid-cols-[220px_1fr]")}>
        {/* What art the hero gets at a hosted table, beside their name: a gold-ringed stand-in and the host's word on it. */}
        {artNote && (
          <div className="grid grid-cols-[auto_1fr] content-start items-center gap-x-4 gap-y-3 md:grid-cols-1 md:items-start">
            <div className={cn(siteLabel, "col-span-full")}>Player Character Art</div>
            {standIn && (
              <img
                src={standIn}
                alt=""
                className="m-1.5 size-20 rounded-full border-2 border-accent-300 object-cover object-[50%_15%] shadow-[0_0_0_5px_rgb(8_8_11),0_0_0_6px_color-mix(in_oklab,var(--color-accent-300)_45%,transparent),0_0_40px_color-mix(in_oklab,var(--color-accent-300)_16%,transparent)] md:size-24"
              />
            )}
            <ul className="grid gap-1.5 font-sans text-sm text-white/75">
              {artNote.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        )}
        <div hidden={props.figures === false}>
          <div className={cn(siteLabel, "mb-2")}>Figure</div>
          <div className="grid grid-cols-2 gap-2">
            {props.painted && (
              <Button variant="plain" type="button" aria-pressed={Boolean(hero.painted)} aria-label="Painted Figure" onClick={() => setHero({ ...hero, painted: true })} className={figure(Boolean(hero.painted))}>
                <img src={props.painted.front} alt="" className="block h-56 w-full object-contain" />
              </Button>
            )}
            {figuresFor(hero.race).map((f) => (
              <Button
                variant="plain"
                key={f.id}
                type="button"
                aria-pressed={!hero.painted && hero.figure === f.id}
                aria-label={`Figure ${f.id.endsWith("-a") ? 1 : 2}`}
                onClick={() => setHero({ ...hero, figure: f.id, painted: false })}
                className={figure(!hero.painted && hero.figure === f.id)}
              >
                <img src={f.art.front} alt="" className="block h-56 w-full object-contain" />
              </Button>
            ))}
          </div>
        </div>
        <div className="grid content-start gap-4">
          <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
            <Labeled label="Name">
              <Input className="h-11 font-display text-xl text-accent-300" value={hero.name} maxLength={80} onChange={(e) => setHero({ ...hero, name: e.target.value })} />
            </Labeled>
            <Labeled label="Gender">
              <Input className="h-11" value={hero.gender ?? ""} maxLength={40} onChange={(e) => setHero({ ...hero, gender: e.target.value })} />
            </Labeled>
          </div>
          {/* The rules of the hero, read off their sheet. The Abilities step and levels change them, not this screen. */}
          {sheet ? (
            <HeroVitals view={sheet} title={`Level ${sheet.level} ${kind(hero)} ${sheet.className}${sheet.subclassName ? ` · ${sheet.subclassName}` : ""}`} />
          ) : (
            <div className="font-display text-lg font-bold tracking-wide text-white">
              {kind(hero)} {hero.archetype}
            </div>
          )}
          <VoiceChoice
            value={hero.voice ?? ""}
            gender={hero.gender ?? ""}
            heroName={hero.name}
            archetype={hero.archetype}
            race={hero.race}
            disabled={props.busy}
            onChange={(next) => setHero({ ...hero, voice: next || undefined })}
          />
        </div>
      </div>
      <Group title="Story" note={props.editing ? "Who they are. Change anything." : "The GM wrote this from your choices. Change anything."}>
        <div className="grid gap-3.5 md:grid-cols-2">
          {story.map((field) => (
            <div key={field.key} className={field.wide ? "md:col-span-2" : undefined}>
              <Labeled label={field.label}>
                <Textarea className="resize-y leading-relaxed" rows={field.wide ? 2 : 3} value={hero[field.key] ?? ""} onChange={(e) => setHero({ ...hero, [field.key]: e.target.value })} />
              </Labeled>
            </div>
          ))}
        </div>
      </Group>
      {arrival && (
        <Group title="Entering The Adventure" note="How they arrive, why they came, and what others notice first.">
          <div className="grid gap-3.5 md:grid-cols-2">
            <div className="md:col-span-2">
              <Labeled label="Arrival">
                <Textarea className="resize-y" rows={2} maxLength={600} value={arrival.intro} onChange={(e) => setArrival("intro", e.target.value)} />
              </Labeled>
            </div>
            <Labeled label={hookLabel}>
              <Textarea className="resize-y" rows={2} maxLength={400} value={arrival.reason} onChange={(e) => setArrival("reason", e.target.value)} />
            </Labeled>
            <Labeled label="What Others Notice">
              <Textarea className="resize-y" rows={2} maxLength={200} value={arrival.tell} onChange={(e) => setArrival("tell", e.target.value)} />
            </Labeled>
          </div>
        </Group>
      )}
      {/* A hero being edited has their sheet read back here, the one place to see it. A new hero chose theirs a step ago. */}
      {sheet && props.editing && (
        <Group title="Character Sheet" note="Their rules as they stand. Levels change them.">
          <HeroScores view={sheet} />
          <HeroDetails view={sheet} gear={hero.equipment?.map((item) => item.name)} className="border-0 bg-transparent p-0 sm:p-0" />
        </Group>
      )}
    </div>
  )

  if (props.inline) {
    return (
      <section
        ref={inlineRef}
        aria-label={title}
        className="relative w-full scroll-mt-24 overflow-hidden rounded-2xl border border-white/15 bg-[#0d0d13]/95 text-left font-serif text-white shadow-[0_18px_48px_rgba(0,0,0,0.65)]"
      >
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 stage-grain opacity-30" />

        {/* Header: Back to Heroes, step heading, and upper-right Auto Generate / steps */}
        <div className="relative flex flex-wrap items-center justify-between gap-4 border-b border-white/10 bg-black/35 px-5 py-4 sm:px-7">
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            {props.back !== false && (
              <Button variant="outline" size="xs" disabled={props.busy || generating} onClick={props.onClose} className="gap-1.5">
                <ArrowLeft aria-hidden="true" className="size-3.5" />
                <span>Back to Heroes</span>
              </Button>
            )}
            <div>
              <div className={siteLabel}>Create New Character</div>
              <Heading variant="h3" as="h2" className="mt-0.5 text-xl sm:text-2xl">
                {/* The hero's name stands here only on Abilities, the one step with no Name field to show it. A new hero's
                    last step has its own words, since "Story" already heads the plate below. */}
                {(step === "rules" && idea.name.trim()) || (step === "review" && !props.editing ? "Review Your Hero" : title)}
              </Heading>
            </div>
          </div>

          <ol aria-label="Creation steps" className="flex items-center gap-2 font-sans text-xs">
            {STEPS.map((s, idx) => {
              const active = idx === stepIndex
              const done = idx < stepIndex
              return (
                <li
                  key={s}
                  aria-current={active ? "step" : undefined}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 transition-colors",
                    active
                      ? "border-accent-300/45 bg-accent-300/12 font-medium text-accent-200"
                      : done
                        ? "border-roll-success/35 bg-roll-success/10 text-roll-success"
                        : "border-white/10 bg-white/[0.02] text-white/40"
                  )}
                >
                  {done ? <Check aria-hidden="true" className="size-3" /> : <span className="font-mono text-4xs">{idx + 1}</span>}
                  <span>{STEP_LABELS[s]}</span>
                </li>
              )
            })}
          </ol>
        </div>

        <Swap id={step} motion={back ? "left" : "right"} exit={back ? "right" : "left"} className="relative flex flex-col">
          {step === "pick" && (
            <>
              <div className="flex flex-col gap-4 p-5 sm:gap-5 sm:p-7">
                <div className={inlineWell}>
                  <Swap id={!menu || !pick ? "loading" : "menu"} className="flex flex-col gap-4">
                    {!menu || !pick ? (
                      <p className="font-sans text-sm text-white/60 italic">Loading species and classes…</p>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <Choice label="Species" values={menu.species} value={pick.species} onPick={(id) => repick({ species: id })} />
                          <Button variant="outline" size="xs" type="button" disabled={generating} onClick={randomize} className="shrink-0 gap-1.5">
                            <Dices aria-hidden="true" className="size-3.5 text-accent-300" />
                            <span>Randomize</span>
                          </Button>
                        </div>
                        <PeopleChoice peoples={peoples} value={idea.people} disabled={generating} onPick={(id) => set("people", id)} />
                        <Choice label="Class" values={menu.classes} value={pick.class} onPick={(id) => repick({ class: id as CreationPick["class"] })} />
                        <Choice label="Background" values={menu.backgrounds} value={pick.background} onPick={(id) => repick({ background: id })} />
                        <GenderChoice value={idea.gender} disabled={generating} onChange={(value) => set("gender", value)} />
                        <VoiceChoice
                          value={idea.voice}
                          gender={idea.gender}
                          heroName={idea.name}
                          archetype={menu.classes.find((c) => c.id === pick.class)?.name}
                          race={speciesName}
                          disabled={generating}
                          onChange={(value) => set("voice", value)}
                        />
                      </>
                    )}
                  </Swap>
                </div>

                <div className={cn(inlineWell, "flex flex-col gap-4")}>
                  <div className="grid gap-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Label plain htmlFor="hero-name-inline" className={siteLabel}>
                        Name
                      </Label>
                      {autoGenerateButton}
                    </div>
                    <Input
                      id="hero-name-inline"
                      placeholder="e.g. Rowan Brightwood"
                      value={idea.name}
                      maxLength={80}
                      disabled={generating}
                      onChange={(e) => set("name", e.target.value)}
                    />
                  </div>
                  <Labeled label="Backstory">
                    <Textarea
                      className="min-h-28 resize-y leading-relaxed"
                      rows={4}
                      maxLength={1200}
                      disabled={generating}
                      placeholder={showHook ? "Who they are, where they come from, and what shaped them…" : "Who they are, their past, and what drives them…"}
                      value={idea.idea}
                      onChange={(e) => set("idea", e.target.value)}
                    />
                  </Labeled>

                  {showHook && (
                    <Labeled label={hookLabel}>
                      <Textarea
                        className="min-h-16 resize-y leading-relaxed"
                        rows={2}
                        maxLength={300}
                        disabled={generating}
                        placeholder={hookPlaceholder}
                        value={idea.hook}
                        onChange={(e) => set("hook", e.target.value)}
                      />
                    </Labeled>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-black/45 px-5 py-4 sm:px-7">
                <span className="font-sans text-xs text-white/50">
                  {generating
                    ? "Asking the GM Host to dream up your hero…"
                    : !idea.name.trim()
                      ? "Enter a name, or use Auto Generate, to continue."
                      : "Next: ability scores, skills, spells and gear."}
                </span>
                <div className="flex items-center gap-3">
                  <Button variant="caps" disabled={generating} onClick={props.onClose}>
                    Cancel
                  </Button>
                  <Button variant="epic" size="default" className="scale-100 hover:scale-[1.02]" disabled={!kit || !pick || generating || !idea.name.trim()} onClick={toRules}>
                    Choose Abilities
                  </Button>
                </div>
              </div>
            </>
          )}

          {step === "rules" && kit && pick && choices && (
            <>
              <div className="flex flex-col gap-5 p-5 sm:p-7">
                <HeroVitals view={view} />
                <HeroRules kit={kit} pick={pick} choices={choices} onChange={setChoices} />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-white/10 bg-black/45 px-5 py-4 sm:px-7">
                <Presence show={problems.length > 0} motion="fade" asChild>
                  <p role="alert" className="mr-auto max-w-[32rem] font-sans text-xs text-red-300">
                    {problems.map((problem) => problem.charAt(0).toUpperCase() + problem.slice(1)).join(". ")}.
                  </p>
                </Presence>
                <Presence show={props.busy} motion="fade" asChild>
                  <span className="mr-auto font-sans text-xs text-accent-200 italic">The GM is writing your hero…</span>
                </Presence>
                <Button variant="caps" disabled={props.busy} onClick={() => go("pick")}>
                  Back
                </Button>
                <Button variant="ring" disabled={props.busy} onClick={() => setChoices(kit.auto(pick))}>
                  Reset To Recommended
                </Button>
                <Button
                  variant="epic"
                  size="default"
                  className="scale-100 hover:scale-[1.02]"
                  loading={props.busy}
                  loadingLabel="Creating…"
                  disabled={props.busy || problems.length > 0}
                  onClick={() => void write()}
                >
                  Create Character
                </Button>
              </div>
            </>
          )}

          {step === "review" && hero && (
            <>
              <div className="p-5 sm:p-7">{review}</div>

              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-white/10 bg-black/45 px-5 py-4 sm:px-7">
                <Presence show={!props.busy && missing.length > 0} motion="fade" initial={false} asChild>
                  <p className="mr-auto font-sans text-xs text-white/65">Still to fill in: {missing.join(", ")}.</p>
                </Presence>
                {!props.editing && (
                  <Button variant="caps" disabled={props.busy} onClick={() => go("rules")}>
                    Back
                  </Button>
                )}
                <Button
                  variant="epic"
                  size="default"
                  className="scale-100 hover:scale-[1.02]"
                  loading={props.busy}
                  loadingLabel={savingLabel}
                  disabled={props.busy || missing.length > 0}
                  onClick={() => void props.onSave(hero, !props.editing && pick && choices ? { pick, choices } : undefined)}
                >
                  {saveLabel}
                </Button>
              </div>
            </>
          )}
        </Swap>
      </section>
    )
  }

  return (
    // Escape and the close button close it. A press outside does not, so a hero in progress is not lost.
    <Dialog
      open={props.open ?? true}
      closeOnOutsidePress={false}
      onOpenChange={(open) => {
        if (!open) props.onClose()
      }}
      onOpenChangeComplete={(open) => {
        if (!open) props.onClosed?.()
      }}
    >
      {/* The website's character sheet: a deep primary gradient with a primary border. */}
      <DialogContent
        aria-label={title}
        initialFocus="content"
        closeClassName="top-3 text-white/60 opacity-100 hover:text-white [&_svg:not([class*='size-'])]:size-6"
        className="flex max-h-[90vh] w-[min(56rem,95vw)] max-w-none flex-col gap-5 overflow-x-hidden overflow-y-auto rounded-lg border border-primary-600 bg-transparent bg-gradient-to-br from-primary-900/95 via-primary-800/95 to-primary-900/95 p-7 text-left font-serif text-white shadow-lg sm:max-w-none"
      >
        <Swap id={step} motion={back ? "left" : "right"} exit={back ? "right" : "left"} className="flex flex-col gap-5">
          {step === "pick" && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 pr-8">
                <Heading variant="h2">{idea.name.trim() || title}</Heading>
                <Button variant="outline" size="xs" type="button" disabled={!menu || !pick || generating} onClick={randomize} className="gap-1.5">
                  <Dices aria-hidden="true" className="size-3.5 text-accent-300" />
                  <span>Randomize</span>
                </Button>
              </div>
              <Swap id={!menu || !pick ? "loading" : "menu"} className="flex flex-col gap-5">
                {!menu || !pick ? (
                  <p className="text-white/70 italic">Loading…</p>
                ) : (
                  <>
                    <Choice label="Species" values={menu.species} value={pick.species} onPick={(id) => repick({ species: id })} />
                    <PeopleChoice peoples={peoples} value={idea.people} disabled={generating} onPick={(id) => set("people", id)} />
                    <Choice label="Class" values={menu.classes} value={pick.class} onPick={(id) => repick({ class: id as CreationPick["class"] })} />
                    <Choice label="Background" values={menu.backgrounds} value={pick.background} onPick={(id) => repick({ background: id })} />
                    <GenderChoice value={idea.gender} disabled={generating} onChange={(value) => set("gender", value)} />
                    <VoiceChoice
                      value={idea.voice}
                      gender={idea.gender}
                      heroName={idea.name}
                      archetype={menu.classes.find((c) => c.id === pick.class)?.name}
                      race={speciesName}
                      disabled={generating}
                      onChange={(value) => set("voice", value)}
                    />
                  </>
                )}
              </Swap>
              <div className="grid gap-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label plain htmlFor="hero-name-dialog" className={siteLabel}>
                    Name
                  </Label>
                  {autoGenerateButton}
                </div>
                <Input id="hero-name-dialog" value={idea.name} maxLength={80} disabled={generating} onChange={(e) => set("name", e.target.value)} />
              </div>
              <Labeled label="Backstory">
                <Textarea
                  className="min-h-28 resize-y leading-relaxed"
                  rows={4}
                  maxLength={1200}
                  disabled={generating}
                  placeholder={showHook ? "Who they are, where they come from, and what shaped them…" : "Who they are, their past, and what drives them…"}
                  value={idea.idea}
                  onChange={(e) => set("idea", e.target.value)}
                />
              </Labeled>
              {showHook && (
                <Labeled label={hookLabel}>
                  <Textarea
                    className="min-h-16 resize-y leading-relaxed"
                    rows={2}
                    maxLength={300}
                    disabled={generating}
                    placeholder={hookPlaceholder}
                    value={idea.hook}
                    onChange={(e) => set("hook", e.target.value)}
                  />
                </Labeled>
              )}
              <div className={dialogFooter}>
                <Presence show={generating} motion="fade" asChild>
                  <span className="mr-auto text-sm text-white/70 italic">Generating hero concept…</span>
                </Presence>
                <Button variant="epic" className="text-lg" disabled={!kit || !pick || generating || !idea.name.trim()} onClick={toRules}>
                  Choose Abilities
                </Button>
              </div>
            </>
          )}
          {step === "rules" && kit && pick && choices && (
            <>
              <Heading variant="h2">{idea.name.trim()}</Heading>
              <HeroVitals view={view} />
              <HeroRules kit={kit} pick={pick} choices={choices} onChange={setChoices} />
              <div className={dialogFooter}>
                <Presence show={problems.length > 0} motion="fade" asChild>
                  <p role="alert" className="mr-auto max-w-[32rem] text-sm text-red-300">
                    {problems.map((problem) => problem.charAt(0).toUpperCase() + problem.slice(1)).join(". ")}.
                  </p>
                </Presence>
                <Presence show={props.busy} motion="fade" asChild>
                  <span className="text-sm text-white/70 italic">The GM is writing your hero…</span>
                </Presence>
                <Button variant="caps" disabled={props.busy} onClick={() => go("pick")}>
                  Back
                </Button>
                <Button variant="ring" disabled={props.busy} onClick={() => setChoices(kit.auto(pick))}>
                  Reset To Recommended
                </Button>
                <Button variant="epic" className="text-lg" loading={props.busy} loadingLabel="Creating…" disabled={props.busy || problems.length > 0} onClick={() => void write()}>
                  Create Character
                </Button>
              </div>
            </>
          )}
          {step === "review" && hero && (
            <>
              <Heading variant="h2" className="pr-8">
                {hero.name.trim() || title}
              </Heading>
              {review}
              <div className={dialogFooter}>
                <Presence show={!props.busy && missing.length > 0} motion="fade" initial={false} asChild>
                  <p className="mr-auto text-sm text-white/70">Still to fill in: {missing.join(", ")}.</p>
                </Presence>
                {!props.editing && (
                  <Button variant="caps" disabled={props.busy} onClick={() => go("rules")}>
                    Back
                  </Button>
                )}
                <Button
                  variant="epic"
                  className="text-lg"
                  loading={props.busy}
                  loadingLabel={savingLabel}
                  disabled={props.busy || missing.length > 0}
                  onClick={() => void props.onSave(hero, !props.editing && pick && choices ? { pick, choices } : undefined)}
                >
                  {saveLabel}
                </Button>
              </div>
            </>
          )}
        </Swap>
      </DialogContent>
    </Dialog>
  )
}

function Labeled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Label plain className="grid gap-1">
      <span className={siteLabel}>{label}</span>
      {children}
    </Label>
  )
}

function Choice({ label, values, value, onPick }: { label: string; values: { id: string; name: string; summary?: string }[]; value: string; onPick: (id: string) => void }) {
  const chosen = values.find((v) => v.id === value)
  return (
    <div>
      <div className={cn(siteLabel, "mb-2")}>{label}</div>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
        {values.map((v) => (
          <Tip key={v.id} label={v.summary}>
            <Option role="radio" aria-checked={v.id === value} active={v.id === value} onClick={() => onPick(v.id)}>
              {v.name}
            </Option>
          </Tip>
        ))}
      </div>
      {chosen?.summary && <p className="mt-2 max-w-[68ch] font-sans text-xs leading-snug text-white/65">{chosen.summary}</p>}
    </div>
  )
}

// The people of Myr a hero comes from, for their species, with a line on the one chosen. Flavor only: the GM writes
// their name, home and story in its sound.
function PeopleChoice(props: { peoples: { id: string; name: string; summary: string }[]; value: string; disabled?: boolean; onPick: (id: string) => void }) {
  if (!props.peoples.length) return null
  const chosen = props.peoples.find((p) => p.id === props.value)
  return (
    <div>
      <div className={cn(siteLabel, "mb-2")}>Origin</div>
      <div role="radiogroup" aria-label="Origin" className="flex flex-wrap gap-2">
        {props.peoples.map((p) => (
          <Option key={p.id} role="radio" aria-checked={p.id === props.value} active={p.id === props.value} disabled={props.disabled} onClick={() => props.onPick(p.id)}>
            {p.name}
          </Option>
        ))}
      </div>
      {chosen && <p className="mt-2 max-w-[60ch] font-serif text-sm leading-snug text-white/65 italic">{chosen.summary}</p>}
    </div>
  )
}

function GenderChoice({ value, disabled, onChange }: { value: string; disabled?: boolean; onChange: (value: string) => void }) {
  const isPreset = value === "Male" || value === "Female"
  return (
    <div>
      <div className={cn(siteLabel, "mb-2")}>Gender</div>
      <div className="flex flex-wrap items-center gap-2">
        <div role="radiogroup" aria-label="Gender" className="flex items-center gap-2">
          {RANDOM_GENDERS.map((g) => (
            <Option key={g} role="radio" aria-checked={value === g} active={value === g} disabled={disabled} onClick={() => onChange(g)}>
              {g}
            </Option>
          ))}
        </div>
        <Input
          aria-label="Custom gender"
          placeholder="Other (optional)"
          value={isPreset ? "" : value}
          maxLength={40}
          disabled={disabled}
          className="h-8 w-44 text-sm"
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    </div>
  )
}

function VoiceChoice({
  value,
  gender,
  heroName,
  archetype,
  race,
  disabled,
  onChange,
}: {
  value: string
  gender: string
  heroName?: string
  archetype?: string
  race?: string
  disabled?: boolean
  onChange: (value: string) => void
}) {
  const canPreview = useSyncExternalStore(onNarratorChange, narratorAvailable, () => false)
  const ready = useSyncExternalStore(onNarratorChange, narratorReady, () => false)
  const activeNarrator = useSyncExternalStore(onNarratorChange, narratorVoice, () => null)
  const [showAll, setShowAll] = useState(false)
  const [preview, setPreview] = useState<"idle" | "loading" | "playing">("idle")
  const speakingRef = useRef<Speaking | null>(null)
  const pendingVoiceRef = useRef<KokoroVoiceId | null>(null)

  const parsedGender = parseVoiceGender({ gender })
  const chosen = isKokoroVoice(value) ? voiceById(value) : undefined
  const autoVoiceId = useMemo(
    () =>
      voiceForCharacter({
        characterId: heroName?.trim() || "new-hero",
        name: heroName,
        gender,
        archetype,
        race,
        narratorVoice: activeNarrator ?? undefined,
      }),
    [heroName, gender, archetype, race, activeNarrator]
  )
  const autoVoice = voiceById(autoVoiceId)
  const previewVoiceId: KokoroVoiceId = chosen?.id ?? autoVoiceId

  const visibleVoices = useMemo(() => {
    if (showAll || !parsedGender) return CASTABLE_VOICES
    return CASTABLE_VOICES.filter((v) => v.gender === parsedGender || v.id === value)
  }, [showAll, parsedGender, value])

  const stopPreview = () => {
    pendingVoiceRef.current = null
    speakingRef.current?.stop()
    speakingRef.current = null
    setPreview("idle")
  }

  const startPreview = (target: KokoroVoiceId) => {
    speakingRef.current?.stop()
    speakingRef.current = null
    const line = voicePreviewLine(heroName)
    const active = speak(line, target)
    if (!active) {
      setPreview("idle")
      return
    }
    speakingRef.current = active
    setPreview("playing")
    void active.done.then(() => {
      if (speakingRef.current === active) {
        speakingRef.current = null
        setPreview("idle")
      }
    })
  }

  useEffect(() => {
    if (ready && preview === "loading" && pendingVoiceRef.current) {
      const target = pendingVoiceRef.current
      pendingVoiceRef.current = null
      startPreview(target)
    }
  }, [ready, preview])

  useEffect(() => () => stopPreview(), [])

  const togglePreview = () => {
    if (preview !== "idle") {
      stopPreview()
      return
    }
    if (!canPreview) return
    if (!ready) {
      pendingVoiceRef.current = previewVoiceId
      setPreview("loading")
      warmNarrator()
      return
    }
    startPreview(previewVoiceId)
  }

  const pickVoice = (next: string) => {
    if (preview !== "idle") stopPreview()
    onChange(next)
  }

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className={siteLabel}>Voice</span>
          {parsedGender && (
            <Button
              variant="plain"
              type="button"
              disabled={disabled}
              onClick={() => setShowAll((all) => !all)}
              className="font-sans text-xs text-white/55 underline decoration-white/25 underline-offset-2 transition-colors hover:text-white/85"
            >
              {showAll ? `Show ${parsedGender} voices` : "All voices"}
            </Button>
          )}
        </div>
        {canPreview && (
          <Button
            variant="outline"
            size="xs"
            type="button"
            disabled={disabled}
            loading={preview === "loading"}
            loadingLabel="Loading…"
            onClick={togglePreview}
            className="gap-1.5"
          >
            {preview === "playing" ? <X aria-hidden="true" className="size-3 text-accent-300" /> : <Play aria-hidden="true" className="size-3 text-accent-300" />}
            <span>{preview === "playing" ? "Stop" : "Preview"}</span>
          </Button>
        )}
      </div>
      <div role="radiogroup" aria-label="Voice" className="flex flex-wrap gap-2">
        <Tip label="Assigns a distinct Kokoro voice for your hero automatically">
          <Option role="radio" aria-checked={!value} active={!value} disabled={disabled} onClick={() => pickVoice("")}>
            Automatic
          </Option>
        </Tip>
        {visibleVoices.map((v) => (
          <Tip key={v.id} label={`${v.label} — ${v.tone}`}>
            <Option role="radio" aria-checked={value === v.id} active={value === v.id} disabled={disabled} onClick={() => pickVoice(v.id)}>
              <span>{v.name}</span>
              <span className="ml-1.5 text-4xs opacity-60">{v.accent === "british" ? "UK" : "US"}</span>
            </Option>
          </Tip>
        ))}
      </div>
      <p className="mt-2 max-w-[68ch] font-sans text-xs leading-snug text-white/65">
        {chosen
          ? `${chosen.label} — ${chosen.tone}.`
          : autoVoice
            ? `Automatic — picks a distinct voice for your hero (e.g. ${autoVoice.label}, ${autoVoice.tone.toLowerCase()}).`
            : "Automatic — picks a distinct voice for your hero."}
      </p>
    </div>
  )
}
