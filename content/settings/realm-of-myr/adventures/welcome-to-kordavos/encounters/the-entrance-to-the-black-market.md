---
moduleOrder: 18
sceneTitle: "The Black Market"
sectionTitle: "The Black Market"
objective: "Get past the guard at the curtained door into the Black Market."
id: "the-entrance-to-the-black-market"
type: "encounter"
title: "The Entrance to the Black Market"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
landmark: "kordavos/black-market"
roundBudget: 3
mode: "exploration"
lighting: "dim"
factionEffects: ["house-raskov"]
hotspots:
  - id: "court"
    kind: "place"
    label: "Alley Courtyard"
    prompt: "Look around the dim alley courtyard for another way past Garrick or signs of backup"
    note: "Two henchmen wait behind the curtain if anyone tries to shove past without the passphrase, coin, or a check."
    at: [0.0, 13.0]
    radius: 2.2
    height: 2.0
  - id: "doorway"
    kind: "exit"
    label: "Curtained Doorway"
    prompt: "Give Garrick the passphrase or bargain to pass through the curtained Black Market doorway"
    note: "Today's passphrase is 'The moon keeps no ledger'; 10 gold or a DC 15 Persuasion, Deception, or Intimidation check also opens the way."
    to: "labyrinthine-stalls"
    at: [0.0, 7.5]
    radius: 1.8
    height: 2.4
npcs:
  - id: "garrick"
    side: "none"
    behavior: "Suspicious and intimidating, but loyal to those he deems worthy."
    limits:
      - "Never waves the party in for nothing, not even to end a fight."
      - "Knows nothing of Joran and says nothing of Silverhand."
pockets:
  - id: "garrick-belt-purse"
    npcId: "garrick"
    name: "Garrick's Bribe Purse"
    kind: "copper"
    copper: 1000
puzzles:
  - id: "black-market-passphrase"
    label: "Black Market Passphrase"
    kind: "riddle"
    prompt: "Garrick blocks the curtained doorway and demands today's Black Market passphrase."
    answers:
      - "the moon keeps no ledger"
      - "moon keeps no ledger"
    summary: "Garrick nods once, steps aside, and parts the heavy velvet curtain into the Black Market."
    dc: 14
    severity: "petty"
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726436939251"
---

## Intro

Between two crumbling buildings, a heavy curtain hangs over a doorway of nailed planks. A faint snake-and-moon is scratched into the beam above. To those who know, it marks the hidden entrance to the Black Market.

{actor: garrick} A burly guard in a tattered hooded cloak stands before it, arms crossed, a long dagger in plain view in his belt.

{speaker: garrick, delivery: a low and gravelly grunt} Looking for something?

{actor: garrick} He steps forward to block the way.

## GM Notes

"No one gets in without the passphrase." 

The adventurers have several strategies at their disposal to gain access to the Black Market. They might rely on diplomacy or charm, using Charisma-based skills like Persuasion or Deception to sweet-talk or bluff their way past the guard. If they've overheard or gathered the passphrase through investigation or by asking the right people, they could simply recall it and gain entry. Alternatively, bribery is a practical option, with a well-timed offer of gold convincing the guard to look the other way. If the group prefers more aggressive tactics, they could use intimidation or threats to force the guard to let them through, showing their combat prowess or making veiled threats.

For a stealthier approach, they could attempt to sneak past using Dexterity (Stealth) or employ magic like Invisibility to bypass the guard unnoticed. If they find themselves without the necessary information, they might return to the streets to gather intelligence from the locals, using persuasion or intimidation to learn the passphrase or gain insights into how to bypass the guard. Magic spells like Charm Person, Suggestion, or even Disguise Self can also help manipulate the situation, giving the adventurers a creative edge in gaining access to the Black Market.

If they simply attack, the guard will call for reinforcements, a group of six henchmen. The henchmen beat the party down with clubs and do not kill. Downed heroes come to in the alley outside, bruised, with the curtain still guarded.

**Fixed facts.** Today's passphrase is "The moon keeps no ledger." Garrick lets in anyone who gives it. A bribe of 10 gold or more, or a Persuasion, Deception or Intimidation check against DC 15, also works. A failed check costs a round of haggling or a second try with another approach, not the market.

**No one forces the door.** A hero who shoves past Garrick finds two henchmen stepping out through the curtain to block it, and Garrick whistles them back only for the passphrase, a bribe or a passed check. Garrick never waves the party in for nothing, not even to end a fight. A brawl ends when the party stands down and pays, or is beaten down. Garrick knows nothing of Joran and says nothing of Silverhand. He only keeps the door.

Move on once Garrick lets the party through or they slip past him. If they have not got in by the end of the third round, he takes a bribe of whatever they offer and waves them in.

## Transitions

- To [[encounter:labyrinthine-stalls]] when Garrick lets the party through, they get past him by stealth or magic, or the third round has ended.
- To [[encounter:kordavos-watchhouse-cell]] when caught in a witnessed crime by the watch and the party surrenders into custody.

## Migration Context

Legacy section: The Black Market

Legacy scene: The Black Market
