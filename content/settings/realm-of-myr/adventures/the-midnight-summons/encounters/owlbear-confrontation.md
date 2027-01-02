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
mode: "combat"
lighting: "dim"
npcs:
  - id: "owlbear"
    behavior: "Aggressively attacks any perceived threat. Will fight until heavily wounded or driven off."
    initialInitiative: 1
image: "https://d20-public.s3.us-east-1.amazonaws.com/images/settings/realm-of-myr/the-midnight-summons/owlbear-confrontation.png"
tagOptions:
  - id: "ranger-owlbear-sign"
    label: "Read the Owlbear's Territorial Stance"
    requires:
      class: ["ranger", "druid"]
    prompt: "Read the owlbear's posture and back slowly into the ferns without breaking eye contact"
    note: "A Ranger or Druid immediately reads the beast's territorial display (no cubs, driven off the river bend by lanterns), lowering the Animal Handling DC to 14 to calm the beast and slip past it toward the Standing Stones."
    to: "meeting-at-the-stones"
transitionRules:
  - to: "back-home"
    takenWhen:
      judged: { id: "trailCleared", equals: "home" }
  - to: "meeting-at-the-stones"
    takenWhen:
      any:
        - out: "owlbear"
        - bloodied: "owlbear"
        - judged: { id: "trailCleared", equals: "stones" }
judge:
  questions:
    - id: "trailCleared"
      ask: "Has Thalbern cleared or cleanly escaped the Owlbear by a settled roll or spell, calming it (Animal Handling), deterring it with torch and voice (Intimidation), driving it off, evading past it (Stealth), or breaking cleanly away? A failed roll, hiding only to keep fighting, running without breaking away cleanly, or a plan not yet done does not count."
      from: "when Thalbern defeats or drives off the Owlbear, evades it with Stealth (DC 15), calms it with Animal Handling (DC 20, or DC 14 after reading its stance), deters it with torch and voice (Intimidation DC 16), or clears the trail by another settled roll."
      choices:
        stones: "The Owlbear was calmed, deterred, or driven off, or Thalbern evaded past it to press on toward the Standing Stones (with no choice to turn back home)."
        home: "Thalbern broke cleanly away from (or cleared) the Owlbear and explicitly chose to retreat back to his cottage instead of heading to the Standing Stones."
---

## Intro

{place: treeLine} Eyes shine in the tree line.

{actor: owlbear, target: thalbern, from: treeLine, pace: hurry} An owlbear crashes out of the undergrowth, fifteen feet of bear with the head of an owl.

{actor: owlbear, target: thalbern, sound: shriek} It squawks, angry and territorial.

## GM Notes

The Owlbear attacks. A hard Animal Handling check, DC 20, lets Thalbern move past it. If he wins initiative and hides, a medium Stealth check, DC 15, lets him move past it. If Thalbern studies the Owlbear for wounds, snares, or cubs, tell plainly what he sees: it bears no hunting wounds, traps, or young nearby — only dried river mud on its claws and a frantic, territorial fury after loud two-legs disturbed the riverbank earlier tonight. If he falls to 0 hit points, Wollandora appears and drives off the Owlbear: transition to 'timely-rescue'. If he defeats the Owlbear, describe his victory in a sentence or two and transition to 'meeting-at-the-stones'.

The Owlbear is a Monstrosity. Spells that let Thalbern talk to Beasts have no effect on it. It knows no language. Show its fear through its posture and cries. If Thalbern looks for what disturbed it, deep drag marks and boot prints lead toward the river.

**Approaches (Talk / Sneak / Fight) & Avoid Fight:** **Talk / Avoid Fight:** Calm the agitated owlbear with rations and Animal Handling (DC 20, or DC 14 after reading its stance) or a sharp torch-and-voice deterrence (Intimidation DC 16) to pass without bloodshed. **Sneak / Avoid Fight:** Hide in the dense fern bank (Stealth DC 15) to evade it and slip on toward the stones. **Fight:** Defeating or bloodying the owlbear clears the trail straight to `meeting-at-the-stones`.

## Transitions

- To [[encounter:meeting-at-the-stones]] when Thalbern defeats or drives off the Owlbear, evades it with Stealth (DC 15), calms it with Animal Handling (DC 20, or DC 14 after reading its stance), deters it with torch and voice (Intimidation DC 16), or clears the trail by another settled roll.
- To [[encounter:back-home]] when Thalbern breaks away from the Owlbear cleanly and explicitly chooses to retreat back to his cottage instead of heading to the Standing Stones.
- To [[encounter:timely-rescue]] when Thalbern falls to 0 hit points: Wollandora appears and drives off the Owlbear.
