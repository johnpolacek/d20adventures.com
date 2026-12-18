import assert from "node:assert/strict"
import { test } from "node:test"
import type { CastMember } from "./figures/standees"
import { frameShot, resolveCast } from "./spec/resolve"
import type { SetSpec } from "./spec/set"
import type { StagingSpec } from "./spec/staging"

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
