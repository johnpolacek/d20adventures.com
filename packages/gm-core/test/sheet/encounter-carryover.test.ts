import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { sideOf } from "../../src/sheet/sides"
import type { TurnCharacter } from "../../src/types/adventure"
import { buildLocalWikiTurnCharacters } from "../../src/wiki-adventures/characters"
import type { RuntimeArtifacts, RuntimeEncounter } from "../../src/wiki-adventures/types"

// An NPC who goes on with the party into the next encounter keeps what the last one made of them: a bandit who
// yielded is still no one's foe, and an ogre Lyra holds with Dominate Monster, an hour's spell she still concentrates
// on, still fights for her.

const heroSheet = JSON.parse(readFileSync(new URL("../../../../content/settings/realm-of-myr/adventures/welcome-to-kordavos/characters/branka-stoneveil.json", import.meta.url), "utf8")).sheet

const artifacts = {
  manifest: { level: 1 },
  characterSheets: {
    premadeCharacters: {},
    npcs: {
      bandit: { sheet: { id: "bandit", name: "Bandit", statBlock: "bandit" } },
      ogre: { sheet: { id: "ogre", name: "Ogre", statBlock: "ogre" } },
    },
  },
} as unknown as RuntimeArtifacts
const encounter = { id: "yard", npcRefs: [{ id: "bandit" }, { id: "ogre" }] } as unknown as RuntimeEncounter
const lyra = { id: "lyra", name: "Lyra", type: "pc", userId: "u", sheet: heroSheet, hitPoints: 12, concentration: { spell: "dominate-monster" } } as unknown as TurnCharacter
const bandit = { id: "bandit", name: "Bandit", type: "npc", statBlock: "bandit", hitPoints: 5, yielded: true } as unknown as TurnCharacter
const ogre = { id: "ogre", name: "Ogre", type: "npc", statBlock: "ogre", hitPoints: 40, master: { id: "lyra", side: "party", spell: "dominate-monster" } } as unknown as TurnCharacter

const built = (concentration?: { spell: string }) =>
  buildLocalWikiTurnCharacters({
    artifacts,
    encounter,
    players: [{ userId: "u", characterId: "lyra" }],
    existingPlayerCharacters: [{ ...lyra, concentration } as TurnCharacter],
    existingNpcs: [bandit, ogre],
  })

test("a yielded NPC who comes into the next encounter is still no one's foe", () => {
  const next = built({ spell: "dominate-monster" }).find((c) => c.id === "bandit")
  assert.equal(next?.yielded, true)
  assert.equal(sideOf(next!), "none")
})

test("never yielding is the encounter's own mark, and is not carried into one without it", () => {
  const stubborn = { ...bandit, yielded: undefined, neverYields: true } as unknown as TurnCharacter
  const cast = (npcRefs: RuntimeEncounter["npcRefs"]) =>
    buildLocalWikiTurnCharacters({ artifacts, encounter: { id: "yard", npcRefs } as unknown as RuntimeEncounter, players: [], existingPlayerCharacters: [lyra], existingNpcs: [stubborn] }).find((c) => c.id === "bandit")
  const marked = (c?: TurnCharacter) => c?.type === "npc" && c.neverYields
  assert.equal(marked(cast([{ id: "bandit", neverYields: true }])), true)
  assert.equal(marked(cast([{ id: "bandit" }])), undefined)
})

test("an NPC bound by a spell that goes on comes into the next encounter still bound", () => {
  const next = built({ spell: "dominate-monster" }).find((c) => c.id === "ogre")
  assert.deepEqual(next?.master, { id: "lyra", side: "party", spell: "dominate-monster" })
  assert.equal(sideOf(next!), "party")
})

test("an NPC bound by a spell its caster dropped comes into the next encounter as its own again", () => {
  const next = built(undefined).find((c) => c.id === "ogre")
  assert.equal(next?.master, undefined)
  assert.equal(sideOf(next!), "foe")
})
