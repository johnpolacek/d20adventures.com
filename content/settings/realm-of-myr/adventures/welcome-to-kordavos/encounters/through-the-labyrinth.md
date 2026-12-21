---
moduleOrder: 42
sceneTitle: "Into the Underground"
sectionTitle: "The Covenant of The Cowl"
objective: "Find the true path through the maze of tunnels with Eamon’s help."
id: "through-the-labyrinth"
type: "encounter"
title: "Through the Labyrinth"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "labyrinth"
landmark: "kordavos/labyrinth"
mode: "exploration"
lighting: "dark"
hotspots:
  - id: "runes"
    kind: "prop"
    label: "Crystal Transmission Runes"
    prompt: "Investigate the pulsing crystal-set surveillance runes embedded in the labyrinth stone"
    note: "Investigation DC 15 reveals the Covenant has eavesdropped on Kordavos's council and noble estates for years; the oldest line runs toward the Valtor chapel."
    at: [3.6, 1.8]
    radius: 1.6
    height: 1.8
  - id: "junction"
    kind: "place"
    label: "Shifting Tunnel Fork"
    prompt: "Test the shifting illusory stone walls to help Eamon stay on the true path"
    note: "Investigation/Arcana/Perception DC 15 sees through the harmless illusory walls; two successes lead straight to the seamless gateway."
    at: [0.0, 0.0]
    radius: 2.0
    height: 2.2
  - id: "wall"
    kind: "exit"
    label: "Seamless Stone Wall"
    prompt: "Search the humming seamless stone wall for the hidden gateway seam"
    note: "Arcana or Investigation DC 15 reveals the hidden seam of the Sealed Door."
    to: "the-sealed-door"
    at: [-4.48, -20.24]
    radius: 2.2
    height: 2.6
variants:
  - when: { dead: "astrid-blackthorn" }
    gmNotes: "Astrid is dead. Eamon directs the guards to the side passages and follows the hum with the heroes."
npcs:
  - id: "astrid-blackthorn"
    side: "party"
    behavior: "Driven and impatient. Sends her soldiers down the side spurs and presses on with the party."
  - id: "eamon"
    side: "party"
    behavior: "Reads the crystal runes and tracks the core of the Covenant's power. Needs the party to guard him while he works."
puzzles:
  - id: "shifting-tunnel-fork"
    label: "Shifting Illusory Walls"
    kind: "skill-challenge"
    prompt: "See through the harmless illusory stone walls or track the true tunnel by touch so Eamon stays on the path to the seamless gateway."
    dc: 15
    skills: ["investigation", "arcana", "perception"]
    requiredSuccesses: 2
    maxAttempts: 2
    failureSummary: "The party doubles back through dead-end spurs, losing precious time while the illusory walls shift; they must regroup with a fresh clue, chalk marks, or spellcraft (Detect Magic, Dispel Magic, or a new Arcana/Investigation/Perception check) to locate the seamless gateway."
    hint: "The shifting walls are harmless illusions that pass through shields and hands like smoke; track the real masonry or the ley-line hum."
    summary: "The party pierces the illusory maze and reaches the seamless humming stone wall of the Covenant gateway."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726950403113"
---

## Intro

Past the barrels, the tunnel splits into a maze of identical forks. A faint, pulsing hum hangs in the air.

{speaker: astrid-blackthorn, delivery: muttering} Too many turns. It’s designed to lose anyone who isn’t supposed to be down here.

{actor: astrid-blackthorn} She turns to her surviving soldiers.

{speaker: astrid-blackthorn} Split up. Take the east and west spurs. Report back if you find anything. We take the center path.

{actor: eamon} Eamon runs his fingers over faint crystal-set runes.

{speaker: eamon, delivery: whispering} These aren’t just markings. They’re transmission stones. The Covenant has been using these tunnels to eavesdrop on the noble estates above. Look at the angle. This one is directly beneath the City Council chambers. The oldest line runs north, toward the Valtor chapel in the old quarter.

Ahead, the center passage twists into shifting corridors as the hum swells, hiding the seamless gateway somewhere deeper within.

## GM Notes

**The Surveillance Network:**
If players spend time investigating the runes (**DC 15 Investigation**), they realize the Covenant has been manipulating the city's politics for years, not just months. This adds weight to the final choice: the Covenant isn't just a religious sect; they are a deep-state intelligence agency for the Valtors.

Eamon has already given the chapel clue in the opening. He never repeats it. If asked why the stones run north, he does not know.

**Detect Magic.** Casting *Detect Magic* here reveals faint **Divination** auras pulsing along the crystal transmission stones, **Illusion** magic rippling across the shifting corridor walls ahead, and a strong **Abjuration** ward humming from the seamless gateway deeper in the maze.

**Finding the Way:**
Eamon can track the "core center of power" with his magic, but he needs the party's protection as the tunnel walls themselves begin to shift slightly, an illusory defense mechanism.

- The shifting walls are illusion. They do no harm and pass through shields and hands like smoke, but they hide the true tunnel and pull Eamon off his trail.
- Each round, a hero can keep him on it with a roll: Investigation or Arcana DC 15 to see through the illusion, Perception or Survival DC 15 to follow the true masonry by touch or chalk, or a fitting spell (*Detect Magic*, *Dispel Magic*, *Find Traps*, or *Speak with Animals* to subterranean rats). Two successes bring the party straight to the seamless wall. On two failures, the party doubles back through dead-end spurs — losing time (giving the Covenant more time to brace ahead) — until they regroup with a fresh tactic, chalk marking, or spell to pierce the maze rather than getting an automatic free pass.
- The seamless wall is the gateway. Force does not move it. Arcana or Investigation DC 15, *Detect Magic*, or Eamon's crystal-resonance scan (once a hero guides him cleanly to the wall and shields him from the illusion) reveals its hidden seam. Never auto-solve the labyrinth on a round timer — let the party's checks, chalk, or magic actually earn the way into `the-sealed-door`.

**Approaches (Talk / Sneak / Fight):** **Talk:** Consult with Eamon and Astrid on the old Valtor masonry symbols (History or Survival DC 13) to choose the true tunnel. **Sneak:** Move silently along the damp flagstones (Stealth DC 13) to stay ahead of any patrols in the side tunnels. **Fight:** No foes block the main fork; keep blades ready for what lies past the sealed door.

## Transitions

- To [[encounter:the-sealed-door]] when the party realizes the seamless wall is actually a hidden gateway.