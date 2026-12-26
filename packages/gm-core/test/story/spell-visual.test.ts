import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { spells } from "@d20/srd/spells"
import type { GmPorts } from "../../src/ports"
import { createRollRequirementService } from "../../src/services/roll-requirement-service"
import { castSpell, spellById } from "../../src/sheet/spells"
import { EFFECT_KINDS, ELEMENTS, storyBeatSchema } from "../../src/story/beats"
import { spellVisualEffect } from "../../src/story/spell-visual"
import { castBeats, reactionBeat, withoutCastEffect } from "../../src/story/turn"

test("Lyra's utility casts preserve the named mark independently of creature targets", async () => {
  const { sheet } = JSON.parse(readFileSync(new URL("../../../../content/settings/realm-of-myr/adventures/covert-cargo/characters/1749159962941.json", import.meta.url), "utf8"))
  const lyra = { id: "lyra", name: "Lyra", type: "pc", sheet, hitPoints: 6 }
  const named = createRollRequirementService({
    llm: { generateObject: async () => ({ object: { check: "cast", spell: "detect-magic", spellPlace: "crate" } }) },
  } as unknown as GmPorts).readAction
  const focused = await named("Detect Magic", lyra as never, { present: [lyra], hotspots: [{ id: "crate", kind: "prop", prompt: "Look", label: "Crate" }] })
  assert.equal(focused.cast?.cast.place, "crate")
  for (const id of ["detect-magic", "identify"]) {
    const spell = spellById.get(id)!
    const read = createRollRequirementService({
      llm: { generateObject: async () => ({ object: { check: "cast", spell: id, ...(id === "identify" ? { ritual: true, components: [0] } : {}) } }) },
    } as unknown as GmPorts).readAction
    const result = await read(spell.name, lyra as never, { present: [lyra], target: { kind: id === "identify" ? "prop" : "place", id: "crate", label: "Crate" } })
    assert.equal(result.cast?.cast.place, "crate")
    const targets = result.cast!.cast.targets
    assert.ok(!targets.includes("crate"))
    const cast = castSpell({ characters: [lyra], casterId: lyra.id, spell, targets, d20: () => 10, roll: () => 1 })
    const [beat] = castBeats({ step: "roll", character: lyra.id }, lyra, spell, cast, { lyra: lyra.name }, "casts", result.cast?.cast.place)
    assert.equal(beat.kind, "feature")
    assert.equal(beat.spell, id)
    assert.equal(beat.place, "crate")
    assert.deepEqual(storyBeatSchema.parse(beat), beat)
    const free = await read(spell.name, lyra as never, { present: [lyra] })
    assert.ok(free.cast)
    assert.equal(free.cast.cast.place, undefined)
    const fight = await read(spell.name, lyra as never, { present: [lyra], encounterMode: "combat" })
    if (id === "identify") assert.equal(fight.ruling?.name, "Too Long For A Fight")
    else assert.equal(fight.cast?.cast.spell, id)
  }
})

test("utility spells have deterministic visuals and an unrecognized feature has none", () => {
  for (const [id, kind, element] of [
    ["detect-magic", "sense", "arcane"],
    ["identify", "inspect", "arcane"],
    ["cure-wounds", "sparkles", "radiant"],
    ["healing-word", "sparkles", "radiant"],
    ["mage-armor", "aura", "arcane"],
    ["bless", "aura", "radiant"],
    ["shield", "aura", "arcane"],
    ["light", "aura", "radiant"],
    ["fog-cloud", "mist", "frost"],
    ["charm-person", "sparkles", "arcane"],
    ["cone-of-cold", "burst", "frost"],
    ["detect-poison-and-disease", "sense", "arcane"],
  ])
    assert.deepEqual(spellVisualEffect(id), { kind, element }, id)
  assert.equal(spellVisualEffect("second-wind"), undefined)
  assert.equal(spellVisualEffect(), undefined)
  const reaction = reactionBeat({ step: "npc" }, { id: "shield", by: "lyra", name: "Shield", text: "Lyra casts Shield." })
  assert.equal(reaction.kind, "feature")
  assert.equal(reaction.spell, "shield")
})

test("the cast owns the visual even when the reply arrives first, preserving other actions", () => {
  const action = { kind: "action", by: { step: "reply" }, text: "A cast.", actor: "lyra", object: { kind: "book" } } as const
  const other = { ...action, actor: "other", effect: { kind: "arrow" } } as const
  assert.deepEqual(withoutCastEffect([{ ...action, effect: { kind: "aura" } }, other], "lyra"), [action, other])
})

test("every SRD spell resolves to a known visual and element", () => {
  for (const { id } of spells) {
    const effect = spellVisualEffect(id)
    assert.ok(effect && EFFECT_KINDS.includes(effect.kind), id)
    assert.ok(!effect.element || ELEMENTS.includes(effect.element), id)
  }
})

test("the story preserves an empty aiming point, separate from everyone caught in the blast", () => {
  const [beat] = castBeats({ step: "roll" }, { id: "lyra", name: "Lyra" }, spellById.get("fireball")!, {
    characters: [], targets: ["one", "two"], harm: [], conditions: [], facts: [], saves: [],
  }, {}, "casts", undefined, { aim: { x: 56, y: 2 } })
  assert.equal(beat.kind, "feature")
  assert.deepEqual(beat.point, { x: 56, y: 2 })
  assert.deepEqual(beat.targets, ["one", "two"])
  assert.deepEqual(storyBeatSchema.parse(beat), beat)
})

test("a caster their own Entangle spares is not named among those it is cast on", () => {
  const save = (target: string) => ({ target, ability: "str", natural: 9, dice: [9], mode: "normal", bonus: 2, total: 11, dc: 13, success: false }) as never
  const names = { wrenna: "Wrenna", garrick: "Garrick", milos: "Milos" }
  const beats = castBeats({ step: "roll", character: "wrenna" }, { id: "wrenna", name: "Wrenna" }, spellById.get("entangle")!, {
    characters: [], targets: ["wrenna", "garrick", "milos"], harm: [], conditions: [], facts: [], saves: [save("garrick"), save("milos")],
  }, names)
  assert.equal(beats[0].text, "Wrenna casts Entangle on Garrick and Milos.")
  // One caught in their own blast saves with the rest, and is named.
  const caught = castBeats({ step: "roll", character: "wrenna" }, { id: "wrenna", name: "Wrenna" }, spellById.get("fireball")!, {
    characters: [], targets: ["wrenna", "garrick"], harm: [], conditions: [], facts: [], saves: [save("wrenna"), save("garrick")],
  }, names)
  assert.equal(caught[0].text, "Wrenna casts Fireball on Wrenna and Garrick.")
})
