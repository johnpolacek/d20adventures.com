import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import { test } from "node:test"
import { FIGURES, SETS, STAGINGS } from "@d20/stage/sets"
import type { StagingSpecInput } from "@d20/stage/spec/staging"
import { discoverAdventureStage } from "../lib/wiki-adventures/stage-discovery"
import { extractSetHazards } from "../scripts/stage-hazards"
import { asPlayed } from "../scripts/stage-played"
import { alternativeFor, alternativesFor, comparisonPreview, libraryLook } from "./alternatives"
import { containsTree } from "./trees"
import { earlierLook } from "./looks-earlier"
import { applySurfaces, builtPlay, playedLook, playedSet } from "./play"

// A place's crowd without the name of its flat pictures: the played look and the earlier ones draw the same people
// with different pictures (crowds.ts).
const people = <T extends { library: string }>(set: { crowd?: T }) => set.crowd && { ...set.crowd, library: undefined }

const woods = "realm-of-myr/valkarr-forest-trail"

// Who a scene draws as a flat card: everyone in it that the adventure has no figure for yet.
async function flatIn(staging: StagingSpecInput) {
  const figures = await FIGURES["welcome-to-kordavos"]()
  return staging.cast.filter(c => !c.figure && !(c.id in figures)).map(c => c.id)
}

async function comparedBuilds(key: string, adventure: string, currentId: string, originalId: string) {
  const look = playedLook(key)
  assert.ok(look)
  assert.equal(look.buildId, currentId)
  assert.equal(libraryLook(key), "current")
  assert.equal(libraryLook(key, currentId), "current")
  assert.equal(await comparisonPreview(key, currentId), null)
  const choice = alternativeFor(key)
  assert.equal(choice?.id, originalId)
  const { look: original } = await choice.load()
  assert.equal(original.buildId, originalId)
  const stage = discoverAdventureStage("realm-of-myr", adventure)
  assert.deepEqual(stage.looks[key], look)
  return { look, original }
}

async function preservedBuilds(key: string, adventure: string, keptId: string, olderId = "original") {
  const { original: look } = await comparedBuilds(key, adventure, "opus-5.6", keptId)
  const older = alternativesFor(key).find((c) => c.id === olderId)
  assert.ok(older, `${key} keeps ${olderId}`)
  const { look: original } = await older.load()
  assert.equal(original.buildId, olderId)
  return { look, original }
}

test("the played Silver Serpent preserves the original tavern layout", async () => {
  const key = "realm-of-myr/silver-serpent-tavern"
  const { parseSet, buildSetGeometry } = await import("@d20/stage/spec/build")
  const { createStubLibrary } = await import("@d20/stage/materials/library")
  const base = await SETS[key]()
  const saved = structuredClone(base)
  const { look, original } = await preservedBuilds(key, "welcome-to-kordavos", "codex-6", "original")
  assert.ok(look.silverSerpent)
  assert.equal(await comparisonPreview(key, "unknown"), null)
  const played = parseSet(await playedSet(base, look))
  const before = parseSet(await playedSet(base, original))
  const layout = (set: typeof played) => {
    const { footprints, anchors } = buildSetGeometry(set, createStubLibrary(set.materials))
    return { footprints, anchors, camera: set.camera, marks: set.marks, shots: set.shots, crowd: people(set) }
  }
  assert.deepEqual(layout(played), layout(before))
  assert.deepEqual(before, parseSet(saved))
  assert.equal(played.rooms[0].spots?.length, 3)
  assert.ok(played.rooms[0].probe?.reflections)
  for (const spec of Object.values(played.materials)) {
    if ("map" in spec && spec.map) assert.ok(existsSync(`public${spec.map}`), spec.map)
  }
  assert.deepEqual(base, saved)
})

