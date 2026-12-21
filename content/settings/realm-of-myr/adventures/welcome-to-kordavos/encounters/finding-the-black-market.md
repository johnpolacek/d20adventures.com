---
moduleOrder: 17
sceneTitle: "The Lower Districts"
sectionTitle: "The Black Market"
objective: "Find the hidden way into the Black Market of the Lower Districts."
id: "finding-the-black-market"
type: "encounter"
title: "Finding the Black Market"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "lower-districts"
landmark: "kordavos/lower-districts"
mode: "exploration"
lighting: "dim"
hotspots:
  - id: "serpent"
    kind: "prop"
    label: "Chalked Serpent Mark"
    prompt: "Inspect the faint snake-and-crescent-moon symbol scratched into the alley wall"
    note: "Today's covert Black Market marker — following these signs leads toward the hidden planked doorway."
    at: [-19.9, -7.2]
    radius: 1.5
    height: 2.0
  - id: "sign"
    kind: "prop"
    label: "Crooked Alley Sign"
    prompt: "Check the weathered wooden beam and crooked dagger sign overhanging the lane"
    note: "Covert street signs guiding insiders through the Lower Districts maze."
    at: [-14.4, -7.6]
    radius: 1.6
    height: 2.4
  - id: "stall"
    kind: "place"
    label: "Lurking Local"
    prompt: "Approach a suspicious local lingering by the stall to ask for today's Black Market word"
    note: "Coin or charm (DC 15) persuades a local to share both the way and today's passphrase: 'The moon keeps no ledger.'"
    at: [-0.4, -26.0]
    radius: 2.0
    height: 1.8
  - id: "archway"
    kind: "exit"
    label: "Toward the Hidden Door"
    prompt: "Follow the snake-and-moon markers under the archway toward the Black Market entrance"
    note: "Leads to the curtained planked doorway watched by Garrick."
    to: "the-entrance-to-the-black-market"
    at: [-24.6, -7.5]
    radius: 2.2
    height: 2.6
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726450092972"
---

## Intro

Deeper in the Lower Districts, the streets narrow and the crowds thin. Cloaked figures watch from doorways.

## GM Notes

Roll for perception, one of the adventurers might notice something unusual—small, subtle symbols carved into the stone walls and wooden beams. A snake intertwined with a crescent moon. A crooked dagger etched faintly above a doorway. These are no mere graffiti; they are markers, covert signs left to guide those who know where to look. The catch? These symbols change daily, keeping the Black Market hidden from unwanted eyes.

Alternatively, they may decide to approach one of the locals—a suspicious merchant or a lurking bystander—hoping to glean information. With a well-placed word or a bit of coin, they could persuade or charm someone into revealing the day’s clues. But the people here are wary, and only those who know how to play the game of the Lower Districts will get what they seek.

**Fixed facts.** Today's symbols are the snake and crescent moon. They lead to a planked doorway between two crumbling buildings, watched by a guard. Today's passphrase is "The moon keeps no ledger." A local who is bribed or charmed points the way, and on a check of DC 15 also gives the passphrase. Symbols alone bring the party to the door without it. The guard at the door never gives the passphrase.

**The door is the next scene.** The scene ends as the party comes in sight of the planked door. No one reaches the guard, talks to him or gets past him here.

**Finding the doorway honestly.** Never auto-hand the snake-and-moon mark on a round timer — let the party earn the way in through Perception/Investigation, bribing or charming a local, casting *Speak with Animals*, or tailing cloaked buyers (`Stealth`). If an initial check misses, let them pivot to another alley clue or a different local rather than handing over a free pass on round 3.

**Speak with Animals.** If a hero casts *Speak with Animals* and offers a scrap of rations to the alley cats or gutter rats watching the lane, they eagerly lead the party straight to the chalked snake-and-crescent-moon marks under the archway and whisper the word they hear spoken at the planked door all night: *"The moon keeps no ledger."*

**Approaches (Talk / Sneak / Fight):** **Talk:** Ask tavern sweepers or peddlers quietly with a few coppers (Persuasion or Investigation DC 13) to point out the chalk marks leading to the hidden market. **Sneak:** Follow cloaked buyers through the lanternless alleys unseen (Stealth DC 13) straight to the curtained doorway. **Fight:** Picking an alley fight or kicking in a merchant's lockup brings the Lower Districts watch patrol down on you (`kordavos-watchhouse-cell`).

## Transitions

- To [[encounter:the-entrance-to-the-black-market]] when the party follows the snake-and-moon symbols, a local's directions, cloaked buyers, or animal guides to the hidden doorway.
- To [[encounter:kordavos-watchhouse-cell]] when a hero loudly forces an alley lockup or starts a street brawl and gets collared by the Lower Districts watch patrol.
