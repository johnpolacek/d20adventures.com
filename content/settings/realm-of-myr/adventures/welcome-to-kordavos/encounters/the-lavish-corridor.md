---
moduleOrder: 34
sceneTitle: "Exploring the Mansion"
sectionTitle: "The Masquerade Ball"
objective: "Get past the two guards at the door of Thaddeus Blackthorn’s wing."
id: "the-lavish-corridor"
type: "encounter"
title: "The Lavish Corridor"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "blackthorn-mansion"
landmark: "kordavos/blackthorn-mansion"
roundClock:
  id: "mansion-song"
  rounds: 8
  label: "Aelindor's Song"
mode: "exploration"
lighting: "bright"
settableFlags: ["mansion.studyDoorOpen"]
# No one is in the study until its door is open. The lock below sets the flag when it is picked or forced.
transitionRules:
  - to: "thaddeus-blackthorns-private-chambers"
    requires:
      flag: "mansion.studyDoorOpen"
hotspots:
  - id: "thaddeusDoor"
    kind: "exit"
    label: "Thaddeus's Carved Door"
    prompt: "Talk, bribe, or slip past the complacent guards to unlock Thaddeus Blackthorn's study door"
    note: "Persuasion/Deception DC 10 or 5 gp each gets past the guards; Thieves' Tools or Strength DC 15 opens the locked Blackthorn-crested door."
    to: "thaddeus-blackthorns-private-chambers"
    at: [1.3, -21.0]
    radius: 1.8
    height: 2.4
  # The same door while it is locked: there to point at and try, and no way out yet.
  - id: "thaddeusDoor"
    kind: "prop"
    label: "Thaddeus's Carved Door"
    prompt: "Talk, bribe, or slip past the complacent guards to unlock Thaddeus Blackthorn's study door"
    note: "Locked. Persuasion/Deception DC 10 or 5 gp each gets past the guards; Thieves' Tools or Strength DC 15 opens the Blackthorn-crested door."
    at: [1.3, -21.0]
    radius: 1.8
    height: 2.4
    requires:
      notFlag: "mansion.studyDoorOpen"
  - id: "astridDoor"
    kind: "exit"
    label: "To the Family Rooms"
    prompt: "Head further down the upper hall toward Astrid's quarters"
    note: "Leads to the Ranger's Quarters."
    to: "the-rangers-quarters"
    at: [0.0, -29.1]
    radius: 1.8
    height: 2.4
  - id: "corridor"
    kind: "exit"
    label: "Back to Stairway Hall"
    prompt: "Head back down the corridor to the main stairway hall"
    note: "Returns to the stairway hall."
    to: "through-the-halls"
    at: [0.0, -4.0]
    radius: 2.0
    height: 2.2
locks:
  - id: "study-door-lock"
    label: "Thaddeus's Carved Door"
    hotspotId: "thaddeusDoor"
    dc: 15
    forceDc: 15
    unlocksFlag: "mansion.studyDoorOpen"
    note: "Opens to Thieves' Tools DC 15 or Strength (Athletics) DC 15. The two guards carry no key, and stop anyone who tries it while they stand there."
npcs:
  - id: "blackthorn-guard"
    side: "none"
    behavior: "The two complacent guards outside Thaddeus's door, acting as one. Open to flattery, a small bribe or a good story. Raise the alarm if attacked."
    limits:
      - "Once bribed, bluffed, or charmed away from the door, they depart down the stairs immediately in that round and skip all later turns here — never show them still walking down the corridor on a later round once the hall has been described as empty."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726672244509"
---

## Intro

Deep in the mansion is the wing of the Blackthorn family's head, hung with tapestries and paintings of conquest.

Two guards block a large carved door. They wear the Blackthorn crest, a black tree twisted into a circle, and carry longswords.

{actor: blackthorn-guard} They stand at ease. The stocky, graying one fiddles with his armor straps. The younger one mutters about the wine downstairs. Now and then they glance down the hall.

## GM Notes

Unlike the highly alert soldiers in the main hall, these guards appear more complacent, their attention divided between their conversation and the events below. While they aren't entirely inattentive, they seem far more approachable and easier to influence. The tapestries and paintings of conquest along the walls carry no names, dates, or recognizable places — only anonymous Asterian martial trophies.

