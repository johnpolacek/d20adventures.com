import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { dirname, extname, join, resolve } from "node:path"
import { withCrossbows, withoutFirearms } from "@d20/srd/house"
import { createSourceFile } from "./change-sets"
import { compileAdventureSourceTree } from "./compiler"
import { discoverLocalWikiAdventures, readDiscoveredAdventureSourceFiles } from "./discovery"
import {
  addReviewNote,
  readReviewNotes,
  type ReviewNoteTargetType,
  toggleReviewNoteResolved,
} from "./review-notes"
import { figureMediaPaths, paintedPortraitPath, stageArtPath } from "./stage-discovery"
import { listStudioAdventures, loadStudioAdventureModel } from "./studio-loader"

export type McpContentBlock =
  | { type: "text"; text: string }
  | { type: "image"; mimeType: string; data: string }

export type McpToolResult = {
  content: McpContentBlock[]
  isError?: boolean
}

export type McpToolDefinition = {
  name: string
  description: string
  inputSchema: {
    type: "object"
    properties: Record<string, Record<string, unknown>>
    required?: string[]
  }
  handler: (args: Record<string, unknown>) => McpToolResult
}

type ChangeRecord = {
  changeId: string
  settingId: string
  planId: string
  path: string
  existed: boolean
  beforeContent: string | null
  applied: boolean
}

type SrdKind = "monsters" | "spells" | "equipment" | "magic-items" | "poisons"

const SRD_FILES: Record<SrdKind, string> = {
  monsters: "packages/srd/data/monsters.json",
  spells: "packages/srd/data/spells.json",
  equipment: "packages/srd/data/equipment.json",
  "magic-items": "packages/srd/data/magic-items.json",
  poisons: "packages/srd/data/poisons.json",
}

function textResult(data: unknown, isError = false): McpToolResult {
  return {
    content: [{ type: "text", text: typeof data === "string" ? data : JSON.stringify(data, null, 2) }],
    ...(isError ? { isError: true } : {}),
  }
}

