---
moduleOrder: 36
sceneTitle: "Exploring the Mansion"
sectionTitle: "The Masquerade Ball"
objective: "Search the wine cellar before the song upstairs comes to an end."
id: "the-wine-cellar"
type: "encounter"
title: "The Wine Cellar"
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
settableFlags: ["mansion.foundArchives"]
hotspots:
  - id: "farRack"
    kind: "prop"
    label: "Ornate Far Wine Rack"
    prompt: "Inspect the sturdy ornate wine rack set against the furthest stone wall"
    note: "Investigation/Perception DC 15 spots scuff marks and a hidden bottle-latch concealing the warded vault door to the Drakovan archives (Thieves' Tools/Dispel Magic DC 15)."
    at: [0.0, -21.1]
    radius: 2.0
    height: 2.2
  - id: "eastCasks"
    kind: "place"
    label: "East Oak Barrels"
    prompt: "Duck behind the stacked oak casks on the east side before Clive and Mira come down"
    note: "Deep shadows between dusty casks offering cover to hide or eavesdrop on the sommelier."
    at: [1.5, -11.0]
    radius: 1.8
    height: 1.8
  - id: "westCasks"
    kind: "place"
    label: "West Wine Racks"
    prompt: "Check the vintage racks on the west wall near the 407 Dronis red"
    note: "Rows of dusty vintages including the 407 Dronis red Clive is hunting for the ballroom toast."
    at: [-1.5, -11.0]
    radius: 1.8
    height: 1.8
  - id: "stair"
    kind: "exit"
    label: "Stone Staircase Up"
    prompt: "Climb back up the narrow stone steps to the stairway hall"
    note: "Returns to the mansion's stairway hall."
    to: "through-the-halls"
    at: [0.0, 0.9]
    radius: 1.8
    height: 2.3
npcs:
  - id: "clive-stonebrook"
    side: "none"
    behavior: "Comes down the stairs with Mira after the party's first moves, hunting the 407 Dronis red for the toast. Fussy and impatient. Leaves once he has it. If he sees the vault open, papers taken, or guests where no guest should be, he swears he saw nothing and hurries up the stair with his bottle on his next turn, and does not come back."
    limits:
      - "Still on the stair in the round a hero first hears footsteps coming: that round, only footsteps and voices come closer, and no one in the cellar sees or speaks to him. He and Mira reach the bottom only after each hero has had one more action."
  - id: "mira-hearthstone"
    side: "none"
    behavior: "Flustered young servant trailing Clive with a notepad. Eager to get back upstairs and easily rattled. If she or Clive spots uninvited guests or an open vault without a successful bluff, she tries to bolt up the narrow stone stair for the house guard — unless physically blocked, grappled, or stopped by magic (Sleep, Charm Person, Command, Hold Person, etc.)."
    limits:
      - "Still on the stair in the round a hero first hears footsteps coming: that round, only footsteps and voices come closer, and no one in the cellar sees or speaks to her. She and Clive reach the bottom only after each hero has had one more action."
      - "Persuasion alone cannot talk her into ignoring an open vault or uninvited intruders, so if unobstructed and uncharmed she bolts for the stairs — but honor every mechanical hold (Sleep, Charm Person, Command, Grapple, or a hero physically blocking the narrow stair) normally."
secrets:
  - id: "hidden-alcove-latch"
    label: "Hidden Bottle-Latch Behind the Far Wine Rack"
    hotspotId: "farRack"
    detectDc: 15
    detectSkills: ["perception", "investigation"]
    revealsLockId: "vault-lock"
    revealsTrapId: "vault-lightning-ward"
    revealsFlag: "mansion.foundAlcove"
    summary: "Subtle scuff marks and a disguised wine-bottle latch slide the ornate rack aside to reveal the warded vault door to the Drakovan archives."
traps:
  - id: "vault-lightning-ward"
    label: "Vault Lock Lightning Ward"
    hotspotId: "farRack"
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
  - id: "vault-lock"
    label: "Drakovan Vault Door Lock"
    hotspotId: "farRack"
    dc: 15
    trapId: "vault-lightning-ward"
    keyItemIds: ["clive-cellar-key", "thaddeus-onyx-key"]
    witnessedBy: ["clive-stonebrook", "mira-hearthstone"]
    note: "Complex custom vault lock behind the far wine rack; warded with arcane lightning. Opens safely with Thaddeus's Onyx Key or Clive's Brass Cellar Master Key (bypassing the ward) or Thieves' Tools DC 15 once disarmed."
props:
  - id: "bottle-latch"
    label: "Disguised Wine-Bottle Latch"
    kind: "lever"
    hotspotId: "farRack"
    setsFlag: "mansion.foundAlcove"
    note: "A faded-label bottle in the far rack that slides the rack aside to expose the Drakovan vault door."
  - id: "drakovan-vault-door"
    label: "Drakovan Vault Door"
    kind: "door"
    hotspotId: "farRack"
    lockId: "vault-lock"
    keyItemIds: ["clive-cellar-key", "thaddeus-onyx-key"]
    trapId: "vault-lightning-ward"
    note: "Reinforced vault door guarding the Drakovan family archives."
  - id: "drakovan-archive-ledger"
    label: "Drakovan Family Archive Ledgers"
    kind: "book"
    hotspotId: "farRack"
    setsFlag: "mansion.foundArchives"
    readText: "The Drakovan archives trace House Blackthorn's rise before they took an Asterian name: secret pacts with smugglers, blackmail against rival merchants, and forged deeds seizing ancestral Valkaran lands."
    note: "Bound archival ledgers shelved inside the Drakovan vault."
