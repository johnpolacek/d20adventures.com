---
moduleOrder: 1
sceneTitle: "Path Through The Dark Forest"
sectionTitle: "Journey to the Standing Stones"
objective: "Reach the Old Standing Stones by midnight, and mind what moves in the dark."
id: "broken-silence"
type: "encounter"
title: "Broken Silence"
settingId: "realm-of-myr"
location: "valkarr-forest"
adventureId: "the-midnight-summons"
landmark: "valkarr-woods/dark-trail"
lighting: "dim"
image: "https://d20-public.s3.us-east-1.amazonaws.com/images/settings/realm-of-myr/the-midnight-summons/broken-silence-2.png"
transitionRules:
  - to: "the-owlbear-prowls"
    takenWhen:
      any:
        - has: { id: "thalbern", condition: "invisible" }
        - judged: { id: "trailAction", equals: "evaded" }
  - to: "owlbear-confrontation"
    takenWhen:
      any:
        - judged: { id: "trailAction", equals: "provoked" }
        - all:
            - flag: "summons.trailWarned"
            - roundOver: true
        - all:
            - roundAtLeast: 2
            - not: { judged: "warned" }
judge:
  questions:
    - id: "trailAction"
      ask: "Has Thalbern either slipped out of sight from the approaching creature, or drawn it straight onto him on the trail? A successful Perception roll, casting Speak with Animals, pausing to listen, or standing ready without marching forward or shouting is neither of these."
      from: "when Thalbern successfully rolls to hide, climb out of sight, evade, or withdraw before the creature arrives."
      choices:
        evaded: "Thalbern succeeded on a roll to hide, climb out of sight, evade, or withdraw off the trail before the creature arrived."
        provoked: "Thalbern failed a Stealth or Perception roll, marched noisily forward into the clearing, or shouted or called out a challenge into the dark."
    - id: "warned"
      ask: "Has Thalbern been warned that a large creature (or owlbear) is approaching, by a successful Perception check or by casting Speak with Animals and hearing the owls or squirrels?"
      from: "A successful Perception roll (or casting *Speak with Animals* to listen to the owls and squirrels overhead) warns Thalbern of the approaching beast"
  sets:
    - when:
        judged: "warned"
      setFlags:
        summons.trailWarned: true
---

## Intro

Thalbern is a ranger of the Valkarr woods, raised by forest elves. He lives alone at the edge of the trees and keeps clear of Kordavos and its politics.

This evening a red squirrel brought him a note from Wollandora, an elven druid and his trusted friend: Meet me at the Old Standing Stones at midnight. The balance of the forest could depend on it.

{actor: thalbern, place: trailNorth, pace: sneak} Midnight is near. Thalbern moves quietly through the dark undergrowth.

{place: treeLine, sound: crack} A sharp crack breaks the hush. Something large has stepped on a branch.

## GM Notes

This is the first scene of the game, and it teaches a new player how to play while the story starts. Keep every reply short and plain. Do not explain the rules or the screen. End each reply by naming one or two things Thalbern could do next, in the story's own words, so a new player sees what they might type.

The Old Standing Stones are deeper in the Valkarr woods, not toward Kordavos.

If Thalbern investigates, call for an easy Perception check, DC 10. On a success he knows a large creature is approaching quickly. On 18 or higher he knows it is an Owlbear.

A successful Perception roll (or casting *Speak with Animals* to listen to the owls and squirrels overhead) warns Thalbern of the approaching beast — **keep this scene open for one reaction beat** so he can act on what he just learned (slip off the trail to hide, climb a bough, ready rations, or stand his ground). Never jump straight to `owlbear-confrontation` on the same round he casts *Speak with Animals* or passes Perception. As soon as Thalbern successfully hides, evades, or withdraws (including any successful Stealth or Hide roll), transition immediately at the end of that round to `the-owlbear-prowls` (never keep this scene open an extra round after a successful Hide): the Owlbear comes out onto the trail and the game checks whether it notices him. If he fails a Stealth or Perception roll, marches noisily forward, shouts a challenge, or stands his ground on the open trail after being warned, transition to `owlbear-confrontation` so the Owlbear enters the active encounter as an NPC.

If combat ensues and Thalbern falls to 0 hit points, Wollandora appears and drives off the Owlbear.

**Speak with Animals.** If Thalbern casts *Speak with Animals* and listens to the night owls or red squirrels overhead, they chatter that "the big feathered bear" is prowling the fern bend just ahead, rattled since loud two-legs passed down toward the river earlier tonight. This warns him without forcing a Perception roll.

**Approaches (Talk / Sneak / Fight):** **Talk:** Calling out into the dark woods draws no human answer—only the distant crack of branches as the owlbear investigates. **Sneak:** To hide in the ferns, use Hide (Dexterity, Stealth DC 15). On success, go to `the-owlbear-prowls` and let the game determine whether the Owlbear notices him. **Fight:** Drawing bow or blade and marching noisily into the clearing invites a head-on charge (`owlbear-confrontation`).

## Transitions

- To [[encounter:the-owlbear-prowls]] when Thalbern successfully rolls to hide, climb out of sight, evade, or withdraw before the creature arrives.
- To [[encounter:owlbear-confrontation]] when Thalbern fails a Stealth or Perception roll, advances noisily into the clearing, calls out a challenge, or stands his ground on the open trail on the beat after being warned (never trigger this on the same round he casts *Speak with Animals* or passes Perception).
- To [[encounter:timely-rescue]] when Thalbern falls to 0 hit points, Wollandora appears and drives off the Owlbear: go to timely-rescue.
