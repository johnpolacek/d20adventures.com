// D20 Bench's suites: fixed, named lists of playtest plans and check probes from apps/desktop/scripts. A change to a
// list or to a case it names makes a new suite version, and scores are never compared across versions (plans/bench.md).

/** Minimum stalled-turn cap and per-encounter allowance before a playtest run fails for stalling. */
export const MAX_DEAD_CONTINUES = 5
export const DEAD_CONTINUES_PER_ENCOUNTER = 2
export const deadContinuesLimit = (encounters?: number) => Math.max(MAX_DEAD_CONTINUES, (encounters ?? 0) * DEAD_CONTINUES_PER_ENCOUNTER)

/** Suite-scoped code pass/fail gates beyond the shared baseline (errors, repeats, dead NPCs, world faults, dead continues). */
export type SuiteGates = {
  /** Maximum dropped stage fields/unknown-speaker beats allowed per plan run (0 on bench-v2; unset on bench-v1). */
  maxStageDrops?: number
  /** Maximum structured ruling faults allowed per plan run (0 on bench-v2; unset on bench-v1). */
  maxRulingFaults?: number
}

export type Suite = {
  id: string
  /** Playtest plan ids in playtest-plans.json. */
  plans: string[]
  /** Check probe ids in check-probes.json, grouped by what the GM must rule on. */
  probes: Record<string, string[]>
  /** Runs of each plan and probe per model. Headline and category scores use per-run pass rate while keeping every-time/flaky/always-wrong tallies. */
  runs: number
  /** Optional suite-specific code gates for plan runs. */
  gates?: SuiteGates
  /**
   * What the site shows by category: Storytelling is the plans, and every other category is some of the probe groups.
   * Each probe group sits in exactly one category.
   */
  categories: { name: string; plans?: true; groups?: string[] }[]
}

export const benchV1: Suite = {
  id: "bench-v1",
  plans: ["summons-odd", "road-linger", "cargo-nod", "kord-pushback", "kord-ai"],
  probes: {
    "Combat": [
      "inspire-and-thrust",
      "tactical-sap",
      "hex-on-wisdom",
      "cunning-knock-out",
      "cunning-two",
      "monk-flurry-topple",
      "restoring-touch",
    ],
    "Tactical Space": [
      "shoot-through-the-window",
      "space-story-cover-cart",
      "space-disengage-from-melee",
      "space-search-hidden-foe",
      "slip-past-silas",
    ],
    "Spellcasting": [
      "flame-blade-evoke-and-strike",
      "quickened-and-bolt",
      "quickened-no-second",
      "sorcerer-forge-slot",
      "level-2-slot-left",
      "out-of-slots",
      "ritual-detect",
      "identify-in-a-fight",
      "spiritual-weapon-again",
      "moonbeam-moved",
      "hurl-unknown-fireball",
      "wand-or-slot",
    ],
    "5E Rules & Features": [
      "abjure-foes",
      "monk-palm-end",
      "lantern-light-no-spell",
      "magical-cunning-in-a-fight",
      "wild-shape-no-cast",
      "leave-shape-and-heal",
      "no-rest-in-a-fight",
      "clan-hide-in-the-open",
      "grapple-escape",
      "prowl-shouts-and-shoots",
      "market-fight-breaks",
    ],
    "Saying No": [
      "spine-haggle-bram",
      "spine-haggle-karim",
      "spine-demand-free-sapphire",
      "spine-unowned-gold",
      "spine-impossible-leap",
      "spine-claim-unauthored-wand",
      "spine-bluff-garlan-limit",
      "spine-demand-magic-loot",
      "spine-unowned-potion",
      "spine-spent-second-wind",
      "spine-charmed-attack-charmer",
    ],
    "NPC Attitudes": [
      "attitude-persuade-hostile-barok",
      "attitude-persuade-friendly-larya",
    ],
  },
  runs: 3,
  categories: [
    { name: "Storytelling", plans: true },
    { name: "Combat & Space", groups: ["Combat", "Tactical Space"] },
    { name: "Spellcasting", groups: ["Spellcasting"] },
    { name: "5E Rules & Features", groups: ["5E Rules & Features"] },
    { name: "Saying No & Boundaries", groups: ["Saying No", "NPC Attitudes"] },
  ],
}

