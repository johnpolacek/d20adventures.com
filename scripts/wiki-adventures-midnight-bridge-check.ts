import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import {
  buildMidnightTurnCharacters,
  isMidnightFinalEncounter,
  loadMidnightSummonsRuntime,
  MIDNIGHT_SUMMONS_PLAN_ID,
  MIDNIGHT_SUMMONS_SETTING_ID,
} from "@/lib/wiki-adventures/midnight-summons-runtime"

function main() {
  // The start action hands wiki adventures to lib/wiki-adventures/start.ts.
  const startAction = readFileSync("app/_actions/start-adventure.ts", "utf8") + readFileSync("lib/wiki-adventures/start.ts", "utf8")
  const createAction = readFileSync("app/_actions/create-adventure.ts", "utf8")
  const advanceAction = readFileSync("packages/gm-core/src/orchestration/advance-turn.ts", "utf8")

  assert.ok(createAction.includes("contentRef: localWikiRuntime?.contentRef"), "createAdventure does not pin local wiki contentRef")
  assert.ok(createAction.includes("currentEncounterId: localWikiRuntime?.artifacts.manifest.startEncounterId"), "createAdventure does not initialize currentEncounterId")
  assert.ok(createAction.includes("localWikiRuntime?.artifacts.characterSheets.premadeCharacters"), "createAdventure does not copy premade from the wiki sheet")
  assert.ok(startAction.includes("loadWikiAdventureRuntime"), "startAdventure does not load wiki runtime")
  assert.ok(startAction.includes("buildLocalWikiTurnCharacters"), "startAdventure does not build characters from wiki sheets")
  assert.ok(advanceAction.includes("buildWikiEncounterProgressionPrompt"), "advanceTurn does not use wiki gameplay prompt")
  assert.ok(advanceAction.includes("validatePacketTransition"), "advanceTurn does not validate wiki transitions")
  assert.ok(advanceAction.includes("commitWikiTurnAdvance"), "advanceTurn does not use guarded Convex commit")

  const { artifacts, contentRef } = loadMidnightSummonsRuntime()
  assert.equal(contentRef.settingId, MIDNIGHT_SUMMONS_SETTING_ID)
  assert.equal(contentRef.planId, MIDNIGHT_SUMMONS_PLAN_ID)
  assert.equal(artifacts.validationReport.status, "passed")
  assert.equal(artifacts.manifest.startEncounterId, "broken-silence")
  assert.match(artifacts.manifest.premise ?? "", /Wollandora[\s\S]*trusted old friend/)
  assert.equal(Object.keys(artifacts.encounters).length, 7)
  assert.equal(Object.keys(artifacts.characterSheets.premadeCharacters).includes("thalbern"), true)
  assert.equal(Object.keys(artifacts.characterSheets.npcs).includes("wollandora"), true)
  assert.equal(Object.keys(artifacts.characterSheets.npcs).includes("owlbear"), true)
  assert.equal(
    artifacts.graph.encounterTransitions.some((transition) => transition.toEncounterId === "wollandora-intervention"),
    false
  )
  assert.equal(
    artifacts.graph.encounterTransitions.some((transition) => transition.fromEncounterId === "broken-silence" && transition.toEncounterId === "timely-rescue"),
    true
  )
  assert.equal(
    artifacts.graph.encounterTransitions.some(
      (transition) => transition.fromEncounterId === "broken-silence" && transition.toEncounterId === "owlbear-confrontation" && transition.condition.includes("fails a Stealth or Perception roll")
    ),
    true
  )
  // A hero who hides from the Owlbear watches it come out, rather than skipping straight to the stones.
  const fromBrokenSilence = artifacts.graph.encounterTransitions.filter((transition) => transition.fromEncounterId === "broken-silence").map((transition) => transition.toEncounterId)
  assert.deepEqual(fromBrokenSilence.sort(), ["owlbear-confrontation", "the-owlbear-prowls", "timely-rescue"])
  assert.deepEqual(
    artifacts.graph.encounterTransitions
      .filter((transition) => transition.fromEncounterId === "the-owlbear-prowls")
      .map((transition) => transition.toEncounterId)
      .sort(),
    ["back-home", "meeting-at-the-stones", "timely-rescue"]
  )
  assert.deepEqual(
    artifacts.encounters["the-owlbear-prowls"].npcRefs.map((npc) => [npc.id, npc.initialInitiative]),
    [["owlbear", 0]]
  )
  // The Owlbear is a Monstrosity. The animals on the trail can give a clue, but the
  // Owlbear cannot bargain with the ranger or grant a spell-assisted way past it.
  assert.match(artifacts.encounters["broken-silence"].sections.gmNotes ?? "", /Speak with Animals/)
  for (const id of ["the-owlbear-prowls", "owlbear-confrontation"]) {
    const notes = artifacts.encounters[id].sections.gmNotes ?? ""
    const route = artifacts.graph.encounterTransitions.find((t) => t.fromEncounterId === id && t.toEncounterId === "meeting-at-the-stones")
    assert.ok(route)
    assert.match(route.condition, /Animal Handling/)
    assert.doesNotMatch(notes + route.condition, /Speak with Animals|Persuasion DC 12/i)
  }
  assert.equal(isMidnightFinalEncounter(artifacts, "preparing-for-the-city"), true)
  assert.equal(isMidnightFinalEncounter(artifacts, "back-home"), true)
  assert.equal(isMidnightFinalEncounter(artifacts, "meeting-at-the-stones"), false)

  const firstEncounter = artifacts.encounters[artifacts.manifest.startEncounterId]
  const characters = buildMidnightTurnCharacters({
    artifacts,
    encounter: firstEncounter,
    players: [{ userId: "user_test", characterId: "characters/user_test/thalbern.json" }],
  })
  assert.equal(characters.length, 1)
  assert.equal(characters[0].id, "thalbern")
  assert.equal(characters[0].type, "pc")
  assert.equal(characters[0].userId, "user_test")

  const owlbearCharacters = buildMidnightTurnCharacters({
    artifacts,
    encounter: artifacts.encounters["owlbear-confrontation"],
    players: [{ userId: "user_test", characterId: "thalbern" }],
  })
  assert.equal(
    owlbearCharacters.some((character) => character.id === "owlbear" && character.type === "npc"),
    true
  )

  console.log("The Midnight Summons playthrough bridge checks passed")
}

main()
