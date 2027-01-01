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
transitionRules:
  - to: "return-to-the-city"
    takenWhen:
      judged: { id: "wayOn", equals: "road" }
  - to: "down-the-mordava"
    takenWhen:
      judged: { id: "wayOn", equals: "river" }
  - to: "the-end"
    takenWhen:
      judged: { id: "wayOn", equals: "away" }
judge:
  questions:
    - id: "wayOn"
      ask: "Where has {hero} chosen to go from here? It is chosen once {hero} says where they or the whole party will go, sets out, or goes along with or after someone who has chosen, whose way is then theirs. A question, a wish to talk it over first, or what another wants for {hero} is no choice."
      eachHero: true
      byWord: true
      from: "Let the party decide cleanly without forcing their route."
      choices:
        road: "To Kordavos up the trail into the woods, to the ridge and the Marquis Road. Kordavos with no way there named is this one too."
        river: "To Kordavos downstream through the reeds at the water's edge, to hail a barge."
        away: "Anywhere but Kordavos: into hiding in the woods, home, or their own way apart from the others."
      offer:
        road: "take the road to Kordavos"
        river: "go down the river to Kordavos"
        away: "leave Kordavos behind"
    - id: "offBoat"
      ask: "Has {hero}, who rode off hidden aboard the tug, left it, over the side or ashore? Meaning to, or getting ready to, is not that yet."
      eachRider: true
      from: "One who would rather be ashore may go over the side at any time and swim back to the others, with no check."
    - id: "foundSlip"
      ask: "Has a hero aboard the tug read the slip tucked under the wax seal of the crate, which names Warehouse 14? Looking the crate over and finding nothing is not that."
      from: "Looking the crate over closely (Investigation or Perception, DC 14) finds a folded slip tucked under its wax seal"
  sets:
    - when:
        all:
          - flag: "cargo.stowaway"
          - judged: "foundSlip"
      setFlags:
        cargo.tally: true
stowaways:
  flag: "cargo.stowaway"
  opens: "{hero} keeps still and out of sight. The bank slides away into the mist, and a low voice carries from the tiller."
  ashore: "bank"
onEnter:
  setFlags:
    cargo.outcome: "escaped"
    oathStone.reachedKordavos: true
    oathStone.custody: "blackthorn-tug"
variants:
  - when:
      flag: "cargo.reinhardTaken"
    gmNotes: "**Reinhard was left behind.** The tug went without him, and he was beaten on the bank, alive. If he yielded he is still here, disarmed and sullen, and takes no part in any fight. He may be asked things, and has no turn of his own, so tell what he says and does in the narration. He is loyal to House Blackthorn and says little, and his part was to see that nobody who knew of the crate went home. Silas carried the Lady's orders and knows the rest. The crate is bound for Warehouse 14 on Kordavos Quay. He does not know what it is for. If he was knocked out, he lies where he fell. The heroes may leave him, bind him or let him go, and none of it takes a check."
  - when:
      flag: "cargo.stowaway"
    gmNotes: "**Gone with the tug.** A hero who was hidden aboard as the tug left was searched for and not found, and is still on it. Whatever these notes say of everyone being on the bank, that hero is not there. Nobody ashore can see, hear or reach them, and the others know only that they are not here. What happens aboard is told to that hero alone, in the same rounds. Silas and Reinhard, whichever of them is still aboard, believe nobody else is. There is low talk at the tiller: the crate goes to Warehouse 14 on Kordavos Quay, those are the Lady's orders, and nobody is to open it. Looking the crate over closely (Investigation or Perception, DC 14) finds a folded slip tucked under its wax seal: *'Warehouse 14, Kordavos Quay. Account of T.B. Do not open.'* One who would rather be ashore may go over the side at any time and swim back to the others, with no check. A hero who attacks or makes a noise is found out. The men close in to heave them over the rail, and a Strength (Athletics) or Dexterity (Acrobatics) check, DC 14, keeps them aboard and out of reach until the quay. On a failure they go into the river and swim back to the others. Do not tell the tug coming in to Kordavos: the game tells it."
  - when:
      all:
        - notFlag: "cargo.paid"
        - notFlag: "cargo.caseStolen"
    gmNotes: "**Unpaid Escape:** The deal broke down before payment — Aelar departed into the woods empty-handed, and Silas cast off downstream still carrying House Blackthorn's sealed scrollcase alongside the crate."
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
    prompt: "Cut west along the forest trail to join the Marquis Road toward Kordavos's South Gate"
    note: "Climbs out of the river hollow toward the Marquis Road and Kordavos's South Gate."
    to: "return-to-the-city"
    at: [-4.6, 20.0]
    radius: 2.2
    height: 2.2
  - id: "reeds"
    kind: "exit"
    label: "Slip Along the Riverbank"
    prompt: "Follow the reed-lined Mordava bank trail downstream and take an unmarked barge to Kordavos's Eastern Quay"
    note: "Avoids the Marquis Road and slips into Kordavos unseen at the Eastern Quay — no gate toll, no Watch ledger."
    to: "down-the-mordava"
    at: [-1.2, 4.6]
    radius: 1.8
    height: 2.0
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

Kordavos lies three miles west where Blackthorn's dock watch controls the private quays, and with the tug gone downstream there is no boat left at this pier. The ridge trail west joins the Marquis Road toward Kordavos's South Gate (`return-to-the-city`), the reed-lined Mordava bank trail lets them slip downstream to hail an unmarked river barge onto Kordavos's Eastern Quay unseen (`down-the-mordava`, bypassing the gate toll and Watch ledger), and the deeper Valkarr pines let the heroes walk away from the whole business on their own terms (`the-end`). Let the party decide cleanly without forcing their route.

**Approaches (Talk / Sneak / Fight):** **Talk:** Coordinate quietly with any hero who escaped alongside you to decide whether to head for Kordavos or strike out on your own. **Sneak:** Mask your tracks through the wet pine needles above the bank (Stealth DC 12) so no pursuit from the river follows. **Fight:** No foes remain in the treeline unless a hero doubles back toward the pier; drawing weapons here serves only as a rear guard.

## Transitions

- To [[encounter:return-to-the-city]] when the players choose to set out west along the ridge trail toward the Marquis Road and Kordavos's South Gate.
- To [[encounter:down-the-mordava]] when the players choose to follow the reed-lined Mordava bank trail downstream and slip into Kordavos quietly by unmarked river barge at the Eastern Quay.
- To [[encounter:the-end]] when the party chooses to go into hiding in the woods, turn away from Kordavos, or abandon following the shipment.
