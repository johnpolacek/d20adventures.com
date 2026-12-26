---
moduleOrder: 21
sceneTitle: "The Auction"
sectionTitle: "The Black Market"
objective: "Follow the bidding on the Valkaran map and see who claims it."
id: "a-relic-of-old-valkara"
type: "encounter"
title: "A Relic of Old Valkara"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "auction-hall"
landmark: "kordavos/auction-hall"
mode: "exploration"
lighting: "dim"
settableFlags: ["auction.relicOutcome"]
factionEffects: ["house-raskov"]
hotspots:
  - id: "lectern"
    kind: "prop"
    label: "Chained Map Case"
    prompt: "Study the weathered Valkaran map case chained to the auctioneer's lectern"
    note: "Locked in a case chained to the lectern; six crossbow guards watch anyone who approaches the stage."
    at: [0.0, -1.0]
    radius: 1.5
    height: 1.6
  - id: "backRow"
    kind: "place"
    label: "Silverhand's Seat"
    prompt: "Watch Silverhand and his representative in the back row as the ten-thousand-gold bid lands"
    note: "A polished silver gauntlet rests on the arm of his chair; his stare warns off rival bidders."
    at: [-2.0, 6.4]
    radius: 1.8
    height: 1.8
  - id: "frontRow"
    kind: "place"
    label: "Bidders' Benches"
    prompt: "Gauge the hush across the front benches and see who dares challenge Silverhand"
    note: "No one in the room dares outbid Silverhand's representative."
    at: [-1.4, 1.2]
    radius: 1.8
    height: 1.6
npcs:
  - id: "auctioneer"
    side: "none"
    behavior: "Builds drama around the map and runs the bidding by the numbers in the scene's notes. Calls going once, going twice when no one challenges the top bid. The map is the last lot of the night."
    limits:
      - "Takes no bid without coin shown."
      - "Never says sold or lets the gavel fall in this scene. The sale is told as the next scene opens."
      - "Offers nothing after the map lot."
  - id: "silverhand-representative"
    side: "none"
    behavior: "Bids ten thousand gold on Silverhand's behalf, calm and final."
    limits:
      - "Tops any rival bid by five thousand gold at once and never backs down."
  - id: "silverhand"
    side: "none"
    silent: true
    behavior: "Watches from behind his representative and lets him bid. His stare warns off rivals."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726455771790"
---

## Intro

{actor: auctioneer} The auctioneer takes the stage again.

{speaker: auctioneer} What I have next is truly one of a kind. Recovered from the depths of the Valkarr Forest, a relic of Old Valkara.

{actor: auctioneer, object: map} He unveils an ancient map, faint markings across weathered parchment.

{speaker: auctioneer} This map leads to an item of unknown origin. Lost, forgotten, and waiting to be found. A mystery hidden in the wilds for centuries.

{actor: auctioneer, object: scrollcase} Before anyone can study the route, he returns it to its case.

{speaker: auctioneer, delivery: slyly} Now, let’s see who dares to take the first bid.

## GM Notes

The characters may have expected this to be the Key, but it is instead a different relic. The Key is already in the possession of the Covenant of the Cowl.

Legacy stages:

### The First Bid

As the auctioneer's voice rings out, starting the bidding for the map, a tense silence falls over the room. Eyes dart nervously, and hands hesitate, knowing well the reputation of those who covet such rare treasures. 

From the back of the crowd, a figure steps forward—Silverhand’s representative, a tall man dressed in a sharp black coat. He raises a gloved hand calmly. “Ten thousand gold,” he states with an air of finality.

Seated behind him sits an undeniable presence exuding an air of cold calculation. His tall, slender frame is cloaked in a dark, richly embroidered coat. His left hand, encased in an intricate gauntlet of polished silver, rests on the arm of his chair. Beneath his hood, only the lower half of his face is visible, showing a thin-lipped smirk that hints at both intelligence and ruthlessness. Though his face remains shadowed, everyone in the room knows who he is: the man who controls the flow of illicit goods and information in Kordavos.

A murmur ripples through the crowd, but no one dares to speak. The weight of the bid—and more importantly, the man making it—casts a heavy shadow over the room. All know that to challenge Silverhand, even through his emissary, could mean far more than losing gold. The auctioneer pauses, scanning the room, but no one else dares lift their voice in opposition.