test("Kordavos waterfront and alley scenes preserve the route, cast, weather and original look", async () => {
  const { parseSet, buildSetGeometry } = await import("@d20/stage/spec/build")
  const { createStubLibrary } = await import("@d20/stage/materials/library")
  const layout = (set: ReturnType<typeof parseSet>) => {
    const { footprints, anchors } = buildSetGeometry(set, createStubLibrary(set.materials))
    return { footprints, anchors, marks: set.marks, shots: set.shots, camera: set.camera, paths: set.paths, crowd: people(set) }
  }
  for (const [place, scene, opening, fog, ambience] of [
    ["silverhand-hideout", "face-to-face-with-silverhand", "room", 0.024, ["hearth", "drip"]],
    ["kordavos-ambush-lanes", "the-ambush", "lanes", 0.03, ["night", "wind"]],
    ["kordavos-night-lanes", "shadowing-silverhand", "lanes", 0.03, ["night", "wind"]],
    ["kordavos-waterfront", "the-hideout", "waterfront", 0.05, ["river", "night"]],
  ] as const) {
    const key = `realm-of-myr/${place}`
    const { look, original } = await preservedBuilds(key, "welcome-to-kordavos", "codex-6", "original")
    const base = await SETS[key]()
    const saved = structuredClone(base)
    const staging = await STAGINGS[`welcome-to-kordavos/${scene}`]() as StagingSpecInput
    assert.equal(staging.set, key)
    assert.equal(look.open, opening)
    assert.deepEqual(look.shots, original.shots)
    const built = await builtPlay(base, staging, look, { tier: "balanced" })
    const set = parseSet(built.set)
    const before = parseSet(await playedSet(base, original))
    assert.deepEqual(before, parseSet(saved))
    assert.deepEqual(layout(set), layout(before))
    assert.equal(set.atmosphere.fog.density, fog)
    assert.deepEqual(set.ambience, ambience)
    if (place === "silverhand-hideout") {
      assert.equal(before.rooms.length, 0)
      const [room] = set.rooms
      assert.equal(room.spots?.length, 3)
      assert.ok(room.probe?.reflections)
      assert.ok(room.lights.length + (room.spots?.length ?? 0) + 1 <= 10)
      const furniture = (s: typeof set) => s.objects
        .filter(p => ["chair", "table", "crate", "lantern"].includes(p.type))
        .map(({ type, at, yaw }) => ({ type, at, yaw }))
      assert.deepEqual(furniture(set), furniture(before))
      assert.ok(set.objects.some(p => p.type === "beam" && p.material === "leatherRed"))
      assert.ok(set.objects.some(p => p.type === "lathe" && p.material === "whiskey"))
      assert.deepEqual(set.objects.find(p => p.material === "cork")?.at, before.objects.find(p => p.material === "cork")?.at)
    }
    if (place === "kordavos-waterfront") {
      assert.equal(before.materials.rustIron.type, "metal")
      assert.equal(set.materials.rustIron.type, "image")
      const positions = (type: string, material?: string) => set.objects
        .filter(p => p.type === type && (!material || p.material === material))
        .map(p => p.at?.[2]).sort()
      assert.deepEqual(positions("boards"), positions("box", "windowDark"))
      const lantern = set.objects.find(p => p.type === "wallLantern" && p.materials?.glow === "lampRed")
      assert.ok(lantern?.at)
      assert.ok(set.atmosphere.lights.some(light => light.at[2] === lantern.at?.[2] && light.color === "#ff301c"))
    }
    const cast = (s: StagingSpecInput) => s.cast.map(({ id, at, y, facing }) => ({ id, at, y, facing }))
    const played = built.staging as StagingSpecInput
    assert.equal(played.shot, opening)
    assert.deepEqual(played.shots, staging.shots)
    assert.deepEqual(cast(played), cast(staging))
    assert.deepEqual(played.exits, staging.exits)
    if (place === "kordavos-ambush-lanes") {
      const shafts = (s: typeof set) => s.objects.filter(p => p.type === "beam" && p.material === "arrowShaft")
      assert.equal(shafts(set).length, 2)
      assert.deepEqual(shafts(set), shafts(before))
      for (const id of ["cowl-archer", "liora"]) assert.equal(played.cast.find(c => c.id === id)?.y, 12)
    }
    assert.deepEqual(played.cast.filter(c => !c.figure).map(c => c.id), await flatIn(staging))
    for (const spec of Object.values(set.materials)) {
      for (const path of Object.values(spec)) {
        if (typeof path === "string" && path.startsWith("/stage/")) assert.ok(existsSync(`public${path}`), path)
      }
    }
    assert.deepEqual(base, saved)
  }
})

test("the Auction Hall keeps each lot, cast and camera in both builds", async () => {
  const { parseSet, buildSetGeometry } = await import("@d20/stage/spec/build")
  const { createStubLibrary } = await import("@d20/stage/materials/library")
  const figures = await FIGURES["welcome-to-kordavos"]()
  const cast = (s: StagingSpecInput) => s.cast.map(({ id, at, facing, height }) => ({ id, at, facing, height }))
  const layout = (set: ReturnType<typeof parseSet>) => {
    const { footprints, anchors } = buildSetGeometry(set, createStubLibrary(set.materials))
    return { footprints, anchors, marks: set.marks, shots: set.shots, camera: set.camera, paths: set.paths, crowd: people(set) }
  }
  for (const [suffix, id, opening, lot] of [
    ["", "the-auction-begins", "auction", "dagger"],
    ["-relic", "a-relic-of-old-valkara", "lectern", "map"],
    ["-sold", "the-winning-bid", "gavel", "none"],
  ]) {
    const key = `realm-of-myr/black-market-auction${suffix}`
    const { look, original } = await preservedBuilds(key, "welcome-to-kordavos", "codex-6", "original")
    const base = await SETS[key]()
    const before = parseSet(structuredClone(base))
    const staging = await STAGINGS[`welcome-to-kordavos/${id}`]() as StagingSpecInput
    assert.equal(staging.set, key)
    const built = await builtPlay(base, staging, look, { tier: "balanced" })
    const set = parseSet(built.set)
    assert.deepEqual(layout(set), layout(before))
    const scene = built.staging as StagingSpecInput
    assert.equal(scene.shot, opening)
    assert.deepEqual(scene.shots, staging.shots)
    assert.deepEqual(cast(scene), cast(staging))
    assert.deepEqual(scene.cast.filter(c => c.figure).map(c => c.id), staging.cast.filter(c => figures[c.id]).map(c => c.id))
    assert.equal(set.objects.filter(o => o.type === "lectern").length, 1)
    assert.ok(set.objects.some(o => o.type === "lectern" && o.lot === lot && o.fitted))
    assert.ok(set.objects.some(o => o.type === "ringGallery" && o.swags))
    assert.equal(set.rooms[0].spots?.length, 3)
    assert.ok(set.rooms[0].probe?.reflections)
    assert.equal(set.atmosphere.sun.intensity, 0)
    assert.equal(set.atmosphere.hemisphere.intensity, 0)
    for (const spec of Object.values(set.materials)) {
      for (const path of Object.values(spec)) {
        if (typeof path === "string" && path.startsWith("/stage/")) assert.ok(existsSync(`public${path}`), path)
      }
    }
    assert.deepEqual(parseSet(await playedSet(base, original)), before)
    assert.deepEqual(parseSet(base), before)
  }
  assert.ok(!playedLook("realm-of-myr/kordavos-black-market")?.auctionHall)
  assert.equal(alternativeFor("realm-of-myr/black-market-auction-copy"), undefined)
})

