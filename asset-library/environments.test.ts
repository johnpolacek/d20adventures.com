import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import { test } from "node:test"
import { SETS, STAGINGS } from "@d20/stage/sets"
import { discoverAdventureStage } from "../lib/wiki-adventures/stage-discovery"
import { asPlayed } from "../scripts/stage-played"
import { alternativeFor, comparisonPreview, libraryLook } from "./alternatives"
import { earlierLook } from "./looks-earlier"
import { applySurfaces, builtPlay, playedLook, playedSet } from "./play"

const woods = "realm-of-myr/valkarr-forest-trail"

test("the Silver Serpent comparison keeps both previews out of play and preserves the tavern layout", async () => {
  const key = "realm-of-myr/silver-serpent-tavern"
  const { parseSet, buildSetGeometry } = await import("@d20/stage/spec/build")
  const { createStubLibrary } = await import("@d20/stage/materials/library")
  const base = await SETS[key]()
  const saved = structuredClone(base)
  assert.equal(playedLook(key), null)
  assert.equal(libraryLook(key), "codex-6")
  const look = await comparisonPreview(key, libraryLook(key))
  const original = await comparisonPreview(key, "original")
  assert.ok(look?.silverSerpent && original)
  assert.equal(await comparisonPreview(key, "unknown"), null)
  const preview = parseSet(await playedSet(base, look))
  const before = parseSet(await playedSet(base, original))
  const layout = (set: typeof preview) => {
    const { footprints, anchors } = buildSetGeometry(set, createStubLibrary(set.materials))
    return { footprints, anchors, camera: set.camera, marks: set.marks, shots: set.shots, crowd: set.crowd }
  }
  assert.deepEqual(layout(preview), layout(before))
  assert.deepEqual(before, parseSet(saved))
  assert.equal(preview.rooms[0].spots?.length, 3)
  assert.ok(preview.rooms[0].probe?.reflections)
  for (const spec of Object.values(preview.materials)) {
    if ("map" in spec && spec.map) assert.ok(existsSync(`public${spec.map}`), spec.map)
  }
  assert.deepEqual(base, saved)
})

test("both docks scenes share the same preview without changing the quay, cargo or wrecked docks", async () => {
  const key = "realm-of-myr/kordavos-docks"
  const { parseSet, buildSetGeometry } = await import("@d20/stage/spec/build")
  const { createStubLibrary } = await import("@d20/stage/materials/library")
  const base = await SETS[key]()
  const saved = structuredClone(base)
  const preview = await comparisonPreview(key, libraryLook(key))
  const original = await comparisonPreview(key, "original")
  assert.ok(preview?.kordavosDocks && original)
  assert.equal(playedLook(key), null)
  assert.equal(preview.buildId, "codex-6")
  assert.equal(await comparisonPreview("realm-of-myr/kordavos-docks-wrecked", "codex-6"), null)
  assert.ok(existsSync(`public${preview.kordavosDocks.granite}`))
  const before = parseSet(await playedSet(base, original))
  const after = parseSet(await playedSet(base, preview))
  assert.deepEqual(before, parseSet(saved))
  const layout = (set: typeof before) => {
    const { footprints, anchors } = buildSetGeometry(set, createStubLibrary(set.materials))
    const landmarks = set.objects.filter((part) => part.id)
    return { landmarks, footprints, anchors, camera: set.camera, marks: set.marks, shots: set.shots, paths: set.paths, crowd: set.crowd }
  }
  assert.deepEqual(layout(after), layout(before))
  assert.equal(after.rooms[0].spots?.length, 2)
  assert.ok(after.rooms[0].probe?.reflections)
  for (const spec of Object.values(after.materials)) {
    if ("map" in spec && spec.map) assert.ok(existsSync(`public${spec.map}`), spec.map)
  }
  for (const encounter of ["arrival-at-the-docks", "mystery-cargo"]) {
    const staging = await STAGINGS[`welcome-to-kordavos/${encounter}`]()
    assert.equal((staging as { set: string }).set, key)
  }
  assert.deepEqual(base, saved)
})

test("Valkarr uses the same Astra layout for play, desktop packages and floor plans", async () => {
  const stage = discoverAdventureStage("realm-of-myr", "the-midnight-summons")
  const look = playedLook(woods)
  assert.ok(look?.valkarr)
  assert.equal(look.buildId, "astra-6.3")
  assert.deepEqual(JSON.parse(JSON.stringify(stage.looks[woods])), look)
  for (const path of Object.values(look.valkarr)) {
    assert.ok(path.startsWith("/stage/") && existsSync(`public${path}`), path)
  }
  const base = await SETS[woods]()
  const plan = (await asPlayed(base)) as { objects: { type: string }[] }
  assert.equal(plan.objects.filter((o) => o.type === "mist").length, 5)
  const { set, flags } = await builtPlay(base, {}, look, { tier: "balanced" })
  assert.deepEqual(set.objects, plan.objects)
  assert.equal(set.painted, undefined)
  assert.equal(flags.dof, true)
  assert.equal((await builtPlay(base, {}, look, { tier: "mobile" })).flags.dof, undefined)
})

