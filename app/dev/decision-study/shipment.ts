// Lyra's side of the intro in covert-cargo/encounters/the-shipment.md.
// The hidden heroes' private paragraphs do not belong in her history.
export const story = [
  { text: "A river boat bound for Kordavos lies moored at a hidden pier on the Mordava." },
  {
    text: "Lyra stands before the crate. Her task: confirm by magic that the Valkaran artifact is genuine, then nod. She is paid well, and better for her silence.",
  },
  { text: "She came to see Faelendarian elves and a Valkaran relic firsthand." },
  { text: "She barely knows her escorts. Reinhard, big and gruff, runs security. Silas, slender and quiet, recruited her at the Grand Library." },
  { text: "The cabin door opens. A tall elf in dark clothes steps out. A second elf, a spearman, watches from the stern." },
  { text: "The elf steps to the crate." },
  { speaker: "Aelar", text: "You have the arrangement?" },
  { text: "Silas glides from the shadows by the door." },
  { speaker: "Silas", text: "I have it here, Aelar." },
  { text: "He draws a scrollcase sealed in black wax with the mark of the Blackthorn clan." },
  { speaker: "Aelar", text: "Very well. The shipment is ready for your specialist’s inspection." },
  { text: "Reinhard nods at Lyra." },
  { speaker: "Reinhard", text: "Ok, let’s get on with it then." },
  { text: "The crate stays shut. Lyra must judge it by magic alone." },
]

export const sample =
  "“A moment, Reinhard. Unless you’d like to put your name to my verdict?”\n\nI crouch beside the crate and cast Detect Magic. I want to trace the edges of the aura without touching the iron bands. Before I give Silas so much as a nod, I glance up to see which of them is watching my hands."

// Scripted examples shaped like PromptCard's short labels and editable replies.
export const ideas = [
  {
    label: "Trace the magic",
    text: "I ask Reinhard to step out of the lamplight, then cast Detect Magic. I follow the shape of the enchantment through the lid, trying to tell whether it clings to the iron bands or to something deeper inside the crate.",
  },
  {
    label: "Question Aelar",
    text: "“Before I stake my reputation on this, tell me what you think I’m going to find.” I look past Reinhard to Aelar and wait, giving him no hint of what I already know about Valkaran relics.",
  },
  {
    label: "Study the seal",
    text: "I lean over the crate as if I’m inspecting the lock. While everyone’s eyes are on the lid, I study the black wax on Silas’s scrollcase. Do I recognize the mark from my time at the Grand Library?",
  },
]
