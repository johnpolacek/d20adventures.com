---
id: "temple-skirmish"
type: "encounter"
title: "Last Stand in the Forgotten Temple"
settingId: "realm-of-myr"
adventureId: "skirmishes"
sectionTitle: "Skirmish"
objective: "Hold the temple against the Covenant and the dead it has woken."
mode: "combat"
lighting: "bright"
npcs:
  - id: "covenant-assassin"
    behavior: "Goes wide round the marble oaks to come at the mage or the archer from the side. Strikes with a poisoned blade, then slips back behind a trunk. Shoots a hand crossbow when no one is in reach."
  - id: "covenant-cultist"
    behavior: "Keeps back beside the altar. Opens with Hold Person on the strongest fighter, then sends a Spiritual Weapon after whoever is hurt. Draws the Pact Blade only when a hero reaches the altar."
  - id: "covenant-cultist-2"
    behavior: "Comes on behind the dead. Uses Command to break the heroes' line, then cuts at the nearest one with the Pact Blade."
  - id: "ancient-undead"
    silent: true
    behavior: "Marches straight at the nearest hero and hacks with its sword until it is destroyed."
  - id: "ancient-undead-2"
    silent: true
    behavior: "Looses an arrow as it comes on, then drops the bow for its sword and presses the nearest hero until it is destroyed."
---

## Intro

White marble oaks rise into painted stars. Around the altar the silver runes flare, and the dead take up their swords.

{actor: covenant-assassin, ready: blade} A hooded assassin slips out between the trunks, blade drawn.

{speaker: covenant-cultist, delivery: cold} No one leaves this temple alive.

## GM Notes

The fight is already on. Every blow, spell and hiding place is settled by the rules and the dice.

The trunks of the marble oaks are solid stone and wide enough for one person to stand behind. The altar is solid too, waist high. The runes shed light and do nothing else. There are no traps and no reinforcements.

The dead cannot be talked down, though a cleric can turn them. The Covenant fights on while either cultist stands. When both cultists are down, the assassin yields if badly hurt and cornered. The Covenant gives no name and no reason beyond wanting the heroes dead.

**Approaches (Talk / Sneak / Fight):** **Talk:** With both cultists down, a hard word to the assassin (Intimidation DC 15) ends the fight. **Sneak:** A hero behind a trunk can hide (Stealth DC 15) and strike from there. **Fight:** Break the dead first, or go past them for the altar.

## Transitions

- To [[encounter:temple-held]] when every foe is down, has fled or has yielded.
