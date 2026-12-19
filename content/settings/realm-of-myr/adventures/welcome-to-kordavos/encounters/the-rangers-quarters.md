---
moduleOrder: 33
sceneTitle: "Exploring the Mansion"
sectionTitle: "The Masquerade Ball"
objective: "Get past the carved door and search the room beyond before the song ends."
id: "the-rangers-quarters"
type: "encounter"
title: "The Ranger’s Quarters"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "blackthorn-mansion"
landmark: "kordavos/blackthorn-mansion"
roundBudget: 3
mode: "exploration"
lighting: "dim"
settableFlags: ["mansion.foundJournal"]
hotspots:
  - id: "astridDoor"
    kind: "prop"
    label: "Carved Forest Door"
    prompt: "Examine and unlock Astrid's heavy door carved with twisted branches and search her private study"
    note: "Thieves' Tools or Strength DC 15 opens the door; Investigation/Perception DC 15 inside finds the hidden bookcase compartment holding Mikhail Antonov's journal ('M.A.')."
    at: [0.0, -29.1]
    radius: 1.8
    height: 2.4
  - id: "thaddeusDoor"
    kind: "exit"
    label: "Toward Master's Wing"
    prompt: "Move down the upper corridor toward the guarded wing of Thaddeus Blackthorn"
    note: "Leads along the upper floor to the lavish corridor outside Thaddeus's chambers."
    to: "the-lavish-corridor"
    at: [1.3, -21.0]
    radius: 1.8
    height: 2.4
  - id: "corridor"
    kind: "exit"
    label: "Back to the Stairway Hall"
    prompt: "Retreat down the portrait-lined corridor to the main stairway hall"
    note: "Returns to the stairway hall."
    to: "through-the-halls"
    at: [0.0, -4.0]
    radius: 2.0
    height: 2.2
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726624593921"
---

## Intro

On the upper floors, the ball below is a distant echo.

At the end of a corridor of Blackthorn portraits is a heavy door carved with twisted branches and forest creatures.

## GM Notes

For the stage, record the settled scene fact `ranger-door-open` when the party opens or forces the carved door, and `ranger-niche-open` only when the bookcase swings aside. Keep each until closed.

The door is locked. Thieves' tools open it with a DC 15 Dexterity check, or a DC 15 Strength check forces it, the crack lost under the music from below. A failed attempt costs time and nothing more. No one else is in this wing during the ball, and no guard comes up while the party works the door. The quarters are empty: no one hides there, and no one flees.

**One party.** The heroes move as one group, and each room is played for all of them. If a hero goes off alone, a passing servant or a locked door turns them back, and they rejoin the others before the next room, having found nothing alone.

**The song.** Aelindor's song does not wait. At the end of the third round here, if the party has not left, the last note fades below, applause swells, and Thaddeus takes the stage. The party hurries back down to the ballroom and slips into the crowd as he begins. If the party has already searched two rooms since the song began, it ends at the end of the first round here instead.

**Caught.** If the house guard has the adventurers in hand, the guards do not march them about the house or search it with them. They take them straight down to the ballroom to answer to Lady Astrid, and arrive just as Thaddeus takes the stage. Every eye turns to him, and the guards hold the adventurers at the edge of the crowd while he speaks.

Legacy stages:

### Inside Astrid’s Quarters

Inside, the room exudes a rustic elegance, a blend of Blackthorn wealth and her deep connection to the wilderness. Animal pelts line the floor, while the walls are decorated with mounted hunting trophies and maps of the Valkarr Forest. A large wooden desk stands near the window, scattered with papers, maps, and various trinkets—a reflection of Astrid’s meticulous planning and her ties to the Valkaran wilderness.

A smaller door in the back leads to a private study, where the faint scent of old leather and ink lingers in the air. On the desk, a few open books rest alongside a locked chest. A hunting bow is propped against the wall, and on the shelves, there are tomes and scrolls detailing elven lore and forest creatures.

A DC 15 Investigation or Perception check in the study finds the hidden compartment. The scattered desk papers are hunting maps of the Valkarr Forest and estate supply ledgers with nothing on the Key; the open books in the study are Old Valkaran clan histories and forest herbals with marginal notes in Astrid's hand, holding no direct secret beyond pointing a careful eye toward the carved bookcase. The locked chest opens with thieves' tools at DC 10 and holds spare bowstrings, a whetstone and a purse of 20 gold, nothing of the Key.

### The Hidden Compartment

As the adventurers explore Astrid’s private study, they notice a faint draft coming from one of the bookcases, as if air is slipping through the cracks. Upon closer inspection, they find a small mechanism hidden within the intricate carvings along the side of the shelf. With a click, the bookshelf swings open, revealing a narrow compartment behind it.

**Nothing lies beyond the compartment.** It is a shallow niche in the shelf, and the draft comes down an old chimney flue no wider than a hand. No stair, passage or door opens from the study, and the Covenant's tunnels are not found from here.

Inside the hidden compartment is a worn, leather-bound journal. Its edges are frayed, and the pages are filled with the meticulous handwriting of a scholar. The cover bears the initials "M.A." 

The pages reveal sketches, historical notes, and cryptic clues tied to forgotten relics. It's now clear that Thaddeus ordered Mikhail's death and Astrid carried it out. She took this journal and hid it, even from her brother, to keep its knowledge for herself.

This is the very journal that Joran had been desperately searching for, believed lost when his father was murdered. The journal contains Mikhail Antonov’s research on ancient Valkaran artifacts, most notably his detailed investigation into the Key of Ilmarin and its significance to Valkaran history.

This journal represents both the culmination of Mikhail’s life’s work and the key to unraveling the truth behind his death—a truth the adventurers now hold in their hands.

**Approaches (Talk / Sneak / Fight):** **Talk:** Call out softly to check that Astrid's quarters are empty before entering; no one answers inside. **Sneak:** Pick the carved door quietly (Thieves' Tools DC 15) and search the desk without leaving papers out of place (Stealth DC 12). **Fight:** Forcing the carved door (Strength DC 15) opens it with a crack lost under the music below; no guard comes up while the party works the door.

## Transitions

- To [[encounter:the-lavish-corridor]] when the party leaves the quarters for the master's wing along the upper floor.
- To [[encounter:through-the-halls]] when the party goes back down the spiral staircase to the stairway hall.
- To [[encounter:the-speech]] when the party heads back to the ballroom, the house guard catches them and takes them there, or the song ends at the end of the third round here. Thaddeus takes the stage as they arrive.