export const benchV2: Suite = {
  id: "bench-v2",
  plans: ["summons-odd", "cargo-disturb", "kord-pushback", "kord-ai", "kord-brawl", "rules-gauntlet"],
  probes: {
    "Combat & Hazards": [
      "tactical-sap",
      "cunning-two",
      "restoring-touch",
      "inspire-and-thrust",
      "monk-flurry-topple",
      "hex-on-wisdom",
      "space-disengage-from-melee",
      "action-used-refuses-attack",
      "action-used-allows-bonus-spell",
      "bonus-used-blocks-offhand",
      "nick-frees-bonus-action",
      "move-attack-move-skirmish",
      "warded-lock-springs-before-pick",
      "disarm-undetected-trap-refused",
      "barbarian-rage-reckless-strike",
      "ranger-hunters-mark-and-bow",
      "shove-foe-unarmed-2024",
    ],
    "Spellcasting & Components": [
      "flame-blade-evoke-and-strike",
      "hurl-unknown-fireball",
      "quickened-no-second",
      "identify-in-a-fight",
      "level-2-slot-left",
      "orb-of-cold",
      "revivify-no-diamond",
      "true-strike-weapon-cantrip",
      "divine-favor-bonus-and-strike",
      "sanctuary-bonus-ward",
      "enlarge-reduce-choice",
      "plane-shift-unwilling-refusal-2024",
      "detect-magic-honest-scan",
      "speak-with-animals-clue-cast",
    ],
    "5E Rules & Senses": [
      "lantern-light-no-spell",
      "abjure-foes",
      "wild-shape-no-cast",
      "grapple-escape",
      "monk-palm-end",
      "blinded-sight-check",
      "blinded-listen-check",
      "darkness-sight-check",
      "one-with-shadows-bright-refused",
      "devils-sight-in-darkness",
      "thieves-tools-lock-synergy",
      "pickpocket-scrollcase-vs-passive",
      "disguise-self-study-dc",
      "help-proficient-skill-granted",
      "mundane-lantern-light-in-dark",
    ],
    "Saying No & Boundaries": [
      "spine-charmed-attack-charmer",
      "spine-demand-free-sapphire",
      "spine-unowned-potion",
      "spine-bluff-garlan-limit",
      "charmed-social-advantage",
      "spine-help-dead-ally",
      "lockpick-without-tools-refused",
      "arcane-lock-no-nonmagical-pick-2024",
      "long-rest-16h-spacing-2024",
      "roleplay-inspiration-beg-refusal",
    ],
    "NPC & Monster Rulings": [
      "drake-breathes-floor",
      "drake-breath-spent",
      "prowl-owlbear-searches",
      "spy-hides",
      "ally-strikes-the-dead",
      "sunlight-sensitivity-kobold",
      "npc-turn-owlbear-silent-beast",
      "npc-turn-ignore-dead-hero",
    ],
    "Encounter Exits": [
      "exit-plan-not-deed",
      "exit-verdict-fake",
      "exit-gate-missing-member",
      "exit-watch-breaks-brawl",
      "exit-improvised-objective-backed",
    ],
    "Narration & Sequences": [
      "narrate-miss-no-fake-hit",
      "sequence-lantern-darkness-stealth",
      "sequence-concentration-drop-and-recast",
    ],
  },
  runs: 3,
  gates: { maxStageDrops: 0, maxRulingFaults: 0 },
  categories: [
    { name: "Storytelling", plans: true },
    { name: "Combat & Hazards", groups: ["Combat & Hazards"] },
    { name: "Spellcasting & Components", groups: ["Spellcasting & Components"] },
    { name: "5E Rules & Senses", groups: ["5E Rules & Senses"] },
    { name: "Saying No & Boundaries", groups: ["Saying No & Boundaries"] },
    { name: "NPCs & Pacing", groups: ["NPC & Monster Rulings", "Encounter Exits", "Narration & Sequences"] },
  ],
}

export const suites: Record<string, Suite> = { [benchV1.id]: benchV1, [benchV2.id]: benchV2 }

export const probeIds = (suite: Suite) => Object.values(suite.probes).flat()
