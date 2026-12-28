---
moduleOrder: 5
sceneTitle: "Evening Falls"
sectionTitle: "Arrival At Kordavos"
objective: "Settle in at the Dragonbone Inn and rest after the day’s excitement."
id: "the-dragonbone-inn"
type: "encounter"
title: "The Dragonbone Inn"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "dragonbone-inn"
landmark: "kordavos/dragonbone-inn"
mode: "exploration"
lighting: "bright"
hotspots:
  - id: "hearth"
    kind: "prop"
    label: "Hearth & Dragon Skull"
    prompt: "Inspect the dragon's skull mounted above the great stone hearth"
    note: "A roaring stone fireplace crowned by a huge, smoke-darkened dragon skull — the inn's namesake trophy from an old Valkaran hunt in the Northern Wilds."
    at: [-6.1, -0.5]
    radius: 1.5
    height: 3.1
  - id: "bar"
    kind: "prop"
    label: "The Bar"
    prompt: "Step up to the bar for drinks, supper, or tavern gossip"
    note: "Heavy oak bar counter lined with casks and mugs (ale 2 copper, wine 5 copper, stew 3 copper, beds upstairs 2 silver). Nearby, a scarred dockworker and a spectacled scholar lean by a barrel watching the party."
    at: [-0.4, -3.25]
    radius: 2.0
    height: 1.5
  - id: "bard"
    kind: "place"
    label: "Tavern Bard"
    prompt: "Listen to the bard playing his lute beside the fire"
    note: "A local minstrel sitting by the hearth, strumming old Valkaran ballads and festival songs."
    at: [-5.0, 2.3]
    radius: 1.2
    height: 1.9
  - id: "darkCorner"
    kind: "place"
    label: "Dark Corner Booth"
    prompt: "Study the hooded figures huddled in the dark corner"
    note: "Two hooded regulars hunched over low mugs — dock smugglers and card sharps whom Bram knows by face, not name, and leaves alone."
    at: [-5.4, -4.0]
    radius: 1.4
    height: 1.6
  - id: "backroomDoor"
    kind: "place"
    label: "Backroom Doorway"
    prompt: "Glance toward the doorway east of the bar leading into the backroom"
    note: "A narrow oak doorway east of the bar opening into a dim private backroom with a sturdy table for quiet meetings."
    at: [4.1, -5.15]
    radius: 1.1
    height: 2.2
  - id: "kitchen"
    kind: "place"
    label: "Kitchen Doorway"
    prompt: "Check the kitchen doorway behind the bar"
    note: "The darkened staff doorway behind the bar carrying the warm smell of roasting meat and tavern stew."
    at: [-3.95, -5.15]
    radius: 1.0
    height: 2.2
  - id: "stairs"
    kind: "place"
    label: "Stairs to the Rooms"
    prompt: "Ask Bram about the rooms upstairs for the night"
    note: "Timber stairs climbing to the upper guest rooms; Bram charges 2 silver a head with supper and breakfast."
    at: [6.45, 0.4]
    radius: 1.3
    height: 2.2
  - id: "frontDoor"
    kind: "place"
    label: "Front Door"
    prompt: "Check the heavy oak front door facing the evening street"
    note: "The inn's stout oak front door, closed against the dusk street outside."
    at: [0.6, 5.0]
    radius: 1.2
    height: 2.3
npcs:
  - id: "bram"
    side: "none"
    behavior: "Hearty and welcoming, with a knack for making everyone feel at home. A bed is 2 silver a head with supper and breakfast, ale 2 copper a mug."
    limits:
      - "Never changes a price and never haggles."
      - "Never puts a guest's room or drink on another patron's tab without that patron's explicit agreement."
merchants:
  - id: "bram-taproom"
    npcId: "bram"
    name: "The Dragonbone Inn"
    buys: []
    haggle: false
    stock:
      - kind: "custom"
        id: "room-for-the-night"
        name: "Room for the Night"
        description: "A bed upstairs for the night, with supper and breakfast included."
        priceCp: 20
        qty: 4
      - kind: "custom"
        id: "mug-of-ale"
        name: "Mug of Ale"
        description: "A hearty mug of Dragonbone tavern ale."
        priceCp: 2
        qty: 20
      - kind: "custom"
        id: "cup-of-wine"
        name: "Cup of Wine"
        description: "A cup of spiced Asterian red wine."
        priceCp: 5
        qty: 10
      - kind: "custom"
        id: "bowl-of-stew"
        name: "Bowl of Tavern Stew"
        description: "A hot bowl of roasted meat and root-vegetable stew."
        priceCp: 3
        qty: 10
      - kind: "equipment"
        id: "rations"
        qty: 10
      - kind: "equipment"
        id: "waterskin"
        qty: 4
      - kind: "equipment"
        id: "torch"
        qty: 10
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1725037898828"
---

## Intro

At sunset the party seeks lodging at the closest tavern, The Dragonbone Inn, known for its eclectic patrons and storied history.

Inside it is warm and smells of roasting meat.

{introduces: bard} A bard plays his lute.

The Festival crowd fills nearly every bench, merchants and travelers shoulder to shoulder, and a few suspicious figures huddle in dark corners.

