import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import {
  activeEncounterIds,
  heroEncounterId,
  initGroupedSplitParty,
  isPartySplit,
  recordSubGroupUpdate,
  regroupParty,
  splitHeroesToEncounter,
} from "@d20/gm-core/story/split-party"
import { game, type Packs, transitionsOf } from "./game"
import { gameJournal } from "./journal"
import { LocalStore } from "./store"

const packs: Packs = JSON.parse(readFileSync(new URL("../src-tauri/resources/packs.json", import.meta.url), "utf8"))
const unused = async (): Promise<never> => {
  throw new Error("Unexpected model request")
}

test("desktop LocalStore persists multi-encounter splitParty state across reload and preserves currentEncounterId compatibility", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d20-split-party-"))
  const dbPath = join(dir, "save.sqlite")
  const transitions = transitionsOf(packs)
  try {
    const store = new LocalStore(dbPath, transitions)
    const started = (await game(store, packs, { generateText: unused, generateObject: unused })({
      kind: "start",
      provider: "claude",
      adventure: "welcome-to-kordavos",
    })) as { adventure: { _id: string; currentEncounterId: string } }
    assert.ok(started?.adventure)
    const advId = started.adventure._id
    const startEnc = started.adventure.currentEncounterId

    // 1. Patch splitParty with heroes in two different encounters simultaneously
    const grouped = initGroupedSplitParty(startEnc, ["lyra", "poppen"])
    const split1 = splitHeroesToEncounter({
      state: grouped,
      fromEncounterId: startEnc,
      toEncounterId: "the-wine-cellar",
      movingHeroIds: ["poppen"],
      allHeroIds: ["lyra", "poppen"],
    })
    assert.equal(split1.ok, true)
    const updated = recordSubGroupUpdate({
      state: split1.state,
      encounterId: "the-wine-cellar",
      discoveredFlags: ["cellar.secret"],
      seenNpcIds: ["clive-stonebrook"],
    })
    await store.patchAdventure({ adventureId: advId, patch: { splitParty: updated } })

    // 2. Reopen SQLite from disk and verify full splitParty round-trip + currentEncounterId intact
    const reloaded = new LocalStore(dbPath, transitions)
    const adv = await reloaded.getAdventure({ adventureId: advId })
    assert.ok(adv?.splitParty)
    assert.equal(isPartySplit(adv.splitParty), true)
    assert.deepEqual(activeEncounterIds(adv.splitParty).sort(), [startEnc, "the-wine-cellar"].sort())
    assert.equal(heroEncounterId(adv.splitParty, "poppen", startEnc), "the-wine-cellar")
    assert.equal(heroEncounterId(adv.splitParty, "lyra", startEnc), startEnc)
    assert.deepEqual(adv.splitParty.heroDiscoveredFlags?.poppen, ["cellar.secret"])
    assert.equal(adv.splitParty.heroDiscoveredFlags?.lyra, undefined)

    // 2b. Desktop gameJournal scopes per viewerHeroId when splitParty is active
    const poppenJournal = gameJournal({ adventure: adv, turns: reloaded.state!.turns }, packs, "poppen")
    const lyraJournal = gameJournal({ adventure: adv, turns: reloaded.state!.turns }, packs, "lyra")
    assert.ok(poppenJournal && lyraJournal)
    assert.notEqual(poppenJournal.quests.objective?.title, lyraJournal.quests.objective?.title)

    // 3. Regroup and verify persistence
    const reunited = regroupParty({ state: adv.splitParty, targetEncounterId: "the-speech" })
    await reloaded.patchAdventure({ adventureId: advId, patch: { splitParty: reunited.state, currentEncounterId: "the-speech" } })
    const finalStore = new LocalStore(dbPath, transitions)
    const finalAdv = await finalStore.getAdventure({ adventureId: advId })
    assert.equal(isPartySplit(finalAdv?.splitParty), false)
    assert.deepEqual(finalAdv?.splitParty?.heroDiscoveredFlags?.lyra, ["cellar.secret"])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
