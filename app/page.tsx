import type { Metadata } from "next"
import RedirectHandler from "@/components/nav/redirect-handler"
import { textShadowSpreadLight } from "@d20/ui/typography/styles"
import Image from "@d20/ui/native-image"
import { ChevronDown } from "@d20/ui/pen-icons"
import HomeAdventure from "@/components/views/home-adventure"
import HomeCta from "@/components/views/playtester-cta"
import HomeIntro from "@/components/views/home-intro"
import { preload } from "react-dom"
import { served } from "@/lib/served"
import { REALM_ART } from "@/app/playtest/realm-art"
import { demoAdventure } from "@/lib/wiki-adventures/local-runtime"

const SETTING = "realm-of-myr"

// The tab and a search result say what the game is. Share cards keep the site's own title and line (app/layout.tsx).
export const metadata: Metadata = { title: "D20 Adventures: A Free, Open Source 5E RPG With an AI Game Master" }

export default function HomePage() {
  // Become a Playtester leads to a page painted with the realm, so it is fetched now and is there when that page opens.
  preload(served(REALM_ART), { as: "image", fetchPriority: "low" })
  const demo = demoAdventure(SETTING)
  const demoHref = demo ? `/settings/${SETTING}/${demo.planId}` : "/playtest"
  return (
    <>
      <RedirectHandler />
      {/* Fades out while the playtest page it leads to is on its way (Leaving, in the button). */}
      <div className="home transition-opacity duration-300 ease-out has-[[data-leaving]]:pointer-events-none has-[[data-leaving]]:opacity-0">
        {/* The hero fills the screen a phone really shows (svh), and never grows shorter than its words need. On a short
            laptop screen the D20 sets smaller and the block sits lower, so the die keeps its face. A phone on its side
            gets one screen of it (home.css). */}
        <div className="home-hero flex min-h-[max(calc(100svh-2.5rem),100vw,30rem)] sm:min-h-[max(calc(89svh+2rem),36rem)] [@media(max-height:719px)]:lg:min-h-[max(100svh,36rem)] flex-col relative overflow-hidden bg-[#010104]">
          <HomeAdventure>
            <h1 className="home-title text-4xl sm:text-6xl font-display text-center w-full mt-18 sm:mt-[8.75rem] [@media(max-height:719px)]:lg:mt-28 fade-in delay-100 relative z-10" style={textShadowSpreadLight}>
              <span className="sr-only">Experience the Thrill of the D20</span>
              <span aria-hidden="true">
                <span className="block sm:inline">EXpeRienCe</span> <span className="inline-block scale-75 sm:scale-90 -mx-2 sm:mx-0">tHe</span> Thrill
              </span>
            </h1>
            <div className="home-block flex flex-col items-center justify-center absolute bottom-1 w-full z-10 px-5">
              <h2 aria-hidden="true" className="home-of text-lg sm:text-2xl font-bold font-display text-center w-full fade-in delay-[180ms] relative z-10" style={textShadowSpreadLight}>
                Of tHe
              </h2>
              <h2 aria-hidden="true" className="home-of text-6xl sm:text-9xl [@media(max-height:719px)]:lg:text-8xl font-display text-center w-full fade-in delay-[260ms] relative z-10 -mt-1 sm:-mt-4" style={textShadowSpreadLight}>
                D20
              </h2>
              {/* What the game is, for someone who has never heard of it. */}
              <p className="fade-in delay-[300ms] relative z-10 mt-2 sm:mt-2 mb-3 sm:mb-4 max-w-[21rem] sm:max-w-xl lg:max-w-none text-center font-serif text-[0.9375rem] sm:text-lg leading-snug text-white text-balance" style={textShadowSpreadLight}>
                A free, open source 5E RPG with an AI Game Master. Play solo in your browser, or host a table for your friends.
              </p>
              <HomeCta demoHref={demoHref} />
              <a href="#about" aria-label="What Is D20 Adventures?" className="home-cue fade-in delay-[420ms] mt-3 sm:mt-4 [@media(max-height:719px)]:lg:mt-3 flex size-10 items-center justify-center rounded-full text-white/70 transition-[color,opacity] duration-150 hover:text-white active:opacity-70">
                <ChevronDown className="size-6" />
              </a>
            </div>
          </HomeAdventure>
          <div aria-hidden className="home-art pointer-events-none absolute inset-x-0 top-0 h-[max(100svh,100vw,30rem)] lg:h-[max(100svh,36rem)]">
            <Image className="object-cover fade-in" fill={true} priority src={served("/images/app/backgrounds/d20-hero.webp")} alt="" />
          </div>
          {/* The painting melts into the ground of what follows. */}
          <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-[#010104] via-[#010104]/70 to-transparent" />
        </div>
        <HomeIntro demoHref={demoHref} />
      </div>
    </>
  )
}
