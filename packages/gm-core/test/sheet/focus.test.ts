import assert from "node:assert/strict"
import { test } from "node:test"
import type { ModeCharacter } from "../../src/sheet/encounter-mode"
import { focusNote, focusOn, focusWays, heldWays, isFocusGathering, pullIn, startFocus, stillOut } from "../../src/sheet/focus"

const pc = (id: string, extra: Partial<ModeCharacter> = {}): ModeCharacter => ({ id, name: id, type: "pc", ...extra })
const party = [pc("branka"), pc("milos"), pc("thalbern"), pc("wren", { controlledBy: "ai" }), { id: "garlan", name: "Garlan", type: "npc" } as ModeCharacter]

test("a focus moment pulls each human hero in as they take a beat, and holds every way out until all are in", () => {
  const ways = [{ toEncounterId: "festival" }, { toEncounterId: "gate", focus: true as const }]
  // No focus: only the way out marked `focus` waits, for a gathering.
  assert.deepEqual([...heldWays(ways, undefined, party)], ["gate"])

  let focus = startFocus({ id: "garlan", kind: "npc", label: "Garlan" }, "branka")
  assert.deepEqual(
    stillOut(focus, party).map((c) => c.id),
    ["milos", "thalbern"]
  )
  assert.deepEqual([...heldWays(ways, focus, party)].sort(), ["festival", "gate"])
  assert.match(focusNote(focus, party), /Focus Moment: Garlan\..*In it now: branka\. Still being drawn in: milos, thalbern\./)

  focus = pullIn(pullIn(focus, "milos"), "milos")
  assert.deepEqual(focus.pulled, ["branka", "milos"])
  // A hero who is down is not waited on.
  assert.equal(heldWays(ways, focus, party.map((c) => (c.id === "thalbern" ? { ...c, hitPoints: 0 } : c))).size, 0)
  focus = pullIn(focus, "thalbern")
  assert.equal(heldWays(ways, focus, party).size, 0)
  assert.doesNotMatch(focusNote(focus, party), /Still being drawn in/)
})

test("focusOn names a present NPC, an active hotspot or a way out, and keeps the moment already going", () => {
  const current = { ...startFocus({ id: "garlan", kind: "npc", label: "Garlan" }), pulled: ["branka"] }
  const scene = { current, characters: party, hotspots: [{ id: "gateArch", kind: "exit" as const, label: "Through the Gate" }], ways: [{ id: "festival", label: "The Harvest Festival" }] }
  assert.equal(focusOn("garlan", scene), current)
  assert.deepEqual(focusOn("gateArch", scene), { id: "gateArch", kind: "exit", label: "Through the Gate", pulled: [] })
  assert.deepEqual(focusOn("festival", scene), { id: "festival", kind: "way", label: "The Harvest Festival", pulled: [] })
  assert.equal(focusOn("nowhere", scene), undefined)
  assert.equal(focusOn(undefined, scene), undefined)
})

test("an exit hotspot marked focus marks the way out it leads to", () => {
  const ways = focusWays([{ toEncounterId: "festival" }, { toEncounterId: "docks" }], { hotspots: [{ kind: "exit", to: "festival", focus: true }, { kind: "exit", to: "docks" }] })
  assert.deepEqual(ways, [{ toEncounterId: "festival", focus: true }, { toEncounterId: "docks" }])

  const multi = focusWays([{ toEncounterId: "library" }, { toEncounterId: "tavern" }, { toEncounterId: "docks" }], {
    hotspots: [{ kind: "exit", to: ["library", "tavern"], focus: true }],
  })
  assert.deepEqual(multi, [{ toEncounterId: "library", focus: true }, { toEncounterId: "tavern", focus: true }, { toEncounterId: "docks" }])
})

test("a focus moment gathers until every hero is in, then stays on the turn without gathering", () => {
  assert.equal(isFocusGathering(undefined, party), false)
  let focus = startFocus({ id: "barok", kind: "npc", label: "Barok" }, "branka")
  assert.equal(isFocusGathering(focus, party), true)
  focus = pullIn(pullIn(focus, "milos"), "thalbern")
  assert.equal(isFocusGathering(focus, party), false)
  // Gathered, the focus still unlocks its way out.
  assert.equal(heldWays([{ toEncounterId: "gate", focus: true as const }], focus, party).size, 0)
})

test("a focus moment waits on no hero who cannot take a beat: one away on a spell, or one Incapacitated", () => {
  const ways = [{ toEncounterId: "festival" }]
  const focus = startFocus({ id: "garlan", kind: "npc", label: "Garlan" }, "branka")
  const cast = party.map((c) =>
    c.id === "milos" ? { ...c, spellEffects: [{ spell: "banishment", away: true as const }] } : c.id === "thalbern" ? { ...c, conditions: [{ id: "stunned" }] } : c
  )
  assert.deepEqual(stillOut(focus, cast), [])
  assert.equal(isFocusGathering(focus, cast), false)
  assert.equal(heldWays(ways, focus, cast).size, 0)
  // An NPC away on a spell is not one a focus moment can start on.
  assert.equal(focusOn("garlan", { characters: party.map((c) => (c.id === "garlan" ? { ...c, spellEffects: [{ spell: "maze", away: true as const }] } : c)) }), undefined)
})
