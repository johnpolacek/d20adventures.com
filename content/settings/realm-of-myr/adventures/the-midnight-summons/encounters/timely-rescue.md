---
moduleOrder: 4
sceneTitle: "Path Through The Dark Forest"
sectionTitle: "Journey to the Standing Stones"
objective: "Catch your breath and follow Wollandora on to the Old Standing Stones."
id: "timely-rescue"
type: "encounter"
title: "Timely Rescue"
settingId: "realm-of-myr"
location: "tree-line"
adventureId: "the-midnight-summons"
landmark: "valkarr-woods/tree-line"
lighting: "dim"
npcs:
  - id: "wollandora"
    side: "party"
    behavior: "Protective of Thalbern, focused on getting to the meeting. Tends his wound once, quickly, gives him a moment to steady himself or cast healing if he wishes, and urges him toward the Standing Stones without physically dragging him against his will."
    limits:
      - "Tends the wound only once; refuses to hand over her staff and saves any deeper magic for the road."
      - "Will not explain the summons here; that waits for the stones."
    proactive: true
image: "https://d20-public.s3.us-east-1.amazonaws.com/images/settings/realm-of-myr/the-midnight-summons/timely-rescue.png"
transitionRules:
  - to: "back-home"
    takenWhen:
      any:
        - attacked: "wollandora"
        - judged: { id: "rescueChoice", equals: "home" }
  - to: "meeting-at-the-stones"
    takenWhen:
      judged: { id: "rescueChoice", equals: "stones" }
judge:
  questions:
    - id: "rescueChoice"
      ask: "What has Thalbern decided about going on to the Old Standing Stones with Wollandora? Asking a question, thanking her, catching his breath, or casting healing without saying whether he will go on or turn back is not a decision yet."
      from: "when Thalbern agrees to walk on to the Standing Stones with Wollandora."
      byWord: true
      choices:
        stones: "Thalbern agreed to walk on with Wollandora to the Old Standing Stones, or rose and set out with her toward them."
        home: "Thalbern explicitly refused to continue to the Standing Stones, slipped away or walked off toward his cottage, or drew weapons on or threatened Wollandora."
  sets:
    - when:
        attacked: "wollandora"
      setFlags:
        summons.turnedOnWollandora: true
---

## Intro

As the owlbear rears for a final blow, moonlight pierces the canopy.

{actor: wollandora, from: treeLine} Wollandora steps from the shadows, her staff glowing.

{speaker: wollandora, delivery: calm and commanding} That's enough, beast of the wood!

{actor: wollandora, effect: burst, element: nature} A wave of natural power stuns the owlbear and drives it back into the forest.

{actor: wollandora, target: thalbern, posture: kneel} Wollandora kneels in the moss and binds Thalbern's wound with quick craft. She rests her glowing staff against his shoulder.

{speaker: wollandora, to: thalbern, delivery: gently} You look like you've seen better nights, ranger.

{actor: thalbern} Thalbern stirs on the cold moss, blinking back into the moonlight as the owlbear's crashing fades into the trees.

## GM Notes

Wollandora has already bound the wound and spoken to Thalbern in the intro. Do not repeat the binding or her line. She urges him toward the Standing Stones once, then waits for his choice.

If Thalbern asks her something on the way, she answers in a line and keeps walking. What the summons is about she saves for the stones.

**Wounds, healing, and staff.** If Thalbern demands her staff or a full magical healing, she refuses the staff plainly and says she has only enough craft left tonight to bind and steady him enough to walk — real rest waits until after the stones. Her quick binding (plus a brief steadying touch from her staff) is enough to get him on his feet.

**Exit beat.** Once Wollandora has tended his wound and spoken her line, give Thalbern room to catch his breath, cast *Cure Wounds* if he chooses, or ask a question before deciding. When he is ready to go on with her, move to [[encounter:meeting-at-the-stones]]. If badly battered Thalbern explicitly refuses to push deeper into the dark woods and insists on turning back to his cottage, Wollandora does not physically drag him — she accepts his choice with quiet regret and sees him safely onto the path home ([[encounter:back-home]]). The owlbear does not return.

**Approaches (Talk / Sneak / Fight):** **Talk:** Thank Wollandora, tend your wounds, or tell her plainly whether you will walk on to the stones or turn back home. **Sneak:** Slipping away into the brush to head home works without conflict — Wollandora respects Thalbern's choice rather than chasing him. **Fight:** The owlbear has fled and no enemies remain; drawing weapons on Wollandora ends her trust at once and leaves Thalbern to make his own way home (`back-home`).

## Transitions

- To [[encounter:meeting-at-the-stones]] when Thalbern agrees to walk on to the Standing Stones with Wollandora.
- To [[encounter:back-home]] when Thalbern explicitly refuses to continue to the Standing Stones and chooses to return to his cottage instead.
