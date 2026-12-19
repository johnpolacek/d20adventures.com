---
id: "welcome-to-kordavos"
type: "adventure"
title: "Welcome to Kordavos"
settingId: "realm-of-myr"
startEncounter: "the-gates-of-kordavos"
level: 2
minPlayers: 3
maxPlayers: 5
strangers: true
heroHookPrompt: "Why They Came to Kordavos"
premadeCharacters:
  - "thalbern"
  - "1749159962941"
  - "1749307435667"
  - "branka-stoneveil"
  - "milos-radan"
availableCharacterOptions:
  races: ["Human", "Elf", "Dwarf", "Half-Elf", "Halfling", "Gnome", "Half-Orc"]
  archetypes: ["Fighter", "Barbarian", "Rogue", "Wizard", "Sorcerer", "Cleric", "Paladin", "Bard", "Ranger", "Monk", "Druid", "Warlock"]
worldFlags:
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
  road.approach:
    type: "enum"
    values: ["south-gate", "river-bank"]
    carryToNext: true
    journal:
      south-gate: "You walked the Marquis Road openly up to the South Gate of Kordavos."
      river-bank: "You slipped off the Marquis Road along the Mordava bank to reach Kordavos unseen."
  oathStone.reachedKordavos:
    type: "boolean"
    carryToNext: true
    journal:
      "true": "The river boat carried the sealed crate on downstream toward Kordavos."
      "false": "The crate never left the hidden pier on the Mordava."
  kordavos.ending:
    type: "enum"
    values: ["the-new-dawn", "vengeance-of-the-blackthorn", "the-dust-settles"]
    carryToNext: true
    journal:
      the-new-dawn: "You stood with Joran, and Kordavos woke under the old banners of Valkara."
      vengeance-of-the-blackthorn: "You stood with Lady Astrid, and House Blackthorn tightened its grip on Kordavos."
      the-dust-settles: "You kept the Key of Ilmarin from both houses, and a cold truce holds in Kordavos."
  clanConflict.outcome:
    type: "enum"
    values: ["compromise", "backed-blackthorn", "backed-valtor", "watch-intervened", "walked-away"]
    journal:
      compromise: "You brokered a truce between Barok and Larya in the Harvest Square."
      backed-blackthorn: "You stood with Barok and his Blackthorn sellswords in the Harvest Square."
      backed-valtor: "You stood with Larya and the Valtor elders in the Harvest Square."
      watch-intervened: "The city watch broke up the quarrel between Barok and Larya in the Harvest Square."
      walked-away: "You left Barok and Larya to their quarrel in the Harvest Square."
  library.covenantClue:
    type: "boolean"
    journal:
      "true": "In the library’s private archives, you read that the Drakovan family became House Blackthorn."
  drake.astridImpressed:
    type: "boolean"
    journal:
      "true": "Lady Astrid Blackthorn saw you face the Forest Drake on the docks and was impressed."
  auction.relicOutcome:
    type: "enum"
    values: ["silverhand-won", "party-won", "disrupted"]
    journal:
      silverhand-won: "Silverhand’s man won the Valkaran map at the Black Market auction."
      party-won: "You won the Valkaran map at the Black Market auction."
      disrupted: "You caused a commotion during the bidding at the Black Market auction."
  silverhand.deal:
    type: "enum"
    values: ["allied", "hostile", "neutral"]
    journal:
      allied: "You came to terms with Silverhand at his hideout by the docks."
      hostile: "You left Silverhand’s hideout on bad terms with the smuggler."
      neutral: "You met Silverhand at his hideout and parted with no deal struck."
  ball.bishopSecret:
    type: "boolean"
    journal:
      "true": "At the ball, you caught a quiet understanding between Bishop Nicolai and Seraphina Valtor."
  mansion.foundJournal:
    type: "boolean"
    journal:
      "true": "You found damning papers hidden in the Blackthorn mansion during the ball."
  mansion.foundAlcove:
    type: "boolean"
    journal:
      "true": "You found a hidden vault door behind a wine rack in the Blackthorn cellar."
  watchhouse.foundDrain:
    type: "boolean"
    journal:
      "true": "You found a loose drain in the watchhouse cell that leads out to the Lower Districts."
