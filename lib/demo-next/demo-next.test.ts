import assert from "node:assert/strict"
import { test } from "node:test"
import { nextAdventureEmail } from "./email"
import { isHandheld } from "./handheld"
import { nextPage, nextPagePath } from "./pages"
import { EMAIL_LIMIT, mayEmail, viewSteps } from "./steps"

const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/19.0 Safari/605.1.15"

test("the device decides who gets the phone page, and an iPad is told from a Mac by its touch screen", () => {
  assert.equal(isHandheld("Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)"), true)
  assert.equal(isHandheld("Mozilla/5.0 (Linux; Android 16; Pixel 10)"), true)
  assert.equal(isHandheld(MAC, 5), true)
  assert.equal(isHandheld(MAC, 0), false)
  assert.equal(isHandheld("Mozilla/5.0 (Windows NT 10.0; Win64; x64)", 10), false)
  assert.equal(isHandheld(null), false)
})

test("a page view counts where it came from", () => {
  assert.deepEqual(viewSteps("ending"), ["continue", "page"])
  assert.deepEqual(viewSteps("email"), ["email-open", "page"])
  assert.deepEqual(viewSteps(undefined), ["page"])
  assert.deepEqual(viewSteps(["ending", "email"]), ["page"])
})

test("a player may send a few emails a day, not two at once", () => {
  const now = 1_000_000
  assert.equal(mayEmail(null, now), true)
  assert.equal(mayEmail({ count: 1, lastAt: now - 1000 }, now), false)
  assert.equal(mayEmail({ count: 1, lastAt: now - EMAIL_LIMIT.gapMs }, now), true)
  assert.equal(mayEmail({ count: EMAIL_LIMIT.perDay, lastAt: 0 }, now), false)
})

test("only an adventure with a page of its own has one, and the email escapes what it is given", () => {
  assert.ok(nextPage("realm-of-myr", "covert-cargo"))
  assert.equal(nextPage("realm-of-myr", "welcome-to-kordavos"), null)
  assert.equal(nextPagePath("realm-of-myr", "covert-cargo", "email"), "/settings/realm-of-myr/covert-cargo/continue?from=email")
  const { html, text } = nextAdventureEmail("A <b> Tale", "https://example.com/?a=1&b=2")
  assert.ok(!html.includes("<b>") && html.includes("?a=1&#38;b=2"))
  assert.ok(text.includes("https://example.com/?a=1&b=2"))
})
