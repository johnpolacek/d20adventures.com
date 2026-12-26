---
moduleOrder: 28
sceneTitle: "The Blackthorn Mansion"
sectionTitle: "The Masquerade Ball"
objective: "Mingle with the masked guests and take the measure of the Blackthorns’ ball."
id: "inside-the-ball"
type: "encounter"
title: "Inside the Ball"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "blackthorn-mansion"
landmark: "kordavos/blackthorn-mansion"
mode: "exploration"
lighting: "bright"
hotspots:
  - id: "tables"
    kind: "place"
    label: "Banquet Tables"
    prompt: "Sample the rare wine and listen to masked nobles murmuring beside the banquet tables"
    note: "A Perception check catches divided whispers: some guests resent Blackthorn extravagance while others praise their ambition."
    at: [-5.6, 1.0]
    radius: 2.0
    height: 1.5
  - id: "gems"
    kind: "prop"
    label: "Display of Jewels"
    prompt: "Admire the jeweled Blackthorn display cases lining the marble wall"
    note: "Lavish jewels and Valkaran antiquities; Detect Magic finds no enchantment."
    at: [-5.6, -6.6]
    radius: 1.8
    height: 1.8
  - id: "floor"
    kind: "place"
    label: "Ballroom Floor"
    prompt: "Drift across the candlelit ballroom floor to take in the crowd"
    note: "At the end of the round, a woman in a shimmering gown and golden mask approaches through the crowd."
    at: [0.0, -4.0]
    radius: 2.2
    height: 1.8
loot:
  - on: enter
    copper: 20000
    when: { flag: { id: "job.fee", equals: "accepted" } }
  - on: enter
    copper: 30000
    when: { flag: { id: "job.fee", equals: "raised" } }
variants:
  - when:
      flag: { id: "job.fee", equals: "accepted" }
    intro: |
      At a curtained window Eamon takes a quiet account of the search. He wears a black thorn on his collar. “Beric and I serve this house. Two hundred gold, as promised.” He slips a heavy purse into the company’s keeping.
  - when:
      flag: { id: "job.fee", equals: "raised" }
    intro: |
      Eamon draws the company behind a curtain to hear what came of the search. He wears a black thorn on his collar. “Beric said you'd hold me to three hundred. We both serve House Blackthorn.” He counts out three purses.
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726605687900"
---

## Intro

The Masquerade Ball fills the Blackthorn Mansion with marble, gold and candlelight. Nobles and merchants in masks drift between tables of rare wine and delicacies.

It is a world away from the hardship of the Valkarans outside. Beneath the glitter, intrigue moves among the guests.

## GM Notes

If the characters listen or pass a perception check, they can hear whispers among some guests hint at disapproval of such extravagance, especially during times when many Valkarans struggle. Others admire the Blackthorn’s forward thinking.

From behind elaborate masks, a few guests murmur in hushed tones, expressing quiet disapproval of the Blackthorns’ extravagance. "All this, while many in the city can barely afford bread," one voice whispers, her tone sharp with judgment. Another adds, "They’ve forgotten their roots... forsaking the people for Asterian opulence."

Yet, not all share this sentiment. Other guests admire the Blackthorns' ambition and speak of their "forward-thinking" ways. "They know how to seize opportunity," says a man in a richly embroidered cloak. "In times like these, it’s visionaries like him who will secure the future of Kordavos."

**The fee.** Eamon pays once for the company's report on the search, including a failed delivery upriver. No payment on a declined job. If asked, he has now seen Thaddeus's private order for Warehouse 14. He admits the main book misled him. Silverhand's theft from the *Star* was real. He knows nothing of the culprit. He slips away to join the household.

**Mingling in the hall.** Give the party space to sample the wine, inspect the jewel displays, hear the divided noble whispers, and finish any quiet report to Eamon before moving on. Once they have taken in the ballroom (never cutting off an active inspection mid-beat), a woman in a golden mask — Lady Astrid (or Thaddeus himself if Astrid died) — notices them and crosses the floor to greet them (`the-blackthorns`). The unnamed guests share only broad festival gossip and know no house secrets: if pressed, the admiring guest names Lord Thaddeus Blackthorn for embracing Asterian trade and fashion, and no guest knows where Thaddeus is standing. The wines are fine Asterian vintages from the Blackthorn cellars, and the display jewels are unmarked wealth with no missing piece or secret provenance.

**No one leaves the ballroom yet.** Servants and house guards keep guests out of the kitchens, the service doors and the halls beyond until Aelindor's song (`a-distraction`). Neither an open walk nor stealth slips past the two guards at the service doors yet: an open approach is turned back with a polite bow and steered toward the wine (no roll, no alarm), and a successful Stealth check lets a hero linger unnoticed along the edge of the crowd watching the doors without crossing through them. The hall holds no magic beyond the candles and the jewels on display.

**Approaches (Talk / Sneak / Fight):** **Talk:** Mingle with masked nobles and trade gossip (Persuasion or Insight DC 13) to gauge tensions between House Blackthorn and the Church. **Sneak:** Drift quietly along the gallery pillars (Stealth DC 13) to eavesdrop on whispered conversations unseen. **Fight:** Drawing steel in the crowded ballroom triggers immediate alarm and ends the masquerade; keep blades sheathed.

## Transitions

- To [[encounter:the-blackthorns]] once the party finishes taking in the ballroom and Lady Astrid (or Thaddeus, if Astrid died) crosses the floor to greet them.
