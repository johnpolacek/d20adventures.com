// The five moments of Covert Cargo's Battle on the Boat that /dev/combat-awareness shows the Tactics Lens in. Each is the
// staged cast with a few things changed: where someone stands (metres on the set, as the staging writes them), what
// they have spent this turn, and what spells sit on whom. The engine reads the rest.

import type { Fighter } from "./cast"

export const REINHARD = "npcs-1749163978757"
export const SILAS = "npcs-1749181492795"

export type Scenario = {
  id: string
  title: string
  /** What the player asked, in their words. */
  asks: string
  heroId: string
  /** The staging's view the scene opens on. */
  shot: string
  /** A view of this page's own where the staging has none that holds the hero and who they look at: metres, as a staging writes one. */
  view?: { position: [number, number, number]; target: [number, number, number]; fov: number }
  /** Who the page selects as it opens, so a screenshot shows the answer. */
  focus: string
  round: number
  /** Where each one who has moved stands, in metres. */
  at?: Record<string, [number, number]>
  change?: Record<string, Partial<Fighter>>
  /** The last lines of the story, for the dock. */
  recent: { text: string; speaker?: string; refs?: string[] }[]
}

const metres = (x: number, z: number): [number, number] => [x, z]

export const SCENARIOS: Scenario[] = [
  {
    id: "fresh",
    title: "Fresh Turn",
    asks: "What can I do this turn?",
    heroId: "lyra",
    shot: "cabin",
    focus: REINHARD,
    round: 1,
    recent: [
      { text: "The cabin door clicks shut. Silas blocks it and draws a poisoned shortsword.", refs: [SILAS] },
      { text: "No loose ends.", speaker: SILAS },
      { text: "Reinhard steps closer, one hand out to take hold of her.", refs: [REINHARD, "lyra"] },
    ],
  },
  {
    id: "spent",
    title: "Moved And Acted",
    asks: "Can I still do anything?",
    heroId: "poppen",
    shot: "poppen",
    view: { position: [-0.4, 3.1, 9.4], target: [4.6, 0.7, 3.4], fov: 46 },
    focus: SILAS,
    round: 2,
    at: { poppen: metres(2.4, 5.9) },
    change: { poppen: { movementUsed: 25, actionUsed: true, conditions: [] } },
    recent: [
      { text: "Poppen breaks from the bushes and pelts down the gangway.", refs: ["poppen"] },
      { text: "His sling stone cracks off the cabin wall beside the door.", refs: ["poppen"] },
      { text: "Someone’s out there. Get her over the side.", speaker: SILAS },
    ],
  },
  {
    id: "mark",
    title: "Hunter’s Mark",
    asks: "Is my mark still on him?",
    heroId: "thalbern",
    shot: "thalbern",
    focus: REINHARD,
    view: { position: [-2.9, 2.4, -2.2], target: [6.0, 1.1, -0.2], fov: 44 },
    round: 2,
    at: { thalbern: metres(-0.3, -1.0) },
    change: {
      thalbern: { concentration: { spell: "hunters-mark" }, bonusActionUsed: true, conditions: [] },
      [REINHARD]: { spellEffects: [{ spell: "hunters-mark", by: "thalbern" }], healthPercent: 70 },
      [SILAS]: { conditions: [{ id: "charmed", source: "lyra", spell: "charm-person" }], spellEffects: [{ spell: "charm-person", by: "lyra" }] },
    },
    recent: [
      { text: "Thalbern marks the big man through the lit window and draws.", refs: ["thalbern", REINHARD] },
      { text: "Lyra’s charm settles on Silas. His sword point dips.", refs: ["lyra", SILAS] },
      { text: "Reinhard takes hold of Lyra’s sleeve and hauls her toward the door.", refs: [REINHARD, "lyra"] },
    ],
  },
  {
    id: "melee",
    title: "Within Reach",
    asks: "Can I hit the man at the door?",
    heroId: "poppen",
    shot: "silas",
    view: { position: [7.3, 2.7, 7.0], target: [5.1, 0.8, 2.9], fov: 48 },
    focus: SILAS,
    round: 3,
    at: { poppen: metres(5.15, 3.75) },
    change: { poppen: { conditions: [] }, [SILAS]: { healthPercent: 45 } },
    recent: [
      { text: "The door swings wide. The man in it has a short dark blade.", refs: [SILAS] },
      { text: "Poppen comes up the deck under his guard.", refs: ["poppen"] },
      { text: "Where did you come from?", speaker: SILAS },
    ],
  },
  {
    id: "cover",
    title: "Cover And Distance",
    asks: "Is he close enough to run up and hit?",
    heroId: "thalbern",
    shot: "thalbern",
    focus: SILAS,
    view: { position: [-4.2, 3.2, -9.4], target: [5.2, 0.8, 1.2], fov: 46 },
    round: 1,
    change: { thalbern: { conditions: [] } },
    recent: [
      { text: "Through the open windows Thalbern sees two men close on the arcanist.", refs: ["thalbern", REINHARD, SILAS, "lyra"] },
      { text: "The man blocking the cabin door has a blade out.", refs: [SILAS] },
      { text: "A strip of dark river lies between the bank and the tug.", refs: [] },
    ],
  },
]
