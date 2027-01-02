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
  summons.pledgedToWollandora:
    type: "boolean"
    carryToNext: true
    journal:
      "true": "You pledged your word to Wollandora at the Standing Stones to track the stolen Valkaran relics."
      "false": "You refused Wollandora's charge at the Standing Stones and returned to your own quiet life in the Valkarr woods."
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
      south-gate: "You came into Kordavos by the South Gate."
      river-bank: "You came into Kordavos by the river."
  # The journal says what the heroes did with the crate (`crate.custody`), and never that it has come in since.
  crate.reachedKordavos:
    type: "boolean"
    carryToNext: true
  # Blackthorn's men fetched it from the pier, and it came in on the second morning.
  crate.late:
    type: "boolean"
  crate.custody:
    type: "enum"
    values: ["blackthorn-tug", "left-at-pier", "taken-upriver", "hidden-sunk", "hidden-ashore", "returned-wollandora"]
    carryToNext: true
    journal:
      blackthorn-tug: "House Blackthorn's riverboat carried the sealed crate downstream toward Kordavos."
      left-at-pier: "You left the sealed crate aboard the riverboat, at the hidden pier."
      taken-upriver: "You took the riverboat and its sealed crate upriver, and hid them under the willows."
      hidden-sunk: "You sank the sealed crate in the shallows of the Mordava, by the hidden pier."
      hidden-ashore: "You dragged the sealed crate ashore and hid it in the woods by the pier."
      returned-wollandora: "You turned upriver to bring the sealed crate back into Wollandora's keeping."
  crate.password:
    type: "boolean"
    journal:
      "true": "The manifest in Warehouse 14 gives the word that opens the river crate: Verodyn."
  cargo.waited:
    type: "boolean"
    carryToNext: true
  cargo.menBeaten:
    type: "boolean"
    carryToNext: true
  cargo.menOverheard:
    type: "boolean"
    carryToNext: true
    journal:
      "true": "You heard at the pier that the sealed crate was bound for Warehouse 14."
  cargo.caseStolen:
    type: "boolean"
    carryToNext: true
  cargo.paid:
    type: "boolean"
    carryToNext: true
  job.fee:
    type: "enum"
    values: ["accepted", "raised", "declined"]
  job.pierReport:
    type: "boolean"
  drake.outcome:
    type: "enum"
    values: ["captured", "dead", "free"]
  mansion.mikhail:
    type: "boolean"
    carryToNext: true
    journal:
      "true": "Mikhail traced the stolen deeds to an archive beneath the treasury. His last entry mentions six seals and one door."
  ilmarin.bearer:
    type: "string"
  kordavos.ending:
    type: "enum"
    values: ["the-new-dawn", "vengeance-of-the-blackthorn", "the-dust-settles", "the-fugitives"]
    carryToNext: true
    journal:
      the-new-dawn: "Joran claimed the Key and Kordavos woke under the old banners of Valkara."
      vengeance-of-the-blackthorn: "House Blackthorn took the Key and tightened its grip on Kordavos."
      the-dust-settles: "Sister Danica holds the Key for the Church. The governor witnessed a truce between the houses."
      the-fugitives: "We fled with the Key of Ilmarin. Both houses hunt us and the governor has issued warrants."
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
  docks.completed:
    type: "boolean"
  auction.relicOutcome:
    type: "enum"
    values: ["silverhand-won", "disrupted"]
    journal:
      silverhand-won: "Silverhand’s man won the Valkaran map at the Black Market auction."
      disrupted: "You caused a commotion during the bidding at the Black Market auction."
  silverhand.deal:
    carryToNext: true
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
      "true": "You recovered Thaddeus Blackthorn’s black-leather ledger from his private study."
  mansion.studyDoorOpen:
    type: "boolean"
  mansion.foundArchives:
    type: "boolean"
    journal:
      "true": "You uncovered the old Drakovan family archives hidden behind the Blackthorn wine cellar vault."
  mansion.foundAlcove:
    type: "boolean"
    journal:
      "true": "You found a hidden vault door behind a wine rack in the Blackthorn cellar."
  mansion.grateUnsealed:
    type: "boolean"
    journal:
      "true": "You broke through or bypassed the warded garden grate behind Blackthorn Mansion before Eamon arrived."
  watchhouse.foundDrain:
    type: "boolean"
    journal:
      "true": "You found a loose drain in the watchhouse cell that opens into a hidden sewer tunnel."
