import assert from "node:assert/strict"
import { test } from "node:test"
import { type JournalContent, journalOf, loreBook, questJournal } from "../../src/story/journal-book"
import type { RuntimeEncounter } from "../../src/wiki-adventures/types"
import { parseLore } from "../../src/wiki-adventures/lore"

const encounter = (id: string, over: Partial<RuntimeEncounter> = {}): RuntimeEncounter =>
  ({
    id,
    type: "encounter",
    title: id.replace(/-/g, " "),
    npcRefs: [],
    sections: { gmNotes: "SECRET: the bishop leads the Covenant." },
    transitions: [],
    ...over,
  }) as unknown as RuntimeEncounter

const encounters = {
  gate: encounter("gate", { landmarkId: "city/gate", sectionTitle: "Arrival", objective: "Get through the gate.", npcRefs: [{ id: "guard" }], transitions: [{ fromEncounterId: "gate", toEncounterId: "square" } as never] }),
  square: encounter("square", { landmarkId: "city/square", sectionTitle: "Arrival", settableFlags: ["square.outcome"], npcRefs: [{ id: "barok" }], transitions: [{ fromEncounterId: "square", toEncounterId: "crypt" } as never] }),
  crypt: encounter("crypt", { landmarkId: "city/crypt", sectionTitle: "The Covenant", objective: "Find the bishop’s hidden altar.", npcRefs: [{ id: "bishop", behavior: "Secretly leads the Covenant." }] }),
}

const content: JournalContent = {
  artifacts: {
    manifest: {
      title: "The Test",
      startEncounterId: "gate",
      worldFlags: {
        "square.outcome": { type: "enum", values: ["truce", "brawl"], journal: { truce: "You brokered a truce in the square." } },
        "secret.flag": { type: "boolean" },
      },
      factions: [
        { id: "valtor", name: "House Valtor" },
        { id: "watch", name: "City Watch" },
        { id: "blackthorn", name: "House Blackthorn" },
      ],
    } as never,
    encounters,
    graph: { startEncounterId: "gate", encounterTransitions: Object.values(encounters).flatMap((e) => e.transitions), typedLinks: [] },
    entities: { locations: {}, npcProfiles: { bishop: { title: "Bishop Nicolai" } as never } },
    lore: parseLore([{ path: "lore/factions.md", frontmatter: {}, body: "## Great Houses\n\n- **House Valtor:** Proud keepers. Close to the Church.\n" }]),
  },
  cityMap: {
    id: "city",
    name: "Kordavos",
    districts: [{ id: "ward", name: "Gate Ward", polygon: [], elevation: "low" }],
    landmarks: [
      { id: "gate", name: "The Gates of Kordavos", kind: "gate", x: 0, y: 0, district: "ward" },
      { id: "square", name: "Harvest Square", kind: "square", x: 0, y: 0 },
      { id: "crypt", name: "The Hidden Crypt", kind: "crypt", x: 0, y: 0, hidden: true },
    ],
  },
}

const turns = [
  { encounterId: "square", order: 2, characters: [{ id: "barok", name: "Barok Redbeard", type: "npc", race: "Human", archetype: "Sellsword", appearance: "A red-dyed beard." }] },
  { encounterId: "gate", order: 1, characters: [{ id: "hero", name: "Lyra", type: "pc" }, { id: "guard", name: "Garlan", type: "npc" }] },
]

test("quest journal: objective, part, settled facts in order, standings", () => {
  const q = questJournal(content, {
    turns,
    worldState: { flags: { "square.outcome": "truce", "secret.flag": true }, factions: { watch: -20, valtor: 30 }, deadNpcs: { barok: { atEncounterId: "square", round: 2, name: "Barok Redbeard" } } },
    chapters: [{ id: "covert-cargo", title: "Covert Cargo" }],
  })
  assert.equal(q.title, "The Test")
  assert.equal(q.chapter, "Arrival")
  // The square has no objective of its own, so the gate's still stands.
  assert.deepEqual(q.objective, { title: "gate", text: "Get through the gate." })
  assert.deepEqual(
    q.facts.map((f) => f.text),
    ["Came to the Gates of Kordavos.", "Came to Harvest Square.", "Barok Redbeard fell.", "You brokered a truce in the square."]
  )
  // A flag with no authored line stays out, and no raw key reaches the text.
  assert.ok(q.facts.every((f) => !f.text.includes("secret") && !f.text.includes(".outcome")))
  assert.deepEqual(
    q.standings.map((s) => [s.name, s.tier]),
    [["House Valtor", "friendly"], ["City Watch", "wary"], ["House Blackthorn", "neutral"]]
  )
  assert.equal(q.standings[1].disposition, "They watch you closely.")
  assert.deepEqual(q.chapters, [{ id: "covert-cargo", title: "Covert Cargo" }])
})

test("quest journal on the first turn: no facts but the arrival, no part where there is one", () => {
  const q = questJournal({ ...content, artifacts: { ...content.artifacts, encounters: { gate: encounters.gate } } }, { turns: [turns[1]] })
  assert.equal(q.chapter, undefined)
  assert.equal(q.facts.length, 1)
  assert.equal(q.standings.length, 3)
})

test("lore book: setting lore, reached places and people known, the rest locked with nothing in them", () => {
  const lore = loreBook(content, { turns })
  const valtor = lore.find((e) => e.id === "factions:house-valtor")
  assert.ok(valtor && !valtor.locked && valtor.group === "Great Houses" && valtor.summary === undefined)
  const gate = lore.find((e) => e.id === "places:city/gate")
  assert.ok(gate && !gate.locked && gate.title === "The Gates of Kordavos" && gate.summary === "Gate Ward" && gate.group === "Kordavos")
  const barok = lore.find((e) => e.id === "people:barok")
  assert.ok(barok && !barok.locked && barok.summary === "Human Sellsword")
  assert.ok(!lore.some((e) => e.id === "people:hero"))
  const locked = lore.filter((e) => e.locked)
  assert.deepEqual(
    locked.map((e) => [e.category, e.id]),
    [["places", "places:locked:1"], ["people", "people:locked:1"]]
  )
  // Nothing of the crypt, the bishop or any GM note reaches the data, locked or not.
  const all = JSON.stringify(journalOf(content, { turns }))
  for (const secret of ["crypt", "Crypt", "bishop", "Bishop", "SECRET", "Covenant", "secret.flag"]) assert.ok(!all.includes(secret), secret)
})

test("lore parsing: sections, named bullets grouped under their section, bold names", () => {
  const entries = parseLore([
    { path: "x/history.md", frontmatter: {}, body: "## Old Valkara\n\nLong ago the **Oath Stone** was sworn on. More followed.\n\n## Church\n\nIt honors three.\n\n- **Thalor:** A king.\n- **Thyra:** A wayfinder.\n" },
    { path: "x/notes.md", frontmatter: {}, body: "## Ignored\n\nNot a category." },
  ])
  assert.deepEqual(
    entries.map((e) => [e.id, e.group ?? null]),
    [["history:old-valkara", null], ["history:church", null], ["history:thalor", "Church"], ["history:thyra", "Church"]]
  )
  assert.deepEqual(entries[0].body[0], { kind: "paragraph", text: ["Long ago the ", { bold: "Oath Stone" }, " was sworn on. More followed."] })
  // A summary is authored or absent: the first sentence is never lifted to repeat above the text.
  assert.equal(entries[0].summary, undefined)
})
