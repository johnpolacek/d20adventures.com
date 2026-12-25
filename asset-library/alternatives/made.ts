// Opus 5.6's places that share no code with the look they are compared with. A place gives its look `made`, which names an
// entry in MADE, and has one line in CHOICES for each set it builds. Nothing here loads a renderer until a place is opened.
import type { Stage } from "@d20/stage"
import type { Look } from "../looks"
import type { LookSet } from "../play"

export interface Made {
  // Builds the place in the set, once its materials are in. Plans and sight checks see what this leaves.
  dress: (set: LookSet) => void
  // Readies it for one encounter, with the changes the story has made to it by then.
  visit?: (set: LookSet, staging: string, changes: string[]) => void
  // Its surfaces and sky for one encounter.
  finish?: (fair: NonNullable<Look["harvestFair"]>, staging: string) => NonNullable<Look["harvestFair"]>
  // What it adds to the running stage, given back as what takes it away.
  light?: (stage: Stage, set: LookSet, staging: string) => Promise<(() => void) | null>
}
export const MADE: Record<string, () => Promise<Made>> = {
  quayside: async () => (await import("./quayside")).QUAYSIDE,
  docks: async () => (await import("./docks")).DOCKS,
  "serpent-tavern": async () => (await import("./serpent-tavern")).SERPENT_TAVERN,
  "blackthorn-ballroom": async () => (await import("./blackthorn-ballroom")).BALLROOM,
  "blackthorn-stair-hall": async () => (await import("./blackthorn-house")).STAIR_HALL,
  "blackthorn-corridor": async () => (await import("./blackthorn-house")).CORRIDOR,
}

interface Built { currentLabel: string; previousId?: string; description: string; look: () => Promise<Look> }
const CHOICES: Record<string, Built> = {
  "kordavos-riverfront": { currentLabel: "Codex 6", previousId: "codex-6", description: "The eastern quay in low gold light", look: async () => (await import("./quayside")).QUAY_LOOK },
  "kordavos-docks": { currentLabel: "Codex 6", previousId: "codex-6", description: "The Star of Faelendar at her berth in late sun", look: async () => (await import("./docks")).DOCKS_LOOK },
  "kordavos-docks-wrecked": { currentLabel: "Codex 6", previousId: "codex-6", description: "The same quay after the drake", look: async () => (await import("./docks")).WRECK_LOOK },
  "silver-serpent-tavern": { currentLabel: "Codex 6", previousId: "codex-6", description: "A full house in a broken-up ship, late at night", look: async () => (await import("./serpent-tavern")).SERPENT_LOOK },
  "blackthorn-ballroom": { currentLabel: "Masquerade", previousId: "masquerade", description: "The masked ball by candlelight, under a gilded arcade", look: async () => (await import("./blackthorn-ballroom")).BALL_LOOK },
  "blackthorn-ballroom-drake": { currentLabel: "Masquerade", previousId: "masquerade", description: "The masked ball, with the drake on the stage", look: async () => (await import("./blackthorn-ballroom")).BALL_LOOK },
  "blackthorn-stair-hall": { currentLabel: "Masquerade", previousId: "masquerade", description: "A cold marble hall, its flights rising into the dark", look: async () => (await import("./blackthorn-house")).HALL_LOOK },
  "blackthorn-corridor": { currentLabel: "Masquerade", previousId: "masquerade", description: "Old painted panelling by sconce light, and a door carved with boughs", look: async () => (await import("./blackthorn-house")).CORRIDOR_LOOK },
}
export function madeFor(set: string) {
  const built = CHOICES[set.replace("realm-of-myr/", "")]
  return built && { id: "opus-5.6", label: "Opus 5.6", currentLabel: built.currentLabel, previousId: built.previousId, description: built.description, load: async () => ({ look: await built.look() }) }
}
