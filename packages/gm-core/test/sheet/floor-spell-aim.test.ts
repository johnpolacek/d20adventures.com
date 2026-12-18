import assert from "node:assert/strict"
import { test } from "node:test"
import {
  buildSpellAimDestination,
  decodeSpellAimTarget,
  encodeSpellAimTarget,
  type SpellAimCreature,
  spellAimPreview,
} from "../../src/sheet/floor-spell-aim"
import type { Floor, Solid } from "../../src/sheet/space"
import { castInSpace } from "../../src/sheet/spell-space"
import { spellById } from "../../src/sheet/spells"

// Every expected footprint and catch list below is worked out by hand from SRD 5.2.1 rules.

const spell = (id: string) => {
  const found = spellById.get(id)
  assert.ok(found, id)
  return found
}

const open: Floor = { solids: [], doors: [] }
const who = (id: string, x: number, y = 0, type: "pc" | "npc" = "npc", extra: Partial<SpellAimCreature> = {}): SpellAimCreature => ({
  id,
  name: id,
  type,
  ...(type === "npc" ? { statBlock: "bandit" } : {}),
  hitPoints: 15,
  position: { x, y },
  ...extra,
})
const lyra = who("lyra", 0, 0, "pc")

test("spellAimPreview computes Sphere footprint, catches foes and allies, and flags friendly fire", () => {
  const fireball = spell("fireball") // 150 ft range, 20 ft Sphere
  const everyone = [lyra, who("ally", 30, 0, "pc"), who("foeA", 55, 0), who("foeB", 40, 18), who("far", 65, 0)]

  // Centered at (40, 0): radius 20 catches ally (10 ft), foeA (15 ft), foeB (18 ft); misses far (25 ft).
  const hitAll = spellAimPreview(open, lyra, fireball, { x: 40, y: 0 }, everyone)
  assert.equal(hitAll.shape, "sphere")
  assert.equal(hitAll.maxRange, 150)
  assert.equal(hitAll.clampedToRange, false)
  assert.equal(hitAll.blocked, false)
  assert.deepEqual(hitAll.footprint, { kind: "circle", center: { x: 40, y: 0 }, radius: 20 })
  assert.deepEqual(hitAll.foes.map((c) => c.id), ["foeA", "foeB"])
  assert.deepEqual(hitAll.allies.map((c) => c.id), ["ally"])
  assert.equal(hitAll.friendlyFire, true)

  // Shifted east to (56, 0): 26 ft from ally (safe!), catches foeA (1 ft) and far (9 ft), misses foeB (hypot(16,18)=24.1).
  const clean = spellAimPreview(open, lyra, fireball, { x: 56, y: 0 }, everyone)
  assert.deepEqual(clean.foes.map((c) => c.id), ["foeA", "far"])
  assert.equal(clean.allies.length, 0)
  assert.equal(clean.friendlyFire, false)

  // Centered at (15, 0) catches caster Lyra (15 <= 20) -> includesCaster + friendlyFire.
  const selfClip = spellAimPreview(open, lyra, fireball, { x: 15, y: 0 }, everyone)
  assert.equal(selfClip.includesCaster, true)
  assert.equal(selfClip.friendlyFire, true)
})

test("spellAimPreview computes ranged Cube and Self Cube footprints accurately", () => {
  // Faerie Fire: 60 ft range, 20 ft Cube centered at (30, 0) -> x in [20, 40], y in [-10, 10].
  const faerie = spell("faerie-fire")
  const ranged = spellAimPreview(open, lyra, faerie, { x: 30, y: 0 }, [
    lyra,
    who("bandit", 30, 0),
    who("corner", 39, 9),
    who("out", 41, 0),
    who("ally", 25, -5, "pc"),
  ])
  assert.equal(ranged.shape, "cube")
  assert.deepEqual(ranged.footprint, { kind: "rect", center: { x: 30, y: 0 }, halfWidth: 10, halfDepth: 10 })
  assert.deepEqual(ranged.foes.map((c) => c.id), ["bandit", "corner"])
  assert.deepEqual(ranged.allies.map((c) => c.id), ["ally"])
  assert.equal(ranged.friendlyFire, true)

  // Thunderwave: Self, 15 ft Cube extending from caster's 5 ft space edge (2.5 ft) north toward (0, -20).
  const thunder = spell("thunderwave")
  const selfCube = spellAimPreview(open, lyra, thunder, { x: 0, y: -20 }, [
    lyra,
    who("northFoe", 5, -10),
    who("sideOut", 10, -10),
    who("behind", 0, 10),
  ])
  assert.equal(selfCube.selfOrigin, true)
  assert.equal(selfCube.footprint.kind, "polygon")
  assert.equal(selfCube.footprint.points.length, 4)
  assert.deepEqual(selfCube.foes.map((c) => c.id), ["northFoe"])
  assert.equal(selfCube.includesCaster, false)
})

