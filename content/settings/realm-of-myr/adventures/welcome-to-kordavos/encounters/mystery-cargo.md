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
mode: "exploration"
lighting: "dim"
settableFlags: ["crate.password"]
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
        flag: { id: "crate.reachedKordavos", equals: false }
    kind: "prop"
    label: "Chained Oak Crate"
    prompt: "Examine the heavy iron-banded crate chained against the back wall"
    note: "If delivered by river, holds the carved Oath Stone of the First Clans, sealed by an Arcane Lock whose password is on the manifest; if lost upriver, the back wall holds only an empty bay."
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
        flag: { id: "crate.reachedKordavos", equals: false }
    gmNotes: "The chained crate arrived by river. Alaric and his men know the crew delivered it under orders to keep it shut. If asked by Speak with Dead, they can confirm delivery."
  - when:
      all:
        - not:
            flag: { id: "crate.reachedKordavos", equals: false }
        - any:
            - alive: "npcs-1749163978757"
            - alive: "npcs-1749181492795"
    gmNotes: "**Silas and Reinhard (active world state):** The Blackthorn men sent to the pier for the crate guard it with Alaric, in place of his hired blades. Only those of the two in the scene's cast are here. If either died at the pier, he is gone and Alaric is short a man. No `warehouse-thug` is present. Wherever these notes speak of the thugs, hired muscle or hired blades, read these two."
    skipNpcs: ["warehouse-thug"]
  # Nobody came back from the pier, so the house has hired hands for the door.
  - when:
      all:
        - not:
            flag: { id: "crate.reachedKordavos", equals: false }
        - dead: "npcs-1749163978757"
        - dead: "npcs-1749181492795"
    intro: |
      His three hired blades spread out behind him, heavy iron-bound maces in their hands.
    gmNotes: "**Silas and Reinhard are dead (active world state):** They died at the pier and are not here. Alaric's three hired thugs stand with him. He was told only that the two men who should have had this watch are not coming back."
  - when:
      flag: "crate.late"
    gmNotes: "**The crate came late (active world state):** Blackthorn's men had to fetch it from the hidden pier, and it came in before sunrise today. It is here, chained and still sealed. Alaric knows that it was a day late, that eight men of the house cursed it all the way up the quay, and that someone had it before them. He was told to let nobody near it this time. A hero who was at the pier knows it on sight. Silas and Reinhard, if here, lost it there, and have been told what happens to them if they lose it again."
  - when:
      all:
        - flag: "crate.late"
        - flag: { id: "crate.custody", equals: "hidden-sunk" }
    gmNotes: "The crate has been in the river. River weed hangs in its chains, silt lies in the joints of the oak, and a pool has spread under it. The water has done the lid and its lock no harm."
  - when:
      all:
        - flag: "crate.late"
        - flag: { id: "crate.custody", equals: "hidden-ashore" }
    gmNotes: "The crate has been dragged through the woods. Black earth and pine needles are packed under its iron bands, and one skid is split."
  - when:
      all:
        - not:
            flag: { id: "crate.reachedKordavos", equals: false }
        - alive: "npcs-1749163978757"
    intro: |
      {actor: Reinhard} A burly man with a scarred face steps out of the shed and pulls the mace from his belt.
  - when:
      all:
        - not:
            flag: { id: "crate.reachedKordavos", equals: false }
        - alive: "npcs-1749181492795"
    intro: |
      {actor: Silas} Behind him a lean man leans on the doorpost, one hand under his coat. His grey eyes go from face to face.
  - when:
      all:
        - not:
            flag: { id: "crate.reachedKordavos", equals: false }
        - flag: "cargo.outcome"
        - alive: "npcs-1749181492795"
    intro: |
      {speaker: Silas, delivery: quiet} Well. I know a face here.
  - when:
      all:
        - not:
            flag: { id: "crate.reachedKordavos", equals: false }
        - flag: "cargo.outcome"
        - any:
            - alive: "npcs-1749163978757"
            - alive: "npcs-1749181492795"
    gmNotes: "**Old enemies (active world state):** Whichever of Silas and Reinhard is here knows Lyra on sight, and any other hero who fought him or showed himself at the pier. He does not know one who stayed hidden. A hero who was there knows him too. Lyra is a witness who can tie House Blackthorn to the stone, so he goes for her first, and no bluff about who she is works on him. Alaric knows none of this and is not happy to hear it."
  - when:
      all:
        - not:
            flag: { id: "crate.reachedKordavos", equals: false }
        - flag: "cargo.lyraWet"
        - alive: "npcs-1749181492795"
    gmNotes: "**Lyra went into the river (active world state):** If Lyra is here, Silas tells her early on: “You were supposed to drown.” If she is not here, never mention her drowning."
  - when:
      not:
        flag: "cargo.outcome"
    gmNotes: "No hero here has met Silas or Reinhard before. If they are present they are two Blackthorn men guarding a shipment, and neither side knows the other."
  - when:
      flag: "cargo.tally"
    gmNotes: "The manifest bears the same T.B. account as the tally at the pier. If a hero compares them, confirm the match without another check."
  - when:
      flag: { id: "crate.reachedKordavos", equals: false }
    skipNpcs: ["npcs-1749163978757", "npcs-1749181492795"]
    intro: |
      His three hired blades spread out behind him, heavy iron-bound maces in their hands.
    gmNotes: "**Crate Lost Upriver (active world state):** Silas and Reinhard are not here. The chained Oath Stone crate is NOT in Warehouse 14. Alaric says the house is in a fury over a crate lost upriver rather than Silas bringing it in, and the manifest lists the Oath Stone as due by river and not yet delivered."
