---
moduleOrder: 11
sceneTitle: "The Docks"
sectionTitle: "The Investigation"
objective: "Get past the men at Warehouse 14 and learn what they are guarding."
id: "mystery-cargo"
type: "encounter"
title: "Mystery Cargo"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "warehouse-14"
landmark: "kordavos/warehouse-14"
lighting: "dim"
roundBudget: 4
hotspots:
  - id: "lockbox"
    kind: "prop"
    label: "Reinforced Lockbox"
    prompt: "Search the crates inside Warehouse 14 and open the reinforced lockbox"
    note: "A small reinforced lockbox with its key left in the lock, holding the Blackthorn manifest and harbor map."
    at: [-24.6, 8.4]
    radius: 1.5
    height: 1.4
  - id: "chainedCrate"
    requires:
      not:
        flag: { id: "oathStone.reachedKordavos", equals: false }
    kind: "prop"
    label: "Chained Oak Crate"
    prompt: "Examine the heavy iron-banded crate chained against the back wall"
    note: "If delivered by river, holds the carved Oath Stone of the First Clans; if lost upriver, the back wall holds only an empty bay."
    at: [-27.7, 9.1]
    radius: 1.8
    height: 1.8
  - id: "warehouse14"
    kind: "exit"
    label: "Out to the Quay"
    prompt: "Rush out of Warehouse 14 toward the crash and screams on the docks"
    note: "Exits the warehouse onto the quay once the drake breaks loose."
    to: "the-beast-escapes"
    at: [-18.6, 10.0]
    radius: 2.2
    height: 2.6
variants:
  - when:
      not:
        flag: { id: "oathStone.reachedKordavos", equals: false }
    gmNotes: "The chained crate arrived by river. Alaric and his men know the crew delivered it under orders to keep it shut. If asked by Speak with Dead, they can confirm delivery."
  - when:
      flag: "cargo.tally"
    gmNotes: "The manifest bears the same T.B. account as the tally at the pier. If a hero compares them, confirm the match without another check."
  - when:
      flag: { id: "oathStone.reachedKordavos", equals: false }
    gmNotes: "**Crate Lost Upriver (active world state):** The chained Oath Stone crate is NOT in Warehouse 14. Alaric says the Lady is in a fury over a crate lost upriver rather than Silas bringing it in, and the manifest lists the Oath Stone as due by river and not yet delivered."
npcs:
  - id: "scarface-alaric"
    behavior: "Cautious and untrusting, fiercely protective of his crew and territory, has a sharp tongue and quick wit. Surrenders as soon as his hired muscle is down or he is reduced to 5 hit points or fewer."
    limits:
      - "Surrenders immediately on his next turn once his thugs are down (0 HP) or he is at 5 HP or fewer; never shoots or attacks once outmatched or surrendered."
      - "Never takes up his weapon again once he surrenders."
  - id: "warehouse-thug"
    behavior: "Alaric's three hired bruisers armed with heavy maces (acting as one tough unit). Fight at his signal and break if he falls or surrenders."
locks:
  - id: "chained-crate-padlock"
    label: "Chained Oak Crate Padlock"
    hotspotId: "chainedCrate"
    dc: 15
    forceDc: 15
    note: "Heavy iron padlock holding the chains around the Oath Stone crate; opens to Thieves' Tools DC 15 or Athletics DC 15."
pockets:
  - id: "alaric-blackthorn-silver"
    npcId: "scarface-alaric"
    name: "Alaric's Blackthorn Silver Purse"
    kind: "copper"
    copper: 1200
    dc: 14
    severity: "petty"
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726351294262"
---

## Intro

Following the directions from the quay, the adventurers find Warehouse 14, a shed in a shadowed corner of the docks.

{actor: Alaric Fleyven} Men posing as workers watch the door. One, tall with a jagged scar, signals, and his companions draw heavy iron-bound maces from beneath their coats.

{speaker: Alaric Fleyven, delivery: demanding} Who’re you lot? Ain’t nothing here for you. Best be on your way before you find trouble you can’t walk away from.

## GM Notes

This encounter is a combat-focused scene that transitions into a discovery phase. Alaric and his 3 thugs will fight if the players don't leave immediately.

### The Warehouse Skirmish

- **Alaric** is a capable rogue. He uses the crates for cover and attempts to flank players.
- **The Thugs** are simple mercenaries hired by the Blackthorn Clan to guard this specific shipment.
- **The Environment:** The warehouse is filled with crates. These can be used as difficult terrain or cover. 