pockets:
  - id: "clive-cellar-key"
    npcId: "clive-stonebrook"
    name: "Clive's Brass Cellar Master Key"
    kind: "key"
    keyForLockId: "vault-lock"
    dc: 14
    severity: "major"
    note: "An ornate brass key tucked in Clive's waistcoat pocket that fits the cellar's reinforced locks."
  - id: "clive-silver-brooch"
    npcId: "clive-stonebrook"
    name: "Blackthorn Staff Silver Brooch"
    kind: "pack"
    packEntry:
      id: "blackthorn-staff-brooch"
      kind: "custom"
      name: "Blackthorn Staff Silver Brooch"
      description: "A polished silver lapel brooch worn by senior Blackthorn house staff."
      valueCp: 500
    dc: 13
    severity: "petty"
traversal:
  - linkId: sliding-wine-rack
    secretId: hidden-alcove-latch
    propId: drakovan-vault-door
    lockId: vault-lock
    note: "Hidden behind the far wine rack until the bottle-latch is discovered and the Drakovan vault door is unlocked."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726777134645"
---

## Intro

A narrow stone staircase spirals down into the mansion's depths. The air grows cool and damp, and the sound of the ball fades.

At the bottom, a dim corridor leads to the wine cellar, stacked high with old oak barrels and dusty bottles.

## GM Notes

For the stage, record the settled scene fact `cellar-staff-here` only when Clive and Mira have reached the bottom, never for footsteps. On alarm replace it with `cellar-staff-gone` as Mira runs up first and Clive follows. Use their actor ids on their arrival and departure beats.

Allow the characters to plot out their first action, then faint footsteps and muted voices echo down the stone stairway (anyone with Passive Perception 10+ or listening hears them coming — no separate Perception roll required — giving each hero one action to hide, bluff or prepare before Clive and Mira reach the bottom).

**Staying together.** Keep the party moving through one wing at a time; a hero who wants to keep watch at the cellar stairs while companions check the racks does so honestly within the scene rather than being turned back by an invented servant.

**Aelindor's Song (shared 8-round mansion clock).** The cellar shares the same 8-round music clock as the rest of the mansion. Convey the passing time through the faint lyre vibrating down the stonework (rising mid-song, crescendoing near round 7, fading to applause at round 8; call Aelindor's instrument a lyre, never a harp). When the song finishes, **never auto-teleport the party upstairs** — give them one clear beat to slip back up to the ballroom (`the-speech`) or stay below risking a guard sweep (`Caught` → `the-speech`, or if they hold out in hiding past the speech, screams and alarm bells reach the stairwell → `death-to-the-murderer`).

**Caught.** If the house guard catches the adventurers anywhere below stairs or in the family's rooms, they do not march them about the house. They escort them straight up to the ballroom to answer to Lady Astrid (or the house steward if Astrid died), arriving just as Thaddeus takes the stage. Every eye turns to him, and the guards hold the adventurers at the edge of the crowd while he speaks.

Legacy stages:

### The Sommelier

The soft patter of footsteps echoes down the stone staircase, accompanied by muted voices. Emerging from the shadows of the upper mansion, the sommelier steps into view—a tall, wiry man with graying hair slicked back neatly, his sharp nose tilted upward as he descends. He wears the crisp, formal attire of the Blackthorn staff, a silver brooch gleaming on his lapel. His thin lips are pursed in mild irritation.

Behind him, a younger servant, shorter but stockier, hurries down the stairs carrying a small notepad and a faint sheen of sweat on her brow. Her round face is flushed from the heat of the ballroom above, and she looks far less composed than the sommelier.

"I told you, we need the 407 Dronis red for the toast," the sommelier snaps impatiently, his tone leaving little room for error. "It must be perfect." He scans the shelves as he enters, eyes narrowing.



There is limited time to make a decision: remain hidden among the barrels, attempt a distraction, or perhaps even bluff their way through the encounter by pretending to be servants or patrons inspecting the cellar.

If the players manage to have time to properly search the cellar, a DC 15 Investigation or Perception check finds the Hidden Alcove.

**Something amiss.** If Clive sees the vault open, papers taken, or guests where no guest should be without a convincing bluff or disguise, he swears he saw nothing and hurries up the stair with his bottle. Mira panics and tries to bolt up the narrow stone stair ahead of him for the house guard — persuasion alone won't talk her into staying, **but honor every mechanical hold normally**: *Sleep*, *Charm Person*, *Command* ("Halt!"), Grappling her, or a hero physically blocking the narrow staircase stops her until she breaks free (she does not teleport past a blocker or shake off a landed spell). If Mira escapes up the stair, the house guard reaches the cellar at the end of the next round and the Caught rule follows, unless the party leaves or hides first.

