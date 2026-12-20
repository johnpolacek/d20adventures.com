// The Battle on the Boat's cast for /dev/combat-awareness, as the game holds them: the heroes with their sheets, the
// two men with their stat blocks, everyone placed by the engine on the encounter's own floor plan. Server only.

import { readFileSync } from "node:fs"
import { join } from "node:path"
import { floorFromMetres, placeCharacters } from "@d20/gm-core/sheet/placement"
import type { Sheet } from "@d20/gm-core/sheet/sheet"
import { floorPlanFor } from "@d20/stage/plans/index"
import { loadFloorView } from "@/components/floorplan/load-floor"
import type { FloorView } from "@/components/floorplan/view"
import type { Aware } from "@d20/gm-core/sheet/awareness"
import type { FloorToken } from "@/components/floorplan/view"

/** A turn character as the page holds one: what the floor plan and the Tactics Lens read, and their role for the dock. */
export type Fighter = FloorToken & Pick<Aware, "concentration" | "actionUsed" | "bonusActionUsed"> & { role?: string }

const ENCOUNTER = "battle-on-the-boat"
const read = (path: string) => JSON.parse(readFileSync(join(process.cwd(), "content/settings/realm-of-myr", path), "utf8")) as { name: string; archetype?: string; race?: string; sheet?: Sheet; statBlock?: string }

// The staging's ids, the content they stand for, and the portraits the stage already serves.
const WHO: { id: string; file: string; type: "pc" | "npc"; portrait: string; initiative: number }[] = [
  { id: "lyra", file: "adventures/covert-cargo/characters/1749159962941.json", type: "pc", portrait: "/stage/fixtures/covert-cargo/lyra-portrait.jpg", initiative: 14 },
  { id: "npcs-1749163978757", file: "npcs/npcs-1749163978757.json", type: "npc", portrait: "/stage/fixtures/covert-cargo/reinhard-portrait.jpg", initiative: 12 },
  { id: "thalbern", file: "adventures/covert-cargo/characters/thalbern.json", type: "pc", portrait: "/stage/fixtures/the-midnight-summons/thalbern-portrait.jpg", initiative: 17 },
  { id: "npcs-1749181492795", file: "npcs/npcs-1749181492795.json", type: "npc", portrait: "/stage/fixtures/covert-cargo/silas-portrait.jpg", initiative: 16 },
  { id: "poppen", file: "adventures/covert-cargo/characters/1749307435667.json", type: "pc", portrait: "/stage/fixtures/covert-cargo/poppen-portrait.jpg", initiative: 9 },
]

export async function boatCast(): Promise<{ view: FloorView; cast: Fighter[] }> {
  const [plan, view] = await Promise.all([floorPlanFor(ENCOUNTER), loadFloorView(ENCOUNTER)])
  if (!plan || !view) throw new Error(`no floor plan for ${ENCOUNTER}`)
  const cast: Fighter[] = WHO.map(({ id, file, type, portrait, initiative }) => {
    const data = read(file)
    return {
      id,
      name: data.name,
      type,
      image: portrait,
      initiative,
      role: [data.race, data.archetype].filter(Boolean).join(" "),
      healthPercent: 100,
      ...(data.sheet ? { sheet: data.sheet } : {}),
      ...(data.statBlock ? { statBlock: data.statBlock } : {}),
      ...(type === "pc" ? { side: "party" as const } : {}),
    }
  })
  return { view, cast: placeCharacters(cast, floorFromMetres(plan)) }
}
