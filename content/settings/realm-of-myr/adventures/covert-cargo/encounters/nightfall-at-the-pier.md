---
moduleOrder: 12
sceneTitle: "Quiet Pier at Nightfall"
sectionTitle: "Section One"
objective: "See who comes for the crate, and decide what to do about them."
id: "nightfall-at-the-pier"
type: "encounter"
title: "Nightfall at the Pier"
settingId: "realm-of-myr"
adventureId: "covert-cargo"
location: "forest-pier"
landmark: "valkarr-woods/forest-pier"
mode: "exploration"
lighting: "dim"
roundBudget: 5
# The day they waited through.
preRestHours: 4
# They had the day to choose where to be.
heroesStay: true
transitionRules:
  # Every hero able to act is hidden aboard as the tug leaves, so the story rides with them to the quay.
  - to: "down-the-mordava"
    takenWhen:
      any:
        - all:
            - judged: "tugGone"
            - hiddenAboard: "heroes"
            - not: { ashore: "heroes" }
        - judged: { id: "wayOn", equals: "river" }
  - to: "the-empty-pier"
    takenWhen:
      any:
        - judged: "tugGone"
        # No hero is left able to act.
        - all:
            - not: { aboard: "heroes" }
            - not: { ashore: "heroes" }
            - roundOver: true
  - to: "return-to-the-city"
    takenWhen:
      judged: { id: "wayOn", equals: "road" }
  - to: "the-end"
    takenWhen:
      judged: { id: "wayOn", equals: "away" }
