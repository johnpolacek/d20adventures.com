const chapters = [
  { id: "the-midnight-summons", teaser: "Play Thalbern, a lone ranger. A druid’s midnight call puts you on the trail of stolen relics." },
  { id: "covert-cargo", teaser: "Follow the trail to a hidden pier. A scholar and a thief have their eyes on the same crate." },
  { id: "the-road-to-kordavos", teaser: "Gather your party or bring a hero of your own. Choose how you’ll enter Kordavos." },
].map((chapter, index) => ({ ...chapter, number: index + 1 }))

export const kordavosJourney = {
  title: "The Journey to Kordavos",
  intro: "Three short adventures lead into Welcome to Kordavos. What you do at the river can change what awaits you in the city.",
  carry: "Choose Continue after each adventure to bring your heroes along.",
  featuredId: "welcome-to-kordavos",
  featuredTeaser: "The Harvest Festival fills the streets of Kordavos. A shipment has vanished from a noble house’s books. Who wants it kept secret?",
  invitation: "Continue your journey or start here with a new party.",
  chapter: (id: string) => chapters.find((chapter) => chapter.id === id),
}

function position(id: string) {
  if (id === kordavosJourney.featuredId) return chapters.length + 1
  return kordavosJourney.chapter(id)?.number ?? chapters.length + 2
}

export function journeyOrder(a: { id: string }, b: { id: string }) {
  return position(a.id) - position(b.id)
}
