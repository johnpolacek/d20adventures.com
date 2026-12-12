---
moduleOrder: 2
sceneTitle: "The Marquis Road"
sectionTitle: ""
objective: "Have your fortune read, or press on toward the gates of Kordavos."
id: "the-fortune-teller"
type: "encounter"
title: "The Fortune Teller"
settingId: "realm-of-myr"
adventureId: "the-road-to-kordavos"
location: "great-tree-crossing"
landmark: "kordavos/marquis-road"
lighting: "sunlight"
roundBudget: 2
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
    label: "On to the South Gate"
    prompt: "Walk on down the Marquis Road toward the gates of Kordavos"
    to: "the-gates-ahead"
    radius: 2.4
npcs:
  - id: "npcs-1749870598631"
    side: "none"
    behavior: "Calls to passing travelers and offers a reading for one silver piece. Reads each hero who sits down on their own, studying their face before she turns a card, and speaks in riddles that are vague but true. Never names what her visions mean, because she does not know. Kind and unhurried. She does not haggle, does not press anyone who declines, and wishes them a clear road."
    readsHeroes: true
    initialInitiative: 0
image: "https://d1dkwd3w4hheqw.cloudfront.net/images/settings/realm-of-myr/the-road-to-kordavos/encounters/the-fortune-teller/49675791-4402-4dff-a8d1-bc260a638c03.png?t=1749923016928"
---

## Intro

{actor: Borina Runetongue} Nearer Kordavos, the Marquis Road fills with festival travelers. Beside it a stout dwarf woman, silver beads in her braids, sits at a small table with a crystal ball and a deck of tarot cards.

{speaker: Borina Runetongue} Paths entwine on the road to Kordavos, travelers!

{actor: Borina Runetongue} She beckons.

{speaker: Borina Runetongue} Some lead to fortune, others to ruin. Fate whispers to those who listen. For a price, of course.

## GM Notes

Her readings are vague but true. Whatever else she tells them, she may see three things waiting in Kordavos: a stone that holds a promise, a key that opens every door, and a friend's face under a cowl. She does not know what they mean.

A reading costs a silver piece. She reads each hero who sits down on their own, from their face and their cards, and touches on what brought them to the road without saying it outright: a hero's own past and errand, as their sheet tells it. She also reads paths that run together, and may tell the heroes that theirs have crossed for a reason. She knows nothing of any hero beyond what she sees and what her cards show.

A hero who does not want a reading may simply listen, or talk with the others while she reads.

## Transitions

- To [[encounter:the-gates-ahead]] when After the players have their fortune read or if they decide not to have their fortune read.
