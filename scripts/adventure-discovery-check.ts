import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { discoverLocalWikiAdventures, readDiscoveredAdventureSourceFiles } from "@/lib/wiki-adventures/discovery"
import { addReviewNote, deleteReviewNote, formatReviewNotesPrompt, readReviewNotes, toggleReviewNoteResolved } from "@/lib/wiki-adventures/review-notes"
import { discoverAdventureStage } from "@/lib/wiki-adventures/stage-discovery"
import { listStudioAdventures, loadStudioAdventureModel } from "@/lib/wiki-adventures/studio-loader"

function write(dir: string, rel: string, body: string) {
  const full = join(dir, rel)
  mkdirSync(join(full, ".."), { recursive: true })
  writeFileSync(full, body, "utf8")
}

function testRealRepoDiscovery() {
  const discovered = discoverLocalWikiAdventures()
  assert.ok(discovered.length >= 3, `Expected at least 3 discovered adventures, got ${discovered.length}`)
  for (const id of ["the-midnight-summons", "covert-cargo", "welcome-to-kordavos"]) {
    assert.ok(discovered.some((d) => d.planId === id), `Missing auto-discovered adventure ${id}`)
  }
  assert.ok(
    discovered.every((d) => !d.internal && d.settingId !== "rules-lab" && d.planId !== "the-road-to-kordavos"),
    "Public discovery must exclude internal adventures (rules-lab and retired the-road-to-kordavos)"
  )

  const withInternal = discoverLocalWikiAdventures(process.cwd(), { includeInternal: true })
  for (const id of ["hazards-and-monsters", "tactical-sandbox", "high-tier-gauntlet"]) {
    const found = withInternal.find((d) => d.settingId === "rules-lab" && d.planId === id)
    assert.ok(found?.internal, `Expected internal rules-lab adventure ${id} when includeInternal is true`)
  }
  assert.ok(
    withInternal.find((d) => d.settingId === "realm-of-myr" && d.planId === "the-road-to-kordavos")?.internal,
    "Expected internal the-road-to-kordavos when includeInternal is true"
  )

  const summaries = listStudioAdventures()
  assert.equal(summaries.length, discovered.length)
  const kordavos = summaries.find((s) => s.planId === "welcome-to-kordavos")
  assert.ok(kordavos, "Welcome to Kordavos summary missing")
  assert.ok(kordavos.encounterCount >= 48, `Expected >=48 encounters in Kordavos, got ${kordavos.encounterCount}`)
  assert.ok(kordavos.locationCount >= 20, `Expected >=20 locations in Kordavos, got ${kordavos.locationCount}`)
  assert.ok(kordavos.npcCount >= 40, `Expected >=40 NPCs in Kordavos, got ${kordavos.npcCount}`)
  assert.ok(kordavos.stagedCount >= 45, `Expected >=45 staged encounters in Kordavos, got ${kordavos.stagedCount}`)

  const model = loadStudioAdventureModel("realm-of-myr", "welcome-to-kordavos")
  assert.ok(model.map, "Expected city map for Welcome to Kordavos")
  assert.equal(model.map?.cityMap.id, "kordavos")
  assert.ok(model.worldState.endings.length >= 3, `Expected >=3 endings, got ${model.worldState.endings.length}`)
  assert.ok(model.encounters["the-harvest-festival"]?.hotspots.length > 0, "Expected hotspots on the-harvest-festival")
  assert.ok(model.encounters["the-harvest-festival"]?.stage.hasFloorplan, "Expected floorplan on the-harvest-festival")
  assert.ok(model.playtest.checkProbes.length > 0, "Expected check probes linked to Welcome to Kordavos")

  for (const id of ["the-midnight-summons", "covert-cargo", "welcome-to-kordavos"]) {
    const advModel = loadStudioAdventureModel("realm-of-myr", id)
    for (const loc of advModel.locations) {
      for (const place of loc.places) {
        assert.ok(Number.isFinite(place.x) && Number.isFinite(place.z), `${id}/${loc.id} place ${place.id} has non-finite coords`)
        assert.ok(!/^\d+$/.test(place.id), `${id}/${loc.id} place id looks like an array index: ${place.id}`)
      }
    }
  }
}

