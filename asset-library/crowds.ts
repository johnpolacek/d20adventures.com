// Who fills the places of Kordavos. A crowd has one list of bodies (crowds/<name>.json), which says what kinds of
// passer-by each can be. The same list makes the flat pictures of the far crowd (pipeline/crowd-cards.mjs), so everybody
// far off is a picture of a figure who can also stand there in 3D, and nobody changes as the camera nears.
import type { CrowdFigures } from "@d20/stage/figures/crowd-figures"
import type { DyeBand } from "@d20/stage/figures/dye"
import type { PawnKind } from "@d20/stage/figures/pawns"
import ball from "./crowds/blackthorn-ball.json"
import dyes from "./crowds/dyes.json"
import town from "./crowds/harvest-fair.json"
import river from "./crowds/kordavos-river.json"
import auction from "./crowds/masked-auction.json"

// Where each body's clothes run on its height, hem to collar, for the dye every other one of it wears. A uniform has none.
const DYES = dyes as unknown as Record<string, DyeBand | undefined>

type Listed = { id: string; height: number; walk: number; kinds: string[]; uniform?: boolean; masked?: boolean }
export const CROWDS: Record<string, { bodies: Listed[] }> = { "harvest-fair": town, "kordavos-river": river, "blackthorn-ball": ball, "masked-auction": auction }

// Which crowd each set draws on, and who of it does not belong there.
const HOODS = ["teamster-tunic", "patron-farmer", "patron-merchant", "warehouse-thug", "dockworker-b"]
const PLACES: Record<string, { crowd: string; without?: string[] }> = {
  "kordavos-south-gate": { crowd: "harvest-fair" },
  "kordavos-harvest-square": { crowd: "harvest-fair" },
  "kordavos-harvest-square-conflict": { crowd: "harvest-fair" },
  "kordavos-square-dawn": { crowd: "harvest-fair" },
  "kordavos-square-funeral": { crowd: "harvest-fair" },
  "dragonbone-inn": { crowd: "harvest-fair" },
  "dragonbone-inn-morning": { crowd: "harvest-fair" },
  "old-grand-library": { crowd: "harvest-fair" },
  "catacombs-powder": { crowd: "harvest-fair" },
  "catacombs-labyrinth": { crowd: "harvest-fair" },
  // The hired blades of Warehouse 14 are a surprise, so none of their like stands about the quay.
  "kordavos-riverfront": { crowd: "kordavos-river", without: ["warehouse-thug", "patron-hooded", "patron-hooded-b"] },
  "kordavos-docks": { crowd: "kordavos-river", without: ["warehouse-thug", "patron-hooded", "patron-hooded-b"] },
  "kordavos-docks-wrecked": { crowd: "kordavos-river", without: ["warehouse-thug", "patron-hooded", "patron-hooded-b"] },
  "silver-serpent-tavern": { crowd: "kordavos-river" },
  "kordavos-lower-districts": { crowd: "kordavos-river", without: HOODS },
  "kordavos-night-lanes": { crowd: "kordavos-river", without: HOODS },
  "kordavos-ambush-lanes": { crowd: "kordavos-river", without: HOODS },
  "kordavos-black-market": { crowd: "kordavos-river", without: ["patron-farmer", "teamster-tunic"] },
  "black-market-auction": { crowd: "masked-auction" },
  "black-market-auction-relic": { crowd: "masked-auction" },
  "black-market-auction-sold": { crowd: "masked-auction" },
  "blackthorn-grounds": { crowd: "blackthorn-ball" },
  "blackthorn-ballroom": { crowd: "blackthorn-ball" },
  "blackthorn-ballroom-drake": { crowd: "blackthorn-ball" },
}

export function crowdAt(set: string): { crowdFigures?: CrowdFigures; crowdLibrary?: string } {
  const place = PLACES[set.replace("realm-of-myr/", "")]
  if (!place) return {}
  const crowdFigures = CROWDS[place.crowd].bodies
    .filter((b) => !place.without?.includes(b.id))
    .map(({ uniform, masked, kinds, ...b }) => ({
      ...b,
      kinds: kinds as PawnKind[],
      mirrored: false as const,
      ...(DYES[b.id] ? { dye: DYES[b.id] } : {}),
      ...(masked ? { masked } : { own: uniform ? ("always" as const) : (true as const) }),
    }))
  return { crowdFigures, crowdLibrary: place.crowd }
}

// Every look with its place's crowd.
export const withCrowds = <T extends object>(looks: Record<string, T>): Record<string, T> =>
  Object.fromEntries(Object.entries(looks).map(([set, look]) => [set, { ...look, ...crowdAt(set) }]))

// Nobody in the crowd has the face of someone on the cast. A uniform may be worn by both, and so may a mask, since nobody
// masked in the crowd wears the clothes the figure was made in.
export const strangers = (crowd: CrowdFigures, cast: (string | undefined)[]) => crowd.filter((f) => f.own === "always" || f.masked || !cast.includes(f.id))
