import { z } from "zod"
import type { Llm } from "../ports"
import type { RuntimeArtifacts, RuntimeEncounter } from "../wiki-adventures/types"
import type { EncounterPlaytestReport } from "./report"

/**
 * Strictly bounded encounter-authoring patch.
 * Allowed in the Creator Playtester because it mutates ONLY the target adventure encounter's
 * authored notes, intro, round budget, and NPC behavior/limits — never engine code or global prompts.
 */
export const npcPatchSchema = z.object({
  id: z.string().min(1),
  behavior: z.string().max(600).optional(),
  addLimits: z.array(z.string().min(1).max(240)).max(6).optional(),
  removeLimits: z.array(z.string().min(1).max(240)).max(6).optional(),
  silent: z.boolean().optional(),
  waits: z.boolean().optional(),
  proactive: z.boolean().optional(),
})

export const encounterPatchSchema = z.object({
  encounterId: z.string().min(1),
  rationale: z.string().min(1).max(400),
  /** Appends one or more clarifying lines to GM notes without erasing existing notes. */
  appendGmNotes: z.string().max(1200).optional(),
  /** Full replacement for GM notes when existing wording directly contradicts the fix. */
  replaceGmNotes: z.string().max(4000).optional(),
  /** Optional replacement for the encounter intro text. */
  replaceIntro: z.string().max(2400).optional(),
  /** Optional pacing budget (rounds before GM pushes toward an exit). */
  roundBudget: z.number().int().min(1).max(12).optional(),
  /** Per-NPC behavior/limit adjustments for NPCs already present in this encounter. */
  npcUpdates: z.array(npcPatchSchema).max(10).optional(),
})

export type EncounterPatch = z.infer<typeof encounterPatchSchema>

export interface PatchChange {
  field: string
  before: string
  after: string
}

export interface PatchPreview {
  encounterId: string
  encounterTitle: string
  rationale: string
  changes: PatchChange[]
}

/**
 * Applies an EncounterPatch immutably to a cloned RuntimeArtifacts and returns both the
 * patched artifacts and a human-readable list of field-level diffs.
 */
export function applyEncounterPatch(
  artifacts: RuntimeArtifacts,
  rawPatch: EncounterPatch
): { artifacts: RuntimeArtifacts; preview: PatchPreview } {
  const patch = encounterPatchSchema.parse(rawPatch)
  const existing = artifacts.encounters[patch.encounterId]
  if (!existing) throw new Error(`Encounter "${patch.encounterId}" does not exist in this adventure.`)

  const nextEncounter: RuntimeEncounter = structuredClone(existing)
  const changes: PatchChange[] = []

  const oldNotes = existing.sections.gmNotes ?? ""
  if (patch.replaceGmNotes !== undefined && patch.replaceGmNotes.trim() !== oldNotes.trim()) {
    nextEncounter.sections.gmNotes = patch.replaceGmNotes.trim()
    changes.push({ field: "gmNotes", before: oldNotes, after: nextEncounter.sections.gmNotes })
  } else if (patch.appendGmNotes?.trim()) {
    const addition = patch.appendGmNotes.trim()
    const merged = oldNotes.trim() ? `${oldNotes.trim()}\n\n${addition}` : addition
    nextEncounter.sections.gmNotes = merged
    changes.push({ field: "gmNotes", before: oldNotes, after: merged })
  }

  if (patch.replaceIntro !== undefined && patch.replaceIntro.trim() !== (existing.sections.intro ?? "").trim()) {
    const before = existing.sections.intro ?? ""
    nextEncounter.sections.intro = patch.replaceIntro.trim()
    changes.push({ field: "intro", before, after: nextEncounter.sections.intro })
  }

  if (patch.roundBudget !== undefined && patch.roundBudget !== existing.roundBudget) {
    nextEncounter.roundBudget = patch.roundBudget
    changes.push({
      field: "roundBudget",
      before: existing.roundBudget !== undefined ? String(existing.roundBudget) : "(unset)",
      after: String(patch.roundBudget),
    })
  }

  for (const npcUpdate of patch.npcUpdates ?? []) {
    const idx = nextEncounter.npcRefs.findIndex((n) => n.id === npcUpdate.id)
    if (idx < 0) throw new Error(`NPC "${npcUpdate.id}" is not cast in encounter "${patch.encounterId}".`)
    const beforeRef = existing.npcRefs[idx]
    const nextRef = nextEncounter.npcRefs[idx]

    if (npcUpdate.behavior !== undefined && npcUpdate.behavior.trim() !== (beforeRef.behavior ?? "").trim()) {
      nextRef.behavior = npcUpdate.behavior.trim()
      changes.push({
        field: `npc.${npcUpdate.id}.behavior`,
        before: beforeRef.behavior ?? "(unset)",
        after: nextRef.behavior,
      })
    }

    if (npcUpdate.addLimits?.length || npcUpdate.removeLimits?.length) {
      const beforeLimits = [...(beforeRef.limits ?? [])]
      const removeSet = new Set((npcUpdate.removeLimits ?? []).map((s) => s.trim()))
      const merged = beforeLimits.filter((l) => !removeSet.has(l.trim()))
      for (const add of npcUpdate.addLimits ?? []) {
        const clean = add.trim()
        if (clean && !merged.includes(clean)) merged.push(clean)
      }
      if (JSON.stringify(merged) !== JSON.stringify(beforeLimits)) {
        nextRef.limits = merged.length ? merged : undefined
        changes.push({
          field: `npc.${npcUpdate.id}.limits`,
          before: beforeLimits.length ? beforeLimits.join(" | ") : "(none)",
          after: merged.length ? merged.join(" | ") : "(none)",
        })
      }
    }

    for (const flag of ["silent", "waits", "proactive"] as const) {
      const desired = npcUpdate[flag]
      if (desired === undefined) continue
      const had = Boolean(beforeRef[flag])
      if (desired !== had) {
        if (desired) nextRef[flag] = true
        else delete nextRef[flag]
        changes.push({
          field: `npc.${npcUpdate.id}.${flag}`,
          before: String(had),
          after: String(desired),
        })
      }
    }
  }

  const nextArtifacts: RuntimeArtifacts = {
    ...artifacts,
    encounters: {
      ...artifacts.encounters,
      [patch.encounterId]: nextEncounter,
    },
  }

  return {
    artifacts: nextArtifacts,
    preview: {
      encounterId: patch.encounterId,
      encounterTitle: existing.title,
      rationale: patch.rationale,
      changes,
    },
  }
}

