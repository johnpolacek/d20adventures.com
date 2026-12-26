---
moduleOrder: 8
sceneTitle: "The Library"
sectionTitle: "The Investigation"
objective: "Search the Old Grand Library for word of Joran and the key he sought."
id: "the-old-grand-library"
type: "encounter"
title: "The Old Grand Library"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "old-grand-library"
landmark: "kordavos/old-grand-library"
mode: "exploration"
lighting: "bright"
settableFlags: ["library.covenantClue"]
factionEffects: ["house-valtor"]
hotspots:
  - id: "readingTable"
    kind: "place"
    label: "Main Reading Table"
    prompt: "Spread Joran's sketches and notes across the library reading table"
    note: "A broad candlelit oak table where Sister Danica invites visitors to examine texts and Joran's sketches."
    at: [-0.85, 5.6]
    radius: 1.8
    height: 1.4
  - id: "stacks"
    kind: "place"
    label: "Rare Text Stacks"
    prompt: "Browse the towering shelves of Old Valkaran histories and clan genealogies"
    note: "Ceiling-high shelves of parchment scrolls and histories of the March of Davos."
    at: [-1.5, -2.2]
    radius: 2.0
    height: 2.6
  - id: "archiveDoor"
    kind: "place"
    label: "Private Archives Door"
    prompt: "Inspect the carved oak door of Thyra leading down to the private archives"
    note: "Adorned with leaves and stars; Sister Danica unlocks it if the party shares their investigation."
    at: [0.0, -10.9]
    radius: 1.5
    height: 2.4
  - id: "archiveTable"
    kind: "prop"
    label: "Drakovan Records"
    prompt: "Examine the Drakovan and Old Valkaran scrolls laid out on the archive table"
    note: "Historical records revealing that the ruthless Drakovan line rebranded itself as House Blackthorn before the Asterians arrived."
    at: [-1.5, -15.5]
    radius: 1.6
    height: 1.4
  - id: "cabinet"
    kind: "prop"
    label: "Warded Glass Cabinet"
    prompt: "Inspect the locked glass reliquary cabinet in the private archives"
    note: "Holds Church reliquaries under an old Valkaran ward; nothing inside concerns Joran."
    at: [1.9, -15.6]
    radius: 1.4
    height: 2.0
  - id: "globe"
    kind: "prop"
    label: "Celestial Globe"
    prompt: "Look over the brass celestial globe near the library entrance"
    note: "An old Wayfinder navigational globe marking Kordavos, the Mordava, and Faelendar."
    at: [1.3, 8.6]
    radius: 1.3
    height: 1.8
  - id: "entrance"
    kind: "exit"
    label: "Leave the Library"
    prompt: "Thank Sister Danica and head out toward the Silver Serpent Tavern or the Kordavos Docks"
    note: "Exits the Old Grand Library — head to the Silver Serpent Tavern where Joran was bound (the-silver-serpent-tavern), or straight down to the Kordavos Docks (arrival-at-the-docks)."
    to:
      - "the-silver-serpent-tavern"
      - "arrival-at-the-docks"
    at: [0.0, 8.6]
    radius: 2.0
    height: 2.4
npcs:
  - id: "sister-danica"
    side: "none"
    behavior: "Calm, serene, commanding, understanding."
  - id: "eldrin-varokich"
    side: "none"
    behavior: "Keeps to the private archives below, out of sight, until a hero enters them. Then cautious and evasive, warning of dangerous truths."
    limits:
      - "Never steps out of the private archives or speaks until a hero has actually opened the archive door and crossed inside."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726275316858"
---

## Intro

The Old Grand Library stands beside the Church of Valkara, with arched ceilings, ivy-lined stone walls and stained glass of Valkaran saints.

Inside, towering shelves of rare texts climb toward the ceiling. The air smells of old parchment and candles.

{actor: sister-danica} A robed woman with braided dark hair steps from an alcove, a silver pendant of a tree and moon at her throat, the symbol of Thyra. She smiles warmly.

{speaker: sister-danica, delivery: soft with soothing authority} Welcome to the Grand Library. I am Sister Danica, a cleric of Thyra, the Wayfinder. You appear to be travelers in search of something beyond the ordinary. If you seek knowledge, I would be honored to assist you.

{actor: sister-danica, gesture: present} She gestures to a nearby table.

{speaker: sister-danica} The library holds many secrets, some ancient, some untamed. Let us explore the answers together.

## GM Notes

Sister Danica will assist the characters in their research but she is also watching them. She will be reporting their actions to her superiors.

If the party reveals the purpose of their investigation, Sister Danica will recommend they look in the private archives. She leads the whole party down together.

If asked about Joran, she will respond, “Joran Antonov? I have heard his name whispered among scholars and seekers alike. He was a passionate soul, always in search of the truth, especially about his father’s work. It is unfortunate he has gone missing. The library holds no recent records of him, but I do hope you find him safe.”

**Fixed facts.** Danica and Eldrin know only these. Beyond them, they say they do not know.
- Joran last came to the archives about ten days ago. He read the Drakovan records and his father's old notes on Valkaran keys and doors.
- He asked Eldrin about the Key of Ilmarin. Eldrin told him it is a legend and to let it lie.
- On his way out Joran said he was going to the Silver Serpent to meet someone. He did not say whom.
- The Blackthorns are the richest house in Kordavos. They run the city's trade through the harbor, and their warehouses line the docks. Neither knows anything of shipments, relics on the move or who has been moving them.
- The locked glass cabinet holds Church reliquaries under an old Valkaran ward. It stays shut, and nothing in it concerns Joran. Detect Magic shows the ward and faint auras on the relics.
- The library and archives stand on hallowed ground of Valkara. Detect Evil and Good finds nothing fiendish or undead.

