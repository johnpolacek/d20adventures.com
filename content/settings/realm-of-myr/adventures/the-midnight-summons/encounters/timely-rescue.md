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
    behavior: "Protective of Thalbern, focused on getting to the meeting. Tends his wound once, quickly, then gets him moving toward the Standing Stones."
    limits:
      - "Does not linger at the rescue site: once the wound is tended she leaves with Thalbern, supporting him if he cannot walk alone."
      - "Tends the wound only once; refuses to hand over her staff and saves any deeper magic for the road."
      - "Will not explain the summons here; that waits for the stones."
    proactive: true
roundBudget: 2
image: "https://d20-public.s3.us-east-1.amazonaws.com/images/settings/realm-of-myr/the-midnight-summons/timely-rescue.png"
---

## Intro

As the owlbear rears for a final blow, moonlight pierces the canopy.

{actor: wollandora, from: treeLine} Wollandora steps from the shadows, her staff glowing.

{speaker: wollandora, delivery: calm and commanding} That's enough, beast of the wood!

{actor: wollandora, effect: burst, element: nature} A wave of natural power stuns the owlbear and drives it back into the forest.

{actor: thalbern} Thalbern stirs on the cold moss, blinking back into the moonlight as the owlbear's crashing fades into the trees.

## GM Notes

Wollandora quickly checks Thalbern's wounds. She says this once, when she first reaches him: "You look like you've seen better nights, ranger. Come, the stones are not far, and our business is urgent." Once it is in the story she never says it again, not even in other words, and not as they walk or arrive. Then she leads him to the Standing Stones.

If Thalbern asks her something on the way, she answers in a line and keeps walking. What the summons is about she saves for the stones.

**Wounds, healing, and staff.** If Thalbern demands her staff or a full magical healing, she refuses the staff plainly and says she has only enough craft left tonight to bind and steady him enough to walk — real rest waits until after the stones. Her quick binding (plus a brief steadying touch from her staff) is enough to get him on his feet.

**Exit beat.** As soon as Wollandora has tended his wound and spoken her line, Thalbern is able to go: narrate her helping him up and setting off, then move to [[encounter:meeting-at-the-stones]]. If he stalls, is too weak, or argues, she does not repeat herself — she pulls his arm over her shoulder and walks him toward the stones by the end of round 2 at the latest. The owlbear does not return.

**Approaches (Talk / Sneak / Fight):** **Talk:** Thank Wollandora and ask what drove the owlbear onto the path as she tends Thalbern's bruises. **Sneak:** Slipping off into the dark while bruised achieves nothing; Wollandora already knows the woods and waits patiently on the trail. **Fight:** The owlbear has fled and no enemies remain; drawing weapons on Wollandora only earns a stern rebuke before she walks on toward the stones.

## Transitions

- To [[encounter:meeting-at-the-stones]] when Thalbern is able to go to the Standing Stones with Wollandora.