test("spellAimPreview orients Cone and Line from caster edge toward aimPoint", () => {
  // Burning Hands: Self, 15 ft Cone from Lyra's edge (2.5, 0) toward (10, 0).
  const burning = spell("burning-hands")
  const cone = spellAimPreview(open, lyra, burning, { x: 10, y: 0 }, [
    lyra,
    who("bandit", 10, 0),
    who("ally", 10, 3, "pc"),
    who("side", 10, 6),
    who("far", 20, 0),
    who("behind", -5, 0),
  ])
  assert.equal(cone.shape, "cone")
  assert.equal(cone.selfOrigin, true)
  assert.deepEqual(cone.footprint, {
    kind: "polygon",
    points: [
      { x: 2.5, y: 0 },
      { x: 17.5, y: 7.5 },
      { x: 17.5, y: -7.5 },
    ],
  })
  assert.deepEqual(cone.foes.map((c) => c.id), ["bandit"])
  assert.deepEqual(cone.allies.map((c) => c.id), ["ally"])
  assert.equal(cone.friendlyFire, true)

  // Rotating aim away from the ally toward (10, -3): Bandit aside 2.87 <= 3.54 (caught), ally aside 5.75 > 3.11 (safe).
  const angled = spellAimPreview(open, lyra, burning, { x: 10, y: -3 }, [lyra, who("bandit", 10, 0), who("ally", 10, 3, "pc")])
  assert.deepEqual(angled.foes.map((c) => c.id), ["bandit"])
  assert.equal(angled.allies.length, 0)
  assert.equal(angled.friendlyFire, false)

  // Lightning Bolt: Self, 100 ft x 5 ft Line from Lyra's edge (2.5, 0) east toward (50, 0).
  const bolt = spell("lightning-bolt")
  const line = spellAimPreview(open, lyra, bolt, { x: 50, y: 0 }, [
    lyra,
    who("near", 20, 0),
    who("long", 80, 2),
    who("wide", 20, 5),
    who("tooFar", 105, 0),
  ])
  assert.equal(line.shape, "line")
  assert.equal(line.footprint.kind, "polygon")
  assert.deepEqual(line.footprint.points, [
    { x: 2.5, y: 2.5 },
    { x: 102.5, y: 2.5 },
    { x: 102.5, y: -2.5 },
    { x: 2.5, y: -2.5 },
  ])
  assert.deepEqual(line.foes.map((c) => c.id), ["near", "long"])
})

test("spellAimPreview handles Cylinder, max-range clamping, and wall line-of-effect blocks", () => {
  // Moonbeam: 120 ft range, 5 ft Cylinder.
  const moonbeam = spell("moonbeam")
  const cyl = spellAimPreview(open, lyra, moonbeam, { x: 30, y: 0 }, [lyra, who("inBeam", 34, 0), who("outBeam", 37, 0)])
  assert.equal(cyl.shape, "cylinder")
  assert.deepEqual(cyl.footprint, { kind: "circle", center: { x: 30, y: 0 }, radius: 5 })
  assert.deepEqual(cyl.foes.map((c) => c.id), ["inBeam"])

  // Shatter: 60 ft range, 10 ft Sphere. Aiming at (100, 0) clamps origin to (60, 0).
  const shatter = spell("shatter")
  const clamped = spellAimPreview(open, lyra, shatter, { x: 100, y: 0 }, [lyra, who("atEdge", 65, 0), who("tooFar", 95, 0)])
  assert.equal(clamped.clampedToRange, true)
  assert.equal(clamped.maxRange, 60)
  assert.equal(clamped.distance, 60)
  assert.deepEqual(clamped.origin, { x: 60, y: 0 })
  assert.deepEqual(clamped.foes.map((c) => c.id), ["atEdge"])

  // Solid wall along x = 20 blocks line-of-effect to (40, 0).
  const wall: Solid = { kind: "rect", x: 20, y: 0, halfWidth: 0.5, halfDepth: 30, turn: 0 }
  const blocked = spellAimPreview({ solids: [wall], doors: [] }, lyra, shatter, { x: 40, y: 0 }, [lyra, who("behind", 40, 0)])
  assert.equal(blocked.blocked, true)
  assert.ok(blocked.blockedAt && blocked.blockedAt.x > 19 && blocked.blockedAt.x < 20)
  assert.equal(blocked.caught.length, 0)

  // Clear origin at (12, 0), but a solid wall at x = 20 shields a Bandit at (25, 0) from Fireball's 20 ft Sphere!
  const shielded = spellAimPreview({ solids: [wall], doors: [] }, lyra, spell("fireball"), { x: 12, y: 0 }, [
    lyra,
    who("frontFoe", 15, 0),
    who("shieldedFoe", 25, 0),
  ])
  assert.equal(shielded.blocked, false)
  assert.deepEqual(shielded.foes.map((c) => c.id), ["frontFoe"])
})

