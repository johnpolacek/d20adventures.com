import Link from "next/link"
import type { ReactNode } from "react"
import { kordavosJourney } from "@d20/ui/adventure/kordavos-journey"
import { Button, buttonClassName, buttonStyle } from "@d20/ui/button"
import ImageHeader from "@d20/ui/image-header"
import Image from "@d20/ui/native-image"
import { Camera, Dices, GitBranch, ScrollText, Users } from "@d20/ui/pen-icons"
import { SectionDivider } from "@d20/ui/site"
import { Heading } from "@d20/ui/typography/heading"
import { textShadow } from "@d20/ui/typography/styles"
import { GameplayVideo } from "@/components/views/gameplay-video"
import { partyLabel } from "@/components/views/adventure-preview"
import { CopyBlock } from "@/components/copy-block"
import { REPO, soloPrompt } from "@/lib/host-prompt"
import { headerImage, picture } from "@/lib/images"
import { getCachedSettingAdventures } from "@/lib/setting-cache"
import { getPosts } from "@/lib/updates"
import { getLocalWikiAdventureDefinition } from "@/lib/wiki-adventures/local-runtime"
import type { AdventurePlan } from "@/types/adventure-plan"
import "./home.css"

// What a first visitor reads under the home page's hero: what the game is, a look at it being played, what sets it
// apart, the adventures, the prompt that sets up the solo adventure on their computer, and the ways in. Its facts are About's and How Hosting Works', said shorter.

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

      {/* The featured adventure wears the site's image header from edge to edge, with the intro adventures under it. */}
      {featured && (
        <section aria-labelledby="adventures-heading" className="pb-14 sm:pb-20">
          <div className="container mx-auto flex max-w-5xl flex-wrap items-end justify-between gap-x-6 gap-y-5 px-6 pb-8">
            <div>
              <p className={label}>The Realm of Myr</p>
              <Heading variant="h2" id="adventures-heading" className="home-heading mt-2">
                Adventures to Play
              </Heading>
            </div>
            <Button variant="epic" size="sm" render={<Link href={`/settings/${SETTING}`} />}>
              Explore the Realm
            </Button>
          </div>
          <Link href={`/settings/${SETTING}/${featured.id}`} className="group relative block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400">
            <ImageHeader {...headerImage(featured.image)} title={featured.title} subtitle="Featured Adventure" imageAlt="" variant="semicompact" sizeClassName="max-h-[40rem]" topBorder lazy />
            <span className="relative z-10 -mt-16 flex flex-col items-center px-6 text-center sm:-mt-20">
              <span className="block max-w-xl font-serif text-base leading-relaxed text-balance text-white/90 sm:text-lg" style={textShadow}>
                {featured.id === kordavosJourney.featuredId ? kordavosJourney.featuredTeaser : featured.teaser}
              </span>
              <span className="mt-3 font-mono text-3xs tracking-label text-white/75 uppercase">{partyLabel(featured.party)}</span>
              <span className={buttonClassName("ring", "sm", "pointer-events-none mt-5 group-hover:border-action-200/70 group-hover:bg-action-950/60")} style={buttonStyle("ring", "sm")}>
                View Adventure
              </span>
            </span>
          </Link>
          {intros.length > 0 && (
            <div className="mx-auto mt-10 max-w-xl px-6">
              <SectionDivider>Intro Adventures</SectionDivider>
              <ul className="mt-3 grid grid-cols-2 gap-3 sm:gap-5">
                {intros.map((a) => {
                  const demo = getLocalWikiAdventureDefinition(SETTING, a.id)?.demo
                  return (
                    <li key={a.id}>
                      <Link
                        href={`/settings/${SETTING}/${a.id}`}
                        className="group relative block aspect-square overflow-hidden rounded-lg border border-white/15 bg-black shadow-float transition-[border-color,scale] duration-200 ease-out hover:border-accent-300/70 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
                      >
                        <Image {...picture(a.image, "(min-width: 640px) 260px, 50vw")} alt="" fill loading="lazy" className="object-cover object-[45%_0] transition-transform duration-700 ease-out group-hover:scale-105" />
                        <span aria-hidden className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black via-black/60 to-transparent" />
                        {demo && <span className="absolute top-2 left-2 rounded bg-accent-500/90 px-2 py-1 font-mono text-3xs font-semibold text-black">Play in Browser</span>}
                        <span className="absolute inset-x-0 bottom-0 block p-3 sm:p-4">
                          <span className="block font-display text-base leading-tight text-balance text-white sm:text-lg" style={textShadow}>
                            {a.title}
                          </span>
                          <span className="mt-1.5 block font-mono text-3xs tracking-label text-white/70 uppercase">{partyLabel(a.party)}</span>
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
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
