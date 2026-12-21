import assert from "node:assert/strict"
import test from "node:test"
import { compileAdventureSourceTree } from "./compiler"
import { loadLocalWikiAdventureRuntime } from "./local-runtime"
import type { SourceFile } from "./types"

function file(path: string, content: string): SourceFile {
  return { path, content, hash: `h-${path}` }
}

const npcSheet = (id: string, name: string) =>
  JSON.stringify({
    id,
    type: "npc",
    name,
    image: "",
    archetype: "Fighter",
    race: "Human",
    gender: "Female",
    appearance: "Armored ranger.",
    statBlock: "scout",
  })

test("compiler warns when a locally written enum world flag declares an unreachable value", () => {
  const adventureMd = `---
id: test-enum
type: adventure
title: Test Enum
settingId: realm-of-myr
startEncounter: auction
worldFlags:
  auction.outcome:
    type: "enum"
    values: ["rival-won", "party-won", "disrupted"]
---
`
  const encounterMd = `---
id: auction
type: encounter
title: Auction
settingId: realm-of-myr
adventureId: test-enum
mode: "exploration"
settableFlags: ["auction.outcome"]
---
## Intro
Bidding opens.

## GM Notes
Set \`auction.outcome\` to \`rival-won\` if bidding closes or \`disrupted\` if spells break the hall.
`
  const artifacts = compileAdventureSourceTree([file("adventure.md", adventureMd), file("encounters/auction.md", encounterMd)], {
    mode: "publish",
    contentVersion: "1",
  })
  const warnings = artifacts.validationReport.findings.filter((f) => f.code === "agency.unusedEnumFlagValue")
  assert.equal(warnings.length, 1)
  assert.equal(warnings[0]?.severity, "warning")
  assert.match(warnings[0]?.message ?? "", /party-won/)
})

test("compiler warns when retreatOnDefeat blocks a later dead:<npc> variant", () => {
  const adventureMd = `---
id: test-retreat
type: adventure
title: Test Retreat
settingId: realm-of-myr
startEncounter: docks
---
`
  const docksMd = `---
moduleOrder: 1
id: docks
type: encounter
title: Docks
settingId: realm-of-myr
adventureId: test-retreat
mode: "combat"
npcs:
  - id: astrid
    retreatOnDefeat: true
    side: party
---
## Intro
A fight on the docks.

## Transitions
- To [[encounter:aftermath]] after the clash.
`
  const aftermathMd = `---
moduleOrder: 2
id: aftermath
type: encounter
title: Aftermath
settingId: realm-of-myr
adventureId: test-retreat
mode: "exploration"
variants:
  - when: { dead: "astrid" }
    gmNotes: "Astrid fell at the docks."
---
## Intro
Dust settles.
`
  const artifacts = compileAdventureSourceTree(
    [
      file("adventure.md", adventureMd),
      file("encounters/docks.md", docksMd),
      file("encounters/aftermath.md", aftermathMd),
      file("npcs/astrid.json", npcSheet("astrid", "Astrid")),
    ],
    { mode: "publish", contentVersion: "1" }
  )
  const warnings = artifacts.validationReport.findings.filter((f) => f.code === "agency.retreatBlocksDeadVariant")
  assert.equal(warnings.length, 1)
  assert.equal(warnings[0]?.severity, "warning")
  assert.match(warnings[0]?.message ?? "", /astrid/)
})

test("compiler warns when GM notes advertise Avoid Fight with default-foe NPCs but omit mode", () => {
  const adventureMd = `---
id: test-mode
type: adventure
title: Test Mode
settingId: realm-of-myr
startEncounter: hall
---
`
  const hallMd = `---
id: hall
type: encounter
title: Hall
settingId: realm-of-myr
adventureId: test-mode
npcs:
  - id: warden
---
## Intro
Dusty flagstones.

## GM Notes
**Approaches (Talk / Sneak / Fight) & Avoid Fight:** Sneak along the edge (Stealth DC 14) to avoid combat.
`
  const artifacts = compileAdventureSourceTree(
    [file("adventure.md", adventureMd), file("encounters/hall.md", hallMd), file("npcs/warden.json", npcSheet("warden", "Warden"))],
    { mode: "publish", contentVersion: "1" }
  )
  const warnings = artifacts.validationReport.findings.filter((f) => f.code === "agency.avoidFightCombatMode")
  assert.equal(warnings.length, 1)
  assert.equal(warnings[0]?.severity, "warning")
})

test("all four Realm of Myr adventures compile with zero Guided agency warnings", () => {
  for (const adventureId of ["the-midnight-summons", "covert-cargo", "the-road-to-kordavos", "welcome-to-kordavos"]) {
    const runtime = loadLocalWikiAdventureRuntime("realm-of-myr", adventureId, { includeInternal: true })
    const agencyWarnings = runtime.artifacts.validationReport.findings.filter((f) => f.code.startsWith("agency."))
    assert.deepEqual(
      agencyWarnings,
      [],
      `${adventureId} should have zero agency.* warnings, found: ${agencyWarnings.map((w) => `${w.code}:${w.sourceId}:${w.message}`).join("; ")}`
    )
  }
})
