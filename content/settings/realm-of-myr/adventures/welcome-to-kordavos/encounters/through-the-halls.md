---
moduleOrder: 32
sceneTitle: "Exploring the Mansion"
sectionTitle: "The Masquerade Ball"
objective: "Choose a stairway and search the mansion before the song ends."
id: "through-the-halls"
type: "encounter"
title: "Through the Halls"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "blackthorn-mansion"
landmark: "kordavos/blackthorn-mansion"
roundBudget: 2
mode: "exploration"
lighting: "dim"
hotspots:
  - id: "leftStair"
    kind: "exit"
    label: "Up to the Family Rooms"
    prompt: "Climb the left spiral staircase toward Astrid's quarters and the family rooms"
    note: "Leads up to the Ranger's Quarters while Aelindor's song holds the ballroom's attention."
    to: "the-rangers-quarters"
    at: [-3.8, -9.2]
    radius: 1.8
    height: 2.4
  - id: "rightStair"
    kind: "exit"
    label: "Up to the Master's Wing"
    prompt: "Take the upper landing toward the lavish corridor leading to Thaddeus Blackthorn's rooms"
    note: "Leads to the guarded corridor outside Thaddeus's private study."
    to: "the-lavish-corridor"
    at: [3.8, -9.2]
    radius: 1.8
    height: 2.4
  - id: "down"
    kind: "exit"
    label: "Down to the Wine Cellar"
    prompt: "Slip down the narrow stone steps toward the mansion's cellars"
    note: "Descends into the wine cellar where rumors say the old Drakovan records are hidden."
    to: "the-wine-cellar"
    at: [4.0, -0.9]
    radius: 1.8
    height: 2.2
  - id: "hall"
    kind: "exit"
    label: "Back to the Ballroom"
    prompt: "Head back down the dim hallway to slip into the ballroom before Thaddeus speaks"
    note: "Returns to the grand ballroom as Aelindor's song concludes."
    to: "the-speech"
    at: [0.0, -6.0]
    radius: 2.0
    height: 2.2
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726623933022"
---

## Intro

A dim hallway stretches ahead, and the noise of the ball fades behind.

It ends at a stair hall with three ways out: on the left, a spiral staircase rises to the family rooms; on the right, an upper stair climbs to the master's wing; and beside the landing, narrow stone steps descend toward the cellars.

## GM Notes

**One way at a time.** The heroes choose one way together: up to the family rooms, up to the master's wing, down to the cellar, or back to the ballroom. Do not split the party. If the heroes propose splitting up, the nearness of the guards and the shortness of the song argue against it, and they go together to whichever way the most of them chose. A hero who goes off alone anyway is turned back by a passing servant and rejoins the others before the next room.

**The song.** Aelindor's song does not wait. If the party is still here at the end of the second round, the last note fades below, applause swells, and Thaddeus takes the stage. The party hurries back down to the ballroom and slips into the crowd as he begins. If the party has already searched two rooms since the song began, it ends at the end of the first round here instead.

**Caught.** If the house guard has the adventurers in hand, the guards do not march them about the house or search it with them. They take them straight down to the ballroom to answer to Lady Astrid, and arrive just as Thaddeus takes the stage. Every eye turns to him, and the guards hold the adventurers at the edge of the crowd while he speaks.

**Approaches (Talk / Sneak / Fight):** **Talk:** Pose as a guest looking for the washroom or wine service (Deception DC 12) if a passing servant glances your way. **Sneak:** Stick to the runner carpets and pick a wing quickly (Stealth DC 12) before Aelindor's song runs down. **Fight:** Fighting manor servants gains nothing and cuts the exploration window short.

## Transitions

- To [[encounter:the-rangers-quarters]] when the party heads up the spiral staircase to the family rooms.
- To [[encounter:the-lavish-corridor]] when the party heads up the spiral staircase to the master's wing, where Thaddeus keeps his rooms.
- To [[encounter:the-wine-cellar]] when the party descends the narrow steps into the basement.
- To [[encounter:the-speech]] when the party heads back to the ballroom, the house guard takes them there, or the song ends. Thaddeus takes the stage as they arrive.
