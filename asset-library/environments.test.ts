import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import { test } from "node:test"
import { SETS } from "@d20/stage/sets"
import { discoverAdventureStage } from "../lib/wiki-adventures/stage-discovery"
import { asPlayed } from "../scripts/stage-played"
import { alternativeFor } from "./alternatives"
import { earlierLook } from "./looks-earlier"
import { builtPlay, playedLook } from "./play"

const woods = "realm-of-myr/valkarr-forest-trail"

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
    assert.equal(other?.id, "codex")
    assert.ok((await other.load()).dressing)
    assert.equal(playedLook(set)?.valkarr, undefined)
  }
})
