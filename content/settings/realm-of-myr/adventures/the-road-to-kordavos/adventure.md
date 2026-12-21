---
id: "the-road-to-kordavos"
type: "adventure"
title: "The Road to Kordavos"
settingId: "realm-of-myr"
internal: true
startEncounter: "well-met"
minPlayers: 1
maxPlayers: 4
strangers: true
heroHookPrompt: "Why They Are Headed to Kordavos"
premadeCharacters:
  - "thalbern"
  - "1749159962941"
  - "1749307435667"
availableCharacterOptions:
  races: ["Human", "Elf", "Dwarf", "Half-Elf", "Halfling", "Gnome", "Half-Orc"]
  archetypes: ["Fighter", "Barbarian", "Rogue", "Wizard", "Sorcerer", "Cleric", "Paladin", "Bard", "Ranger", "Monk", "Druid", "Warlock"]
nextAdventure: "welcome-to-kordavos"
worldFlags:
  summons.pledgedToWollandora:
    type: "boolean"
    carryToNext: true
    journal:
      "true": "You pledged your word to Wollandora at the Standing Stones to track the stolen Valkaran relics."
      "false": "You refused Wollandora's charge at the Standing Stones and returned to your own quiet life in the Valkarr woods."
  cargo.caseStolen:
    type: "boolean"
    carryToNext: true
  cargo.paid:
    type: "boolean"
    carryToNext: true
  cargo.outcome:
    type: "enum"
    values: ["held-boat", "overboard", "escaped"]
    carryToNext: true
  cargo.lyraWet:
    type: "boolean"
    carryToNext: true
  cargo.tally:
    type: "boolean"
    carryToNext: true
    journal:
      "true": "A shipping tally was recovered at the hidden pier. Ask the travellers who read it."
  cargo.path:
    type: "enum"
    values: ["kordavos-road", "woods-hiding"]
    carryToNext: true
    journal:
      kordavos-road: "From the hidden pier, you marched straight down the Marquis Road toward Kordavos."
      woods-hiding: "From the hidden pier, you melted into the Valkarr woods to keep out of Blackthorn sight."
  oathStone.reachedKordavos:
    type: "boolean"
    carryToNext: true
    journal:
      "true": "The river boat carried the sealed crate on downstream toward Kordavos."
      "false": "The crate did not reach Kordavos on Blackthorn's riverboat."
  oathStone.custody:
    type: "enum"
    values: ["blackthorn-tug", "left-at-pier", "taken-upriver", "hidden-sunk", "returned-wollandora"]
    carryToNext: true
    journal:
      blackthorn-tug: "House Blackthorn's riverboat carried the sealed crate downstream toward Kordavos."
      left-at-pier: "You secured the riverboat and left the Oath Stone crate moored at the hidden pier."
      taken-upriver: "You untied the riverboat and took the Oath Stone upriver out of Blackthorn reach."
      hidden-sunk: "You hid or sank the Oath Stone in the Mordava so House Blackthorn could not claim it."
      returned-wollandora: "You turned upriver to bring the Oath Stone back into Wollandora's keeping."
  road.approach:
    type: "enum"
    values: ["south-gate", "river-bank"]
    carryToNext: true
    journal:
      south-gate: "You walked the Marquis Road openly up to the South Gate of Kordavos."
      river-bank: "You slipped off the Marquis Road along the Mordava bank to reach Kordavos unseen."
image: "https://d1dkwd3w4hheqw.cloudfront.net/images/settings/realm-of-myr/the-road-to-kordavos/7ec618f4-bcb7-42ea-a94b-cbb27fa42547.png?t=1749866195046"
---

## Teaser

Travellers from across the realm head to the March of Davos seeking their fortune in a land of bustling cities and untamed wildlands. Who will you run into on the road to Kordavos?

## Summary

Travellers from across the Realm of Myr travel to the March of Davos, seeking their fortune in this land of bustling cities and untamed wildlands. On this occasion, many of them head to the capital and its annual Harvest Festival. Rumors of clan rivalries, ancient relics of a lost civilization and opportunities for those who seek riches and power have drawn much interest from far and wide. Who will you run into on the road to Kordavos.

## Premise

This is a prelude. The heroes meet on the Marquis Road, three miles from Kordavos, and hear something of the city as they walk toward the South Gate. There is no fight on the road and nothing here is meant to harm them. Its people are good company and know only what any traveller hears.

The heroes travel alone, each on their own business, and have never met. They do not know each other's names, errands or pasts, only what they can see of each other on the road. That changes only as the story shows them talking, introducing themselves or hearing a name said aloud.

Heroes who come on together from the adventure just before this one, as the story so far tells, already know each other and walk the road together. They come up from the river the same morning, three miles from the gates, with the fight at the pier only hours behind them. They know nothing of the other heroes, who know nothing of them.

Thalbern, Lyra and Poppen, played without the story so far, each come alone, as their own pasts say. Each knows only what they saw at the smugglers' pier on the Mordava. None of them knows the other two were there.

Dmitri, Elaraen, Sister Mira and Borina know none of the heroes.

## Hero Hooks

- Bringing an offering to the Church of Valkara for the Harvest rites.
- Owed coin by Silverhand, a smuggler of the Lower Districts, and going to collect it.
- Taking up a post in the Asterian governor's service after the Festival.
- Coming home to the March for the first Festival in years.
- Chasing word of old Valkaran relics changing hands in the city.
- Looking for guard work, since the Festival's merchants pay well.
- Carrying a sealed letter for Sister Danica of the Old Grand Library, and told not to read it.
- Hired to guard a merchant's wagon to the Festival, and paid off at the last inn on the road.
- Passing through on the road north, and stopping for the Festival.
