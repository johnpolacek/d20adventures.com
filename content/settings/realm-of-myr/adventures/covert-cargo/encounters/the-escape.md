---
moduleOrder: 6
sceneTitle: "Quiet Pier at Dawn"
sectionTitle: "Section One"
objective: "Get clear of the boat and regroup in the woods above the pier."
id: "the-escape"
type: "encounter"
title: "The Escape"
settingId: "realm-of-myr"
adventureId: "covert-cargo"
location: "forest-pier"
landmark: "valkarr-woods/forest-pier"
mode: "exploration"
lighting: "dim"
roundBudget: 3
onEnter:
  setFlags:
    cargo.outcome: "escaped"
    oathStone.reachedKordavos: true
image: "https://d1dkwd3w4hheqw.cloudfront.net/images/settings/realm-of-myr/covert-cargo/encounters/the-escape/26311198-03c5-4f40-9a79-e75e9c48c524.png?t=1749675141542"
hotspots:
  - id: "bank"
    kind: "place"
    label: "Mist-Shrouded Pier Below"
    prompt: "Peer back down the wooded slope toward the riverbank and watch for pursuit"
    note: "The tug has cast off downstream into the mist toward Kordavos; no foes follow up the bank."
    at: [-2.4, 9.4]
    radius: 2.2
    height: 2.0
  - id: "trail"
    kind: "exit"
    label: "Up to the Marquis Road"
    prompt: "Cut west along the forest trail to join the Marquis Road toward Kordavos"
    note: "Climbs out of the river hollow toward the Marquis Road and Kordavos's South Gate."
    to: "return-to-the-city"
    at: [-4.6, 20.0]
    radius: 2.2
    height: 2.2
  - id: "woods"
    kind: "exit"
    label: "Melt Into the Woods"
    prompt: "Leave the road to Kordavos behind and slip deeper into the Valkarr woods"
    note: "Goes into hiding beneath the pines, abandoning the trail of the stolen shipment."
    to: "the-end"
    at: [-12.0, 38.0]
    radius: 2.4
    height: 2.4
---

## Intro

{place: bank} Through the pines, the last of the tug’s wake runs under the empty gangway.

{place: trail} Above the river the trail forks. Wagon wheels rumble somewhere to the west.

## GM Notes

Describe the circumstances of the escape. This encounter happens if the PCs have successfully fled the scene of the river boat. The tug casts off downstream for Kordavos with the crate, does not come back, and cannot be caught on foot or along the riverbank once it departs. Running alone does not erase an earlier meeting. If the watchers arranged a meeting place or a signal, let each decide whether to keep it. A hero who finds a stranger here knows only what they saw or heard, with no name until they hear it.

Kordavos lies three miles west, ringed by high, impenetrable stone walls — there is no way over or past the walls straight to the docks. The plan to follow the shipment is to cut up through the woods to join the Marquis Road, enter Kordavos through the South Gate among the Harvest Festival travelers, and then make their way to the docks to investigate.

**Pace.** If the party (or the human lead hero acting alone) commits to staying hidden in the woods and abandoning the trail to Kordavos, close the scene into The End (`the-end`) on that same round. Otherwise, by the end of the third round at the latest, the heroes either head up toward the Marquis Road and Kordavos's South Gate (`return-to-the-city`) or disappear into the woods (`the-end`).

**Approaches (Talk / Sneak / Fight):** **Talk:** Coordinate quietly with any hero who escaped alongside you to decide whether to head for Kordavos or strike out on your own. **Sneak:** Mask your tracks through the wet pine needles above the bank (Stealth DC 12) so no pursuit from the river follows. **Fight:** No foes remain in the treeline unless a hero doubles back toward the pier; drawing weapons here serves only as a rear guard.

## Transitions

- To [[encounter:return-to-the-city]] when the players set out for Kordavos, head for the Marquis Road, or decide to enter the city through the South Gate and investigate the docks.
- To [[encounter:the-end]] when the party or the human lead hero chooses to go into hiding in the woods, melt away from the road, or abandon following the shipment to Kordavos.
