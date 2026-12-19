---
moduleOrder: 27
sceneTitle: "The Blackthorn Mansion"
sectionTitle: "The Masquerade Ball"
objective: "Get past Barok at the door and into the Blackthorn Masquerade Ball."
id: "entry-to-the-ball"
type: "encounter"
level: 4
title: "Entry to the Ball"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "blackthorn-mansion"
landmark: "kordavos/blackthorn-mansion"
roundBudget: 2
preRestHours: 4
rest: long
mode: "exploration"
lighting: "dim"
factionEffects: ["house-blackthorn"]
hotspots:
  - id: "gates"
    kind: "place"
    label: "Mansion Gates"
    prompt: "Survey the masked noble carriages arriving through the Blackthorn iron gates"
    note: "Finely dressed guests in masks ascend the grand steps; blending in with a noble party is one way past without an invitation."
    at: [-6.0, 20.6]
    radius: 2.2
    height: 2.4
  - id: "garden"
    kind: "place"
    label: "Side Garden Path"
    prompt: "Scout the shadowed side garden where servants and musicians slip into the mansion"
    note: "A quieter side route used by staff and musicians if the party prefers to avoid Barok at the main stairs."
    at: [18.0, 0.0]
    radius: 2.2
    height: 2.0
  - id: "doors"
    kind: "exit"
    label: "Grand Ballroom Doors"
    prompt: "Present Astrid's black-wax invitation to Barok and ascend the grand staircase into the ball"
    note: "One invitation covers the whole company; Barok checks the party as one group."
    to: "inside-the-ball"
    at: [0.0, -13.2]
    radius: 2.2
    height: 2.8
variants:
  - when:
      flag: { id: "clanConflict.outcome", equals: "backed-blackthorn" }
    gmNotes: "**Backed Blackthorn in Harvest Square (active world state):** Barok remembers the party standing with his crew in the square. He gives a gruff nod of respect, barely glances at their invitation, and waves them up with a quiet tip that Lady Astrid is asking after them."
  - when:
      flag: { id: "clanConflict.outcome", equals: "compromise" }
    gmNotes: "**Fair Compromise in Harvest Square (active world state):** Barok remembers the party saving his face in front of his crew. He treats them with grudging respect and waives extra scrutiny."
  - when:
      flag: { id: "clanConflict.outcome", equals: "backed-valtor" }
    gmNotes: "**Backed Valtor in Harvest Square (active world state):** Barok holds a sharp grudge from Harvest Square. He scrutinizes their masks and invitation coldly, warns them not to cause trouble in Lord Thaddeus's house, and requires Persuasion or Intimidation if they lack an invitation."
  - when:
      dead: "barok-redbeard"
    skipNpcs: ["barok-redbeard"]
    gmNotes: "**Barok Slain Earlier (active world state):** Barok Redbeard is dead; the silent Blackthorn door guard checks invitations in his place without speaking."
npcs:
  - id: "barok-redbeard"
    side: "none"
    behavior: "Gruff but dignified, vigilant, holds grudges from past encounters. Checks the party as one group. One invitation or one good bluff gets them all up the stairs."
  - id: "door-guard"
    side: "none"
    silent: true
    behavior: "Stands beside Barok at the foot of the stairs, silent and watchful. Answers with a nod, a look or a hand on his hilt. Steps in only if a guest causes trouble."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726597339022"
---

## Intro

Masked and in finery, the adventurers approach the Blackthorn Mansion, its spires dark against the evening sky.

Guests in lavish costumes climb the grand staircase. At its foot stand two guards in polished black armor bearing the Blackthorn crest.

{actor: Barok Redbeard} One guard steps forward. It is Barok, his beard trimmed, his posture straighter.

{actor: Barok Redbeard, gesture: greet} His eyes narrow in recognition, but he says nothing of their last meeting. He raises a gloved hand.

{speaker: Barok Redbeard, delivery: restrained grunt} Invitation.

{actor: Barok Redbeard} His eyes linger on each of them a moment too long.

## GM Notes

This guard is the same man they encountered during the Harvest Festival brawl—Barok, the rough-edged leader who had been quick to escalate tensions between rival Valkaran clans. 

**Disguises and Entry:**
The adventurers are expected to be wearing masks. If they chose costumes that contrast with their typical adventuring gear, they may gain a bonus to any Deception checks to remain anonymous. 

**Without an invitation.** Adventurers who turned down or lost Lady Astrid's invitation have none, since only she hands them out, in An Invitation. They can still get in: talk or bluff their way past Barok as guests whose invitation was lost or sent ahead, pay him off, join a noble party going up the stairs, or slip in with the servants and musicians at the side door. Whichever way they choose takes one fitting check for the whole party, and a failure costs a delay or a closer look, not the ball.

If the adventurers previously sided with Barok, he’ll be more accommodating and might allow them in with minimal scrutiny. If they opposed him, Barok will be unfriendly, scrutinizing their invitations and potentially causing a delay unless persuaded or intimidated. In a neutral scenario, Barok remains professional, checking their invites efficiently but becoming confrontational if disrespected.

**One check for the party.** Barok checks the party as one group, not hero by hero. An invitation covers everyone in the party. Without one, the hero who does the talking makes one check, and it covers them all. A failure costs one closer look and one more try, then Barok waves them up anyway with a warning: the Blackthorns want the hall full. Do not roll for each hero in turn.

**The door guard never speaks.** He answers with a nod, a look or a hand on his hilt, and leaves all talk to Barok.

**Approaches (Talk / Sneak / Fight):** **Talk:** Present the invitations cleanly, name-drop Lady Astrid, or flatter Barok (Persuasion or Deception DC 13) to sweep inside without trouble. **Sneak:** Slip in behind a loud noble retinue or scale the side service hedge (Stealth DC 14) to bypass the door list. **Fight:** Attacking Barok and the door guards ruins the masquerade cover immediately and brings the manor watch down on the steps.

## Transitions

- To [[encounter:inside-the-ball]] when Barok waves the party up the stairs, or they get in another way, by the end of the second round at the latest.