factions:
  - id: "house-blackthorn"
    name: "House Blackthorn"
  - id: "house-valtor"
    name: "House Valtor"
  - id: "house-raskov"
    name: "House Raskov"
  - id: "city-watch"
    name: "Kordavos City Watch"
image: "https://d1dkwd3w4hheqw.cloudfront.net/images/settings/realm-of-myr/march-of-davos/80383e3f-940a-41a7-89d5-90b605b6c646.png?t=1750364631668"
---

## Teaser

The March of Davos is a wild and rugged frontier in the realm of Myr, where the ancient traditions of its native Valkaran population clash with the ambitions of the Asterian Empire. This setting is rich with political intrigue, forgotten magic, and deep-seated tensions, particularly within its bustling capital, Kordavos. Adventurers are drawn to this land of opportunity, where fame, fortune, and hidden knowledge await those brave enough to seek them.

## Summary

The March of Davos, a wild frontier in the Realm of Myr, is a land of stark contrasts where the ancient ways of its native Valkaran people are constantly challenged by the expansionist Asterian Empire. Kordavos, the capital, is a trade hub full of political intrigue and forgotten magic. The heroes arrive during the annual Valkaran Harvest Festival and are drawn into the city's conflicts, first by a missing noble shipment of Valkaran relics, then by the search for Joran Antonov, a young man who vanished while looking into his father's death.

Three rival clans hold Kordavos: the Blackthorns, who took up Asterian customs to gain wealth and power, the Raskovs, smugglers and opportunists, and the Valtors, traditionalists close to the Church of Valkara. A secret order, the Covenant of the Cowl, moves behind events. The trail runs through the Black Market and a Blackthorn masquerade ball to a final reckoning over the Key of Ilmarin, an artifact that can seal or open any door. What the heroes do with the Key decides the future of Kordavos.

Margrave Aeron Davos founded the March some twenty-five years ago and rules it still, but he is old and spends his days holding the northern border, far from the city. The Emperor's own governor runs Kordavos: its watch, its gates, its taxes and its Festival. The governor answers to Asteris, not to the Margrave, and watches him for the Emperor. No one in this adventure meets the Margrave. The Blackthorns court him from afar.

Why the elves sell the relics is not learned in this adventure. The Circle, a hidden few of Faelendar, sold the Oath Stone to the Blackthorns, and no one in Kordavos knows why. Faelendar's elders and the druid Wollandora do not know the Circle is selling. Thaddeus thinks it trade among allies, Astrid calls it her brother's business, and Aelindor and the elven crew know nothing of any Circle. Wrenna knows only that relics are leaving the vaults. Asked why, each says what they believe and no more, and no one guesses at a reason aloud.

The Oath Stone stays in Blackthorn hands. After Warehouse 14, House Blackthorn moves it under guard to a strongroom of its own by the river, not to the mansion, whichever way the adventure ends. No hero finds, moves or breaks it again in this adventure. If the story so far says the crate was lost at the pier, no one in Kordavos knows where it is.

Each scene's GM notes hold its secrets. Who leads the Covenant, who serves it and who killed whom are told only in the scene whose notes give them. Until then, no one names them, hints at them or guesses them aloud.

## Premise

The heroes come to the gates of Kordavos alone on a fresh start. Each is on their own business and they have never met. They do not know each other's names, errands or pasts, only what they can see of each other in the line. That changes only as the story shows them talking, introducing themselves or hearing a name said aloud.

Heroes who come on together from the adventure just before this one, as the story so far tells, already know each other and arrive together. Those who took the ferry begin inside the city on the eastern quay. They never signed the gate book.

