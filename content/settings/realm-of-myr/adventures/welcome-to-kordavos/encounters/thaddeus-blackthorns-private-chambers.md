---
moduleOrder: 35
sceneTitle: "Exploring the Mansion"
sectionTitle: "The Masquerade Ball"
objective: "Search Thaddeus Blackthorn’s private chambers before the song below ends."
id: "thaddeus-blackthorns-private-chambers"
type: "encounter"
title: "Thaddeus Blackthorn’s Private Chambers"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "blackthorn-mansion"
landmark: "kordavos/blackthorn-mansion"
roundClock:
  id: "mansion-song"
  rounds: 8
  label: "Aelindor's Song"
mode: "exploration"
lighting: "dim"
settableFlags: ["mansion.foundJournal"]
hotspots:
  - id: "desk"
    kind: "prop"
    label: "Warded Mahogany Desk"
    prompt: "Inspect the mahogany desk and its rune-engraved locked drawer"
    note: "Arcana DC 10 or Detect Magic reveals a lightning ward (Thieves' Tools or Dispel Magic DC 15); inside lies Thaddeus's black-leather ledger detailing deals with the Circle of Faelendar."
    at: [0.0, -4.2]
    radius: 1.8
    height: 1.4
  - id: "cabinet"
    kind: "prop"
    label: "Glass Curio Cabinet"
    prompt: "Examine the glass cabinet holding gems, ornate daggers, and a carved Valkaran idol"
    note: "Displays priceless Valkaran relics alongside a +1 enchanted longsword hung on the wall."
    at: [-3.0, -7.0]
    radius: 1.5
    height: 2.0
  - id: "shelves"
    kind: "prop"
    label: "Sealed Letters & Scrolls"
    prompt: "Check the shelves of scrolls and letters bearing Blackthorn and Asterian crests"
    note: "Official correspondence between House Blackthorn and imperial contacts in Asteris."
    at: [-3.5, -4.2]
    radius: 1.6
    height: 2.2
  - id: "tapestry"
    kind: "place"
    label: "Heavy Wall Tapestry"
    prompt: "Pull back the heavy tapestry to check the hidden door behind it"
    note: "Conceals a small private study holding a narrow cot, washstand, and Asterian law books."
    at: [3.6, -6.6]
    radius: 1.6
    height: 2.4
  - id: "door"
    kind: "exit"
    label: "Out to the Corridor"
    prompt: "Slip quietly back out into the lavish corridor before the guards notice"
    note: "Returns to the upper corridor."
    to: "the-lavish-corridor"
    at: [-2.6, -0.9]
    radius: 1.6
    height: 2.3
variants:
  - when:
      flag: "cargo.caseStolen"
    gmNotes: "The payment never reached Aelar. The ledger lists the Drakovan seal as missing in transit, never paid. Nobody here knows who has it."
  - when:
      all:
        - notFlag: "cargo.paid"
        - notFlag: "cargo.caseStolen"
        - flag: "crate.reachedKordavos"
        - alive: "npcs-1749181492795"
    gmNotes: "The deal at the pier broke down unpaid before Aelar received the case, and Silas brought the seal back to Kordavos intact. Replace 'Paid with the old Drakovan seal' with 'Elves departed unpaid; Drakovan seal returned to Blackthorn vault.'"
  - when:
      all:
        - notFlag: "cargo.paid"
        - notFlag: "cargo.caseStolen"
        - any:
            - flag: { id: "crate.reachedKordavos", equals: false }
            - dead: "npcs-1749181492795"
    gmNotes: "Silas never paid Aelar and never returned from the pier. Replace 'Paid with the old Drakovan seal' with 'Drakovan seal missing in transit. Silas failed to return.'"
  - when:
      flag: { id: "crate.reachedKordavos", equals: false }
    gmNotes: "**Crate Lost Upriver (active world state):** In Thaddeus's black-leather ledger, the margin beside the Oath Stone entry reads: 'Lost at the pier — shipment never arrived. Find it.' instead of 'No loose ends. S.'"
  - when:
      flag: "crate.late"
    gmNotes: "**The crate came late (active world state):** In Thaddeus's black-leather ledger, the margin beside the Oath Stone entry reads: 'Fetched from the pier, a day late. Someone had it before us. Find out who.' instead of 'No loose ends. S.' It names nobody."
traps:
  - id: "desk-lightning-ward"
    label: "Mahogany Desk Lightning Ward"
    hotspotId: "desk"
    hidden: true
    detectDc: 10
    detectSkills: ["arcana", "perception"]
    detectMagic: true
    disarmDc: 15
    disarmTool: "thieves-tools"
    disarmSpell: "dispel-magic"
    trigger: "tamper"
    springOnFailedDisarm: true
    effect:
      save: "dex"
      dc: 15
      damage:
        dice: "1d4"
        type: "lightning"
        halfOnSuccess: false
      alertGuard: true
