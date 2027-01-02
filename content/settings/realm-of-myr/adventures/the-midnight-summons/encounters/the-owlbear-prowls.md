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
# If he rolled Hide in broken-silence, that Stealth total is kept and checked against Passive Perception;
# if he climbed out of sight or withdrew without Hide, he still opens hidden here.
startsHidden: ["thalbern"]
npcs:
  - id: "owlbear"
    proactive: true
    searches:
      when:
        not: { flag: "summons.owlbearSearched" }
      never:
        flag: "summons.owlbearSearched"
    behavior: "Hunts what it heard on the trail. While Thalbern is hidden from it, it gives its first turn to searching for him, and when the search finds nothing it moves on into the woods on its next turn. Once it has noticed or found him, or is attacked, it attacks and fights until heavily wounded or driven off."
    initialInitiative: 0
image: "https://d20-public.s3.us-east-1.amazonaws.com/images/settings/realm-of-myr/the-midnight-summons/owlbear-confrontation.png"
transitionRules:
  - to: "back-home"
    takenWhen:
      judged: { id: "evadedWay", equals: "home" }
  - to: "meeting-at-the-stones"
    takenWhen:
      any:
        - out: "owlbear"
        - bloodied: "owlbear"
        - judged: "owlbearGone"
        - judged: { id: "evadedWay", equals: "stones" }
judge:
  questions:
    - id: "owlbearGone"
      ask: "Has the Owlbear left the trail or wandered off into the woods, after failing to find Thalbern, after being calmed by a successful Animal Handling check, or after being driven off or fleeing? Searching the trail, sniffing, or pausing does not count."
      from: "when the Owlbear moves on without finding Thalbern"
      byGame:
        all:
          - flag: "summons.owlbearSearched"
          - has: { id: "thalbern", condition: "invisible" }
          - not: { attacked: "anyone" }
          - roundOver: true
    - id: "evadedWay"
      ask: "Has Thalbern got cleanly past or safely away from the Owlbear (by a successful Stealth check to slip past, a successful Stealth or Sleight of Hand check to lure it off-trail with a stone or ration, or slipping cleanly away), or explicitly chosen to turn back home once clear of it? A failed check, merely holding still in hiding, or a plan not yet done does not count."
      from: "he slips past it with a successful Stealth check (DC 13), lures it off-trail with a tossed stone or ration (Stealth or Sleight of Hand DC 13)"
      choices:
        stones: "Thalbern slipped past or lured the Owlbear off-trail to continue toward the Standing Stones (with no choice to turn back home)."
        home: "Thalbern is safely clear of the Owlbear and explicitly chose to turn back to his cottage instead of continuing to the Standing Stones."
  sets:
    - when:
        all:
          - searched: "owlbear"
          - not: { attacked: "anyone" }
      setFlags:
        summons.owlbearSearched: true
---

## Intro

{place: treeLine} Eyes shine in the tree line.

{actor: owlbear, from: treeLine, pace: walk} An owlbear shoulders out of the undergrowth, fifteen feet of bear with the head of an owl.

{actor: owlbear} It stops on the trail and tastes the air.

{actor: thalbern} Thalbern holds still in his hiding place, close enough to hear it breathe.

## GM Notes

Thalbern came here hidden, and the game says whether the Owlbear has noticed him. While he is hidden it does not know where he is. It searches the trail for what it heard, and the game rolls that search. If the search finds nothing, it moves off into the woods. Moving off past it without being noticed is a Stealth check, DC 13. Tossing a stone, branch, or ration into the brush to lure the Owlbear away without giving away his position is a Stealth or Sleight of Hand check, DC 13: on a success the beast turns toward the noise long enough for Thalbern to slip past it; on a failure it locks onto his movement and charges. If he shows himself, a hard Animal Handling check, DC 20, calms it and it wanders away. If Thalbern studies the Owlbear for wounds or odd behavior, tell plainly what he sees: it bears no fresh wounds or snares, only dried river mud on its claws and a restless, bristling temper — spooked off its usual ridge by loud intruders who passed down toward the water earlier tonight.

If it notices or finds him, or he attacks it, calls out, or fails a check, the Owlbear charges immediately to attack (closing the distance on its turn if he is farther than 40 feet back, then striking as soon as it reaches melee). The fight happens here, in this encounter. If he defeats it or drives it off, say in a sentence how the fight ends. If he falls to 0 hit points, Wollandora appears and drives off the Owlbear.

The Owlbear is a Monstrosity. Spells that let Thalbern talk to Beasts have no effect on it. It knows no language. Show its fear through its posture and cries. If Thalbern looks for what disturbed it, deep drag marks and boot prints lead toward the river.

**Avoid Fight:** Keep still in the ferns (Stealth DC 13) or toss rations or a stone to draw the owlbear off the path and slip past without combat.

## Transitions

- To [[encounter:meeting-at-the-stones]] when the Owlbear moves on without finding Thalbern, he slips past it with a successful Stealth check (DC 13), lures it off-trail with a tossed stone or ration (Stealth or Sleight of Hand DC 13), calms it with Animal Handling (DC 20), or defeats it or drives it off.
- To [[encounter:back-home]] when Thalbern slips safely away from the trail and explicitly chooses to turn back to his cottage instead of continuing to the Standing Stones.
- To [[encounter:timely-rescue]] when Thalbern falls to 0 hit points: Wollandora appears and drives off the Owlbear.