factions:
  - id: "house-blackthorn"
    name: "House Blackthorn"
  - id: "house-valtor"
    name: "House Valtor"
  - id: "house-raskov"
    name: "House Raskov"
  - id: "city-watch"
    name: "Kordavos City Watch"
relationships:
  - actor: "astrid-blackthorn"
    with: "thaddeus-blackthorn"
    standing: "older brother and head of House Blackthorn"
    note: "Astrid is Thaddeus's younger sister, never his daughter"
    symmetric: false
  - actor: "thaddeus-blackthorn"
    with: "astrid-blackthorn"
    standing: "younger sister"
    note: "Thaddeus is Astrid's older brother, never her father"
    symmetric: false
  - actor: "elara"
    with: "joran-antonov"
    standing: "missing younger brother"
    note: "Son of murdered scholar Mikhail Antonov"
    symmetric: false
  - actor: "joran-antonov"
    with: "elara"
    standing: "older sister"
    symmetric: false
  - actor: "bram"
    with: "elara"
    standing: "trusted friend who supplies the Dragonbone Inn"
  - actor: "bram"
    with: "joran-antonov"
    standing: "Elara's quiet brother"
    note: "Bram knows him only from carrying Elara's orders in, nothing of his secret life"
    symmetric: false
  - actor: "silverhand"
    with: "aldith"
    standing: "loyal half-orc bodyguard"
    symmetric: false
  - actor: "aldith"
    with: "silverhand"
    standing: "employer and leader"
    symmetric: false
  - actor: "silverhand"
    with: "kaelen"
    standing: "trusted scout and mage"
    symmetric: false
  - actor: "kaelen"
    with: "silverhand"
    standing: "employer and leader"
    symmetric: false
  - actor: "silverhand"
    with: "silverhand-representative"
    standing: "trusted agent"
    symmetric: false
  - actor: "silverhand-representative"
    with: "silverhand"
    standing: "employer and leader"
    symmetric: false
  - actor: "sister-danica"
    with: "eldrin-varokich"
    standing: "fellow scholar at the Old Grand Library"
image: "https://d1dkwd3w4hheqw.cloudfront.net/images/settings/realm-of-myr/march-of-davos/80383e3f-940a-41a7-89d5-90b605b6c646.png?t=1750364631668"
---

## Teaser

The March of Davos is a wild and rugged frontier in the realm of Myr, where the ancient traditions of its native Valkaran population clash with the ambitions of the Asterian Empire. This setting is rich with political intrigue, forgotten magic, and deep-seated tensions, particularly within its bustling capital, Kordavos. Adventurers are drawn to this land of opportunity, where fame, fortune, and hidden knowledge await those brave enough to seek them.

## Summary

The March of Davos, a wild frontier in the Realm of Myr, is a land of stark contrasts where the ancient ways of its native Valkaran people are constantly challenged by the expansionist Asterian Empire. Kordavos, the capital, is a trade hub full of political intrigue and forgotten magic. The heroes arrive during the annual Valkaran Harvest Festival and are drawn into the city's conflicts, first by a shipment missing from the books of a noble house, then by the search for Joran Antonov, a young man who vanished while looking into his father's death.