locks:
  - id: "desk-drawer-lock"
    label: "Thaddeus's Warded Desk Drawer"
    hotspotId: "desk"
    dc: 15
    forceDc: 15
    keyItemIds: ["thaddeus-onyx-key"]
    trapId: "desk-lightning-ward"
    note: "Intricate rune-lined lock guarding Thaddeus's black-leather ledger. Opens safely with Thaddeus's Onyx Key (bypassing the lightning ward), Thieves' Tools DC 15, or Strength/Athletics DC 15 (triggering the ward first if not disarmed)."
secrets:
  - id: "tapestry-hidden-door"
    label: "Hidden Study Behind the Wall Tapestry"
    hotspotId: "tapestry"
    detectDc: 13
    detectSkills: ["perception", "investigation"]
    summary: "Behind the heavy tapestry lies a narrow private study holding a cot, Asterian law books, and a concealed drawer with 25 gp in Blackthorn coin."
props:
  - id: "private-study-drawer"
    label: "Concealed Study Drawer"
    kind: "chest"
    hotspotId: "tapestry"
    note: "Inside the hidden study behind the heavy tapestry. Use loot only when a hero explicitly enters the study and searches or takes the coin."
    loot:
      - id: "thaddeus-study-coin"
        copper: 2500
  - id: "sword-case"
    label: "Wall-mounted sword case"
    kind: "chest"
    hotspotId: "cabinet"
    note: "Use loot only when a hero explicitly takes the sword. Examining it or opening the case leaves it here."
    loot:
      - id: "weapon-1-2-or-3"
        variant: "+1"
        base: "longsword"
  - id: "mahogany-desk-drawer"
    label: "Mahogany Desk Drawer"
    kind: "chest"
    hotspotId: "desk"
    lockId: "desk-drawer-lock"
    keyItemIds: ["thaddeus-onyx-key"]
    trapId: "desk-lightning-ward"
    setsFlag: "mansion.foundJournal"
    loot:
      - id: "thaddeus-desk-purse"
        copper: 1500
    note: "Rune-engraved locked drawer holding Thaddeus's black-leather ledger and 15 gp."
  - id: "blackthorn-ledger"
    label: "Thaddeus's Black-Leather Ledger"
    kind: "book"
    hotspotId: "desk"
    setsFlag: "mansion.foundJournal"
    readText: "Thaddeus's ledger tracks illicit Valkaran relic shipments acquired through a hidden faction in Faelendar — including the Oath Stone — and covert payments routed through Kordavos's dockside warehouses."
    note: "Encrypted black-leather account book kept inside Thaddeus's mahogany desk."
  - id: "private-study-door"
    label: "Private Study Door"
    kind: "door"
    hotspotId: "tapestry"
    note: "A narrow wooden door hidden behind the heavy wall tapestry, leading into Thaddeus's private study."
traversal:
  - linkId: tapestry-secret-door
    secretId: tapestry-hidden-door
    propId: private-study-door
    note: "Hidden behind the heavy wall tapestry until discovered."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726695978966"
---

## Intro

Thaddeus Blackthorn’s private chambers are grand but cold: dark wood, fine furniture, nothing personal.

An imposing mahogany desk holds stacks of papers, ledgers and maps. Behind it, a window looks out over moonlit Kordavos.

The shelves hold scrolls and sealed letters bearing the crests of prominent families, the Blackthorn and Asterian among them. A glass cabinet holds gems, ornate daggers and a small carved wooden idol of Valkaran origin.

A glass case on the wall holds a sword in a scabbard of Valkaran symbols. A second door hides behind a heavy tapestry.

## GM Notes

The ornate long sword is lightly enchanted to slightly increase accuracy and damage. Only a hero who explicitly takes the sword gets it. Resolve that as looting the sword case. The glass curio cabinet (`cabinet`) is latched with a simple brass clasp — unwarded and unlocked, opening quietly with no check — holding uncut trade gems, ornate ceremonial daggers, and a small carved wooden Valkaran idol (none magical, no key, and no hidden compartment). The shelves of scrolls and sealed letters bearing Blackthorn and Asterian crests hold only routine trade manifests, harbor tax receipts, and formal Asterian court greetings — nothing incriminating on the Key or the Oath Stone. The warded mahogany desk drawer holds Thaddeus's black-leather ledger and a pouch of 15 gp (`thaddeus-desk-purse`). The small study behind the tapestry holds a narrow cot, a washstand, a shelf of Asterian law books, and a concealed drawer with 25 gp in Blackthorn coin (only taken if a hero explicitly searches or takes it) — nothing of the Oath Stone or the Covenant.

**Staying together.** Keep the party moving through one wing at a time; a hero who wants to keep watch at the chamber door or brace the latch while companions search the desk does so honestly within the scene rather than being turned back by an invented servant.

**Aelindor's Song (shared 8-round mansion clock).** This study shares the same 8-round music clock as the rest of the mansion. Convey the passing time through Aelindor's lyre drifting up through the floorboards (rising mid-song, crescendoing near round 7, fading to applause at round 8). When the song finishes, **never auto-teleport the party downstairs** — give them one clear beat to slip back down to the ballroom (`the-speech`), duck into the hidden tapestry study, or hold out as guards sweep the corridor (`Caught` → `the-speech`, or if they stay hidden upstairs past the speech, screams erupt below → `death-to-the-murderer`). The upstairs guard patrol consists of two Blackthorn house guards (`guard`, 11 HP each); a well-timed *Sleep* spell or stealth evasion drops or bypasses them cleanly, letting the party slip down to the ballroom (`the-speech`).