judge:
  questions:
    - id: "tugGone"
      ask: "Have the Blackthorn men left the pier aboard the tug with the sealed crate? Loading it, working the tug free or casting off is not that yet. Nor is going off without the crate."
      from: "Once the tug is round the bend with the crate aboard, it is gone."
      # The first round is the heroes' own. Two at the pier are enough for a crate that is aboard, and three for one that
      # must be found and dragged back. A round with a blow struck in it holds them up.
      byGame:
        all:
          - any:
              - all:
                  - flag: { id: "crate.custody", equals: "left-at-pier" }
                  - roundAtLeast: 3
              - all:
                  - flag: { id: "crate.custody", equals: "hidden-ashore" }
                  - roundAtLeast: 4
          - not: { attacked: "anyone" }
          - not: { out: "pier-pilot" }
          - not: { out: "pier-sergeant" }
          - not: { all: [{ out: "pier-thug" }, { out: "pier-thug-2" }, { out: "pier-thug-3" }] }
          - not: { judged: "tugHeld" }
    - id: "tugHeld"
      ask: "Have the heroes done something that keeps the tug from leaving with the crate, which nobody has put right since? It is done, and not only planned, tried or talked of: a line they have made fast again, the engine or the wheel put out of use, the pilot kept from the helm, the crate off the boat, or the sergeant talked into waiting. Hiding, watching or talking is not that."
      from: "A hero may find a way to hold the tug at the pier."
    - id: "roused"
      ask: "Do any of the Blackthorn people know, or have good cause to think, that somebody else is at the pier tonight? They have seen or heard a hero, been attacked or spoken to, or found a trap or a fresh sign of someone. Looking about them as they come, or a hero they have not noticed, is not that."
      from: "They look for nobody unless something makes them."
    - id: "wayOn"
      ask: "Where has {hero} chosen to go from here, leaving the pier for good? It is chosen once {hero} says where they or the whole party will go, sets out, or goes along with or after someone who has chosen, whose way is then theirs. Hiding, backing off a little to watch, running from a blow, a question or a wish to talk it over is no choice."
      eachHero: true
      byWord: true
      mostDecide: true
      from: "The heroes may slip away at any time"
      choices:
        road: "To Kordavos up the trail into the woods, to the ridge and the Marquis Road. Kordavos with no way there named is this one too, even alone."
        river: "To Kordavos downstream through the reeds at the water's edge, to hail a barge."
        away: "Anywhere but Kordavos: into the woods, home, or away from the others with Kordavos not named."
      offer:
        road: "take the road to Kordavos"
        river: "go down the river to Kordavos"
        away: "leave Kordavos behind"
    - id: "heardWhere"
      ask: "Has a hero heard one of the Blackthorn men, or anyone else here tonight, say that the crate is bound for Warehouse 14?"
      from: "it must be in Warehouse 14 before sunrise"
  sets:
    # Whatever a hero laid for them by day is met on the way in.
    - when:
        all:
          - flag: "cargo.trapLaid"
          - roundOver: true
      setFlags:
        cargo.menRoused: true
      tells: "Up the trail the first lantern drops. Somebody has gone down hard over what was laid for them, with a curse and a clatter of poles. The lights stop. Then they come on again, slower, and the talk has gone out of them."
    # They come in on the trail as the scene opens, and reach the pier as its first round ends. That round is the heroes' own.
    - when:
        roundOver: true
      setFlags:
        cargo.menAtPier: true
      tells: "Eight people come out of the trees with their lanterns and onto the gangway. The one in front wears the black tree of House Blackthorn."
      moves:
        - { who: "pier-sergeant", to: "pierEnd" }
        - { who: "pier-pilot", to: "foredeck" }
        - { who: "pier-thug", to: "pier" }
        - { who: "pier-thug-2", to: "pier" }
        - { who: "pier-thug-3", to: "bank" }
        - { who: "pier-hauler", to: "pier" }
        - { who: "pier-hauler-2", to: "bank" }
        - { who: "pier-hauler-3", to: "bank" }
    - when:
        judged: "roused"
      setFlags:
        cargo.menRoused: true
    # The crate is aboard, so those who lash it down go to it in their first round at the pier, and the pilot to the helm.
    - when:
        all:
          - roundAtLeast: 2
          - flag: { id: "crate.custody", equals: "left-at-pier" }
          - not: { attacked: "anyone" }
          - not: { out: "pier-pilot" }
          - not: { out: "pier-sergeant" }
          - not: { all: [{ out: "pier-thug" }, { out: "pier-thug-2" }, { out: "pier-thug-3" }] }
      setFlags:
        cargo.menLoading: true
      moves:
        - { who: "pier-hauler", to: "saloon" }
        - { who: "pier-hauler-2", to: "cabinDoor" }
        - { who: "pier-hauler-3", to: "bow" }
        - { who: "pier-pilot", to: "helm" }
    - when:
        judged: "heardWhere"
      setFlags:
        cargo.menOverheard: true
    - when:
        all:
          - out: "pier-sergeant"
          - out: "pier-thug"
          - out: "pier-thug-2"
          - out: "pier-thug-3"
          - out: "pier-hauler"
          - out: "pier-hauler-2"
          - out: "pier-hauler-3"
          - out: "pier-pilot"
      setFlags:
        cargo.menBeaten: true
    - when:
        all:
          - judged: "tugGone"
          - hiddenAboard: "heroes"
          - not: { ashore: "heroes" }
      setFlags:
        cargo.allAboard: true
    # Left to it, they have it in Kordavos before sunrise. What lies in the river takes them longer.
    - when:
        all:
          - not: { flag: { id: "crate.custody", equals: "hidden-sunk" } }
          - any:
              - judged: { id: "wayOn", equals: "road" }
              - judged: { id: "wayOn", equals: "river" }
              - judged: { id: "wayOn", equals: "away" }
              - judged: "tugGone"
          - not:
              all:
                - out: "pier-sergeant"
                - out: "pier-thug"
                - out: "pier-thug-2"
                - out: "pier-thug-3"
                - out: "pier-hauler"
                - out: "pier-hauler-2"
                - out: "pier-hauler-3"
                - out: "pier-pilot"
      setFlags:
        crate.reachedKordavos: true
        crate.custody: "blackthorn-tug"
onEnter:
  setFlags:
    cargo.waited: true
  cases:
    # Kordavos takes an unpaid case for one Silas brought home, if the boat came in and nobody says otherwise. Dead,
    # he left it with the heroes. Alive, he got away with it, and does bring it home.
    - when:
        all:
          - notFlag: "cargo.paid"
          - dead: "npcs-1749181492795"
      setFlags:
        cargo.caseStolen: true
