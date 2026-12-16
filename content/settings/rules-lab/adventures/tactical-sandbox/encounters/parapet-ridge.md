---
id: "parapet-ridge"
type: "encounter"
title: "The Parapet Ridge"
settingId: "rules-lab"
adventureId: "tactical-sandbox"
sectionTitle: "Wing B: Mounted, 3D Elevation & Cover"
objective: "Engage or drive off the manticore perched on the 20-foot upper parapet using mounted movement, climbing/flight, and cover, then return to the courtyard."
lighting: "bright"
npcs:
  - id: "manticore"
    behavior: "Perches on the 20-foot stone parapet ledge and rains tail spikes down on heroes below; takes flight or drops to melee only if grounded or confronted on the upper tier."
    initialInitiative: 2
  - id: "warhorse"
    side: "party"
    waits: true
    behavior: "Stands ready on the lower courtyard terrace as a trained controlled mount for mounted movement, Dash, Disengage, or Dodge."
onLeave:
  - to: "courtyard-hub"
    set:
      sandbox.ridgeCleared: true
---

## Intro

Beyond the north gate, a broad gravel terrace runs beneath a twenty-foot limestone parapet wall accessible by a stone stair on the west side and an iron ladder on the east. Low stone merlons offer half cover along the yard, and atop the upper ledge a tawny-winged **Ridge Manticore** fans its barbed tail.

## GM Notes

Dedicated SRD 5.2.1 **Mounted Combat, 3D Elevation, Flying, Falling & Cover** encounter (pp. 14–16, 178–185):
- **3D Elevation & Falling:** The upper parapet stands 20 feet (6.1 m) above the lower terrace with a `dropEdge`. Being knocked or pushed off inflicts 2d6 Bludgeoning falling damage and Prone on landing; knocking a flying manticore Prone drops it to the ground unless it has Hover.
- **Climbing & Flying:** Climbing the ladder costs +1 ft per ft without a Climb Speed; *Fly* grants 60 ft Fly Speed directly to the upper ledge.
- **Cover:** Low stone barricades grant Half Cover (+2 AC and DEX saves); full wall corners grant Three-Quarters (+5 AC and DEX saves) or Total Cover.
- **Mounted Combat:** Mounting/dismounting the trained **Warhorse** (`warhorse`) costs half Speed; forced movement or being knocked Prone triggers a DC 10 DEX save to stay in the saddle.

## Transitions

- To [[encounter:courtyard-hub]] when the heroes drive off or defeat the manticore or withdraw back through the gate to the courtyard.
