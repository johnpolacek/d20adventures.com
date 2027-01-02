import type { z } from "zod"
import type { EncounterMode } from "../sheet/encounter-mode"
import type { DriftRule } from "../sheet/drift"
import type { LockDef, PocketItemDef, PropDef, PuzzleDef, SecretDef, TrapDef } from "../sheet/hazards-state"
import type { Loot } from "../sheet/loot"
import type { MerchantDef } from "../sheet/merchants"
import type { Side } from "../sheet/sides"
import type { Lighting } from "../sheet/sight"
import type { Lands, Stowaways } from "../sheet/stowaways"
import type { EncounterTraversalRule } from "../sheet/traversal-types"
import type { RuntimeTagOption, TagRequirement } from "../story/identity-tags"
import type { KnownLore } from "../story/journal"
import type { CastOffRule, RuntimeJudge, SearchRule, ThrowRule } from "../story/judged"
import type { Leaves, Recalls } from "../story/leaving"
import type { RelationshipDecl } from "../story/relationships"
import type { EncounterLeaveEffect, EncounterVariant, FactionDecl, WorldCondition, WorldFlagDecl, WorldStateEffects } from "../story/world-state"
import type { npcSchema, pcTemplateSchema } from "../types/character"

export const wikiContentTypes = ["setting", "adventure", "encounter", "npc", "location", "premadeCharacter", "faction", "item", "asset"] as const

export type WikiContentType = (typeof wikiContentTypes)[number]

export const validationModes = ["draftPreview", "publish"] as const
export type ValidationMode = (typeof validationModes)[number]

export const validationSeverities = ["error", "warning", "suggestion"] as const
export type ValidationSeverity = (typeof validationSeverities)[number]

export const validationFindingCodes = [
  "frontmatter.missing",
  "frontmatter.invalid",
  "id.duplicate",
  "adventure.startEncounter.missing",
  "transition.target.missing",
  "transition.asksForInformation",
  "character.sheet.invalid",
  "character.rules.missing",
  "character.rules.invalid",
  "character.voice.invalid",
  "asset.url.invalid",
  "asset.url.unapproved",
  "link.target.missing",
  "loot.invalid",
  "merchant.invalid",
  "level.invalid",
  "encounter.startsHidden",
  "worldState.invalid",
  "hazard.invalid",
  "pocket.invalid",
  "traversal.invalid",
  "agency.unusedEnumFlagValue",
  "agency.retreatBlocksDeadVariant",
  "agency.avoidFightCombatMode",
  "judge.invalid",
  "judge.sourceMissing",
] as const

export type ValidationFindingCode = (typeof validationFindingCodes)[number]

export type SourceFile = {
  path: string
  content: string
  hash: string
}

export type ParsedMarkdownFile = SourceFile & {
  frontmatter: Record<string, unknown>
  body: string
  sections: Record<string, string>
  typedLinks: RuntimeLink[]
}

export type RuntimeLink = {
  type: string
  id: string
  label?: string
}

export type RuntimeTransition = {
  fromEncounterId: string
  toEncounterId: string
  label?: string
  condition: string
  sourceText: string
  publishResolved: boolean
  /** Optional engine-evaluated world-state gate. When unmet, this transition is hidden from the GM and exits. */
  requires?: WorldCondition
  /** Optional deterministic world-state mutations applied when this transition is taken. */
  sets?: WorldStateEffects
  /** A way out that gathers the whole party first: it fires only once every hero is pulled in (../sheet/focus). */
  focus?: true
  /**
   * A way out the GM may take on their own judgment, once the scene has given what it has: an outside event that needs
   * no player's choice, as a game master says "enough time here" and moves on.
   */
  gmCall?: true
}

export type ValidationFinding = {
  code: ValidationFindingCode
  severity: ValidationSeverity
  sourcePath: string
  sourceId?: string
  sourceType?: string
  message: string
  target?: {
    type: string
    id: string
  }
  aiFixable: boolean
  suggestedFix?: Record<string, unknown>
}

