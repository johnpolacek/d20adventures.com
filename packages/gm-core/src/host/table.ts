// What a hosted game's players see of its table. The website's server reads it (lib/host/chat.ts, lib/host/server.ts),
// and so does the live table query a guest's browser follows (convex/watch.ts) and the page that shows it.

/** A line of table chat: who said it, and when. */
export type TableChatLine = { from: string; text: string; at: number }

/** A stored chat message as a line: the player's username, with their hero's name when they have one. */
export function tableChatLine(m: { username: string; characterName?: string; content: string; createdAt: number }): TableChatLine {
  return { from: m.characterName ? `${m.username} · ${m.characterName}` : m.username, text: m.content, at: m.createdAt }
}

/** How many of the latest lines a table shows. */
export const TABLE_CHAT_LINES = 50

// The host's app says it is open once a minute (convex/watch.ts hostBeat), so this allows two missed beats.
export const HOST_ONLINE_MS = 180_000

/** Whether a host heartbeat timestamp `seenAt` is fresh relative to `now`. */
export const hostSeenOnline = (seenAt: number | null | undefined, now = Date.now()): boolean => Boolean(seenAt && now - seenAt < HOST_ONLINE_MS)

/** Whether the host's app is open and running the game's GM. */
export const hostOnline = (adventure: { host?: { seenAt?: number } }, now = Date.now()) => hostSeenOnline(adventure.host?.seenAt, now)

/** Estimates `serverNow - clientNow` in ms using the request midpoint to cancel symmetric half-RTT. */
export function computeClockOffset(serverNow: number, beforeMs: number, afterMs: number): number {
  if (!Number.isFinite(serverNow) || !Number.isFinite(beforeMs) || !Number.isFinite(afterMs)) return 0
  return Math.round(serverNow - (beforeMs + afterMs) / 2)
}