test("the Black Market keeps both stagings and stays outside the Auction Hall", async () => {
  const key = "realm-of-myr/kordavos-black-market"
  const { parseSet, buildSetGeometry } = await import("@d20/stage/spec/build")
  const { createStubLibrary } = await import("@d20/stage/materials/library")
  const { look, original } = await preservedBuilds(key, "welcome-to-kordavos", "codex-6", "original")
  assert.deepEqual(look.shots, original.shots)
  const base = await SETS[key]()
  const before = parseSet(structuredClone(base))
  const layout = (set: typeof before) => {
    const { footprints, anchors } = buildSetGeometry(set, createStubLibrary(set.materials))
    return { footprints, anchors, marks: set.marks, shots: set.shots, camera: set.camera, paths: set.paths, crowd: people(set) }
  }
  const expected = layout(before)
  for (const [id, opening] of [["the-entrance-to-the-black-market", "entrance"], ["labyrinthine-stalls", "grendar"]]) {
    const staging = await STAGINGS[`welcome-to-kordavos/${id}`]() as StagingSpecInput
    assert.equal(staging.set, key)
    const played = await builtPlay(base, staging, look, { tier: "balanced" })
    const cast = (s: StagingSpecInput) => s.cast?.map(({ id, at, facing }) => ({ id, at, facing }))
    const built = played.staging as StagingSpecInput
    assert.equal(built.shot, opening)
    assert.deepEqual(built.shots, staging.shots)
    assert.deepEqual(cast(built), cast(staging))
    const set = parseSet(played.set)
    assert.deepEqual(layout(set), expected)
    assert.equal(set.rooms[0].spots?.length, 1)
    assert.ok(set.rooms[0].probe?.reflections)
    assert.ok(set.objects.some(p => p.type === "treasureCounter" && p.tokens))
    for (const spec of Object.values(set.materials)) {
      for (const path of Object.values(spec)) {
        if (typeof path === "string" && path.startsWith("/stage/")) assert.ok(existsSync(`public${path}`), path)
      }
    }
  }
  assert.deepEqual(parseSet(await playedSet(base, original)), before)
  assert.deepEqual(parseSet(base), before)
  for (const suffix of ["", "-sold", "-relic"]) {
    const hall = `realm-of-myr/black-market-auction${suffix}`
    assert.ok(SETS[hall])
    assert.ok(!playedLook(hall)?.blackMarket)
    assert.equal((await alternativeFor(hall)?.load())?.look.blackMarket, undefined)
  }
})

test("the Lower Districts keep the same street, crowd and clues in all three encounters", async () => {
  const key = "realm-of-myr/kordavos-lower-districts"
  const { parseSet, buildSetGeometry } = await import("@d20/stage/spec/build")
  const { createStubLibrary } = await import("@d20/stage/materials/library")
  const base = await SETS[key]()
  const saved = structuredClone(base)
  const { look, original } = await preservedBuilds(key, "welcome-to-kordavos", "codex-6", "original")
  assert.equal(look.open, "arrival")
  assert.deepEqual(look.shots, original.shots)
  const after = parseSet(await playedSet(base, look))
  const before = parseSet(await playedSet(base, original))
  assert.deepEqual(before, parseSet(saved))
  const layout = (set: typeof before) => {
    const { footprints, anchors } = buildSetGeometry(set, createStubLibrary(set.materials))
    const panels = set.objects.filter(p => p.type === "panel")
    return { footprints, anchors, panels, marks: set.marks, camera: set.camera, shots: set.shots, paths: set.paths, crowd: people(set) }
  }
  assert.equal((await playedSet(base, original)).objects.some(containsTree), false)
  assert.equal(containsTree({ type: "scatter", items: [{ item: { type: "tree" } }] }), true)
  const originalLayout = layout(before)
  assert.deepEqual(layout(after), originalLayout)
  for (const name of ["signDagger", "signSerpent"]) {
    const clue = after.materials[name]
    const source = before.materials[name]
    assert.ok(clue.type === "image" && source.type === "image")
    assert.equal(clue.map, source.map)
  }
  for (const spec of Object.values(after.materials)) {
    for (const path of Object.values(spec)) {
      if (typeof path === "string" && path.startsWith("/stage/")) assert.ok(existsSync(`public${path}`), path)
    }
  }
  for (const [scene, opening] of [
    ["welcome-to-the-lower-districts", "street"],
    ["beset-by-street-urchins", "mara"],
    ["finding-the-black-market", "sign"],
  ]) {
    const staging = await STAGINGS[`welcome-to-kordavos/${scene}`]() as StagingSpecInput
    assert.equal(staging.set, key)
    assert.equal(staging.shot, opening)
    const play = await builtPlay(base, staging, look, { tier: "balanced" })
    assert.equal(play.staging.painted, false)
    assert.deepEqual(layout(parseSet(play.set)), originalLayout)
    const built = play.staging as StagingSpecInput
    assert.deepEqual(built.shots, staging.shots)
    const places = (s: StagingSpecInput) => s.cast?.map(({ id, at, facing }) => ({ id, at, facing }))
    assert.deepEqual(places(built), places(staging))
  }
  assert.deepEqual(base, saved)
})

