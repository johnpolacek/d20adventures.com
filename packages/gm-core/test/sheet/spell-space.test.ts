import assert from "node:assert/strict"
import { test } from "node:test"
import type { Floor, Solid } from "../../src/sheet/space"
import { castInSpace } from "../../src/sheet/spell-space"
import { spellById } from "../../src/sheet/spells"

// Every expected value below was worked out by hand from the spells' SRD 5.2.1 ranges and areas.

const spell = (id: string) => {
  const found = spellById.get(id)
  assert.ok(found, id)
  return found
}
const open: Floor = { solids: [], doors: [] }
const who = (id: string, x: number, y = 0, type = "npc") => ({ id, name: id, type, statBlock: "bandit", position: { x, y } })
const lyra = who("lyra", 0, 0, "pc")

test("a spell reaches no farther than its range, and a touch no farther than 5 feet", () => {
  // Ray of Frost reaches 60 feet: a Bandit at 60 is in range, one at 70 is not.
  assert.deepEqual(castInSpace({ spell: spell("ray-of-frost"), caster: lyra, everyone: [lyra, who("bandit", 60)], named: ["bandit"], floor: open }), {
    targets: ["bandit"],
    cover: {},
    measured: false,
  })
  assert.deepEqual(castInSpace({ spell: spell("ray-of-frost"), caster: lyra, everyone: [lyra, who("bandit", 70)], named: ["bandit"], floor: open }).problem, {
    name: "Out Of Range",
    text: "lyra is 70 feet from bandit, out of Ray of Frost's range of 60 feet. The spell is not cast.",
  })
  // Magic Missile reaches 120 feet: of two named, the one at 130 is left out.
  assert.deepEqual(castInSpace({ spell: spell("magic-missile"), caster: lyra, everyone: [lyra, who("a", 100), who("b", 130)], named: ["a", "b"], floor: open }).targets, ["a"])
  // Cure Wounds is a touch: an ally 5 feet off, not one 10 feet off. The caster may always touch themself.
  const thalbern = (x: number) => who("thalbern", x, 0, "pc")
  assert.deepEqual(castInSpace({ spell: spell("cure-wounds"), caster: lyra, everyone: [lyra, thalbern(5)], named: ["thalbern"], floor: open }).targets, ["thalbern"])
  assert.equal(castInSpace({ spell: spell("cure-wounds"), caster: lyra, everyone: [lyra, thalbern(10)], named: ["thalbern"], floor: open }).problem?.name, "Out Of Reach")
  assert.deepEqual(castInSpace({ spell: spell("cure-wounds"), caster: lyra, everyone: [lyra], named: ["lyra"], floor: open }).targets, ["lyra"])
  // A caster with no position is not measured.
  assert.deepEqual(castInSpace({ spell: spell("ray-of-frost"), caster: { ...lyra, position: undefined }, everyone: [who("bandit", 700)], named: ["bandit"], floor: open }), {
    targets: ["bandit"],
    cover: {},
    measured: false,
  })
})

test("a spell does not pass total cover, and lesser cover is kept for the roll", () => {
  // A crate 4 feet across, 40 feet along the line to a Bandit at 50. Six feet high it hides most of a 6-foot Bandit,
  // whose 5-foot space shows round its side: three-quarters cover. Ten feet across it hides all of him. Four feet high
  // it hides 4 ÷ 6: half cover.
  const crate = (top: number, across = 4): Solid => ({ kind: "rect", x: 40, y: 0, halfWidth: 2, halfDepth: across / 2, turn: 0, top })
  const shot = (top: number, across?: number) =>
    castInSpace({ spell: spell("ray-of-frost"), caster: lyra, everyone: [lyra, who("bandit", 50)], named: ["bandit"], floor: { solids: [crate(top, across)], doors: [] } })
  const breath = (saveAbility: string) => castInSpace({
    spell: { name: "Breath", range: { kind: "feet", distance: 60 }, saveAbility }, caster: lyra,
    everyone: [lyra, who("bandit", 50)], named: ["bandit"], floor: { solids: [crate(4)], doors: [] },
  })
  assert.deepEqual(breath("con").cover, {})
  assert.deepEqual(breath("dex").cover, { bandit: "half" })
  assert.deepEqual(shot(6).cover, { bandit: "three-quarters" })
  assert.equal(shot(6, 10).problem?.name, "Total Cover")
  assert.deepEqual(shot(4), { targets: ["bandit"], cover: { bandit: "half" }, measured: false })
})