If Alaric is reduced to 5 hit points or fewer, he may try to flee or surrender in exchange for his life. He reveals he was told to hold the cargo until "the Lady" came for it (he was never given an exact hour — only told she sends word once the square quiets), and was paid in Blackthorn silver. He has never heard of Joran Antonov and denies knowing him if asked. He was never told her name and does not know it, but some other 'cowl-wearing freaks' have been sniffing around. Asked what they look like, he says: dark undyed cloaks with deep hoods, faces never shown, no badge or colours, and they move in twos at night and speak little. A surrendered Alaric is the heroes' prisoner. Alaric never takes up his weapon again once he surrenders. He lets it fall, reaches for nothing, and does as the heroes say for the rest of the scene. Taken outside, he slips away in the panic over the drake and is gone.

### The Discovery

Once the thugs are dealt with, the players can search the warehouse. Among crates of elven wine and silk, they find a small, reinforced lockbox with its key left in the lock. Inside is a **Manifest and Map**. Any hero who searches the shed finds the lockbox, and it opens with that key, no roll. If the shipment arrived, the chained crate's padlock opens to thieves' tools at DC 15, or Athletics DC 15 breaks the chain.

- **The Manifest:** Lists several artifacts from Old Valkara, including the "Key of Ilmarin" and the Oath Stone of the First Clans. The Key is missing.
- **Only if the shipment arrived.** If the crate is lost upriver, the bay is empty, there is no padlock or aura, and the following two details do not apply.
- **The Chained Crate:** Against the back wall stands an iron-banded oak crate hung with chain, far too heavy to shift. Its exterior shows wet river-rope scrapes, dark dock mud along the skids, and a broken wax shipping seal with the house crest scraped clean off — no name or destination is stamped on the wood. Inside is a great seat of carved stone. The manifest names it the Oath Stone of the First Clans, "brought by river, proven by an arcanist." A hero who saw it at the Mordava pier knows the crate on sight. Thalbern, if the story so far tells that Wollandora sent him, knows the stone seat as one of the relics taken from the elven vaults. If she named a key to him, he knows the missing Key as that one.
- **The Oath Stone's aura:** Detect Magic shows a strong, old enchantment on the seat and nothing else in the warehouse. An Arcana check of DC 20, or 20 or higher on the spell's check, tells its purpose: binding promises, loyalty and solemn vows. It does nothing when touched or sat in. Detect Evil and Good finds it neither hallowed nor desecrated.
- **The Map:** Shows a route through the Valkarr Forest with a mark on a ship currently docked at the far end of the harbor: *The Star of Faelendar*.

**Reaching the lockbox mid-fight.** A hero who pushes past the blades to the lockbox while they still fight does so on Athletics or Acrobatics DC 15.

**Bluffs and bribes.** A bluff, such as posing as a delivery, is Deception DC 15. It buys one round of talk and no look inside. Alaric takes no bribe. He is paid in Blackthorn silver and fears the Lady more.

**Intimidation.** A hero who beats DC 15 Intimidation, or shows Alaric he is outmatched, makes his thugs lower their maces. Persuasion DC 15, offering their lives and a way out, does the same. Alaric then surrenders as if at 5 hit points. Once his hired muscle (`warehouse-thug`) is down, Alaric is outmatched and surrenders immediately on his next turn. No watch comes to a whistle or shout.

**The Trigger:** As the players finish their search, a massive, bone-shaking crash echoes from the docks outside, followed by a scream that pierces the air. If the fight is still on at the end of its third round, the crash comes then instead. From the crash on, no one attacks or holds the door. The thugs drop their maces and run out at once, each for himself, Alaric surrenders, and the party has one round to search before the screams draw them out.

**Pace.** Close the scene at the end of the round after the crash, with every hero heading out toward the screams together. A hero still inside comes running. If no hero has opened the lockbox by then, a hero snatches it up on the way out, still shut. Alaric and any downed thug stay behind.

**Speak with Dead.** If Alaric or one of his hired blades is killed and a hero casts *Speak with Dead*, the corpse gives up to five terse, hollow answers from what it knew in life: *"paid in Blackthorn silver to watch the shed for the Lady"*, *"hooded freaks watched the dock last night"*, and *"the elf ship is the Star of Faelendar."*

**Approaches (Talk / Sneak / Fight) & Avoid Fight:** **Talk / Avoid Fight:** Bluff Alaric's crew as Blackthorn inspectors or intimidate/persuade them into securing the outer crate and standing down (Deception, Persuasion, or Intimidation DC 15), preventing the beast's escape and moving cleanly to `the-aftermath`. **Sneak / Avoid Fight:** Slip through the side loading loft (Stealth DC 14) to inspect the manifest without waking the guards. **Fight:** Engaging Alaric and the warehouse thugs settles the room by steel, though the commotion cracks open the outer cage (`the-beast-escapes`).

## Transitions

- To [[encounter:the-beast-escapes]] when the players head outside to investigate the crash, or the round after the crash ends.
- To [[encounter:the-aftermath]] when the party talks, bribes, or intimidates Alaric's crew into standing down and securing the outer wagon crate before the beast can smash free, avoiding the dockside rampage altogether.