{actor: bram} Bram, the burly innkeeper, squeezes through the crowd to greet the adventurers at the door, wiping his hands on his apron.

{speaker: bram, delivery: hearty} Welcome to the Dragonbone! The Festival has us packed to the rafters, but I'll not turn you away. There's a corner table just come free, and one room left upstairs if you don't mind sharing. Will it be the table, beds for the night, or both?

## GM Notes

**The welcome.** The scene opens just inside the front door. Bram has offered the corner table by the street windows and the last room upstairs, and waits for an answer. The heroes have not sat down, ordered or paid yet.
- The table costs nothing. When a hero takes it, Bram leads them over and sets down the first tray of drinks, in the same round.
- The last room has a bed for each of the company. They share it. Every other room is taken by Festival guests, and no coin gets a private one.
- A hero may take the table, a bed or both, or go straight to the bar or the hearth. Bram does not press them.

The heroes take lodging for the night here. They can talk over the festival and the clans' quarrel, and get to know each other. Allow some roleplay between the characters.

**Pace.** Give the party space to settle in, pay Bram for beds or supper, inspect the hearth, or talk over the day without cutting them off after a single round. The scarred dockworker and spectacled scholar do not come over while the company is still at the door with Bram. Once the heroes have settled somewhere and wrap up their tavern talk (or notice and approach the watchers by the bar), the two step over to them. Tell it in a sentence.

**Bram's prices.** These do not change. Bram says them when a hero asks, pays or looks for a bed, and does not keep repeating them. He does not haggle, so a hero who offers less gets the coin slid back with the price said again, and no roll.
- A bed upstairs: 2 silver a head for the night, with supper and breakfast.
- Ale: 2 copper a mug. Wine: 5 copper a cup. A bowl of stew: 3 copper.
- A guest who pays again for a bed already paid for gets the coin slid back: "You're settled." Bram answers every hero who puts coin down, in the same turn.
- Bram trades beds for coin only, not for work, healing or songs. He turns such an offer down kindly.
- The first tray of drinks is on the house, for the company that came through the Festival in one piece.

**Bram** knows the city's gossip but no secrets. He has heard of the clans' quarrel and says the Festival brings out the worst in the Blackthorns and the Valtors. The figures in the dark corners (`darkCorner`) are dock smugglers and card sharps. Bram knows them by face, not name, keeps out of their business, and says so. Two of them sit at cards for small stacks of silver. A hero may sit in: a hand costs 1 silver, and Insight or Sleight of Hand DC 13 doubles it. They play and say little, and have nothing to tell or sell. A picked pocket yields 3 silver and no paper. A hero caught at it is cursed loudly, and Bram gives one warning.

**The inn's landmarks & doors.**
- **Hearth & dragon skull (`hearth`):** A smoke-stained drake or young dragon skull hung over the stone mantel; local legend says an old Valkaran hunter slew it in the Northern Wilds generations ago, and Bram tells the tale proudly if asked. The hunter's name is long forgotten. A hero who looks the skull over sees, with no roll, one old split in the brow where a spear went in, and no carving or writing. Tell them in the same round. The skull's teeth are set fast in old bone and cannot be pried loose (an attempt draws stares and fails on Athletics DC 15 or higher, and Bram firmly refuses to let anyone damage or take pieces from his inn's trophy).
- **Tavern bard (`bard`):** Plays Valkaran ballads by the fire; cheerful and knows festival rumors, no secrets.
- **Doors (`frontDoor`, `backroomDoor`, `kitchen`, `stairs`):** The front door opens onto the evening street; the backroom doorway east of the bar leads to a dim private table, free tonight to any guest who asks Bram for it; the kitchen doorway is staff-only, and its one back door is barred at night; the stairs lead up to the guest rooms.
- **Watchers by the bar (`bar`):** If a hero notices or approaches the scarred dockworker and spectacled scholar leaning near the bar early, they raise a mug and wait for a quiet moment to step over (`an-unsolicited-opportunity`). A hero who listens in or reads their lips learns that they are sizing up the company: strangers, handy looking, not from here. They say nothing of what they want, carry no loose notes to hand over, pay for no hero's bed, and step back from any aggressive demand or spell at the bar until the room settles for a private talk (`an-unsolicited-opportunity`).

**Speak with Animals.** If a hero casts *Speak with Animals* and speaks with the inn's hearth cat or kitchen mice, they purr that *"the scarred dockhand and the ink-smelling scholar by the bar"* have been waiting all evening for capable newcomers to offer a quiet job, while *"the hooded folk in the dark corner smell of river tar and silver — better left alone."*

**Approaches (Talk / Sneak / Fight):** **Talk:** Chat with Bram at the bar for festival gossip, room keys, and news of local movers. **Sneak:** Slip quietly up the back stair or listen from a dim corner booth (Stealth DC 12) to size up the patrons. **Fight:** The Dragonbone Inn is a sanctuary; starting a fight here gets the party thrown onto the cobbles.

## Transitions

- To [[encounter:an-unsolicited-opportunity]] once the party settles in at their table (or approaches the watchers by the bar) and the scarred dockworker and spectacled scholar step over to speak with them.
