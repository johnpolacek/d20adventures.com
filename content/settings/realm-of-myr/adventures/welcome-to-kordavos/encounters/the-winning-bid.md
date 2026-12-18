---
moduleOrder: 22
sceneTitle: "The Auction"
sectionTitle: "The Black Market"
objective: "Decide how to follow Silverhand and the map out of the Black Market."
id: "the-winning-bid"
type: "encounter"
title: "The Winning Bid"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "auction-hall"
landmark: "kordavos/auction-hall"
roundBudget: 2
mode: "exploration"
lighting: "dim"
hotspots:
  - id: "lectern"
    kind: "prop"
    label: "Empty Lectern"
    prompt: "Glance at the auctioneer's empty lectern as the gavel ends the night's lots"
    note: "The map case is already in the representative's hands; the auctioneer closes the books."
    at: [0.0, -1.0]
    radius: 1.5
    height: 1.6
  - id: "sideExit"
    kind: "exit"
    label: "Side Exit (Follow Silverhand)"
    prompt: "Slip toward the side exit to keep Silverhand and his guards in sight"
    note: "Follows Silverhand's entourage out into the winding alleys of the Lower Districts."
    to: "shadowing-silverhand"
    at: [7.95, 4.23]
    radius: 1.8
    height: 2.3
npcs:
  - id: "silverhand-representative"
    side: "none"
    silent: true
    behavior: "Leaves at once with the map case by the side exit, without a word."
  - id: "silverhand"
    side: "none"
    silent: true
    behavior: "Follows his representative out with his two silent guards, alert for anyone on his trail."
    limits:
      - "Never holds the map case."
  - id: "auctioneer"
    side: "none"
    behavior: "Closes the sale and ends the night's auction. The map was the last lot. Pays the departing buyers no mind."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726458036467"
---

## Intro

{actor: auctioneer} The gavel falls with a sharp crack.

{speaker: auctioneer, delivery: enthusiasm faltering} Sold! To the gentleman in black!

{actor: auctioneer, object: scrollcase} The auctioneer hands over the case holding the ancient map.

{actor: silverhand-representative, object: scrollcase} Silverhand’s representative takes it and slips toward the side exit.

{actor: silverhand} Silverhand rises, pulls his hood low, and follows with his two silent guards toward the Lower Districts.

## GM Notes

The representative carries the map case the whole way. Silverhand never holds it. The lectern is empty once the gavel falls. A hero who rushes the stage finds nothing to take, and the six house guards level their crossbows until they step down.

If the heroes caused a scene during the bidding, Silverhand lets it pass. He glances once at them on his way out and says nothing.

This is the moment for the players to decide how to follow. If they move too quickly, they might be spotted; if they wait too long, they'll lose the trail in the winding alleys. The focus should be on the map, which is the key to the next phase of their journey.

The auctioneer names no buyers and gives no addresses. If the party lingers, questions the room or turns for the inn, they step out at the end of the second round to see Silverhand's party just turning down a lane ahead, and the trail is still there to take.

**Approaches (Talk / Sneak / Fight):** **Talk:** Quiz nearby brokers or the auctioneer's runner (Persuasion or Insight DC 13) on where Silverhand's buyers stash won lots. **Sneak:** Slip out the rear curtain immediately behind Silverhand's entourage (Stealth DC 13) to get a clean head start on `shadowing-silverhand`. **Fight:** Lunging for the map on the auction floor turns the whole room's armed guards against the party at once.

## Transitions

- To [[encounter:shadowing-silverhand]] when the players choose to follow Silverhand and his entourage out of the auction house, or the second round has ended.
