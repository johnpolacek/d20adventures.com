import assert from "node:assert/strict"
import { test } from "node:test"
import { spotlightActor } from "../../src/sheet/encounter-mode"
import { type ActorLike, findCurrentActor, takesTurn } from "../../src/utils/turn-actors"

type Actor = ActorLike & { id: string }
const at = (id: string, type: "pc" | "npc", initiative: number, extra: Partial<Actor> = {}): Actor => ({ id, type, initiative, hitPoints: 10, healthPercent: 100, ...extra })

// Spells set `fled` mid-round without closing the slot: Divine Word banishes a fiend, Find Steed cast again sends the
// old steed away, a summon goes as its spell ends (../../src/sheet/masters `freedFrom`). None of them takes a turn.
test("one who fled mid-round with their turn still open takes no turn and is never the current actor", () => {
  const fiend = at("fiend", "npc", 18, { fled: true })
  const goblin = at("goblin", "npc", 12)
  const hero = at("lyra", "pc", 8)
  assert.equal(takesTurn(fiend), false)
  assert.equal(findCurrentActor([fiend, goblin, hero])?.id, "goblin")
  assert.equal(spotlightActor({ mode: "combat", characters: [fiend, goblin, hero] })?.id, "goblin")
  // A fled hero, were one ever to be, is passed over the same way.
  assert.equal(findCurrentActor([at("wren", "pc", 20, { fled: true }), hero])?.id, "lyra")
})
