// Opus 5.6's places that share no code with the look they are compared with. A place gives its look `made`, which names an
// entry in MADE, and has one line in CHOICES for each set it builds until the game plays it (looks.ts). Nothing here loads a renderer until a place is opened.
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
  "lanes-dec-28": async () => (await import("./lanes")).LANES_DEC_28,
  "city-square": async () => (await import("./city-square")).CITY_SQUARE,
  "city-square-dec-29": async () => (await import("./city-square")).CITY_SQUARE_DEC_29,
  "watch-cell": async () => (await import("./cell")).WATCH_CELL,
  "watch-cell-dec-29": async () => (await import("./cell")).WATCH_CELL_DEC_29,
  hideout: async () => (await import("./hideout")).HIDEOUT,
  "hideout-dec-28": async () => (await import("./hideout")).HIDEOUT_DEC_28,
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
  "valkarr-riverside": async () => (await import("./valkarr-riverside")).VALKARR_RIVERSIDE,
}

interface Built { currentLabel: string; previousId?: string; description: string; look: () => Promise<Look> }
const CHOICES: Record<string, Built> = {}
export function madeFor(set: string) {
  const built = CHOICES[set.replace("realm-of-myr/", "")]
  return built && { id: "opus-5.6", label: "Opus 5.6", currentLabel: built.currentLabel, previousId: built.previousId, description: built.description, load: async () => ({ look: { ...(await built.look()), ...crowdAt(set) } }) }
}