export function buildEncounterFixPrompt(artifacts: RuntimeArtifacts, encounterReport: EncounterPlaytestReport, findingId?: string): { system: string; prompt: string } {
  const enc = artifacts.encounters[encounterReport.encounterId]
  if (!enc) throw new Error(`Encounter "${encounterReport.encounterId}" not found.`)

  const focused = findingId ? encounterReport.findings.filter((f) => f.id === findingId) : encounterReport.findings
  const findingsText = (focused.length ? focused : encounterReport.findings)
    .map((f) => `- [${f.severity}/${f.bucket}] ${f.kind}${f.turn ? ` (turn ${f.turn})` : ""}: ${f.summary}${f.quote ? ` | quote: "${f.quote}"` : ""}`)
    .join("\n")

  const castText = enc.npcRefs
    .map((n) => {
      const sheetName = artifacts.characterSheets.npcs[n.id]?.sheet?.name ?? n.id
      const flags = [n.silent ? "silent" : "", n.waits ? "waits" : "", n.proactive ? "proactive" : ""].filter(Boolean).join(", ")
      return `- id: "${n.id}" (${sheetName}) | behavior: ${n.behavior ?? "(default)"} | limits: ${(n.limits ?? []).join(" ; ") || "(none)"}${flags ? ` | flags: ${flags}` : ""}`
    })
    .join("\n")

  const transitionsText = enc.transitions.map((t) => `- -> ${t.toEncounterId}: ${t.condition}`).join("\n") || "None (ending)."

  const transcriptText = encounterReport.transcript
    .slice(-4)
    .map((t) => `Turn ${t.turn}:\n${t.lines.slice(-12).join("\n")}`)
    .join("\n\n")

  const system = [
    "You are an adventure-design editor for D20 Adventures.",
    "Propose the smallest, clearest authoring patch to THIS encounter's GM notes, roundBudget, or NPC behaviors/limits to fix the playtest findings.",
    "Preserve the encounter's tone, plot, and valid exits. Do not invent new encounters or NPCs.",
    "Prefer crisp NPC limits (e.g., 'Refuses to haggle or waive the fee.') and explicit escalation beats over long prose.",
  ].join(" ")

  const prompt = [
    `# Encounter: ${enc.title} (id: "${enc.id}")`,
    `Current roundBudget: ${enc.roundBudget ?? "(unset)"}`,
    `## Current Intro\n${enc.sections.intro ?? "(none)"}`,
    `## Current GM Notes\n${enc.sections.gmNotes ?? "(none)"}`,
    `## Cast\n${castText || "No NPCs."}`,
    `## Valid Transitions\n${transitionsText}`,
    `## Playtest Findings to Fix\n${findingsText || "General pacing and clarity polish."}`,
    encounterReport.contentGaps.length ? `## Content Gaps Noted\n${encounterReport.contentGaps.map((g) => `- ${g}`).join("\n")}` : "",
    `## Recent Playtest Transcript\n${transcriptText || "(none)"}`,
    `Return an EncounterPatch JSON for encounterId "${enc.id}". Only include fields that should change.`,
  ]
    .filter(Boolean)
    .join("\n\n")

  return { system, prompt }
}

/** Asks an LLM to propose a bounded EncounterPatch and validates + previews it against the current artifacts. */
export async function proposeEncounterFix(
  llm: Pick<Llm, "generateObject">,
  artifacts: RuntimeArtifacts,
  encounterReport: EncounterPlaytestReport,
  findingId?: string
): Promise<{ patch: EncounterPatch; preview: PatchPreview }> {
  const { system, prompt } = buildEncounterFixPrompt(artifacts, encounterReport, findingId)
  const { object } = await llm.generateObject({ system, prompt, schema: encounterPatchSchema })
  const patch = encounterPatchSchema.parse({ ...object, encounterId: encounterReport.encounterId })
  const { preview } = applyEncounterPatch(artifacts, patch)
  return { patch, preview }
}
