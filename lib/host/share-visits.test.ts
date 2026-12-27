import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { isBotUserAgent, referrerHost } from "./share-visits-helpers"

describe("share-visits helpers", () => {
  it("filters common crawlers and social link unfurlers", () => {
    assert.equal(isBotUserAgent("Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)"), true)
    assert.equal(isBotUserAgent("Twitterbot/1.0"), true)
    assert.equal(isBotUserAgent("Slackbot-LinkExpanding 1.0"), true)
    assert.equal(isBotUserAgent("curl/8.7.1"), true)
    assert.equal(
      isBotUserAgent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15"),
      false
    )
    assert.equal(isBotUserAgent(null), false)
  })

  it("extracts external referrer hostnames and ignores self-referrals", () => {
    assert.equal(referrerHost("https://x.com/john/status/12345"), "x.com")
    assert.equal(referrerHost("https://discord.com/channels/1/2"), "discord.com")
    assert.equal(referrerHost("https://d20adventures.com/hosting"), undefined)
    assert.equal(referrerHost("https://www.d20adventures.com/play/abc"), undefined)
    assert.equal(referrerHost("http://localhost:3000/"), undefined)
    assert.equal(referrerHost("not-a-url"), undefined)
    assert.equal(referrerHost(null), undefined)
  })
})
