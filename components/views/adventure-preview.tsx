import ImageHeader from "@d20/ui/image-header"
import Image from "@d20/ui/native-image"
import { SectionDivider } from "@d20/ui/site"
import { textShadow } from "@d20/ui/typography/styles"
import type { ShownSponsor } from "@/convex/sponsors"
import { SponsorBanner } from "@/components/sponsors/sponsor-banner"
import { AdventureDetails } from "@/components/views/adventure-details"
import { AdventureMotion } from "@/components/views/adventure-motion"
import { hostPrompt } from "@/lib/host-prompt"
import { adventureShowcase, type ShowcasePlace } from "@/lib/adventure-showcase"
import { headerImage, picture } from "@/lib/images"
import { cn } from "@/lib/utils"
import type { AdventurePlan } from "@/types/adventure-plan"

// An adventure's public page: its cover, a short pitch, how to host it (adventure-details.tsx), then paintings of its
// places (lib/adventure-showcase.ts) and its premade heroes. The adventure played in a browser has a landing page of its own (demo-landing.tsx), where
// lib/adventure-landing.ts gives it a pitch. It fades in by adventure-motion.tsx: the cover, then the title, then the rest. It never shows
// the plan's overview beside a teaser: that is written for the Game Master and gives the story away.

export function partyLabel(party: AdventurePlan["party"]) {
  if (party[0] === 1 && party[1] === 1) return "Single Player"
  if (party[0] === party[1]) return `${party[0]} Players`
  return `${party[0]}-${party[1]} Players`
}

// `demo` is given when this adventure is not played in a browser, being hosted from the desktop app: it names the
// adventure that is, if the setting has one.
export default function AdventurePreview({
  plan,
  settingId,
  video,
  demo,
  spent,
  sponsor,
}: {
  plan: AdventurePlan
  settingId: string
  video?: string
  demo?: { id: string; title: string } | null
  /** The site's AI budget for today is spent, so no new game starts in a browser. */
  spent?: boolean
  /** Given for the adventure played in a browser: the sponsor paying for it now, or null. */
  sponsor?: ShownSponsor | null
}) {
  const { pitch, heading, places } = adventureShowcase(settingId, plan.id)
  const heroes = (plan.premadePlayerCharacters ?? []).filter((hero) => hero.image)
  return (
    <div className="relative flex min-h-dvh flex-col">
      <AdventureMotion>
        <ImageHeader {...headerImage(plan.image)} variant="semicompact" sizeClassName="max-h-[44rem]" title={plan.title} subtitle={partyLabel(plan.party)} imageAlt={plan.title} topBorder />
        <div data-enter="rest" className="relative z-10 -mt-14 pb-24 sm:-mt-16">
          <div className="mx-auto max-w-3xl px-6">
            {sponsor !== undefined && (
              <div className="mb-6">
                <SponsorBanner sponsor={sponsor} spent={spent} />
              </div>
            )}
            <p className="mx-auto max-w-2xl text-center font-serif text-lg leading-relaxed text-balance text-white/90 sm:text-xl" style={textShadow}>
              {pitch || plan.teaser || plan.overview}
            </p>
            <AdventureDetails settingId={settingId} planId={plan.id} title={plan.title} video={video} prompt={hostPrompt(plan.title)} demo={demo} spent={spent} />
          </div>
          {places && (
            <section className="mx-auto mt-14 max-w-6xl px-4 sm:mt-20 sm:px-6">
              <SectionDivider>{heading}</SectionDivider>
              <ul className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
                {places.map((place, i) => (
                  <Place key={place.name} place={place} large={i === 0} />
                ))}
              </ul>
            </section>
          )}
          {heroes.length > 0 && (
            <section className="mx-auto mt-14 max-w-6xl px-4 sm:mt-20 sm:px-6">
              <SectionDivider>Choose Your Hero</SectionDivider>
              <ul className="mt-6 flex flex-wrap justify-center gap-3 sm:gap-4">
                {heroes.map((hero) => (
                  <li key={hero.id} className={cn(tile, "aspect-[3/4] w-[calc((100%-1.5rem)/3)] sm:w-[calc((100%-4rem)/5)]")}>
                    <Image {...picture(hero.image ?? "", "(min-width: 1152px) 420px, 60vw")} alt="" fill loading="lazy" className="object-cover object-top" />
                    <span aria-hidden className={shade} />
                    <span className="absolute inset-x-0 bottom-0 p-2 text-center sm:p-4">
                      <span className="block font-display text-sm leading-tight text-balance text-white sm:text-lg" style={textShadow}>
                        {hero.name}
                      </span>
                      <span className="mt-1 block font-mono text-4xs text-white/75 sm:text-3xs">
                        {hero.race} {hero.archetype}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </AdventureMotion>
    </div>
  )
}

const tile = "relative overflow-hidden rounded-lg border border-white/15 bg-black shadow-float"
const shade = "absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/90 to-transparent"

function Place({ place, large }: { place: ShowcasePlace; large: boolean }) {
  return (
    // On a phone the first runs the full width, and so does the last, which would sit alone.
    <li className={cn(tile, "aspect-video", large ? "col-span-2 lg:row-span-2 lg:aspect-auto" : "max-lg:last:even:col-span-2")}>
      <Image {...picture(place.image, large ? "(min-width: 1024px) 740px, 100vw" : "(min-width: 1024px) 360px, 50vw")} alt="" fill loading="lazy" className="object-cover" />
      <span aria-hidden className={shade} />
      <span className={cn("absolute inset-x-0 bottom-0 p-3 font-display leading-tight text-balance text-white sm:p-4", large ? "text-xl sm:text-2xl" : "text-sm sm:text-lg")} style={textShadow}>
        {place.name}
      </span>
    </li>
  )
}