function testZeroCodeEditV2Fixture() {
  const root = mkdtempSync(join(tmpdir(), "d20-v2-discovery-"))
  try {
    // Setting-shared NPC (no manual sourceRoots list anywhere!)
    write(
      root,
      "content/settings/test-realm/npcs/shared-scout.md",
      `---\nid: "shared-scout"\ntype: "npc"\ntitle: "Shared Scout"\nsettingId: "test-realm"\nsheet: "shared-scout.json"\n---\n\n## Summary\nA border scout.\n`
    )
    write(
      root,
      "content/settings/test-realm/npcs/shared-scout.json",
      JSON.stringify({
        id: "shared-scout",
        name: "Shared Scout",
        type: "npc",
        race: "Human",
        archetype: "Scout",
        level: 1,
        hitPoints: 16,
        maxHitPoints: 16,
        armorClass: 13,
        stats: { strength: 11, dexterity: 14, constitution: 12, intelligence: 11, wisdom: 13, charisma: 11 },
      })
    )

    // Brand-new self-contained v2 adventure folder
    const adv = "content/settings/test-realm/adventures/kingsgrave-fixture"
    write(
      root,
      `${adv}/adventure.md`,
      `---\nid: "kingsgrave-fixture"\ntype: "adventure"\ntitle: "Kingsgrave Fixture"\nsettingId: "test-realm"\nstartEncounter: "kalev-gate"\nlevel: 5\n---\n\n## Teaser\nA test v2 siege.\n`
    )
    write(
      root,
      `${adv}/encounters/kalev-gate.md`,
      `---\nid: "kalev-gate"\ntype: "encounter"\ntitle: "Kalev Gate"\nsettingId: "test-realm"\nadventureId: "kingsgrave-fixture"\nact: "Act 1: Night One"\nmode: "combat"\nnpcs:\n  - id: "shared-scout"\n    side: "party"\n---\n\n## Intro\n{actor: shared-scout} Torches flare along the palisade.\n\n## GM Notes\nHold the timber gate until dawn.\n\n## Transitions\n- To [[encounter:dawn-after]] when the raid breaks.\n`
    )
    write(
      root,
      `${adv}/encounters/dawn-after.md`,
      `---\nid: "dawn-after"\ntype: "encounter"\ntitle: "Dawn After"\nsettingId: "test-realm"\nadventureId: "kingsgrave-fixture"\nact: "Act 1: Night One"\nmode: "exploration"\n---\n\n## Intro\nCold grey light reveals empty stables.\n\n## GM Notes\nEnding of the fixture.\n`
    )
    write(
      root,
      `${adv}/stage/scenes.json`,
      JSON.stringify({
        "kalev-gate": { set: "test-realm/kalev-steading", staging: "kalev-gate", location: "Kalev Steading" },
      })
    )
    write(
      root,
      `${adv}/stage/stagings/kalev-gate.json`,
      JSON.stringify({
        set: "test-realm/kalev-steading",
        cast: [{ id: "shared-scout", name: "Shared Scout", at: [0, 0] }],
      })
    )
    write(root, `${adv}/stage/sets/kalev-steading.json`, JSON.stringify({ id: "test-realm/kalev-steading", title: "Kalev Steading" }))
    write(root, `${adv}/stage/looks.json`, JSON.stringify({ "test-realm/kalev-steading": { sky: "night" } }))
    write(root, `${adv}/stage/figures.json`, JSON.stringify({ "shared-scout": "borina" }))

    const discovered = discoverLocalWikiAdventures(root)
    assert.equal(discovered.length, 1)
    assert.equal(discovered[0].planId, "kingsgrave-fixture")
    assert.equal(discovered[0].layout, "v2")

    // Story files must exclude stage/*.json and include auto-resolved shared NPC
    const files = readDiscoveredAdventureSourceFiles(discovered[0], root)
    assert.ok(files.some((f) => f.path.endsWith("/npcs/shared-scout.md")), "Auto-resolved shared NPC markdown missing")
    assert.ok(files.some((f) => f.path.endsWith("/npcs/shared-scout.json")), "Auto-resolved shared NPC sheet missing")
    assert.ok(!files.some((f) => f.path.includes("/stage/")), "Stage JSON should not leak into story source files")

    // Stage files must resolve from self-contained v2 stage/ folder
    const stage = discoverAdventureStage("test-realm", "kingsgrave-fixture", root)
    assert.equal(stage.source, "v2")
    assert.ok(stage.scenes["kalev-gate"])
    assert.ok(stage.stagings["kalev-gate"])
    assert.ok(stage.setFiles["test-realm/kalev-steading"])
    assert.ok(stage.looks["test-realm/kalev-steading"])

    // Full Studio model loads with zero TS edits
    const model = loadStudioAdventureModel("test-realm", "kingsgrave-fixture", root)
    assert.equal(model.meta.layout, "v2")
    assert.equal(model.meta.stageSource, "v2")
    assert.equal(model.graph.nodes.length, 2)
    assert.equal(model.graph.edges.length, 1)
    assert.equal(model.encounters["kalev-gate"].stage.lookStatus, "play")
    assert.equal(model.encounters["kalev-gate"].npcs[0]?.onStage, true)
    assert.equal(model.worldState.endings.length, 1)

    // Review notes CRUD + agent prompt formatting
    let notes = addReviewNote(
      "test-realm",
      "kingsgrave-fixture",
      {
        targetType: "encounter",
        targetId: "kalev-gate",
        targetLabel: "Kalev Gate",
        sourcePath: `${adv}/encounters/kalev-gate.md`,
        text: "Add a second wave of sappers at round 3.",
      },
      root
    )
    assert.equal(notes.length, 1)
    assert.equal(readReviewNotes("test-realm", "kingsgrave-fixture", root).length, 1)
    const prompt = formatReviewNotesPrompt("Kingsgrave Fixture", adv, notes)
    assert.ok(prompt.includes("kalev-gate"))
    assert.ok(prompt.includes("Add a second wave of sappers at round 3."))
    notes = toggleReviewNoteResolved("test-realm", "kingsgrave-fixture", notes[0].id, root)
    assert.equal(notes[0].resolved, true)
    assert.equal(formatReviewNotesPrompt("Kingsgrave Fixture", adv, notes), "")
    notes = deleteReviewNote("test-realm", "kingsgrave-fixture", notes[0].id, root)
    assert.equal(notes.length, 0)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

testRealRepoDiscovery()
testZeroCodeEditV2Fixture()
console.log("adventure-discovery-check: ok")
