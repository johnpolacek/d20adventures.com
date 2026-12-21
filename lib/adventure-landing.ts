// What the page of an adventure played in a browser says beyond the adventure's own teaser: the pitch a stranger
// reads first, the facts that answer what a press costs, and a few moments of play. An adventure with an entry here
// gets the landing page (components/views/demo-landing.tsx), and any other keeps the plain preview.
//
// This is the site's pitch for the adventure, not story the game reads, so it lives here and not in adventure.md.
// A roll shown in a moment uses the hero's real modifiers and the scene's real DC, so it is a roll the game could make.

const ART = "https://d20-public.s3.us-east-1.amazonaws.com/images/settings"

export type LandingMoment = {
  title: string
  image: string
  alt: string
  /** What a player typed. */
  said: string
  /** The roll it took, with the die's face apart from the sum. Left out when the moment is only talk. */
  roll?: { die: number; text: string }
  /** What the Game Master told back. */
  answer: string
}

export type AdventureLanding = {
  /** The line over the title. */
  label: string
  pitch: string
  facts: string[]
  /** Under the picture of the game: the moment it shows. */
  caption?: string
  /** The width and height of the gameplay video's picture, where it is not 16 by 9. */
  videoAspect?: string
  moments: LandingMoment[]
}

const LANDINGS: Record<string, AdventureLanding> = {
  "realm-of-myr/the-midnight-summons": {
    label: "Free Browser Demo",
    pitch: "A solo 5E adventure with an AI Game Master, played on a 3D stage. You say what your hero does. The dice and the story do the rest.",
    facts: ["Solo", "About 15 Minutes", "No Download", "Free With Sign-In"],
    caption: "Thalbern holds still while the Owlbear turns from the trail.",
    // The 26 November clip was recorded with black bars at its sides. Drop this with the next recording.
    videoAspect: "55 / 36",
    moments: [
      {
        title: "The Trail",
        image: `${ART}/realm-of-myr/the-midnight-summons/broken-silence-2.png`,
        alt: "Thalbern on a dark forest trail",
        said: "I drop behind the great oak and hold my breath.",
        roll: { die: 17, text: "Stealth 22 · DC 13 · Success" },
        answer: "The Owlbear huffs once and turns from the trail, padding heavily toward the tree line.",
      },
      {
        title: "The Owlbear",
        image: `${ART}/realm-of-myr/the-midnight-summons/owlbear-confrontation.png`,
        alt: "An Owlbear looming in the mist",
        said: "I loose an arrow at its shoulder and back toward the trees.",
        roll: { die: 14, text: "Longbow 19 · Hit for 7" },
        answer: "The arrow bites deep. The beast wheels on you with a roar that shakes the leaves.",
      },
      {
        title: "The Standing Stones",
        image: `${ART}/realm-of-myr/the-midnight-summons/meeting-at-the-stones.png`,
        alt: "Standing stones by a river under a full moon",
        said: "What could be so urgent that it needs the stones at midnight?",
        answer: "Wollandora does not smile. “Sit, old friend. What I ask of you is no small thing.”",
      },
    ],
  },
}

export function adventureLanding(settingId: string, planId: string): AdventureLanding | null {
  return LANDINGS[`${settingId}/${planId}`] ?? null
}
