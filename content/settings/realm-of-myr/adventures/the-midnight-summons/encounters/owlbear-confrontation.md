---
moduleOrder: 3
sceneTitle: "Path Through The Dark Forest"
sectionTitle: "Journey to the Standing Stones"
objective: "Fight off or escape the owlbear and press on to the Standing Stones."
id: "owlbear-confrontation"
type: "encounter"
title: "Owlbear Confrontation"
settingId: "realm-of-myr"
location: "tree-line"
adventureId: "the-midnight-summons"
landmark: "valkarr-woods/tree-line"
lighting: "dim"
npcs:
  - id: "owlbear"
    behavior: "Aggressively attacks any perceived threat. Will fight until heavily wounded or driven off."
    initialInitiative: 1
image: "https://d20-public.s3.us-east-1.amazonaws.com/images/settings/realm-of-myr/the-midnight-summons/owlbear-confrontation.png"
---

## Intro

{place: treeLine} Eyes shine in the tree line.

{actor: owlbear, target: thalbern, from: treeLine, pace: hurry} An owlbear crashes out of the undergrowth, fifteen feet of bear with the head of an owl.

{actor: owlbear, target: thalbern} It squawks, angry and territorial.

## GM Notes

The Owlbear attacks. A hard Animal Handling check, DC 20, lets Thalbern move past it. If he wins initiative and hides, a medium Stealth check, DC 15, lets him move past it. If Thalbern studies the Owlbear for wounds, snares, or cubs, tell plainly what he sees: it bears no hunting wounds, traps, or young nearby — only dried river mud on its claws and a frantic, territorial fury after loud two-legs disturbed the riverbank earlier tonight. If he falls to 0 hit points, Wollandora appears and drives off the Owlbear: transition to 'timely-rescue'. If he defeats the Owlbear, describe his victory in a sentence or two and transition to 'meeting-at-the-stones'.

**Speak with Animals.** Under *Speak with Animals*, the Owlbear roars in simple, agitated bursts: *"Too many two-legs tonight! Lanterns and heavy stone down by the water! Drop food and back off!"* Offering rations or backing away slowly while speaking to it lowers the pacify check to Persuasion or Animal Handling DC 12, letting Thalbern pass without further bloodshed.

**Speak with Dead.** If Thalbern slays the Owlbear and casts *Speak with Dead* on its remains, its hoarse spirit echoes only the disturbance that drove it onto the trail: *"Loud two-legs by the black water... lanterns, iron chains, and a humming stone dragged down the river bend."*

## Transitions

- To [[encounter:meeting-at-the-stones]] when Thalbern defeats the Owlbear, manages to evade it, successfully uses Animal Handling to pacify and move past it, or successfully rolls any other way to move past it.
- To [[encounter:timely-rescue]] when Thalbern falls to 0 hit points: Wollandora appears and drives off the Owlbear.