**Staying together.** Keep the party moving through one wing at a time; a hero who wants to keep watch at the stair landing or distract the guards while companions approach the door does so honestly within the scene rather than being turned back by an invented servant.

**Aelindor's Song (shared 8-round mansion clock).** This corridor shares the same 8-round music clock as the rest of the mansion. Signal the passing time through Aelindor's lyre drifting up the stairwell (rising mid-song, crescendoing near round 7, fading to applause at round 8). When the song finishes, **never auto-teleport the party downstairs** — give them one clear beat to slip back down to the ballroom (`the-speech`) or risk lingering as the guards finish their shift and alert the floor (`Caught` → `the-speech`, or if they stay hidden upstairs past the speech, screams erupt below → `death-to-the-murderer`).

**Caught.** If the house guard catches the adventurers anywhere upstairs or below stairs, they do not march them about the house or search it with them. They escort them straight down to the ballroom to answer to Lady Astrid (or the house steward if Astrid died), arriving just as Thaddeus takes the stage. Every eye turns to him, and the guards hold the adventurers at the edge of the crowd while he speaks.

**Getting past.** One check for the party: Persuasion or Deception, DC 10, or a bribe of 5 gold or more to each guard, which they take with no roll. Once bribed, bluffed, or charmed away from the door, they walk downstairs immediately on that round — mark `blackthorn-guard` as `fled` at the end of that round so they leave the corridor for good and take no later turns. On a failure they send the party back to the ball with a laugh and no alarm, and one more try is allowed. Attacking them raises the alarm and the Caught rule follows. Thaddeus's door is locked: thieves' tools at DC 15, or a DC 15 Strength check that the guards hear if they are still there. No one is past the door until it is open, even with the guards gone. A damaging spell aimed at the lock (such as *Acid Arrow*) breaks it with no check. A loud one such as *Shatter* also brings the upstairs patrol, as an alarm does. Set `mansion.studyDoorOpen` true when a spell, or any other way that works, opens the door or gets them through it. Guards still at the door stop anyone who tries the lock or the wood, and that counts as a failed try, unless one of them is charmed by the party.

**Threats and false faces.** Intimidation, or posing as Thaddeus, is the same one check at the same DC. They carry no key. Everyone in the house knows Lord Thaddeus is downstairs and wears his own, so a false lord who fails is laughed off, not arrested.

Friendly Conversation: A well-timed conversation or compliment about the Masquerade could distract them further, offering the party a chance to slip by unnoticed.

Small Bribe: These guards don’t seem too proud to accept a little "encouragement." A few gold coins or a rare drink from the ball might make them more inclined to turn a blind eye.

Convincing Story: Given their relaxed demeanor, the adventurers could easily convince them that Thaddeus had summoned them for an urgent discussion or delivery.

Magical Assistance: Given how at ease they are, even a simple illusion or Charm Person spell could sway them with little resistance.

Legacy stages:

### Thaddeus’s Door

At the end of the hall, is the grandest, most intricately carved door in the mansion. The wood is dark and polished, with the crest of the Blackthorn family—an ominous black tree twisted in a circle—emblazoned on its center.

The door is locked of course.

**Approaches (Talk / Sneak / Fight):** **Talk:** Bluff the Blackthorn guards with a fake urgent message from Lady Astrid or the kitchen (Deception or Persuasion DC 10) to send them away from the door. **Sneak:** Wait for the hallway patrol to turn and slip past the tapestries (Stealth DC 14) without a word. **Fight:** Knocking out or fighting the guards clears the hall quickly but risks raising the manor alarm.

## Transitions

- To [[encounter:thaddeus-blackthorns-private-chambers]] when the party gets past the guards and through Thaddeus's door.
- To [[encounter:the-rangers-quarters]] when the party heads along the upper floor to the family rooms.
- To [[encounter:through-the-halls]] when the party goes back down the spiral staircase to the stairway hall.
- To [[encounter:the-speech]] when the party chooses to head back to the ballroom or the house guard catches and escorts them there as Thaddeus takes the stage.
- To [[encounter:death-to-the-murderer]] if the party stays hidden upstairs after Aelindor's song ends and Thaddeus's speech finishes, hearing screams and alarm bells erupt from the ballroom below.
