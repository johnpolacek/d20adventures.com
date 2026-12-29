import Image from "@d20/ui/native-image"
import { Heading } from "@d20/ui/typography/heading"
import { textShadow, textShadowSpreadLight } from "@d20/ui/typography/styles"
import Link from "next/link"
import type { ReactNode } from "react"
import { ContinueSetup } from "@/components/views/continue-setup"
import { picture } from "@/lib/images"
import { cn } from "@/lib/utils"
import type { AdventurePlan } from "@/types/adventure-plan"

// The page after the web demo: the next adventure and who is in it, how to play it on this computer or what a phone can
// do instead (continue-setup.tsx), and what it costs. The hero of the demo comes first and in gold.

const DEMO_HERO = "thalbern"
const link = "underline decoration-accent-200/40 underline-offset-4 transition-colors duration-150 hover:text-accent-200"

export default function ContinueAdventure({
  plan,
  settingId,
  line,
  prompt,
  signedIn,
  handheld,
}: {
  plan: AdventurePlan
  settingId: string
  line: string
  prompt: string
  signedIn: boolean
  /** What the request said of the device. The browser knows better, and settles it. */
  handheld: boolean
}) {
  const heroes = [...(plan.premadePlayerCharacters ?? [])].filter((h) => h.image).sort((a, b) => Number(b.id === DEMO_HERO) - Number(a.id === DEMO_HERO))
  return (
    <div className="pb-20">
      <section className="relative isolate overflow-hidden px-4 pt-24 pb-36 text-center text-balance sm:pt-28">
        <Image {...picture(plan.image)} alt="" fill className="-z-10 object-cover object-[50%_45%]" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-[linear-gradient(rgba(0,0,0,.45),rgba(0,0,0,.3)_40%,#000)]" />
        <p className="font-sans text-2xs font-semibold tracking-label text-accent-200 uppercase">The Story Continues</p>
        <Heading variant="h1" className="mt-2 text-4xl sm:text-6xl" style={textShadowSpreadLight}>
          {plan.title}
        </Heading>
        <p className="mx-auto mt-3 max-w-xl font-serif text-base leading-relaxed text-white sm:text-lg" style={textShadow}>
          {line}
        </p>
        <ul className="mt-6 flex justify-center gap-2 sm:gap-6">
          {heroes.map((hero) => {
            const you = hero.id === DEMO_HERO
            return (
              <li key={hero.id} className="w-28 sm:w-36">
                <span className={cn("relative mx-auto block h-24 w-20 overflow-hidden rounded-hud border shadow-float", you ? "border-accent" : "border-brass/60")}>
                  <Image {...picture(hero.image ?? "", "80px")} alt="" fill className="object-cover object-top" />
                </span>
                <span className="mt-2 block font-display text-base leading-tight text-white" style={textShadow}>
                  {hero.name.split(" ")[0]}
                </span>
                <span className={cn("mt-0.5 block font-sans text-xs", you ? "text-accent" : "text-white/90")} style={textShadow}>
                  {you ? "You" : "You, AI or a Friend"}
                </span>
              </li>
            )
          })}
        </ul>
      </section>

      <ContinueSetup title={plan.title} settingId={settingId} planId={plan.id} prompt={prompt} signedIn={signedIn} server={handheld} />

      <ul className="mx-auto mt-14 grid max-w-5xl gap-x-8 gap-y-6 px-6 max-sm:text-center max-sm:text-balance sm:grid-cols-3">
        <Fact title="What It Costs">The app and the adventure are free. The Game Master runs on your own AI plan.</Fact>
        <Fact title="What Carries Over">{plan.title} starts as a new game. Your choices from the web demo stay here for now.</Fact>
        <Fact title="Playing With Friends">
          Friends join you from a browser, with nothing to install.{" "}
          <Link href="/hosting" className={link}>
            How It Works
          </Link>
        </Fact>
      </ul>
    </div>
  )
}

function Fact({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li className="border-t border-brass/35 pt-4">
      <Heading variant="h4" as="h2">
        {title}
      </Heading>
      <p className="mt-1.5 font-serif text-sm leading-relaxed text-white/80">{children}</p>
    </li>
  )
}