test("an area takes whoever stands in it", () => {
  // Burning Hands, a 15-foot cone from the edge of Lyra's 5-foot space, aimed at a Bandit 10 feet off. He is 7.5 feet
  // along it, where it is 3.75 feet to each side: Thalbern, 3 feet beside him, is caught, and Poppen, 6 feet beside
  // him, is not. Nor is the one 20 feet off, 17.5 along, or the one behind her.
  const fan = castInSpace({
    spell: spell("burning-hands"),
    caster: lyra,
    everyone: [lyra, who("bandit", 10), who("thalbern", 10, 3, "pc"), who("poppen", 10, 6, "pc"), who("far", 20), who("behind", -5)],
    named: ["bandit"],
    floor: open,
  })
  assert.deepEqual([fan.targets, fan.measured], [["bandit", "thalbern"], true])
  // With no one named it points at the nearest of the other side.
  assert.deepEqual(castInSpace({ spell: spell("burning-hands"), caster: lyra, everyone: [lyra, who("thalbern", 0, 8, "pc"), who("bandit", 10)], named: [], floor: open }).targets, ["bandit"])
  // Faerie Fire, a 20-foot cube within 60 feet, centred on the one named: 10 feet to each side of them.
  const fire = castInSpace({
    spell: spell("faerie-fire"),
    caster: lyra,
    everyone: [lyra, who("bandit", 30), who("edge", 39, 9), who("out", 41), who("thalbern", 25, -5, "pc")],
    named: ["bandit"],
    floor: open,
  })
  assert.deepEqual(fire.targets, ["bandit", "edge", "thalbern"])
  assert.equal(castInSpace({ spell: spell("faerie-fire"), caster: lyra, everyone: [lyra, who("bandit", 70)], named: ["bandit"], floor: open }).problem?.name, "Out Of Range")
  // Sleep takes the creatures of the caster's choice in a 5-foot sphere: those named who stand in it.
  const sleep = castInSpace({ spell: spell("sleep"), caster: lyra, everyone: [lyra, who("a", 30), who("b", 33), who("c", 34), who("d", 30, 10)], named: ["a", "b", "d"], floor: open })
  assert.deepEqual(sleep.targets, ["a", "b"])
  // A wall between the cone's point of origin and one in it keeps them out of it, when it hides all of their space.
  const wall: Solid = { kind: "rect", x: 6, y: 4, halfWidth: 0.5, halfDepth: 3.5, turn: 0 }
  const walled = castInSpace({
    spell: spell("burning-hands"),
    caster: lyra,
    everyone: [lyra, who("bandit", 10), who("thalbern", 10, 3, "pc")],
    named: ["bandit"],
    floor: { solids: [wall], doors: [] },
  })
  assert.deepEqual(walled.targets, ["bandit"])
})

test("a cone at several named foes turns to catch them all, and spares a friend the straight aim would", () => {
  // Where they stood on the docks. The drake is Large, so its 15-foot cone starts 5 feet out. Straight at Thalbern,
  // Poppen is 7.5 feet along it and 4.3 to the side, where it is 3.75 wide.
  const breath = { name: "Poison Breath", range: { kind: "self" as const, area: { shape: "cone" as const, size: 15 } }, saveAbility: "con" }
  const drake = { id: "forest-drake", name: "Forest Drake", type: "npc", statBlock: "green-dragon-wyrmling", size: "Large", position: { x: 20.48, y: 9.8 } }
  const thalbern = who("thalbern", 24.02, 24.95, "pc")
  const poppen = who("poppen", 19.12, 22.93, "pc")
  const breathe = (named: string[], others = [thalbern, poppen]) => castInSpace({ spell: breath, caster: drake as typeof lyra, everyone: [drake as typeof lyra, ...others], named, floor: open }).targets
  assert.deepEqual(breathe(["thalbern"]), ["thalbern"])
  assert.deepEqual(breathe(["thalbern", "poppen"]), ["thalbern", "poppen"])
  // One too far round stays out of it, and the first one named is still the aim.
  assert.deepEqual(breathe(["thalbern", "poppen"], [thalbern, who("poppen", 10.42, 15.38, "pc")]), ["thalbern"])
  // Lyra turns a quarter of the way to the second Bandit, which catches both. Thalbern beyond him is not in it. Were he
  // between them, any turn would burn him, so she keeps to the first.
  const burn = (friend: ReturnType<typeof who>[]) =>
    castInSpace({ spell: spell("burning-hands"), caster: lyra, everyone: [lyra, who("a", 10), who("b", 10, 5), ...friend], named: ["a", "b"], floor: open }).targets
  assert.deepEqual(burn([]), ["a", "b"])
  assert.deepEqual(burn([who("thalbern", 9, 5.5, "pc")]), ["a", "b"])
  assert.deepEqual(burn([who("thalbern", 8, 3.5, "pc")]), ["a"])
  // Astrid is an NPC who fights beside the heroes, and is spared as Thalbern is.
  const astrid = { ...who("astrid", 8, 3.5), side: "party" as const }
  assert.deepEqual(burn([astrid]), ["a"])
  // With no one named, the flames go toward the nearest foe, and she is not one.
  assert.deepEqual(castInSpace({ spell: spell("burning-hands"), caster: lyra, everyone: [lyra, { ...astrid, position: { x: 0, y: 6 } }, who("a", 10)], named: [], floor: open }).targets, ["a"])
})