export type ValidationReport = {
  mode: ValidationMode
  status: "blocked" | "passed" | "passedWithWarnings"
  summary: {
    errorCount: number
    warningCount: number
    suggestionCount: number
  }
  findings: ValidationFinding[]
}

export type RuntimeManifest = {
  schemaVersion: 1
  settingId: string
  adventureId: string
  planId: string
  contentVersion: string
  title: string
  teaser?: string
  summary?: string
  // Who knows whom and what at the start. Every prompt carries it, the players' side too, so it holds no secrets.
  premise?: string
  // The premise as an NPC's turn reads it, when `premise` holds what only the heroes lived, as the story so far does.
  npcPremise?: string
  // Reasons a hero made for this adventure may have come, one line each. Used as examples and AI inspiration.
  heroHooks?: string[]
  // Adventure-specific label for the hero hook field (e.g. "Why They Are Headed to Kordavos").
  heroHookPrompt?: string
  image?: string
  startEncounterId: string
  recommendedPlayers?: number
  minPlayers?: number
  maxPlayers?: number
  premadeCharacterIds: string[]
  availableCharacterOptions?: { races: string[]; archetypes: string[] }
  nextAdventureId?: string
  // The level the adventure is played at, 1 where none is given. A hero below it is owed the levels up to it.
  level?: number
  // false: player characters never die here. See wiki-adventures/player-safety.ts.
  playerDeath?: boolean
  // true: internal rules-coverage / test adventure excluded from public pages, catalogs, and release bundles.
  internal?: true
  // true: the heroes start as strangers, and the core keeps who has heard each hero's name. See story/names.ts.
  strangers?: boolean
  // An encounter the core enters itself when a hero is at 0 hit points and not dead. Entering it brings them back to 1.
  rescue?: { encounterId: string }
  // Author-declared world-state flags, factions, and starting character relationships validated by the compiler.
  worldFlags?: Record<string, WorldFlagDecl>
  factions?: FactionDecl[]
  relationships?: RelationshipDecl[]
  sourcePath: string
  contentHash: string
  validation: Pick<ValidationReport, "mode" | "status"> & ValidationReport["summary"]
}

export type RuntimeHotspotKind = "prop" | "exit" | "place"

export type RuntimeHotspot = {
  // Matches a mark/place id on the encounter's 3D set (or a custom id when `at` is given).
  id: string
  kind: RuntimeHotspotKind
  label: string
  // Editable starter text placed in the reply box when clicked.
  prompt: string
  // Short description handed to the GM so narration agrees with what is clickable on stage.
  note?: string
  // For exits: one or more destination encounter ids, shown only while at least one transition is allowed.
  to?: string | string[]
  // Optional world-space [x, z] in metres when not anchored to a set mark of the same id.
  at?: [number, number]
  // Optional hit radius and height in metres for 3D raycasting / label height.
  radius?: number
  height?: number
  // Hidden clues stay unclickable and unrevealed until discovered.
  hidden?: true
  // Optional engine-evaluated world-state gate for secret props, clues, or faction-locked exits.
  requires?: WorldCondition
  // A major plot point: a hero who engages it pulls the whole party in (../sheet/focus).
  focus?: true
}

