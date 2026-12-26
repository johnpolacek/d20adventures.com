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
location: "black-market"
landmark: "kordavos/black-market"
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
    dc: 14
    severity: "petty"
puzzles:
  - id: "black-market-passphrase"
    label: "Black Market Passphrase"
    kind: "riddle"
    prompt: "Garrick blocks the curtained doorway and demands today's Black Market passphrase."
    answers:
      - "the moon keeps no ledger"
      - "moon keeps no ledger"
    summary: "Garrick nods once, steps aside, and parts the heavy velvet curtain into the Black Market."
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

If they simply attack, Garrick whistles for reinforcements from behind the curtain and fights on real 5e turns (using nonlethal blows to subdue rather than kill). Never narrate an unrolled beatdown: if Garrick and his men defeat the party, downed heroes come to in the alley outside with the curtain still guarded; if the party defeats or incapacitates Garrick and his backups, they can force the curtain and push into the market anyway (at the cost of Raskov hostility and an alert market).

**Fixed facts.** Today's passphrase is "The moon keeps no ledger." Garrick lets in anyone who gives it. A bribe of 10 gold or more, or a Persuasion, Deception, or Intimidation check against DC 15, also works, as do Stealth, *Invisibility*, *Charm Person*, *Suggestion*, or *Disguise Self*. A failed check costs a round of haggling or prompts the party to try another tactic (or step back into the Lower Districts to learn the passphrase) — **Garrick never waves the party in for free just because time ran out.**

**Guarding the door.** A hero who shoves past Garrick without passing a check or spell finds two henchmen stepping out through the curtain to block the doorway. Garrick whistles them back only for the passphrase, a 10 gp bribe, a passed check, or successful magic. Garrick carries a 10 gp bribe purse on his belt (which a skilled thief can lift on Sleight of Hand DC 14), while his long dagger sits strapped tightly in plain view and cannot be lifted unfelt while he faces the party. Garrick knows nothing of Joran and says nothing of Silverhand. He only keeps the door.

**Holding Garrick.** A hero who grapples Garrick or drags him off the threshold clears it for that moment only. If he can still whistle, the two henchmen step out and fill the doorway. If his mouth is stopped in the same round (Athletics DC 15), no one comes, and the way in is open while he is held. The henchmen take orders from Garrick alone, and stay put without them. A spell that roots or binds him where he stands (*Entangle*, *Web*) is the same as a hold: his men still fill the doorway if he whistles, and he does not give up the door to be let loose. If the spell catches all who stand in the doorway, the way in is open while it lasts. A grab that misses costs one cold warning.

**No other way in.** The court has no side door, hatch or low window. Garrick takes a gem or trinket worth 10 gold or more in place of coin, and nothing on a promise.

**Buyers at the door.** Now and then a hooded buyer comes to the curtain and gives the passphrase under his breath. Perception DC 15 catches all of it. Asked for it, a buyer will not say it in Garrick's sight. Coin or Persuasion DC 13 wins it out of his hearing, in the lane. After three failed tries at the door, bring one such buyer, once.

## Transitions

- To [[encounter:labyrinthine-stalls]] when Garrick lets the party through (passphrase, 10 gp bribe, or DC 15 social check), they bypass him by stealth or magic, or they defeat/incapacitate the door guard.
- To [[encounter:finding-the-black-market]] when the party decides to step back out into the Lower Districts alleys to hunt down today's passphrase or find another angle.
- To [[encounter:kordavos-watchhouse-cell]] when caught in a witnessed crime by the watch and the party surrenders into custody.