function requireString(args: Record<string, unknown>, key: string): string {
  const value = args[key]
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Missing required string argument "${key}".`)
  }
  return value.trim()
}

function optionalString(args: Record<string, unknown>, key: string): string | undefined {
  const value = args[key]
  return typeof value === "string" && value.trim() ? value.trim() : undefined
}

function assertSafeRepoRelativePath(relPath: string, rootDir: string): { normalized: string; absPath: string } {
  const normalized = relPath.replaceAll("\\", "/").replace(/^\/+/, "")
  if (!normalized || normalized.includes("..") || normalized.startsWith(".git/")) {
    throw new Error(`Invalid repository path: ${relPath}`)
  }
  const absRoot = resolve(rootDir)
  const absPath = resolve(rootDir, normalized)
  if (!absPath.startsWith(`${absRoot}/`)) {
    throw new Error(`Path escapes workspace root: ${relPath}`)
  }
  return { normalized, absPath }
}

function isAllowedAdventurePath(normalizedPath: string, settingId: string, planId: string): boolean {
  const advPrefix = `content/settings/${settingId}/adventures/${planId}/`
  const settingNpcPrefix = `content/settings/${settingId}/npcs/`
  return (
    (normalizedPath.startsWith(advPrefix) || normalizedPath.startsWith(settingNpcPrefix)) &&
    (normalizedPath.endsWith(".md") || normalizedPath.endsWith(".json"))
  )
}

function mimeTypeForPath(filePath: string): string {
  const ext = extname(filePath).toLowerCase()
  if (ext === ".webp") return "image/webp"
  if (ext === ".png") return "image/png"
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg"
  return "application/octet-stream"
}

function slugifyId(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

export function createStudioMcpTools(rootDir = process.cwd()): McpToolDefinition[] {
  const changes = new Map<string, ChangeRecord>()
  let changeSeq = 0
  const srdCache = new Map<SrdKind, Array<Record<string, unknown>>>()

  function loadSrd(kind: SrdKind): Array<Record<string, unknown>> {
    const cached = srdCache.get(kind)
    if (cached) return cached
    const filePath = join(rootDir, SRD_FILES[kind])
    if (!existsSync(filePath)) return []
    const parsed = JSON.parse(readFileSync(filePath, "utf8")) as unknown
    const all = Array.isArray(parsed) ? parsed : []
    // The game's own list, without what the house leaves out of the SRD.
    const list = (kind === "equipment" ? withoutFirearms(all) : kind === "monsters" ? withCrossbows(all) : all) as Array<Record<string, unknown>>
    srdCache.set(kind, list)
    return list
  }

  function validateProposedFile(settingId: string, planId: string, targetPath: string, nextContent: string) {
    const discovered = discoverLocalWikiAdventures(rootDir)
    const def = discovered.find((d) => d.settingId === settingId && d.planId === planId)
    if (!def) throw new Error(`Adventure not found: ${settingId}/${planId}`)
    const { normalized, absPath } = assertSafeRepoRelativePath(targetPath, rootDir)
    if (!isAllowedAdventurePath(normalized, settingId, planId)) {
      throw new Error(
        `Path "${normalized}" is outside allowed adventure directories (content/settings/${settingId}/adventures/${planId}/ or content/settings/${settingId}/npcs/).`
      )
    }

    const currentFiles = readDiscoveredAdventureSourceFiles(def, rootDir)
    const isStoryFile =
      !normalized.includes("/stage/") &&
      !normalized.includes("/playtest/") &&
      !normalized.endsWith("/map.json")

    if (!isStoryFile) {
      // Non-story JSON (stage/playtest/map): validate well-formed JSON.
      if (normalized.endsWith(".json")) {
        JSON.parse(nextContent)
      }
      return { def, normalized, absPath, validation: null }
    }

    const existsInSet = currentFiles.some((f) => f.path === normalized)
    const proposedFiles = existsInSet
      ? currentFiles.map((f) => (f.path === normalized ? createSourceFile(normalized, nextContent) : f))
      : [...currentFiles, createSourceFile(normalized, nextContent)]

    const compiled = compileAdventureSourceTree(proposedFiles, {
      mode: "draftPreview",
      contentVersion: def.contentVersion,
      allowedAssetHosts: def.assetHosts,
    })
    return { def, normalized, absPath, validation: compiled.validationReport }
  }

  const tools: McpToolDefinition[] = [
    // ── Adventure & Graph Reads ──────────────────────────────────────────────
    {
      name: "d20_adventure_list",
      description:
        "List every auto-discovered adventure in the workspace with layout (v1/v2), encounter/location/NPC counts, stage & played-look progress, probe counts, and open review note counts.",
      inputSchema: { type: "object", properties: {} },
      handler: () => textResult({ adventures: listStudioAdventures(rootDir) }),
    },
    {
      name: "d20_adventure_overview",
      description:
        "Return a compact structural overview of an adventure: manifest metadata, flow graph (nodes & transitions), endings, milestones, world flags/factions, playtest coverage, and health summary.",
      inputSchema: {
        type: "object",
        properties: {
          settingId: { type: "string", description: 'Setting id, e.g. "realm-of-myr"' },
          planId: { type: "string", description: 'Adventure id, e.g. "welcome-to-kordavos" or "covert-cargo"' },
        },
        required: ["settingId", "planId"],
      },
      handler: (args) => {
        const model = loadStudioAdventureModel(requireString(args, "settingId"), requireString(args, "planId"), rootDir)
        return textResult({
          meta: model.meta,
          validation: model.validation.summary,
          healthSummary: {
            errors: model.healthFindings.filter((f) => f.severity === "error").length,
            warnings: model.healthFindings.filter((f) => f.severity === "warning").length,
            info: model.healthFindings.filter((f) => f.severity === "info").length,
          },
          graph: model.graph,
          worldState: model.worldState,
          playtest: {
            checkProbeCount: model.playtest.checkProbes.length,
            sceneProbeCount: model.playtest.sceneProbes.length,
            plans: model.playtest.plans,
            coveredEncounterCount: model.playtest.coveredEncounterIds.length,
          },
          openReviewNotes: model.reviewNotes.filter((n) => !n.resolved).length,
        })
      },
    },
    {
      name: "d20_adventure_encounter",
      description:
        "Return complete details for one encounter: intro, director cues, GM notes, hotspots, cast (with portrait/3D figure & on-stage status), incoming/outgoing transitions, stage set/places/cast positions, and linked probes.",
      inputSchema: {
        type: "object",
        properties: {
          settingId: { type: "string", description: 'Setting id, e.g. "realm-of-myr"' },
          planId: { type: "string", description: 'Adventure id, e.g. "covert-cargo"' },
          encounterId: { type: "string", description: 'Encounter id, e.g. "the-shipment"' },
        },
        required: ["settingId", "planId", "encounterId"],
      },
      handler: (args) => {
        const model = loadStudioAdventureModel(requireString(args, "settingId"), requireString(args, "planId"), rootDir)
        const encounterId = requireString(args, "encounterId")
        const encounter = model.encounters[encounterId]
        if (!encounter) {
          return textResult(`Encounter "${encounterId}" not found. Available: ${Object.keys(model.encounters).join(", ")}`, true)
        }
        return textResult({
          ...encounter,
          stage: {
            ...encounter.stage,
            // Omit bulky solids array in default JSON text view; keep places, cast, and metadata crisp.
            setPlan: encounter.stage.setPlan
              ? {
                  id: encounter.stage.setPlan.id,
                  title: encounter.stage.setPlan.title,
                  places: encounter.stage.setPlan.places,
                  doorCount: Array.isArray(encounter.stage.setPlan.doors) ? encounter.stage.setPlan.doors.length : 0,
                  solidCount: Array.isArray(encounter.stage.setPlan.solids) ? encounter.stage.setPlan.solids.length : 0,
                }
              : undefined,
          },
        })
      },
    },
    {
      name: "d20_adventure_locations",
      description: "List all locations/sets in an adventure with shared encounters, look status, set places, map landmarks, and art/3D staging refs.",
      inputSchema: {
        type: "object",
        properties: {
          settingId: { type: "string", description: 'Setting id, e.g. "realm-of-myr"' },
          planId: { type: "string", description: "Adventure id" },
        },
        required: ["settingId", "planId"],
      },
      handler: (args) => {
        const model = loadStudioAdventureModel(requireString(args, "settingId"), requireString(args, "planId"), rootDir)
        return textResult({
          map: model.map
            ? {
                id: model.map.cityMap.id,
                name: model.map.cityMap.name,
                landmarkCount: model.map.cityMap.landmarks.length,
                encountersByLandmark: model.map.encountersByLandmark,
              }
            : null,
          locations: model.locations,
        })
      },
    },
    {
      name: "d20_adventure_cast",
      description: "Return the full NPC & premade hero cast matrix for an adventure: portraits, 3D figures, stats, Speak with Animals/Dead flags, and appearances.",
      inputSchema: {
        type: "object",
        properties: {
          settingId: { type: "string", description: 'Setting id, e.g. "realm-of-myr"' },
          planId: { type: "string", description: "Adventure id" },
        },
        required: ["settingId", "planId"],
      },
      handler: (args) => {
        const model = loadStudioAdventureModel(requireString(args, "settingId"), requireString(args, "planId"), rootDir)
        return textResult({
          premadeCharacters: model.worldState.premadeCharacters,
          cast: model.cast,
        })
      },
    },
    {
      name: "d20_adventure_audit",
      description:
        "Run compiler, graph reachability, stage/floorplan, cast/3D figure, and playtest coverage audits on an adventure and return actionable findings.",
      inputSchema: {
        type: "object",
        properties: {
          settingId: { type: "string", description: 'Setting id, e.g. "realm-of-myr"' },
          planId: { type: "string", description: "Adventure id" },
          severity: {
            type: "string",
            description: 'Optional filter: "all" | "error" | "warning" | "info"',
          },
        },
        required: ["settingId", "planId"],
      },
      handler: (args) => {
        const model = loadStudioAdventureModel(requireString(args, "settingId"), requireString(args, "planId"), rootDir)
        const filter = optionalString(args, "severity") ?? "all"
        const findings =
          filter === "all" ? model.healthFindings : model.healthFindings.filter((f) => f.severity === filter)
        const covered = new Set(model.playtest.coveredEncounterIds)
        const uncoveredEncounters = model.graph.nodes.filter((n) => !covered.has(n.id)).map((n) => n.id)
        return textResult({
          status: model.validation.status,
          summary: model.validation.summary,
          findingCount: findings.length,
          findings,
          uncoveredEncounters,
        })
      },
    },

    // ── Review Notes Loop (.d20-review/) ─────────────────────────────────────
    {
      name: "d20_review_list_notes",
      description:
        "Read review notes pinned by the human in the Adventure Studio (.d20-review/) for an adventure. Use this at the start of an editing session to see exact target IDs, file paths, and requested fixes.",
      inputSchema: {
        type: "object",
        properties: {
          settingId: { type: "string", description: 'Setting id, e.g. "realm-of-myr"' },
          planId: { type: "string", description: "Adventure id" },
          includeResolved: { type: "boolean", description: "Include already resolved notes (default false)" },
        },
        required: ["settingId", "planId"],
      },
      handler: (args) => {
        const notes = readReviewNotes(requireString(args, "settingId"), requireString(args, "planId"), rootDir)
        const includeResolved = args.includeResolved === true
        const filtered = includeResolved ? notes : notes.filter((n) => !n.resolved)
        return textResult({ total: notes.length, returned: filtered.length, notes: filtered })
      },
    },
    {
      name: "d20_review_add_note",
      description: "Pin a new review note onto an encounter, edge, location, NPC, finding, or adventure so it shows up in the Adventure Studio UI.",
      inputSchema: {
        type: "object",
        properties: {
          settingId: { type: "string", description: 'Setting id, e.g. "realm-of-myr"' },
          planId: { type: "string", description: "Adventure id" },
          targetType: { type: "string", description: '"adventure" | "encounter" | "edge" | "location" | "npc" | "finding"' },
          targetId: { type: "string", description: "Target identifier" },
          targetLabel: { type: "string", description: "Human-readable target label" },
          sourcePath: { type: "string", description: "Optional repo-relative file path" },
          text: { type: "string", description: "Note content" },
        },
        required: ["settingId", "planId", "targetType", "targetId", "targetLabel", "text"],
      },
      handler: (args) => {
        const notes = addReviewNote(
          requireString(args, "settingId"),
          requireString(args, "planId"),
          {
            targetType: requireString(args, "targetType") as ReviewNoteTargetType,
            targetId: requireString(args, "targetId"),
            targetLabel: requireString(args, "targetLabel"),
            sourcePath: optionalString(args, "sourcePath"),
            text: requireString(args, "text"),
          },
          rootDir
        )
        return textResult({ created: notes[0], openCount: notes.filter((n) => !n.resolved).length })
      },
    },
    {
      name: "d20_review_resolve_note",
      description: "Toggle or mark a pinned review note resolved after fixing it so the Studio UI updates immediately.",
      inputSchema: {
        type: "object",
        properties: {
          settingId: { type: "string", description: 'Setting id, e.g. "realm-of-myr"' },
          planId: { type: "string", description: "Adventure id" },
          noteId: { type: "string", description: "Review note id from d20_review_list_notes" },
        },
        required: ["settingId", "planId", "noteId"],
      },
      handler: (args) => {
        const settingId = requireString(args, "settingId")
        const planId = requireString(args, "planId")
        const noteId = requireString(args, "noteId")
        const existing = readReviewNotes(settingId, planId, rootDir).find((n) => n.id === noteId)
        if (!existing) return textResult(`Review note "${noteId}" not found.`, true)
        const updated = toggleReviewNoteResolved(settingId, planId, noteId, rootDir)
        const note = updated.find((n) => n.id === noteId)
        return textResult({ note, openCount: updated.filter((n) => !n.resolved).length })
      },
    },

    // ── Validated Authoring & Rollback (inspired by rpgcobo-tool) ───────────
    {
      name: "d20_file_read",
      description: "Read a markdown or JSON source file belonging to an adventure.",
      inputSchema: {
        type: "object",
        properties: {
          settingId: { type: "string", description: 'Setting id, e.g. "realm-of-myr"' },
          planId: { type: "string", description: "Adventure id" },
          path: { type: "string", description: "Repo-relative file path inside the adventure or setting npcs/" },
        },
        required: ["settingId", "planId", "path"],
      },
      handler: (args) => {
        const settingId = requireString(args, "settingId")
        const planId = requireString(args, "planId")
        const { normalized, absPath } = assertSafeRepoRelativePath(requireString(args, "path"), rootDir)
        if (!isAllowedAdventurePath(normalized, settingId, planId)) {
          return textResult(`Path "${normalized}" is outside allowed adventure paths.`, true)
        }
        if (!existsSync(absPath)) return textResult(`File not found: ${normalized}`, true)
        return textResult({ path: normalized, content: readFileSync(absPath, "utf8") })
      },
    },
    {
      name: "d20_file_validate",
      description:
        "Dry-run validate a proposed markdown or JSON file change against the adventure compiler without writing to disk.",
      inputSchema: {
        type: "object",
        properties: {
          settingId: { type: "string", description: 'Setting id, e.g. "realm-of-myr"' },
          planId: { type: "string", description: "Adventure id" },
          path: { type: "string", description: "Repo-relative target file path" },
          content: { type: "string", description: "Full proposed file content" },
        },
        required: ["settingId", "planId", "path", "content"],
      },
      handler: (args) => {
        const { normalized, validation } = validateProposedFile(
          requireString(args, "settingId"),
          requireString(args, "planId"),
          requireString(args, "path"),
          typeof args.content === "string" ? args.content : ""
        )
        return textResult({
          path: normalized,
          valid: !validation || validation.status !== "blocked",
          validation,
        })
      },
    },
    {
      name: "d20_file_save",
      description:
        "Validate and save a markdown or JSON file inside an adventure folder (creates parent dirs if needed). Refuses to write if compilation is blocked, and returns a changeId that can be undone with d20_file_rollback.",
      inputSchema: {
        type: "object",
        properties: {
          settingId: { type: "string", description: 'Setting id, e.g. "realm-of-myr"' },
          planId: { type: "string", description: "Adventure id" },
          path: { type: "string", description: "Repo-relative target file path" },
          content: { type: "string", description: "Full file content to write" },
        },
        required: ["settingId", "planId", "path", "content"],
      },
      handler: (args) => {
        const settingId = requireString(args, "settingId")
        const planId = requireString(args, "planId")
        const content = typeof args.content === "string" ? args.content : ""
        const { normalized, absPath, validation } = validateProposedFile(
          settingId,
          planId,
          requireString(args, "path"),
          content
        )
        if (validation && validation.status === "blocked") {
          return textResult(
            {
              saved: false,
              path: normalized,
              error: "Validation blocked save.",
              findings: validation.findings.filter((f) => f.severity === "error"),
            },
            true
          )
        }

        const existed = existsSync(absPath)
        const beforeContent = existed ? readFileSync(absPath, "utf8") : null
        mkdirSync(dirname(absPath), { recursive: true })
        writeFileSync(absPath, content, "utf8")

        const changeId = `change-${++changeSeq}`
        changes.set(changeId, {
          changeId,
          settingId,
          planId,
          path: normalized,
          existed,
          beforeContent,
          applied: true,
        })

        return textResult({
          saved: true,
          changeId,
          path: normalized,
          created: !existed,
          validation: validation?.summary ?? null,
        })
      },
    },
    {
      name: "d20_file_rollback",
      description: "Roll back a file change previously applied via d20_file_save using its changeId.",
      inputSchema: {
        type: "object",
        properties: {
          changeId: { type: "string", description: 'Change id returned by d20_file_save, e.g. "change-1"' },
        },
        required: ["changeId"],
      },
      handler: (args) => {
        const changeId = requireString(args, "changeId")
        const rec = changes.get(changeId)
        if (!rec || !rec.applied) {
          return textResult(`Unknown or already rolled-back changeId: ${changeId}`, true)
        }
        const { absPath } = assertSafeRepoRelativePath(rec.path, rootDir)
        if (rec.existed && rec.beforeContent !== null) {
          writeFileSync(absPath, rec.beforeContent, "utf8")
        } else if (existsSync(absPath)) {
          rmSync(absPath)
        }
        rec.applied = false
        changes.delete(changeId)
        return textResult({ changeId, path: rec.path, rolledBack: true })
      },
    },
    {
      name: "d20_adventure_scaffold",
      description:
        "Create a brand-new zero-code-edit v2 adventure folder (adventure.md, opening encounter, stage/ and playtest/ stubs) ready to inspect immediately in Adventure Studio.",
      inputSchema: {
        type: "object",
        properties: {
          settingId: { type: "string", description: 'Setting id, e.g. "realm-of-myr"' },
          planId: { type: "string", description: 'Slug id, e.g. "the-kingsgrave-siege"' },
          title: { type: "string", description: 'Display title, e.g. "The Kingsgrave Siege"' },
          startEncounterId: { type: "string", description: 'Opening encounter slug (default "opening-scene")' },
          startEncounterTitle: { type: "string", description: "Opening encounter title" },
          level: { type: "number", description: "Starting hero level (1-20, default 1)" },
          teaser: { type: "string", description: "Short teaser paragraph" },
        },
        required: ["settingId", "planId", "title"],
      },
      handler: (args) => {
        const settingId = slugifyId(requireString(args, "settingId"))
        const planId = slugifyId(requireString(args, "planId"))
        const title = requireString(args, "title")
        const startEncounterId = slugifyId(optionalString(args, "startEncounterId") ?? "opening-scene")
        const startEncounterTitle = optionalString(args, "startEncounterTitle") ?? "Opening Scene"
        const level = typeof args.level === "number" && args.level >= 1 && args.level <= 20 ? Math.floor(args.level) : 1
        const teaser = optionalString(args, "teaser") ?? `A new adventure set in ${settingId}.`

        const advRel = `content/settings/${settingId}/adventures/${planId}`
        const advAbs = join(rootDir, advRel)
        if (existsSync(join(advAbs, "adventure.md"))) {
          return textResult(`Adventure already exists at ${advRel}/adventure.md`, true)
        }

        mkdirSync(join(advAbs, "encounters"), { recursive: true })
        mkdirSync(join(advAbs, "locations"), { recursive: true })
        mkdirSync(join(advAbs, "npcs"), { recursive: true })
        mkdirSync(join(advAbs, "stage", "sets"), { recursive: true })
        mkdirSync(join(advAbs, "stage", "stagings"), { recursive: true })
        mkdirSync(join(advAbs, "playtest"), { recursive: true })

        const adventureMd = [
          "---",
          `id: "${planId}"`,
          'type: "adventure"',
          `title: "${title.replaceAll('"', '\\"')}"`,
          `settingId: "${settingId}"`,
          `startEncounter: "${startEncounterId}"`,
          `level: ${level}`,
          "minPlayers: 1",
          "maxPlayers: 5",
          "---",
          "",
          "## Teaser",
          "",
          teaser,
          "",
          "## Summary",
          "",
          teaser,
          "",
        ].join("\n")

        const encounterMd = [
          "---",
          `id: "${startEncounterId}"`,
          'type: "encounter"',
          `title: "${startEncounterTitle.replaceAll('"', '\\"')}"`,
          `settingId: "${settingId}"`,
          `adventureId: "${planId}"`,
          'act: "Act 1"',
          'mode: "exploration"',
          "---",
          "",
          "## Intro",
          "",
          `The story of ${title} begins here.`,
          "",
          "## GM Notes",
          "",
          "- Frame the opening stakes and let the heroes introduce themselves.",
          "",
          "## Transitions",
          "",
        ].join("\n")

        writeFileSync(join(advAbs, "adventure.md"), adventureMd, "utf8")
        writeFileSync(join(advAbs, "encounters", `${startEncounterId}.md`), encounterMd, "utf8")
        writeFileSync(join(advAbs, "stage", "scenes.json"), "{}\n", "utf8")
        writeFileSync(join(advAbs, "stage", "figures.json"), "{}\n", "utf8")
        writeFileSync(join(advAbs, "stage", "looks.json"), "{}\n", "utf8")
        writeFileSync(join(advAbs, "playtest", "probes.json"), "[]\n", "utf8")
        writeFileSync(join(advAbs, "playtest", "plans.json"), "{}\n", "utf8")

        const model = loadStudioAdventureModel(settingId, planId, rootDir)
        return textResult({
          created: true,
          adventureDir: advRel,
          studioUrl: `/admin/adventure-plans/${settingId}/${planId}`,
          layout: model.meta.layout,
          validation: model.validation.summary,
        })
      },
    },

    // ── SRD 5.2.1 & Asset Lookups + Multimodal Image Previews ───────────────
    {
      name: "d20_srd_search",
      description:
        "Search official SRD 5.2.1 data (monsters, spells, equipment, magic-items, poisons) by name or id so authored NPCs, loot, and merchants always use exact engine-valid IDs.",
      inputSchema: {
        type: "object",
        properties: {
          kind: {
            type: "string",
            description: '"monsters" | "spells" | "equipment" | "magic-items" | "poisons"',
          },
          query: { type: "string", description: "Substring search on id or name" },
          limit: { type: "number", description: "Maximum matches to return (default 15, max 40)" },
        },
        required: ["kind", "query"],
      },
      handler: (args) => {
        const kind = requireString(args, "kind") as SrdKind
        if (!(kind in SRD_FILES)) {
          return textResult(`Unsupported SRD kind "${kind}". Use: ${Object.keys(SRD_FILES).join(", ")}`, true)
        }
        const q = requireString(args, "query").toLowerCase()
        const limit = Math.min(40, Math.max(1, typeof args.limit === "number" ? Math.floor(args.limit) : 15))
        const rows = loadSrd(kind)
          .filter((item) => {
            const id = String(item.id ?? "").toLowerCase()
            const name = String(item.name ?? "").toLowerCase()
            return id.includes(q) || name.includes(q)
          })
          .slice(0, limit)
          .map((item) => {
            if (kind === "monsters") {
              return { id: item.id, name: item.name, cr: item.cr ?? item.challengeRating, type: item.type, size: item.size, ac: item.ac, hp: item.hp }
            }
            if (kind === "spells") {
              return { id: item.id, name: item.name, level: item.level, school: item.school, classes: item.classes, ritual: item.ritual }
            }
            if (kind === "magic-items") {
              return { id: item.id, name: item.name, category: item.category, rarity: item.rarity, base: item.base }
            }
            if (kind === "poisons") {
              return { id: item.id, name: item.name, type: item.type, cost: item.cost, save: item.save, damage: item.damage }
            }
            return { id: item.id, name: item.name, kind: item.kind, cost: item.cost, weight: item.weight }
          })
        return textResult({ kind, query: q, count: rows.length, matches: rows })
      },
    },
    {
      name: "d20_asset_list_figures",
      description: "List all available 3D figures in asset-library/characters/ with their generator, license, and whether thumb/GLB exist.",
      inputSchema: {
        type: "object",
        properties: {
          query: { type: "string", description: "Optional substring filter on figure id" },
        },
      },
      handler: (args) => {
        const dir = join(rootDir, "asset-library/characters")
        if (!existsSync(dir)) return textResult({ figures: [] })
        const q = (optionalString(args, "query") ?? "").toLowerCase()
        const figures = readdirSync(dir, { withFileTypes: true })
          .filter((e) => e.isDirectory() && !e.name.startsWith(".") && (!q || e.name.toLowerCase().includes(q)))
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((e) => {
            const figJsonPath = join(dir, e.name, "figure.json")
            let meta: Record<string, unknown> = {}
            if (existsSync(figJsonPath)) {
              try {
                meta = JSON.parse(readFileSync(figJsonPath, "utf8")) as Record<string, unknown>
              } catch {
                // ignore
              }
            }
            const media = figureMediaPaths(e.name, rootDir)
            return {
              id: e.name,
              hasFigureJson: existsSync(figJsonPath),
              thumbUrl: media.thumbUrl,
              modelUrl: media.modelUrl,
              owner: meta.owner ?? "d20adventures",
              generator: (meta.source as { generator?: string } | undefined)?.generator ?? undefined,
            }
          })
        return textResult({ count: figures.length, figures })
      },
    },
    {
      name: "d20_asset_list_sets",
      description: "List all reusable 3D sets available in packages/stage/src/sets/.",
      inputSchema: {
        type: "object",
        properties: {
          settingId: { type: "string", description: 'Optional setting filter, e.g. "realm-of-myr"' },
          query: { type: "string", description: "Optional substring filter on set id" },
        },
      },
      handler: (args) => {
        const setsRoot = join(rootDir, "packages/stage/src/sets")
        if (!existsSync(setsRoot)) return textResult({ sets: [] })
        const settingFilter = optionalString(args, "settingId")
        const q = (optionalString(args, "query") ?? "").toLowerCase()
        const sets: string[] = []
        for (const entry of readdirSync(setsRoot, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
          if (!entry.isDirectory() || entry.name.startsWith(".")) continue
          if (settingFilter && entry.name !== settingFilter) continue
          const sub = join(setsRoot, entry.name)
          for (const f of readdirSync(sub, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
            if (!f.isFile() || !f.name.endsWith(".json")) continue
            const id = `${entry.name}/${f.name.slice(0, -5)}`
            if (!q || id.toLowerCase().includes(q)) sets.push(id)
          }
        }
        return textResult({ count: sets.length, sets })
      },
    },
    {
      name: "d20_asset_preview",
      description:
        "Return multimodal preview image (base64 MCP image block + metadata) for a 3D figure thumbnail, painted NPC portrait, or encounter/location stage artwork so the agent can visually inspect it.",
      inputSchema: {
        type: "object",
        properties: {
          kind: { type: "string", description: '"figure" | "portrait" | "encounter_art"' },
          id: { type: "string", description: "Figure id, character id, or encounter id" },
          planId: { type: "string", description: 'Required when kind is "encounter_art", e.g. "covert-cargo"' },
        },
        required: ["kind", "id"],
      },
      handler: (args) => {
        const kind = requireString(args, "kind")
        const id = requireString(args, "id")
        let absFile: string | null = null
        let label = id

        if (kind === "figure") {
          const bare = id.includes("/") ? id.split("/").pop() ?? id : id
          const candidate = join(rootDir, "asset-library/characters", bare, "thumb.webp")
          if (existsSync(candidate)) absFile = candidate
          label = `3D figure ${bare}`
        } else if (kind === "portrait") {
          const painted = paintedPortraitPath(id, rootDir)
          if (painted) absFile = join(rootDir, "public", painted.slice(1))
          label = `Portrait ${id}`
        } else if (kind === "encounter_art") {
          const planId = requireString(args, "planId")
          const art = stageArtPath(planId, id, rootDir)
          if (art) absFile = join(rootDir, "public", art.slice(1))
          label = `Encounter art ${planId}/${id}`
        } else {
          return textResult(`Unsupported preview kind "${kind}". Use "figure", "portrait", or "encounter_art".`, true)
        }

        if (!absFile || !existsSync(absFile)) {
          return textResult(`No preview image found for ${label}.`, true)
        }

        const buf = readFileSync(absFile)
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({ kind, id, label, bytes: buf.length, mimeType: mimeTypeForPath(absFile) }, null, 2),
            },
            {
              type: "image",
              mimeType: mimeTypeForPath(absFile),
              data: buf.toString("base64"),
            },
          ],
        }
      },
    },
  ]

  return tools
}
