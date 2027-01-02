---
moduleOrder: 1
sceneTitle: "Arrival at Kordavos"
sectionTitle: "Arrival At Kordavos"
objective: "Find your way from the quay to Harvest Square together."
id: "the-eastern-quay"
type: "encounter"
title: "The Eastern Quay"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "the-quay"
landmark: "kordavos/river-pier"
startWhen:
  flag: { id: "road.approach", equals: "river-bank" }
# A party all of whom came by the water opens here, whichever way the last of Covert Cargo went. With anyone else, it is the gate.
opensFor: ["river", "boat"]
recalls:
  boat: "{hero} rode into Kordavos hidden aboard Blackthorn’s tug, and saw the sealed crate go into a shed marked 14, with a tall man with a jagged scar left to guard it."
onEnter:
  setFlags:
    road.approach: "river-bank"
partyNaming: true
mode: "exploration"
lighting: "sunlight"
hotspots:
  - id: "quay"
    kind: "place"
    label: "Blackthorn Cart"
    prompt: "Look at the seal on the cart the porters waved through"
    note: "A black thorn pressed into red wax. The cart is bound for the festival kitchens."
  - id: "road"
    kind: "exit"
    label: "Harvest Square"
    prompt: "Follow the sound of the fiddles up to Harvest Square together"
    to: "the-harvest-festival"
    radius: 2.4
---

## Intro

{place: ships} A smuggler's barge slips back into the mist. Behind it the ferryman draws his oar across the water and the last ripple dies.

{place: quay} Two porters break the seals on a wool cart. The next cart bears a black thorn in red wax. They wave it through untouched.

{place: road} A boy with a basket of hot rolls calls down the steps, "Going to the dance? Best go together. You'll lose each other in the square."

## GM Notes

The river party is already inside Kordavos, off the barge or off Blackthorn's tug, where they hid. No gate, register, toll, watch debt or surety applies. Any fare is settled. Only new arrivals meet the others here. A newcomer is looking for the festival steps on this same quay. Give them one visible detail and leave introductions to the players. Keep any existing company name. If the heroes volunteer a name together, remember it. Never require a name.

Only travellers who learned the contents of the pier tally know its destination or account. A porter says the order to wave Blackthorn freight through came from above. He knows nothing of the pier or its cargo. The cart is headed to the kitchens. It holds onions, flour and salted pork for the festival cooks, with nothing magical, valuable or hidden under them. The boy with the rolls sells them for a copper each. He carries bread up from the bakehouse and knows nothing of the cart, the kitchens or who eats there. Keep the investigation of the warehouses for later.

## Transitions

- To [[encounter:the-harvest-festival]] when the party heads up the steps toward the music and Harvest Square.
