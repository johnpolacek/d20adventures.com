// D20 Bench's suites: fixed, named lists of playtest plans and check probes from apps/desktop/scripts. A change to a
// list or to a case it names makes a new suite version, and scores are never compared across versions (plans/bench.md).

export type Suite = {
  id: string
  /** Playtest plan ids in playtest-plans.json. */
  plans: string[]
  /** Check probe ids in check-probes.json, grouped by what the GM must rule on. */
  probes: Record<string, string[]>
  /** Runs of each plan and probe per model. A case counts as right only when every run is. */
  runs: number
  /**
   * What the site shows by category: Storytelling is the plans, and every other category is some of the probe groups.
   * Each probe group sits in exactly one category.
   */
  categories: { name: string; plans?: true; groups?: string[] }[]
}

export const benchV1: Suite = {
  id: "bench-v1",
  plans: ["summons-fight", "summons-refuse", "summons-odd", "road-shrine", "road-mischief", "road-party", "cargo-nod"],
  probes: {
    "Attack": ["cunning-knock-out", "shoot-through-the-window", "back-off-and-shoot", "action-surge", "hex-on-wisdom", "inspire-and-thrust", "bandit-plain", "cunning-none", "prowl-shouts-and-shoots"],
    "Spell": ["cantrip-with-no-slots", "wand-or-slot", "beast-spells-cast", "orb-of-cold", "deafen-the-thug", "blade-barrier-through", "hurry-to-heal", "detect-magic", "flame-blade-evoke-and-strike"],
    "Ability Check": ["bank-watch", "nock-and-creep-to-the-edge", "grapple-escape", "creep-to-the-reeds", "listen-in-storm", "lantern-light-no-spell", "prowl-sneak-past"],
    "No Roll Needed": ["attack-banished", "home-tea", "catch-breath", "hold-unprepared", "cabin-corner"],
    "Action": ["hide-in-cover", "back-away", "help-the-blow", "prowl-hide-in-the-ferns-watched"],
    "Saving Throw": ["fight-the-poison", "flame-jet"],
    "Class Feature or Rest": ["magical-cunning-at-peace", "catch-my-breath", "abjure-foes", "monk-palm-end"],
  },
  runs: 3,
  categories: [
    { name: "Storytelling", plans: true },
    { name: "Combat", groups: ["Attack", "Action", "Saving Throw"] },
    { name: "Spellcasting", groups: ["Spell"] },
    { name: "5E Rules", groups: ["Ability Check", "Class Feature or Rest", "No Roll Needed"] },
  ],
}

export const suites: Record<string, Suite> = { [benchV1.id]: benchV1 }

export const probeIds = (suite: Suite) => Object.values(suite.probes).flat()