Three rival clans hold Kordavos: the Blackthorns, who took up Asterian customs to gain wealth and power, the Raskovs, smugglers and opportunists, and the Valtors, traditionalists close to the Church of Valkara. A secret order, the Covenant of the Cowl, moves behind events. The trail runs through the Black Market and a Blackthorn masquerade ball to a final reckoning over the Key of Ilmarin, an artifact that can seal or open any door. The Imperial treasury pays the watch. Whoever holds its payroll can keep the gates manned when the city changes hands. The governor keeps the vault behind Imperial wards. The Key can open them.

Margrave Aeron Davos founded the March some twenty-five years ago and rules it still, but he is old and spends his days holding the northern border, far from the city. The Emperor's own governor runs Kordavos: its watch, its gates, its taxes and its Festival. The governor answers to Asteris, not to the Margrave, and watches him for the Emperor. No one in this adventure meets the Margrave. The Blackthorns court him from afar.

Why the elves sell the relics is not learned in this adventure. The Circle, a hidden few of Faelendar, sold the Oath Stone to the Blackthorns, and no one in Kordavos knows why. Faelendar's elders and the druid Wollandora do not know the Circle is selling. Thaddeus thinks it trade among allies, Astrid calls it her brother's business, and Aelindor and the elven crew know nothing of any Circle. Wrenna knows only that relics are leaving the vaults. Asked why, each says what they believe and no more, and no one guesses at a reason aloud.

If the river crate arrived, the Oath Stone stays in Blackthorn hands: after Warehouse 14, House Blackthorn moves the 500-pound stone seat under armed guard into one of its fortified loyalist river counting houses along the lower quay (the same loyalist river counting houses that hold out across Kordavos's endings), not to the mansion. Heroes who saw the Stone at Warehouse 14 may report it to Sister Danica or Eamon, who note the fact honestly, though breaking into the guarded river counting house lies beyond this chapter. If the story so far says the crate was lost at the pier, no one in Kordavos knows where it is.

Each scene's GM notes hold its secrets. Who leads the Covenant, who serves it and who killed whom are told only in the scene whose notes give them. Until then no one gives those secrets away. Keep the deeper history of the Key and the motives of the Circle out of play.

## Premise

The heroes come to the gates of Kordavos alone on a fresh start. Each is on their own business and they have never met. They do not know each other's names, errands or pasts, only what they can see of each other in the line. That changes only as the story shows them talking, introducing themselves or hearing a name said aloud.

Heroes who come on together from the adventure just before this one, as the story so far tells, already know each other and arrive together.

Garlan and the city guard know none of the heroes. Visible heritage and dress can still be recognized on sight (such as the Stoneveil gate-ward sigil or Wayfinder robes of Thyra), without revealing anyone's name before it is given.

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

## Aftermath

The choice in the sanctuary decides who controls the Key. The Covenant has people in the watch ready to change sides if their wages are secure. The governor still commands the garrison. No one has won the March.

### The New Dawn

Joran or the surviving council uses the Key to reach the Imperial payroll. Seraphina calls in her promises, the watch opens the gates to the clans and the governor loses the city. The new council sends envoys north to dissuade the Margrave from marching.

### Vengeance of the Blackthorn

House Blackthorn seals the treasury for the governor. The watch stays loyal. The house seeks the Margrave's support as the raids on the Valtor chapels begin.

### The Dust Settles

Only an actual handover to Sister Danica earns the Church truce. The governor witnesses it. The envoys must bring its terms north for the Margrave's seal.

### The Fugitives

The heroes take the Key for themselves. Both houses pursue them. The governor signs warrants and the Raskovs see a chance to earn a favor. Beyond the city the heroes can seek the Margrave's protection.

## Sequel Hooks

Keep each ending's custody intact. The Key opens or seals a door, lock or ward on contact and intent, for any bearer. It needs no attunement or charges. It is unique. Witnesses can spread word of its use. Mikhail's journal points beneath the treasury. Leave the royal archives shut this chapter. The later revelations belong to the Saga of the Oath in `plans/saga-of-the-oath.md`.
