import { sheetProblems } from "@d20/gm-core/sheet/derive"
import { driftRuleSchema } from "@d20/gm-core/sheet/drift"
import { lockDefSchema, pocketItemDefSchema, propDefSchema, puzzleDefSchema, secretDefSchema, trapDefSchema } from "@d20/gm-core/sheet/hazards-state"
import { lootProblems, lootSchema } from "@d20/gm-core/sheet/loot"
import { merchantDefSchema, merchantProblems } from "@d20/gm-core/sheet/merchants"
import { isToolId } from "@d20/gm-core/sheet/tools"
import { SIDES } from "@d20/gm-core/sheet/sides"
import { lightingSchema } from "@d20/gm-core/sheet/sight"
import { landsSchema, stowawaysSchema } from "@d20/gm-core/sheet/stowaways"
import { encounterTraversalRuleSchema } from "@d20/gm-core/sheet/traversal-types"
import { isStatBlock } from "@d20/gm-core/sheet/stat-block"
import { authoredStory } from "@d20/gm-core/story/authored"
import { castOffRuleSchema, sceneConditionRefs, searchRuleSchema, throwRuleSchema } from "@d20/gm-core/story/judged"
import { leavesSchema, recallsSchema } from "@d20/gm-core/story/leaving"
import { relationshipDeclSchema } from "@d20/gm-core/story/relationships"
import {
  encounterLeaveEffectSchema,
  encounterVariantSchema,
  factionDeclSchema,
  isValidFlagValue,
  worldConditionRefs,
  worldConditionSchema,
  worldFlagDeclSchema,
  worldStateEffectsSchema,
  type WorldCondition,
  type WorldStateEffects,
} from "@d20/gm-core/story/world-state"
import { isVoice, VOICE_IDS } from "@d20/ui/sound/voices"
import { z } from "zod"
import { npcSchema, pcTemplateSchema } from "@/types/character"
import { hashJson } from "./hash"
import { checkJudge, compileJudge, npcConditions } from "./judge-check"
import { parseMarkdownFile } from "./markdown"
import { isAllowedS3Url } from "./s3-keys"
import type { ParsedMarkdownFile, RuntimeArtifacts, RuntimeEncounter, RuntimeEntityRecord, RuntimeTransition, SourceFile, ValidationFinding, ValidationMode } from "./types"
import { createValidationReport, modeSeverity } from "./validation"

const adventureFrontmatterSchema = z.object({
  id: z.string().min(1),
  type: z.literal("adventure"),
  title: z.string().min(1),
  settingId: z.string().min(1),
  startEncounter: z.string().min(1),
  image: z.string().optional(),
  recommendedPlayers: z.number().optional(),
  minPlayers: z.number().optional(),
  maxPlayers: z.number().optional(),
  premadeCharacters: z.array(z.string()).optional(),
  availableCharacterOptions: z
    .object({
      races: z.array(z.string()),
      archetypes: z.array(z.string()),
    })
    .optional(),
  nextAdventure: z.string().optional(),
  // The level the adventure is played at. 1 where none is given.
  level: z.number().int().min(1).max(20).optional(),
  playerDeath: z.boolean().optional(),
  // Internal rules-coverage / test adventure: excluded from public discovery, site pages, and release bundles.
  internal: z.boolean().optional(),
  strangers: z.boolean().optional(),
  heroHookPrompt: z.string().min(1).optional(),
  rescue: z.object({ encounter: z.string().min(1) }).optional(),
  worldFlags: z.record(z.string().min(1), worldFlagDeclSchema).optional(),
  factions: z.array(factionDeclSchema).optional(),
  relationships: z.array(relationshipDeclSchema).optional(),
})

const commonFrontmatterSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  title: z.string().min(1),
  settingId: z.string().min(1),
  adventureId: z.string().optional(),
  image: z.string().optional(),
  summary: z.string().optional(),
  sheet: z.string().optional(),
  // Optional Kokoro TTS voice id for an NPC or premade character (e.g. "bm_fable", "bf_isabella").
  voice: z.string().min(1).optional(),
  location: z.string().optional(),
  landmark: z.string().optional(),
  // The part of the adventure an encounter belongs to, and what the party is about in it, for the player's journal.
  sectionTitle: z.string().optional(),
  objective: z.string().min(1).optional(),
  npcs: z
    .array(
      z.union([
        z.string(),
        z.object({
          id: z.string().min(1),
          behavior: z.string().optional(),
          // True when this NPC never speaks aloud in this encounter. Enforced in code (story/clean.ts) and prompts.
          silent: z.boolean().optional(),
          // True when this NPC never surrenders here: no roll, turn or round end marks them yielded, so they die or get away.
          neverYields: z.literal(true).optional(),
          // True when this NPC takes a turn only once a hero speaks to it, acts on it or goes to it (services/npc-turn-service.ts).
          waits: z.boolean().optional(),
          // True when this NPC acts on its own during exploration even when unaddressed (e.g. a sentry or ticking clock).
          proactive: z.boolean().optional(),
          // True when this NPC reads the heroes' pasts and errands, as a fortune teller does: its turns are given each
          // hero's background and motivation from their sheet (packages/gm-core/src/services/npc-turn-generation-service.ts).
          readsHeroes: z.boolean().optional(),
          // True for a major plot point: a hero who speaks to or acts on this NPC pulls the whole party in (packages/gm-core/src/sheet/focus.ts).
          focus: z.boolean().optional(),
          // True when this NPC appears in the encounter's intro beats and leaves immediately afterward (takes no turns and is absent from the live scene).
          leavesInIntro: z.boolean().optional(),
          retreatOnDefeat: z.literal(true).optional(),
          deathWard: z.literal(true).optional(),
          // Explicit hard limits for this NPC in this encounter, passed directly to prompts.
          limits: z.array(z.string().min(1)).optional(),
          // When this NPC's turn goes to the Search action, whatever its model would choose, and when it does not choose one.
          searches: searchRuleSchema.optional(),
          // Whom this NPC means to put overboard, and while what holds. The engine then plans its turns.
          throwsOverboard: throwRuleSchema.optional(),
          // Where this NPC cuts the scene's boat loose, when it makes for it, and how the game tells both turns.
          castsOff: castOffRuleSchema.optional(),
          initialInitiative: z.number().optional(),
          // "party" for one who fights beside the heroes here, "none" for a bystander. Unmarked is a foe.
          side: z.enum(SIDES).optional(),
        }),
      ])
    )
    .optional(),
  assets: z.array(z.string()).optional(),
  mode: z.enum(["exploration", "combat"]).optional(),
  lighting: lightingSchema.optional(),
  hotspots: z
    .array(
      z.object({
        id: z.string().min(1),
        kind: z.enum(["prop", "exit", "place"]).default("prop"),
        label: z.string().min(1).max(80),
        prompt: z.string().min(1).max(200),
        note: z.string().max(400).optional(),
        to: z.union([z.string().min(1), z.array(z.string().min(1)).min(1)]).optional(),
        at: z.tuple([z.number(), z.number()]).optional(),
        radius: z.number().positive().max(20).optional(),
        height: z.number().positive().max(20).optional(),
        hidden: z.boolean().optional(),
        requires: worldConditionSchema.optional(),
        // True for a major plot point: a hero who engages it pulls the whole party in. On an exit, its way out waits
        // until every hero is pulled in (packages/gm-core/src/sheet/focus.ts).
        focus: z.boolean().optional(),
      })
    )
    .optional(),
  // Authored class/species/background-gated encounter options (filtered strictly per eligible hero).
  tagOptions: z
    .array(
      z.object({
        id: z.string().min(1),
        label: z.string().min(1).max(100),
        requires: z
          .object({
            class: z.array(z.string().min(1)).optional(),
            species: z.array(z.string().min(1)).optional(),
            background: z.array(z.string().min(1)).optional(),
          })
          .refine((r) => Boolean(r.class?.length || r.species?.length || r.background?.length), {
            message: "tagOption.requires must specify at least one class, species, or background",
          }),
        prompt: z.string().min(1).max(200).optional(),
        note: z.string().min(1).max(500),
        to: z.string().min(1).optional(),
      })
    )
    .optional(),
  startWhen: worldConditionSchema.optional(),
  // How a party left the last adventure, and where that opens this one and what each hero remembers of it.
  opensFor: z.array(z.string().min(1)).min(1).optional(),
  recalls: recallsSchema.optional(),
  partyNaming: z.boolean().optional(),
  roundBudget: z.number().int().positive().optional(),
  roundClock: z
    .object({
      id: z.string().min(1).max(80),
      rounds: z.number().int().positive(),
      label: z.string().min(1).max(120).optional(),
    })
    .optional(),
  jail: z.boolean().optional(),
  releaseTo: z.string().min(1).optional(),
  // The party takes this rest as the encounter opens: the night before the ball, an hour at the inn.
  rest: z.enum(["short", "long"]).optional(),
  preRestHours: z.number().int().positive().optional(),
  // On the set the last scene played on, the heroes open where they stood, unless a foe comes in there.
  heroesStay: z.literal(true).optional(),
  // A hero down but not dead comes to at 1 hit point as the encounter opens: the cold river wakes one thrown in.
  revive: z.boolean().optional(),
  // A milestone: the level the party is raised to as they come here the first time, as BG3 levels a party mid-act.
  level: z.number().int().min(1).max(20).optional(),
  // Magic items the encounter gives, each by its SRD id, and when: `on: enter` or `on: leave`, with `to` naming the
  // transition where it is given on leaving by one alone. Each is read and checked below, so a wrong one is a finding.
  loot: z.array(z.unknown()).optional(),
  // Authored merchants present in this encounter, validated against SRD items/prices and encounter NPCs.
  merchants: z.array(z.unknown()).optional(),
  // Authored engine-tracked locks, traps, hidden secrets, puzzles, interactive props, and pickpocketable NPC items.
  locks: z.array(z.unknown()).optional(),
  traps: z.array(z.unknown()).optional(),
  secrets: z.array(z.unknown()).optional(),
  puzzles: z.array(z.unknown()).optional(),
  props: z.array(z.unknown()).optional(),
  pockets: z.array(z.unknown()).optional(),
  // Authored environmental traversal rules & overrides (windows, ropes, crawlspaces, ledges, guard-blocked doors).
  traversal: z.array(z.unknown()).optional(),
  // Scene rule: anyone in the water must spend their next turn swimming to shore or climbing back aboard, and cannot cast or attack while in water.
  waterRecovery: z.boolean().optional(),
  // Scene rule: a shove puts someone on the boat's open deck over its low rail. The words end "is pushed ...".
  shoveOver: z.string().min(1).optional(),
  // The set's boat casts off once a world flag is set, and drifts a little farther as each round ends.
  drift: driftRuleSchema.optional(),
  // Heroes the scene opens on already out of sight, by id. An intro that tells a hero hiding must have it, and an empty
  // list says their hiding is what they rolled for before.
  startsHidden: z.array(z.string().min(1)).optional(),
  // A hero who stayed hidden aboard the boat as it left: how they play on, and how they leave it where the ride is over.
  stowaways: stowawaysSchema.optional(),
  lands: landsSchema.optional(),
  // Where the adventure ends: how its heroes leave, for the next adventure to open on.
  leaves: leavesSchema.optional(),
  // Deterministic world-state mutations, allowlists, condition-gated variants, and per-transition rules.
  onEnter: worldStateEffectsSchema.optional(),
  onLeave: z.array(encounterLeaveEffectSchema).optional(),
  settableFlags: z.array(z.string().min(1)).optional(),
  factionEffects: z.array(z.string().min(1)).optional(),
  variants: z.array(encounterVariantSchema).optional(),
  transitionRules: z
    .array(
      z.object({
        to: z.string().min(1),
        requires: worldConditionSchema.optional(),
        sets: worldStateEffectsSchema.optional(),
        // True for a way out that gathers the whole party first: it fires only once every hero is pulled in.
        focus: z.boolean().optional(),
        // True for a way out the GM may take on their own judgment. Only for an outside event that needs no player's choice.
        gmCall: z.boolean().optional(),
        // What takes it, in an encounter with a judge block. Read and checked in ./judge-check.
        takenWhen: z.unknown().optional(),
      })
    )
    .optional(),
  // What a judge model decides here and what each answer causes. Read and checked in ./judge-check.
  judge: z.unknown().optional(),
})