test("switching Valkarr keeps Fable and its dated views separate from the played look", async () => {
  const other = alternativeFor(woods)
  assert.ok(other)
  const { look } = await other.load()
  assert.equal(other.currentLabel, "Astra 6.3")
  assert.equal(other.label, "Fable 5.2")
  assert.equal(look.buildId, other.id)
  assert.ok(look.trees && !look.valkarr)
  assert.deepEqual(look.shots, playedLook(woods)?.shots)
  const old = earlierLook(woods, "2026-11-28")
  assert.ok(old?.trees && !old.valkarr)
  assert.equal(old.params.isolight, "1.45,0.1")
  assert.equal(playedLook(woods)?.buildId, "astra-6.3")
})

test("the Dragonbone dusk comparison leaves both played inn variants alone", async () => {
  for (const set of ["realm-of-myr/dragonbone-inn", "realm-of-myr/dragonbone-inn-morning"]) {
    const other = alternativeFor(set)
    assert.equal(other?.currentLabel, "Fable 5.2")
    assert.equal(other?.id, "astra")
    assert.ok((await other.load()).dressing)
    assert.equal(playedLook(set)?.valkarr, undefined)
  }
})

test("Astra at the Stones keeps the encounter layout and stays local to the comparison", async () => {
  const id = "realm-of-myr/old-standing-stones"
  const choice = alternativeFor(id)
  assert.ok(choice)
  const { look } = await choice.load()
  assert.equal(look.buildId, choice.id)
  assert.ok(look.standingStones)
  for (const path of Object.values(look.standingStones)) assert.ok(path.startsWith("/stage/") && existsSync(`public${path}`), path)
  assert.ok(look.trees && existsSync(`public${look.trees.files}/trees.json`))
  const base = await SETS[id]()
  const saved = structuredClone(base)
  const alternate = await playedSet(base, look)
  const current = (await asPlayed(base)) as typeof alternate
  assert.deepEqual(alternate.objects, current.objects)
  for (const key of ["marks", "camera", "shots", "seed"] as const) {
    assert.deepEqual(Reflect.get(alternate, key), Reflect.get(current, key))
  }
  assert.equal((await builtPlay(base, {}, look, { tier: "balanced" })).flags.dof, true)
  assert.equal(playedLook(id)?.standingStones, undefined)
  assert.equal(alternativeFor(woods)?.id, "fable")
  assert.deepEqual(base, saved)
})

test("both endings at Thalbern’s home share the original layout and the optional cottage", async () => {
  const id = "realm-of-myr/thalberns-forest-home"
  const choice = alternativeFor(id)
  assert.ok(choice)
  const { look } = await choice.load()
  assert.equal(look.buildId, choice.id)
  assert.ok(look.forestHome)
  for (const path of Object.values(look.forestHome)) assert.ok(path.startsWith("/stage/") && existsSync(`public${path}`), path)
  const base = await SETS[id]()
  const saved = structuredClone(base)
  const alternate = await playedSet(base, look)
  const current = (await asPlayed(base)) as typeof alternate
  assert.deepEqual(alternate.objects, current.objects)
  for (const key of ["marks", "camera", "shots", "seed"]) assert.deepEqual(Reflect.get(alternate, key), Reflect.get(current, key))
  for (const ending of ["back-home", "preparing-for-the-city"]) {
    const staging = await STAGINGS[`the-midnight-summons/${ending}`]()
    const play = await builtPlay(base, staging, look, { tier: "balanced" })
    assert.deepEqual(play.cards, [])
    assert.deepEqual(
      play.staging.cast?.map((c) => c.id),
      ["thalbern"]
    )
    assert.ok(play.staging.cast?.[0].figure)
  }
  assert.equal(playedLook(id)?.forestHome, undefined)
  assert.equal(playedLook("realm-of-myr/old-standing-stones")?.forestHome, undefined)
  assert.deepEqual(base, saved)
})

test("the library opens a place on its newest build and keeps old links", () => {
  const inn = "realm-of-myr/dragonbone-inn"
  const library = "realm-of-myr/old-grand-library"
  assert.equal(libraryLook(inn), "astra")
  assert.equal(libraryLook(inn, "codex"), "astra")
  assert.equal(libraryLook(inn, "current"), "current")
  assert.equal(libraryLook("realm-of-myr/old-standing-stones"), "astra-6.3")
  assert.equal(libraryLook("realm-of-myr/thalberns-forest-home"), "astra-6.3")
  assert.equal(libraryLook(woods, "moonveil"), "current")
  assert.equal(libraryLook(library, "codex-6.1"), "current")
  assert.equal(libraryLook(library, "codex-6"), "codex-6")
  // Already on their newest, or with no other build.
  for (const set of [woods, library, `${inn}-morning`, "realm-of-myr/valkarr"]) assert.equal(libraryLook(set), "current")
})

