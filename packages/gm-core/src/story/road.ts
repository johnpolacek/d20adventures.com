import type { ReplyBeat, RoadAction, StoryBeat } from "./beats"
import type { WorldState } from "./world-state"

export const CROSSING = "the-fortune-teller"
export const BORINA = "npcs-1749870598631"
export const READING_PRICE = 10
const FERRY_PRICE = 10

export function pierMemory(id: string, flags: WorldState["flags"] = {}) {
  const custody = flags["oathStone.custody"]
  const stone = flags["oathStone.reachedKordavos"]
  const wet = flags["cargo.lyraWet"]
  if (id === "1749159962941") {
    if (wet === true || flags["cargo.outcome"] === "overboard") return "You went overboard. The pages of your spellbook are still wet."
    if (wet === false || flags["cargo.outcome"] === "escaped" || flags["cargo.outcome"] === "held-boat") return "You came away from the pier with your spellbook dry."
    return ""
  }
  if (id !== "1749307435667" && id !== "thalbern") return ""
  if (custody === "taken-upriver") return "You took the riverboat and its sealed crate upriver, and hid them under the willows."
  if (custody === "hidden-ashore") return "You dragged the sealed crate ashore and hid it in the woods by the pier."
  if (custody === "hidden-sunk") return "You hid the sealed crate beneath the Mordava before leaving the pier."
  if (custody === "returned-wollandora") return "You turned the sealed crate upriver toward Wollandora's keeping."
  if (custody === "left-at-pier") return "The heavy crate stayed behind at the hidden pier."
  if (custody === "blackthorn-tug") return "The tug took the crate downriver to Kordavos."
  return stone === false ? "The heavy crate stayed behind at the hidden pier." : stone === true ? "The tug took the crate downriver to Kordavos." : ""
}

export function paidReading(action?: RoadAction) {
  return action === "reading" || action === "private-reading"
}

// Keep the sitter and audience tied to the paid reply even if the GM forgets
// the addressee or writes a whispered omen as a paragraph of narration.
export function readingFor(story: readonly StoryBeat[], hero?: string) {
  const reply = [...story].reverse().find(b => b.kind === "reply" && (!hero || b.character === hero))
  return reply?.kind === "reply" && paidReading(reply.roadAction) ? reply : undefined
}

export function deliverReading(sitter: ReplyBeat, beats: StoryBeat[]): StoryBeat[] {
  const whisper = sitter.roadAction === "private-reading"
  const audience = { to: sitter.character, alsoTo: [], ...(whisper ? { private: true as const } : {}) }
  const addressed = beats.map((b): StoryBeat => {
    if (b.kind === "line" && b.speaker === BORINA) return { ...b, ...audience }
    if (whisper && b.kind === "narration") return { kind: "action", by: b.by, actor: BORINA, text: b.text, private: true, target: sitter.character }
    if (whisper && b.kind === "action" && b.actor === BORINA) return { ...b, private: true, target: sitter.character, alsoTo: [] }
    return b
  })
  if (addressed.some(b => b.kind === "line" && b.speaker === BORINA)) return addressed
  // The NPC can pass, or the duplicate-line filter can remove the whole answer.
  const image = sitter.character === "1749159962941" ? "Two brass rings turn about a blue star."
    : sitter.character === "1749307435667" ? "A loose thread trails from a patchwork pocket."
    : sitter.character === "thalbern" ? "A bowstring hums among the firs."
    : "Your own footprints cross the face of the card."
  return [...addressed, { kind: "line", by: { step: "npc", character: BORINA }, speaker: BORINA, ...audience,
    text: image + " A key turns in the air. Every door in the city opens." }]
}

// Both storage adapters commit the debit with the reply, under the same already-acted guard.
export type ReadingPayer =
  | { source: "hero"; payerId: string; copper: number }
  | { source: "party-pack"; partyCopper: number }
  | { source: "companion"; payerId: string; payerName: string; copper: number }

export function findReadingPayer(
  sitterId: string,
  cast: readonly Traveller[],
  partyPack?: { copper?: number }
): ReadingPayer | undefined {
  const sitter = cast.find((c) => c.id === sitterId)
  if ((sitter?.sheet?.copper ?? 0) >= READING_PRICE) {
    return { source: "hero", payerId: sitterId, copper: (sitter!.sheet!.copper ?? 0) - READING_PRICE }
  }
  if ((partyPack?.copper ?? 0) >= READING_PRICE) {
    return { source: "party-pack", partyCopper: (partyPack!.copper ?? 0) - READING_PRICE }
  }
  const ally = cast.find(
    (c) => c.type === "pc" && !c.dead && !c.fled && c.id !== sitterId && (c.sheet?.copper ?? 0) >= READING_PRICE
  )
  if (ally) {
    return { source: "companion", payerId: ally.id, payerName: ally.name, copper: (ally.sheet!.copper ?? 0) - READING_PRICE }
  }
  return undefined
}

