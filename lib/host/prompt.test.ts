import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { test } from "node:test"
import { HOST_GUIDE, hostPrompt, soloPrompt } from "../host-prompt"

const ROOT = resolve(import.meta.dirname, "../..")

test("hostPrompt returns the short single-line format with and without an adventure", () => {
  assert.equal(
    hostPrompt(),
    `Help me host an adventure from D20 Adventures on this computer. Fetch and read: ${HOST_GUIDE}`
  )
  assert.equal(
    hostPrompt("Covert Cargo"),
    `Help me host Covert Cargo from D20 Adventures on this computer. Fetch and read: ${HOST_GUIDE}`
  )
})

test("soloPrompt uses the same short single-line format for the home page solo adventure", () => {
  assert.equal(
    soloPrompt("The Midnight Summons"),
    `Help me host The Midnight Summons solo adventure from D20 Adventures on this computer. Fetch and read: ${HOST_GUIDE}`
  )
})

test("README.md and content/about.md stay in sync with hostPrompt()", () => {
  const expected = hostPrompt()
  for (const rel of ["README.md", "content/about.md"]) {
    const text = readFileSync(resolve(ROOT, rel), "utf8")
    assert.ok(text.includes(expected), `${rel} should include the canonical hostPrompt()`)
    assert.ok(!text.includes("Fetch the raw file"), `${rel} should not keep the old prompt wording`)
  }
})
