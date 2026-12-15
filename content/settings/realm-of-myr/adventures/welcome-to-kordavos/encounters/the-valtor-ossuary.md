---
moduleOrder: 43
sceneTitle: "Northern Spur Beneath Valtor Chapel"
sectionTitle: "The Covenant of The Cowl"
objective: "Investigate the forgotten Valtor ossuary off the labyrinth, then return to the sealed gateway."
id: "the-valtor-ossuary"
type: "encounter"
title: "The Valtor Ossuary"
settingId: "realm-of-myr"
location: "valtor-ossuary"
landmark: "kordavos/valtor-chapel"
adventureId: "welcome-to-kordavos"
lighting: "dark"
npcs:
  - id: "astrid-blackthorn"
    side: "party"
    behavior: "Wary and sharp-eyed in enemy ground beneath the Valtor chapel. Cuts down undead with her sword if a fight breaks out and urges the party not to linger long."
  - id: "eamon"
    side: "party"
    behavior: "Examines the old Valkaran bone-niches with hushed awe; casts Fire Bolt or Magic Missile if monsters attack and warns against touching antique chests without checking them first."
  - id: "ghoul"
    behavior: "Crouches behind a collapsed sarcophagus beside the bone niches and lunges with paralyzing claws once intruders step halfway into the crypt."
    initialInitiative: 1
  - id: "shadow"
    behavior: "Peels silently off the cold northern wall to flank whichever hero carries light, draining strength until driven back by radiant magic or steel."
    initialInitiative: 1
  - id: "mimic"
    behavior: "Sits motionless in the far alcove disguised as a gilded iron-banded Valkaran reliquary chest. Does not reveal itself unless touched, prodded, burned, or exposed by a careful inspection, then snaps open and grapples the nearest hand."
    initialInitiative: 0
traps:
  - id: "ossuary-dart-flagstone"
    label: "Ossuary Pressure-Plate Dart Ward"
    hidden: true
    detectDc: 15
    detectSkills: ["perception", "investigation"]
    disarmDc: 15
    disarmTool: "thieves-tools"
    trigger: "enter"
    springOnFailedDisarm: false
    effect:
      save: "dex"
      dc: 15
      damage:
        dice: "2d4"
        type: "piercing"
        halfOnSuccess: false
secrets:
  - id: "valtor-oath-chronicle"
    label: "Hidden Valtor Crypt Chronicle"
    detectDc: 15
    detectSkills: ["investigation", "perception"]
    revealsLoot:
      - id: "ossuary-gold-crowns"
        copper: 2500
      - id: "valtor-medallion"
        pack:
          id: "valtor-oath-medallion"
          kind: "custom"
          name: "Silver Valtor Oath-Medallion"
          description: "An ancient silver medallion stamped with the twin oaks of Old Valkara, sealed inside the Valtor ossuary alongside a chronicle of the First Clans."
          valueCp: 3000
    summary: "A hollow bronze tube tucked behind the cracked oak-leaf relief beside the alcove holds 25 gp in old Valkaran gold crowns, a Silver Valtor Oath-Medallion, and a sworn chronicle detailing how Clan Drakovan broke the Six-Clan Compact before taking the Blackthorn name."
loot:
  - id: "potions-of-healing"
    variant: "Potion of Healing (greater)"
    on: "leave"
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726951960914"
---

## Intro

Following the oldest line of crystal runes north off the labyrinth, the rough tunnel breaks into a forgotten limestone crypt directly beneath the Valtor Chapel. Rows of ancient bone niches line the damp walls, their linen shrouds grey with centuries of dust.

In a recessed alcove at the chamber's far end sits a gilded, iron-banded Valkaran reliquary chest — untouched by dust along its narrow brass lid-seam.

{actor: eamon} Eamon raises his lantern, his breath pluming in the chill air.

{speaker: eamon, delivery: hushed} The chapel floor is forty feet above us. Whatever sealed this ossuary did not want the living wandering in.

## GM Notes

This is an optional off-path crypt encounter off the northern spur of *Through the Labyrinth*. It deepens the history of House Valtor and House Blackthorn while pitting the level-5 party (with Astrid and Eamon) against three distinct threats.

**The Ossuary Threats:**
- **Ossuary Ghoul (`ghoul`) & Crypt Shadow (`shadow`):** Lurk among the side bone-niches and attack when the party crosses the middle of the crypt — unless a hero spots them first (Perception DC 15) and turns back, turns undead, or blasts the alcove with radiant light.
- **Reliquary Mimic (`mimic`):** The gilded chest in the far alcove is a **Mimic**. It sits completely still until touched, struck, or tested with flame. A careful look without touching it (Investigation or Nature DC 15) notices faint saliva glistening along the brass seam and a slow, rhythmic rise of the lid; prodding it with a pole or fire reveals its jagged teeth without surprising the party.
- **Pressure-Plate Dart Ward (`ossuary-dart-flagstone`):** A sunken limestone flagstone five feet in front of the alcove fires old iron darts from the oak-carved wall (Perception/Investigation DC 15 to spot, Thieves' Tools DC 15 to wedge; springing it forces Dex save DC 15 or 2d4 piercing damage).

**The True Relic & Reward:**
- Behind the cracked oak-leaf relief beside the mimic's alcove (`valtor-oath-chronicle`, Investigation or Perception DC 15) lies the real cache: 25 gp in old Valkaran crowns, a **Silver Valtor Oath-Medallion**, a corked **Potion of Healing (greater)** tucked in a velvet wrap, and an ancient parchment chronicle confirming how Clan Drakovan betrayed the First Clans' compact before adopting the Blackthorn name. If Astrid sees the chronicle, her jaw hardens; she says sharply *"Old ghosts don't excuse murdering my brother — come on, the true trail waits back at the wall."*

**Speak with Animals.** If a hero casts *Speak with Animals* and listens to the small crypt bats hanging near the vaulted ceiling, they squeak urgently: *"Cold claws hide behind the broken stone box, a cold flat shadow clings to the left wall, and the shiny box at the end has teeth!"*

**Speak with Dead.** If a hero casts *Speak with Dead* on the intact skull of the ancient Valtor crypt-keeper in the center niche, it whispers up to five solemn answers: *"Six clans swore on the Oath Stone; Drakovan broke faith first"*, *"The Key of Ilmarin was sealed behind black iron far below our feet"*, *"The crystal stones in the north wall were laid in our own lifetime — not ours"*, and *"Beware the chest in the alcove; it walked down here hungry years ago."*

**Approaches (Talk / Sneak / Fight) & Avoid Fight:** **Talk / Avoid Fight:** The ghoul, shadow, and mimic do not negotiate, though a Cleric's Turn Undead or tossing rations to distract the mimic buys clean passage back to the labyrinth. **Sneak / Avoid Fight:** Keep lanterns hooded and skirt the outer wall alcoves (Stealth DC 15) to inspect the Valtor inscriptions and slip back out without disturbing the undead or mimic. **Fight:** Clear the ossuary beside Astrid and Eamon to claim its relics safely.

## Transitions

- To [[encounter:the-sealed-door]] when the party finishes exploring the ossuary and follows Eamon back to the seamless humming gateway.
- To [[encounter:through-the-labyrinth]] when the party retreats back down the northern spur into the main labyrinth fork.
