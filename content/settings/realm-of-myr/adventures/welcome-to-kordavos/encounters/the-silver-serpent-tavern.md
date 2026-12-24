---
moduleOrder: 9
sceneTitle: "The Silver Serpent Tavern"
sectionTitle: "The Investigation"
objective: "Find out whom Joran came to meet at the Silver Serpent Tavern."
id: "the-silver-serpent-tavern"
type: "encounter"
title: "The Silver Serpent Tavern"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "silver-serpent"
landmark: "kordavos/silver-serpent"
mode: "exploration"
lighting: "dim"
factionEffects: ["house-raskov"]
hotspots:
  - id: "bar"
    kind: "place"
    label: "Harron's Bar"
    prompt: "Step up to the scarred bar and order a drink from Harron"
    note: "Harron wipes glasses behind the bar. Coin or a firm push gets him talking about Silverhand and Joran."
    at: [2.9, -2.8]
    radius: 1.8
    height: 1.5
  - id: "dockworkers"
    kind: "place"
    label: "Dockworkers' Table"
    prompt: "Approach the table of weathered dockworkers hunched over their mugs"
    note: "Suspicious harbor hands who trade whispers about Silverhand, the Black Market, and cowl-wearers on the quay."
    at: [-2.0, -2.2]
    radius: 1.8
    height: 1.6
  - id: "seaMap"
    kind: "prop"
    label: "Carved Sea Map"
    prompt: "Inspect the weathered sea map carved into the tavern wall"
    note: "Shows the Mordava river mouth, Kordavos quay, and smuggling coves along the coast."
    at: [-1.4, -3.8]
    radius: 1.5
    height: 2.0
  - id: "quay"
    kind: "exit"
    label: "Out to the Docks"
    prompt: "Leave the Silver Serpent through the quay archway and head to the docks to find Loric"
    note: "Leads straight out to Kordavos Quay where dock foreman Loric Windrider works."
    to: "arrival-at-the-docks"
    at: [-0.4, -17.5]
    radius: 2.2
    height: 2.4
  - id: "door"
    kind: "exit"
    label: "To the Old Grand Library"
    prompt: "Step out the street door and head up toward the Old Grand Library"
    note: "Leads back up into the city toward the Old Grand Library to check Joran's scholarly trail."
    to: "the-old-grand-library"
    at: [-1.8, 4.9]
    radius: 1.6
    height: 2.3
npcs:
  - id: "harron"
    side: "none"
    behavior: "Gruff and closemouthed behind the bar. For coin or a hard push, says Joran was seen meeting Silverhand, who works the Black Market in the Lower Districts. In the same breath, adds the dock talk of a missing relic, a key, and cowl-wearers asking after it."
    limits:
      - "Gives his warning to move along once, never again."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726289298448"
---

## Intro

The Silver Serpent Tavern is dim and smells of seawater. Sailors, smugglers and other unsavory types fill the room, and a map of the sea is carved into one wall.

## GM Notes

Regardless of who the adventurers talk to, everyone in the establishment will be reluctant to talk.

**What the room knows.** For coin or a hard push, Harron or the dockworkers give all of these at once, before the warning to move along. They know nothing more.
- Joran Antonov was seen meeting Silverhand, a smuggler who works the Black Market in the Lower Districts.
- Someone cut open a noble house’s consignment off the elven ship a day or two back. Folk say an old relic was missing from it, a key of some kind.
- Cowl-wearers have been sniffing round the docks at night, asking after that shipment. Nobody knows who they are.
- The dock foreman, Loric Windrider, sees everything that comes off the boats. He drinks elsewhere.
- **Carved sea map & Joran's coded pages.** The carved sea map on the wall is an old decorative timber chart of the Mordava estuary and coastal shipping lanes, with no hidden panel, scratches, or match to Joran's symbols. Shown Joran's coded pages, Harron squints at the marks, shakes his head, and pushes them back — he is a barkeep, not a scholar, and does not recognize them.

**Leaving.** Give the party space to question Harron, talk with the dockworkers, or inspect the tavern without forcing them out on a timer. If they strike out with Harron, an observant dockworker may mutter that foreman Loric Windrider sees everything on the quay only if a hero pays a copper, buys a drink, or succeeds on a Persuasion, Intimidation, or Perception check — never volunteer Loric's name for free in the same breath as refusing for lack of coin or ale. Transition when the party chooses to head out to the docks (`arrival-at-the-docks`) or up to the Old Grand Library (`the-old-grand-library`).

**Speak with Animals.** If a hero casts *Speak with Animals* and questions the wharf rats scuttling under the tavern floorboards, they squeak for a crust of bread that *"the man with the cold silver hand"* met a nervous ink-smelling youth at the back booth, and, only if the tug arrived, that *"the whistling foreman on the quay"* watched men haul a chained stone box into Shed Fourteen.

Legacy stages:

### The Bartender

Behind the bar, a grizzled man with deep-set eyes and a scar running down his cheek methodically wipes down glasses. His gaze is sharp, missing nothing despite his slow, deliberate movements. He looks up as the adventurers approach, his expression unreadable but not unfriendly.

"What’ll it be?" he asks, his voice rough like gravel. It’s clear from his demeanor that he’s no stranger to those seeking more than just a drink at the Silver Serpent.

The bartender is a grizzled man named Harron, might provide minimal information at first—something vague about how “people who ask too many questions here tend to disappear.” If the adventurers press further, either by offering coin or leveraging intimidation/persuasion, they’ll hear that Joran was seen meeting with a smuggler known as Silverhand in the Lower Districts. He operates in an area known only as the Black Market.

Said once, when he has given what he knows: “Now ye best move along. There be eyes and ears everywhere.”


### The Dockworkers

The Silver Serpent’s dimly lit common room hums with quiet conversation as a few groups of dockworkers sit hunched over mugs of ale at wooden tables. Their rough, weather-beaten faces and calloused hands speak of hard labor on the docks, and their eyes are sharp, ever watchful of their surroundings. As the adventurers approach, a few heads turn, and the quiet chatter softens to murmurs.

One of the men, a burly figure with a patchy beard and arms thick with muscle, leans back in his chair and takes a long swig of his drink before locking eyes with the newcomers. He exchanges a glance with his companions, who continue to drink in silence, their expressions guarded.

“What’s your business here, strangers?” he finally asks, his voice gruff and tinged with suspicion. His tone makes it clear that outsiders don’t usually mingle with the regulars here, and any intrusion will need to be handled carefully.

If the adventurers press further, either by offering coin or leveraging intimidation/persuasion, they’ll hear about Silverhand, a prominent operator in the Lower Districts, in an area known only as the Black Market.

If Harron has not already warned them, the dockworker says it once: “If ye have any sense, ye best be moving along now.” No one repeats a warning to move along.

**Approaches (Talk / Sneak / Fight):** **Talk:** Buy a round and coax Harron into talking about Joran's secret meeting (Persuasion or Intimidation DC 13). **Sneak:** Slip into a shadowed booth near the bar (Stealth DC 13) to overhear dockside rumors before approaching Harron. **Fight:** Picking a brawl in Harron's tavern empties the room of witnesses and sends the party out with no answers.

## Transitions

- To [[encounter:arrival-at-the-docks]] when the players leave the tavern for the docks to ask after the missing shipment, the cowl-wearers, or Loric Windrider.
- To [[encounter:the-old-grand-library]] when the players decide to follow up on Joran's scholarly background at the Old Grand Library before heading to the docks.