"Do I hear another bid?" the auctioneer asks tentatively, his voice cracking slightly in the tense atmosphere. Silence. "Ten thousand going once… going twice…"

**The bidding.** These numbers do not change.
- The auctioneer opens at five thousand gold. No one in the crowd bids.
- Silverhand's representative bids ten thousand.
- Any bid from anyone else, he tops at once by five thousand: fifteen, twenty, and so on. Silverhand always wins the map.
- The standing bid is the last one called. It never falls back to an earlier figure.
- The heroes carry no such sums. A purse holds tens of gold, not thousands, and no hero has a pouch or note worth thousands. A hero who bids must show the coin, and the auctioneer refuses a bid they cannot show. A bluffed bid only makes the representative top it.
- Silverhand has an account with the house, so his man shows no coin. The auctioneer says so to anyone who objects.

**The map.** Neither the map nor its case carries any magic. Detect Magic finds nothing on them. The closed leather case bears plain brass clasps with no runes, crest, or maker's mark on the outside. The case stays shut until the lot is paid for. The auctioneer refuses any call to open it or let the room inspect it, and no hero sees more than the faded forest trails glimpsed at the unveiling.

**Silverhand's escort.** Two quiet guards in dark coats flank Silverhand near the rear aisle; once the gavel falls in the next scene, they escort him and his representative out through the back exit toward the docks.

**Objections.** The house names no sources and no buyers. A hero who calls the map stolen, or demands the sale stop, gets dry laughter from the room and the auctioneer's "Sit, or bid." The sale goes on.

**Approaching Silverhand.** Silverhand stays silent throughout the bidding and never deals inside the auction hall. If a hero approaches him, whispers to him, or flashes Lady Astrid's Blackthorn masquerade invitation, he gives only an unreadable look and a minimal gloved sign to hold any talk until after the gavel falls. If a hero tries to pickpocket Silverhand's representative (Sleight of Hand DC 16), his coat holds only a plain brass house token and a few silver pieces (never the ten thousand gold, which is settled by Raskov ledger); on a failure he catches the tug and delivers a cold warning to keep hands clear.

**A grab or magical disruption.** The map case is chained to the lectern by a fine silver chain, and only the auctioneer holds the key. Six house guards with crossbows stand along the walls.
- **Disrupting the hall:** Casting *Fog Cloud*, *Silence*, *Charm Person* on the auctioneer or representative, conjuring a major distraction, or rushing the stage genuinely disrupts the auction! Record `auction.relicOutcome: "disrupted"`. The room erupts into shouting as guards level crossbows and the auctioneer slams the brass clasps shut, whisking the map off the back of the dais to Silverhand's waiting representative rather than finishing a calm gavel call. Silverhand notes the party's faces coldly (activating his suspicious `disrupted` reaction later at his hideout).
- **Fighting the guards:** If a hero refuses to stand down when six crossbows level on them and forces combat, resolve it honestly on real 5e turns rather than narrating an unrolled knockout — never declare anyone "clubbed senseless" without attacks and hit points. Guards fight to subdue (nonlethal blows at 0 HP) and eject troublemakers out the rear doors as Silverhand's entourage slips away with the lot (`auction.relicOutcome: "disrupted"`).

**The close.** If the bidding proceeds uninterrupted and no one tops Silverhand's representative (who carries Raskov backing far beyond any adventurer's purse), set `auction.relicOutcome: "silverhand-won"`. The auctioneer calls going once and going twice, stopping with the gavel raised so the sale lands as `the-winning-bid` opens. If the party disrupts the hall cleanly, set `auction.relicOutcome: "disrupted"` and transition to `the-winning-bid` as the auctioneer hastily closes the lot and Silverhand's entourage moves for the side exit.

## Transitions

- To [[encounter:the-winning-bid]] when the auctioneer calls going twice on Silverhand's representative's bid (`auction.relicOutcome: "silverhand-won"`) or when the party's disruption forces the auctioneer to end the lot early and pass the case off to Silverhand's men (`auction.relicOutcome: "disrupted"`).