**Joran's sketches.** Danica and Eldrin read them only as the morning's notes do: Valkaran and Elvish runes that name the Key of Ilmarin. Neither can read more of the code.

**The sealed letter.** If a hero carries a sealed letter for Danica, she breaks the seal and reads it at once. It comes from the Wayfinders of a far abbey. It asks her to watch for cowled strangers seeking old Valkaran relics, and to warn the Church if they come to Kordavos. She thanks the hero, shares that much, and knows nothing more. If the seal was broken, she notes it and says nothing else of it.

**Reporting the Oath Stone or Warehouse 14.** If a hero tells Sister Danica what they witnessed at the Mordava pier or Warehouse 14, she listens gravely and thanks them for warning the Church, noting that House Blackthorn maintains fortified counting houses along the river quay beyond the Church's reach.

**Pace.** Let the party finish consulting Danica, reading the private archives with Eldrin, and examining Joran's sketches without forcing them out on a timer. Once the party chooses where to head next, transition cleanly to `arrival-at-the-docks` (if heading for the docks/harbor) or `the-silver-serpent-tavern` (if heading for the Silver Serpent Tavern).

**Speak with Animals.** If a hero casts *Speak with Animals* and questions the churchyard ravens or pigeons roosting along the stained-glass ledges, they chatter that *"a pale young scholar smelling of wet ink and hurried steps"* left the library ten days ago heading straight down toward the Silver Serpent Tavern by the docks — and *"never walked back up the hill."*

Legacy stages:

### The Private Archives

In the quiet corridors of the Grand Library, Sister Danica leads the adventurers down a winding staircase, away from the main hall and toward a smaller, hidden chamber. The air grows cooler and more still as they descend, the flickering torchlight casting elongated shadows on the stone walls. Finally, they reach a thick wooden door adorned with intricate carvings of leaves and stars—the symbol of Thyra woven into its design.

"This," Danica says, her voice dropping to a whisper, "is the private archives. What you seek may be found here, but be prepared. The scrolls and tomes inside are not for the faint-hearted. They contain truths that can change the course of history."

She opens the door and steps back, her hand resting on the iron handle. The quiet hum of enchantments lingers in the air, a faint reminder that this room holds more than just ancient texts—it guards forgotten secrets that only the brave dare uncover.

### The Archivist

The air inside within the private archive is cool and still, thick with the scent of parchment and leather-bound tomes that have endured for centuries. Dim light filters through narrow stained-glass windows, casting colored patterns onto the floor made of worn stone. Towering bookshelves line the walls, filled with scrolls, manuscripts, and relics of the past.

In the center of the room stands an ancient reading table, where a few scattered documents lay, seemingly awaiting inspection. Along one side, a locked glass cabinet holds rare texts and artifacts, some gleaming faintly in the half-light.

From the shadows emerges an elderly man, the Archivist, his pale face framed by thin gray hair. He wears simple robes adorned with the symbol of Valkara, and a pair of spectacles hangs loosely around his neck. His keen eyes scan the adventurers, assessing their presence, before a small smile curls at his lips.

"Ah, welcome," he says, his voice low and steady, though there's an air of caution behind his tone. "You must be one of those seeking the lost knowledge of Valkara." He steps closer, his hands clasped behind his back as he gestures to the shelves around them. "There is much here that can enlighten, but some truths… well, some truths carry danger."

He leans in slightly, lowering his voice. "Word has it you’re asking questions. Dangerous questions about the recent troubles in Kordavos." His eyes flicker knowingly. "Be careful where you tread."

The archivist moves to the far corner, retrieving a set of scrolls and carefully placing them on the table. "These records… well, they aren’t easy to come by. They speak of dealings of old—agreements made in secret." He pauses, casting a glance toward the locked cabinet. "It would be wise to tread cautiously, friend. Many have vanished for much less."

He steps back, giving the adventurer a moment to absorb his words, leaving behind an aura of mystery and suspicion. "Should you need guidance, I am here. But remember—some knowledge is best left undisturbed."

The archived documents provided are historical records of a Drakovan family that operated as a prominent noble house holding significant influence over local trade and military affairs, often using alliances and shrewd diplomacy to expand their power. The records suggest a history of betrayals and manipulation, where the Drakovans undermined rival Valkaran houses to grow their influence at all cost. They are plain aged parchment with no hidden writing, scraped-away ink, or runes matching Joran's sketches.

The last of the records reveal that the Drakovan family rebranded itself as the House Blackthorn just in advance of Asterian involvement in the region.

If asked about Joran, the archivist will be evasive. “Joran… yes, he was here. His research into the old Valkaran ways brought him too close to things better left buried. His obsession with his father’s work led him down a dangerous path. If I may offer some advice, tread carefully if you wish to follow where he has gone.”

NPCs: Eldrin Varokich

**Approaches (Talk / Sneak / Fight):** **Talk:** Ask Sister Danica and Eldrin Varokich politely about Joran's research (Persuasion or Religion DC 13) to unlock restricted shelves. **Sneak:** Slip past the reading desk into the locked stacks (Stealth DC 14) while the clerks sort scrolls. **Fight:** Drawing weapons inside the sacred library brings temple wardens and ruins the party's standing with the Church.

**The main hall.** The brass globe by the entrance, the stained glass and the open stacks are only what they seem, worn by years of hands. Joran left no trace among them. His trail is in the archives and with Danica and Eldrin.

## Transitions

- To [[encounter:the-silver-serpent-tavern]] when the players leave the library to head for the Silver Serpent Tavern.
- To [[encounter:arrival-at-the-docks]] when the players leave the library to head straight for the docks or the harbor.