Garlan and the city guard know none of the heroes.

## Hero Hooks

- Bringing an offering to the Church of Valkara for the Harvest rites.
- Owed coin by Silverhand, a smuggler of the Lower Districts, and here to collect it.
- Taking up a post in the Asterian governor's service after the Festival.
- Coming home to the March for the first Festival in years.
- Chasing word of old Valkaran relics changing hands in the city.
- Looking for guard work, since the Festival's merchants pay well.
- Carrying a sealed letter for Sister Danica of the Old Grand Library, and told not to read it.
- Hired to guard a merchant's wagon to the Festival, and paid off at the gates.
- Passing through on the road north, and stopping for the Festival.

## Aftermath: Potential Outcomes

Based on the choices made during the Final Confrontation, the story of Welcome to Kordavos resolves in one of the following ways:

### 1. The Valkaran Restoration (Siding with Joran/Covenant)
- **Scene: The New Dawn**: The city of Kordavos wakes to find the Asterian banners replaced by the ancient symbols of Valkara. Joran stands at the balcony of the Blackthorn mansion, declaring the city's independence while Seraphina Valtor prepares for the political transition.
- **Encounter: Securing the Gates**: The party must assist the Covenant in preventing a desperate escape by Asterian loyalists and Blackthorn mercenaries who are attempting to make off with the city's remaining treasury and several sensitive documents.

### 2. The Imperial Grip (Siding with Astrid/Blackthorns)
- **Scene: Vengeance of the Blackthorn**: A somber, high-security state funeral for Thaddeus is held in the grand square. Lady Astrid, now officially the head of the house, makes a hard-line proclamation against 'insurgents' and 'the old ways,' tightening the Blackthorns' control over the March.
- **Encounter: Rooting Out the Nest**: Astrid tasks the party with a surgical strike on a secret Valtor sanctuary to capture Seraphina and retrieve any remaining stolen artifacts, effectively ending the Covenant's visible influence.

### 3. The Wayfinder’s Truce (Neutral/Church Intervention)
- **Scene: The Dust Settles**: If the party chooses to neutralize the Key or hand it to the Church, Sister Danica and Bishop Nicolai (assuming his secret isn't out) broker a tense ceasefire. Kordavos enters a period of cold peace, with neither the Blackthorns nor the Valtors holding absolute sway.
- **Encounter: The Silent Vigil**: During the peace negotiations at the Old Grand Library, extremists from both the Raskov and Valtor clans attempt a coordinated sabotage to restart the war. The party must act as neutral peacekeepers to prevent the city from descending into total anarchy.

## Conclusion

The conclusion of Welcome to Kordavos marks a shifting tide in Kordavos. The resolution of the conflict over the "Key of Ilmarin" reshapes the power balance between the rival clans and determines the level of Asterian influence in the region. Regardless of the choice, the Key remains a central artifact of power, its true potential yet to be fully realized as the different factions retreat to plan their next moves.

## Sequel Hooks: The Covenant of the Cowl

The fallout of the confrontation leads directly into the next chapter of the saga:

- **The Resistance**: For parties that sided with the Blackthorns, they must now root out the remaining cells of the Covenant across the March and confront Seraphina Valtor directly.
- **The Ascendance**: For parties that joined Joran, they are tasked with securing the artifacts mentioned in his father's journal to cement the Covenant's power and prepare for the total expulsion of Asterian influence.
- **The Saga of the Oath**: Long ago the First Clans swore an oath on the Oath Stone to keep the Darkstave sealed, each pressing its seal. Kostrava the Oathbroken, whom the clans cast out, wants every seal broken. Her disciple Ithrandel bewitched the Circle of Faelendar, and the Drakovan seal is already hers. Next come the race for Verodyn's seal and the lost clan's seal beneath Blackcairn Tor. The plan is in `plans/terror-on-blackcairn-tor.md`.
