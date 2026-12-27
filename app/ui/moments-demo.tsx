"use client"

// The stage's moments of drama, each on a small stage of its own with a button to play it again: the initiative reveal as
// a fight begins, a roll in the middle of the stage, a Critical Hit's verdict, and a level gained. For /ui and the dev
// pages.

import { type ReactNode, useEffect, useRef, useState } from "react"
import { cn } from "@d20/ui/utils"
import { EncounterTitle } from "@d20/ui/stage/encounter-title"
import { eyebrow, panel, Pill } from "@d20/ui/stage/hud"
import { type InitiativeEntry, InitiativeReveal } from "@d20/ui/stage/initiative-reveal"
import { HitDiceCard, type HitDiceOffer } from "@d20/ui/stage/hit-dice-card"
import { LevelGained } from "@d20/ui/stage/level-gained"
import { type CardRoll, PromptCard } from "@d20/ui/stage/prompt-card"
import { type RestHero, RestHearth } from "@d20/ui/stage/rest-hearth"
import { RollResult } from "@d20/ui/stage/roll-result"
import type { RollView } from "@d20/ui/stage/roll-view"
import { Barks } from "@d20/ui/stage/stage-dialogue"
import { type OrderEntry, TurnOrder } from "@d20/ui/stage/turn-order"

const RANGER_ART = "https://d20-public.s3.us-east-1.amazonaws.com/images/characters/demo-ranger.png"
const OWLBEAR_ART = "https://d20-public.s3.us-east-1.amazonaws.com/images/settings/realm-of-myr/the-midnight-summons/npcs/owlbear-portrait.png"

export const INITIATIVE_ORDER: InitiativeEntry[] = [
  { id: "thalbern", name: "Thalbern", portrait: RANGER_ART, initiative: 21 },
  { id: "owlbear", name: "Owlbear", portrait: OWLBEAR_ART, npc: true, initiative: 17 },
  { id: "cassia", name: "Cassia Verane", initiative: 14 },
  { id: "branka", name: "Branka Stoneveil", initiative: 9 },
  { id: "milos", name: "Milos Radan", initiative: 6 },
]
const STRIP: OrderEntry[] = INITIATIVE_ORDER.map((entry) => ({
  id: entry.id,
  name: entry.name,
  portrait: entry.portrait,
  npc: entry.npc,
  standing: entry.npc ? { kind: "wound", word: "Unhurt" } : { kind: "hero", hitPoints: 11, maximum: 11, armorClass: 15 },
}))

export const CRITICAL_HIT: RollView = {
  kind: "attack",
  character: "Thalbern",
  check: "Longbow",
  modifier: 5,
  dc: 13,
  target: "Owlbear",
  portrait: RANGER_ART,
  natural: 20,
  total: 25,
  success: true,
  critical: true,
  damage: [{ type: "Piercing", dice: [7, 3], sides: 8, bonus: 3, total: 13 }],
}

// A small stage: a painted dusk for the moment to play over, and room for nothing else.
const stage = "relative overflow-hidden rounded-hud border border-foreground/15 bg-[radial-gradient(ellipse_at_50%_120%,#3b2a4d_0%,#17121f_45%,#07060a_100%)]"

// True from when the box reaches the middle half of the window until it has left the window. `onEnter` is called as it
// turns true.
function useInView(onEnter: () => void) {
  const box = useRef<HTMLDivElement>(null)
  const enterRef = useRef(onEnter)
  enterRef.current = onEnter
  const [inView, setInView] = useState(false)
  useEffect(() => {
    if (!box.current) return
    let playing = false
    const enter = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || playing) return
      playing = true
      enterRef.current()
      setInView(true)
    }, { rootMargin: "-25% 0px" })
    const leave = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) return
      playing = false
      setInView(false)
    })
    enter.observe(box.current)
    leave.observe(box.current)
    return () => {
      enter.disconnect()
      leave.disconnect()
    }
  }, [])
  return { box, inView }
}