test("spellAimPreview handles selective/non-harmful spells, Wall spells, and Teleport points", () => {
  // Fog Cloud is non-harmful: catches ally without raising a friendly-fire warning.
  const fog = spellAimPreview(open, lyra, spell("fog-cloud"), { x: 20, y: 0 }, [lyra, who("ally", 25, 0, "pc"), who("foe", 22, 0)])
  assert.equal(fog.allies.length, 1)
  assert.equal(fog.friendlyFire, false)

  // Wall of Fire placed at (30, 0) produces a polygon and cuts foes on the line.
  const wallOfFire = spellAimPreview(open, lyra, spell("wall-of-fire"), { x: 30, y: 0 }, [lyra, who("cutA", 30, 0), who("cutB", 30, 20), who("safe", 40, 0)])
  assert.equal(wallOfFire.shape, "wall")
  assert.equal(wallOfFire.footprint.kind, "polygon")
  assert.deepEqual(wallOfFire.foes.map((c) => c.id), ["cutA", "cutB"])

  // Misty Step clamps teleport destination to 30 ft and checks sight against walls.
  const misty = spellAimPreview(open, lyra, spell("misty-step"), { x: 50, y: 0 }, [lyra])
  assert.equal(misty.clampedToRange, true)
  assert.equal(misty.maxRange, 30)
  assert.deepEqual(misty.origin, { x: 30, y: 0 })
  assert.equal(misty.blocked, false)
})

test("aimed spell targets encode/decode cleanly and resolve exact coordinates in castInSpace", () => {
  const fireball = spell("fireball")
  const everyone = [lyra, who("ally", 30, 0, "pc"), who("foeA", 55, 0), who("foeB", 60, 5)]
  const preview = spellAimPreview(open, lyra, fireball, { x: 56, y: 0 }, everyone)
  const dest = buildSpellAimDestination(preview, [{ id: "pier", label: "the pier", at: { x: 55, y: 0 } }])

  assert.equal(dest.spellId, "fireball")
  assert.equal(dest.target.kind, "place")
  assert.ok(dest.text.includes("Fireball"))
  assert.ok(dest.text.includes("the pier"))

  const decoded = decodeSpellAimTarget(dest.target.id)
  assert.deepEqual(decoded, { spellId: "fireball", at: { x: 56, y: 0 } })

  // Malformed or non-spell targets return undefined.
  assert.equal(decodeSpellAimTarget("at:10,20"), undefined)
  assert.equal(decodeSpellAimTarget("spell:bad"), undefined)
  assert.equal(decodeSpellAimTarget(undefined), undefined)

  const roundTrip = encodeSpellAimTarget("burning-hands", { x: -4.56, y: 12.34 }, "Burning Hands")
  assert.deepEqual(decodeSpellAimTarget(roundTrip.id), { spellId: "burning-hands", at: { x: -4.6, y: 12.3 } })

  // castInSpace resolves Fireball at the exact empty coordinate (56, 0) with no named creature, sparing ally at (30, 0).
  const cast = castInSpace({ spell: fireball, caster: lyra, everyone, named: [], floor: open, aimAt: decoded?.at })
  assert.equal(cast.measured, true)
  assert.deepEqual(cast.aim, { x: 56, y: 0 })
  assert.equal(cast.at, undefined)
  assert.equal(cast.problem, undefined)
  assert.deepEqual(cast.targets, ["foeA", "foeB"])

  // castInSpace places Web at the exact aimed point on the floor.
  const webCast = castInSpace({ spell: spell("web"), caster: lyra, everyone: [lyra, who("foe", 25, 10)], named: [], floor: open, aimAt: { x: 25, y: 10 } })
  assert.deepEqual(webCast.at, { x: 25, y: 10 })
  assert.deepEqual(webCast.targets, ["foe"])

  // castInSpace aims Burning Hands toward an empty point without naming a creature.
  const coneCast = castInSpace({
    spell: spell("burning-hands"),
    caster: lyra,
    everyone: [lyra, who("bandit", 10, 0), who("ally", 10, 3, "pc")],
    named: [],
    floor: open,
    aimAt: { x: 10, y: -3 },
  })
  assert.deepEqual(coneCast.targets, ["bandit"])

  // castInSpace refuses out-of-range and total-cover aimed points.
  const out = castInSpace({ spell: spell("shatter"), caster: lyra, everyone: [lyra], named: [], floor: open, aimAt: { x: 90, y: 0 } })
  assert.equal(out.problem?.name, "Out Of Range")

  const wall: Solid = { kind: "rect", x: 20, y: 0, halfWidth: 0.5, halfDepth: 30, turn: 0 }
  const covered = castInSpace({ spell: spell("shatter"), caster: lyra, everyone: [lyra], named: [], floor: { solids: [wall], doors: [] }, aimAt: { x: 30, y: 0 } })
  assert.equal(covered.problem?.name, "Total Cover")
})
