import assert from "node:assert/strict"
import test from "node:test"
import { compileAdventureSourceTree } from "./compiler"
import type { SourceFile } from "./types"

const file = (path: string, content: string): SourceFile => ({ path, content, hash: `h-${path}` })

function found(intro: string, front = "") {
  const artifacts = compileAdventureSourceTree(
    [
      file("adventure.md", "---\nid: test-hidden\ntype: adventure\ntitle: Test\nsettingId: realm-of-myr\nstartEncounter: pier\npremadeCharacters:\n  - poppen\n---\n"),
      file("encounters/pier.md", `---\nid: pier\ntype: encounter\ntitle: Pier\nsettingId: realm-of-myr\nadventureId: test-hidden\nmode: exploration\n${front}---\n## Intro\n${intro}\n`),
    ],
    { mode: "publish", contentVersion: "1" }
  )
  return artifacts.validationReport.findings.filter((finding) => finding.code === "encounter.startsHidden").map((finding) => `${finding.severity}: ${finding.message}`)
}

test("an intro that tells a hero hiding must say they start hidden", () => {
  const told = "A river pier at dusk.\n\n{hero: poppen} Poppen hides in the brush above the bank."
  const missing = found(told)
  assert.equal(missing.length, 1)
  assert.match(missing[0], /^error: The intro tells poppen hiding/)
  assert.deepEqual(found(told, "startsHidden: [poppen]\n"), [])
  assert.deepEqual(found(told, "startsHidden: []\n"), [], "an empty list says an earlier roll decides it")
})

test("a hidden thing, or a hero who is not hiding, needs nothing", () => {
  assert.deepEqual(found("A hidden pier lies below.\n\n{hero: poppen} Poppen walks down to the water."), [])
})

test("startsHidden names a hero of the adventure", () => {
  const wrong = found("A pier.", "startsHidden: [popen]\n")
  assert.equal(wrong.length, 1)
  assert.match(wrong[0], /"popen"/)
})
