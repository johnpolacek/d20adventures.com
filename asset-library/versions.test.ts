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
  assert.equal(current.id, "thalbern-hi3d-polish")
  assert.equal(current.previous, "thalbern-hi3d")
  assert.equal(versions[0]?.id, current.id)
  assert.ok(versions.some((f) => f.id === "thalbern-new" && f.trial))
  assert.ok(versions.some((f) => f.id === current.previous && !f.trial))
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
