// The prompt a new host pastes into an AI coding agent. It is kept short: the steps live in the guide it names
// (public/host.md), which the agent reads and follows. The playtest page gives it with no adventure named, and each
// adventure's page for its own adventure.

export const REPO = "https://github.com/johnpolacek/d20adventures.com"
export const HOST_GUIDE = "https://d20adventures.com/host.md"

export function hostPrompt(adventure?: string) {
  return `Help me host ${adventure ?? "my own game"} in D20 Adventures on this computer. I can play by myself or with friends who join from the web.

Follow ${HOST_GUIDE}. Fetch the raw file so you read all of it.`
}

/** The home page's prompt: the solo adventure, played alone in the desktop app. */
export function soloPrompt(adventure: string) {
  return `Help me host ${adventure} solo adventure from D20 Adventures on this computer.

Follow ${HOST_GUIDE}. Fetch the raw file so you read all of it.`
}