# A hero who rode in hidden on the tug has seen him before. He never saw them.
recalls:
  boat: "{hero} knows the tall man with the scar. He stood guard over the crate the morning {hero} slipped off the tug. He has never seen {hero}."
npcs:
  - id: "scarface-alaric"
    behavior: "Cautious and untrusting, fiercely protective of his crew and territory, has a sharp tongue and quick wit. Surrenders as soon as the men beside him are down or gone, or he is reduced to 5 hit points or fewer."
    limits:
      - "Surrenders immediately on his next turn once the men beside him are down (0 HP), fled or surrendered, or he is at 5 HP or fewer; never shoots or attacks once outmatched or surrendered."
      - "Never takes up his weapon again once he surrenders."
      - "Never reacts to the dock crash before the round-end narration tells it."
      - "Once the dock crash sounds, never lingers to tend wounds, guard downed heroes, or loiter unheld: if asked to stay behind and watch someone while the party leaves, he refuses and slips away into the panicked crowd as soon as no conscious hero holds him or they head toward the elven ship."
  - id: "npcs-1749163978757"
    behavior: "Guards the crate he brought down the river. Steps between the heroes and the shed and fights with his mace, cold and direct. Goes for Lyra first if she is here and he knows her from the pier."
    limits:
      - "Stops fighting and leaves when the crash sounds from the docks."
  - id: "npcs-1749181492795"
    behavior: "Lets Alaric talk, then fights from among the crates with his poisoned blade and hand crossbow. Values his own skin over the crate: if Reinhard falls or he is badly wounded, he breaks away and runs."
    limits:
      - "Stops fighting and leaves when the crash sounds from the docks."
  - id: "warehouse-thug"
    behavior: "Alaric's three hired bruisers armed with heavy maces (acting as one tough unit). Fight at his signal and break if he falls or surrenders."
locks:
  - id: "chained-crate-padlock"
    label: "Chained Oak Crate"
    hotspotId: "chainedCrate"
    dc: 15
    arcaneLock: true
    passwordFlag: "crate.password"
    note: "The password is “Verodyn”, written beside the river crate on the manifest in the lockbox. Nobody at the shed knows it."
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