export function resolveReadingPayment(
  encounter: string,
  sitterId: string,
  story: readonly StoryBeat[],
  cast: readonly Traveller[],
  partyPack?: { copper?: number }
): ReadingPayer | undefined {
  if (encounter !== CROSSING || !story.some((b) => b.kind === "reply" && b.character === sitterId && paidReading(b.roadAction))) return undefined
  const payer = findReadingPayer(sitterId, cast, partyPack)
  if (!payer) throw new Error("A reading costs one silver piece.")
  return payer
}

export function readingDebit(encounter: string, id: string, story: readonly StoryBeat[], copper = 0) {
  if (encounter !== CROSSING || !story.some(b => b.kind === "reply" && b.character === id && paidReading(b.roadAction))) return undefined
  if (copper < READING_PRICE) throw new Error("A reading costs one silver piece.")
  return copper - READING_PRICE
}

type Traveller = {
  id: string
  name: string
  type: string
  dead?: boolean
  fled?: boolean
  controlledBy?: string
  sheet?: { copper?: number }
}

// An explicit departure roadAction ("gate", "river", "row") keeps or sets a hero's choice even alongside a spell or
// skill check (see ../orchestration/adventure); stopping at the oak ("stay", reading, or a reply without roadAction)
// withdraws an earlier departure vote. Quiet AI companions follow the players. In Watch Mode AI heroes vote too.
export function roadDeparture(
  turns: readonly { encounterId: string; order: number; story: StoryBeat[] }[],
  cast: readonly Traveller[],
  partyPack?: { copper?: number }
) {
  const heroes = cast.filter(c => c.type === "pc" && !c.dead && !c.fled)
  const players = heroes.filter(c => c.controlledBy !== "ai")
  const voters = players.length ? players : heroes
  const votes = new Map<string, RoadAction>()
  const rounds = turns.filter(t => t.encounterId === CROSSING).sort((a, b) => a.order - b.order)
  for (const round of rounds) {
    for (const b of round.story) {
      if (b.kind !== "reply" || b.roadAction === votes.get(b.character)) continue
      votes.delete(b.character)
      if (b.roadAction) votes.set(b.character, b.roadAction)
    }
  }
  const path = (id: string) => votes.get(id) === "row" ? "river" : votes.get(id)
  const route = path(voters[0]?.id)
  const chosenRoutes = new Set(voters.map((c) => path(c.id)).filter((r): r is "gate" | "river" => r === "gate" || r === "river"))
  if (chosenRoutes.size > 1) {
    return {
      next: CROSSING,
      beats: [
        {
          kind: "narration",
          by: { step: "round" },
          text: "The party is split on which way to head into Kordavos. Agree on one route to set out together.",
        } as StoryBeat,
      ],
    }
  }
  if ((route !== "gate" && route !== "river") || !voters.every(c => path(c.id) === route)) {
    return { next: CROSSING, beats: rounds.length === 3 ? [{ kind: "narration", by: { step: "round" }, text: "Are you ready to walk on together?" } as StoryBeat] : [] }
  }
  if (route === "gate") return { next: "the-gates-ahead", beats: [] }
  // A party that can pay settles one fare at departure, in order of their offers (falling back to the Party Pack).
  const rowed = voters.some(c => votes.get(c.id) === "row")
  const payer = rowed ? undefined : [...votes.keys()].map(id => voters.find(c => c.id === id)).find(c => (c?.sheet?.copper ?? 0) >= FERRY_PRICE)
  const partyPackPays = !rowed && !payer && (partyPack?.copper ?? 0) >= FERRY_PRICE
  const beat: StoryBeat = payer
    ? { kind: "feature", by: { step: "round" }, character: payer.id, name: "Ferry passage", text: payer.name + " pays one silver piece for the whole crossing." }
    : partyPackPays
      ? { kind: "feature", by: { step: "round" }, character: voters[0]?.id ?? "", name: "Ferry passage", text: "One silver piece from the Party Pack pays for the whole crossing." }
      : { kind: "narration", by: { step: "round" }, text: "The ferryman hands over a spare oar. A turn at the oar buys the passage." }
  return { next: "the-river-approach", beats: [beat], payer: payer?.id, partyPackPays, price: FERRY_PRICE }
}