// Plays only while it is in view, from the start each time, so no sound comes from a moment off the screen.
function Moment({ title, note, onAgain, wide, className, children }: { title: string; note: string; onAgain: () => void; wide?: boolean; className?: string; children: ReactNode }) {
  const { box, inView } = useInView(onAgain)
  return (
    <section data-moment={title} className={cn("flex min-w-0 flex-col gap-2", wide && "lg:col-span-2")}>
      <div className="flex items-center justify-between gap-3">
        <h3 className={eyebrow}>{title}</h3>
        <Pill onClick={onAgain}>Play Again</Pill>
      </div>
      <div ref={box} className={cn(stage, className)}>{inView && children}</div>
      <p className="font-serif text-xs leading-relaxed text-muted-foreground">{note}</p>
    </section>
  )
}

// A page as narrow as a phone held upright: the game turns a phone on its side, so here the small sizes stand in.
function useNarrow() {
  const [narrow, setNarrow] = useState(false)
  useEffect(() => {
    const query = window.matchMedia("(max-width: 640px)")
    const read = () => setNarrow(query.matches)
    read()
    query.addEventListener("change", read)
    return () => query.removeEventListener("change", read)
  }, [])
  return narrow
}

/** The initiative reveal over its stage, and the turn order it hands over to. */
export function InitiativeMoment({ compact: small = false, className }: { compact?: boolean; className?: string }) {
  const narrow = useNarrow()
  const compact = small || narrow
  const [run, setRun] = useState(1)
  const [revealing, setRevealing] = useState(true)
  return (
    <Moment
      title="Initiative Reveal"
      wide
      note="As a fight begins. The band opens, everyone is dealt on in order with what they rolled, and the cards are swept up into the turn order."
      onAgain={() => {
        setRun((n) => n + 1)
        setRevealing(true)
      }}
      className={className}
    >
      {revealing ? <InitiativeReveal key={run} title="The Owlbear Attacks" order={INITIATIVE_ORDER} compact={compact} onDone={() => setRevealing(false)} /> : <TurnOrder order={STRIP} activeId="thalbern" turnId="thalbern" label="Thalbern" compact={compact} onPick={() => {}} />}
    </Moment>
  )
}

const PERSUASION: CardRoll = {
  kind: "check",
  skill: "Persuasion",
  dc: 16,
  modifier: 5,
  modifierParts: [
    { from: "Charisma", value: 3 },
    { from: "Proficiency", value: 2 },
  ],
}

/** A roll that takes the middle of the stage. `die` fixes what it lands on. */
export function CeremonyMoment({ compact: small = false, className, die }: { compact?: boolean; className?: string; die?: number }) {
  const narrow = useNarrow()
  const compact = small || narrow
  const [run, setRun] = useState(1)
  const [made, setMade] = useState<number[]>()
  const [answered, setAnswered] = useState(false)
  // The GM's answer, a moment after the throw.
  useEffect(() => {
    if (!made) return
    const wait = setTimeout(() => setAnswered(true), 5000)
    return () => clearTimeout(wait)
  }, [made])
  const again = () => {
    setMade(undefined)
    setAnswered(false)
    setRun((n) => n + 1)
  }
  return (
    <Moment
      title="The Roll"
      wide
      note="A check, a save, a Death Saving Throw, or the attack that opens an encounter. The stage blurs, the die is thrown up through a stir of embers, its number takes the modifier, and a banner says how it came out. Skip or a tap cuts it short."
      onAgain={again}
      className={className}
    >
      <PromptCard
        key={run}
        mode={{ kind: "roll", roll: PERSUASION, made, resolving: Boolean(made) && !answered }}
        actor={{ id: "thalbern", name: "Thalbern", role: "Ranger", portrait: RANGER_ART }}
        party={[]}
        compact={compact}
        forcedRoll={die ? [die] : undefined}
        onReply={() => {}}
        onPick={() => {}}
        onRoll={setMade}
        onContinue={answered ? again : undefined}
      />
    </Moment>
  )
}

/** A Critical Hit on the roll card. */
export function CriticalMoment({ compact = false, className }: { compact?: boolean; className?: string }) {
  const [run, setRun] = useState(1)
  return (
    <Moment title="Critical Hit Verdict" note="The verdict falls from further. The die flashes and takes the blow, a ring goes out, the rules draw away from the words and one glint crosses them." onAgain={() => setRun((n) => n + 1)} className={className}>
      <div className="grid h-full place-items-center p-4">
        <div className={cn(panel, "w-[min(420px,100%)] min-w-0 rounded-hud px-6 py-5")}>
          <RollResult key={run} roll={CRITICAL_HIT} compact={compact} />
        </div>
      </div>
    </Moment>
  )
}

