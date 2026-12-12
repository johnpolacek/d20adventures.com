import assert from "node:assert/strict"
import test from "node:test"
import { compileAdventureSourceTree } from "./compiler"
import type { SourceFile } from "./types"

function file(path: string, content: string): SourceFile {
  return { path, content, hash: `h-${path}` }
}

const adventureMd = `---
id: test-adv
type: adventure
title: Test Adventure
settingId: realm-of-myr
startEncounter: start
---
`

const encounterMd = `---
id: start
type: encounter
title: Start
settingId: realm-of-myr
adventureId: test-adv
npcs:
  - npc-garlan
---
# Intro
A lantern burns.
`

const npcSheet = (voice?: string) =>
  JSON.stringify({
    id: "npc-garlan",
    type: "npc",
    name: "Captain Garlan",
    image: "",
    archetype: "Fighter",
    race: "Human",
    gender: "Male",
    appearance: "Stern watch captain.",
    ...(voice !== undefined ? { voice } : {}),
  })

test("compiler copies valid authored frontmatter voice onto compiled NPC sheet", () => {
  const npcMd = `---
id: npc-garlan
type: npc
title: Captain Garlan
settingId: realm-of-myr
adventureId: test-adv
voice: bm_lewis
sheet: npc-garlan.json
---
`
  const artifacts = compileAdventureSourceTree(
    [file("adventure.md", adventureMd), file("encounters/start.md", encounterMd), file("npcs/npc-garlan.md", npcMd), file("npcs/npc-garlan.json", npcSheet())],
    { mode: "publish", contentVersion: "1" }
  )
  assert.equal(artifacts.characterSheets.npcs["npc-garlan"]?.sheet.voice, "bm_lewis")
  assert.equal(
    artifacts.validationReport.findings.some((f) => f.code === "character.voice.invalid"),
    false
  )
})

test("compiler flags unknown Kokoro voice id in frontmatter or character sheet", () => {
  const badNpcMd = `---
id: npc-garlan
type: npc
title: Captain Garlan
settingId: realm-of-myr
adventureId: test-adv
voice: bogus_voice_id
sheet: npc-garlan.json
---
`
  const frontmatterResult = compileAdventureSourceTree(
    [file("adventure.md", adventureMd), file("encounters/start.md", encounterMd), file("npcs/npc-garlan.md", badNpcMd), file("npcs/npc-garlan.json", npcSheet())],
    { mode: "draftPreview", contentVersion: "1" }
  )
  const fmFindings = frontmatterResult.validationReport.findings.filter((f) => f.code === "character.voice.invalid")
  assert.equal(fmFindings.length, 1)
  assert.equal(fmFindings[0]?.severity, "warning")

  const sheetResult = compileAdventureSourceTree(
    [file("adventure.md", adventureMd), file("encounters/start.md", encounterMd), file("npcs/npc-garlan.json", npcSheet("not_a_voice"))],
    { mode: "publish", contentVersion: "1" }
  )
  const sheetFindings = sheetResult.validationReport.findings.filter((f) => f.code === "character.voice.invalid")
  assert.equal(sheetFindings.length, 1)
  assert.equal(sheetFindings[0]?.severity, "error")
})
