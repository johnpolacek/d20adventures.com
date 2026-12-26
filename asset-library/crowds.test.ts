import assert from "node:assert/strict"
import { existsSync, readFileSync } from "node:fs"
import { test } from "node:test"
import { assignExtras } from "@d20/stage/figures/crowd-figures"
import type { CrowdPerson } from "@d20/stage/figures/crowd"
import { FIGURES, SCENE_FILES, SETS, STAGINGS } from "@d20/stage/sets"
import { parseSet, populateCrowd } from "@d20/stage/spec/build"
import { alternativesFor } from "./alternatives"
import { CROWDS, crowdAt, strangers } from "./crowds"
import { LOOKS } from "./looks"
import { playedSet } from "./play"

test("every crowd is made of finished figures, each with its own flat picture", () => {
  for (const [name, { bodies }] of Object.entries(CROWDS)) {
    const atlas = JSON.parse(readFileSync(`public/stage/crowd/${name}/atlas.json`, "utf8")) as { variants: { id: string; body: number }[] }
    assert.deepEqual(atlas.variants.map((v) => [v.id, v.body]), bodies.map((b) => [b.id, b.height]), name)
    for (const b of bodies) assert.ok(existsSync(`asset-library/characters/${b.id}/figure.json`), b.id)
  }
})

test("whoever is dyed has a hem and a collar, and only a uniform or a mask is shared with the cast", () => {
  for (const set of ["kordavos-harvest-square", "kordavos-docks", "blackthorn-ballroom", "black-market-auction"]) {
    const crowd = crowdAt(set).crowdFigures!
    for (const f of crowd) assert.equal(!f.dye, f.own === "always", f.id)
    assert.deepEqual(strangers(crowd, crowd.map((f) => f.id)).filter((f) => f.own !== "always" && !f.masked), [])
  }
})

test("in every scene of Welcome to Kordavos each extra has a body, who is nobody on the cast, and no face fills the crowd", async () => {
  const scenes = (await SCENE_FILES["welcome-to-kordavos"]()) as Record<string, { set: string; staging: string }>
  const shipped = await FIGURES["welcome-to-kordavos"]()
  const crowds = new Map<string, CrowdPerson[]>()
  for (const [scene, { set, staging }] of Object.entries(scenes)) {
    const looks = [LOOKS[set], ...(await Promise.all(alternativesFor(set).filter((c) => c.id === "opus-5.6").map(async (c) => (await c.load()).look)))]
    for (const look of looks) {
      const key = `${set}/${look.buildId}`
      if (!crowds.has(key)) {
        const spec = parseSet(await playedSet(await SETS[set](), look))
        // Without its walls built, a few stand where a wall would be. Who they are does not change with that.
        crowds.set(key, populateCrowd(spec, [], []) as unknown as CrowdPerson[])
      }
      const people = crowds.get(key)!
      if (!people.length) continue
      const cast = ((await STAGINGS[`welcome-to-kordavos/${staging}`]()) as { cast: { id: string }[] }).cast.map((c) => look.figures?.[c.id] ?? shipped[c.id])
      const bodies = strangers(look.crowdFigures ?? [], cast)
      const extras = assignExtras(people, bodies)
      assert.equal(extras.length, people.length, `${scene}, ${look.buildId}: some extras have no body`)
      const worn = new Map<string, number>()
      for (const e of extras) if (bodies.find((b) => b.id === e.id)!.own !== "always") worn.set(e.id, (worn.get(e.id) ?? 0) + 1)
      const plain = [...worn].filter(([id]) => !/girl|urchin/.test(id)).map(([, n]) => n)
      if (people.length > 40) assert.ok(Math.max(...plain) < people.length * 0.15, `${scene}, ${look.buildId}: ${Math.max(...plain)} of ${people.length} share a face`)
    }
  }
})
