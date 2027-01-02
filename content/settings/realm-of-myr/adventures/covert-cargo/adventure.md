---
id: "covert-cargo"
type: "adventure"
title: "Covert Cargo"
settingId: "realm-of-myr"
startEncounter: "the-shipment"
minPlayers: 3
maxPlayers: 3
premadeCharacters:
  - "1749159962941"
  - "1749307435667"
  - "thalbern"
nextAdventure: "welcome-to-kordavos"
playerDeath: false
strangers: true
relationships:
  - actor: "1749159962941"
    with: "npcs-1749181492795"
    standing: "Blackthorn agent who hired her"
    note: "Hired Lyra to inspect the Valkaran relic aboard the tug"
    symmetric: false
  - actor: "npcs-1749181492795"
    with: "1749159962941"
    standing: "hired scholar inspecting the crate"
    symmetric: false
  - actor: "1749159962941"
    with: "npcs-1749163978757"
    standing: "Blackthorn enforcer escorting her"
    symmetric: false
  - actor: "npcs-1749163978757"
    with: "1749159962941"
    standing: "hired scholar inspecting the crate"
    symmetric: false
  - actor: "npcs-1749181492795"
    with: "npcs-1749163978757"
    standing: "House Blackthorn partner"
  - actor: "npcs-1749184389465"
    with: "npcs-1749243869357"
    standing: "Faelendar guard"
    symmetric: false
  - actor: "npcs-1749243869357"
    with: "npcs-1749184389465"
    standing: "Faelendar leader"
    symmetric: false
worldFlags:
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
  cargo.earlyAmbush:
    type: "boolean"
  cargo.lyraAway:
    type: "boolean"
  cargo.lyraAshore:
    type: "boolean"
  cargo.lineCut:
    type: "boolean"
  cargo.adrift:
    type: "boolean"
  cargo.tugLoose:
    type: "boolean"
  cargo.tugLast:
    type: "boolean"
  cargo.aground:
    type: "boolean"
    journal:
      "true": "The tug ran aground by the hidden pier, with the sealed crate aboard. Nobody will float it without men and ropes."
  cargo.searched:
    type: "boolean"
  cargo.stowaway:
    type: "boolean"
  cargo.allAboard:
    type: "boolean"
    journal:
      "true": "You rode into Kordavos hidden aboard Blackthorn’s tug, and saw the sealed crate go into a shed marked 14 on the quay."
  cargo.lyraOut:
    type: "boolean"
  cargo.lyraWarned:
    type: "boolean"
  cargo.silasCharmed:
    type: "boolean"
  cargo.waited:
    type: "boolean"
    carryToNext: true
    journal:
      "true": "You waited at the hidden pier. At nightfall eight of House Blackthorn's people came for the crate."
  cargo.waiting:
    type: "boolean"
  cargo.unwatched:
    type: "boolean"
  cargo.trapLaid:
    type: "boolean"
  cargo.menAtPier:
    type: "boolean"
  cargo.menRoused:
    type: "boolean"
  cargo.menLoading:
    type: "boolean"
  cargo.menGone:
    type: "boolean"
  cargo.menOverheard:
    type: "boolean"
    carryToNext: true
    journal:
      "true": "You heard at the pier that the sealed crate was bound for Warehouse 14."
  cargo.menBeaten:
    type: "boolean"
    carryToNext: true
    journal:
      "true": "You drove off the eight who came to the hidden pier for the crate."
  cargo.elvesTracked:
    type: "boolean"
    journal:
      "true": "You tracked the elves who brought the crate north, toward Faelendar, until their trail went into a stream."
  cargo.tally:
    type: "boolean"
    carryToNext: true
    journal:
      "true": "The tally under the wax seal names Warehouse 14 on Kordavos Quay and the account of T.B."
  summons.pledgedToWollandora:
    type: "boolean"
    carryToNext: true
    journal:
      "true": "You pledged your word to Wollandora at the Standing Stones to track the stolen Valkaran relics, into Kordavos if they go there, and to send her no word."
      "false": "You refused Wollandora at the Standing Stones, choosing to investigate the river pier on your own terms."
  crate.reachedKordavos:
    type: "boolean"
    carryToNext: true
    journal:
      "true": "The river boat carried the sealed crate on downstream toward Kordavos."
      "false": "The crate did not reach Kordavos on Blackthorn's riverboat."
  crate.custody:
    type: "enum"
    values: ["blackthorn-tug", "left-at-pier", "hidden-sunk", "hidden-ashore"]
    carryToNext: true
    journal:
      blackthorn-tug: "House Blackthorn's riverboat carried the sealed crate downstream toward Kordavos."
      left-at-pier: "You left the sealed crate aboard the riverboat, at the hidden pier."
      hidden-sunk: "You sank the sealed crate in the shallows of the Mordava, by the hidden pier."
      hidden-ashore: "You dragged the sealed crate ashore and hid it in the woods by the pier."
  cargo.path:
    type: "enum"
    values: ["kordavos-road", "woods-hiding"]
    carryToNext: true
    journal:
      kordavos-road: "From the hidden pier, you set out toward Kordavos."
      woods-hiding: "From the hidden pier, you turned away from Kordavos into the Valkarr woods and river bends."
  road.approach:
    type: "enum"
    values: ["south-gate", "river-bank"]
    carryToNext: true
    journal:
      south-gate: "You took the Marquis Road openly up to the South Gate of Kordavos."
      river-bank: "You came into Kordavos by the river."