test("the Old Grand Library plays the three-storey hall in play, desktop packages and floor plans", async () => {
  const key = "realm-of-myr/old-grand-library"
  const { parseSet } = await import("@d20/stage/spec/build")
  const stage = discoverAdventureStage("realm-of-myr", "welcome-to-kordavos")
  const look = playedLook(key)
  assert.ok(look?.grandHall)
  assert.equal(look.buildId, "codex-6.1")
  assert.deepEqual(JSON.parse(JSON.stringify(stage.looks[key])), look)
  const base = await SETS[key]()
  const saved = structuredClone(base)
  const plan = (await asPlayed(base)) as { objects: { type: string }[] }
  const played = await playedSet(base, look)
  assert.deepEqual(played.objects, plan.objects)
  const { set } = await builtPlay(base, {}, look, { tier: "balanced" })
  assert.equal(set.objects.length, plan.objects.length)
  assert.equal(set.painted, undefined)
  const after = parseSet(set)
  assert.deepEqual(after.rooms[0].box, [-15, -0.5, -12, 15, 28, 38])
  assert.equal(after.objects.filter((o) => o.type === "stairs").length, 4)
  for (const encounter of ["the-old-grand-library", "the-dust-settles"]) {
    const staging = await STAGINGS[`welcome-to-kordavos/${encounter}`]()
    const spec = staging as { set: string; cast: unknown[] }
    assert.equal(spec.set, key)
    assert.equal(spec.cast.length, 8)
  }
  assert.deepEqual(base, saved)
})

test("switching the Old Grand Library keeps Codex 6 for comparison and shares story marks, props and archives", async () => {
  const key = "realm-of-myr/old-grand-library"
  const { parseSet, buildSetGeometry } = await import("@d20/stage/spec/build")
  const { createStubLibrary } = await import("@d20/stage/materials/library")
  const other = alternativeFor(key)
  assert.ok(other)
  assert.equal(other.currentLabel, "Codex 6.1")
  assert.equal(other.label, "Codex 6")
  assert.equal(other.id, "codex-6")
  assert.equal(other.previousId, "codex-6.1")
  const { look: earlier } = await other.load()
  assert.equal(earlier.buildId, "codex-6")
  assert.ok(earlier.libraryFittings && !earlier.grandHall)
  const current = playedLook(key)!
  const base = await SETS[key]()
  const saved = structuredClone(base)

  const beforeSet = await playedSet(base, earlier)
  const source = base as typeof beforeSet
  assert.deepEqual(beforeSet.objects.map((o) => [o.type, o.id, o.at]), source.objects.map((o) => [o.type, o.id, o.at]))
  assert.equal(beforeSet.objects.filter((o) => o.type === "armchair" && "upholstered" in o).length, 4)
  assert.ok(beforeSet.objects.filter((o) => o.type === "bookcase").every((o) => "bindings" in o))
  function layout(raw: unknown) {
    const set = parseSet(raw)
    const { footprints, anchors } = buildSetGeometry(set, createStubLibrary(set.materials))
    return { footprints, anchors, marks: set.marks, shots: set.shots }
  }
  assert.deepEqual(layout(beforeSet), layout(base))

  const before = parseSet(beforeSet)
  const after = parseSet(await playedSet(base, current))
  assert.deepEqual(before.rooms[0].box, [-7, -0.5, -12, 7, 18, 10])
  assert.deepEqual(after.rooms[0].box, [-15, -0.5, -12, 15, 28, 38])
  assert.deepEqual(after.rooms[1], before.rooms[1])
  assert.deepEqual(after.marks, before.marks)
  assert.deepEqual(Object.keys(after.shots), Object.keys(before.shots))
  assert.deepEqual(after.shots.archives, before.shots.archives)
  assert.deepEqual(after.shots.cabinet, before.shots.cabinet)
  const fixtures = (set: typeof before) =>
    set.objects.filter((o) => o.type === "globe" || o.type === "candleStand" || o.id).map(({ manuscript, ...o }) => o)
  assert.deepEqual(fixtures(after), fixtures(before))
  assert.deepEqual(base, saved)
})

test("a decal cannot replace an existing set material", () => {
  const set = { objects: [], materials: { soot: { type: "plain" } } }
  assert.throws(() => applySurfaces(set, { params: {}, shots: {}, surfaces: { soot: { type: "decal" } } }), /would replace/)
  assert.equal(set.materials.soot.type, "plain")
})

test("the material pass preserves the Dec 14 layout, lights, cast and cameras", async () => {
  for (const id of ["dragonbone-inn", "marquis-road", "old-standing-stones", "kordavos-riverfront"]) {
    const key = `realm-of-myr/${id}`
    const look = playedLook(key)!
    const { surfaces, decals, ...before } = look
    assert.ok(surfaces)
    assert.deepEqual(earlierLook(key, "2026-12-14"), before)
    const base = await SETS[key]()
    const was = await playedSet(base, before)
    const now = await playedSet(base, look)
    assert.deepEqual(now.objects.filter((o) => o.type !== "decal"), was.objects)
    assert.equal(now.objects.length - was.objects.length, decals?.length ?? 0)
    for (const [slot, finish] of Object.entries(surfaces)) {
      for (const [prop, value] of Object.entries(finish)) {
        assert.equal(Reflect.get(now.materials![slot], prop), value)
        if (prop.endsWith("Map")) assert.ok(existsSync(`public${value}`))
      }
    }
  }
})