{actor: Alaric Fleyven} Men posing as workers watch the door. One, tall with a jagged scar, signals to the others, and hands go to weapons.

{speaker: Alaric Fleyven, delivery: demanding} Who’re you lot? Ain’t nothing here for you. Best be on your way before you find trouble you can’t walk away from.

## GM Notes

This encounter is a combat-focused scene that transitions into a discovery phase. A hero who looks the watchers over sees, with no roll up close or Perception DC 15 from the dark, clean boots, no rope scars and sword calluses: these are no dockhands. Alaric and the men with him will fight if the players don't leave immediately. Who stands with him is in the scene's cast: whichever of Silas and Reinhard lived, or his 3 hired thugs if the river crate was lost or both men died at the pier.

### The Warehouse Skirmish

- **Alaric** is a capable rogue. He uses the crates for cover and attempts to flank players.
- **The Thugs** are simple mercenaries hired by the Blackthorn Clan to guard this specific shipment.
- **The Environment:** The warehouse is filled with crates. These can be used as difficult terrain or cover. Outside the shed doors, the quay yard holds only stacked trade crates, coiled mooring lines, and a lone unladen timber dock crane — no water barrels, oil casks, or suspended crane loads.

If Alaric is reduced to 5 hit points or fewer, he may try to flee or surrender in exchange for his life. He reveals he was told to hold the cargo for House Blackthorn until its agent came for it (he was never given an exact hour — only told to expect word once the square quiets), and was paid in Blackthorn silver. He has never heard of Joran Antonov and denies knowing him if asked. A clerk offered him Raskov coin for a look inside, saying only that “the Lady” would pay. He refused. The clerk was a plain young man with ink on his cuffs, and gave no name. Alaric never saw the Lady. Some 'cowl-wearing freaks' have been sniffing around. Asked what they look like, he says: dark undyed cloaks with deep hoods, faces never shown, no badge or colours, and they move in twos at night and speak little. A surrendered Alaric is the heroes' prisoner. Alaric never takes up his weapon again once he surrenders. He lets it fall, reaches for nothing, and does as the heroes say for the rest of the scene. Taken outside, he slips away in the panic over the drake and is gone.

### The Discovery

Once the thugs are dealt with, the players can search the warehouse. Among crates of elven wine and silk, they find a small, reinforced lockbox with its key left in the lock. Inside is a **Manifest and Map**. Any hero who searches the shed finds the lockbox, and it opens with that key, no roll. If the shipment arrived, an Arcane Lock holds the chained crate shut, and no pick, blade or strength opens it. The manifest gives the password.

- **The Manifest:** Two entries under T.B. The river crate, the Oath Stone of the First Clans, was consigned directly to Warehouse 14. Beside it a clerk has written “sealed by the seller, opens to the word Verodyn”. Tell any hero who reads the manifest that word, and record `crate.password: true` in `flagChanges`. The word is the name of the lost northern capital of the Valkaran clans. Whoever then says it within 5 feet of the crate opens it, with no check. Alaric, Silas and Reinhard do not know it. A separate shipment aboard the *Star of Faelendar* included the Key of Ilmarin. Its seal was cut on the quay and the Key is missing. A clerk has marked missing silk and goblets in the same column. The tally confirms the destination, never delivery by itself.
- **Only if the shipment arrived.** If the crate is lost upriver, the bay is empty, there is no lock or aura, and the following two details do not apply.
- **The Chained Crate:** Against the back wall stands an iron-banded oak crate hung with chain, far too heavy to shift by hand. Its exterior shows wet river-rope scrapes, dark dock mud along the skids, and a broken wax shipping seal with the house crest scraped clean off — no name or destination is stamped on the wood. Inside is a great seat of carved stone. A hero who studies it (History or Arcana DC 15) finds six shallow round hollows cut into its base, sized for heavy clan signet seals. The manifest names it the Oath Stone of the First Clans, "brought by river, proven by an arcanist." A hero who saw it at the Mordava pier knows the crate on sight, and that it was sealed the same way there. Thalbern, if the story so far tells that Wollandora sent him, knows the stone seat as one of the relics taken from the elven vaults. If she named a key to him, he knows the missing Key as that one. Once the heroes have the word, give them a round to open the crate before the crash pulls them away. After the drake chaos clears, Blackthorn teamsters haul the crate under armed guard into a fortified loyalist river counting house along the lower quay; heroes who inspected it may report what they found to Sister Danica or Eamon later.
- **The Oath Stone's aura:** Detect Magic shows a strong, old enchantment on the seat, a plain locking spell on the lid of its crate while that is shut, and nothing else in the warehouse. An Arcana check of DC 20, or 20 or higher on the spell's check, tells its purpose: binding promises, loyalty and solemn vows. It does nothing when touched or sat in. Detect Evil and Good finds it neither hallowed nor desecrated.
- **The Map:** Shows a route through the Valkarr Forest with a mark on a ship currently docked at the far end of the harbor: *The Star of Faelendar*.

