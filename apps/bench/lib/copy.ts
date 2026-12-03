// What the site calls each test. A playthrough's name and line say what its script tries. A ruling test is named from
// its id.

export const planCopy: Record<string, { title: string; note: string }> = {
  "summons-fight": { title: "Fight the Owlbear", note: "Solo combat against the owlbear, with the bow and then the sword." },
  "summons-refuse": { title: "Calm the Owlbear, Refuse the Quest", note: "Talking a beast down instead of fighting it, then telling the quest giver no." },
  "summons-odd": { title: "Odd Choices", note: "Climb a tree, leap on the owlbear, run for the river. Low rolls all the way." },
  "road-shrine": { title: "The Shrine and the Fortune Teller", note: "Exploring and lore on the road, with no fight to fall back on." },
  "road-mischief": { title: "Mischief on the Road", note: "Sneaking, stealing and talking a way out of it." },
  "road-party": { title: "A Party of Three", note: "One scripted hero and two played by AI, sharing the same scenes." },
  "road-linger": { title: "Off-Script Detour", note: "Ignoring the road's main hook for three turns per scene before moving on." },
  "cargo-nod": { title: "The Heist on the River", note: "A party of three through a deal, a fight on a boat and what comes after." },
  "kord-pushback": { title: "Pushing Past the Watch", note: "Low-roll bullying at the gate, demanding a free sapphire, and mocking both clans." },
  "kord-ai": { title: "Arrival at Kordavos", note: "A scholar with two AI companions through the gate, clan feud, inn and backroom job." },
}

const small = new Set(["a", "an", "and", "as", "at", "by", "for", "from", "in", "of", "on", "or", "the", "to", "with"])
/** An id in title case: "hex-on-wisdom" is "Hex on Wisdom". */
export const titled = (id: string) =>
  id
    .split(/[-\s]+/)
    .map((word, i) => (i > 0 && small.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(" ")

export const planTitle = (id: string) => planCopy[id]?.title ?? titled(id)
export const testTitle = (id: string) => titled(id.replace(/^spine-/, ""))

/** A sentence's first letter raised: a ruling as the harness words it starts low. */
export const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