export type CompileOptions = {
  mode: ValidationMode
  contentVersion: string
  allowedAssetHosts?: string[]
}

export function compileAdventureSourceTree(files: SourceFile[], options: CompileOptions): RuntimeArtifacts {
  const findings: ValidationFinding[] = []
  const markdownFiles = files.filter((file) => file.path.endsWith(".md")).map(parseMarkdownFile)
  const jsonFiles = files.filter((file) => file.path.endsWith(".json"))
  const byId = new Map<string, ParsedMarkdownFile>()

  for (const file of markdownFiles) {
    const parsed = commonFrontmatterSchema.safeParse(file.frontmatter)
    if (!parsed.success) {
      findings.push({
        code: Object.keys(file.frontmatter).length ? "frontmatter.invalid" : "frontmatter.missing",
        severity: "error",
        sourcePath: file.path,
        message: `Invalid frontmatter: ${parsed.error.issues.map((issue) => issue.message).join(", ")}`,
        aiFixable: true,
      })
      continue
    }
    const id = parsed.data.id
    if (byId.has(id)) {
      findings.push({
        code: "id.duplicate",
        severity: "error",
        sourcePath: file.path,
        sourceId: id,
        sourceType: parsed.data.type,
        message: `Duplicate authored ID "${id}".`,
        aiFixable: false,
      })
      continue
    }
    byId.set(id, file)
    validateAssetUrl(file, parsed.data.image, options, findings)
    if (parsed.data.voice && !isVoice(parsed.data.voice)) {
      findings.push({
        code: "character.voice.invalid",
        severity: modeSeverity(options.mode, "error", "warning"),
        sourcePath: file.path,
        sourceId: id,
        sourceType: parsed.data.type,
        message: `Unknown voice "${parsed.data.voice}". Valid voices: ${VOICE_IDS.join(", ")}.`,
        aiFixable: true,
      })
    }
  }

  const adventureFile = markdownFiles.find((file) => file.frontmatter.type === "adventure")
  const adventureParse = adventureFile ? adventureFrontmatterSchema.safeParse(adventureFile.frontmatter) : null
  if (!adventureFile || !adventureParse?.success) {
    findings.push({
      code: "frontmatter.invalid",
      severity: "error",
      sourcePath: adventureFile?.path ?? "content/",
      sourceType: "adventure",
      message: "Adventure manifest is missing or invalid.",
      aiFixable: true,
    })
  }

  const adventure = adventureParse?.success ? adventureParse.data : null
  const encounters = markdownFiles.filter((file) => file.frontmatter.type === "encounter")
  const encounterIds = new Set(encounters.map((file) => String(file.frontmatter.id)))
  if (adventure && !encounterIds.has(adventure.startEncounter)) {
    findings.push({
      code: "adventure.startEncounter.missing",
      severity: "error",
      sourcePath: adventureFile!.path,
      sourceId: adventure.id,
      sourceType: "adventure",
      message: `Start encounter "${adventure.startEncounter}" does not resolve to an encounter.`,
      target: { type: "encounter", id: adventure.startEncounter },
      aiFixable: true,
      suggestedFix: { type: "createStubEncounter", id: adventure.startEncounter },
    })
  }

  if (adventure?.rescue && !encounterIds.has(adventure.rescue.encounter)) {
    findings.push({
      code: "transition.target.missing",
      severity: "error",
      sourcePath: adventureFile!.path,
      sourceId: adventure.id,
      sourceType: "adventure",
      message: `Rescue encounter "${adventure.rescue.encounter}" does not resolve to an encounter.`,
      target: { type: "encounter", id: adventure.rescue.encounter },
      aiFixable: true,
    })
  }

  const runtimeEncounters: Record<string, RuntimeEncounter> = {}
  const transitions: RuntimeTransition[] = []
  for (const file of encounters) {
    const frontmatter = commonFrontmatterSchema.parse(file.frontmatter)
    const rulesByTarget = new Map((frontmatter.transitionRules ?? []).map((rule) => [rule.to, rule]))
    const extractedTransitions = extractTransitions(file, encounterIds, options.mode, findings).map((tr) => {
      const rule = rulesByTarget.get(tr.toEncounterId)
      if (!rule) return tr
      return {
        ...tr,
        ...(rule.requires ? { requires: rule.requires } : {}),
        ...(rule.sets ? { sets: rule.sets } : {}),
        ...(rule.focus ? { focus: true as const } : {}),
        ...(rule.gmCall ? { gmCall: true as const } : {}),
      }
    })
    transitions.push(...extractedTransitions)
    const judge = compileJudge(file, frontmatter, findings)
    runtimeEncounters[frontmatter.id] = {
      id: frontmatter.id,
      type: "encounter",
      title: frontmatter.title,
      settingId: frontmatter.settingId,
      adventureId: frontmatter.adventureId ?? adventure?.id ?? "",
      contentVersion: options.contentVersion,
      sourcePath: file.path,
      sourceHash: file.hash,
      image: frontmatter.image,
      assetIds: frontmatter.assets ?? [],
      locationId: frontmatter.location,
      landmarkId: frontmatter.landmark,
      ...(frontmatter.sectionTitle?.trim() ? { sectionTitle: frontmatter.sectionTitle.trim() } : {}),
      ...(frontmatter.objective?.trim() ? { objective: frontmatter.objective.trim() } : {}),
      npcRefs: (frontmatter.npcs ?? []).map((npc) => {
        if (typeof npc === "string") return { id: npc }
        const { silent, waits, proactive, readsHeroes, focus, leavesInIntro, limits, ...rest } = npc
        return {
          ...rest,
          ...(silent ? { silent: true as const } : {}),
          ...(waits ? { waits: true as const } : {}),
          ...(proactive ? { proactive: true as const } : {}),
          ...(readsHeroes ? { readsHeroes: true as const } : {}),
          ...(focus ? { focus: true as const } : {}),
          ...(leavesInIntro ? { leavesInIntro: true as const } : {}),
          ...(limits?.length ? { limits } : {}),
        }
      }),
      sections: file.sections,
      summary: frontmatter.summary ?? file.sections.summary,
      typedLinks: file.typedLinks,
      transitions: extractedTransitions,
      ...(frontmatter.mode ? { mode: frontmatter.mode } : {}),
      ...(frontmatter.lighting ? { lighting: frontmatter.lighting } : {}),
      ...(frontmatter.hotspots?.length
        ? {
            hotspots: frontmatter.hotspots.map(({ hidden, focus, ...rest }) => ({
              ...rest,
              ...(hidden ? { hidden: true as const } : {}),
              ...(focus ? { focus: true as const } : {}),
            })),
          }
        : {}),
      ...(frontmatter.tagOptions?.length ? { tagOptions: frontmatter.tagOptions } : {}),
      ...(frontmatter.startWhen ? { startWhen: frontmatter.startWhen } : {}),
      ...(frontmatter.opensFor ? { opensFor: frontmatter.opensFor } : {}),
      ...(frontmatter.recalls ? { recalls: frontmatter.recalls } : {}),
      ...(frontmatter.partyNaming ? { partyNaming: true } : {}),
      roundBudget: frontmatter.roundBudget,
      ...(frontmatter.roundClock ? { roundClock: frontmatter.roundClock } : {}),
      ...(frontmatter.jail ? { jail: true as const } : {}),
      ...(frontmatter.releaseTo ? { releaseTo: frontmatter.releaseTo } : {}),
      rest: frontmatter.rest,
      preRestHours: frontmatter.preRestHours,
      ...(frontmatter.heroesStay ? { heroesStay: true as const } : {}),
      ...(frontmatter.revive ? { revive: true as const } : {}),
      ...(frontmatter.level ? { level: frontmatter.level } : {}),
      ...(frontmatter.loot?.length ? { loot: frontmatter.loot.flatMap((entry) => lootSchema.safeParse(entry).data ?? []) } : {}),
      ...(frontmatter.merchants?.length ? { merchants: frontmatter.merchants.flatMap((entry) => merchantDefSchema.safeParse(entry).data ?? []) } : {}),
      ...(frontmatter.locks?.length ? { locks: frontmatter.locks.flatMap((entry) => lockDefSchema.safeParse(entry).data ?? []) } : {}),
      ...(frontmatter.traps?.length ? { traps: frontmatter.traps.flatMap((entry) => trapDefSchema.safeParse(entry).data ?? []) } : {}),
      ...(frontmatter.secrets?.length ? { secrets: frontmatter.secrets.flatMap((entry) => secretDefSchema.safeParse(entry).data ?? []) } : {}),
      ...(frontmatter.puzzles?.length ? { puzzles: frontmatter.puzzles.flatMap((entry) => puzzleDefSchema.safeParse(entry).data ?? []) } : {}),
      ...(frontmatter.props?.length ? { props: frontmatter.props.flatMap((entry) => propDefSchema.safeParse(entry).data ?? []) } : {}),
      ...(frontmatter.pockets?.length ? { pockets: frontmatter.pockets.flatMap((entry) => pocketItemDefSchema.safeParse(entry).data ?? []) } : {}),
      ...(frontmatter.traversal?.length ? { traversal: frontmatter.traversal.flatMap((entry) => encounterTraversalRuleSchema.safeParse(entry).data ?? []) } : {}),
      ...(frontmatter.waterRecovery ? { waterRecovery: true as const } : {}),
      ...(frontmatter.shoveOver ? { shoveOver: frontmatter.shoveOver } : {}),
      ...(frontmatter.drift ? { drift: frontmatter.drift } : {}),
      ...(frontmatter.startsHidden?.length ? { startsHidden: frontmatter.startsHidden } : {}),
      ...(frontmatter.stowaways ? { stowaways: frontmatter.stowaways } : {}),
      ...(frontmatter.lands ? { lands: frontmatter.lands } : {}),
      ...(frontmatter.leaves ? { leaves: frontmatter.leaves } : {}),
      ...(frontmatter.onEnter ? { onEnter: frontmatter.onEnter } : {}),
      ...(frontmatter.onLeave?.length ? { onLeave: frontmatter.onLeave } : {}),
      ...(frontmatter.settableFlags?.length ? { settableFlags: frontmatter.settableFlags } : {}),
      ...(frontmatter.factionEffects?.length ? { factionEffects: frontmatter.factionEffects } : {}),
      ...(frontmatter.variants?.length ? { variants: frontmatter.variants } : {}),
      ...(judge ? { judge } : {}),
      validationStatus: extractedTransitions.every((entry) => entry.publishResolved) ? "valid" : options.mode === "publish" ? "blocked" : "draftOnly",
    }
  }

  // Validate world-state references against adventure-level worldFlags and factions registries.
  validateWorldStateReferences(adventure, runtimeEncounters, findings)

  // Guided-mode authoring guardrails (zero-cost compiler warnings for agency regressions).
  const moduleOrderById = new Map<string, number>()
  for (const file of encounters) {
    const order = file.frontmatter.moduleOrder
    if (typeof order === "number" && Number.isFinite(order)) {
      moduleOrderById.set(String(file.frontmatter.id), order)
    }
  }
  validateGuidedAgencyGuardrails(adventure, adventureFile, runtimeEncounters, moduleOrderById, findings)

  validateStartsHidden(adventure?.premadeCharacters ?? [], runtimeEncounters, encounters, options.mode, findings)

  // Validate tagOptions and releaseTo transition targets so misauthored ids are caught at compile time.
  for (const encounter of Object.values(runtimeEncounters)) {
    if (encounter.releaseTo && !encounterIds.has(encounter.releaseTo)) {
      findings.push({
        code: "transition.target.missing",
        severity: modeSeverity(options.mode, "error", "warning"),
        sourcePath: encounter.sourcePath,
        sourceId: encounter.id,
        sourceType: "encounter",
        message: `Encounter releaseTo references missing encounter "${encounter.releaseTo}".`,
        target: { type: "encounter", id: encounter.releaseTo },
        aiFixable: true,
      })
    }
    for (const option of encounter.tagOptions ?? []) {
      if (option.to && !encounterIds.has(option.to)) {
        findings.push({
          code: "transition.target.missing",
          severity: modeSeverity(options.mode, "error", "warning"),
          sourcePath: encounter.sourcePath,
          sourceId: encounter.id,
          sourceType: "encounter",
          message: `Tag option "${option.id}" references missing encounter "${option.to}".`,
          target: { type: "encounter", id: option.to },
          aiFixable: true,
        })
      }
    }
  }

  // A milestone must raise the party above the level the adventure is played at, somewhere the party comes to.
  for (const encounter of Object.values(runtimeEncounters)) {
    if (!encounter.level) continue
    const problem =
      encounter.startWhen || encounter.id === adventure?.startEncounter
        ? "the adventure opens here and never enters it, so the adventure's own level is the one to raise"
        : encounter.level <= (adventure?.level ?? 1)
          ? `the adventure is played at level ${adventure?.level ?? 1}, so level ${encounter.level} raises no one`
          : undefined
    if (problem)
      findings.push({
        code: "level.invalid",
        severity: "error",
        sourcePath: encounter.sourcePath,
        sourceId: encounter.id,
        sourceType: "encounter",
        message: `Level ${encounter.level}: ${problem}.`,
        aiFixable: false,
      })
  }

  // An encounter's loot must name a real item, as it comes, given at a moment the encounter has.
  for (const file of encounters) {
    const encounter = runtimeEncounters[String(file.frontmatter.id)]
    const authored = Array.isArray(file.frontmatter.loot) ? (file.frontmatter.loot as unknown[]) : []
    for (const entry of authored) {
      const read = lootSchema.safeParse(entry)
      const problems = read.success
        ? lootProblems(read.data, { isStart: !!encounter.startWhen || encounter.id === adventure?.startEncounter, transitions: encounter.transitions })
        : [read.error.issues.map((issue) => `${issue.path.join(".") || "entry"} ${issue.message}`).join(", ")]
      for (const problem of problems)
        findings.push({
          code: "loot.invalid",
          severity: "error",
          sourcePath: encounter.sourcePath,
          sourceId: encounter.id,
          sourceType: "encounter",
          message: `Loot ${typeof (entry as { id?: unknown })?.id === "string" ? `"${(entry as { id: string }).id}"` : "entry"}: ${problem}.`,
          aiFixable: false,
        })
    }

    const authoredMerchants = Array.isArray(file.frontmatter.merchants) ? (file.frontmatter.merchants as unknown[]) : []
    const npcIds = encounter.npcRefs.map((ref) => ref.id)
    const seenMerchantIds = new Set<string>()
    for (const entry of authoredMerchants) {
      const read = merchantDefSchema.safeParse(entry)
      const problems = read.success
        ? [
            ...(seenMerchantIds.has(read.data.id) ? [`duplicate merchant id "${read.data.id}"`] : []),
            ...merchantProblems(read.data, npcIds),
          ]
        : [read.error.issues.map((issue) => `${issue.path.join(".") || "merchant"} ${issue.message}`).join(", ")]
      if (read.success) seenMerchantIds.add(read.data.id)
      for (const problem of problems)
        findings.push({
          code: "merchant.invalid",
          severity: "error",
          sourcePath: encounter.sourcePath,
          sourceId: encounter.id,
          sourceType: "encounter",
          message: `Merchant ${typeof (entry as { id?: unknown })?.id === "string" ? `"${(entry as { id: string }).id}"` : "entry"}: ${problem}.`,
          aiFixable: false,
        })
    }

    // Validate locks, traps, secrets, and pickpocketable NPC pockets.
    const trapIds = new Set<string>()
    const authoredTraps = Array.isArray(file.frontmatter.traps) ? (file.frontmatter.traps as unknown[]) : []
    for (const entry of authoredTraps) {
      const read = trapDefSchema.safeParse(entry)
      const problems: string[] = read.success
        ? [
            ...(trapIds.has(read.data.id) ? [`duplicate trap id "${read.data.id}"`] : []),
            ...(read.data.disarmTool && !isToolId(read.data.disarmTool) ? [`unknown disarmTool "${read.data.disarmTool}"`] : []),
          ]
        : [read.error.issues.map((i) => `${i.path.join(".") || "trap"} ${i.message}`).join(", ")]
      if (read.success) trapIds.add(read.data.id)
      for (const problem of problems)
        findings.push({
          code: "hazard.invalid",
          severity: "error",
          sourcePath: encounter.sourcePath,
          sourceId: encounter.id,
          sourceType: "encounter",
          message: `Trap ${typeof (entry as { id?: unknown })?.id === "string" ? `"${(entry as { id: string }).id}"` : "entry"}: ${problem}.`,
          aiFixable: false,
        })
    }
    const lockIds = new Set<string>()
    const authoredLocks = Array.isArray(file.frontmatter.locks) ? (file.frontmatter.locks as unknown[]) : []
    for (const entry of authoredLocks) {
      const read = lockDefSchema.safeParse(entry)
      const problems: string[] = read.success
        ? [
            ...(lockIds.has(read.data.id) ? [`duplicate lock id "${read.data.id}"`] : []),
            ...(read.data.trapId && !trapIds.has(read.data.trapId) ? [`references unknown trap "${read.data.trapId}"`] : []),
            ...(read.data.witnessedBy?.filter((w) => !npcIds.includes(w)).map((w) => `witnessedBy unknown NPC "${w}"`) ?? []),
          ]
        : [read.error.issues.map((i) => `${i.path.join(".") || "lock"} ${i.message}`).join(", ")]
      if (read.success) lockIds.add(read.data.id)
      for (const problem of problems)
        findings.push({
          code: "hazard.invalid",
          severity: "error",
          sourcePath: encounter.sourcePath,
          sourceId: encounter.id,
          sourceType: "encounter",
          message: `Lock ${typeof (entry as { id?: unknown })?.id === "string" ? `"${(entry as { id: string }).id}"` : "entry"}: ${problem}.`,
          aiFixable: false,
        })
    }
    const secretIds = new Set<string>()
    const authoredSecrets = Array.isArray(file.frontmatter.secrets) ? (file.frontmatter.secrets as unknown[]) : []
    for (const entry of authoredSecrets) {
      const read = secretDefSchema.safeParse(entry)
      const problems: string[] = read.success
        ? [
            ...(secretIds.has(read.data.id) ? [`duplicate secret id "${read.data.id}"`] : []),
            ...(read.data.revealsLockId && !lockIds.has(read.data.revealsLockId) ? [`reveals unknown lock "${read.data.revealsLockId}"`] : []),
            ...(read.data.revealsTrapId && !trapIds.has(read.data.revealsTrapId) ? [`reveals unknown trap "${read.data.revealsTrapId}"`] : []),
          ]
        : [read.error.issues.map((i) => `${i.path.join(".") || "secret"} ${i.message}`).join(", ")]
      if (read.success) secretIds.add(read.data.id)
      for (const problem of problems)
        findings.push({
          code: "hazard.invalid",
          severity: "error",
          sourcePath: encounter.sourcePath,
          sourceId: encounter.id,
          sourceType: "encounter",
          message: `Secret ${typeof (entry as { id?: unknown })?.id === "string" ? `"${(entry as { id: string }).id}"` : "entry"}: ${problem}.`,
          aiFixable: false,
        })
    }
    const puzzleIds = new Set<string>()
    const authoredPuzzles = Array.isArray(file.frontmatter.puzzles) ? (file.frontmatter.puzzles as unknown[]) : []
    for (const entry of authoredPuzzles) {
      const read = puzzleDefSchema.safeParse(entry)
      const problems: string[] = read.success
        ? [
            ...(puzzleIds.has(read.data.id) ? [`duplicate puzzle id "${read.data.id}"`] : []),
            ...(lockIds.has(read.data.id) || trapIds.has(read.data.id) || secretIds.has(read.data.id)
              ? [`puzzle id "${read.data.id}" collides with another hazard id in this encounter`]
              : []),
            ...(read.data.wrongTrapId && !trapIds.has(read.data.wrongTrapId) ? [`references unknown wrongTrapId "${read.data.wrongTrapId}"`] : []),
            ...(read.data.unlocksLockId && !lockIds.has(read.data.unlocksLockId) ? [`references unknown unlocksLockId "${read.data.unlocksLockId}"`] : []),
            ...(read.data.kind === "riddle" && !read.data.answers?.length ? [`riddle puzzle requires non-empty "answers"`] : []),
            ...(read.data.kind === "sequence" && (!read.data.elements?.length || !read.data.solution?.length)
              ? [`sequence puzzle requires both "elements" and "solution"`]
              : []),
            ...(read.data.kind === "sequence" && read.data.elements?.length && read.data.solution?.length
              ? read.data.solution
                  .filter((step) => !read.data.elements!.includes(step))
                  .map((step) => `sequence solution step "${step}" is not in elements`)
              : []),
            ...(read.data.kind === "item-slot" && !read.data.requiredItems?.length ? [`item-slot puzzle requires non-empty "requiredItems"`] : []),
            ...(read.data.kind === "skill-challenge" && (read.data.dc === undefined || !read.data.skills?.length)
              ? [`skill-challenge puzzle requires both "dc" and "skills"`]
              : []),
          ]
        : [read.error.issues.map((i) => `${i.path.join(".") || "puzzle"} ${i.message}`).join(", ")]
      if (read.success) puzzleIds.add(read.data.id)
      for (const problem of problems)
        findings.push({
          code: "hazard.invalid",
          severity: "error",
          sourcePath: encounter.sourcePath,
          sourceId: encounter.id,
          sourceType: "encounter",
          message: `Puzzle ${typeof (entry as { id?: unknown })?.id === "string" ? `"${(entry as { id: string }).id}"` : "entry"}: ${problem}.`,
          aiFixable: false,
        })
    }
    const propIds = new Set<string>()
    const parsedProps: { id: string; activatesPropId?: string }[] = []
    const authoredProps = Array.isArray(file.frontmatter.props) ? (file.frontmatter.props as unknown[]) : []
    for (const entry of authoredProps) {
      const read = propDefSchema.safeParse(entry)
      const problems: string[] = read.success
        ? [
            ...(propIds.has(read.data.id) ? [`duplicate prop id "${read.data.id}"`] : []),
            ...(lockIds.has(read.data.id) || trapIds.has(read.data.id) || secretIds.has(read.data.id) || puzzleIds.has(read.data.id)
              ? [`prop id "${read.data.id}" collides with another hazard id in this encounter`]
              : []),
            ...(read.data.lockId && !lockIds.has(read.data.lockId) ? [`references unknown lockId "${read.data.lockId}"`] : []),
            ...(read.data.unlocksLockId && !lockIds.has(read.data.unlocksLockId) ? [`references unknown unlocksLockId "${read.data.unlocksLockId}"`] : []),
            ...(read.data.trapId && !trapIds.has(read.data.trapId) ? [`references unknown trapId "${read.data.trapId}"`] : []),
            ...(read.data.kind === "book" && !read.data.readText ? [`book prop requires non-empty "readText"`] : []),
          ]
        : [read.error.issues.map((i) => `${i.path.join(".") || "prop"} ${i.message}`).join(", ")]
      if (read.success) {
        propIds.add(read.data.id)
        parsedProps.push(read.data)
      }
      for (const problem of problems)
        findings.push({
          code: "hazard.invalid",
          severity: "error",
          sourcePath: encounter.sourcePath,
          sourceId: encounter.id,
          sourceType: "encounter",
          message: `Prop ${typeof (entry as { id?: unknown })?.id === "string" ? `"${(entry as { id: string }).id}"` : "entry"}: ${problem}.`,
          aiFixable: false,
        })
    }
    for (const prop of parsedProps) {
      if (prop.activatesPropId && !propIds.has(prop.activatesPropId)) {
        findings.push({
          code: "hazard.invalid",
          severity: "error",
          sourcePath: encounter.sourcePath,
          sourceId: encounter.id,
          sourceType: "encounter",
          message: `Prop "${prop.id}": references unknown activatesPropId "${prop.activatesPropId}".`,
          aiFixable: false,
        })
      }
    }
    const pocketIds = new Set<string>()
    const authoredPockets = Array.isArray(file.frontmatter.pockets) ? (file.frontmatter.pockets as unknown[]) : []
    for (const entry of authoredPockets) {
      const read = pocketItemDefSchema.safeParse(entry)
      const problems: string[] = read.success
        ? [
            ...(pocketIds.has(read.data.id) ? [`duplicate pocket id "${read.data.id}"`] : []),
            ...(!npcIds.includes(read.data.npcId) ? [`references unknown encounter NPC "${read.data.npcId}"`] : []),
          ]
        : [read.error.issues.map((i) => `${i.path.join(".") || "pocket"} ${i.message}`).join(", ")]
      if (read.success) pocketIds.add(read.data.id)
      for (const problem of problems)
        findings.push({
          code: "pocket.invalid",
          severity: "error",
          sourcePath: encounter.sourcePath,
          sourceId: encounter.id,
          sourceType: "encounter",
          message: `Pocket ${typeof (entry as { id?: unknown })?.id === "string" ? `"${(entry as { id: string }).id}"` : "entry"}: ${problem}.`,
          aiFixable: false,
        })
    }
    const traversalIds = new Set<string>()
    const knownFlags = new Set(Object.keys(adventure?.worldFlags ?? {}))
    const authoredTraversal = Array.isArray(file.frontmatter.traversal) ? (file.frontmatter.traversal as unknown[]) : []
    for (const entry of authoredTraversal) {
      const read = encounterTraversalRuleSchema.safeParse(entry)
      const problems: string[] = read.success
        ? [
            ...(read.data.id && traversalIds.has(read.data.id) ? [`duplicate traversal rule id "${read.data.id}"`] : []),
            ...(!read.data.linkId && !read.data.matchKind && (!read.data.from || !read.data.to || !read.data.kind)
              ? [`new traversal rule must specify "from", "to", and "kind" (or target an existing link via "linkId" or "matchKind")`]
              : []),
            ...(read.data.lockId && !lockIds.has(read.data.lockId) ? [`references unknown lockId "${read.data.lockId}"`] : []),
            ...(read.data.propId && !propIds.has(read.data.propId) ? [`references unknown propId "${read.data.propId}"`] : []),
            ...(read.data.secretId && !secretIds.has(read.data.secretId) ? [`references unknown secretId "${read.data.secretId}"`] : []),
            ...(read.data.flag && knownFlags.size > 0 && !knownFlags.has(read.data.flag) ? [`references undeclared worldFlag "${read.data.flag}"`] : []),
            ...(read.data.absentWhenFlag && knownFlags.size > 0 && !knownFlags.has(read.data.absentWhenFlag)
              ? [`references undeclared worldFlag "${read.data.absentWhenFlag}"`]
              : []),
          ]
        : [read.error.issues.map((i) => `${i.path.join(".") || "traversal"} ${i.message}`).join(", ")]
      if (read.success && read.data.id) traversalIds.add(read.data.id)
      for (const problem of problems)
        findings.push({
          code: "traversal.invalid",
          severity: "error",
          sourcePath: encounter.sourcePath,
          sourceId: encounter.id,
          sourceType: "encounter",
          message: `Traversal ${typeof (entry as { id?: unknown; linkId?: unknown })?.id === "string" ? `"${(entry as { id: string }).id}"` : typeof (entry as { linkId?: unknown })?.linkId === "string" ? `"${(entry as { linkId: string }).linkId}"` : "entry"}: ${problem}.`,
          aiFixable: false,
        })
    }
  }

  const characterSheets = compileCharacterSheets(jsonFiles, markdownFiles, options.mode, findings)
  // An encounter's NPC must have a sheet among the adventure's sources, or the encounter cannot open.
  for (const encounter of Object.values(runtimeEncounters))
    for (const ref of encounter.npcRefs)
      if (!characterSheets.npcs[ref.id])
        findings.push({
          code: "link.target.missing",
          severity: "error",
          sourcePath: encounter.sourcePath,
          sourceId: encounter.id,
          sourceType: "encounter",
          message: `NPC "${ref.id}" has no sheet among the adventure's sources.`,
          aiFixable: false,
        })
  const heroIds = Object.values(characterSheets.premadeCharacters).map((entry) => entry.sheet.id)
  const goesOn = new Set(Object.values(runtimeEncounters).flatMap((encounter) => (encounter.transitions.length ? [encounter.id] : [])))
  for (const file of encounters) {
    const encounter = runtimeEncounters[String(file.frontmatter.id)]
    if (!encounter?.judge) continue
    const gmCall = encounter.transitions.filter((way) => way.gmCall).map((way) => way.toEncounterId)
    checkJudge(encounter, file, { characters: new Set([...heroIds, ...encounter.npcRefs.map((ref) => ref.id)]), gmCall, goesOn, rescueId: adventure?.rescue?.encounter }, findings)
  }
  const entities = compileEntities(markdownFiles, jsonFiles)
  const validationReport = createValidationReport(options.mode, findings)
  const manifest = {
    schemaVersion: 1 as const,
    settingId: adventure?.settingId ?? "",
    adventureId: adventure?.id ?? "",
    planId: adventure?.id ?? "",
    contentVersion: options.contentVersion,
    title: adventure?.title ?? "Invalid Adventure",
    teaser: adventureFile?.sections.teaser,
    summary: adventureFile?.sections.summary,
    premise: adventureFile?.sections.premise,
    heroHooks: listItems(adventureFile?.sections.heroHooks),
    heroHookPrompt: adventure?.heroHookPrompt,
    image: adventure?.image,
    startEncounterId: adventure?.startEncounter ?? "",
    recommendedPlayers: adventure?.recommendedPlayers,
    minPlayers: adventure?.minPlayers,
    maxPlayers: adventure?.maxPlayers,
    premadeCharacterIds: adventure?.premadeCharacters ?? [],
    availableCharacterOptions: adventure?.availableCharacterOptions,
    nextAdventureId: adventure?.nextAdventure,
    level: adventure?.level,
    playerDeath: adventure?.playerDeath,
    ...(adventure?.internal ? { internal: true as const } : {}),
    strangers: adventure?.strangers,
    rescue: adventure?.rescue && { encounterId: adventure.rescue.encounter },
    ...(adventure?.worldFlags ? { worldFlags: adventure.worldFlags } : {}),
    ...(adventure?.factions?.length ? { factions: adventure.factions } : {}),
    ...(adventure?.relationships?.length ? { relationships: adventure.relationships } : {}),
    sourcePath: adventureFile?.path ?? "",
    contentHash: hashJson(files.map((file) => ({ path: file.path, hash: file.hash }))),
    validation: {
      mode: validationReport.mode,
      status: validationReport.status,
      ...validationReport.summary,
    },
  }

  return {
    manifest,
    encounters: runtimeEncounters,
    entities,
    characterSheets,
    graph: {
      startEncounterId: manifest.startEncounterId,
      encounterTransitions: transitions,
      typedLinks: markdownFiles.flatMap((file) =>
        file.typedLinks.map((link) => ({
          fromType: String(file.frontmatter.type ?? "unknown"),
          from: String(file.frontmatter.id ?? file.path),
          toType: link.type,
          to: link.id,
        }))
      ),
    },
    retrievalIndex: {
      records: [
        ...Object.values(runtimeEncounters).map((encounter) => ({
          id: `encounter:${encounter.id}`,
          kind: "encounter",
          title: encounter.title,
          summary: encounter.summary,
          sourcePath: encounter.sourcePath,
          tags: [],
          linkedRecordIds: encounter.typedLinks.map((link) => `${link.type}:${link.id}`),
          promptSections: Object.keys(encounter.sections),
        })),
        ...Object.values(entities.locations).map(entityToRetrievalRecord),
        ...Object.values(entities.npcProfiles).map(entityToRetrievalRecord),
      ],
    },
    validationReport,
  }
}

