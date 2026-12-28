import { Button } from "@d20/ui/button"
import Image from "@d20/ui/native-image"
import { Heading } from "@d20/ui/typography/heading"
import { textShadowSpreadLight } from "@d20/ui/typography/styles"
import Link from "next/link"
import type { CSSProperties, ReactNode } from "react"
import type { ShownSponsor } from "@/convex/sponsors"
import { SponsorBanner } from "@/components/sponsors/sponsor-banner"
import { PlayLink } from "@/components/views/demo-gameplay"
import { VideoPoster } from "@/components/views/video-poster"
import { COMBAT_DEMO_LEVEL, COMBAT_DEMO_TITLE } from "@/lib/combat-demo"
import { IMAGE_HOST } from "@/lib/config"
import "./demo-doors.css"

// /demo: the two games a stranger can play in a browser, side by side on the first screen, then the gameplay video.
// It says as little as it can. The story, its hero and three moments of play are on the adventure's own page
// (demo-landing.tsx).

const label = "font-sans text-2xs font-semibold tracking-label text-accent-200 uppercase"
const link = "text-white underline decoration-accent-200/40 underline-offset-4 transition-[color,opacity] duration-150 hover:text-accent-200 active:opacity-70"

const step = (i: number) => ({ "--i": i }) as CSSProperties

/** One of this page's pictures, stills of the game kept in the bucket under images/updates/demo, at each width made. */
const still = (name: string, widths: [number, number], sizes: string) => {
  const at = (w: number) => `${IMAGE_HOST}/images/updates/demo/${name}.${w}.webp`
  return { src: at(widths[1]), srcSet: widths.map((w) => `${at(w)} ${w}w`).join(", "), sizes }
}
// A door is taller than its picture's shape, so the picture is drawn as wide as the screen's height asks.
const doorSizes = "(min-width: 768px) max(50vw, 137vh), 110vw"

type Door = {
  demo: "story" | "combat"
  href: string
  facts: string
  title: string
  line: string
  play: string
  picture: { src: string; srcSet: string; sizes: string }
  alt: string
}

function DoorPanel({ door, spent, i }: { door: Door; spent?: boolean; i: number }) {
  const picture = <Image {...door.picture} alt={door.alt} priority />
  // The story starts from here, so it signs a visitor in on the way. The battle has a page of its own that does.
  const Way = door.demo === "story" ? PlayLink : Link
  return (
    <article className="demo-door" data-demo={door.demo}>
      <div className="demo-door-picture">
        {/* The button below says where this goes, so the keyboard and a screen reader skip the picture. */}
        {spent ? (
          picture
        ) : (
          <Way href={door.href} tabIndex={-1} aria-hidden className="block size-full">
            {picture}
          </Way>
        )}
      </div>
      <div className="enter-rise flex flex-col items-center" style={step(i)}>
        <p className={label}>{door.facts}</p>
        <Heading variant="h2" className="mt-1.5 text-xl text-balance sm:text-2xl lg:text-3xl" style={textShadowSpreadLight}>
          {door.title}
        </Heading>
        <p className="mt-1.5 font-serif text-base text-balance text-white/90 max-md:hidden">{door.line}</p>
        {!spent && (
          <Button variant="epic" className="mt-3.5 max-md:border-[3px] max-md:px-6 max-md:py-2 max-md:text-sm md:mt-6" render={<Way href={door.href} />}>
            {door.play}
          </Button>
        )}
      </div>
    </article>
  )
}

export default function DemoDoors({
  title,
  storyHref,
  video,
  spent,
  sponsor,
}: {
  /** The story demo's title. */
  title: string
  storyHref: string
  /** The YouTube id of a gameplay video. */
  video?: string
  /** The site's AI budget for today is spent, so no new game starts in a browser. */
  spent?: boolean
  /** The sponsor paying for free play now, or null for none. */
  sponsor: ShownSponsor | null
}) {
  const doors: Door[] = [
    {
      demo: "story",
      href: storyHref,
      facts: "Solo · About 15 Minutes",
      title,
      line: "An old friend calls you to the standing stones.",
      play: "Play the Story",
      picture: still("story", [960, 1920], doorSizes),
      alt: "Thalbern the ranger creeping along a dark forest trail",
    },
    {
      demo: "combat",
      href: "/play/combat",
      facts: `Four Heroes · Level ${COMBAT_DEMO_LEVEL}`,
      title: COMBAT_DEMO_TITLE,
      line: "Command the whole party. Roll initiative now.",
      play: "Play the Battle",
      picture: still("combat", [1080, 2160], doorSizes),
      alt: "Four heroes facing their foes on a stone platform over molten rock",
    },
  ]

  return (
    <>
      <section className="demo-doors" data-spent={spent || undefined}>
        <div className="demo-doors-head px-5 pt-5 pb-3.5 text-center md:pt-9 md:pb-20">
          <Heading variant="h1" className="text-2xl text-balance text-white sm:text-4xl" style={textShadowSpreadLight}>
            Play Free in Your Browser
          </Heading>
          <p className="mt-1.5 font-serif text-base text-balance text-white/90">An AI Game Master, real 5E rules and a 3D stage.</p>
        </div>
        <DoorPanel door={doors[0]} spent={spent} i={0} />
        <span aria-hidden className="demo-seam" />
        <DoorPanel door={doors[1]} spent={spent} i={1} />
        {spent && (
          <div className="flex flex-col items-center justify-center gap-x-8 gap-y-5 px-5 pt-4 pb-8 md:col-span-2 md:flex-row [&>[data-slot=card]]:mx-0">
            <SponsorBanner sponsor={sponsor} spent />
            <Button variant="ring" render={<Link href="/hosting" />}>
              Host Your Own Game
            </Button>
          </div>
        )}
      </section>

      {video && (
        <Band className="pt-12 sm:pt-18">
          <Heading variant="h2" className="mb-5 text-center">
            Watch It Played
          </Heading>
          <VideoPoster id={video} title={`${title} Gameplay`} poster={still("video", [960, 1920], "(min-width: 1130px) 1080px, calc(100vw - 32px)")} />
        </Band>
      )}

      <Band className="flex flex-col items-center gap-6 pt-14 pb-16">
        <div aria-hidden className="h-px w-full brass-rule opacity-45" />
        <ul className="flex flex-wrap justify-center gap-x-10 gap-y-3 font-sans text-sm">
          <li>
            <Link href="/vr" className={link}>
              Try It in VR
            </Link>
          </li>
          {!spent && (
            <li>
              <Link href="/hosting" className={link}>
                Host Your Own Game
              </Link>
            </li>
          )}
        </ul>
        {!spent && <SponsorBanner sponsor={sponsor} line />}
      </Band>
    </>
  )
}

function Band({ className, children }: { className: string; children: ReactNode }) {
  return (
    <section className="mx-auto w-full max-w-[1112px] px-4">
      <div className={className}>{children}</div>
    </section>
  )
}