image: "https://d1dkwd3w4hheqw.cloudfront.net/images/settings/realm-of-myr/covert-cargo/0897705a-12e6-42d8-9d96-d38faa1063ca.png?t=1749244724241"
---

## Teaser

Docked on a discreet pier on a quiet fork of the Mordava River just before dawn, a river boat bearing a secret shipment bound for Kordavos sets a clandestine plot in motion.

## Summary

Three strangers come to a hidden pier before dawn. Lyra, a scholar, is aboard to examine a relic for the Blackthorn family. Poppen, a halfling who means to become a master purloiner, watches from the trees. Thalbern, a ranger, has followed the elven druid Wollandora’s lead about stolen Valkaran relics.

## Premise

Lyra, Poppen and Thalbern have never met and are not working together. Lyra came aboard with Silas and Reinhard, who hired her. She knows they serve the Blackthorn family of Kordavos. She does not know Poppen or Thalbern, their names, or that either is there.

Poppen followed rumors to the pier alone. He is spying on the pier from the bushes at the treeline above the gangway. He knows nobody here, by name or by sight, and knows nothing of the deal, the crate or anyone's orders beyond what he sees and overhears.

Thalbern is alone. He watches from a thicket on the bank below the stern, well away from Poppen's bushes. He knows nobody here, by name or by sight, and does not know what is in the crate or who is buying it.

Poppen and Thalbern do not know of each other. Neither has seen or heard the other, and each believes he is the only one watching. Either can scan the bank for lookouts. Spotting a stranger in cover tells only the watcher who spotted him. Someone who steps into plain view or calls out gives himself away to those who can see or hear him.

Once a watcher notices the other, he can keep out of sight and follow him, warn him, or risk making contact. A signal seen or a whisper heard lets the other answer on his own turn. Either can bargain, bluff or walk away. Each remembers only what he witnessed or was told, including any name given, signal agreed or promise made. Neither owes the other his trust.

Nobody here knows what is in the crate: not Lyra, not Silas or Reinhard, not Aelar or his guard. Those in the deal were told only that it holds an old Valkaran relic. Nobody has seen inside, and the crate is not opened in this adventure. Nobody says or guesses what the relic is, its shape or what it is made of. Magic can show that it is enchanted, and no more than the scene says of that.

Silas, Reinhard and the elves do not know Poppen or Thalbern, or that anyone is watching. If either is noticed he is a stranger to them, an unknown voice or a figure with no name.

Aelar and his guard are here only to trade the crate. Once Silas hands over the payment they leave the boat, go up the bank trail into the woods and do not come back. They take no side in anything that happens after.
