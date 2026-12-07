import assert from "node:assert/strict"
import { afterEach, test } from "node:test"
import { siteOrigin } from "./origin"

const prevAppUrl = process.env.NEXT_PUBLIC_APP_URL

afterEach(() => {
  if (prevAppUrl === undefined) delete process.env.NEXT_PUBLIC_APP_URL
  else process.env.NEXT_PUBLIC_APP_URL = prevAppUrl
})

test("siteOrigin uses the request loopback port when NEXT_PUBLIC_APP_URL is a loopback default", () => {
  process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000"
  assert.equal(siteOrigin(new Request("http://localhost:3001/api/desktop/host")), "http://localhost:3001")
  assert.equal(siteOrigin(new Request("http://127.0.0.1:3058/api/desktop/host")), "http://127.0.0.1:3058")
})

test("siteOrigin preserves non-loopback NEXT_PUBLIC_APP_URL (production, self-hosted, worktree)", () => {
  process.env.NEXT_PUBLIC_APP_URL = "https://d20adventures.com/"
  assert.equal(siteOrigin(new Request("http://127.0.0.1:3000/api/desktop/host")), "https://d20adventures.com")

  process.env.NEXT_PUBLIC_APP_URL = "https://branch.d20adventures.localhost"
  assert.equal(siteOrigin(new Request("http://localhost:4321/api/desktop/host")), "https://branch.d20adventures.localhost")
})

test("siteOrigin falls back to request origin when NEXT_PUBLIC_APP_URL is unset", () => {
  delete process.env.NEXT_PUBLIC_APP_URL
  assert.equal(siteOrigin(new Request("http://localhost:3005/api/desktop/host")), "http://localhost:3005")
})
