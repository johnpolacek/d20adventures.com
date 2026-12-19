#!/usr/bin/env node
// Creates Buffer draft threads (saveToDraft: true) on X and Bluesky for a daily D20 Adventures update.
//
// Usage:
//   node --env-file=/Users/johnpolacek/Projects/johnpolacek-com-nextjs/.env.local \
//     .agents/skills/daily-code-update/scripts/buffer-draft.mjs payload.json
//
// payload.json shape:
//   {
//     "player": { "text": "...", "image": "https://...", "alt": "..." },
//     "twitter": [{ "text": "...", "image": "https://...", "alt": "..." }, ...],
//     "bluesky": [{ "text": "...", "image": "https://...", "alt": "..." }, ...]
//   }

import { readFile } from "node:fs/promises"

const BUFFER_API_URL = "https://api.buffer.com"
const key = process.env.BUFFER_API_KEY
if (!key) {
  console.error("Missing BUFFER_API_KEY. Pass --env-file=/Users/johnpolacek/Projects/johnpolacek-com-nextjs/.env.local")
  process.exit(1)
}

const file = process.argv[2]
if (!file) {
  console.error("Usage: buffer-draft.mjs <payload.json>")
  process.exit(1)
}

const payload = JSON.parse(await readFile(file, "utf8"))
// The optional player post is a separate draft, never a reply to the recap.
if (payload.player != null) {
  const { text, image, alt } = payload.player
  if (typeof text !== "string" || !text.trim() || text.length >= 280 || /^---$/m.test(text)) {
    throw new Error("player must be one standalone X post under 280 characters")
  }
  if (image && (!image.startsWith("https://") || !alt?.trim())) {
    throw new Error("player image needs an uploaded HTTPS URL and alt text")
  }
}

async function gql(query, variables = {}) {
  const res = await fetch(BUFFER_API_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ query, variables }),
  })
  const json = await res.json()
  if (!res.ok || json.errors?.length) {
    throw new Error(json.errors?.map((e) => e.message).join("; ") || `Buffer HTTP ${res.status}`)
  }
  return json.data
}

const orgId = (await gql("query { account { organizations { id } } }")).account.organizations[0]?.id
if (!orgId) throw new Error("No Buffer organization found")

const channels = (
  await gql(
    `query($input: ChannelsInput!) { channels(input: $input) { id name service displayName isDisconnected } }`,
    { input: { organizationId: orgId } }
  )
).channels

function toAsset(item) {
  if (!item.image) return []
  const img = { url: item.image }
  if (item.alt) img.metadata = { altText: item.alt }
  return [{ image: img }]
}

async function createDraft(service, items) {
  if (!items?.length) return null
  const channel = channels.find((c) => c.service === service && !c.isDisconnected)
  if (!channel) throw new Error(`No connected Buffer channel for service: ${service}`)

  for (let i = 0; i < items.length; i++) {
    const len = items[i].text.length
    if (len > 280) throw new Error(`${service} post ${i + 1} is ${len} chars (max 280)`)
  }

  const input = {
    channelId: channel.id,
    text: items[0].text,
    assets: toAsset(items[0]),
    mode: "addToQueue",
    schedulingType: "automatic",
    needsApproval: false,
    saveToDraft: true,
  }

  if (items.length > 1) {
    const thread = items.map((item) => ({
      text: item.text,
      assets: toAsset(item),
    }))
    input.metadata = service === "twitter" ? { twitter: { thread } } : { bluesky: { thread } }
  }

  const data = await gql(
    `mutation($input: CreatePostInput!) {
      createPost(input: $input) {
        __typename
        ... on PostActionSuccess { post { id status channelService text } }
        ... on MutationError { message }
      }
    }`,
    { input }
  )

  if (data.createPost.message) throw new Error(`${service}: ${data.createPost.message}`)
  return data.createPost.post
}

const results = {}
if (payload.player) results.player = await createDraft("twitter", [payload.player])
if (payload.twitter) results.twitter = await createDraft("twitter", payload.twitter)
if (payload.bluesky) results.bluesky = await createDraft("bluesky", payload.bluesky)

console.log(JSON.stringify(results, null, 2))
