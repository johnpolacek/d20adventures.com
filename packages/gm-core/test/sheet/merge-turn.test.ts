import assert from "node:assert/strict"
import { test } from "node:test"
import { startFocus } from "../../src/sheet/focus"
import { diffCharacters, mergeTurnFields } from "../../src/story/merge-turn"

type C = { id: string; hp: number }
const turn = { story: ["a"], characters: [{ id: "branka", hp: 10 }, { id: "milos", hp: 8 }, { id: "dmitri", hp: 12 }] as C[] }

test("two heroes' merges keep each other's beats and characters", () => {
  const afterBranka = { ...turn, ...mergeTurnFields(turn, { appendStory: ["b1"], patchCharacters: [{ id: "branka", character: { id: "branka", hp: 9 } }] }) }
  const afterMilos = { ...afterBranka, ...mergeTurnFields(afterBranka, { appendStory: ["m1"], patchCharacters: [{ id: "milos", character: { id: "milos", hp: 7 } }] }) }
  assert.deepEqual(afterMilos.story, ["a", "b1", "m1"])
  assert.deepEqual(afterMilos.characters.map((c) => c.hp), [9, 7, 12])
  assert.deepEqual(mergeTurnFields(turn, {}), {})
  // A character the beat brought in joins the cast.
  assert.deepEqual(mergeTurnFields(turn, { patchCharacters: [{ id: "wolf", character: { id: "wolf", hp: 5 } }] }).characters?.map((c) => c.id), ["branka", "milos", "dmitri", "wolf"])
})

test("a merge starts combat but never ends it", () => {
  const started = mergeTurnFields({ ...turn, mode: "exploration" as const }, { mode: "combat", patchCharacters: [{ id: "dmitri", character: { id: "dmitri", hp: 12, initiative: 18 } as C }] })
  assert.equal(started.mode, "combat")
  assert.equal(started.characters?.[0].id, "dmitri")
  assert.equal("mode" in mergeTurnFields({ ...turn, mode: "combat" as const }, { mode: "exploration" }), false)
})

test("a merge sets a focus moment keeping who it pulled in, pulls a hero in, and clears it", () => {
  const going = { ...turn, focus: { ...startFocus({ id: "barok", kind: "npc", label: "Barok" }), pulled: ["branka"] } }
  assert.deepEqual(mergeTurnFields(going, { focus: { set: startFocus({ id: "barok", kind: "npc", label: "Barok" }, "milos") } }).focus?.pulled, ["branka", "milos"])
  assert.deepEqual(mergeTurnFields(going, { focus: { pullIn: "milos" } }).focus?.pulled, ["branka", "milos"])
  assert.equal("focus" in mergeTurnFields(going, { focus: { pullIn: "branka" } }), false)
  assert.equal("focus" in mergeTurnFields(turn, { focus: { pullIn: "milos" } }), false)
  const cleared = mergeTurnFields(going, { focus: { set: null } })
  assert.equal("focus" in cleared && cleared.focus, undefined)
})

test("diffCharacters names only the characters that changed, with each as it was", () => {
  const after = [{ id: "branka", hp: 10 }, { id: "milos", hp: 5 }, { id: "dmitri", hp: 12 }, { id: "wolf", hp: 5 }]
  assert.deepEqual(diffCharacters(turn.characters, after), [
    { id: "milos", character: { id: "milos", hp: 5 }, was: { id: "milos", hp: 8 } },
    { id: "wolf", character: { id: "wolf", hp: 5 } },
  ])
})

test("a slow beat writes only what it changed, over what a player did meanwhile", () => {
  type Hero = { id: string; hp: number; rollRequired?: object; orders?: string; sheet?: { copper: number; armor?: string; pack?: string[] } }
  const read: Hero[] = [
    { id: "branka", hp: 10, rollRequired: { dc: 12 }, sheet: { copper: 900, armor: "chain-mail" } },
    { id: "milos", hp: 8 },
  ]
  // The bandit's blow, worked out from the turn as read: it wounds Branka, rusts her armor and spends her roll.
  const blow = diffCharacters(read, [{ id: "branka", hp: 4, sheet: { copper: 900 } }, { id: "milos", hp: 3 }])
  // Meanwhile her coins went to the Party Pack, she left standing orders, and Milos left the table.
  const now: Hero[] = [{ id: "branka", hp: 10, rollRequired: { dc: 12 }, orders: "never", sheet: { copper: 0, armor: "chain-mail", pack: ["rope"] } }]
  const merged = mergeTurnFields({ story: [], characters: now }, { patchCharacters: blow })
  assert.deepEqual(merged.characters, [{ id: "branka", hp: 4, orders: "never", sheet: { copper: 0, pack: ["rope"] } }])
})

test("a turn already taken is not merged again", () => {
  const bandit = { id: "bandit", hp: 11, isComplete: true }
  const taken = { story: ["The bandit strikes."], characters: [bandit, { id: "branka", hp: 4 }] }
  const again = { actor: "bandit", appendStory: ["The bandit strikes."], patchCharacters: [{ id: "branka", character: { id: "branka", hp: -2 } }], updatedAt: 5 }
  assert.deepEqual(mergeTurnFields(taken, again), {})
  assert.equal(mergeTurnFields({ ...taken, characters: [{ ...bandit, isComplete: false }] }, again).story?.length, 2)
})

test("one freed before their place in the order has their turn after all", () => {
  type Hero = { id: string; type: string; initiative: number; hitPoints: number; hasReplied?: boolean; isComplete?: boolean; conditions?: { id: string; turns?: number }[] }
  // Hold Person on Branka, at 2: Paralyzed as the round began, so she gave up her turn, lying where she fell.
  const lyra: Hero = { id: "lyra", type: "pc", initiative: 18, hitPoints: 6, hasReplied: true, isComplete: true }
  const cultist: Hero = { id: "cultist", type: "npc", initiative: 13, hitPoints: 9, hasReplied: false, isComplete: false }
  const branka: Hero = { id: "branka", type: "pc", initiative: 2, hitPoints: 14, hasReplied: true, isComplete: true, conditions: [{ id: "paralyzed" }, { id: "prone", turns: 2 }] }
  const freed = (before: Hero[], mode: "combat" | "exploration" = "combat") => {
    const after = before.map((c) => (c.id === "branka" ? { ...c, conditions: [{ id: "prone", turns: 2 }] } : c.id === "cultist" ? { ...c, hasReplied: true, isComplete: true } : c))
    return mergeTurnFields({ story: [] as string[], mode, characters: before }, { patchCharacters: diffCharacters(before, after) }).characters?.find((c) => c.id === "branka")
  }
  // The cultist lets the spell go on his own turn, at 13. Hers is still to come, and she stands on it.
  assert.deepEqual([freed([branka, lyra, cultist])?.isComplete, freed([branka, lyra, cultist])?.conditions], [false, [{ id: "prone", turns: 1 }]])
  // At 20 her place had passed before he let go, so she waits for the next round.
  assert.equal(freed([{ ...branka, initiative: 20 }, lyra, cultist])?.isComplete, true)
  // Outside a fight there is no order to have a place in.
  assert.equal(freed([branka, lyra, cultist], "exploration")?.isComplete, true)
})
