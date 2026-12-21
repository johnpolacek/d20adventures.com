---
moduleOrder: 3
sceneTitle: "Quiet Pier at Dawn"
sectionTitle: "Section One"
objective: "Ride out the standoff between Silas and Aelar over what the crate is worth."
id: "the-fake"
type: "encounter"
title: "The Fake"
settingId: "realm-of-myr"
adventureId: "covert-cargo"
location: "forest-pier"
landmark: "valkarr-woods/forest-pier"
lighting: "dim"
transitionRules:
  - to: "the-transaction"
    requires:
      notFlag: "cargo.caseStolen"
variants:
  - when:
      flag: "cargo.caseStolen"
    gmNotes: "The payment is missing. Silas cannot pay, even on a nod or at the deadline. He discovers the loss when he reaches for the case. Aelar refuses credit and withdraws with his guard when the men turn on Lyra. The thief keeps the case. Never repeat the theft or handover."
npcs:
  - id: "npcs-1749163978757"
    behavior: "Reinhard will follow Silas’s lead and orders."
    side: "none"
    initialInitiative: 0
  - id: "npcs-1749181492795"
    behavior: "Silas will want to figure out who is telling lies - Lyra or Aelar. He will not attack the elves under any circumstances. If he runs out of options, he pays only if he still has the case. Otherwise he turns on Lyra."
    side: "none"
    initialInitiative: 0
  - id: "npcs-1749184389465"
    behavior: "Aelar will vigorously defend his honor. He does not wish for a fight but will defend himself if necessary."
    side: "none"
    initialInitiative: 0
pockets:
  - id: "silas-scrollcase"
    sharedFrom: "the-shipment"
    stolenFlag: "cargo.caseStolen"
    heldObject: "scrollcase"
    npcId: "npcs-1749181492795"
    name: "Blackthorn Sealed Scrollcase"
    kind: "pack"
    packEntry:
      id: "blackthorn-scrollcase"
      kind: "custom"
      name: "Blackthorn Sealed Scrollcase"
      description: "A waxed black scrollcase stamped with the Blackthorn seal — Silas's payment for the Circle."
      valueCp: 5000
    dc: 16
    severity: "major"
  - id: "silas-purse"
    sharedFrom: "the-shipment"
    npcId: "npcs-1749181492795"
    name: "Silas's Coin Purse"
    kind: "copper"
    copper: 1500
    dc: 13
    severity: "petty"
image: "https://d1dkwd3w4hheqw.cloudfront.net/images/settings/realm-of-myr/covert-cargo/encounters/the-fake/7b96ca3c-db72-4559-8f8d-59dacbba3185.png?t=1749300003015"
---

## Intro

{place: saloon} A cold silence falls over the cabin.

{actor: Silas, target: Aelar Moonglimmer} Silas blocks the door, a hand crossbow aimed at Aelar.

{speaker: Silas, to: Aelar Moonglimmer, delivery: silken threat} There seems to have been a misunderstanding. My employers do not appreciate being sold worthless trinkets.

{actor: Reinhard, target: Aelar Moonglimmer} Reinhard growls, a hand on his mace.

{speaker: Reinhard, to: Aelar Moonglimmer, delivery: snarling} You have nerve, elf.

{actor: Aelar Moonglimmer, target: Silas} Aelar bristles.

{speaker: Aelar Moonglimmer, to: Silas, delivery: spitting} Worthless?

{actor: Aelar Moonglimmer, target: 1749159962941} He glances at Lyra.

{speaker: Aelar Moonglimmer, to: Silas} Your arcanist is either a fool, or you mean to double-cross us!

## GM Notes

Unless charmed, Silas will try to detect if Lyra is lying. Reinhard will do whatever Silas commands.

While Silas has the payment, the deal does not fall through. Silas wants the relic, and Aelar will not take the crate back or leave without his payment. However Silas comes to judge Lyra's word, in the end he pays and takes the crate, and that is The Transaction. No one walks off with the crate here. Inside the sealed crate is the relic, a large, heavy sitting stone of about 500 pounds, carved by the Valkarans. No one lifts it out or holds it up here: the crate stays shut. The payment is the sealed scrollcase, not coin. Once Silas says he will pay, the scene ends on his word: the handover and the elves' leaving are told in The Transaction, so do not tell them here.

**On the bank.** If Poppen or Thalbern searches the bank or woods or traces a noise, finding the other in hiding takes a Perception check, DC 15. Failure reveals nothing new. On success use a private action for the observer alone, with no target. Show only what he can see or hear from there, a patchwork waistcoat, a longbow or a footfall. No name, motive or answering glance. Anyone in earshot hears a shout. Anyone in sight sees a watcher shoot or step into the open. Keep earlier sightings, introductions and bargains. A signal seen only by the two stays private. Leave the answer to its recipient.

While the crossbow holds everyone's eye, a watcher who spotted the other has a moment to signal him. If they can speak unheard, one can offer a distraction for a share of the payment or demand the crate be left alone. Keep the exchange private. A nod about the case commits neither of them to helping the scholar.

Aelar and his guard are here only to trade the crate. Once Silas hands over the payment they leave the boat, go up the bank trail into the woods and do not come back. They take no side in anything that happens after.

**Approaches (Talk / Sneak / Fight):** **Talk:** Play Silas and Aelar against each other over the counterfeit claim (Deception or Persuasion DC 14) to fracture their bargain without violence. **Sneak:** Use the heated argument as cover to slip aboard, cut the mooring line, or vanish into the woods (Stealth DC 13). **Fight:** Attacking during the standoff immediately triggers steel on deck (`battle-on-the-boat`), though Aelar prefers to break away into the trees rather than die for Silas's cargo.

## Transitions

- To [[encounter:battle-on-the-boat]] when anyone attacks or Silas discovers the stolen payment and turns on Lyra as the elves withdraw unpaid.
- To [[encounter:the-escape]] when Lyra slips off the boat and flees into the dark woods on foot, abandoning the cabin standoff.
- To [[encounter:the-transaction]] when Silas decides to go ahead and make the deal even if he isn't sure about the relic's authenticity.