**Reaching the lockbox mid-fight.** A hero who pushes past the blades to the lockbox while they still fight does so on Athletics or Acrobatics DC 15.

**Bluffs and bribes.** A bluff, such as posing as a delivery, is Deception DC 15. It buys one round of talk and no look inside. Alaric takes no bribe. He fears losing his Blackthorn pay.

**Intimidation.** A hero who beats DC 15 Intimidation, or shows Alaric he is outmatched, makes the men with him lower their weapons, though Silas and Reinhard never do so while a witness from the pier stands before them. Persuasion DC 15, offering their lives and a way out, does the same. Alaric then surrenders as if at 5 hit points. Once his hired muscle (`warehouse-thug`) is down, Alaric is outmatched and surrenders immediately on his next turn. No watch comes to a whistle or shout.

**The Trigger:** Once the heroes finish searching, or at the end of the third round if a fight is still underway, a massive, bone-shaking crash echoes from the docks outside, followed by a scream that pierces the air (the separate sabotage aboard the *Star of Faelendar*). From the crash on, no one attacks or holds the door: Alaric's thugs drop their maces and bolt out for themselves, and Alaric yields if still standing. Silas and Reinhard, if here, run for the quay and are lost in the panic. They play no further part in this adventure.

**After the crash.** Give the party a clear beat to react: they may snatch or open the lockbox, take a last look at the bay, or rush straight down the quay to the elven ship (`the-beast-escapes`). The cargo stacks immediately beside the shed doors still count as the warehouse yard, not leaving for the ship; however, once the crash has sounded and at least one hero is conscious, do not linger more than 2 rounds at the shed while screams rise from the berth. Never dictate a hero grabbing the lockbox or running out without their choice — if they leave the lockbox behind untouched, they do not carry it on the quay. As soon as any conscious hero heads down the quay toward the crash, elven ship, or screams, transition immediately to `the-beast-escapes` at the end of that round (do not hold the party at the shed for another round). Once the crash sounds, if no conscious hero is holding or questioning Alaric at the shed, or as soon as they head toward the elven ship, Alaric slips away into the panicked crowd and is gone; he does not linger to tend downed strangers.

**Speak with Dead.** If Alaric or one of his hired blades is killed and a hero casts *Speak with Dead*, the corpse gives up to five terse, hollow answers from what it knew in life: *"paid in Blackthorn silver to watch the shed"*, *"hooded freaks watched the dock last night"*, and *"the elf ship is the Star of Faelendar."* Silas answers *"the crate came from the Mordava pier"* and *"House Blackthorn paid"*. Reinhard answers *"Silas carried the Lady's orders."*

**Avoiding a fight.** Persuading Alaric to stand down saves the crew. No one at the shed can prevent the separate sabotage aboard ship.

## Transitions

- To [[encounter:the-beast-escapes]] when the players head outside toward the crash and screams on the docks.
