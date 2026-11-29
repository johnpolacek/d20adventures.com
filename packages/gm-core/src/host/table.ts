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

// The host's app is seen at most every 30s (convex/hosting.ts), so this allows two missed beats, and a guest's clock
// some way off the server's.
export const HOST_ONLINE_MS = 90_000

/** Whether the host's app is open and running the game's GM. */
export const hostOnline = (adventure: { host?: { seenAt?: number } }, now = Date.now()) => Boolean(adventure.host?.seenAt && now - adventure.host.seenAt < HOST_ONLINE_MS)
