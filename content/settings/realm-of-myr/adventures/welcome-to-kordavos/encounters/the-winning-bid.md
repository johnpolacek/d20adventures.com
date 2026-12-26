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
mode: "exploration"
lighting: "dim"
variants:
  - when:
      flag: { id: "auction.relicOutcome", equals: "disrupted" }
    intro: |
      Through the lingering commotion on the auction floor, the auctioneer snaps the gavel down hard to end the night's lots early.

      {actor: auctioneer, object: scrollcase} Under the cover of six levelled crossbows, he unlocks the silver chain and hands the map case hastily to Silverhand's representative.

      {actor: silverhand-representative, object: scrollcase} The man in black tucks the case inside his coat and slips rapidly toward the side exit.

      {actor: silverhand} Silverhand rises, fixes the adventurers with a cold, measuring stare over his silver gauntlet, and follows his men out into the Lower Districts.
    gmNotes: "The party disrupted the auction. Silverhand has marked their faces and leaves briskly with his escort on high alert — the party can still choose to shadow him (`shadowing-silverhand`) or walk away from the map toward the evening's ball preparations (`the-ambush`)."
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

The representative carries the map case clamped tight under his arm the whole way, flanked by Silverhand's two guards; lifting it by sleight of hand mid-stride is impossible without alerting the escort and the six crossbow guards. Silverhand never holds the map case, and remains on the hall side of the side exit until he steps out at the end of the scene. The lectern is empty once the gavel falls. A hero who rushes the stage finds nothing to take, and the six house guards level their crossbows until they step down.

If the heroes caused a scene during the bidding, Silverhand lets it pass. He glances once at them on his way out and says nothing.

This is the moment for the players to decide whether to follow Silverhand or leave the map alone. If they shadow him too closely, they risk being spotted. A tail spotted inside the hall gets one long look from Silverhand and nothing more: he starts no trouble under the auctioneer's roof, takes no excuse and gives no warning, and he leaves on schedule with his guards alert. If they decide the smuggler's map is not their fight and turn back toward the Dragonbone Inn or the masquerade ball preparations instead, honor that choice cleanly and transition to `the-ambush` as the Covenant strikes on their way out of the Lower Districts.

A hero who stands in the side exit is asked once, coldly, to move. If they stay, the two guards shoulder them aside without a blow, with an Athletics check at DC 15 to hold the doorway a moment longer. Silverhand answers no question here.

The auctioneer names no buyers and gives no addresses. Give the party space to weigh their options without forcing them out after an arbitrary timer.

**Approaches (Talk / Sneak / Fight):** **Talk:** Quiz nearby brokers or the auctioneer's runner (Persuasion or Insight DC 13) on where Silverhand's buyers stash won lots, or decide to leave the map alone and head back to prepare for the ball (`the-ambush`). **Sneak:** Slip out the rear curtain immediately behind Silverhand's entourage (Stealth DC 13) to get a clean head start on `shadowing-silverhand`. **Fight:** Lunging for the map on the auction floor turns the whole room's armed guards against the party at once.

## Transitions

- To [[encounter:shadowing-silverhand]] when the players choose to follow Silverhand and his entourage out of the auction house.
- To [[encounter:the-ambush]] when the players decline to chase Silverhand or the map and head back out of the Lower Districts toward the inn or the Blackthorn masquerade.
