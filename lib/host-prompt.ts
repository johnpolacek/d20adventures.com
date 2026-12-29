// The prompt a new host pastes into an AI coding agent. It is kept short: the steps live in the guide it names
// (public/host.md), which the agent reads and follows. The playtest page gives it with no adventure named, each
// adventure's page names that adventure, and the home page names the solo adventure. The home page opens with a prompt
// that only asks about hosting, for someone not ready to have an agent install anything.

export const REPO = "https://github.com/johnpolacek/d20adventures.com"
export const HOST_GUIDE = "https://d20adventures.com/host.md"

export function hostPrompt(adventure?: string) {
  return `Help me host ${adventure ?? "an adventure"} from D20 Adventures on this computer. Fetch and read: ${HOST_GUIDE}`
}

/** The page after the web demo: play the next adventure alone, in the desktop app. */
export function continuePrompt(adventure: string) {
  return `Help me play ${adventure} from D20 Adventures on this computer, on my own. Fetch and read: ${HOST_GUIDE}`
}

/** The home page's first prompt: learn how hosting works. The guide tells the agent to run nothing until asked. */
export function learnPrompt() {
  return `Tell me about hosting an adventure from D20 Adventures on this computer. Fetch and read: ${HOST_GUIDE}`
}

/** The home page's second prompt: the solo adventure, played alone in the desktop app. */
export function soloPrompt(adventure: string) {
  return hostPrompt(`${adventure} solo adventure`)
}
