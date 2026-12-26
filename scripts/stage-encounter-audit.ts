import type { StagingSpec } from "@d20/stage/spec/staging"
import type { RuntimeArtifacts } from "@d20/gm-core/wiki-adventures/types"

export type AuditFinding = {
  code: "staging.intro-exit-desync" | "adventure.missing-premise"
  scope: string
  message: string
}

/**
 * Pure cross-check between compiled adventure artifacts and 3D encounter stagings.
 * Catches two high-impact runtime bugs deterministically at build/check time:
 * 1. A staging `exits` entry with `when` + `to` (an off-stage walk-away) whose `when` cue matches the
 *    encounter's `## Intro` while that cast member is an active NPC without `leavesInIntro: true` — which
 *    visually removes the actor on Round 1 while leaving them alive in the engine.
 * 2. A public adventure missing a `## Premise` section, causing later encounters' suggestions and prompts
 *    to forget starting character relationships established only in Encounter 1's intro.
 */
export function auditAdventureAndStagings(
  artifacts: Pick<RuntimeArtifacts, "manifest" | "encounters">,
  stagingsByEncounter: ReadonlyMap<string, Pick<StagingSpec, "exits">>
): AuditFinding[] {
  const findings: AuditFinding[] = []
  const advId = artifacts.manifest.adventureId || artifacts.manifest.planId

  if (!artifacts.manifest.internal && !artifacts.manifest.premise?.trim()) {
    findings.push({
      code: "adventure.missing-premise",
      scope: advId,
      message: `${advId}: public adventure has no "## Premise" section; relationships or context introduced only in Encounter 1 will drop in later scenes.`,
    })
  }

  for (const [encounterId, encounter] of Object.entries(artifacts.encounters)) {
    const staging = stagingsByEncounter.get(encounterId)
    if (!staging?.exits?.length) continue
    const intro = (encounter.sections.intro ?? "").toLowerCase()
    if (!intro) continue
    for (const exit of staging.exits) {
      if (!exit.when || !exit.to) continue
      if (!intro.includes(exit.when.toLowerCase())) continue
      const npc = encounter.npcRefs.find((ref) => ref.id === exit.cast)
      if (npc && !npc.leavesInIntro) {
        findings.push({
          code: "staging.intro-exit-desync",
          scope: `${advId}/${encounterId}`,
          message: `${advId}/${encounterId}: staging exit for active NPC "${exit.cast}" fires on intro cue "${exit.when}" (to=${JSON.stringify(exit.to)}), but the NPC does not have leavesInIntro: true. Use staging \`walks\` for an intro move onto a live spot and omit \`when\` on \`exits\` so departure waits for engine fled/leave.`,
        })
      }
    }
  }

  return findings
}
