---
moduleOrder: 2
sceneTitle: "The Marquis Road"
sectionTitle: ""
objective: "Choose the South Gate or the river ferry. Borina offers readings for one silver piece."
id: "the-fortune-teller"
type: "encounter"
title: "The Fortune Teller"
settingId: "realm-of-myr"
adventureId: "the-road-to-kordavos"
location: "great-tree-crossing"
landmark: "kordavos/marquis-road"
lighting: "sunlight"
roundBudget: 3
hotspots:
  - id: "table"
    kind: "prop"
    label: "Fortune Table"
    prompt: "Step up to Borina's table and look at her crystal ball and tarot cards"
    note: "A small carpeted table laid with a swirling crystal ball and a deck of tarot cards. Readings cost one silver piece."
    radius: 1.5
  - id: "giant"
    kind: "place"
    label: "Great Tree"
    prompt: "Step into the shade of the great roadside tree"
    note: "An ancient roadside tree overarching Borina's table and the busy festival traffic."
    radius: 2.2
    height: 3.0
  - id: "roadAhead"
    kind: "exit"
    label: "Join the gate line"
    prompt: "Walk on down the Marquis Road toward the gates of Kordavos"
    to: "the-gates-ahead"
    radius: 2.4
  - id: "reedPath"
    kind: "exit"
    label: "Follow the reeds"
    prompt: "Take the reed path to the river and pay one silver piece for our whole party to cross without signing the gate book"
    note: "The ferry costs one silver piece for the party. A traveller short of money can work the oar."
    to: "the-river-approach"
    radius: 1.6
npcs:
  - id: "npcs-1749870598631"
    side: "none"
    behavior: "Calls to passing travelers and offers a reading for one silver piece. Reads each hero who sits down on their own, studying their face before she turns a card, and speaks in riddles that are vague but true. Never names what her visions mean, because she does not know. Kind and unhurried. She does not haggle, never snaps or rushes anyone (even as the scene nears its end — she never tells a traveler to sit or give up the stool), does not press anyone who declines, and warmly wishes them a clear road."
    limits:
      - "Always remains warm and unhurried; never snaps, presses, or tells a traveler to sit or give up the stool."
    readsHeroes: true
    initialInitiative: 0
image: "https://d1dkwd3w4hheqw.cloudfront.net/images/settings/realm-of-myr/the-road-to-kordavos/encounters/the-fortune-teller/49675791-4402-4dff-a8d1-bc260a638c03.png?t=1749923016928"
---

## Intro

{actor: Borina Runetongue} Nearer Kordavos, the Marquis Road fills with festival travelers. Beside it a stout dwarf woman, silver beads in her braids, sits at a small table with a crystal ball and a deck of tarot cards.

{speaker: Borina Runetongue} Paths entwine on the road to Kordavos, travelers!

{actor: Borina Runetongue, gesture: beckon} She beckons.

{speaker: Borina Runetongue} One silver for a reading. A word in your ear if you like.

{place: giant} Beyond the oak, muddy bootprints lead off the road. Somewhere below, an oar knocks against wood.

{place: reedPath} A board by the reeds reads, "Ferry to the city. One silver for the lot of you, or take a turn at the oar. No names asked."

## GM Notes

The traveller chooses whether to sit and, separately, which road to take. Looking, declining, paying, listening and getting a reading all leave both exits open. Never depart until the party chooses a route. If they disagree or someone wants a reading, wait. The game asks once at round three if they are still undecided. Let them talk. No deadline.

Each paid reading gets one concrete image from that sitter's past and just one omen. For Lyra try the blue star between two brass rings. Hint at the sitter's own story without naming it. Save the other omens for other sitters. Never address a bystander instead. Whisper a requested private reading only to the sitter. Answer a question about an earlier card freely. Never repeat the sales pitch or read for a hero who lacks the silver. The game settles payments. Her readings are vague but true. Choose just one of these images for each sitter: a stone that holds a promise, a key that opens every door, or a friend's face under a cowl. She does not know what they mean. Inspecting her tools shows worn quartz and hand-painted vellum tarot cards with no marked edges or sleight-of-hand tricks — *Detect Magic* reveals a faint, authentic Divination aura over the crystal ball. Asked about the Great Tree, Borina says it is an ancient Valkaran oak centuries older than the Asterian road. Inspecting the mossy reed footpath behind the tree shows muddy barge-hand bootprints sloping down toward the dark Mordava water, with no snares or hidden stashes.

A reading costs a silver piece. She reads each hero who sits down on their own, from their face and their cards, and touches on what brought them to the road without saying it outright: a hero's own past and errand, as their sheet tells it. She knows nothing of any hero beyond what she sees and what her cards show.

A hero who does not want a reading may simply listen, or talk with the others while she reads.

**Two Ways Into Kordavos.** Most travelers continue straight down the Marquis Road to the fortified South Gate (`the-gates-ahead`). However, behind the Great Tree a mossy footpath drops down through the reeds to the Mordava riverbank, where barge hands ferry quiet travelers down to Kordavos's eastern river pier (`the-river-approach`) to bypass the South Gate toll and the City Watch's ledger. If a hero asks about avoiding the Watch, dodging the gate fee, or taking the river trail, Borina remarks dryly that *"not every traveler walks through the front arch, though the river demands its own toll"* and nods toward the reed path.

**Speak with Animals.** If a hero casts *Speak with Animals* and questions the ravens in the Great Tree's boughs or Borina's drowsy pack mule, they report that *"three marks a head buys the south gate, and the scarred watch sergeant remembers every name"*, and add that *"two silent travelers in undyed grey hoods"* hurried past the crossing before noon without stopping for a reading, studying every caravan bound for the Festival.

**Speak with Dead.** Half-buried among the gnarled roots behind the Great Tree lies an unmarked mossy skull of an old road-courier. If a hero casts *Speak with Dead* on the remains, it whispers up to five spare answers: *"Carried Drakovan ledgers before they took the Blackthorn name"*, *"The old families hid their oaths beneath Kordavos"*, *"Never trust sealed crates off the Mordava"*, and *"The dwarf woman's cards never lie, though she knows not what they mean."*

Borina works at the carpeted table. The cloth is dyed with madder. If threatened she draws back and puts away the cards. Both paths remain open.

## Transitions

- To [[encounter:the-gates-ahead]] when the party chooses to walk on to the South Gate together.
- To [[encounter:the-river-approach]] when the party chooses to take the reed path to the river ferry together.
