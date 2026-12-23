import assert from "node:assert/strict"
import { afterEach, test } from "node:test"
import { formatFeedbackEmail, notifyFeedback } from "./notify"
import type { FeedbackRecord } from "./store"

const savedEnv = {
  RESEND_API_KEY: process.env.RESEND_API_KEY,
  CONTACT_EMAIL: process.env.CONTACT_EMAIL,
  FEEDBACK_NOTIFY_EMAIL: process.env.FEEDBACK_NOTIFY_EMAIL,
  EMAIL_FROM: process.env.EMAIL_FROM,
}

afterEach(() => {
  for (const [key, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
})

const sampleRecord: FeedbackRecord = {
  id: "0000000000001-user_1-abc",
  createdAt: 1_700_000_000_000,
  userId: "user_1",
  source: "web",
  kind: "ending",
  message: "Loved the <tavern> scene & dice rolls!",
  rating: 4,
  bestMoment: "Rolling a nat 20",
  broke: "Nothing major",
  diagnostics: "trace...",
  screenshots: ["feedback/screenshots/user_1/2026-01-01/shot.jpg"],
  context: { adventure: "the-midnight-summons", empty: "" },
}

test("formatFeedbackEmail formats subject, body, escaped HTML, and admin link", () => {
  const email = formatFeedbackEmail(sampleRecord, { label: "player@example.com", email: "player@example.com" }, "https://d20adventures.com/")
  assert.equal(email.subject, "[D20 Feedback] Ending ★★★★☆ (web)")
  assert.match(email.text, /From: player@example\.com/)
  assert.match(email.text, /Screenshots: 1/)
  assert.match(email.text, /Diagnostics: attached/)
  assert.match(email.text, /adventure: the-midnight-summons/)
  assert.doesNotMatch(email.text, /empty:/)
  assert.match(email.text, /https:\/\/d20adventures\.com\/admin\/feedback/)
  assert.match(email.html, /Loved the &#60;tavern&#62; scene &#38; dice rolls!/)
})

test("notifyFeedback skips cleanly when Resend or recipient email is unconfigured", async () => {
  delete process.env.RESEND_API_KEY
  delete process.env.CONTACT_EMAIL
  delete process.env.FEEDBACK_NOTIFY_EMAIL

  let called = false
  const result = await notifyFeedback(sampleRecord, {
    fetchImpl: (async () => {
      called = true
      return new Response("ok")
    }) as typeof fetch,
    lookupSender: async () => ({ label: "user_1" }),
  })

  assert.deepEqual(result, { sent: false, reason: "unconfigured" })
  assert.equal(called, false)
})

test("notifyFeedback sends via Resend using CONTACT_EMAIL fallback and reply_to", async () => {
  process.env.RESEND_API_KEY = "re_test_123"
  process.env.CONTACT_EMAIL = "johnpolacek@gmail.com"
  delete process.env.FEEDBACK_NOTIFY_EMAIL
  delete process.env.EMAIL_FROM

  let capturedUrl = ""
  let capturedInit: RequestInit | undefined
  const result = await notifyFeedback(sampleRecord, {
    origin: "https://d20adventures.com",
    lookupSender: async () => ({ label: "player@example.com", email: "player@example.com" }),
    fetchImpl: (async (url, init) => {
      capturedUrl = String(url)
      capturedInit = init
      return new Response(JSON.stringify({ id: "email_1" }), { status: 200 })
    }) as typeof fetch,
  })

  assert.deepEqual(result, { sent: true })
  assert.equal(capturedUrl, "https://api.resend.com/emails")
  assert.ok(capturedInit?.signal instanceof AbortSignal)
  const payload = JSON.parse(String(capturedInit?.body)) as Record<string, string>
  assert.equal(payload.to, "johnpolacek@gmail.com")
  assert.equal(payload.reply_to, "player@example.com")
  assert.equal(payload.subject, "[D20 Feedback] Ending ★★★★☆ (web)")
})

test("notifyFeedback prefers FEEDBACK_NOTIFY_EMAIL over CONTACT_EMAIL", async () => {
  process.env.RESEND_API_KEY = "re_test_123"
  process.env.CONTACT_EMAIL = "contact@example.com"
  process.env.FEEDBACK_NOTIFY_EMAIL = "johnpolacek@gmail.com"

  let to = ""
  const result = await notifyFeedback(sampleRecord, {
    lookupSender: async () => ({ label: "user_1" }),
    fetchImpl: (async (_url, init) => {
      const payload = JSON.parse(String(init?.body)) as Record<string, string>
      to = payload.to
      assert.equal("reply_to" in payload, false)
      return new Response("{}", { status: 200 })
    }) as typeof fetch,
  })

  assert.deepEqual(result, { sent: true })
  assert.equal(to, "johnpolacek@gmail.com")
})
