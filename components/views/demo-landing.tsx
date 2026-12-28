import { Button } from "@d20/ui/button"
import { D20RollIcon } from "@d20/ui/icons"
import Image from "@d20/ui/native-image"
import { Camera, Dices, Eye, MessageSquare, ScrollText } from "@d20/ui/pen-icons"
import { Heading } from "@d20/ui/typography/heading"
import { textShadowSpreadLight } from "@d20/ui/typography/styles"
import Link from "next/link"
import type { CSSProperties, ReactNode } from "react"
import type { ShownSponsor } from "@/convex/sponsors"
import { CopyBlock } from "@/components/copy-block"
import { SponsorBanner } from "@/components/sponsors/sponsor-banner"
import { GameFrame, GameplayProvider, PlayDemo, WatchGameplay } from "@/components/views/demo-gameplay"
import type { AdventureLanding } from "@/lib/adventure-landing"
import { COMBAT_DEMO_HERO_IMAGE, COMBAT_DEMO_LEVEL, COMBAT_DEMO_TITLE } from "@/lib/combat-demo"
import { hostPrompt } from "@/lib/host-prompt"
import { picture } from "@/lib/images"
import { cn } from "@/lib/utils"
import type { AdventurePlan } from "@/types/adventure-plan"

// The page of an adventure played in a browser, as a stranger meets it: what the game is and a picture of it on the
// first screen beside one Play button, then a few moments of play, the story and its hero, and how to host the rest.
// Its words beyond the adventure's own are lib/adventure-landing.ts. Any other adventure keeps adventure-preview.tsx.

const label = "font-sans text-2xs font-semibold tracking-label text-accent-200 uppercase"
const hairline = "h-px w-full bg-gradient-to-r from-accent-200/0 via-accent-200/40 to-accent-200/0"
const panel = "rounded-hud border border-accent-200/20 bg-zinc-950/90"
const section = "mx-auto w-full max-w-[1080px] px-6"
const link = "text-white underline decoration-accent-200/40 underline-offset-4 transition-[color,opacity] duration-150 hover:text-accent-200 active:opacity-70"

const pillars: { icon: ReactNode; title: string; text: string }[] = [
  { icon: <ScrollText className="size-5" />, title: "An AI Game Master", text: "It plays everyone you meet and tells what happens next. You are never picking from a menu." },
  { icon: <Dices className="size-5" />, title: "Real 5E Rules", text: "Attacks, checks, conditions and hiding work by the book. The engine keeps the rules." },
  { icon: <Camera className="size-5" />, title: "A 3D Stage", text: "The camera picks a shot for each turn, and a narrator reads the story aloud." },
]

const step = (i: number) => ({ "--i": i }) as CSSProperties