const ASKS_FOR_INFORMATION = /\b(?:asks?|asking|questions?)\s+(?:\w+\s+)?(?:for|about)\s+(?:more\s+)?(?:information|info|details|answers)\b|\basks?\s+for\s+more\b/i

function extractTransitions(file: ParsedMarkdownFile, encounterIds: Set<string>, mode: ValidationMode, findings: ValidationFinding[]): RuntimeTransition[] {
  const text = file.sections.transitions ?? file.body
  const transitions: RuntimeTransition[] = []
  for (const link of file.typedLinks.filter((entry) => entry.type === "encounter")) {
    const sourceLine = text
      .split(/\r?\n/)
      .find((line) => line.includes(`[[encounter:${link.id}`))
      ?.trim()
    if (!sourceLine) continue
    const resolved = encounterIds.has(link.id)
    if (!resolved) {
      findings.push({
        code: "transition.target.missing",
        severity: modeSeverity(mode, "error", "warning"),
        sourcePath: file.path,
        sourceId: String(file.frontmatter.id),
        sourceType: "encounter",
        message: `Transition target "${link.id}" does not resolve to an encounter.`,
        target: { type: "encounter", id: link.id },
        aiFixable: true,
        suggestedFix: { type: "createStubEncounter", id: link.id },
      })
    }
    // A question costs a whole turn when it leaves the scene: the NPC answers it where it is asked. Transitions are for
    // what the heroes decide or do.
    if (ASKS_FOR_INFORMATION.test(sourceLine)) {
      findings.push({
        code: "transition.asksForInformation",
        severity: "warning",
        sourcePath: file.path,
        sourceId: String(file.frontmatter.id),
        sourceType: "encounter",
        message: `The transition to "${link.id}" fires on a question. Answer it in this encounter's GM notes and transition on a decision.`,
        target: { type: "encounter", id: link.id },
        aiFixable: true,
      })
    }
    transitions.push({
      fromEncounterId: String(file.frontmatter.id),
      toEncounterId: link.id,
      label: link.label,
      condition: sourceLine.replace(/^[-*]\s*/, ""),
      sourceText: sourceLine,
      publishResolved: resolved,
    })
  }
  return transitions
}

