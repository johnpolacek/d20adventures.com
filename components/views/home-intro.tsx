import Link from "next/link"
import type { ReactNode } from "react"
import { Button } from "@d20/ui/button"
import Image from "@d20/ui/native-image"
import { Camera, Dices, Github, ScrollText, Users } from "@d20/ui/pen-icons"
import { Heading } from "@d20/ui/typography/heading"
import { textShadow } from "@d20/ui/typography/styles"
import { GameplayVideo } from "@/components/views/gameplay-video"
import { partyLabel } from "@/components/views/adventure-preview"
import { REPO } from "@/lib/host-prompt"
import { picture } from "@/lib/images"
import { getCachedSettingAdventures } from "@/lib/setting-cache"
import { getPosts } from "@/lib/updates"
import { getLocalWikiAdventureDefinition } from "@/lib/wiki-adventures/local-runtime"
import type { AdventurePlan } from "@/types/adventure-plan"
import "./home.css"

// What a first visitor reads under the home page's hero: what the game is, a look at it being played, what sets it
// apart, the adventures, and the ways in. Its facts are About's and How Hosting Works', said shorter.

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
            <GameplayVideo id={video.id} title={`D20 Adventures ${video.title}`} />
            <figcaption className="mt-4 text-center font-sans text-sm text-white/60">
              The Midnight Summons, the solo demo.{" "}
              <Link href={`/updates/${video.slug}`} className={`${link} max-sm:mt-1 max-sm:inline-block`}>
                What’s New in This Clip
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

      {list.length > 0 && (
        <section aria-labelledby="adventures-heading" className="container mx-auto max-w-5xl px-6 pb-14 sm:pb-20">
          <div className={hairline} />
          <div className="mt-12 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 sm:mt-16">
            <div>
              <p className={label}>The Realm of Myr</p>
              <Heading variant="h2" id="adventures-heading" className="home-heading mt-2">
                Adventures to Play
              </Heading>
            </div>
            <Link href={`/settings/${SETTING}`} className={`${link} font-sans text-sm`}>
              Explore the Realm
            </Link>
          </div>
          <ul className="mt-6 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {list.map((a) => {
              const demo = getLocalWikiAdventureDefinition(SETTING, a.id)?.demo
              return (
                <li key={a.id}>
                  <Link
                    href={`/settings/${SETTING}/${a.id}`}
                    className="group relative block aspect-[3/4] overflow-hidden rounded-lg border border-white/15 bg-black shadow-float transition-[border-color,scale] duration-200 ease-out hover:border-accent-300/70 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-400"
                  >
                    <Image {...picture(a.image, "(min-width: 1024px) 240px, 50vw")} alt="" fill loading="lazy" className="object-cover transition-transform duration-700 ease-out group-hover:scale-105" />
                    <span aria-hidden className="absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-t from-black via-black/70 to-transparent" />
                    {demo && <span className="absolute top-2 left-2 rounded bg-accent-500/90 px-2 py-1 font-mono text-3xs font-semibold text-black">Play in Browser</span>}
                    <span className="absolute inset-x-0 bottom-0 block p-3 sm:p-4">
                      <span className="block font-display text-base leading-tight text-white sm:text-lg" style={textShadow}>
                        {a.title}
                      </span>
                      <span className="mt-1.5 block font-mono text-3xs tracking-label text-white/70 uppercase">{partyLabel(a.party)}</span>
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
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
            <Github className="size-4" />
            View on GitHub
          </Button>
        </div>
      </section>
    </div>
  )
}