export default function DemoLanding({
  plan,
  settingId,
  landing,
  video,
  spent,
  sponsor,
}: {
  plan: AdventurePlan
  settingId: string
  landing: AdventureLanding
  /** The YouTube id of a gameplay video: the picture of the game on the first screen. */
  video?: string
  /** The site's AI budget for today is spent, so no new game starts in a browser. */
  spent?: boolean
  /** The sponsor paying for free play now, or null for none. */
  sponsor: ShownSponsor | null
}) {
  // With one premade hero there is nothing to choose, so Play carries that hero past the page that asks.
  const hero = plan.premadePlayerCharacters?.length === 1 ? plan.premadePlayerCharacters[0] : null
  const select = `/settings/${settingId}/${plan.id}/character-select`
  const play = hero ? `${select}?hero=${encodeURIComponent(hero.id)}` : select
  const story = [plan.teaser, plan.overview].filter((text, i, all) => text && all.indexOf(text) === i)

  return (
    <GameplayProvider>
      <section className="relative isolate overflow-hidden">
        <Image {...picture(plan.image)} alt="" fill className="-z-10 scale-105 object-cover object-[50%_30%] blur-[3px] brightness-50" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgba(0,0,0,.72),rgba(0,0,0,.2)_60%),linear-gradient(transparent_62%,#000)]" />

        <div className={cn("mx-auto grid w-full max-w-[1240px] gap-x-14 gap-y-7 px-5 pt-20 sm:px-11 lg:pt-28", video && "lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1fr)]", !video && "max-w-3xl text-center")}>
          <div className="enter-rise lg:self-end" style={step(0)}>
            <p className={label}>{landing.label}</p>
            <Heading variant="h1" className="mt-2 text-3xl uppercase sm:mt-3 sm:text-5xl" style={textShadowSpreadLight}>
              {plan.title}
            </Heading>
            <p className="mt-3 font-serif text-lg leading-relaxed text-white sm:mt-5 sm:text-xl">{landing.pitch}</p>
          </div>

          {video && (
            <GameFrame id={video} title={`${plan.title} Gameplay`} caption={landing.caption} className="enter-rise lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-center" />
          )}

          <div className="enter-rise lg:self-start" style={step(1)}>
            {spent ? (
              <div className="flex flex-col items-start gap-6 [&>[data-slot=card]]:mx-0">
                <SponsorBanner sponsor={sponsor} spent />
                <div className="flex flex-wrap items-center gap-4 max-sm:w-full max-sm:flex-col max-sm:items-stretch">
                  <Button variant="epic" size="lg" render={<a href="#host" />}>
                    Host Your Own Game
                  </Button>
                  {video && <WatchGameplay />}
                </div>
              </div>
            ) : (
              <div className={cn("flex flex-wrap items-center gap-x-4 gap-y-3 max-sm:flex-col max-sm:items-stretch", !video && "justify-center")}>
                <PlayDemo href={play} className="px-10" />
                <Button variant="ring" size="lg" render={<Link href="/play/combat" />}>
                  Try Combat Demo
                </Button>
                {video && <WatchGameplay />}
              </div>
            )}
            <ul className={cn("mt-6 flex flex-wrap gap-x-6 gap-y-2 font-sans text-sm text-white/85", !video && "justify-center")}>
              {landing.facts.map((fact) => (
                <li key={fact} className="flex items-center gap-2">
                  <span aria-hidden className="size-1.5 rotate-45 bg-accent-300" />
                  {fact}
                </li>
              ))}
              <li className="flex items-center gap-2">
                <span aria-hidden className="size-1.5 rotate-45 bg-accent-300" />
                <Link href="/vr" className={link}>
                  Try it in VR
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {!spent && (
          <div className="px-5 pt-10 pb-7 sm:pt-12">
            <SponsorBanner sponsor={sponsor} line />
          </div>
        )}
        {spent && <div className="pb-10" />}
      </section>

      <section aria-labelledby="combat-demo-heading" className={cn(section, "pt-14 sm:pt-20")}>
        <div className={cn(panel, "grid items-center gap-x-10 gap-y-6 p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]")}>
          <div>
            <p className={label}>Combat Demo · Level {COMBAT_DEMO_LEVEL} Party · Full Control</p>
            <Heading variant="h2" id="combat-demo-heading" className="mt-2">
              {COMBAT_DEMO_TITLE}
            </Heading>
            <p className="mt-3 font-serif text-base leading-relaxed text-white/85">
              Want to jump straight into a 5E fight with no story setup? Command all four level {COMBAT_DEMO_LEVEL} heroes (Branka, Lyra, Thalbern and Poppen) on a standalone 3D dwarven foundry platform suspended over a molten chasm — rolled initiative from turn one.
            </p>
            <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 font-sans text-xs text-white/75">
              <li className="flex items-center gap-2">
                <span aria-hidden className="size-1.5 rotate-45 bg-accent-300" />
                You run all 4 heroes
              </li>
              <li className="flex items-center gap-2">
                <span aria-hidden className="size-1.5 rotate-45 bg-accent-300" />
                5 foes &amp; pillar cover
              </li>
              <li className="flex items-center gap-2">
                <span aria-hidden className="size-1.5 rotate-45 bg-accent-300" />
                Zero campaign spoilers
              </li>
            </ul>
            <div className="mt-6 flex flex-wrap items-center gap-4">
              {!spent ? (
                <Button variant="epic" render={<Link href="/play/combat" />}>
                  Play Combat Demo
                </Button>
              ) : (
                <Button variant="ring" render={<Link href="/play/combat" />}>
                  View Combat Demo
                </Button>
              )}
              <Link href="/play/combat" className={`font-mono text-xs ${link}`}>
                d20adventures.com/play/combat
              </Link>
            </div>
          </div>
          <Link href="/play/combat" className="group block overflow-hidden rounded-hud border border-accent-200/25 bg-black">
            <img
              src={COMBAT_DEMO_HERO_IMAGE}
              alt="The Iron Forge-Span 3D combat arena showing four heroes facing foes on an octagonal basalt platform over a glowing molten chasm"
              width={1440}
              height={900}
              loading="lazy"
              className="aspect-video w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]"
            />
          </Link>
        </div>
      </section>

      <section aria-labelledby="moments-heading" className={cn(section, "pt-14 sm:pt-20")}>
        <p className={label}>You Type · The Dice Roll · The Game Master Answers</p>
        <Heading variant="h2" id="moments-heading" className="mt-2">
          Three Moments From the Demo
        </Heading>
        <ul className="mt-6 grid gap-6 md:grid-cols-3">
          {landing.moments.map((moment) => (
            <li key={moment.title} className={cn(panel, "flex flex-col overflow-hidden bg-gradient-to-b from-zinc-950/95 to-black")}>
              <div className="relative aspect-[16/10] overflow-hidden">
                <Image {...picture(moment.image, "(min-width: 768px) 340px, 100vw")} alt={moment.alt} fill loading="lazy" className="object-cover" />
                <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/30 to-transparent" />
                <Heading variant="h4" as="h3" className="absolute inset-x-5 bottom-3 text-accent-200" style={textShadowSpreadLight}>
                  {moment.title}
                </Heading>
              </div>
              <div className="flex flex-1 flex-col gap-4 p-5 pt-3">
                <p className="border-l-2 border-accent-200/45 pl-3 font-serif text-base leading-snug text-white italic">
                  “{moment.said}”
                </p>
                {moment.roll ? (
                  <div
                    className={cn(
                      "flex items-center gap-3 rounded-hud border px-3 py-2.5",
                      moment.roll.outcome === "failure"
                        ? "border-red-400/30 bg-red-950/25 text-red-300"
                        : "border-roll-success/35 bg-roll-success/10 text-roll-success"
                    )}
                  >
                    <D20RollIcon value={moment.roll.die} className="size-10 shrink-0" />
                    <div className="min-w-0 font-mono leading-tight">
                      <p className="text-2xs font-semibold tracking-label uppercase">{moment.roll.label}</p>
                      <p className="mt-0.5 text-xs opacity-90">{moment.roll.detail}</p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-3 rounded-hud border border-white/10 bg-white/[0.03] px-3 py-2.5 text-white/70">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.04]">
                      <MessageSquare className="size-4" />
                    </span>
                    <div className="min-w-0 font-mono leading-tight">
                      <p className="text-2xs font-semibold tracking-label uppercase">Roleplay</p>
                      <p className="mt-0.5 text-xs text-white/55">No roll · just talk</p>
                    </div>
                  </div>
                )}
                <p className="font-serif text-sm leading-relaxed text-white/80 sm:text-base">{moment.answer}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className={cn(section, "grid gap-x-14 gap-y-10 pt-14 sm:pt-20", hero && "lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]")}>
        <div>
          <Heading variant="h2">The Story</Heading>
          {story.map((text) => (
            <p key={text} className="mt-4 font-serif text-base leading-relaxed whitespace-pre-line text-white/85 sm:text-lg">
              {text}
            </p>
          ))}
        </div>
        {hero && (
          <div>
            <Heading variant="h2">Your Hero</Heading>
            <div className={cn(panel, "mt-4 grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-4 p-4")}>
              <div className="relative size-26 overflow-hidden rounded-hud border border-accent-200/40">
                {hero.image && <Image {...picture(hero.image, "104px")} alt="" fill loading="lazy" className="object-cover" />}
              </div>
              <div>
                <p className={label}>
                  {hero.race} {hero.archetype}
                </p>
                <Heading variant="h4" as="h3" className="mt-1">
                  {hero.name}
                </Heading>
                {hero.personality && <p className="mt-1.5 font-serif text-sm leading-relaxed text-white/65">{hero.personality}</p>}
              </div>
            </div>
          </div>
        )}
      </section>

      <section className={cn(section, "pt-14 sm:pt-20")}>
        <ul className="grid gap-x-10 gap-y-8 md:grid-cols-3">
          {pillars.map((p) => (
            <li key={p.title} className="border-t border-accent-200/25 pt-5">
              <span aria-hidden className="flex size-10 items-center justify-center rounded-full border border-accent-200/40 bg-accent-200/5 text-accent-200">
                {p.icon}
              </span>
              <Heading variant="h4" as="h3" className="mt-3">
                {p.title}
              </Heading>
              <p className="mt-2 font-serif text-base leading-relaxed text-white/70">{p.text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="vr-demo-heading" className={cn(section, "pt-14 sm:pt-20")}>
        <div className={cn(panel, "grid items-center gap-x-10 gap-y-6 p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]")}>
          <div>
            <p className={label}>WebXR · VR Headset Ready</p>
            <Heading variant="h3" as="h2" id="vr-demo-heading" className="mt-2 flex items-center gap-2.5">
              <Eye className="size-5 text-accent-200" aria-hidden />
              Try It in VR
            </Heading>
            <p className="mt-3 font-serif text-base leading-relaxed text-white/85">
              Have a VR headset? Open this demo right inside any WebXR browser and tap <strong>Enter VR</strong> to walk around the 3D clearing, speak your actions aloud, and roll d20s in life-sized 3D.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-4">
              <Button variant="ring" size="sm" render={<Link href="/vr" />}>
                VR Guide &amp; Controls
              </Button>
              <Link href="/vr/demo" className={`font-mono text-xs ${link}`}>
                d20adventures.com/vr/demo
              </Link>
            </div>
          </div>
          <Link href="/vr" className="group block overflow-hidden rounded-hud border border-accent-200/25 bg-black">
            <img
              src="/images/vr/vr-forest-board.webp"
              alt="Floating tabbed VR gameplay panel inside the Owlbear Forest encounter"
              width={1304}
              height={720}
              loading="lazy"
              className="aspect-video w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]"
            />
          </Link>
        </div>
      </section>

      <section id="host" aria-labelledby="host-heading" className={cn(section, "scroll-mt-24 pt-14 sm:pt-20")}>
        <div className={cn(panel, "grid items-center gap-x-10 gap-y-6 p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]")}>
          <div>
            <Heading variant="h3" as="h2" id="host-heading">
              After the Demo, Host the Rest
            </Heading>
            <p className="mt-3 font-serif text-base leading-relaxed text-white/85">
              This is the first adventure of the Realm of Myr. The others run on your computer in the desktop app, by yourself or with friends who join from the web.
            </p>
            <p className="mt-4 font-sans text-sm text-white/60">
              <Link href="/hosting" className={link}>
                How Hosting Works
              </Link>
            </p>
          </div>
          {/* A phone cannot host, and the prompt is no use there, so it shows from sm up. */}
          <div className="max-sm:hidden">
            <CopyBlock label="Prompt" text={hostPrompt(plan.title)} />
            <p className="mt-3 font-sans text-sm text-white/60">Paste it into an AI coding agent, such as Claude Code or Codex. It installs the app and starts {plan.title}.</p>
          </div>
        </div>
      </section>

      <section className={cn(section, "flex flex-col items-center gap-5 pt-14 pb-24 text-center sm:pt-20")}>
        <div className={hairline} />
        {!spent && (
          <>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <PlayDemo href={play} className="px-12" />
              <Button variant="ring" size="lg" render={<Link href="/play/combat" />}>
                Play Combat Demo
              </Button>
            </div>
            <p className="font-sans text-sm text-white/60">Free in your browser. Sign in to start.</p>
          </>
        )}
      </section>
    </GameplayProvider>
  )
}
