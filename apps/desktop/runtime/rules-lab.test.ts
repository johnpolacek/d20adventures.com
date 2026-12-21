import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import type { Llm } from "@d20/gm-core"
import { placeCharacters } from "@d20/gm-core/sheet/placement"
import { CATALOG } from "../../../lib/store/catalog"
import { discoverLocalWikiAdventures } from "../../../lib/wiki-adventures/discovery"
import { validateEncounterPatchOnSourceTree } from "../../../lib/wiki-adventures/encounter-markdown-patch"
import {
  getAllLocalWikiAdventures,
  getLocalWikiAdventureDefinition,
  getLocalWikiAdventuresForSetting,
  isLocalWikiAdventure,
  LOCAL_WIKI_ADVENTURES,
  settingHasLocalWikiAdventures,
} from "../../../lib/wiki-adventures/local-runtime"
import { loadPack, root } from "../scripts/scene-judge"
import { encounterFloor } from "./floor"
import { game, type Packs, transitionsOf } from "./game"
import { LocalStore } from "./store"

const RULES_LAB_IDS = ["hazards-and-monsters", "tactical-sandbox", "high-tier-gauntlet"] as const

const unusedLlm: Llm = {
  generateText: async () => {
    throw new Error("unexpected LLM text call")
  },
  generateObject: async () => {
    throw new Error("unexpected LLM object call")
  },
}

test("internal rules-lab adventures are completely excluded from public discovery, catalogs, and web helpers", () => {
  const prevCwd = process.cwd()
  process.chdir(root)
  try {
    const pub = discoverLocalWikiAdventures(root)
    assert.deepEqual(
      pub.map((d) => `${d.settingId}/${d.planId}`),
      [
        "realm-of-myr/covert-cargo",
        "realm-of-myr/the-midnight-summons",
        "realm-of-myr/welcome-to-kordavos",
      ]
    )
    assert.equal(isLocalWikiAdventure("realm-of-myr", "the-road-to-kordavos"), false)
    assert.equal(CATALOG.some((c) => c.id === "the-road-to-kordavos"), false)
    assert.equal(getAllLocalWikiAdventures().some((d) => d.internal || d.settingId === "rules-lab"), false)
    assert.equal(LOCAL_WIKI_ADVENTURES.some((d) => d.internal || d.settingId === "rules-lab"), false)
    assert.deepEqual(getLocalWikiAdventuresForSetting("rules-lab"), [])
    assert.equal(settingHasLocalWikiAdventures("rules-lab"), false)
    for (const id of RULES_LAB_IDS) {
      assert.equal(isLocalWikiAdventure("rules-lab", id), false)
      assert.equal(getLocalWikiAdventureDefinition("rules-lab", id), null)
      assert.equal(CATALOG.some((c) => c.id === id), false)
    }
  } finally {
    process.chdir(prevCwd)
  }
})

test("all 3 rules-lab adventures compile cleanly, carry internal: true, and share zero encounter IDs with Realm of Myr", () => {
  const realmEncounterIds = new Set<string>()
  for (const def of discoverLocalWikiAdventures(root)) {
    const pack = loadPack(def.planId)
    for (const id of Object.keys(pack.artifacts.encounters)) realmEncounterIds.add(id)
  }

  const rulesLabEncounterIds = new Set<string>()
  for (const id of RULES_LAB_IDS) {
    const pack = loadPack(id)
    assert.equal(pack.artifacts.manifest.settingId, "rules-lab")
    assert.equal(pack.artifacts.manifest.internal, true)
    assert.equal(pack.artifacts.validationReport.status, "passed")
    assert.equal(pack.artifacts.validationReport.summary.errorCount, 0)
    assert.equal(pack.artifacts.validationReport.summary.warningCount, 0)
    for (const encId of Object.keys(pack.artifacts.encounters)) {
      assert.equal(realmEncounterIds.has(encId), false, `${id}/${encId} collides with a public Realm of Myr encounter`)
      assert.equal(rulesLabEncounterIds.has(encId), false, `${id}/${encId} collides with another rules-lab encounter`)
      rulesLabEncounterIds.add(encId)
    }
  }
})

