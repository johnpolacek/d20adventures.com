import { kordavosJourney } from "@d20/ui/adventure/kordavos-journey"

// What an adventure's public page (components/views/adventure-preview.tsx) shows beyond its cover: a short pitch in
// place of its long teaser, and paintings of the places its story visits. A place gives its name and nothing more, and
// a place whose name or picture would give the story away is left out.

const ART = "https://s3.us-east-1.amazonaws.com/d20-public/images/d20"

export type ShowcasePlace = { name: string; image: string }

const PLACES: Record<string, { heading: string; places: ShowcasePlace[] }> = {
  "realm-of-myr/welcome-to-kordavos": {
    heading: "Explore the City",
    // The first is drawn large.
    places: [
      { name: "Harvest Festival", image: `${ART}/1725044853455` },
      { name: "Dragonbone Inn", image: `${ART}/1725037898828` },
      { name: "Docks", image: `${ART}/1726351294262` },
      { name: "Old Grand Library", image: `${ART}/1726275316858` },
      { name: "Black Market", image: `${ART}/1726435567019` },
      { name: "Masquerade Ball", image: `${ART}/1726605687900` },
    ],
  },
}

export function adventureShowcase(settingId: string, planId: string) {
  const pitch = planId === kordavosJourney.featuredId ? kordavosJourney.featuredTeaser : kordavosJourney.chapter(planId)?.teaser
  return { pitch, ...PLACES[`${settingId}/${planId}`] }
}
