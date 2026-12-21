---
moduleOrder: 2
sceneTitle: "Quiet Pier at Dawn"
sectionTitle: "Section One"
objective: "Decide what to do now the elves are gone and the crate stays aboard."
id: "the-transaction"
type: "encounter"
title: "The Transaction"
settingId: "realm-of-myr"
adventureId: "covert-cargo"
location: "forest-pier"
landmark: "valkarr-woods/forest-pier"
lighting: "dim"
roundBudget: 1
onEnter:
  setFlags:
    cargo.paid: true
npcs:
  - id: "npcs-1749163978757"
    behavior: "Reinhard stays inside the cabin beside the crate and watches Lyra closely, waiting on Silas's word and saying little. He stops Lyra if she tries to bolt, but stays beside her inside rather than taking the doorway from Silas."
    side: "none"
    initialInitiative: 0
  - id: "npcs-1749181492795"
    behavior: "Silas is pleased, the mission is almost over. Once the elves step off the boat, he lingers near the cabin doorway watching Lyra, ready to shut it behind them."
    side: "none"
    initialInitiative: 0
  - id: "npcs-1749184389465"
    behavior: "Aelar takes the scroll case from Silas in the intro and leaves the boat with his guard at once."
    leavesInIntro: true
    limits:
      - "Gone after the intro: takes no turns, says nothing more, and does not come back."
    side: "none"
    initialInitiative: 0
image: "https://d1dkwd3w4hheqw.cloudfront.net/images/settings/realm-of-myr/covert-cargo/encounters/the-transaction/1c232871-8395-4892-bcf9-543a03bede80.png?t=1749243102836"
---

## Intro

{actor: Silas, target: Aelar Moonglimmer, object: scrollcase, handObject: true} Silas hands the sealed scrollcase to the elf.

{speaker: Silas, delivery: quiet and controlled} As agreed.

{actor: Aelar Moonglimmer, target: Silas} Aelar checks the black wax.

{speaker: Aelar Moonglimmer, to: Silas, delivery: quiet and controlled} The Circle is appreciative. They trust this partnership will prove fruitful for all involved.

Aelar and his guard step off the boat and vanish into the trees.

## GM Notes

The elves have their payment and are gone, up the bank trail into the woods. They do not come back and take no side in what follows. Only Silas, Reinhard and Lyra are left aboard.

This is a brief 1-round beat before Silas and Reinhard turn on Lyra in [[encounter:battle-on-the-boat]]: once the round ends after the elves vanish into the trees, transition immediately to [[encounter:battle-on-the-boat]]. The deck planks around the crate are damp river timber with ordinary coiled mooring rope and no oil, tar, or hidden traps, and the sealed crate weighs about 500 pounds — far too heavy for one person to slide or pry open quickly; if a hero checks the deck, lantern, or crate underside, state plainly what they find rather than leaving the check unanswered. If a hero manages to lever the lid up a crack and peer inside, they glimpse only dark iron chains wrapped around a heavy carved stone seat (the Valkaran relic) before Silas shuts down any further tampering.

A watcher who shows himself here is a stranger to Silas and Reinhard. They order him off the boat and do not fight him yet: their business is Lyra, and the next scene is the fight.

Lyra's fee is to be paid in Kordavos once the job is done. If she asks after it, Silas puts her off until then and pays her nothing here.

**On the bank.** If Poppen or Thalbern searches the bank or woods or traces a noise, finding the other in hiding takes a Perception check, DC 15. Failure reveals nothing new. On success use a private action for the observer alone, with no target. Show only what he can see or hear from there, a patchwork waistcoat, a longbow or a footfall. No name, motive or answering glance. Anyone in earshot hears a shout. Anyone in sight sees a watcher shoot or step into the open. Keep earlier sightings, introductions and bargains. A signal seen only by the two stays private. Leave the answer to its recipient.

As the spearman leaves, show the watchers the clear gangway. If either promised a share of the payment, the elf is walking away with it. Leave the choice to keep the bargain, change it or break it to them. Do not delay the betrayal.

**Approaches (Talk / Sneak / Fight):** **Talk:** Pressing Silas about Lyra's fee or questioning the scrollcase buys a tense exchange before the betrayal erupts. **Sneak:** Watchers on the bank stay unseen (Stealth DC 15) while edging closer to the gangway before blades come out. **Fight:** Striking first against Silas or Reinhard jumps straight into `battle-on-the-boat` on the heroes' terms.

## Transitions

- To [[encounter:battle-on-the-boat]] when the single round after the handover ends.