variants:
  - when:
      flag: "cargo.unwatched"
    opening: |
      Night has come down on the river.

      Voices wake the heroes. Lanterns are swinging on the trail, and they are close.

      {place: trail} Eight figures are coming down through the trees toward the pier, with ropes, poles and maces.
    gmNotes: "**Nobody was on watch.** The heroes slept, and wake with the lanterns almost on them. The eight are talking and have heard nothing yet. A hero who tries to hide in this first round does it with Disadvantage."
  - when:
      flag: { id: "crate.custody", equals: "left-at-pier" }
    gmNotes: "**The crate is aboard.** They find it at once, still sealed, and curse its weight and whoever lost it. In their first round at the pier the haulers go aboard and lash it down, and the pilot sees to the tug. In their second the engine starts and the last lines come off. With no fight and nothing to hold them, the game casts the tug off as that round ends. Show the work getting on, and never tell the tug leaving before the game does."
  - when:
      flag: { id: "crate.custody", equals: "hidden-ashore" }
    gmNotes: "**The crate is ashore.** They find the cabin empty and swear. The red-haired thug finds the drag marks with her lantern, unless a hero hid them well, and follows them. They come on the crate by the end of their second round at the pier, and drag it back aboard in the third. With no fight and nothing to hold them, the game casts the tug off as that round ends. Show the work getting on, and never tell the tug leaving before the game does."
  - when:
      flag: { id: "crate.custody", equals: "hidden-sunk" }
    gmNotes: "**The crate is in the river.** They find the cabin empty and swear. A hauler feels about in the shallows with a boat hook until it knocks on wood. It is too heavy to raise with what they have. As their second round at the pier ends, the three haulers and the pilot go back up the trail for chains and a winch, and take no more part. Mark them gone. The sergeant and the three thugs stay to stand guard until morning. The sergeant says Warehouse 14 will have its crate a day late. Nobody takes the tug or the crate away in this scene, so never tell them gone."
  - when:
      flag: "cargo.aground"
    gmNotes: "**The tug is aground.** The haulers put poles and ropes to it, and the pilot has it floating again within a round. He knows the channel out. No hero does."
locks:
  - id: "crate-iron-lock"
    label: "Sealed Crate"
    hotspotId: "crate"
    dc: 15
    arcaneLock: true
    note: "The spell holds lid, chains and boards alike. Nothing in this adventure tells its password or who cast it."
image: "https://d1dkwd3w4hheqw.cloudfront.net/images/settings/realm-of-myr/covert-cargo/encounters/the-crate/a3a863a9-dca9-48da-b3fe-e8c4ad90af3a.png?t=1749674703995"
hotspots:
  - id: "crate"
    kind: "prop"
    label: "Iron-Chained Crate"
    prompt: "Look at the sealed crate"
    note: "Bound in heavy iron chains and sealed by an Arcane Lock that no pick, blade or crowbar will shift. Weighs about 500 pounds."
    requires: { flag: { id: "crate.custody", equals: "left-at-pier" } }
    at: [5.2, -1.3]
    radius: 1.4
    height: 1.3
  - id: "treeline"
    kind: "place"
    label: "Bushes at the Treeline"
    prompt: "Hide in the bushes at the treeline and watch the pier"
    note: "Thick cover above the gangway, near enough to hear what is said on the pier."
    at: [-5, 4.3]
    radius: 1.6
    height: 1.4
  - id: "thicket"
    kind: "place"
    label: "Thicket on the Bank"
    prompt: "Hide in the thicket below the stern and watch the tug"
    note: "Cover on the bank below the tug's stern, in earshot of the cabin."
    at: [-1.4, -6.4]
    radius: 1.6
    height: 1.4
  - id: "reeds"
    kind: "exit"
    label: "Slip Along the Riverbank"
    prompt: "Leave the pier and follow the reeds downstream to find a barge to Kordavos"
    note: "Keeps off the Marquis Road and slips into Kordavos unseen at the Eastern Quay."
    to: "down-the-mordava"
    at: [-1.2, 4.6]
    radius: 1.2
    height: 2.0
  - id: "woods"
    kind: "exit"
    label: "Slip Away Through the Woods"
    prompt: "Leave the pier and go round through the trees to the Marquis Road and Kordavos"
    note: "Round the lanterns through the trees, and up to the ridge and the Marquis Road."
    to: "return-to-the-city"
    at: [-7.5, 12]
    radius: 1.8
    height: 2.1