**Caught.** If the house guard catches the adventurers anywhere upstairs or below stairs, they do not march them about the house or search it with them. They escort them straight down to the ballroom to answer to Lady Astrid (or the house steward if Astrid died), arriving just as Thaddeus takes the stage. Every eye turns to him, and the guards hold the adventurers at the edge of the crowd while he speaks.

Legacy stages:

### The Desk

The imposing desk in the center of the room is immaculately organized, with a few unremarkable ledgers and papers neatly arranged. However, a small but intricate lock built into one of the desk drawers hints at something more valuable hidden within.

Upon closer inspection, it’s clear that the lock has been custom-designed, crafted by a master locksmith—perhaps even with arcane assistance. The keyhole is lined with faint engravings, barely visible to the untrained eye, and small runes subtly glow when tampered with. This mechanism is a blend of mechanical precision and magical security.

The lock on Thaddeus's desk is no ordinary mechanism. **Using Thaddeus's Onyx Key (`thaddeus-onyx-key`, if lifted from his belt in `the-blackthorns`) unlocks the drawer immediately with no roll and suppresses the lightning ward cleanly.** Without the key, Detect Magic, or an Arcana check of DC 10, shows the ward. Disarming it takes thieves' tools or Dispel Magic, with a DC 15 check. Forcing or picking the drawer without the key or disarming the ward triggers the lightning ward first (and surviving the Dexterity save discharges the ward without unlocking the drawer yet). Once the ward is disarmed or spent, the lock opens to Thieves' Tools DC 15, Strength/Athletics DC 15 to smash or pry the bolt free, or a damaging spell aimed at the lock bolt (such as *Acid Arrow* or *Shatter*, which breaks the bolt open cleanly after the ward is gone, though loud spells alert the corridor guards). If the trap is triggered, everyone at the lock makes a DC 15 Dexterity saving throw:

Without warning, an arc of blue lightning crackles and surges from the metal components, leaping out toward anyone standing near. The room is briefly illuminated by an arcane electrical discharge, casting long, jagged shadows on the walls.

A failed save is a painful burn, 1d4 lightning damage, and a success only a singe, with none. A protective spell cast before the lock is touched, such as Shield of Faith, gives the warded hero Advantage on the save. No one is carried off. The crack of the discharge carries, and the house guard from the corridor does not reach the door until the end of the next round (never the same round the ward fires) unless the party has gone. If a hero braces or wedges the chamber door, it holds for one extra round (Athletics DC 15 to keep it shut) while the guards hammer outside — buying time to grab the ledger or slip into the study — before the guards either force it or the song below ends. The study door behind the tapestry has no bolt and is wedged the same way, once.

**Dealing with the patrol.** Guards who come to an alarm are not talked away: a bluff, or Thaddeus's borrowed face, is DC 20 and wins one round at most, while they send below to ask. *Fog Cloud* or darkness costs them one round of groping, and slipping past them in it is Stealth DC 12 for each hero. Once they stand face to face with a hero who neither fights nor gets away, they act that same round and the Caught rule follows. They gather every hero still upstairs, and leave no one behind.

If they manage to bypass the lock and trap, either through skilled hands or magic, the drawer slides open to reveal a single, finely bound ledger. The ledger’s cover is made of black leather, and inside, the entries are written in neat, flowing script, detailing secretive transactions between the Blackthorn family and the elves of the Valkarr Forest.

The records are precise, listing dates, shipments, and the exchange of valuable artifacts—ancient relics from Old Valkara, including weapons, trinkets, and objects of mysterious power. 

Among the listed items, one particular entry stands out: "The Key of Ilmarin, acquired through negotiation, to be delivered in secret."

A later entry reads: "The Oath Stone of the First Clans, bought of the Circle of Faelendar at the Mordava pier. Proven by an Asterian arcanist. Paid with the old Drakovan seal." If the payment case was stolen, replace “Paid with the old Drakovan seal” with “Drakovan seal missing in transit. Payment outstanding.” Beside it, in a different hand: "No loose ends. S." Where the active world state gives that note other words, use those. If the story so far tells that Lyra proved the crate, the entry also reads: "Arcanist's fee paid in full." She was never paid. The Blackthorns believe she was, and Silas kept it.

The ledger says nothing more of the Drakovan seal. Nothing in this scene tells what the seal is, why the elves wanted it, or who Drakovan was, and no one guesses at it aloud.

## Transitions

- To [[encounter:the-lavish-corridor]] when the party leaves the chambers for the hall outside.
- To [[encounter:the-speech]] when the party chooses to head back to the ballroom or the house guard catches and escorts them there as Thaddeus takes the stage.
- To [[encounter:death-to-the-murderer]] if the party stays hidden upstairs after Aelindor's song ends and Thaddeus's speech finishes, hearing screams and alarm bells erupt from the ballroom below.