/** A level gained. */
export function LevelMoment({ compact = false, className }: { compact?: boolean; className?: string }) {
  const [run, setRun] = useState(1)
  const [shown, setShown] = useState(true)
  return (
    <Moment
      title="Level Gained"
      note="When a milestone level lands. The crest is drawn, the old level falls out of it and the new one lands with a flash."
      onAgain={() => {
        setRun((n) => n + 1)
        setShown(true)
      }}
      className={className}
    >
      {shown ? <LevelGained key={run} hero="Thalbern" level={2} kind="Ranger" compact={compact} onDone={() => setShown(false)} /> : <div className="grid h-full place-items-center font-serif text-xs text-muted-foreground italic">The game goes on.</div>}
    </Moment>
  )
}

// A party at a rest: each before it, with what the night gives back.
const RESTING: (RestHero & { maximum: number; dice: { left: number; total: number } })[] = [
  { id: "thalbern", name: "Thalbern", portrait: RANGER_ART, current: 25, maximum: 39, dice: { left: 3, total: 5 }, wraps: 2 },
  { id: "cassia", name: "Cassia Verane", current: 11, maximum: 27, dice: { left: 1, total: 5 } },
  { id: "branka", name: "Branka Stoneveil", current: 44, maximum: 44, dice: { left: 5, total: 5 } },
  { id: "milos", name: "Milos Radan", current: 8, maximum: 30, dice: { left: 2, total: 5 } },
]

/** A Long Rest by the hearth, told a hero at a time, that ends in morning. */
export function RestMoment({ compact: small = false, className }: { compact?: boolean; className?: string }) {
  const narrow = useNarrow()
  const compact = small || narrow
  const [run, setRun] = useState(1)
  const [told, setTold] = useState(0)
  useEffect(() => {
    const next = setInterval(() => setTold((n) => Math.min(RESTING.length, n + 1)), 1500)
    return () => clearInterval(next)
  }, [run])
  const last = told > 0 ? RESTING[told - 1] : undefined
  const gain = last ? last.maximum - last.current : 0
  return (
    <Moment
      title="Long Rest"
      note="While the story tells a rest. Each hero's hit points and Hit Point Dice come back on their own paragraph. Where the night ends in daylight, the embers sink and cool morning light comes up as the hours go by on the stage."
      onAgain={() => {
        setTold(0)
        setRun((n) => n + 1)
      }}
      className={className}
    >
      <div className="grid h-full place-items-center p-4">
        <RestHearth
          key={run}
          kind="long"
          morning
          compact={compact}
          className="w-[min(520px,100%)]"
          heroes={RESTING.map((hero, i) => ({ ...hero, lit: hero === last, ...(i < told ? { current: hero.maximum, dice: { left: hero.dice.total, total: hero.dice.total }, wraps: 0 } : {}) }))}
          detail={last && (gain ? `${last.name} · +${gain} Hit Points` : `${last.name} · Rested`)}
        />
      </div>
    </Moment>
  )
}

const BARKING = [
  { key: "thalbern", text: "Stop. Don’t touch anything.", tag: "Perception", x: 0.36, y: 0.62 },
  { key: "cassia", text: "We’re not alone.", tag: "Perception", x: 0.44, y: 0.66 },
  { key: "milos", text: "I hate this road.", x: 0.82, y: 0.7 },
]