npcs:
  - id: "pier-sergeant"
    # They look for nobody until something makes them.
    searches:
      never: { notFlag: "cargo.menRoused" }
    behavior: "Leads the others. Wants the crate on the river and no delay. Seeing strangers, he tells them once to clear off and forget what they saw, and sends the three thugs at anyone who stays. Gives up the crate only if all three thugs are down."
    limits:
      - "Knows of nobody at the pier until `cargo.menAtPier` is set, unless a hero attacks, calls out, shows a light or comes to them first. Once at the pier, sees any hero in plain view. Never looks for, strikes at or speaks of a hero who is hidden and has not been noticed, though they are listed here."
  - id: "pier-thug"
    searches:
      never: { notFlag: "cargo.menRoused" }
    behavior: "Goes for whoever stands between the haulers and the crate."
    limits:
      - "Knows of nobody at the pier until `cargo.menAtPier` is set, unless a hero attacks, calls out, shows a light or comes to them first. Once at the pier, sees any hero in plain view. Never looks for, strikes at or speaks of a hero who is hidden and has not been noticed, though they are listed here."
  - id: "pier-thug-2"
    searches:
      never: { notFlag: "cargo.menRoused" }
    behavior: "Goes round the side of whoever the others are fighting. Jeers as he does it."
    limits:
      - "Knows of nobody at the pier until `cargo.menAtPier` is set, unless a hero attacks, calls out, shows a light or comes to them first. Once at the pier, sees any hero in plain view. Never looks for, strikes at or speaks of a hero who is hidden and has not been noticed, though they are listed here."
  - id: "pier-thug-3"
    searches:
      never: { notFlag: "cargo.menRoused" }
    behavior: "Keeps an eye on the trees. Shoots at a hero she can see and cannot reach."
    limits:
      - "Knows of nobody at the pier until `cargo.menAtPier` is set, unless a hero attacks, calls out, shows a light or comes to them first. Once at the pier, sees any hero in plain view. Never looks for, strikes at or speaks of a hero who is hidden and has not been noticed, though they are listed here."
  - id: "pier-hauler"
    searches:
      never: { notFlag: "cargo.menRoused" }
    behavior: "Works on the crate. Fights only if he is attacked, and runs once two of the thugs are down."
    waits: true
    limits:
      - "Knows of nobody at the pier until `cargo.menAtPier` is set, unless a hero attacks, calls out, shows a light or comes to them first. Once at the pier, sees any hero in plain view. Never looks for, strikes at or speaks of a hero who is hidden and has not been noticed, though they are listed here."
  - id: "pier-hauler-2"
    searches:
      never: { notFlag: "cargo.menRoused" }
    behavior: "Works on the crate. Fights only if he is attacked, and runs once two of the thugs are down."
    waits: true
    limits:
      - "Knows of nobody at the pier until `cargo.menAtPier` is set, unless a hero attacks, calls out, shows a light or comes to them first. Once at the pier, sees any hero in plain view. Never looks for, strikes at or speaks of a hero who is hidden and has not been noticed, though they are listed here."
  - id: "pier-hauler-3"
    searches:
      never: { notFlag: "cargo.menRoused" }
    behavior: "Works on the crate. Fights only if she is attacked, and runs once two of the thugs are down."
    waits: true
    limits:
      - "Knows of nobody at the pier until `cargo.menAtPier` is set, unless a hero attacks, calls out, shows a light or comes to them first. Once at the pier, sees any hero in plain view. Never looks for, strikes at or speaks of a hero who is hidden and has not been noticed, though they are listed here."
  - id: "pier-pilot"
    searches:
      never: { notFlag: "cargo.menRoused" }
    behavior: "Sees to the tug. Fights only if he is attacked, and runs once two of the thugs are down."
    waits: true
    limits:
      - "Knows of nobody at the pier until `cargo.menAtPier` is set, unless a hero attacks, calls out, shows a light or comes to them first. Once at the pier, sees any hero in plain view. Never looks for, strikes at or speaks of a hero who is hidden and has not been noticed, though they are listed here."
---

## Intro

The day goes by, and nobody comes. Night falls on the river.

Then there are voices in the woods, a long way up the trail.

{place: trail} Lanterns swing between the trees. Eight figures are coming down toward the pier on foot, with ropes, poles and maces. They have not seen anyone yet.

