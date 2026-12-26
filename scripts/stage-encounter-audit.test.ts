import assert from "node:assert/strict"
import test from "node:test"
import { auditAdventureAndStagings } from "./stage-encounter-audit"

function fakeArtifacts(overrides?: { premise?: string; internal?: true; intro?: string; leavesInIntro?: true }) {
  return {
    manifest: {
      adventureId: "test-adv",
      planId: "test-adv",
      premise: overrides?.premise,
      ...(overrides?.internal ? { internal: true as const } : {}),
    },
    encounters: {
      "pier-handover": {
        npcRefs: [{ id: "aelar", ...(overrides?.leavesInIntro ? { leavesInIntro: true as const } : {}) }],
        sections: { intro: overrides?.intro ?? "Aelar and his guard step off the boat onto the pier." },
      },
    },
  } as never
}

test("auditAdventureAndStagings catches intro off-stage exits on active NPCs without leavesInIntro", () => {
  const findings = auditAdventureAndStagings(
    fakeArtifacts({ premise: "The heroes know each other." }),
    new Map([["pier-handover", { exits: [{ cast: "aelar", when: "step off the boat", to: "trail" }] }]])
  )
  assert.equal(findings.length, 1)
  assert.equal(findings[0].code, "staging.intro-exit-desync")
})

test("auditAdventureAndStagings allows exits without when, falls without to, non-intro cues, and leavesInIntro NPCs", () => {
  const okCases = [
    // Exit without `when` (waits for engine fled/leave)
    auditAdventureAndStagings(
      fakeArtifacts({ premise: "Premise present." }),
      new Map([["pier-handover", { exits: [{ cast: "aelar", to: "trail" }] }]])
    ),
    // Fall in place (no `to`)
    auditAdventureAndStagings(
      fakeArtifacts({ premise: "Premise present.", intro: "Thaddeus gasps and collapses." }),
      new Map([["pier-handover", { exits: [{ cast: "aelar", when: "gasps" }] }]])
    ),
    // Cue not in the intro (only fires if GM narrates it later)
    auditAdventureAndStagings(
      fakeArtifacts({ premise: "Premise present." }),
      new Map([["pier-handover", { exits: [{ cast: "aelar", when: "melts into the dark", to: "trail" }] }]])
    ),
    // NPC explicitly leaves in intro
    auditAdventureAndStagings(
      fakeArtifacts({ premise: "Premise present.", leavesInIntro: true }),
      new Map([["pier-handover", { exits: [{ cast: "aelar", when: "step off the boat", to: "trail" }] }]])
    ),
  ]
  for (const findings of okCases) assert.deepEqual(findings, [])
})

test("auditAdventureAndStagings flags public adventures missing a Premise and skips internal ones", () => {
  const missing = auditAdventureAndStagings(fakeArtifacts({ premise: undefined }), new Map())
  assert.equal(missing.length, 1)
  assert.equal(missing[0].code, "adventure.missing-premise")

  const internal = auditAdventureAndStagings(fakeArtifacts({ premise: undefined, internal: true }), new Map())
  assert.deepEqual(internal, [])
})
