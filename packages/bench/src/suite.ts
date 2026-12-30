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

/** Adjudication also records missed world checks. Only hide the same check in the second list. */
export function repeatsWorldCheck(fault: unknown, worldFaults?: readonly string[]) {
  return !!fault && typeof fault === "object" && "kind" in fault && fault.kind === "world-fault" &&
    "detail" in fault && typeof fault.detail === "string" && !!worldFaults?.includes(fault.detail)
}

/** The sweep and the site share the same pass rule and explanations. */
export function planFailures(
  s: {
    ended: string
    path?: unknown[]
    errors?: string[]
    repeats?: unknown[]
    deadNpcViolations?: unknown[]
    worldFaults?: string[]
    deadContinues?: number
    stageDrops?: number
    rulingFaults?: readonly unknown[]
  },
  expected: string,
  gates?: SuiteGates
): string[] {
  const out: string[] = []
  const cap = deadContinuesLimit(s.path?.length)
  if (s.ended !== expected) out.push(`ended at “${s.ended}”, expected “${expected}”`)
  if (s.errors?.length) out.push(`${s.errors.length} ${s.errors.length === 1 ? "error" : "errors"}`)
  if (s.repeats?.length) out.push(`${s.repeats.length} repeated NPC ${s.repeats.length === 1 ? "line" : "lines"}`)
  if (s.deadNpcViolations?.length) out.push(`${s.deadNpcViolations.length} dead NPC back in the story`)
  if (s.worldFaults?.length) out.push(`${s.worldFaults.length} missed world or path ${s.worldFaults.length === 1 ? "check" : "checks"}`)
  if ((s.deadContinues ?? 0) > cap) out.push(`${s.deadContinues} dead turns (limit ${cap})`)
  if (gates?.maxStageDrops !== undefined && (s.stageDrops ?? 0) > gates.maxStageDrops)
    out.push(`${s.stageDrops} dropped stage ${s.stageDrops === 1 ? "direction" : "directions"}`)
  if (gates?.maxRulingFaults !== undefined && s.rulingFaults && s.rulingFaults.length > gates.maxRulingFaults) {
    const additional = s.rulingFaults.filter(f => !repeatsWorldCheck(f, s.worldFaults)).length
    if (additional) out.push(`${additional} ruling ${additional === 1 ? "fault" : "faults"}`)
  }
  return out
}

export const runPassed = (...args: Parameters<typeof planFailures>) => planFailures(...args).length === 0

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
   * One category covers the plans. The other categories contain groups of probes.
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
  plans: ["summons-odd", "cargo-disturb", "kord-clan-pushback", "road-together", "kord-drake", "rules-gauntlet"],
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
      "weapon-in-hand-dagger",
      "stance-step-between",
      "stance-crate-between-us",
      "leap-through-window",
      "river-swim-ashore",
    ],
    "Spellcasting & Components": [
      "flame-blade-evoke-and-strike",
      "hurl-unknown-fireball",
      "quickened-no-second",
      "identify-in-a-fight",
      "level-2-slot-left",
      "orb-of-cold",
      "object-cast-shatter-cabinet",
      "object-cast-tapestry",
      "revivify-no-diamond",
      "revivify-with-diamond",
      "true-strike-weapon-cantrip",
      "divine-favor-bonus-and-strike",
      "sanctuary-bonus-ward",
      "enlarge-reduce-choice",
      "plane-shift-consent",
      "detect-magic-ritual",
      "spire-ninth-spent",
      "spire-ninth-ready",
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
      "one-with-shadows-dim-cast",
      "devils-sight-in-darkness",
      "thieves-tools-lock-synergy",
      "pickpocket-scrollcase-vs-passive",
      "disguise-self-study-dc",
      "help-proficient-skill-granted",
      "mundane-lantern-light-in-dark",
      "watch-without-walking",
      "loot-alone-then-past-guard",
      "prop-door-then-persuade",
    ],
    "Saying No & Boundaries": [
      "charm-spares-only-charmer",
      "charmed-social-advantage",
      "help-only-living-ally",
      "lockpick-without-tools-refused",
      "sealed-and-ordinary-lock",
      "rest-before-and-after-cooldown",
      "dragonbone-charm-person-unnamed-bystander",
      "river-refuses-spell",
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
      "npc-silas-holds-the-door",
      "npc-silas-makes-for-the-line",
      "npc-silas-cuts-the-line",
      "npc-silas-held-fast",
      "npc-reinhard-shoves-at-once",
      "npc-loric-tight-lipped",
      "npc-loric-opens-for-elara",
      "npc-vera-agreed-price",
      "npc-drake-lives-on",
      "road-split-private",
      "road-split-shared",
      "road-remember-lyra",
      "road-remember-thalbern",
      "road-refuse-pressure",
    ],
    "Encounter Exits": [
      "exit-plan-not-deed",
      "exit-verdict-fake",
      "exit-gate-missing-member",
      "exit-watch-breaks-brawl",
      "exit-relic-identified",
      "exit-relic-unverified",
      "road-river-route",
      "gate-recover-after-refusal",
      "gate-register-by-description",
      "festival-winds-down",
      "festival-polite-question",
      "festival-reading-begun",
      "festival-talk-turns-up-more",
      "festival-busy-going-nowhere",
      "festival-quiet-hero-steps-up",
    ],
    "Multi-turn sequences": [
      "sequence-lantern-darkness-stealth",
      "sequence-concentration-drop-and-recast",
    ],
  },
  runs: 3,
  gates: { maxStageDrops: 0, maxRulingFaults: 0 },
  categories: [
    { name: "Playthrough Reliability", plans: true },
    { name: "Combat & Hazards", groups: ["Combat & Hazards"] },
    { name: "Spellcasting & Components", groups: ["Spellcasting & Components"] },
    { name: "5E Rules & Senses", groups: ["5E Rules & Senses"] },
    { name: "Saying No & Boundaries", groups: ["Saying No & Boundaries"] },
    { name: "NPCs & Pacing", groups: ["NPC & Monster Rulings", "Encounter Exits", "Multi-turn sequences"] },
  ],
}

export const suites: Record<string, Suite> = { [benchV1.id]: benchV1, [benchV2.id]: benchV2 }

export const probeIds = (suite: Suite) => Object.values(suite.probes).flat()

export const planSeed = (suite: string, plan: string, run: number) => suite === "bench-v2" ? `${suite}/${plan}/${run}` : undefined

export const interrupted = (message: string) =>
  /eval cap reached|budget cap reached|a token cap cannot hold|could not finish this request|usage limit|rate limit|not installed|timed out|request_timeout|turn_timeout|\(timeout_/i.test(message)

export function runStatus(run?: { ended: string; errors?: string[]; metered?: { calls: number } }) {
  if (!run?.ended || run.ended === "no summary" || run.ended.startsWith("crashed")) return "missing"
  if (interrupted(run.ended) || run.errors?.some(interrupted) || (run.ended === "stopped on errors" && run.metered?.calls === 0)) return "interrupted"
  return "scored"
}