## GM Notes

Eight of House Blackthorn's people have walked up from Kordavos for the crate that never came in: a sergeant in the house's colors, three hired thugs, three haulers and a river pilot. They know what the crate looks like and that it must not be opened. They do not know what is in it, and none of them can open it. They do not know who took it from Silas and Reinhard.

**The first round is the heroes' own.** The eight are still on the trail, loud and sure of themselves. A hero can hide, get aboard, lay an ambush or slip away before they arrive. The game walks them to the pier as the round ends and tells it, so do not tell them arriving. Until then they have seen nobody, unless a hero shows a light, calls out or goes to them.

**Who a hero may meet first.** They see any hero in plain view once they reach the pier. Those who hide stay hidden by their roll. Never tell a hidden hero found unless the rules have found them, and never say for a hero that they hide, run or fight.

**Hide and watch.** The eight do their work and talk. In their first round at the pier the sergeant tells the others to be quick, since it must be in Warehouse 14 before sunrise. Every hero in the bushes, the thicket, the reeds or aboard hears it. They look for nobody unless something makes them. A lantern raised toward the trees out of habit finds nobody and points at nobody. The heroes may slip away at any time, and nobody follows one they have not seen.

**Talk.** To strangers in the open the sergeant says once that this is House Blackthorn's business, and to walk away. One who walks away is let go. A claim to be Blackthorn's own, sent by Silas or told to guard the crate, takes a Charisma (Deception) check, DC 15. On a success he puts them to work on the ropes and is glad of the help. On a failure, or if they refuse to leave, the thugs come at them. He takes no coin to leave the crate. Told that Silas or Reinhard is dead, he is not sorry, and says only that someone else will answer for it.

**Fight.** These are long odds. The sergeant and the three thugs fight. The haulers and the pilot keep to the crate and the tug, and fight only if they are attacked. Once two of the thugs are down, the haulers and the pilot run for the trail. Mark each one who runs as gone. Once all three thugs are down, the sergeant gives up the crate and runs too, or yields if he cannot. Any of them who yields knows only that the crate goes to Warehouse 14 and that the order came from the Lady. A hero who runs for the trees is chased no farther than the treeline: the crate comes first.

**If the heroes are beaten.** The eight are here for the crate and not for anyone's life. They leave whoever is down where the reeds begin, take no weapons or packs from them, and go back to work. They kill nobody. The game tells what the heroes wake to.

**If the heroes win.** The pier, the tug and the crate are theirs again, and no better use to them than before. No hero can steer the tug through the shallows, and it runs aground again if they try. Nobody else comes this night. House Blackthorn will send more people once these do not come back. Do not tell them so as a fact, but a captive may say it.

**Hiding aboard.** A hero can hide in the aft cabin, behind the crate or under the tarpaulin at the stern, with a Dexterity (Stealth) check, DC 15. One who is still hidden when the tug leaves rides with it, and nobody tells that hero to go ashore. One who is found is thrown over the side.

**The tug leaving.** Once the tug is round the bend with the crate aboard, it is gone. It does not come back, and nobody can catch it on foot or by swimming. Close the scene as it goes. The game says when it goes, so never tell it gone before that. A hero may find a way to hold the tug at the pier. Honor one that would work, with a check where it is needed, and the tug stays until somebody has put it right.

**The crate stays shut.** An Arcane Lock holds it, and nothing here opens it. Never describe, name or hint at what is inside, its shape or what it is made of.

**Approaches (Talk / Sneak / Fight):** **Talk:** Pass for Blackthorn's own (Deception DC 15) and help them load. **Sneak:** Hide before they arrive, listen, and slip away or stow away aboard. **Fight:** Drop the three thugs, and the rest will run.

## Transitions

- To [[encounter:down-the-mordava]] when the heroes go down the river to Kordavos, or when every one of them is hidden aboard the tug as it leaves.
- To [[encounter:the-empty-pier]] when the tug leaves with the crate and a hero is still ashore, or when the heroes are all beaten.
- To [[encounter:return-to-the-city]] when the heroes leave for the Marquis Road and Kordavos.
- To [[encounter:the-end]] when the heroes turn away from Kordavos altogether.