NPCs: Clive Stonebrook, Mira Hearthstone

### The Hidden Alcove

Row upon row of bottles line the dimly lit corners of the wine cellar, some covered in a fine layer of dust. Until a hero succeeds on the DC 15 Investigation or Perception check, the ornate wooden wine rack set against the furthest stone wall looks like any other dusty wine rack — do not describe it as paler, newer, sturdier, off-color, or scuffed before that check succeeds.

Upon a successful DC 15 Investigation or Perception check, this particular rack seems sturdier, its wooden frame slightly different in color as though newer than the rest. Upon closer examination, they discover that the rack doesn’t sit flush with the stone wall behind it. A faint, almost imperceptible seam runs along the edges, and the dust on the floor reveals subtle scuff marks near its base, as if it had been moved recently.

Further investigation reveals a hidden latch cleverly disguised as a wine bottle, its label faded and peeling. When the bottle is pulled, there’s a soft click, followed by a low rumbling sound as the entire wine rack shifts slightly. 

Slowly, the rack slides away from the wall on hidden tracks, revealing a narrow alcove behind it with a small, but heavily fortified vault door. In the center of the door is a complex lock mechanism of an unusual design—no simple keyhole, but rather an elaborate mechanism with several moving parts that interlock like a puzzle.

It’s clear that the lock has been custom-designed, crafted by a master locksmith—perhaps even with arcane assistance. The keyhole is lined with faint engravings, barely visible to the untrained eye, and small runes subtly glow when tampered with. This mechanism is a blend of mechanical precision and magical security.

**Using Thaddeus's Onyx Key (`thaddeus-onyx-key`) or Clive's Brass Cellar Master Key (`clive-cellar-key`) unlocks the vault door cleanly with no roll and bypasses the lightning ward.** Without a key, Detect Magic, or an Arcana/Perception check of DC 10 (only after the hidden rack is slid aside), shows a ward on the vault lock behind the far rack, newer than the house and set to strike whoever tampers with the lock. Disarming the ward takes Thieves' Tools or Dispel Magic (DC 15). Once the ward is disarmed, the mechanical puzzle-lock itself still holds the vault door shut and requires a separate Thieves' Tools check (DC 15) or *Knock* to open (studying the dead runes or lock plates yields no hidden shortcut or loose piece, though a companion may use the Help action or *Guidance* to assist the lockpick).

A failed disarm, or tampering with the lock unwarded, triggers it. If the trap is triggered, everyone at the lock makes a DC 15 Dexterity saving throw:

Without warning, an arc of blue lightning crackles and surges from the metal components, leaping out toward anyone standing near. The room is briefly illuminated by an arcane electrical discharge, casting long, jagged shadows on the walls.

A failed save is a painful burn, 1d4 lightning damage, and a success only a singe, with none. A protective spell cast before the lock is touched, such as Shield of Faith, gives the warded hero Advantage on the save. No one is carried off. The crack of the discharge carries, and the house guard comes at the end of the next round unless the party has gone.

### Archives of the Drakovan

As the vault door is opened, the air within the small chamber beyond feels cooler, stale as if it hasn’t been disturbed in years. Inside is a meticulously organized archive, the walls lined with shelves containing scrolls, ledgers, and bound volumes, all emblazoned with the sigil of a ‘Drakovan’ family

Here it seems, the secrets of this powerful house lie hidden, with records of ancient dealings, maps of forgotten lands, and documents of alliances that stretch back to a time before the Asterians arrived. The scent of old parchment fills the air, mingling with the faint smell of aged wine, creating an atmosphere thick with forgotten history.

The Drakovan archives reveal a darker history of the family, long before they rebranded themselves as the Blackthorn Clan to align with the Asterian settlers. The documents trace their rise to power and wealth through a series of corrupt dealings, shady alliances, and blackmail. The Drakovans were known to form secret pacts with smugglers and bandit groups, leveraging these alliances to undermine their rivals and seize control of key trade routes in the region. They also engaged in illegal land grabs, manipulating local leaders and using forged documents to claim ancestral Valkaran lands. These methods allowed them to amass considerable influence, all while keeping their actions hidden from the public eye.

The decision to rebrand as the Blackthorn family was a calculated move to cleanse their image and gain favor with the Asterians. However, the archives show that the Drakovans never fully abandoned their ruthless practices. 

These documents would be enough to bring down the entire clan faction should they be brought to the attention of the authorities and the public.

## Transitions

- To [[encounter:the-speech]] when the party chooses to head back to the ballroom or the house guard catches and escorts them there as Thaddeus takes the stage.
- To [[encounter:through-the-halls]] when the party climbs back up to the stairway hall.
- To [[encounter:death-to-the-murderer]] if the party stays hidden below after Aelindor's song ends and Thaddeus's speech finishes, hearing screams and alarm bells ring down the stairwell from the ballroom.
