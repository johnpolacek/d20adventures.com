---
moduleOrder: 2
sceneTitle: "Path Through The Dark Forest"
sectionTitle: "Journey to the Standing Stones"
objective: "Stay hidden from the owlbear, or find a way past it to the stones."
id: "the-owlbear-prowls"
type: "encounter"
title: "The Owlbear Prowls"
settingId: "realm-of-myr"
location: "tree-line"
adventureId: "the-midnight-summons"
landmark: "valkarr-woods/tree-line"
mode: "exploration"
lighting: "dim"
npcs:
  - id: "owlbear"
    proactive: true
    behavior: "Hunts what it heard on the trail. While Thalbern is hidden from it, it gives its first turn to searching for him, and when the search finds nothing it moves on into the woods on its next turn. Once it has noticed or found him, or is attacked, it attacks and fights until heavily wounded or driven off."
    initialInitiative: 0
image: "https://d20-public.s3.us-east-1.amazonaws.com/images/settings/realm-of-myr/the-midnight-summons/owlbear-confrontation.png"
---

## Intro

{place: treeLine} Eyes shine in the tree line.

{actor: owlbear, from: treeLine, pace: walk} An owlbear shoulders out of the undergrowth, fifteen feet of bear with the head of an owl.

{actor: owlbear} It stops on the trail and tastes the air.

{actor: thalbern} Thalbern holds still in his hiding place, close enough to hear it breathe.

## GM Notes

Thalbern came here hidden, and the game says whether the Owlbear has noticed him. While he is hidden it does not know where he is. It searches the trail for what it heard, and the game rolls that search. If the search finds nothing, it moves off into the woods. Moving off past it without being noticed is a Stealth check, DC 13. Tossing a stone, branch, or ration into the brush to lure the Owlbear away without giving away his position is a Stealth or Sleight of Hand check, DC 13: on a success the beast turns toward the noise long enough for Thalbern to slip past it; on a failure it locks onto his movement and charges. If he shows himself, a hard Animal Handling check, DC 20, calms it and it wanders away. If Thalbern studies the Owlbear for wounds or odd behavior, tell plainly what he sees: it bears no fresh wounds or snares, only dried river mud on its claws and a restless, bristling temper — spooked off its usual ridge by loud intruders who passed down toward the water earlier tonight.

If it notices or finds him, or he attacks it, calls out, or fails a check, the Owlbear charges immediately to attack (closing the distance on its turn if he is farther than 40 feet back, then striking as soon as it reaches melee). The fight happens here, in this encounter. If he defeats it or drives it off, say in a sentence how the fight ends. If he falls to 0 hit points, Wollandora appears and drives off the Owlbear.

**Speak with Animals.** Under *Speak with Animals*, the Owlbear hoots and grunts in simple, territorial thoughts: *"My trail. Loud two-legs dragged heavy cold stone past the water and woke the woods. Leave meat or leave my trees."* Tossing rations or promising to pass quietly on a Persuasion check (DC 12) calms it and lets Thalbern walk past without fighting.

**Avoid Fight:** Keep still in the ferns (Stealth DC 13) or toss rations or a stone to draw the owlbear off the path and slip past without combat.

## Transitions

- To [[encounter:meeting-at-the-stones]] when the Owlbear moves on without finding Thalbern, he slips past it with a successful Stealth check (DC 13), lures it off-trail with a tossed stone or ration (Stealth or Sleight of Hand DC 13), calms it via *Speak with Animals* (Persuasion DC 12) or Animal Handling (DC 20), or defeats it or drives it off.
- To [[encounter:back-home]] when Thalbern slips safely away from the trail and explicitly chooses to turn back to his cottage instead of continuing to the Standing Stones.
- To [[encounter:timely-rescue]] when Thalbern falls to 0 hit points: Wollandora appears and drives off the Owlbear.
