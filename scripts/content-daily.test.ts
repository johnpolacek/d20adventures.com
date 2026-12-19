import assert from "node:assert/strict"
import test from "node:test"
import { pictures, playerItem } from "./content-daily"

const day = "2026-12-19"
const image = "https://d20-public.s3.us-east-1.amazonaws.com/images/updates/update-12-19-2026/fireball.webp"
const images = pictures(`<img src="${image}">
<img src="https://example.org/not-ours" alt="Foreign">
<img alt="Wollandora casts Fireball" src="${image}" width="1440" />`)

test("one unscheduled player draft carries the selected update image and alt text", () => {
  assert.equal(images.length, 1)
  const item = playerItem(day, { text: "What would you cast?", picture: 1 }, images, ["abcd123"])
  assert.equal(item?.slug, "player-2026-12-19")
  assert.equal(item.status, "draft")
  assert.deepEqual(item.schedule, {})
  assert.equal(item.asset, image)
  assert.equal(item.sections.find(s => s.name === "X")?.body,
    `What would you cast?\n[image: ${image}]\n[alt: Wollandora casts Fireball]`)
})

test("no match leaves clean text, and invalid posts never become threads", () => {
  const item = playerItem(day, { text: "A moment", picture: 3 }, images, [])
  assert.equal(item?.asset, "")
  assert.equal(item.sections.find(s => s.name === "X")?.body, "A moment")
  assert.equal(playerItem(day, null, [], []), undefined)
  for (const text of ["  ", "x".repeat(280), "a\n---\nb", "a\n[image: invented]", "Claude " + "x".repeat(272)]) {
    assert.equal(playerItem(day, { text, picture: null }, [], []), undefined)
  }
})