async function checkDocks(key: string, encounters: string[]) {
  const { parseSet, buildSetGeometry } = await import("@d20/stage/spec/build")
  const { createStubLibrary } = await import("@d20/stage/materials/library")
  const base = await SETS[key]()
  const saved = structuredClone(base)
  const { look: played, original } = await preservedBuilds(key, "welcome-to-kordavos", "codex-6", "original")
  assert.ok(played.kordavosDocks)
  assert.equal(original.kordavosDocks, undefined)
  assert.deepEqual(played.shots, original.shots)
  assert.equal(played.open, original.open)
  assert.ok(existsSync(`public${played.kordavosDocks.granite}`))
  const before = parseSet(await playedSet(base, original))
  const after = parseSet(await playedSet(base, played))
  assert.deepEqual(before, parseSet(saved))
  const layout = (set: typeof before) => {
    const { footprints, anchors } = buildSetGeometry(set, createStubLibrary(set.materials))
    const landmarks = set.objects.filter((part) => part.id)
    return { landmarks, footprints, anchors, camera: set.camera, marks: set.marks, shots: set.shots, paths: set.paths, crowd: people(set) }
  }
  assert.deepEqual(layout(after), layout(before))
  assert.equal(after.rooms[0].spots?.length, 2)
  assert.ok(after.rooms[0].probe?.reflections)
  for (const spec of Object.values(after.materials)) {
    if ("map" in spec && spec.map) assert.ok(existsSync(`public${spec.map}`), spec.map)
  }
  for (const encounter of encounters) {
    const staging = await STAGINGS[`welcome-to-kordavos/${encounter}`]()
    assert.equal((staging as { set: string }).set, key)
    if (key.endsWith("-wrecked")) {
      const play = await builtPlay(base, staging, played, { tier: "balanced" })
      assert.deepEqual(play.cards, await flatIn(staging as StagingSpecInput))
      if (encounter === "the-beast-escapes") {
        const drake = play.staging.cast?.find(c => c.id === "forest-drake")
        assert.equal((drake?.figure as { model: string }).model, "/asset-library/characters/forest-drake/lod1.glb")
      }
    }
  }
  assert.deepEqual(base, saved)
  return { played, after, before }
}