test("a Fireball at several named foes goes where it catches the most of them, and spares a friend", () => {
  const cast = (named: string[], others: ReturnType<typeof who>[], floor = open) => castInSpace({ spell: spell("fireball"), caster: lyra, everyone: [lyra, ...others], named, floor })
  const a = who("a", 60)
  const b = who("b", 60, 30)
  // 30 feet apart, a 20-foot radius on either misses the other. Between them it takes both.
  assert.deepEqual(cast(["a"], [a, b]).targets, ["a"])
  const both = cast(["a", "b"], [a, b])
  assert.deepEqual([both.targets, both.aim], [["a", "b"], { x: 60, y: 15 }])
  // Thalbern 20 feet beyond the middle would burn, and 25 feet from the first he would not. It bursts nearer Lyra instead.
  const thalbern = who("thalbern", 80, 15, "pc")
  assert.deepEqual(cast(["a", "b"], [a, b, thalbern]).targets, ["a", "b"])
  // Astrid stands where every spot that takes both takes her too, so it stays on the first.
  const astrid = { ...who("astrid", 60, 21), side: "party" as const }
  assert.deepEqual(cast(["a", "b"], [a, b, astrid]).targets, ["a"])
  // Too far apart for one Fireball: the first one named is the aim.
  assert.deepEqual(cast(["a", "b"], [a, who("b", 60, 45)]).targets, ["a"])
  // Three in a ring no spot between two of them covers, and two of three when the last is out of reach.
  assert.deepEqual(cast(["a", "b", "c"], [a, b, who("c", 86, 15)]).targets, ["a", "b", "c"])
  assert.deepEqual(cast(["a", "c", "b"], [a, b, who("c", 60, -60)]).targets, ["a", "b"])
  // The far one is past the range, and the burst may still reach him from inside it.
  assert.deepEqual(cast(["a", "b"], [who("a", 140), who("b", 165)]).targets, ["a", "b"])
  // Meteor Swarm still puts one on each.
  const swarm = castInSpace({ spell: spell("meteor-swarm"), caster: lyra, everyone: [lyra, a, who("b", 60, 200)], named: ["a", "b"], floor: open })
  assert.deepEqual(swarm.targets, ["a", "b"])
})

test("an area that harms no one may be put where its caster stands, and one that harms may not", () => {
  // Lyra fills the cabin with Fog Cloud, naming no one: its 20-foot Sphere is put on her, and takes the Bandit 15 feet off.
  assert.deepEqual(castInSpace({ spell: spell("fog-cloud"), caster: lyra, everyone: [lyra, who("bandit", 15)], named: [], floor: open }).targets, ["lyra", "bandit"])
  // A Fireball naming no one is not dropped on her.
  assert.equal(castInSpace({ spell: spell("fireball"), caster: lyra, everyone: [lyra, who("bandit", 15)], named: [], floor: open }).problem?.name, "No One In The Way")
})

test("non-spell Aimed actions (Shove, Grapple, stat-block actions) omit 'The spell is not cast.' on range or cover rulings", () => {
  const shoveOut = castInSpace({
    spell: { name: "Shove", range: { kind: "feet", distance: 5 } },
    caster: lyra,
    everyone: [lyra, who("silas", 11)],
    named: ["silas"],
    floor: open,
  })
  assert.deepEqual(shoveOut.problem, {
    name: "Out Of Range",
    text: "lyra is 11 feet from silas, out of Shove's range of 5 feet.",
  })
  const wall: Solid = { kind: "rect", x: 3, y: 0, halfWidth: 0.5, halfDepth: 5, turn: 0 }
  const shoveCover = castInSpace({
    spell: { name: "Shove", range: { kind: "feet", distance: 5 } },
    caster: lyra,
    everyone: [lyra, who("silas", 5)],
    named: ["silas"],
    floor: { solids: [wall], doors: [] },
  })
  assert.deepEqual(shoveCover.problem, {
    name: "Total Cover",
    text: "lyra has no clear line to silas: something solid stands between them.",
  })
})

test("castInSpace passes through an unplaced named target instead of dropping it when the caster stands on the floor", () => {
  const unplacedMimic = { id: "mimic", name: "Reliquary Mimic", type: "npc" as const }
  const cast = castInSpace({
    spell: spell("guiding-bolt"),
    caster: lyra,
    everyone: [lyra, unplacedMimic],
    named: ["mimic"],
    floor: open,
  })
  assert.deepEqual(cast.targets, ["mimic"])
  assert.equal(cast.problem, undefined)
})