test("rules-lab floor plans resolve through encounterFloor and preserve spatial/tactical test features", async () => {
  for (const id of RULES_LAB_IDS) loadPack(id)

  const ossuary = await encounterFloor("the-valtor-ossuary")
  assert.ok(ossuary, "the-valtor-ossuary floor plan should load")
  const ossuaryPack = loadPack("hazards-and-monsters")
  const mimicSheet = ossuaryPack.artifacts.characterSheets.npcs.mimic.sheet
  const placedOssuary = placeCharacters(
    [
      { ...ossuaryPack.artifacts.characterSheets.premadeCharacters["torin-cleric"].sheet, type: "pc" as const },
      { ...mimicSheet, type: "npc" as const },
    ],
    ossuary
  )
  assert.ok(placedOssuary.find((c) => c.id === "torin-cleric")?.position, "torin-cleric should be placed on ossuary floor")
  assert.equal(placedOssuary.find((c) => c.id === "mimic")?.position, undefined, "mimic should remain unplaced for spell-targeting regression coverage")

  const cistern = await encounterFloor("submerged-cistern")
  assert.ok(cistern?.water?.length, "submerged-cistern should include deep water rings")

  const ridge = await encounterFloor("parapet-ridge")
  assert.ok(ridge?.levels?.length, "parapet-ridge should include elevated floor levels")
  assert.ok(ridge?.connectors?.length, "parapet-ridge should include vertical connectors")

  const vault = await encounterFloor("shadowed-vault")
  assert.ok(vault?.places.some((p) => p.obscured), "shadowed-vault should include obscured hiding alcoves")

  const caldera = await encounterFloor("caldera-spire")
  assert.ok(caldera?.levels?.length, "caldera-spire should include elevated obsidian crag")
  assert.ok(caldera?.hazards?.some((h) => h.kind === "fire"), "caldera-spire should include fire magma hazards")
})

test("desktop runtime game() boots and initializes saves cleanly for every internal rules-lab adventure", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d20-rules-lab-"))
  try {
    const packs: Packs = Object.fromEntries(RULES_LAB_IDS.map((id) => [id, loadPack(id)]))
    for (const id of RULES_LAB_IDS) {
      const store = new LocalStore(join(dir, `${id}.sqlite`), transitionsOf(packs))
      store.acquire()
      const run = game(store, packs, unusedLlm)
      const save = await run({ kind: "start", adventure: id, provider: "claude" })
      assert.ok(save, `${id} should return an active save`)
      assert.equal(save.adventure.settingId, "rules-lab")
      assert.equal(save.adventure.planId, id)
      assert.equal(save.adventure.status, "active")
      assert.ok(save.turns.length === 1)
      assert.ok(save.turns[0].characters.some((c) => c.type === "pc"), `${id} should spawn premade PCs`)
      assert.ok(save.turns[0].characters.some((c) => c.type === "npc"), `${id} should spawn encounter NPCs`)
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("climb-loop encounter markdown patch validation resolves internal rules-lab adventures cleanly", () => {
  const validated = validateEncounterPatchOnSourceTree({
    rootDir: root,
    adventureId: "tactical-sandbox",
    patch: {
      encounterId: "submerged-cistern",
      rationale: "Test internal rules-lab patch validation without writing to disk.",
      appendGmNotes: "- Verify underwater melee Piercing exemption applies cleanly.",
    },
  })
  assert.equal(validated.ok, true, validated.error)
  assert.match(validated.sourcePath ?? "", /^content\/settings\/rules-lab\/adventures\/tactical-sandbox\/encounters\/submerged-cistern\.md$/)
  assert.equal(validated.newFindings.length, 0)
})
