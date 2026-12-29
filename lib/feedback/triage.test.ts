import assert from "node:assert/strict"
import { test } from "node:test"
import { assessmentSchema, change, isOpen, NEW, refOf } from "./triage"

const ready = assessmentSchema.parse({ status: "ready", type: "bug", severity: "high", confidence: "medium", summary: "A door stays shut", prompt: "Find why the door stays shut." })

test("a note goes from new to shipped", () => {
  const assessed = change(NEW, { do: "assess", assessment: ready }, 1)
  const started = change(assessed, { do: "start" }, 2)
  const fixed = change(started, { do: "fixed", commit: "abc123" }, 3)
  assert.equal(fixed.commit, "abc123")
  assert.equal(isOpen(fixed.status), true)
  assert.equal(isOpen(change(fixed, { do: "shipped" }).status), false)
})

test("a claimed note cannot be claimed or assessed again", () => {
  const started = change(change(NEW, { do: "assess", assessment: ready }), { do: "start" })
  assert.throws(() => change(started, { do: "start" }), /In Progress/)
  assert.throws(() => change(started, { do: "assess", assessment: ready }), /In Progress/)
  assert.throws(() => change(NEW, { do: "start" }), /New/)
})

test("reopening keeps the prompt and drops the old commit", () => {
  const fixed = change(change(change(NEW, { do: "assess", assessment: ready }), { do: "start" }), { do: "fixed", commit: "abc123" })
  const again = change(fixed, { do: "reopen" })
  assert.equal(again.status, "ready")
  assert.equal(again.commit, undefined)
  assert.equal(change(change(NEW, { do: "close", reason: "Praise" }), { do: "reopen" }).status, "new")
})

test("resolving closes an open note, keeps its commit, and can be undone", () => {
  assert.equal(change(NEW, { do: "resolve" }).status, "closed")
  const fixed = change(change(change(NEW, { do: "assess", assessment: ready }), { do: "start" }), { do: "fixed", commit: "abc123" })
  const resolved = change(fixed, { do: "resolve" })
  assert.equal(isOpen(resolved.status), false)
  assert.equal(resolved.commit, "abc123")
  assert.throws(() => change(resolved, { do: "resolve" }), /Closed/)
  assert.equal(change(resolved, { do: "reopen" }).status, "ready")
})

test("a fix that cannot be reproduced goes back to John", () => {
  const started = change(change(NEW, { do: "assess", assessment: ready }), { do: "start" })
  const held = change(started, { do: "needs-you", reason: "Could not reproduce it" })
  assert.equal(held.status, "needs-you")
  assert.throws(() => change(held, { do: "start" }), /Needs You/)
})

test("a ready note needs a prompt, and any other needs a reason", () => {
  const { prompt: _prompt, ...bare } = ready
  assert.equal(assessmentSchema.safeParse(bare).success, false)
  assert.equal(assessmentSchema.safeParse({ ...bare, status: "needs-you" }).success, false)
  assert.equal(assessmentSchema.safeParse({ ...bare, status: "closed", reason: "Praise" }).success, true)
})

test("a ref leaves out the player's account", () => {
  assert.equal(refOf("8299999999999-user_2abc-0f9e8d7c-1111-4222-8333-444455556666"), "0f9e8d7c")
})
