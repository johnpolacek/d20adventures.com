---
moduleOrder: 13
sceneTitle: "Quiet Pier at Nightfall"
sectionTitle: "Section One"
objective: "Decide where to go now that the crate is gone."
id: "the-empty-pier"
type: "encounter"
title: "The Empty Pier"
settingId: "realm-of-myr"
adventureId: "covert-cargo"
location: "forest-pier"
landmark: "valkarr-woods/forest-pier"
mode: "exploration"
lighting: "dim"
revive: true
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
      mostDecide: true
      from: "Continue this encounter until the heroes settle on their own plan and set out."
      choices:
        road: "To Kordavos up the trail into the woods, to the ridge and the Marquis Road. Kordavos with no way there named is this one too, even alone."
        river: "To Kordavos downstream through the reeds at the water's edge, to hail a barge."
        away: "Anywhere but Kordavos: into the woods, home, or away from the others with Kordavos not named."
      offer:
        road: "take the road to Kordavos"
        river: "go down the river to Kordavos"
        away: "leave Kordavos behind"
    - id: "offBoat"
      ask: "Has {hero}, who rode off hidden aboard the tug, left it, over the side or ashore? Meaning to, or getting ready to, is not that yet."
      eachRider: true
      from: "One who would rather be ashore may go over the side at any time and swim back to the others, with no check."
stowaways:
  flag: "cargo.stowaway"
  opens: "{hero} keeps still and out of sight. The bank slides away into the dark, and a low voice carries from the tiller."
  ashore: "bank"
onEnter:
  setFlags:
    cargo.menGone: true
  cases:
    - when:
        not:
          flag: { id: "crate.custody", equals: "hidden-sunk" }
      setFlags:
        crate.reachedKordavos: true
        crate.custody: "blackthorn-tug"
variants:
  # They were raising it when the heroes went down.
  - when:
      flag: { id: "crate.custody", equals: "hidden-sunk" }
    opening: |
      It is quiet at the pier. The lanterns are gone, and so is the tug.

      {place: pierEnd} Mud and river water are smeared along the boards, where something very heavy has been winched up out of the shallows.
  - when:
      flag: "cargo.stowaway"
    gmNotes: "**Gone with the tug.** A hero who was hidden aboard as the tug left is still on it. Whatever these notes say of everyone being on the bank, that hero is not there. Nobody ashore can see, hear or reach them, and the others know only that they are not here. What happens aboard is told to that hero alone, in the same rounds. The Blackthorn men believe nobody else is aboard. There is low talk at the tiller: the crate goes to Warehouse 14 on Kordavos Quay, those are the Lady's orders, and nobody is to open it. One who would rather be ashore may go over the side at any time and swim back to the others, with no check. A hero who attacks or makes a noise is found out. The men close in to heave them over the rail, and a Strength (Athletics) or Dexterity (Acrobatics) check, DC 14, keeps them aboard and out of reach until the quay. On a failure they go into the river and swim back to the others. Do not tell the tug coming in to Kordavos: the game tells it."
hotspots:
  - id: "pierEnd"
    kind: "prop"
    label: "Empty Gangway & Lantern"
    prompt: "Look out from the end of the empty gangway where the pier lantern swings over the water"
    note: "Wet boards and a cast-off line. The tug has gone downstream to Kordavos."
    at: [2.85, 5.6]
    radius: 1.8
    height: 1.8
  - id: "trail"
    kind: "exit"
    label: "Trail to the Marquis Road"
    prompt: "Climb the bank trail through the woods toward the Marquis Road and Kordavos's South Gate"
    note: "The wooded bank trail leading three miles west to join the Marquis Road and Kordavos's South Gate."
    to: "return-to-the-city"
    at: [-4.6, 20.0]
    radius: 2.2
    height: 2.2
  - id: "reeds"
    kind: "exit"
    label: "Slip Along the Riverbank"
    prompt: "Follow the reed-lined Mordava bank trail downstream and take an unmarked barge to Kordavos's Eastern Quay"
    note: "Keeps off the Marquis Road and slips into Kordavos unseen at the Eastern Quay — no gate toll, no Watch ledger."
    to: "down-the-mordava"
    at: [-1.2, 4.6]
    radius: 1.8
    height: 2.0
  - id: "woods"
    kind: "exit"
    label: "Deeper Into the Woods"
    prompt: "Turn away from the road to Kordavos and slip into the dark Valkarr woods"
    note: "Abandons the pursuit of the riverboat and melts back into the forest."
    to: "the-end"
    at: [-12.0, 38.0]
    radius: 2.4
    height: 2.4
---

## Intro

It is quiet at the pier again. The lanterns have gone round the bend, and the tug and the sealed crate with them.

{place: pierEnd} The current slaps at the empty boards.

## GM Notes

House Blackthorn has its crate back. The tug is far down the river with the men who came for it, and does not come back. Nobody can catch it, on foot, by swimming or any other way. Nobody else comes here tonight.

A hero who was beaten down in the night comes to here, sore and cold, with everything they carried. The men did not want them dead. They wanted them out of the way.

What they know is what they saw and heard. If none of them heard where the crate is bound, no one here can tell them, and the black tree on the sergeant's tabard is what they have. Never give them Warehouse 14 if they have not heard or read of it.

Dressing a wound restores no hit points: a Wisdom (Medicine) check, DC 10, stabilizes a hero at 0 hit points. Hit points come back only by magic or by a rest.

Kordavos lies three miles west. The ridge trail climbs to the Marquis Road and the South Gate (`return-to-the-city`). The reed-lined bank trail leads downstream to where an unmarked barge can be hailed for the Eastern Quay (`down-the-mordava`). The deeper woods lead away from all of it (`the-end`). Continue this encounter until the heroes settle on their own plan and set out.

**No word to Wollandora.** She asked Thalbern to send her no word, and she is not anywhere he knows to look. If he means to go and tell her, remind him of that before he sets out, in words only he reads if the others have not heard of her.

**Approaches (Talk / Sneak / Fight):** **Talk:** Share what each of them saw and heard before choosing a road. **Sneak:** Read the tracks on the bank (Survival DC 12): eight came down the trail. **Fight:** There is nobody left here to fight.

## Transitions

- To [[encounter:return-to-the-city]] when the heroes choose the ridge trail, the Marquis Road and Kordavos's South Gate.
- To [[encounter:down-the-mordava]] when the heroes choose the bank trail downstream and a barge to the Eastern Quay.
- To [[encounter:the-end]] when the heroes turn away from Kordavos, go into hiding or go home.
