// What the decision lab shows: Covert Cargo's "The Transaction" at the moment the elves have gone and the GM asks Lyra
// what she does. The intro lines are the adventure's own. The round after them, the suggestions and the draft are
// written to the length the game makes, so each layout is judged with real weight in it.

export const IDS = {
  lyra: "lyra",
  poppen: "poppen",
  thalbern: "thalbern",
  silas: "npcs-1749181492795",
  reinhard: "npcs-1749163978757",
  aelar: "npcs-1749184389465",
  guard: "npcs-1749243869357",
} as const

export type StoryLine =
  | { key: string; kind: "narration"; text: string }
  | { key: string; kind: "speech"; speaker: string; text: string }
  // What the player's own hero said and did.
  | { key: string; kind: "player"; text: string }

export interface StoryGroup {
  title: string
  lines: StoryLine[]
}

export const EARLIER: StoryGroup = {
  title: "The Shipment",
  lines: [
    { key: "s1", kind: "speech", speaker: IDS.reinhard, text: "Ok, let’s get on with it then." },
    { key: "s2", kind: "narration", text: "The crate stays shut. Lyra must judge it by magic alone." },
    { key: "s3", kind: "player", text: "I kneel by the crate, set my palm flat on the lid and cast Detect Magic, reading for the school of whatever sleeps inside." },
    {
      key: "s4",
      kind: "narration",
      text: "The stone at the top of Lyra’s staff brightens. Through the planks she feels old abjuration, patient and heavy, wound around something older still. It is genuine. She nods.",
    },
    { key: "s5", kind: "speech", speaker: IDS.aelar, text: "Then we are agreed." },
  ],
}

export const NOW: StoryGroup = {
  title: "The Transaction",
  lines: [
    { key: "t1", kind: "narration", text: "Silas hands the sealed scrollcase to the elf." },
    { key: "t2", kind: "speech", speaker: IDS.silas, text: "As agreed." },
    { key: "t3", kind: "narration", text: "Aelar checks the black wax." },
    { key: "t4", kind: "speech", speaker: IDS.aelar, text: "The Circle is appreciative. They trust this partnership will prove fruitful for all involved." },
    { key: "t5", kind: "narration", text: "Aelar and his guard step off the boat and vanish into the trees." },
    {
      key: "t6",
      kind: "narration",
      text: "The lamp over the cabin door gutters. Reinhard has not moved from beside the crate, and he has not stopped watching Lyra. Silas lingers in the doorway with one hand on the frame, between her and the gangway.",
    },
    { key: "t7", kind: "speech", speaker: IDS.silas, text: "Well, scholar. You have seen what you came to see. Your fee waits in Kordavos, same as ours." },
    { key: "t8", kind: "speech", speaker: IDS.reinhard, text: "She’s looking at the crate again." },
  ],
}

// The lines read just before the GM asks: the narration phase steps through these, and they are what "recent" means.
export const RECENT_FROM = 4

// What the GM says after any reply, so a send goes somewhere.
export const ANSWER: StoryLine[] = [
  {
    key: "a1",
    kind: "narration",
    text: "Silas’s smile does not reach his eyes. He looks past Lyra to Reinhard, and the deck creaks as the big man shifts his weight.",
  },
  { key: "a2", kind: "speech", speaker: IDS.silas, text: "The seals are sound, scholar. You said so yourself." },
]

// The scene's objective, as the GM puts it to the hero.
export const ASK = "The elves are gone and the crate stays aboard. What does Lyra do?"

export const SUGGESTIONS = [
  {
    label: "Press Silas About the Fee",
    text: "I keep my voice even and ask Silas why my fee has to wait for Kordavos when the elves were paid here on the deck, and I watch his hands while he answers.",
  },
  {
    label: "Read the Crate Again",
    text: "I crouch by the crate as if checking the seals one last time and cast Detect Magic again, looking for whatever the Circle was so glad to leave behind.",
  },
  {
    label: "Walk for the Gangway",
    text: "I thank them both for the work, shoulder my satchel and walk for the doorway as though I expect Silas to step aside.",
  },
]

export const LONG_DRAFT =
  "I close my satchel slowly and keep my staff in my other hand. “Before we cast off, I would like one more look at the seals,” I say. “If the Circle paid in advance, I want to know what they think they bought.” While I talk I step around to the far side of the crate, so it sits between me and Reinhard, and I watch whether Silas moves to shut the door."

// Ask the GM: questions out of character, which do not use the hero's turn.
export const QUESTIONS = ["Can I reach the gangway?", "What do I know about the Circle?", "How heavy is the crate?"]
export const GM_ANSWER =
  "The gangway is four paces past Silas, and he fills the doorway. Lyra would have to get by him to reach it. Reinhard is close enough to grab her if she runs."
