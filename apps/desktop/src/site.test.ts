import assert from "node:assert/strict"
import { test } from "node:test"
import { isLocalSiteUrl, siteHostLabel } from "./site"

test("isLocalSiteUrl detects localhost and 127.0.0.1 invite and site URLs", () => {
  assert.equal(isLocalSiteUrl("http://localhost:3000"), true)
  assert.equal(isLocalSiteUrl("http://localhost:3000/settings/realm-of-myr/the-midnight-summons/abc"), true)
  assert.equal(isLocalSiteUrl("http://127.0.0.1:3058/settings/realm-of-myr/covert-cargo/abc?as=lyra"), true)
  assert.equal(isLocalSiteUrl("https://d20adventures.localhost/settings/realm-of-myr/covert-cargo/abc"), true)
  assert.equal(isLocalSiteUrl("https://d20adventures.com"), false)
  assert.equal(isLocalSiteUrl("https://d20adventures.com/settings/realm-of-myr/the-midnight-summons/abc"), false)
  assert.equal(isLocalSiteUrl(""), false)
  assert.equal(isLocalSiteUrl(null), false)
})

test("siteHostLabel formats site URLs cleanly for UI labels", () => {
  assert.equal(siteHostLabel("https://d20adventures.com"), "d20adventures.com")
  assert.equal(siteHostLabel("http://localhost:3000"), "localhost:3000")
  assert.equal(siteHostLabel("http://127.0.0.1:3058/path"), "127.0.0.1:3058")
  assert.equal(siteHostLabel(undefined), "d20adventures.com")
})
