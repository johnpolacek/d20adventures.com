import assert from "node:assert/strict"
import { readdir } from "node:fs/promises"
import { test } from "node:test"
import { castFigures } from "./cast"
import { buildLibrary, trialParent } from "./library"
import { LOOKS } from "./looks"
import { resolveAssetShare } from "./share"

test("the game and public history agree on Thalbern, while the workspace also keeps the trials", async () => {
  const folder = "asset-library/characters"
  const local = await buildLibrary()
  const trials = []
  for (const id of await readdir(folder)) if (await trialParent(`${folder}/${id}`)) trials.push(id)
  const published = await buildLibrary(process.cwd(), trials)
  const versions = local.characters.find((c) => c.id === "thalbern")?.versions ?? []
  const current = published.characters.find((c) => c.id === "thalbern")?.figure
  assert.ok(current)
  assert.equal(current.id, "thalbern-hand-sculpt")
  assert.ok(current.clips.includes("Bow Idle"))
  assert.equal(current.previous, "thalbern-scabbard")
  const previous = versions.find((v) => v.id === current.previous)
  assert.ok(previous && !previous.trial)
  assert.deepEqual(current.clips, [...previous.clips, "Vault", "Climb Over"])
  assert.equal(previous.previous, "thalbern-skintokens")
  const skinTokens = versions.find((v) => v.id === previous.previous)
  assert.ok(skinTokens && !skinTokens.trial)
  assert.equal(skinTokens.previous, "thalbern-hi3d-polish")
  assert.ok(versions.some((v) => v.id === "thalbern-hand-polish" && v.trial === previous.id))
  assert.equal(versions[0]?.id, current.id)
  assert.ok(versions.some((f) => f.id === "thalbern-new" && f.trial))
  const mpfb = versions.find((f) => f.id === "thalbern-mpfb")
  assert.ok(mpfb && mpfb.trial === skinTokens.id)
  assert.equal(mpfb.previous, skinTokens.id)
  assert.deepEqual(mpfb.clips, skinTokens.clips)
  assert.deepEqual(mpfb.lods.map((l) => l.triangles), skinTokens.lods.map((l) => l.triangles))
  assert.ok(!published.characters.some((c) => c.versions?.some((f) => f.trial)))
  for (const cast of Object.values(castFigures(process.cwd()))) {
    if (cast.thalbern) assert.equal(cast.thalbern, current.id)
  }
  assert.equal(LOOKS["realm-of-myr/kordavos-south-gate"].figures?.thalbern, current.id)
  for (const figure of versions) {
    const params = { id: "thalbern", v: figure.id }
    const expected = `/asset-library/characters/${figure.id}/${figure.thumb ?? figure.front}`
    assert.equal(resolveAssetShare(local, params)?.imagePath, expected)
    assert.equal(resolveAssetShare(published, params)?.imagePath, figure.trial ? undefined : expected)
  }
})

test("Midnight Summons keeps the original owlbear available for matched comparisons", async () => {
  const library = await buildLibrary()
  const beast = library.characters.find((c) => c.id === "owlbear")
  const current = beast?.figure
  assert.ok(current?.faceFrame)
  assert.equal(current.id, "owlbear-hi3d-polish")
  assert.equal(castFigures(process.cwd())["the-midnight-summons"].owlbear, current.id)
  assert.equal(current.previous, "owlbear-hi3d")
  const original = beast?.versions?.find((v) => v.id === current.previous)
  assert.ok(original && !original.trial)
  assert.deepEqual(current.clips, original.clips)
  for (const v of [original, current]) {
    assert.equal(resolveAssetShare(library, { id: "owlbear", v: v.id })?.imagePath, `/asset-library/characters/${v.id}/thumb.webp`)
  }
})

test("local workspace exposes character reference art for browsing while published builds omit it", async () => {
  const folder = "asset-library/characters"
  const local = await buildLibrary()
  const trials = []
  for (const id of await readdir(folder)) if (await trialParent(`${folder}/${id}`)) trials.push(id)
  const published = await buildLibrary(process.cwd(), trials, { published: true })

  const guard = local.characters.find((c) => c.id === "guard")
  assert.ok(guard)
  assert.equal(guard.figure?.id, "guard")
  assert.deepEqual(
    guard.references?.map((r) => r.file),
    ["sheet.png", "apose-front.png", "apose-back.png", "face.png"]
  )
  const unbuilt = local.characters.find((c) => !c.figure && c.references?.length)
  assert.ok(unbuilt)
  assert.ok(local.kinds.includes("Reference Art"))
  assert.equal(
    local.pictures.filter((p) => p.kind === "Reference Art" && p.of === "guard").length,
    4
  )

  assert.ok(!published.characters.some((c) => c.references?.length))
  assert.ok(!published.kinds.includes("Reference Art"))
})
