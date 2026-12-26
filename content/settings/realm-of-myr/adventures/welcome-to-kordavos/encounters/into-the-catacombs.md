---
moduleOrder: 41
sceneTitle: "Into the Underground"
sectionTitle: "The Covenant of The Cowl"
objective: "Stop the hooded figures before they light the fuse and bring down the tunnel."
id: "into-the-catacombs"
type: "encounter"
title: "Into the Catacombs"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "powder-chamber"
landmark: "kordavos/powder-chamber"
mode: "exploration"
lighting: "dim"
variants:
  - when: { dead: "astrid-blackthorn" }
    gmNotes: "Astrid is dead. Eamon leads the descent. The surviving guards follow his orders."
npcs:
  - id: "astrid-blackthorn"
    side: "party"
    behavior: "Attacks the nearest saboteur with her sword each turn, with a roll, and falls back cautiously if severely wounded. Leaves the fuse to others."
  - id: "eamon"
    side: "party"
    behavior: "Hangs back and casts Magic Missile at the rogues. Does not touch the fuse until a hero has tried to snuff it. After that, may try once a turn with his own Arcana roll, DC 15."
    limits:
      - "Never treats the fuse as burning or snuffs a burning spark until a saboteur's beat has actually lit the fuse (settled fact `fuse-burning`); while the fuse is still unlit, targets the saboteurs with Magic Missile."
  - id: "covenant-rogue"
    behavior: "Guards the fuse-lighter from behind the pillars with crossbow and short blade."
  - id: "covenant-rogue-2"
    behavior: "Guards the fuse-lighter from behind the pillars with crossbow and short blade."
  - id: "covenant-cultist"
    behavior: "Kneels to light and tend the fuse, and keeps it burning at any cost."
  - id: "covenant-cultist-2"
    behavior: "Shields the cultist at the fuse with his own body, and keeps it burning at any cost."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726873268984"
---

## Intro

A long, narrow tunnel runs deep beneath Kordavos. For a while only footsteps echo.

Then torchlight flickers ahead, with low, urgent voices.

{actor: covenant-cultist} Four hooded Covenant figures are setting six heavy barrels against the support pillars. One kneels by a long fuse.

{speaker: covenant-rogue, delivery: muttering} Hurry. The wards at the surface are down. Light it now! We’ll collapse the tunnel and bury the Blackthorn house guards!

## GM Notes

This is a "Ticking Clock" encounter. The primary goal is to stop the explosion.

- **The Fuse:** The fuse begins **unlit** at the start of Round 1 — a saboteur must actually light it on their turn before the 3-round detonation clock starts (`fuse-burning`). Once lit, it detonates at the end of its 3rd burning round. Never advance the fuse or narrate it burning if no saboteur has lit it yet.
- **The Saboteurs:** 2 Covenant Rogues and 2 Cultists. They will prioritize defending the fuse-lighter.
- **Disarming:** A character can use an action to make a **DC 15 Sleight of Hand** or **Arcana** check to snuff the fuse. Using water or *Mage Hand* can also work creatively.

**Holding the clock:**
Record the settled scene fact `fuse-burning` only when the fuse catches. Replace it with `fuse-out` when snuffed or `powder-blast` on detonation. If the party puts the fuse-lighter to sleep or drags the unlit fuse away before it is ever lit, the 3-round detonation clock never starts unless another saboteur grabs a torch and lights the fuse on a later turn (record `fuse-out` once the fuse is removed or snuffed). Keep the settled outcome even if the tender falls.
- The fuse burns for 3 full rounds. Only a successful check or a clear creative answer snuffs it. Killing or driving off the cultist who tends it does not.
- Once snuffed, the fuse stays out. The saboteurs have no flint or spare fuse to relight it, and no one narrates it hissing again.
- Eamon helps only after a hero has tried the fuse. He never snuffs it first.
- Astrid's soldiers hold the stair behind the party and do not join the fight or step down to contain any armed, standing saboteur. Only after every saboteur is down, fled, or has explicitly yielded may two soldiers come down to guard a prisoner.
- A saboteur taken alive carries no poison and will not talk. Pinning or gagging him takes a roll like any other blow. Dead saboteurs carry only their weapons, spare crossbow bolts, and a few loose copper coins — no keys, written orders, or spare venom vials.
- The six iron-banded powder barrels are heavy but unchained; a hero can shove or topple one (Athletics DC 12) without setting off the black powder from rough handling alone, though open flame or fire damage ignites it immediately.
- No saboteur is killed, bound, disarmed or taken in narration without an attack, save, or check putting them down (never narrate a standing saboteur catching fire or dropping dead in closing round narration without recorded damage). Each one still standing keeps fighting or breaks for the far tunnel using normal 5e movement/Disengage (drawing Opportunity Attacks if leaving reach without Disengage; once a bloodied saboteur breaks into the far tunnel, they are fled and gone). Once the fuse is out, a saboteur who is disarmed and wounded, or cut off from fleeing, may yield instead. Then the fight is over.

**Failure Scenarios:**
- If the barrels detonate, every standing creature in the chamber must make a **DC 15 Dexterity saving throw** or take **4d6 bludgeoning damage** (and half on a success) as stone shears loose. The tunnel collapses behind the party and buries several of the Blackthorn soldiers. Detonation alone does not remove surviving saboteurs; finish or drive them off, or flee deeper into the tunnel.

**Alternate Approaches & Speak with Dead.**
- **Sneak or distract:** A hero who creeps ahead along the shadows (Stealth DC 14) can reach the fuse before the cultists spot them and snuff it in the opening beat. Shouting a Covenant counter-order (Deception DC 15) rattles the nearest cultist for one turn, granting Advantage on the next attempt to snuff the fuse.
- **Speak with Dead:** Any fallen Covenant saboteur questioned with *Speak with Dead* answers in hollow whispers (up to five terse replies): *"our champion waits beyond the labyrinth in the white marble sanctum"*, *"the powder was set to bury Astrid Blackthorn"*, and *"our champion passed through the ward before you broke it."*

## Transitions

- To [[encounter:through-the-labyrinth]] once the fuse is snuffed or has detonated and every Covenant saboteur is down, fled, or has yielded — or when the party explicitly breaks past them and flees deeper into the tunnel network.