test("the five dock scenes share one harbour and keep the wreckage on the wrecked quay", async () => {
  const docks = await checkDocks("realm-of-myr/kordavos-docks", ["arrival-at-the-docks", "mystery-cargo"])
  const wreck = await checkDocks("realm-of-myr/kordavos-docks-wrecked", ["the-beast-escapes", "the-aftermath", "an-invitation"])
  for (const key of ["params", "atmosphere", "roomLights", "kordavosDocks"] as const) {
    assert.deepEqual(wreck.played[key], docks.played[key])
  }
  for (const [name, surface] of Object.entries(docks.played.surfaces!)) assert.deepEqual(wreck.played.surfaces?.[name], surface)
  assert.notDeepEqual(wreck.played.shots, docks.played.shots)
  const { sailTorn, sail } = wreck.after.materials
  assert.ok(sailTorn.type === "cloth" && sail.type === "image")
  assert.equal(sailTorn.map, sail.map)
  assert.equal(sailTorn.color, sail.tint)
  assert.deepEqual(sailTorn.tatters, [9, 0.45])
  const stains = (parts: typeof wreck.after.objects) => parts.filter(p => p.type === "box" && (p.material === "acid" || p.material === "scorch"))
  assert.equal(stains(wreck.before.objects).length, 4)
  assert.equal(stains(wreck.after.objects).length, 0)
  assert.equal(wreck.after.objects.filter(p => p.type === "decal" && p.material === "etch").length, 4)
  assert.equal(docks.after.materials.runoff, undefined)
  assert.equal(docks.after.objects.some(p => p.material === "etch" || p.material === "runoff"), false)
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

test("Dragonbone dusk plays the longhouse with the original footprint, lighting and camera marks", async () => {
  const key = "realm-of-myr/dragonbone-inn"
  const { parseSet, buildSetGeometry } = await import("@d20/stage/spec/build")
  const { createStubLibrary } = await import("@d20/stage/materials/library")
  const base = await SETS[key]()
  const saved = structuredClone(base)
  const { look, original } = await comparedBuilds(key, "welcome-to-kordavos", "astra", "inn-firelight")
  assert.ok(look.longhouse)
  const layout = async (build: typeof look) => {
    const set = parseSet(await playedSet(base, build))
    const { footprints, anchors } = buildSetGeometry(set, createStubLibrary(set.materials))
    return { footprints, anchors, hazards: extractSetHazards(set), rooms: set.rooms, camera: set.camera, shots: set.shots, marks: set.marks }
  }
  assert.deepEqual(await layout(look), await layout(original))
  assert.deepEqual(base, saved)
  const morning = key + "-morning"
  assert.equal(playedLook(morning)?.longhouse, undefined)
  assert.equal(alternativeFor(morning)?.id, "astra")
  assert.equal(libraryLook(morning, "codex"), "astra")
})

test("Astra at the Stones preserves the Fable encounter layout", async () => {
  const id = "realm-of-myr/old-standing-stones"
  const { look, original } = await comparedBuilds(id, "the-midnight-summons", "astra-6.3", "fable")
  assert.ok(look.standingStones)
  const previous = earlierLook(id, "2026-12-15")
  assert.ok(previous?.standingStones)
  const { distance, ...stones } = look.standingStones
  assert.equal(distance, playedLook(woods)?.valkarr?.distance)
  assert.deepEqual({ ...look, standingStones: stones }, previous)
  for (const path of Object.values(look.standingStones)) assert.ok(path.startsWith("/stage/") && existsSync(`public${path}`), path)
  assert.ok(look.trees && existsSync(`public${look.trees.files}/trees.json`))
  const base = await SETS[id]()
  const saved = structuredClone(base)
  const alternate = await playedSet(base, original)
  const current = (await asPlayed(base)) as typeof alternate
  assert.deepEqual(alternate.objects, current.objects)
  for (const key of ["marks", "camera", "shots", "seed"] as const) {
    assert.deepEqual(Reflect.get(alternate, key), Reflect.get(current, key))
  }
  assert.equal((await builtPlay(base, {}, look, { tier: "balanced" })).flags.dof, true)
  assert.equal(original.standingStones, undefined)
  assert.equal(alternativeFor(woods)?.id, "fable")
  assert.deepEqual(base, saved)
})

test("both endings at Thalbern’s home play the Astra cottage on the original layout", async () => {
  const { parseSet } = await import("@d20/stage/spec/build")
  const { evaluateStoryLighting } = await import("@d20/stage/story-lighting")
  const id = "realm-of-myr/thalberns-forest-home"
  const { look, original } = await comparedBuilds(id, "the-midnight-summons", "astra-6.3", "fable")
  assert.ok(look.forestHome)
  const previous = earlierLook(id, "2026-12-19")
  const { finish, ...maps } = look.forestHome
  assert.equal(finish, "weathered")
  assert.deepEqual(previous?.forestHome, maps)
  assert.equal(previous?.atmosphere?.fixedHour, undefined)
  for (const path of Object.values(maps)) assert.ok(path.startsWith("/stage/") && existsSync(`public${path}`), path)
  const base = await SETS[id]()
  const saved = structuredClone(base)
  const alternate = await playedSet(base, original)
  const current = (await asPlayed(base)) as typeof alternate
  assert.deepEqual(alternate.objects, current.objects)
  for (const key of ["marks", "camera", "shots", "seed"]) assert.deepEqual(Reflect.get(alternate, key), Reflect.get(current, key))
  for (const ending of ["back-home", "preparing-for-the-city"]) {
    const staging = await STAGINGS[`the-midnight-summons/${ending}`]()
    const play = await builtPlay(base, staging, look, { tier: "balanced" })
    // Travel and a long rest are already on the adventure clock when the cottage opens.
    const { atmosphere } = parseSet(play.set)
    assert.equal(atmosphere.spots?.length, 3)
    const morning = evaluateStoryLighting(atmosphere, { clockSeconds: 8 * 3600 + 40 * 60 })
    assert.equal(morning.phase, "day")
    assert.equal(morning.isIdentity, true)
    assert.deepEqual(play.cards, [])
    assert.deepEqual(
      play.staging.cast?.map((c) => c.id),
      ["thalbern"]
    )
    assert.ok(play.staging.cast?.[0].figure)
  }
  assert.equal(original.forestHome, undefined)
  assert.equal(playedLook("realm-of-myr/old-standing-stones")?.forestHome, undefined)
  assert.deepEqual(base, saved)
})

test("the library opens a place on its newest build and keeps old links", () => {
  const inn = "realm-of-myr/dragonbone-inn"
  const library = "realm-of-myr/old-grand-library"
  assert.equal(libraryLook(inn, "codex"), "current")
  assert.equal(libraryLook(inn, "current"), "current")
  assert.equal(libraryLook(woods, "moonveil"), "current")
  assert.equal(libraryLook(library, "opus-5.6"), "current")
  assert.equal(libraryLook(library, "codex-6.1"), "codex-6.1")
  assert.equal(libraryLook(library, "codex-6"), "codex-6")
  // Already on their newest, or with no other build.
  for (const set of [woods, library, `${inn}-morning`, "realm-of-myr/valkarr"]) assert.equal(libraryLook(set), "current")
})

test("the Old Grand Library plays Opus 5.6 in play, desktop packages and floor plans, keeping Codex 6.1 beside it", async () => {
  const key = "realm-of-myr/old-grand-library"
  const { parseSet } = await import("@d20/stage/spec/build")
  const stage = discoverAdventureStage("realm-of-myr", "welcome-to-kordavos")
  const look = playedLook(key)
  assert.ok(look?.made?.place === "old-library")
  assert.equal(look.buildId, "opus-5.6")
  assert.deepEqual(JSON.parse(JSON.stringify(stage.looks[key])), look)
  const { look: codex61 } = await alternativeFor(key)!.load()
  assert.ok(codex61.grandHall && codex61.buildId === "codex-6.1")
  const base = await SETS[key]()
  const saved = structuredClone(base)
  const plan = (await asPlayed(base)) as { objects: { type: string }[] }
  const played = await playedSet(base, look)
  assert.deepEqual(played.objects, plan.objects)
  const { set } = await builtPlay(base, {}, codex61, { tier: "balanced" })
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

test("switching the Old Grand Library keeps Codex 6.1 and Codex 6 for comparison and shares story marks, props and archives", async () => {
  const key = "realm-of-myr/old-grand-library"
  const { parseSet, buildSetGeometry } = await import("@d20/stage/spec/build")
  const { createStubLibrary } = await import("@d20/stage/materials/library")
  const all = alternativesFor(key)
  assert.deepEqual(all.map((c) => c.id), ["codex-6.1", "codex-6"])
  const [c61, c6] = all
  assert.equal(c61.currentLabel, "Opus 5.6")
  assert.equal(c61.previousId, "opus-5.6")
  const { look: current } = await c61.load()
  const { look: earlier } = await c6.load()
  assert.equal(earlier.buildId, "codex-6")
  assert.ok(earlier.libraryFittings && !earlier.grandHall)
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
    // The road still plays the look of that pass. The others have moved on, and keep it as an alternative.
    const previous = id === "marquis-road" ? undefined : id === "kordavos-riverfront" ? alternativesFor(key).find((c) => c.id === "original") : alternativeFor(key)
    const look = previous ? (await previous.load()).look : playedLook(key)!
    const { surfaces, decals, ...before } = look
    assert.ok(surfaces)
    const dated = earlierLook(key, "2026-12-14")
    const buildId = id === "old-standing-stones" ? "fable" : id === "kordavos-riverfront" ? "original" : undefined
    assert.deepEqual(buildId ? { ...dated, buildId } : dated, before)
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

test("the festival and the standoff share their street without moving the crowd or changing the earlier square", async () => {
  const { parseSet, buildSetGeometry } = await import("@d20/stage/spec/build")
  const { createStubLibrary } = await import("@d20/stage/materials/library")
  const square = "realm-of-myr/kordavos-harvest-square"
  for (const key of [square, square + "-conflict"]) {
    // Codex 6's build and the one before it, both kept beside the played Opus 5.6.
    const { original: look } = await comparedBuilds(key, "welcome-to-kordavos", "opus-5.6", "codex-6")
    const { look: original } = await alternativesFor(key).find((c) => c.id === "original")!.load()
    const base = await SETS[key]()
    const saved = structuredClone(base)
    const before = parseSet(await playedSet(base, original))
    const after = parseSet(await playedSet(base, look))
    const layout = (set: typeof after) => {
      const { footprints, anchors } = buildSetGeometry(set, createStubLibrary(set.materials))
      return { footprints, anchors, camera: set.camera, marks: set.marks, shots: set.shots, crowd: people(set) }
    }
    // The same people in the same places. Only the pictures the far ones are drawn with differ.
    assert.equal(after.crowd?.library, "harvest-fair")
    assert.equal(before.crowd?.library, "realm-of-myr")
    assert.deepEqual(layout(after), layout(before))
    assert.deepEqual(base, saved)
    assert.deepEqual(earlierLook(key, "2026-12-15"), original)
    assert.deepEqual(earlierLook(key, "2026-12-21"), look)
    for (const name of ["ground", "plaster", "plasterB"]) {
      assert.equal(before.materials[name].type, "masonry")
      const surface = after.materials[name]
      assert.equal(surface.type, "image")
      for (const file of [surface.map, surface.normal, surface.roughnessMap, ...(name === "ground" ? [] : [surface.aoMap])]) assert.ok(file && existsSync(`public${file}`), file)
    }
    assert.deepEqual(look.harvestSquare, earlierLook(square, "2026-12-21")?.harvestSquare)
    assert.equal(original.harvestSquare, undefined)
    assert.equal(original.crowdFigures, undefined)
    if (key === square) {
      const staging = await STAGINGS["welcome-to-kordavos/the-harvest-festival"]()
      const played = await builtPlay(base, staging, look, { tier: "balanced" })
      assert.ok(played.flags.crowdFigures!.length >= 18)
      assert.equal((await builtPlay(base, {}, look)).flags.crowdFigures, undefined)
    } else {
      assert.equal(look.crowdFigures?.length, 31)
    }
    assert.deepEqual(after.materials.table, before.materials.table)
    const stall = after.objects.find((part) => part.id === "karim-stall")
    assert.ok(stall?.trestle)
    assert.equal(stall.materials?.table, "karimTable")
    assert.ok(!before.objects.some((part) => part.trestle))
  }
  assert.equal(earlierLook(square, "2026-12-09")?.materials?.ground.stones, 0.25)
})

test("one Blackthorn court keeps the gallery and conceals the escape until the Chase", async () => {
  const { parseSet, buildSetGeometry } = await import("@d20/stage/spec/build")
  const { createStubLibrary } = await import("@d20/stage/materials/library")
  const key = "realm-of-myr/blackthorn-grounds"
  const { look, original } = await preservedBuilds(key, "welcome-to-kordavos", "codex-6", "original")
  const base = await SETS[key]()
  const saved = structuredClone(base)
  const before = parseSet(await playedSet(base, original))
  assert.ok(look.blackthorn && existsSync("public" + look.blackthorn.lid))
  const layout = (set: typeof before) => {
    const { footprints } = buildSetGeometry(set, createStubLibrary(set.materials))
    return { footprints, marks: set.marks, shots: set.shots, camera: set.camera, paths: set.paths }
  }
  const initial = layout(before)
  assert.equal(initial.footprints.length, 24)
  for (const [scene, opening] of [
    ["entry-to-the-ball", "mansion"], ["the-chase", "balcony"], ["the-hunt-for-the-assassin", "grate"],
  ] as const) {
    const staging = await STAGINGS["welcome-to-kordavos/" + scene]() as StagingSpecInput
    const played = await builtPlay(base, staging, look, { tier: "balanced" })
    const set = parseSet(played.set)
    assert.deepEqual(layout(set), initial)
    assert.deepEqual(played.cards, await flatIn(staging))
    assert.equal((played.staging as StagingSpecInput).shot, opening)
    assert.equal(!!set.crowd?.groups.length, opening === "mansion")
    assert.equal(set.objects.some(o => o.material === "poison"), opening === "grate")
    assert.ok(!set.objects.some(o => o.type === "rope" || o.material === "rune"))
    const gallery = set.objects.find(o => o.type === "gallery")
    assert.deepEqual(gallery?.at, [15, 5.4, -18])
    for (const spec of Object.values(set.materials)) for (const file of Object.values(spec))
      if (typeof file === "string" && file.startsWith("/stage/")) assert.ok(existsSync("public" + file), file)
    if (opening === "balcony") {
      assert.equal(staging.exits?.[0].when, "slips through an old drainage grate")
      assert.deepEqual(staging.exits?.[0].to, [23.8, -9.4])
    }
  }
  assert.deepEqual(base, saved)
})

test("the watchhouse keeps the party inside the bars and reveals the drain only on discovery", async () => {
  const { parseSet, buildSetGeometry } = await import("@d20/stage/spec/build")
  const { createStubLibrary } = await import("@d20/stage/materials/library")
  const key = "realm-of-myr/kordavos-watchhouse-cell"
  const { look, original } = await preservedBuilds(key, "welcome-to-kordavos", "codex-6.1", "codex-6")
  const base = await SETS[key]()
  const staging = await STAGINGS["welcome-to-kordavos/kordavos-watchhouse-cell"]() as StagingSpecInput
  const before = parseSet(await playedSet(base, original))
  const layout = (set: typeof before) => buildSetGeometry(set, createStubLibrary(set.materials)).footprints
  const bars = before.objects.find(o => o.id === "cellDoor")!.at![1]
  const captain = staging.cast.find(c => c.id === "captain-toma-kral")!
  assert.ok(captain.seated && Array.isArray(captain.at) && captain.at[1] < bars)
  for (const hero of staging.cast.filter(c => c !== captain)) assert.ok(Array.isArray(hero.at) && hero.at[1] > bars)
  assert.ok(look.watchhouse && existsSync("public" + look.watchhouse.grate))
  for (const found of [false, true, false]) {
    const visit = await builtPlay(base, staging, look, { tier: "balanced", changes: found ? ["loose-drain-grate:found"] : [] })
    const set = parseSet(visit.set)
    assert.deepEqual(visit.cards, [])
    assert.deepEqual(layout(set), layout(before))
    assert.deepEqual(set.marks, before.marks)
    assert.ok(set.rooms[0].probe?.reflections && set.rooms[0].spots?.length)
    const [x, z] = set.marks.drainGrate.at
    const pallet = set.objects.find(o => o.id === "pallet")!.at!
    assert.equal(pallet[0], x)
    assert.equal(z - pallet[1] > 1.4, found)
    assert.equal(visit.staging.shot, found ? "pallet" : "cell")
    for (const material of Object.values(set.materials)) for (const file of Object.values(material))
      if (typeof file === "string" && file.startsWith("/stage/")) assert.ok(existsSync("public" + file), file)
  }
})

test("Kordavos underground uses one fork and one altar, preserving original hazards and cameras", async () => {
  const { parseSet, buildSetGeometry } = await import("@d20/stage/spec/build")
  const { createStubLibrary } = await import("@d20/stage/materials/library")
  const forks = []
  for (const id of ["catacombs-powder", "catacombs-labyrinth", "catacombs-sealed-door", "catacombs-hall", "forgotten-temple"]) {
    const key = "realm-of-myr/" + id
    // All five now play Opus 5.6, and keep Codex 6 and Original beside them to compare.
    const { look } = await preservedBuilds(key, "welcome-to-kordavos", "codex-6", "original")
    const base = await SETS[key]()
    const original = parseSet(base)
    const set = parseSet(await playedSet(base, look))
    assert.deepEqual(set.shots, original.shots)
    assert.deepEqual(set.marks, original.marks)
    assert.ok(set.rooms[0].probe?.reflections)
    assert.ok(set.rooms[0].spots?.length)
    const { footprints } = buildSetGeometry(set, createStubLibrary(set.materials))
    assert.ok(footprints.length > 10)
    assert.deepEqual(extractSetHazards(set), extractSetHazards(original))
    if (id.endsWith("labyrinth") || id.endsWith("door")) {
      const bores = set.objects.filter((p) => p.type === "bore")
      assert.equal(bores.length, 4)
      forks.push({ bores, seed: set.seed, cave: set.objects.find((p) => p.type === "cave") })
    }
    assert.deepEqual(parseSet(await playedSet(base, (await alternativesFor(key).find((c) => c.id === "original")!.load()).look)), original)
  }
  assert.deepEqual(forks[0], forks[1])
})

test("Kordavos underground keeps the priest stair and its camera out of the sealed approach", async () => {
  const { LOOKS } = await import("./looks")
  const { parseSet, buildSetGeometry } = await import("@d20/stage/spec/build")
  const { createStubLibrary } = await import("@d20/stage/materials/library")
  const key = "realm-of-myr/catacombs-sealed-door"
  const base = await SETS[key]()
  const staging = await STAGINGS["welcome-to-kordavos/the-sealed-door"]()
  for (const changes of [[], ["priest-stair"], ["ley-line-seal:failed"], ["ley-line-seal:solved"]]) {
    const visit = await builtPlay(base, staging, LOOKS[key], { changes })
    const set = parseSet(visit.set)
    const stair = changes.includes("priest-stair")
    assert.equal(
      set.objects.some((p) => p.id === "priestStair"),
      stair
    )
    assert.equal(visit.staging.shot, stair ? "stair" : "door")
    assert.equal(!!set.shots.stair, stair)
    buildSetGeometry(set, createStubLibrary(set.materials))
  }
})

test("Kordavos underground restores the fuse, maze, stair and offering from each turn without mutating the room", async () => {
  const { parseSet } = await import("@d20/stage/spec/build")
  async function visit(id: string, changes: string[] = []) {
    const staging = (await STAGINGS["welcome-to-kordavos/" + id]()) as StagingSpecInput
    const base = await SETS[staging.set]()
    const result = await builtPlay(base, staging, playedLook(staging.set)!, { changes })
    return { room: parseSet(result.set), staging: result.staging as StagingSpecInput }
  }
  for (const state of ["unlit", "fuse-burning", "fuse-out", "powder-blast", "fuse-burning"]) {
    const { room } = await visit("into-the-catacombs", [state])
    assert.equal(
      room.objects.some((o) => o.material === "ember"),
      state === "fuse-burning"
    )
    assert.equal(
      room.objects.some((o) => o.type === "box" && o.material === "ashlar" && o.at?.[1] === 0 && o.at?.[2] === 19),
      state === "powder-blast"
    )
  }
  const maze = await visit("through-the-labyrinth", ["shifting-tunnel-fork:solved"])
  assert.equal(maze.staging.shot, "wall")
  assert.equal(maze.room.crowd?.groups.length ?? 0, 0)
  const empty = await visit("forgotten-temple")
  const bypass = await visit("forgotten-temple", ["priest-stair"])
  const final = await visit("final-confrontation")
  const placed = await visit("final-confrontation", ["key-on-altar"])
  assert.equal(empty.room.shots.landing, undefined)
  assert.ok(bypass.room.shots.landing)
  assert.deepEqual(empty.room.objects, final.room.objects)
  assert.equal(
    empty.staging.cast.some((c) => c.id === "joran-antonov"),
    false
  )
  assert.equal(
    final.staging.cast.some((c) => c.id === "joran-antonov"),
    true
  )
  assert.equal(placed.room.objects.length, final.room.objects.length + 3)
  assert.deepEqual((await visit("forgotten-temple")).room, empty.room)
})

test("the two Grand Square endings keep the crowd, balcony, bier and cameras on their authored marks", async () => {
  const { parseSet, buildSetGeometry } = await import("@d20/stage/spec/build")
  const { createStubLibrary } = await import("@d20/stage/materials/library")
  const layout = (s: ReturnType<typeof parseSet>) => {
    const { footprints, anchors } = buildSetGeometry(s, createStubLibrary(s.materials))
    return { footprints, anchors, camera: s.camera, shots: s.shots, marks: s.marks, crowd: people(s), ambience: s.ambience }
  }
  for (const [variant, scene] of [["dawn", "the-new-dawn"], ["funeral", "vengeance-of-the-blackthorn"]]) {
    const key = "realm-of-myr/kordavos-square-" + variant
    const { look, original } = await preservedBuilds(key, "welcome-to-kordavos", "codex-6", "original")
    const raw = await SETS[key]()
    const saved = structuredClone(raw)
    const staging = await STAGINGS["welcome-to-kordavos/" + scene]() as StagingSpecInput
    assert.equal(staging.set, key)
    const built = await builtPlay(raw, staging, look, { tier: "balanced" })
    const stage = built.staging as StagingSpecInput
    const marks = (s: StagingSpecInput) => s.cast.map(({ id, at, y, facing }) => ({ id, at, y, facing }))
    assert.deepEqual(marks(stage), marks(staging))
    assert.equal(stage.shot, "square")
    assert.deepEqual(stage.shots, staging.shots)
    const set = parseSet(built.set)
    assert.deepEqual(layout(set), layout(parseSet(saved)))
    assert.deepEqual(parseSet(await playedSet(raw, original)), parseSet(saved))
    assert.deepEqual(raw, saved)
    assert.equal(set.materials.cobbles.type, "image")
    const dawn = variant === "dawn"
    assert.equal(set.atmosphere.grade, dawn ? "warm" : "neutral")
    assert.equal(set.objects.filter(p => p.type === "banner" && p.material === (dawn ? "bannerValkaran" : "bannerBlack")).length, 10)
    assert.equal(set.objects.filter(p => p.type === "candleStand").length, dawn ? 0 : 4)
    assert.equal(!!set.materials.pall, !dawn)
    for (const spec of Object.values(look.grandSquare!)) {
      for (const path of Object.values(spec)) {
        if (typeof path === "string" && path.startsWith("/stage/")) assert.ok(existsSync(`public${path}`), path)
      }
    }
  }
})

test("the river approach, eastern quay and escape share clear paths but keep their own light and cargo", async () => {
  const { parseSet, buildSetGeometry } = await import("@d20/stage/spec/build")
  const { createStubLibrary } = await import("@d20/stage/materials/library")
  const { reachOver } = await import("@d20/stage/spec/walk")
  const key = "realm-of-myr/kordavos-riverfront"
  const welcome = discoverAdventureStage("realm-of-myr", "welcome-to-kordavos")
  const road = discoverAdventureStage("realm-of-myr", "the-road-to-kordavos")
  const { look, original } = await preservedBuilds(key, "welcome-to-kordavos", "codex-6", "original")
  assert.deepEqual(road.looks[key], playedLook(key))
  const base = await SETS[key]()
  const previous = parseSet(await playedSet(base, original))
  const planned = parseSet(await playedSet(base, look))
  const solids = (set: typeof planned) => buildSetGeometry(set, createStubLibrary(set.materials)).footprints
  const footprints = solids(planned)
  assert.equal(previous.objects.some(p => p.id === "sealed-postern"), false)
  assert.deepEqual(planned.marks, previous.marks)
  assert.deepEqual(planned.shots, previous.shots)
  for (const [data, id] of [[welcome, "the-fugitives"], [road, "the-river-approach"], [welcome, "the-eastern-quay"]] as const) {
    const staging = data.stagings[id] as StagingSpecInput
    const play = await builtPlay(base, staging, look, { tier: "balanced" })
    const set = parseSet(play.set)
    const escape = id === "the-fugitives"
    assert.deepEqual(solids(set), footprints)
    assert.equal(set.atmosphere.grade, escape ? "neutral" : "warm")
    assert.equal(set.atmosphere.lights.length > 0, escape)
    assert.ok(set.objects.some(p => p.id === "sealed-postern"))
    assert.equal(set.objects.some(p => p.id === "raskov-barge" && p.lit), escape)
    assert.equal(set.objects.some(p => p.id === "blackthorn-seal"), id === "the-eastern-quay")
    assert.equal(play.staging.shot, data === road ? "city" : "quay")
    if (data === road) {
      assert.deepEqual(staging.opening, { from: "quay", to: "city", duration: 4500, ease: "glide" })
    } else {
      const party = welcome.scenes["the-harvest-festival"].party
      assert.deepEqual(data.scenes[id].party, party)
      assert.deepEqual(staging.cast.map(c => c.id), party)
      assert.deepEqual(Reflect.get(staging.shots!.party, "subjects"), party)
      assert.deepEqual(play.cards, [])
    }
    for (const c of staging.cast) {
      const [x, z] = c.at as number[]
      for (const key of ["quay", "quayEdge", "ships", "road"]) {
        const [tx, tz] = set.marks[key].at
        assert.equal(reachOver(footprints, { x, z }, { x: tx, z: tz }, Infinity).blocked, false, c.id + " to " + key)
      }
    }
  }
})
