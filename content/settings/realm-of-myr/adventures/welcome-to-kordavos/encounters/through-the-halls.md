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
roundClock:
  id: "mansion-song"
  rounds: 8
  label: "Aelindor's Song"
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

**Staying together.** Keep the party moving through one wing at a time so everyone stays in the same scene; if a hero wants to keep watch at the stairs or hold a corner while others pick a door, honor that role inside the scene rather than inventing a convenient servant to shove them back. Searching the marble steps for scuffs, wax, or wear, or checking the bare hallway walls for crests or portraits, reveals no tell about what lies behind each wing — only the faint harp drifting from the ballroom below.

**Aelindor's Song (shared 8-round mansion clock).** All five exploration rooms share one 8-round music clock. Signal the passing time through the harp and voices below (rising around round 4, crescendoing near round 7, fading to applause on round 8). When the song finishes, **never auto-teleport the party downstairs** — give them one clear beat to slip back down to the ballroom (`the-speech`), or risk lingering as guards sweep the halls (`Caught` → escorted to `the-speech`, or if they stay hidden upstairs past the speech, screams and alarm bells ring up from the hall → `death-to-the-murderer`).

**Caught.** If the house guard catches the adventurers anywhere upstairs or below stairs, the guards do not march them about the house or search it with them. They escort them straight down to the ballroom to answer to Lady Astrid (or the house steward if Astrid died), arriving just as Thaddeus takes the stage. Every eye turns to him, and the guards hold the adventurers at the edge of the crowd while he speaks.

**Approaches (Talk / Sneak / Fight):** **Talk:** Pose as a guest looking for the washroom or wine service (Deception DC 12) if a passing servant glances your way. **Sneak:** Stick to the runner carpets and pick a wing quickly (Stealth DC 12) before Aelindor's song runs down. **Fight:** Fighting manor servants gains nothing and cuts the exploration window short.

## Transitions

- To [[encounter:the-rangers-quarters]] when the party heads up the spiral staircase to the family rooms.
- To [[encounter:the-lavish-corridor]] when the party heads up the spiral staircase to the master's wing, where Thaddeus keeps his rooms.
- To [[encounter:the-wine-cellar]] when the party descends the narrow steps into the basement.
- To [[encounter:the-speech]] when the party heads back to the ballroom or the house guard catches and escorts them there as Thaddeus takes the stage.
- To [[encounter:death-to-the-murderer]] if the party stays hidden upstairs after Aelindor's song ends and Thaddeus's speech finishes, hearing screams and alarm bells erupt from the ballroom below.