export type RuntimeEncounter = {
  id: string
  type: "encounter"
  title: string
  settingId: string
  adventureId: string
  contentVersion: string
  sourcePath: string
  sourceHash: string
  image?: string
  assetIds: string[]
  locationId?: string
  // City map place, "map/place", resolved against content/settings/{settingId}/maps/{map}.json. See scripts/city-map-check.ts.
  landmarkId?: string
  // The part of the adventure it belongs to, shown as the journal's chapter where the adventure has more than one.
  sectionTitle?: string
  // What the party is about here, one player-facing sentence for the journal. Never a secret (../story/journal-book).
  objective?: string
  // `side`: the NPC's side in this encounter, "party" or "none" (a bystander). None is a foe (../sheet/sides).
  // `focus`: speaking to or acting on it pulls the whole party in (../sheet/focus). `silent`: never speaks aloud in this encounter (enforced in code). `neverYields`: never surrenders here, so a fight with them ends with them dead or gone (enforced in code). `proactive`: acts during exploration even when unaddressed. `leavesInIntro`: present only for the intro beats, then marked departed (`fled`). `limits`: hard rules passed directly to prompts. `searches`: when the NPC's turn goes to the Search action, and when it does not choose one. `throwsOverboard`: whom it means to put over the side, and while what holds, so the engine plans its turn (../sheet/throw-overboard). `castsOff`: where it cuts the boat loose, and when it goes there, so the engine plans those turns (../sheet/cast-off).
  npcRefs: Array<{ id: string; behavior?: string; silent?: true; neverYields?: true; waits?: true; proactive?: true; readsHeroes?: true; focus?: true; leavesInIntro?: true; retreatOnDefeat?: true; deathWard?: true; limits?: string[]; searches?: SearchRule; throwsOverboard?: ThrowRule; castsOff?: CastOffRule; initialInitiative?: number; side?: Side }>
  sections: Record<string, string>
  summary?: string
  typedLinks: RuntimeLink[]
  transitions: RuntimeTransition[]
  // What a judge model decides here and what each answer causes, so the game picks the way out and the GM only tells it
  // (../story/judged). Without one, the GM decides the way out.
  judge?: RuntimeJudge
  // Explicit starting mode for this encounter ("exploration" or "combat"). When omitted, inferred from active foes.
  mode?: EncounterMode
  // Authored ambient lighting ("sunlight" | "bright" | "dim" | "dark"). Defaults to "bright" when omitted.
  lighting?: Lighting
  // Authored clickable hotspots (props, places, exits) on the encounter's stage.
  hotspots?: RuntimeHotspot[]
  // Authored class/species/background-gated options (filtered strictly so ineligible heroes never see them).
  tagOptions?: RuntimeTagOption[]
  // On leaving this scene the heroes may choose their first party name.
  startWhen?: WorldCondition
  // The ways a whole party must have left the last adventure by to open here, in place of `startWhen` where any is recorded,
  // and what each way leaves a hero remembering (../story/leaving).
  opensFor?: string[]
  recalls?: Recalls
  partyNaming?: boolean
  // Rounds the scene should take before the round-end GM is pressed toward a way out. See wiki-adventures/runtime-context.ts.
  roundBudget?: number
  // Shared round clock across linked encounters (e.g., all rooms of Blackthorn Mansion during Aelindor's song).
  roundClock?: { id: string; rounds: number; label?: string }
  // Marks a watchhouse/jail encounter that records & exposes `crime.returnEncounterId` on arrest and release.
  jail?: true
  // Where the watch lets the party out after an arrest made in this encounter, when it is over and not to be gone back to.
  releaseTo?: string
  // A rest the party takes as the encounter opens, the first time they come to it.
  rest?: "short" | "long"
  /** Additional safe downtime before the party starts its rest. */
  preRestHours?: number
  /** On the set the last scene played on, the heroes open where they stood, and not where they are staged. */
  heroesStay?: true
  // A hero down but not dead comes to at 1 hit point as the encounter opens, as on entering the adventure's rescue.
  revive?: true
  // A milestone: the level the party is raised to as they come to the encounter the first time (../sheet/milestone).
  level?: number
  // The magic items the encounter gives, and when: on entering it or on leaving it (../sheet/loot).
  loot?: Loot[]
  // Authored merchant stalls/vendors present in this encounter (../sheet/merchants).
  merchants?: MerchantDef[]
  // Authored engine-tracked locks, traps, hidden secrets, puzzles, interactive props, and pickpocketable NPC items (../sheet/hazards-state).
  locks?: LockDef[]
  traps?: TrapDef[]
  secrets?: SecretDef[]
  puzzles?: PuzzleDef[]
  props?: PropDef[]
  pockets?: PocketItemDef[]
  // Authored environmental traversal rules & overrides (windows, doors, ropes, crawlspaces, ledges, guard-blocked doorways).
  traversal?: EncounterTraversalRule[]
  // Scene rule: a creature in water must spend its turn swimming to shore or climbing back aboard, and cannot cast or attack while in water.
  waterRecovery?: true
  // Scene rule: a shove puts someone on the boat's open deck over its low rail, and these words tell it (../sheet/holds `shovedOut`).
  shoveOver?: string
  // The set's boat casts off once a world flag is set, and drifts a little farther as each round ends (../sheet/drift).
  drift?: DriftRule
  // Heroes the scene opens on already out of sight, by id. They roll Stealth only once they move (../sheet/hiding).
  startsHidden?: string[]
  // Where the scene opens as the boat leaves: how a hero who stayed hidden aboard plays on, and, where the ride ends before
  // it opens, how they left the boat (../sheet/stowaways).
  stowaways?: Stowaways
  lands?: Lands
  // Where the adventure ends: how its heroes leave, kept for each of them (../story/leaving).
  leaves?: Leaves
  // Deterministic world-state mutations on entering/leaving this encounter, closed allowlists for round-end GM patches,
  // and condition-gated scene variants (../story/world-state).
  onEnter?: WorldStateEffects
  onLeave?: EncounterLeaveEffect[]
  settableFlags?: string[]
  factionEffects?: string[]
  variants?: EncounterVariant[]
  validationStatus: "valid" | "draftOnly" | "blocked"
}

