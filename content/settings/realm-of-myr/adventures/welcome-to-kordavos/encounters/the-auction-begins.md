---
moduleOrder: 20
sceneTitle: "The Auction"
sectionTitle: "The Black Market"
objective: "Take your seats at the auction and watch who bids on what."
id: "the-auction-begins"
type: "encounter"
title: "The Auction Begins"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "auction-hall"
landmark: "kordavos/auction-hall"
mode: "exploration"
lighting: "dim"
hotspots:
  - id: "lectern"
    kind: "prop"
    label: "Auctioneer's Lectern"
    prompt: "Watch the auctioneer unveil the jeweled dagger and silver hunting horn at the lectern"
    note: "First lot is a jeweled dagger (50 gp opening); second is a silver-chased hunting horn (40 gp); third is the Old Valkaran relic."
    at: [0.0, -1.0]
    radius: 1.5
    height: 1.6
  - id: "backRow"
    kind: "place"
    label: "Shadowed Back Row"
    prompt: "Scan the hooded figures seated in the back row for Silverhand"
    note: "A Perception check spots Silverhand's polished silver gauntlet resting on the arm of his chair in the shadows."
    at: [-2.0, 6.4]
    radius: 1.8
    height: 1.8
  - id: "frontRow"
    kind: "place"
    label: "Masked Bidders"
    prompt: "Observe the masked nobles and collectors bidding from the velvet front rows"
    note: "A masked noblewoman with a lacquered fan bids briskly on the jeweled dagger."
    at: [-1.4, 1.2]
    radius: 1.8
    height: 1.6
npcs:
  - id: "auctioneer"
    side: "none"
    behavior: "Smooth showman who runs the bidding briskly. Sells only the lots in the scene's notes, in order, and keeps order in the room."
    limits:
      - "Says nothing of where the goods come from."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726455716232"
---

## Intro

The party is ushered into a candlelit chamber deeper in the Black Market. Masked nobles and collectors fill rows of velvet seats before a small platform.

{actor: auctioneer} A tall figure in a black robe and leather mask strides onto the platform.

{speaker: auctioneer, delivery: smooth and commanding} Ladies and gentlemen, esteemed guests, welcome to tonight’s exclusive event. We have gathered some of the most coveted items in the realm. May you bid wisely… and generously.

{actor: auctioneer, introduces: auction-assistant} An assistant unveils the first item, a jeweled dagger, and the bidding begins.

## GM Notes

If the characters look for Silverhand, they can find him on a successful perception check.

Seated near the back, yet still commanding an undeniable presence, he exudes an air of cold calculation. His tall, slender frame is cloaked in a dark, richly embroidered coat. His left hand, encased in an intricate gauntlet of polished silver, rests on the arm of his chair. Beneath his hood, only the lower half of his face is visible, showing a thin-lipped smirk that hints at both intelligence and ruthlessness. Though his face remains shadowed, everyone in the room knows who he is: the man who controls the flow of illicit goods and information in Kordavos. If a hero sits beside or tries to speak with Silverhand during the auction, he does not answer inside the hall — he keeps his eyes on the podium and makes a single curt gesture with his gloved hand to wait until after the gavel.

**The lots, in this order.** A sold lot is never offered again, and no other lots are invented.
1. A jeweled dagger. Opens at 50 gold and sells for 120 to a masked noblewoman with a lacquered fan, unless a hero outbids her.
2. A silver-chased hunting horn. Opens at 40 gold and sells for 60.
3. The relic of Old Valkara, a map. It is the next scene.

The dagger and horn are fine work and nothing more. Detect Magic finds no aura on them, on the map waiting in its closed case or on Silverhand's gauntlet, and Detect Evil and Good finds only mortals in the room.

A hero may bid on the dagger or horn with coin they carry. The auctioneer asks to see it before the gavel falls.

No lot is handled or opened before it is called. The map's case is plain black leather with no mark or seal. The auctioneer has never had the Key of Ilmarin on the block and does not know who holds it.

Once the party has spotted Silverhand or finished bidding on / watching the first two lots sell, the auctioneer steps up and calls the third lot (`a-relic-of-old-valkara`).

**Approaches (Talk / Sneak / Fight):** **Talk:** Chat quietly with neighboring bidders (Insight or Persuasion DC 13) to identify Silverhand's bidder before the main lot comes up. **Sneak:** Take a shadowed seat near the rear curtain (Stealth DC 12) to watch the room unnoticed. **Fight:** Disrupting the auction with steel clears the hall and sends the Valkaran map straight out the back door.

## Transitions

- To [[encounter:a-relic-of-old-valkara]] when the party has spotted Silverhand or the dagger and horn have sold and the auctioneer calls the third lot.
