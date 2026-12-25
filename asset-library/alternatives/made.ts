// Opus 5.6's places that share no code with the look they are compared with. A place gives its look `made`, which names an
// entry in MADE, and has one line in CHOICES for each set it builds. Nothing here loads a renderer until a place is opened.
import { crowdAt } from "../crowds"
import type { Stage } from "@d20/stage"
import type { Look } from "../looks"
import type { LookSet } from "../play"

export interface Made {
  // Builds the place in the set, once its materials are in. Plans and sight checks see what this leaves.
  dress: (set: LookSet) => void
  // Readies it for one encounter, with the changes the story has made to it by then. It may name the view that opens it.
  visit?: (set: LookSet, staging: string, changes: string[]) => string | void
  // Its surfaces and sky for one encounter.
  finish?: (fair: NonNullable<Look["harvestFair"]>, staging: string) => NonNullable<Look["harvestFair"]>
  // What it adds to the running stage, given back as what takes it away.
  light?: (stage: Stage, set: LookSet, staging: string) => Promise<(() => void) | null>
}
export const MADE: Record<string, () => Promise<Made>> = {
  quayside: async () => (await import("./quayside")).QUAYSIDE,
  docks: async () => (await import("./docks")).DOCKS,
  lanes: async () => (await import("./lanes")).LANES,
  "city-square": async () => (await import("./city-square")).CITY_SQUARE,
  "watch-cell": async () => (await import("./cell")).WATCH_CELL,
  hideout: async () => (await import("./hideout")).HIDEOUT,
  temple: async () => (await import("./temple")).TEMPLE_OF_OAKS,
  market: async () => (await import("./market")).MARKET_PLACE,
  auction: async () => (await import("./auction")).AUCTION_HALL,
  "serpent-tavern": async () => (await import("./serpent-tavern")).SERPENT_TAVERN,
  "old-library": async () => (await import("./old-library")).OLD_LIBRARY,
  "blackthorn-ballroom": async () => (await import("./blackthorn-ballroom")).BALLROOM,
  "blackthorn-stair-hall": async () => (await import("./blackthorn-house")).STAIR_HALL,
  "blackthorn-corridor": async () => (await import("./blackthorn-house")).CORRIDOR,
  "blackthorn-study": async () => (await import("./blackthorn-study")).STUDY,
  "blackthorn-wine-cellar": async () => (await import("./blackthorn-cellar")).CELLAR,
  "blackthorn-grounds": async () => (await import("./blackthorn-court")).COURT,
  "catacombs-powder": async () => (await import("./blackthorn-catacombs")).CATACOMBS["catacombs-powder"],
  "catacombs-labyrinth": async () => (await import("./blackthorn-catacombs")).CATACOMBS["catacombs-labyrinth"],
  "catacombs-sealed-door": async () => (await import("./blackthorn-catacombs")).CATACOMBS["catacombs-sealed-door"],
  "catacombs-hall": async () => (await import("./blackthorn-catacombs")).CATACOMBS["catacombs-hall"],
}

