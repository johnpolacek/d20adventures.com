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
settableFlags: ["cargo.elvesTracked"]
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
      ask: "Where has {hero} chosen to go from here? It is chosen once {hero} says where they or the whole party will go, sets out, or goes along with or after someone who has chosen, whose way is then theirs. A question, a wish to talk it over first, going after the elves, a wish to reach Wollandora, or what another wants for {hero} is no choice."
      eachHero: true
      byWord: true
      mostDecide: true
      from: "Let the party decide cleanly without forcing their route."
      choices:
        road: "To Kordavos up the trail into the woods, to the ridge and the Marquis Road. Kordavos with no way there named is this one too, even alone."
        river: "To Kordavos downstream through the reeds at the water's edge, to hail a barge."
        away: "Anywhere but Kordavos: into hiding in the woods, home, away from the others with Kordavos not named, or off to find Wollandora once told that she cannot be reached."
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
    - id: "elvesWarned"
      ask: "Has {hero}, gone north after the elves, been told by a voice in the trees to turn back or be shot, or seen the bowmen in the trees ahead?"
      eachHero: true
      from: "a voice in the trees says to turn back or be shot"
    - id: "elvesFollowed"
      ask: "Has {hero} gone on north all the same, after the elves or toward the bowmen? Turning back, staying put or calling out to them is not that."
      eachHero: true
      from: "A hero who goes on after it is shot dead by the end of the round"
  # Warned once, a hero who still goes after the elves is shot, though no hero dies any other way in this adventure.
  deaths:
    - warned: "elvesWarned"
      goesOn: "elvesFollowed"
      told: "{hero} goes on between the trees. No voice calls out this time. Arrows come from three sides at once, and {hero} falls among the ferns, dead."
      heard: "A cry comes from the woods to the north, and is cut short. {hero} does not come back."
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
      flag: "cargo.stowaway"
    gmNotes: "**Gone with the tug.** A hero who was hidden aboard as the tug left was searched for and not found, and is still on it. Whatever these notes say of everyone being on the bank, that hero is not there. Nobody ashore can see, hear or reach them, and the others know only that they are not here. What happens aboard is told to that hero alone, in the same rounds. Silas and Reinhard, whichever of them is still aboard, believe nobody else is. There is low talk at the tiller: the crate goes to Warehouse 14 on Kordavos Quay, those are the Lady's orders, and nobody is to open it. Looking the crate over closely (Investigation or Perception, DC 14) finds a folded slip tucked under its wax seal: *'Warehouse 14, Kordavos Quay. Account of T.B. Do not open.'* One who would rather be ashore may go over the side at any time and swim back to the others, with no check. A hero who attacks or makes a noise is found out. The men close in to heave them over the rail, and a Strength (Athletics) or Dexterity (Acrobatics) check, DC 14, keeps them aboard and out of reach until the quay. On a failure they go into the river and swim back to the others. Do not tell the tug coming in to Kordavos: the game tells it."
  - when:
      all:
        - notFlag: "cargo.paid"
        - notFlag: "cargo.caseStolen"
    gmNotes: "**Unpaid Escape:** The deal broke down before payment — Aelar departed into the woods empty-handed, and Silas cast off downstream still carrying House Blackthorn's sealed scrollcase alongside the crate."
  - when:
      flag: "cargo.lineCut"
    gmNotes: "**The tug was cut loose.** The mooring line was cut, and the current took the tug with the crate and both men. Any elf still aboard is put ashore far down the bank, does not come back here, and leaves no tracks here to follow."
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

**No word to Wollandora.** Wollandora cannot be reached. She asked Thalbern to follow the relics, into Kordavos if they go there, and to send her no word, since her own kin may be watching her and must not learn what she suspects. She is not at the Standing Stones, or anywhere he knows to look. If Thalbern means to go and tell her, remind him of that before he sets out, in words only he reads if the others have not heard of her. If he goes looking for her all the same, he does not find her.

**Following the elves.** Any elf who got away took the bank trail north, toward Faelendar. Tracking them takes a Wisdom (Survival) check, DC 14. On a success, show light boot prints in the soft ground that run north and go into a cold stream, with no sign of where they came out. Set `cargo.elvesTracked` to true. On a failure the trail is lost before that. Turning back costs nothing. Nobody here knows why the elves sell relics.

**Going on after them is death.** Bowmen of the Circle guard the woods past the stream. A hero who goes on north all the same gets one plain warning, by a Dexterity (Stealth) check, DC 15. On a failure they are noticed, and a voice in the trees says to turn back or be shot. On a success they see the bowmen in the trees first, more than anyone could fight or slip past, and know that going on is death. Nobody is shot in the round of the warning. A hero who goes on after it is shot dead by the end of the round, with no check, and the game tells it: tell only that they go on between the trees. One who was shot there is dead and does not come back, whatever is said elsewhere of heroes not dying. The bowmen keep to cover and do not come out to fight or talk.

**Approaches (Talk / Sneak / Fight):** **Talk:** Coordinate quietly with any hero who escaped alongside you to decide whether to head for Kordavos or strike out on your own. **Sneak:** Mask your tracks through the wet pine needles above the bank (Stealth DC 12) so no pursuit from the river follows. **Fight:** No foes remain in the treeline unless a hero doubles back toward the pier; drawing weapons here serves only as a rear guard.

## Transitions

- To [[encounter:return-to-the-city]] when the players choose to set out west along the ridge trail toward the Marquis Road and Kordavos's South Gate.
- To [[encounter:down-the-mordava]] when the players choose to follow the reed-lined Mordava bank trail downstream and slip into Kordavos quietly by unmarked river barge at the Eastern Quay.
- To [[encounter:the-end]] when the party chooses to go into hiding in the woods, turn away from Kordavos, or abandon following the shipment.