function compileCharacterSheets(jsonFiles: SourceFile[], markdownFiles: ParsedMarkdownFile[], mode: ValidationMode, findings: ValidationFinding[]): RuntimeArtifacts["characterSheets"] {
  const profilesById = new Map(markdownFiles.map((file) => [String(file.frontmatter.id), file]))
  const premadeCharacters: RuntimeArtifacts["characterSheets"]["premadeCharacters"] = {}
  const npcs: RuntimeArtifacts["characterSheets"]["npcs"] = {}

  for (const file of jsonFiles) {
    let parsed: unknown
    try {
      parsed = JSON.parse(file.content)
    } catch (error) {
      findings.push({
        code: "character.sheet.invalid",
        severity: "error",
        sourcePath: file.path,
        message: `Character sheet is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
        aiFixable: true,
      })
      continue
    }

    const pcResult = pcTemplateSchema.safeParse(parsed)
    if (pcResult.success) {
      // The rules sheet. Every hero must have one: nothing rolls for a hero without a sheet.
      if (!pcResult.data.sheet) {
        findings.push({ code: "character.rules.missing", severity: "error", sourcePath: file.path, message: "This hero has no rules sheet (class, species, background, scores).", aiFixable: false })
      } else {
        for (const problem of sheetProblems(pcResult.data.sheet)) {
          findings.push({ code: "character.rules.invalid", severity: "error", sourcePath: file.path, message: `The rules sheet is not legal: ${problem}.`, aiFixable: false })
        }
      }
      const profile = profilesById.get(pcResult.data.id)
      const frontmatterVoice = typeof profile?.frontmatter.voice === "string" && isVoice(profile.frontmatter.voice) ? profile.frontmatter.voice : undefined
      if (pcResult.data.voice && !isVoice(pcResult.data.voice)) {
        findings.push({
          code: "character.voice.invalid",
          severity: modeSeverity(mode, "error", "warning"),
          sourcePath: file.path,
          sourceId: pcResult.data.id,
          sourceType: "premadeCharacter",
          message: `Unknown voice "${pcResult.data.voice}". Valid voices: ${VOICE_IDS.join(", ")}.`,
          aiFixable: true,
        })
      }
      const sheet = !pcResult.data.voice && frontmatterVoice ? { ...pcResult.data, voice: frontmatterVoice } : pcResult.data
      premadeCharacters[pcResult.data.id] = {
        sheet,
        sheetPath: file.path,
        profilePath: profile?.path,
        sheetHash: file.hash,
        profileHash: profile?.hash,
      }
      continue
    }

    const npcResult = npcSchema.safeParse(parsed)
    if (npcResult.success) {
      if (npcResult.data.statBlock && !isStatBlock(npcResult.data.statBlock)) {
        findings.push({ code: "character.rules.invalid", severity: "error", sourcePath: file.path, message: `"${npcResult.data.statBlock}" is not an SRD stat block.`, aiFixable: false })
      }
      // An NPC may carry a rules sheet in place of a stat block: a wizard who casts as a hero does. It is checked as a hero's is.
      for (const problem of npcResult.data.sheet ? sheetProblems(npcResult.data.sheet) : []) {
        findings.push({ code: "character.rules.invalid", severity: "error", sourcePath: file.path, message: problem, aiFixable: false })
      }
      const profile = profilesById.get(npcResult.data.id)
      const frontmatterVoice = typeof profile?.frontmatter.voice === "string" && isVoice(profile.frontmatter.voice) ? profile.frontmatter.voice : undefined
      if (npcResult.data.voice && !isVoice(npcResult.data.voice)) {
        findings.push({
          code: "character.voice.invalid",
          severity: modeSeverity(mode, "error", "warning"),
          sourcePath: file.path,
          sourceId: npcResult.data.id,
          sourceType: "npc",
          message: `Unknown voice "${npcResult.data.voice}". Valid voices: ${VOICE_IDS.join(", ")}.`,
          aiFixable: true,
        })
      }
      const sheet = !npcResult.data.voice && frontmatterVoice ? { ...npcResult.data, voice: frontmatterVoice } : npcResult.data
      npcs[npcResult.data.id] = {
        sheet,
        sheetPath: file.path,
        profilePath: profile?.path,
        sheetHash: file.hash,
        profileHash: profile?.hash,
      }
      continue
    }

    findings.push({
      code: "character.sheet.invalid",
      severity: "error",
      sourcePath: file.path,
      message: `Character sheet does not match PC template or NPC schema.`,
      aiFixable: true,
    })
  }

  return { premadeCharacters, npcs }
}

function compileEntities(markdownFiles: ParsedMarkdownFile[], jsonFiles: SourceFile[]): RuntimeArtifacts["entities"] {
  const blank: RuntimeArtifacts["entities"] = {
    locations: {},
    npcProfiles: {},
    premadeCharacterProfiles: {},
    factions: {},
    items: {},
    assets: {},
  } satisfies RuntimeArtifacts["entities"]

  const jsonPaths = new Set(jsonFiles.map((file) => file.path))
  for (const file of markdownFiles) {
    const parsed = commonFrontmatterSchema.safeParse(file.frontmatter)
    if (!parsed.success) continue
    const record = entityRecord(file, parsed.data.sheet, jsonPaths)
    if (parsed.data.type === "location") blank.locations[parsed.data.id] = record
    if (parsed.data.type === "npc") blank.npcProfiles[parsed.data.id] = { ...record, type: "npcProfile" }
    if (parsed.data.type === "premadeCharacter") blank.premadeCharacterProfiles[parsed.data.id] = record
    if (parsed.data.type === "faction") blank.factions[parsed.data.id] = record
    if (parsed.data.type === "item") blank.items[parsed.data.id] = record
    if (parsed.data.type === "asset") blank.assets[parsed.data.id] = record
  }
  return blank
}

function entityRecord(file: ParsedMarkdownFile, sheet: string | undefined, jsonPaths: Set<string>): RuntimeEntityRecord {
  const sheetPath = sheet ? resolveSiblingPath(file.path, sheet) : undefined
  return {
    id: String(file.frontmatter.id),
    type: String(file.frontmatter.type),
    title: String(file.frontmatter.title),
    sourcePath: file.path,
    image: typeof file.frontmatter.image === "string" ? file.frontmatter.image : undefined,
    summary: typeof file.frontmatter.summary === "string" ? file.frontmatter.summary : file.sections.summary,
    sections: file.sections,
    typedLinks: file.typedLinks,
    sourceHash: file.hash,
    sheetId: sheetPath && jsonPaths.has(sheetPath) ? String(file.frontmatter.id) : undefined,
    sheetPath,
  }
}

function entityToRetrievalRecord(entity: RuntimeEntityRecord) {
  return {
    id: `${entity.type}:${entity.id}`,
    kind: entity.type,
    title: entity.title,
    summary: entity.summary,
    sourcePath: entity.sourcePath,
    tags: [],
    linkedRecordIds: entity.typedLinks.map((link) => `${link.type}:${link.id}`),
    promptSections: Object.keys(entity.sections),
  }
}

// A section's bulleted list, one item per bullet, or nothing when it has none.
function listItems(text: string | undefined): string[] | undefined {
  const items = (text ?? "").split("\n").flatMap((line) => line.match(/^\s*[-*]\s+(.+?)\s*$/)?.[1] ?? [])
  return items.length ? items : undefined
}

function resolveSiblingPath(path: string, filename: string): string {
  return `${path.split("/").slice(0, -1).join("/")}/${filename}`
}

function validateWorldStateReferences(
  adventure: z.infer<typeof adventureFrontmatterSchema> | null,
  encounters: Record<string, RuntimeEncounter>,
  findings: ValidationFinding[]
) {
  const declaredFlags = adventure?.worldFlags ?? {}
  const declaredFactions = new Set((adventure?.factions ?? []).map((f) => f.id))

  const pushError = (encounter: RuntimeEncounter, message: string) => {
    findings.push({
      code: "worldState.invalid",
      severity: "error",
      sourcePath: encounter.sourcePath,
      sourceId: encounter.id,
      sourceType: "encounter",
      message,
      aiFixable: true,
    })
  }

  const checkEffects = (encounter: RuntimeEncounter, effects: WorldStateEffects | undefined, label: string) => {
    if (!effects) return
    for (const [flagId, value] of Object.entries(effects.setFlags ?? {})) {
      const decl = declaredFlags[flagId]
      if (!decl) {
        pushError(encounter, `${label} references undeclared world flag "${flagId}". Declare it in adventure.md worldFlags.`)
      } else if (!isValidFlagValue(value, decl)) {
        pushError(encounter, `${label} sets flag "${flagId}" to invalid value ${JSON.stringify(value)} (expected ${decl.type}${decl.values ? ` in [${decl.values.join(", ")}]` : ""}).`)
      }
    }
    for (const factionId of Object.keys(effects.factions ?? {})) {
      if (!declaredFactions.has(factionId)) {
        pushError(encounter, `${label} references undeclared faction "${factionId}". Declare it in adventure.md factions.`)
      }
    }
    for (const { when, ...more } of effects.cases ?? []) {
      checkCondition(encounter, when, `${label}.cases.when`)
      checkEffects(encounter, more, `${label}.cases`)
    }
  }

  const checkCondition = (encounter: RuntimeEncounter, condition: WorldCondition | undefined, label: string) => {
    if (!condition) return
    const refs = worldConditionRefs(condition)
    for (const flagRef of refs.flags) {
      const decl = declaredFlags[flagRef.id]
      if (!decl) {
        pushError(encounter, `${label} checks undeclared world flag "${flagRef.id}". Declare it in adventure.md worldFlags.`)
      } else if (flagRef.equals !== undefined && !isValidFlagValue(flagRef.equals, decl)) {
        pushError(encounter, `${label} compares flag "${flagRef.id}" against invalid value ${JSON.stringify(flagRef.equals)}.`)
      }
    }
    for (const factionId of refs.factions) {
      if (!declaredFactions.has(factionId)) {
        pushError(encounter, `${label} checks undeclared faction "${factionId}". Declare it in adventure.md factions.`)
      }
    }
  }

  for (const encounter of Object.values(encounters)) {
    checkEffects(encounter, encounter.onEnter, "onEnter")
    for (const leave of encounter.onLeave ?? []) checkEffects(encounter, leave, `onLeave${leave.to ? `(${leave.to})` : ""}`)
    for (const flagId of encounter.settableFlags ?? []) {
      if (!declaredFlags[flagId]) {
        pushError(encounter, `settableFlags references undeclared world flag "${flagId}". Declare it in adventure.md worldFlags.`)
      }
    }
    if (encounter.drift && !declaredFlags[encounter.drift.flag]) {
      pushError(encounter, `drift waits on undeclared world flag "${encounter.drift.flag}". Declare it in adventure.md worldFlags.`)
    }
    if (encounter.stowaways && !declaredFlags[encounter.stowaways.flag]) {
      pushError(encounter, `stowaways sets undeclared world flag "${encounter.stowaways.flag}". Declare it in adventure.md worldFlags.`)
    }
    for (const ref of encounter.npcRefs) {
      for (const [label, condition] of npcConditions(ref)) for (const read of sceneConditionRefs(condition).world) checkCondition(encounter, read, label)
    }
    for (const factionId of encounter.factionEffects ?? []) {
      if (!declaredFactions.has(factionId)) {
        pushError(encounter, `factionEffects references undeclared faction "${factionId}". Declare it in adventure.md factions.`)
      }
    }
    for (const loot of encounter.loot ?? []) {
      checkCondition(encounter, loot.when, "loot.when")
      if (loot.recipientFlag && declaredFlags[loot.recipientFlag]?.type !== "string") {
        pushError(encounter, `loot.recipientFlag must name a string flag: "${loot.recipientFlag}".`)
      }
    }
    checkCondition(encounter, encounter.startWhen, "startWhen")
    for (const { when } of encounter.leaves ?? []) checkCondition(encounter, when, "leaves.when")
    if (encounter.opensFor && !encounter.startWhen) pushError(encounter, "opensFor needs startWhen, for a party whose ways are not recorded.")
    for (const variant of encounter.variants ?? []) {
      checkCondition(encounter, variant.when, "variant.when")
    }
    for (const transition of encounter.transitions) {
      checkCondition(encounter, transition.requires, `transition(${transition.toEncounterId}).requires`)
      checkEffects(encounter, transition.sets, `transition(${transition.toEncounterId}).sets`)
    }
    for (const { to, when } of encounter.judge?.ways ?? []) for (const read of sceneConditionRefs(when).world) checkCondition(encounter, read, `transitionRules(${to}).takenWhen`)
    for (const [i, effect] of (encounter.judge?.sets ?? []).entries()) {
      for (const read of sceneConditionRefs(effect.when).world) checkCondition(encounter, read, `judge.sets.${i}.when`)
      checkEffects(encounter, effect, `judge.sets.${i}`)
    }
    for (const hotspot of encounter.hotspots ?? []) {
      checkCondition(encounter, hotspot.requires, `hotspot(${hotspot.id}).requires`)
    }
    for (const pocket of encounter.pockets ?? []) {
      checkCondition(encounter, pocket.requires, `pocket(${pocket.id}).requires`)
    }
  }
}

const AVOID_FIGHT_PROSE = /\bavoid(?:ing)?\s+(?:a\s+)?fight\b/i

function collectDeadNpcRefs(condition: WorldCondition | undefined, out: Set<string>) {
  if (!condition) return
  if ("dead" in condition) {
    out.add(condition.dead)
    return
  }
  if ("not" in condition) {
    collectDeadNpcRefs(condition.not, out)
    return
  }
  if ("all" in condition) {
    for (const c of condition.all) collectDeadNpcRefs(c, out)
    return
  }
  if ("any" in condition) {
    for (const c of condition.any) collectDeadNpcRefs(c, out)
  }
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

const TOLD_HIDING = /\b(hides|hiding|hidden|unseen)\b/i

// An intro that hides a hero must say so to the rules as well (`startsHidden`). Covert Cargo told Poppen hiding in the
// brush while the game had him in plain view of everyone.
function validateStartsHidden(premades: readonly string[], runtime: Record<string, RuntimeEncounter>, files: readonly ParsedMarkdownFile[], mode: ValidationMode, findings: ValidationFinding[]) {
  const heroes = new Set(premades.map((id) => id.split("/").pop()!.replace(/\.json$/, "")))
  for (const encounter of Object.values(runtime)) {
    const report = (message: string) =>
      findings.push({ code: "encounter.startsHidden", severity: modeSeverity(mode, "error", "warning"), sourcePath: encounter.sourcePath, sourceId: encounter.id, sourceType: "encounter", message, aiFixable: true })
    for (const id of encounter.startsHidden ?? []) if (heroes.size && !heroes.has(id)) report(`startsHidden names "${id}", who is no hero of this adventure.`)
    if (files.find((file) => file.frontmatter.id === encounter.id)?.frontmatter.startsHidden !== undefined) continue
    const intros = [encounter.sections.intro, ...(encounter.variants ?? []).map((variant) => variant.intro)]
    const told = new Set(intros.flatMap((intro) => authoredStory(intro ?? "").flatMap((beat) => (beat.who && heroes.has(beat.who) && TOLD_HIDING.test(beat.text) ? [beat.who] : []))))
    if (told.size) report(`The intro tells ${[...told].join(" and ")} hiding. Add startsHidden with their ids, or an empty list if they are hidden only by an earlier roll.`)
  }
}

function validateGuidedAgencyGuardrails(
  adventure: z.infer<typeof adventureFrontmatterSchema> | null,
  adventureFile: ParsedMarkdownFile | undefined,
  encounters: Record<string, RuntimeEncounter>,
  moduleOrderById: ReadonlyMap<string, number>,
  findings: ValidationFinding[]
) {
  const encounterList = Object.values(encounters)

  // 1. Flag declared enum values that no encounter sets or documents when the flag is written locally.
  for (const [flagId, decl] of Object.entries(adventure?.worldFlags ?? {})) {
    if (decl.type !== "enum" || !decl.values?.length) continue
    const deterministicValues = new Set<string>()
    const settableEncounters: RuntimeEncounter[] = []
    let hasLocalWriter = false

    const recordEffects = (effects: WorldStateEffects | undefined) => {
      if (!effects?.setFlags || !(flagId in effects.setFlags)) return
      hasLocalWriter = true
      deterministicValues.add(String(effects.setFlags[flagId]))
    }

    for (const encounter of encounterList) {
      recordEffects(encounter.onEnter)
      for (const leave of encounter.onLeave ?? []) recordEffects(leave)
      for (const transition of encounter.transitions) recordEffects(transition.sets)
      for (const effect of encounter.judge?.sets ?? []) recordEffects(effect)
      if (encounter.settableFlags?.includes(flagId)) {
        hasLocalWriter = true
        settableEncounters.push(encounter)
      }
    }

    // Carried flags never written locally receive their values from an earlier adventure in the chain.
    if (!hasLocalWriter && decl.carryToNext) continue

    const settableText = settableEncounters
      .map((enc) =>
        [
          enc.sections.gmNotes ?? "",
          ...(enc.variants ?? []).map((v) => v.gmNotes ?? ""),
          ...enc.transitions.map((t) => t.condition),
        ].join("\n")
      )
      .join("\n")

    for (const value of decl.values) {
      if (deterministicValues.has(value)) continue
      const tokenRe = new RegExp(`(?<![A-Za-z0-9_-])${escapeRegExp(value)}(?![A-Za-z0-9_-])`)
      if (settableText && tokenRe.test(settableText)) continue
      findings.push({
        code: "agency.unusedEnumFlagValue",
        severity: "warning",
        sourcePath: adventureFile?.path ?? "adventure.md",
        sourceId: adventure?.id,
        sourceType: "adventure",
        message: `World flag "${flagId}" declares enum value "${value}", but no encounter sets or documents it.`,
        aiFixable: true,
      })
    }
  }

  // 2. Flag dead:<npc> conditions whose NPC has retreatOnDefeat: true in every preceding encounter.
  for (const encounter of encounterList) {
    const deadRefs = new Set<string>()
    collectDeadNpcRefs(encounter.startWhen, deadRefs)
    for (const variant of encounter.variants ?? []) collectDeadNpcRefs(variant.when, deadRefs)
    for (const transition of encounter.transitions) collectDeadNpcRefs(transition.requires, deadRefs)
    for (const loot of encounter.loot ?? []) collectDeadNpcRefs(loot.when, deadRefs)
    for (const hotspot of encounter.hotspots ?? []) collectDeadNpcRefs(hotspot.requires, deadRefs)
    for (const pocket of encounter.pockets ?? []) collectDeadNpcRefs(pocket.requires, deadRefs)

    const encOrder = moduleOrderById.get(encounter.id)
    for (const npcId of deadRefs) {
      const earlierRefs = encounterList.flatMap((other) => {
        if (other.id === encounter.id) return []
        const otherOrder = moduleOrderById.get(other.id)
        if (encOrder !== undefined && otherOrder !== undefined && otherOrder >= encOrder) return []
        return other.npcRefs.filter((ref) => ref.id === npcId)
      })
      if (earlierRefs.length > 0 && earlierRefs.every((ref) => ref.retreatOnDefeat === true)) {
        findings.push({
          code: "agency.retreatBlocksDeadVariant",
          severity: "warning",
          sourcePath: encounter.sourcePath,
          sourceId: encounter.id,
          sourceType: "encounter",
          message: `Condition checks dead "${npcId}", but every earlier encounter featuring "${npcId}" sets retreatOnDefeat: true (making the dead branch unreachable).`,
          aiFixable: true,
        })
      }
    }
  }

  // 3. Flag encounters advertising Avoid Fight with default-foe NPCs when `mode` is omitted (which silently defaults to combat).
  for (const encounter of encounterList) {
    if (encounter.mode !== undefined) continue
    const hasDefaultFoe = encounter.npcRefs.some((ref) => !ref.side)
    if (!hasDefaultFoe) continue
    if (!AVOID_FIGHT_PROSE.test(encounter.sections.gmNotes ?? "")) continue
    findings.push({
      code: "agency.avoidFightCombatMode",
      severity: "warning",
      sourcePath: encounter.sourcePath,
      sourceId: encounter.id,
      sourceType: "encounter",
      message: `GM notes advertise an Avoid Fight approach while default-foe NPCs are present, but frontmatter omits "mode". Set mode: "exploration" so combat does not start automatically (or mode: "combat" if combat starts immediately).`,
      aiFixable: true,
    })
  }
}

function validateAssetUrl(file: ParsedMarkdownFile, image: string | undefined, options: CompileOptions, findings: ValidationFinding[]) {
  if (!image) return
  const hosts = options.allowedAssetHosts ?? []
  if (!image.startsWith("https://")) {
    findings.push({
      code: "asset.url.invalid",
      severity: "warning",
      sourcePath: file.path,
      sourceId: String(file.frontmatter.id ?? ""),
      sourceType: String(file.frontmatter.type ?? ""),
      message: "Image fields must use full S3 HTTPS URLs.",
      aiFixable: true,
    })
    return
  }
  if (hosts.length > 0 && !isAllowedS3Url(image, hosts)) {
    findings.push({
      code: "asset.url.unapproved",
      severity: "warning",
      sourcePath: file.path,
      sourceId: String(file.frontmatter.id ?? ""),
      sourceType: String(file.frontmatter.type ?? ""),
      message: "Image URL is not from an approved S3 host.",
      aiFixable: true,
    })
  }
}
