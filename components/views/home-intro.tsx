import Link from "next/link"
import type { ReactNode } from "react"
import { kordavosJourney } from "@d20/ui/adventure/kordavos-journey"
import { Button, buttonClassName, buttonStyle } from "@d20/ui/button"
import Image from "@d20/ui/native-image"
import { Camera, Dices, GitBranch, ScrollText, Users } from "@d20/ui/pen-icons"
import { Heading } from "@d20/ui/typography/heading"
import { textShadow } from "@d20/ui/typography/styles"
import { GameplayVideo } from "@/components/views/gameplay-video"
import { partyLabel } from "@/components/views/adventure-preview"
import { CopyBlock } from "@/components/copy-block"
import { COMBAT_DEMO_HERO_IMAGE, COMBAT_DEMO_TITLE } from "@/lib/combat-demo"
import { learnPrompt, REPO, soloPrompt } from "@/lib/host-prompt"
import { picture } from "@/lib/images"
import { getCachedSettingAdventures } from "@/lib/setting-cache"
import { getPosts } from "@/lib/updates"
import { getLocalWikiAdventureDefinition } from "@/lib/wiki-adventures/local-runtime"
import type { AdventurePlan } from "@/types/adventure-plan"
import "./home.css"

// What a first visitor reads under the home page's hero: what the game is, a prompt to learn about hosting, a look at it being
// played, what sets it apart, the adventures, the prompt that sets up the solo adventure on their computer, and the ways in. Its facts are About's and How Hosting Works', said shorter.

const SETTING = "realm-of-myr"

const hairline = "h-px w-full bg-gradient-to-r from-accent-200/0 via-accent-200/40 to-accent-200/0"
const label = "font-display text-xs font-bold tracking-label text-accent-200/80 uppercase sm:text-sm"
const prose = "font-serif text-base leading-relaxed text-white/80 sm:text-lg"
const link = "text-white underline decoration-accent-200/40 underline-offset-4 transition-[color,opacity] duration-150 hover:text-accent-200 active:opacity-70"

const pillars: { icon: ReactNode; title: string; text: string }[] = [
  {
    icon: <ScrollText className="size-6" />,
    title: "An AI Game Master",
    text: "Say what your hero does in your own words. The Game Master plays everyone you meet and tells what happens next.",
  },
  {
    icon: <Dices className="size-6" />,
    title: "Real 5E Rules",
    text: "Attacks, spells, conditions and hiding work by the book. The engine keeps the rules, and the Game Master has to follow them.",
  },
  {
    icon: <Camera className="size-6" />,
    title: "A 3D Stage",
    text: "The camera picks a shot for each turn, a narrator reads the story aloud, and the Owlbear growls.",
  },
  {
    icon: <Users className="size-6" />,
    title: "Solo or With Friends",
    text: "Play the solo demo in your browser. Or host your own game on your computer with your own AI, by yourself or with friends who join from the web.",
  },
]

// What the prompt does once it is pasted, in the order it happens.
const steps = [
  "Paste the prompt into Claude Code, Codex or another coding agent.",
  "It checks your computer and installs the desktop app.",
  "It walks you through the clicks, one at a time, to your first scene.",
]

/** The newest gameplay post's video: its YouTube id, and the post it came from. */
async function latestGameplay() {
  const posts = await getPosts().catch(() => [])
  for (const post of posts) {
    if (!post.slug.startsWith("gameplay-")) continue
    const id = post.body.match(/youtube(?:-nocookie)?\.com\/embed\/([\w-]+)/)?.[1]
    if (id) return { id, slug: post.slug, title: post.title }
  }
  return null
}

/** The setting's published adventures as a newcomer should meet them: the one played in a browser first, the big one last. */
async function adventures() {
  const all = (await getCachedSettingAdventures(SETTING).catch(() => [] as AdventurePlan[])).filter((a) => !a.draft)
  const rank = (a: AdventurePlan) => {
    const def = getLocalWikiAdventureDefinition(SETTING, a.id)
    return def?.demo ? 0 : def?.featured ? 2 : 1
  }
  return all.map((a, i) => ({ a, i })).sort((x, y) => rank(x.a) - rank(y.a) || x.i - y.i).map(({ a }) => a)
}

