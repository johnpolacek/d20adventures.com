import assert from "node:assert/strict"
import { test } from "node:test"
import type { CastMember } from "./figures/standees"
import { frameShot, resolveCast } from "./spec/resolve"
import type { SetSpec } from "./spec/set"
import type { Sight } from "./spec/sight"
import type { StagingSpec } from "./spec/staging"
import { clearView } from "./spec/view"

function castMember(id: string, x: number, z: number, ry: number, homeRy: number): CastMember {
  return {
    id,
    name: id,
    role: "Hero",
    height: 1.75,
    art: { front: "/stage/heroes/human-a-front.webp" },
    x,
    z,
    ry,
    homeRy,
    walking: false,
    walk: 0,
    stride: 0,
  }
}

test("resolveCast records staging homeRy alongside live ry", () => {
  const set = { marks: { a: { at: [0, 0] as [number, number] }, b: { at: [0, -5] as [number, number] } }, shots: {} } as unknown as SetSpec
  const staging = {
    id: "test",
    set: "test",
    cast: [{ id: "hero", name: "Hero", role: "", height: 1.8, art: { front: "/stage/heroes/human-a-front.webp" }, at: "a", facing: "b" }],
    shots: {},
  } as unknown as StagingSpec
  const [hero] = resolveCast(set, staging)
  assert.equal(hero.homeRy, hero.ry)
  assert.ok(Math.abs(Math.abs(hero.ry) - Math.PI) < 1e-5, "facing -z is PI")
})

test("frameShot relative: facing falls back to homeRy when conversational partners face each other", () => {
  const partyShot = {
    subjects: ["thalbern", "poppen", "lyra"],
    offset: [2.2, 1.65, 1.6] as [number, number, number],
    target: [0, 1.05, 0] as [number, number, number],
    relative: "facing" as const,
    fov: 46,
  }

  // Everyone at staging home facing Garlan (-z, PI).
  const homeCast = [
    castMember("thalbern", 1.01, 16.93, Math.PI, Math.PI),
    castMember("poppen", 0.17, 17.61, Math.PI, Math.PI),
    castMember("lyra", -0.14, 16.57, Math.PI, Math.PI),
  ]
  const baseline = frameShot(partyShot, homeCast)

  // Thalbern and Poppen turn directly toward each other (opposite angles cancel out); Lyra stays facing Garlan.
  const toPoppen = Math.atan2(0.17 - 1.01, 17.61 - 16.93)
  const toThalbern = toPoppen + Math.PI
  const talkingCast = [
    castMember("thalbern", 1.01, 16.93, toPoppen, Math.PI),
    castMember("poppen", 0.17, 17.61, toThalbern, Math.PI),
    castMember("lyra", -0.14, 16.57, Math.PI, Math.PI),
  ]
  const duringTalk = frameShot(partyShot, talkingCast)

  assert.deepEqual(duringTalk.position, baseline.position, "group shot stays anchored to homeRy when 2 of 3 heroes face each other")

  // Two-person party facing each other directly: sum of unit vectors is (0, 0), must still fall back to homeRy.
  const duoShot = { ...partyShot, subjects: ["thalbern", "poppen"] }
  const duoHome = frameShot(duoShot, homeCast.slice(0, 2))
  const duoTalk = frameShot(duoShot, talkingCast.slice(0, 2))
  assert.deepEqual(duoTalk.position, duoHome.position, "2-person party facing each other falls back to homeRy")

  // When all 3 heroes turn together to face east (+x, PI/2), the group shot follows them.
  const allEast = [
    castMember("thalbern", 1.01, 16.93, Math.PI / 2, Math.PI),
    castMember("poppen", 0.17, 17.61, Math.PI / 2, Math.PI),
    castMember("lyra", -0.14, 16.57, Math.PI / 2, Math.PI),
  ]
  const turned = frameShot(partyShot, allEast)
  assert.ok(Math.hypot(turned.position[0] - baseline.position[0], turned.position[2] - baseline.position[2]) > 1, "cohesive party turn still rotates relative: facing shot")
})

test("clearView searches past initial truth probes to escape foliage occlusion", () => {
  // Empty sight grid: bushes and reeds are see-through to sight, so only `truth` (GPU depth) sees them.
  const sight: Sight = { x0: -10, z0: -10, w: 80, d: 80, bits: new Uint32Array(80 * 80) }
  const cast = [castMember("thalbern", 0, 0, 0, 0)]
  const shot = { subject: "thalbern", distance: 1.75, angle: 22, height: 1.0, lookHeight: 1.0, fov: 32 }
  const box = { min: [-20, 0.3, -20], max: [20, 10, 20] }

  // Low brush blocks every camera below y = 2.4 except when elevated above it.
  let calls = 0
  const seenPos = new Set<string>()
  const res = clearView({
    shot,
    cast,
    ids: ["thalbern"],
    sight,
    box,
    aspect: 1.6,
    truth: (lens) => {
      calls++
      const key = lens.position.map((v) => v.toFixed(4)).join(",")
      assert.equal(seenPos.has(key), false, `should not probe identical position twice (${key})`)
      seenPos.add(key)
      return lens.position[1] >= 2.4 ? { hidden: 0, out: 0, cover: 0 } : { hidden: 1, out: 0, cover: 0.25 }
    },
  })
  assert.equal(res.moved, true)
  assert.ok(res.shot.position[1] >= 2.4, `expected camera lifted above brush, got y=${res.shot.position[1]}`)
  assert.ok(res.cost < 2, `expected clear view cost, got ${res.cost}`)
  assert.ok(calls > 6, `expected search past initial 6 probes, got ${calls}`)

  // When the authored view is already clear, `truth` runs only once.
  let clearCalls = 0
  const direct = clearView({
    shot,
    cast,
    ids: ["thalbern"],
    sight,
    box,
    aspect: 1.6,
    truth: () => {
      clearCalls++
      return { hidden: 0, out: 0, cover: 0 }
    },
  })
  assert.equal(direct.moved, false)
  assert.equal(clearCalls, 1)
})