/** Barks over three figures, two of them close enough to run into each other. */
export function BarkMoment({ compact: small = false, className }: { compact?: boolean; className?: string }) {
  const narrow = useNarrow()
  const compact = small || narrow
  const floor = useRef<HTMLDivElement>(null)
  const [run, setRun] = useState(1)
  const [gone, setGone] = useState<string[]>([])
  return (
    <Moment
      title="Barks"
      note="One short line over a hero as the party explores, with a small Perception tag where the rules say they noticed something. It follows its speaker, keeps off the others and goes by itself."
      onAgain={() => {
        setGone([])
        setRun((n) => n + 1)
      }}
      className={className}
    >
      <div ref={floor} className="absolute inset-0">
        {BARKING.map(({ key, x, y }) => (
          <span key={key} aria-hidden="true" className="absolute h-[30%] w-3 -translate-x-1/2 rounded-t-full bg-foreground/15" style={{ left: `${x * 100}%`, top: `${y * 100}%` }} />
        ))}
      </div>
      <Barks
        key={run}
        compact={compact}
        barks={BARKING.filter(({ key }) => !gone.includes(key)).map(({ key, text, tag, x, y }) => ({
          key,
          text,
          tag,
          anchor: () => (floor.current ? { x: x * floor.current.clientWidth, y: y * floor.current.clientHeight, visible: true, distance: 10 } : null),
        }))}
        onDone={(key) => setGone((was) => [...was, key])}
      />
    </Moment>
  )
}

/** The Hit Point Dice a Short Rest offers: the stepper, a roll that heals with dice thrown here, and Done. */
export function HitDiceMoment({ compact: small = false, className }: { compact?: boolean; className?: string }) {
  const narrow = useNarrow()
  const compact = small || narrow
  const start: HitDiceOffer = { heroId: "thalbern", die: 10, left: 5, current: 25, maximum: 39, con: 1, offered: true }
  const [offer, setOffer] = useState(start)
  const [run, setRun] = useState(1)
  const [shown, setShown] = useState(true)
  const spend = async (count: number) => {
    await new Promise((r) => setTimeout(r, 500))
    setOffer((now) => {
      let current = now.current
      for (let i = 0; i < count && current < now.maximum; i++) current = Math.min(now.maximum, current + Math.max(1, 1 + Math.floor(Math.random() * now.die) + now.con))
      const left = now.left - count
      return { ...now, current, left, offered: left > 0 && current < now.maximum }
    })
    return true
  }
  return (
    <Moment
      title="Hit Point Dice"
      note="As a Short Rest ends, a player's own hero is offered their Hit Point Dice. The stepper starts at what makes up the loss at the die's average."
      onAgain={() => {
        setOffer(start)
        setRun((n) => n + 1)
        setShown(true)
      }}
      className={className}
    >
      <div className="grid h-full place-items-center p-4">
        {shown ? (
          <HitDiceCard key={run} hero="Thalbern" portrait={RANGER_ART} offer={offer} compact={compact} className="w-[min(520px,100%)]" onSpend={spend} onDismiss={() => setShown(false)} party={RESTING.map((hero) => (hero.id === offer.heroId ? { ...hero, current: offer.current, dice: { left: offer.left, total: 5 }, lit: true } : hero))} />
        ) : (
          <div className="font-serif text-xs text-muted-foreground italic">The game goes on.</div>
        )}
      </div>
    </Moment>
  )
}

/** A quiet encounter title where no fight begins. */
export function EncounterTitleMoment({ compact: small = false, className }: { compact?: boolean; className?: string }) {
  const narrow = useNarrow()
  const compact = small || narrow
  const [run, setRun] = useState(1)
  const [shown, setShown] = useState(true)
  return (
    <Moment
      title="Encounter Title"
      note="When the party enters a new non-combat scene. The brass rules draw out, the title rises and holds for an unhurried beat, then clears."
      onAgain={() => {
        setRun((n) => n + 1)
        setShown(true)
      }}
      className={className}
    >
      {shown ? <EncounterTitle key={run} title="The Dragonbone Inn" label="Kordavos · Dusk" compact={compact} onDone={() => setShown(false)} /> : <div className="grid h-full place-items-center font-serif text-xs text-muted-foreground italic">The scene opens.</div>}
    </Moment>
  )
}

/** All moments, side by side where there is room. */
export function MomentsDemo() {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <InitiativeMoment className="h-[400px]" />
      <EncounterTitleMoment className="h-[300px]" />
      <CeremonyMoment className="h-[860px] max-sm:h-[430px]" />
      <CriticalMoment className="h-[430px]" />
      <LevelMoment className="h-[430px]" />
      <HitDiceMoment className="h-[430px] max-sm:h-[380px]" />
      <RestMoment className="h-[430px] max-sm:h-[300px]" />
      <BarkMoment className="h-[430px] max-sm:h-[300px]" />
    </div>
  )
}