export default async function HomeIntro({ demoHref }: { demoHref: string }) {
  const [video, list] = await Promise.all([latestGameplay(), adventures()])
  const featured = list.find((a) => getLocalWikiAdventureDefinition(SETTING, a.id)?.featured) ?? list.at(-1)
  const intros = list.filter((a) => a !== featured)
  const solo = list.find((a) => getLocalWikiAdventureDefinition(SETTING, a.id)?.demo)

  return (
    <div className="home-ground">
      <section id="about" aria-labelledby="about-heading" className="container mx-auto max-w-5xl scroll-mt-16 px-6 pt-4 sm:scroll-mt-32 pb-14 sm:pt-8 sm:pb-20">
        <div className="mx-auto max-w-3xl text-center">
          <p className={label}>Free and Open Source</p>
          <Heading variant="h1" as="h2" id="about-heading" className="home-heading mt-3 text-3xl sm:text-5xl">
            Tabletop Adventures With an AI Game Master
          </Heading>
          <p className={`${prose} mt-6`}>
            D20 Adventures is a fantasy RPG that plays by 5E rules, inspired by Baldur’s Gate 3. You say what your hero does, the dice roll, and the Game Master tells the story on a 3D stage.
          </p>
          {/* A phone cannot host, so the prompt shows from sm up. */}
          <div className="mt-8 max-sm:hidden">
            <CopyBlock label="Prompt to Learn About Hosting" text={learnPrompt()} />
            <p className="mt-3 font-sans text-sm text-white/60">
              Paste this into Claude Code, Codex or another coding agent. It explains how hosting works before anything is installed.{" "}
              <Link href="/hosting" className={`${link} whitespace-nowrap`}>
                How Hosting Works
              </Link>
            </p>
          </div>
        </div>

        {video && (
          <figure id="gameplay" className="mx-auto mt-10 max-w-4xl scroll-mt-20 sm:mt-14 sm:scroll-mt-36">
            <GameplayVideo id={video.id} title={video.title} />
            <figcaption className="mt-4 text-center font-sans text-sm text-white/60">
              The Midnight Summons, the solo demo.{" "}
              <Link href={`/updates/${video.slug}`} className={`${link} max-sm:mt-1 max-sm:inline-block`}>
                About This Clip
              </Link>
            </figcaption>
          </figure>
        )}

        <ul className="mt-14 grid gap-x-12 gap-y-10 sm:mt-20 sm:grid-cols-2">
          {pillars.map((p) => (
            <li key={p.title} className="flex gap-4 sm:gap-5">
              <span aria-hidden className="mt-0.5 flex size-12 shrink-0 items-center justify-center rounded-full border border-accent-200/40 bg-accent-200/5 text-accent-200">
                {p.icon}
              </span>
              <div>
                <Heading variant="h3">{p.title}</Heading>
                <p className={`${prose} mt-2`}>{p.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* The intro adventures on the left, then the featured one: a painting that runs off the right of the window and
          fades into the page beside them. On a phone they stack in the same order. */}
      {featured && (
        <section aria-labelledby="adventures-heading" className="relative mb-14 overflow-clip pt-10 sm:mb-20 min-[860px]:min-h-[45rem] min-[860px]:py-14">
          <div className="mx-auto max-w-[76rem] px-6">
            <div className="relative z-10 min-[860px]:w-[24.5rem] min-[860px]:max-w-[36%]">
              <p className={label}>The Realm of Myr</p>
              <Heading variant="h2" id="adventures-heading" className="home-heading mt-2">
                Adventures to Play
              </Heading>
              {intros.length > 0 && (
                <>
                  <h3 className={`${label} mt-8 min-[860px]:mt-10`}>Intro Adventures</h3>
                  <ul className="mt-4 grid gap-6">
                    {intros.map((a) => (
                      <li key={a.id}>
                        <IntroAdventure adventure={a} />
                      </li>
                    ))}
                    <li>
                      <CombatDemoCard />
                    </li>
                  </ul>
                </>
              )}
              <Button variant="epic" size="sm" className="mt-9" render={<Link href={`/settings/${SETTING}`} />}>
                Explore the Realm
              </Button>
            </div>
          </div>
          <Link
            href={`/settings/${SETTING}/${featured.id}`}
            className="group relative mt-10 block aspect-[4/5] max-h-[45rem] w-full focus-visible:outline-none min-[860px]:absolute min-[860px]:inset-y-0 min-[860px]:right-0 min-[860px]:mt-0 min-[860px]:aspect-auto min-[860px]:max-h-none min-[860px]:w-[68%]"
          >
            <span aria-hidden className="home-gate absolute inset-0 overflow-hidden">
              {/* The painting is drawn wider than its place, which is taller than it is. */}
              <Image {...picture(featured.image, "(min-width: 860px) max(100vw, 1450px), 225vw")} alt="" fill loading="lazy" className="object-cover object-top transition-transform duration-700 ease-out group-hover:scale-[1.03]" />
              <span className="home-gate-shade absolute inset-0" />
            </span>
            <span className="absolute inset-x-0 bottom-0 block px-6 pb-4 min-[860px]:left-[24%] min-[860px]:pr-12 min-[860px]:pb-14 min-[860px]:pl-0">
              <span className={`${label} block`} style={textShadow}>
                Featured Adventure
              </span>
              <span className="mt-2 block font-display text-3xl leading-tight font-bold text-balance text-accent-300 lg:text-5xl" style={textShadow}>
                {featured.title}
              </span>
              <span className="mt-3 block max-w-xl font-serif text-base leading-relaxed text-pretty text-white/90 sm:text-lg" style={textShadow}>
                {featured.id === kordavosJourney.featuredId ? kordavosJourney.featuredTeaser : featured.teaser}
              </span>
              <span className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
                <span
                  className={buttonClassName("ring", "sm", "pointer-events-none group-hover:border-action-200/70 group-hover:bg-action-950/60 group-focus-visible:ring-2 group-focus-visible:ring-primary-400")}
                  style={buttonStyle("ring", "sm")}
                >
                  View Adventure
                </span>
                <span className="font-mono text-3xs tracking-label text-white/75 uppercase">{partyLabel(featured.party)}</span>
              </span>
            </span>
          </Link>
        </section>
      )}

      {/* VR showcase band */}
      <section aria-labelledby="vr-home-heading" className="container mx-auto max-w-5xl px-6 pb-14 sm:pb-20">
        <div className={hairline} />
        <div className="mt-12 grid items-center gap-x-12 gap-y-8 sm:mt-16 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <div>
            <p className={label}>WebXR · Any VR Headset</p>
            <Heading variant="h2" id="vr-home-heading" className="home-heading mt-2">
              Step Inside the Stage in VR
            </Heading>
            <p className={`${prose} mt-4`}>
              Open the solo demo or a friend’s hosted table straight in your headset’s browser — no app store download. Walk freely around the 3D set, roll d20s, and speak your hero’s actions aloud.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-4">
              <Button variant="ring" size="sm" render={<Link href="/vr" />}>
                Play in VR
              </Button>
              <Link href="/vr/demo" className={`font-mono text-xs ${link}`}>
                d20adventures.com/vr/demo
              </Link>
            </div>
          </div>
          <Link
            href="/vr"
            className="group block overflow-hidden rounded-lg border border-accent-200/20 bg-black/60 shadow-float transition-[border-color] duration-200 hover:border-accent-200/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
          >
            <img
              src="/images/vr/vr-hero.webp"
              alt="A modern player in a VR headset standing in the middle of a classic tabletop RPG battle at the gates of Kordavos"
              width={1600}
              height={900}
              loading="lazy"
              className="aspect-video w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]"
            />
          </Link>
        </div>
      </section>

      {/* A phone cannot host, and the prompt is no use there, so it shows from sm up. */}
      {solo && (
        <section id="host" aria-labelledby="host-heading" className="container mx-auto max-w-5xl scroll-mt-16 px-6 pb-14 max-sm:hidden sm:scroll-mt-32 sm:pb-20">
          <div className={hairline} />
          <div className="mt-12 grid items-center gap-x-14 gap-y-10 sm:mt-16 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
            <div>
              <p className={label}>On Your Computer</p>
              <Heading variant="h2" id="host-heading" className="home-heading mt-2">
                Let Your AI Set the Table
              </Heading>
              <p className={`${prose} mt-4`}>
                Play {solo.title} in the desktop app, with your own AI as the Game Master. One prompt sets it all up.
              </p>
              <ol className="mt-7 space-y-4">
                {steps.map((text, i) => (
                  <li key={text} className="flex items-baseline gap-4">
                    <span aria-hidden className="flex size-8 shrink-0 items-center justify-center self-start rounded-full border border-accent-200/40 bg-accent-200/5 font-display text-sm text-accent-200">
                      {i + 1}
                    </span>
                    <span className="font-serif text-base leading-relaxed text-white/80">{text}</span>
                  </li>
                ))}
              </ol>
            </div>
            <div>
              <CopyBlock label="Prompt" text={soloPrompt(solo.title)} />
              <p className="mt-4 font-sans text-sm text-white/60">
                The app is free, for Mac, Linux and Windows. No account needed to play solo.{" "}
                <Link href="/hosting" className={`${link} whitespace-nowrap`}>
                  How Hosting Works
                </Link>
              </p>
            </div>
          </div>
        </section>
      )}

      <section aria-labelledby="start-heading" className="container mx-auto max-w-3xl px-6 pb-20 text-center sm:pb-28">
        <div className={hairline} />
        <Heading variant="h2" id="start-heading" className="home-heading mt-12 sm:mt-16">
          Roll for Initiative
        </Heading>
        <p className={`${prose} mx-auto mt-4 max-w-xl`}>
          It’s free, and it’s in alpha, so expect some rough edges. The code is AGPL-3.0, and you can{" "}
          <Link href="/hosting" className={link}>
            host your own games
          </Link>
          .
        </p>
        <div className="mt-9 flex flex-col items-center justify-center gap-5 sm:flex-row sm:gap-6">
          <Button variant="epic" render={<Link href={demoHref} />}>
            Play the Solo Demo
          </Button>
          <Button variant="ring" render={<Link href="/play/combat" />}>
            Try the Combat Demo
          </Button>
          <Button variant="ring" render={<Link href="/playtest" />}>
            Host Your Own Game
          </Button>
        </div>
        <div className="mt-7">
          <Button variant="caps" size="sm" render={<a href={REPO} target="_blank" rel="noopener noreferrer" />}>
            <GitBranch className="size-4" />
            View on GitHub
          </Button>
        </div>
      </section>
    </div>
  )
}

/** Standalone browser combat skirmish: jump straight into rolled initiative running all four heroes. */
function CombatDemoCard() {
  return (
    <Link href="/play/combat" className="group grid grid-cols-[7.2rem_minmax(0,1fr)] items-center gap-5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400 focus-visible:ring-offset-4 focus-visible:ring-offset-black">
      <span className="relative block aspect-square overflow-hidden rounded-lg border border-white/15 bg-black shadow-float transition-[border-color,scale] duration-200 ease-out group-hover:border-accent-300/70 group-active:scale-[0.98]">
        <img src={COMBAT_DEMO_HERO_IMAGE} alt="" loading="lazy" className="size-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105" />
      </span>
      <span className="block">
        <span className="mb-2 inline-block rounded bg-accent-500/90 px-2 py-1 font-mono text-3xs font-semibold text-black">Combat Demo</span>
        <span className="block font-display text-lg leading-tight text-balance text-white transition-colors duration-150 group-hover:text-accent-200" style={textShadow}>
          {COMBAT_DEMO_TITLE}
        </span>
        <span className="mt-1.5 block font-mono text-3xs tracking-label text-white/70 uppercase">4 Level 3 Heroes · You Run All 4</span>
        <span className="mt-2 block font-serif text-sm leading-normal text-pretty text-white/80" style={textShadow}>
          Jump straight into rolled initiative against the Covenant and the temple’s dead.
        </span>
      </span>
    </Link>
  )
}

/** A short adventure that leads into the featured one: a small painting beside its words. */
function IntroAdventure({ adventure: a }: { adventure: AdventurePlan }) {
  const demo = getLocalWikiAdventureDefinition(SETTING, a.id)?.demo
  return (
    <Link href={`/settings/${SETTING}/${a.id}`} className="group grid grid-cols-[7.2rem_minmax(0,1fr)] items-center gap-5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400 focus-visible:ring-offset-4 focus-visible:ring-offset-black">
      <span className="relative block aspect-square overflow-hidden rounded-lg border border-white/15 bg-black shadow-float transition-[border-color,scale] duration-200 ease-out group-hover:border-accent-300/70 group-active:scale-[0.98]">
        {/* A wide painting cropped square is drawn at about 1.8 times its place. */}
        <Image {...picture(a.image, "240px")} alt="" fill loading="lazy" className="object-cover object-[45%_0] transition-transform duration-700 ease-out group-hover:scale-105" />
      </span>
      <span className="block">
        {demo && <span className="mb-2 inline-block rounded bg-accent-500/90 px-2 py-1 font-mono text-3xs font-semibold text-black">Play in Browser</span>}
        <span className="block font-display text-lg leading-tight text-balance text-white transition-colors duration-150 group-hover:text-accent-200" style={textShadow}>
          {a.title}
        </span>
        <span className="mt-1.5 block font-mono text-3xs tracking-label text-white/70 uppercase">{partyLabel(a.party)}</span>
        <span className="mt-2 block font-serif text-sm leading-normal text-pretty text-white/80" style={textShadow}>
          {kordavosJourney.chapter(a.id)?.teaser ?? a.teaser}
        </span>
      </span>
    </Link>
  )
}
