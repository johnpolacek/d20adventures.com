---
id: "the-midnight-summons"
type: "adventure"
title: "The Midnight Summons"
settingId: "realm-of-myr"
startEncounter: "broken-silence"
minPlayers: 1
maxPlayers: 1
premadeCharacters:
  - "thalbern"
nextAdventure: "covert-cargo"
playerDeath: false
rescue:
  encounter: "timely-rescue"
relationships:
  - actor: "thalbern"
    with: "wollandora"
    standing: "trusted old friend"
    note: "Elven druid who sent a red squirrel summoning him to the Old Standing Stones at midnight"
worldFlags:
  summons.pledgedToWollandora:
    type: "boolean"
    carryToNext: true
    journal:
      "true": "You pledged your word to Wollandora at the Standing Stones to track the stolen Valkaran relics, into Kordavos if they go there, and to send her no word."
      "false": "You turned away from Wollandora's summons and returned to your own quiet life in the Valkarr woods."
  summons.trailWarned:
    type: "boolean"
  summons.owlbearSearched:
    type: "boolean"
  summons.reachedStones:
    type: "boolean"
  summons.turnedOnWollandora:
    type: "boolean"
image: "https://d20-public.s3.us-east-1.amazonaws.com/images/settings/realm-of-myr/the-midnight-summons/meeting-at-the-stones.png"
---

## Teaser

A mysterious summons from an old druid friend draws a reclusive ranger into the wilds of the Valkarr forest.

## Summary

Thalbern, a ranger of the Valkarr woods, is called by his old friend, the druid Wollandora, to meet her at the Old Standing Stones at midnight. The balance of the forest could depend on it.

## Premise

Thalbern is a ranger of the Valkarr woods who lives alone at the edge of the trees and keeps clear of Kordavos politics. Wollandora is an elven druid of the Valkarr woods and his trusted old friend; she is never a stranger to him. Earlier this evening, a red squirrel brought Thalbern a note from Wollandora asking him to meet her at the Old Standing Stones at midnight because the balance of the forest could depend on it.