interface Built { currentLabel: string; previousId?: string; description: string; look: () => Promise<Look> }
const CHOICES: Record<string, Built> = {
  "kordavos-riverfront": { currentLabel: "Codex 6", previousId: "codex-6", description: "The eastern quay in low gold light", look: async () => (await import("./quayside")).QUAY_LOOK },
  "kordavos-docks": { currentLabel: "Codex 6", previousId: "codex-6", description: "The Star of Faelendar at her berth in late sun", look: async () => (await import("./docks")).DOCKS_LOOK },
  "kordavos-docks-wrecked": { currentLabel: "Codex 6", previousId: "codex-6", description: "The same quay after the drake", look: async () => (await import("./docks")).WRECK_LOOK },
  "kordavos-waterfront": { currentLabel: "Codex 6", previousId: "codex-6", description: "A dead quay in lit mist, and one red lantern", look: async () => (await import("./lanes")).SHORE_LOOK },
  "kordavos-lower-districts": { currentLabel: "Codex 6", previousId: "codex-6", description: "Wet setts, black oak and a crowd with its hoods up", look: async () => (await import("./lanes")).LOWER_LOOK },
  "kordavos-night-lanes": { currentLabel: "Codex 6", previousId: "codex-6", description: "Lamps, rain and the cathedral under the moon", look: async () => (await import("./lanes")).NIGHT_LOOK },
  "kordavos-square-dawn": { currentLabel: "Codex 6", previousId: "codex-6", description: "First light on the great house, under the banners of Valkara", look: async () => (await import("./city-square")).DAWN_LOOK },
  "kordavos-square-funeral": { currentLabel: "Codex 6", previousId: "codex-6", description: "A coffin at noon, and the city come to see it", look: async () => (await import("./city-square")).FUNERAL_LOOK },
  "kordavos-ambush-lanes": { currentLabel: "Codex 6", previousId: "codex-6", description: "Archers on the roofs, and fog in the street", look: async () => (await import("./lanes")).AMBUSH_LOOK },
  "kordavos-watchhouse-cell": { currentLabel: "Codex 6.1", previousId: "codex-6.1", description: "Wet stone, black oak and one tallow lamp", look: async () => (await import("./cell")).CELL_LOOK },
  "silverhand-hideout": { currentLabel: "Codex 6", previousId: "codex-6", description: "The moon through a grating, and one candle", look: async () => (await import("./hideout")).HIDEOUT_LOOK },
  "forgotten-temple": { currentLabel: "Codex 6", previousId: "codex-6", description: "A marble grove under painted stars, lit through alabaster", look: async () => (await import("./temple")).TEMPLE_LOOK },
  "kordavos-black-market": { currentLabel: "Codex 6", previousId: "codex-6", description: "Lamps, smoke and stolen gold under patched sail", look: async () => (await import("./market")).MARKET_LOOK },
  "black-market-auction": { currentLabel: "Codex 6", previousId: "codex-6", description: "A drowned round hall, and a cold light on the block", look: async () => (await import("./auction")).AUCTION_LOOK },
  "black-market-auction-relic": { currentLabel: "Codex 6", previousId: "codex-6", description: "A drowned round hall, and a cold light on the block", look: async () => (await import("./auction")).AUCTION_LOOK },
  "black-market-auction-sold": { currentLabel: "Codex 6", previousId: "codex-6", description: "A drowned round hall, and a cold light on the block", look: async () => (await import("./auction")).AUCTION_LOOK },
  "silver-serpent-tavern": { currentLabel: "Codex 6", previousId: "codex-6", description: "A full house in a broken-up ship, late at night", look: async () => (await import("./serpent-tavern")).SERPENT_LOOK },
  "old-grand-library": { currentLabel: "Codex 6.1", previousId: "codex-6.1", description: "Black walnut, gilt and ninety thousand books in late morning sun", look: async () => (await import("./old-library")).LIBRARY_LOOK },
  "blackthorn-ballroom": { currentLabel: "Masquerade", previousId: "masquerade", description: "The masked ball by candlelight, under a gilded arcade", look: async () => (await import("./blackthorn-ballroom")).BALL_LOOK },
  "blackthorn-ballroom-drake": { currentLabel: "Masquerade", previousId: "masquerade", description: "The masked ball, with the drake on the stage", look: async () => (await import("./blackthorn-ballroom")).BALL_LOOK },
  "blackthorn-stair-hall": { currentLabel: "Masquerade", previousId: "masquerade", description: "A cold marble hall, its flights rising into the dark", look: async () => (await import("./blackthorn-house")).HALL_LOOK },
  "blackthorn-corridor": { currentLabel: "Masquerade", previousId: "masquerade", description: "Old painted panelling by sconce light, and a door carved with boughs", look: async () => (await import("./blackthorn-house")).CORRIDOR_LOOK },
  "blackthorn-study": { currentLabel: "Masquerade", previousId: "masquerade", description: "Red mahogany and old gilt by candlelight, with the moon in two tall windows", look: async () => (await import("./blackthorn-study")).STUDY_LOOK },
  "blackthorn-wine-cellar": { currentLabel: "Masquerade", previousId: "masquerade", description: "A long rough vault, its ribs lit gold, with casks and bottles down both sides", look: async () => (await import("./blackthorn-cellar")).CELLAR_LOOK },
  "blackthorn-grounds": { currentLabel: "Codex 6", previousId: "codex-6", description: "A towered front in an amber dusk, and a frosted garden under a great cold moon", look: async () => (await import("./blackthorn-court")).COURT_LOOK },
  "catacombs-powder": { currentLabel: "Codex 6", previousId: "codex-6", description: "A drowned green vault stacked with powder, its torches gold on the water", look: async () => (await import("./blackthorn-catacombs")).CATACOMB_LOOKS["catacombs-powder"] },
  "catacombs-labyrinth": { currentLabel: "Codex 6", previousId: "codex-6", description: "Tunnels worn round by water, ringed in stone, with one of them full of light", look: async () => (await import("./blackthorn-catacombs")).CATACOMB_LOOKS["catacombs-labyrinth"] },
  "catacombs-sealed-door": { currentLabel: "Codex 6", previousId: "codex-6", description: "A black iron door that burns with sigils, its fire run out over the wet floor", look: async () => (await import("./blackthorn-catacombs")).CATACOMB_LOOKS["catacombs-sealed-door"] },
  "catacombs-hall": { currentLabel: "Codex 6", previousId: "codex-6", description: "A great blue cave of folded rock, with one bright way out of it", look: async () => (await import("./blackthorn-catacombs")).CATACOMB_LOOKS["catacombs-hall"] },
}
export function madeFor(set: string) {
  const built = CHOICES[set.replace("realm-of-myr/", "")]
  return built && { id: "opus-5.6", label: "Opus 5.6", currentLabel: built.currentLabel, previousId: built.previousId, description: built.description, load: async () => ({ look: { ...(await built.look()), ...crowdAt(set) } }) }
}