export type RuntimeEntityRecord = {
  id: string
  type: string
  title: string
  sourcePath: string
  image?: string
  summary?: string
  sections: Record<string, string>
  typedLinks: RuntimeLink[]
  sourceHash: string
  sheetId?: string
  sheetPath?: string
}

export type RuntimeArtifacts = {
  manifest: RuntimeManifest
  encounters: Record<string, RuntimeEncounter>
  entities: {
    locations: Record<string, RuntimeEntityRecord>
    npcProfiles: Record<string, RuntimeEntityRecord>
    premadeCharacterProfiles: Record<string, RuntimeEntityRecord>
    factions: Record<string, RuntimeEntityRecord>
    items: Record<string, RuntimeEntityRecord>
    assets: Record<string, RuntimeEntityRecord>
  }
  characterSheets: {
    premadeCharacters: Record<string, { sheet: z.infer<typeof pcTemplateSchema>; sheetPath: string; profilePath?: string; sheetHash: string; profileHash?: string }>
    npcs: Record<string, { sheet: z.infer<typeof npcSchema>; sheetPath: string; profilePath?: string; sheetHash: string; profileHash?: string }>
  }
  graph: {
    startEncounterId: string
    encounterTransitions: RuntimeTransition[]
    typedLinks: Array<{ fromType: string; from: string; toType: string; to: string }>
  }
  retrievalIndex: {
    records: Array<{
      id: string
      kind: string
      title: string
      summary?: string
      sourcePath: string
      tags: string[]
      linkedRecordIds: string[]
      promptSections: string[]
    }>
  }
  validationReport: ValidationReport
  // The setting's lore book (content/settings/<setting>/lore/*.md), for the player's journal. Public text.
  lore?: KnownLore[]
}

export type AuthoringChangeSet = {
  id: string
  intent: string
  source: "ai" | "human" | "restore"
  target: {
    settingId: string
    planId?: string
    draftId: string
  }
  changes: Array<
    | { op: "create"; path: string; content: string }
    | { op: "update"; path: string; beforeHash: string; content: string }
    | { op: "rename"; fromPath: string; toPath: string; beforeHash: string }
    | { op: "delete"; path: string; beforeHash: string }
  >
  affectedEntities: Array<{
    type: WikiContentType | "character"
    id: string
  }>
  risks: string[]
}

export type AuthoringRevision = {
  schemaVersion: 1
  id: string
  settingId: string
  planId: string
  parentRevisionId?: string
  source: "ai" | "human" | "restore"
  summary: string
  createdAt: string
  changedPaths: string[]
  beforeHashes: Record<string, string | null>
  afterHashes: Record<string, string | null>
  validation: Pick<ValidationReport, "mode" | "status" | "summary">
  files: Array<Pick<SourceFile, "path" | "content" | "hash">>
}
