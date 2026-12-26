---
moduleOrder: 31
sceneTitle: "Exploring the Mansion"
sectionTitle: "The Masquerade Ball"
objective: "Slip away during Aelindor’s song to explore the mansion unseen."
id: "a-distraction"
type: "encounter"
title: "A Distraction"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "blackthorn-mansion"
landmark: "kordavos/blackthorn-mansion"
mode: "exploration"
lighting: "bright"
variants:
  - when: { dead: "astrid-blackthorn" }
    gmNotes: "Astrid is dead. The house steward announces Aelindor. A house guard watches the stairs."
  - when:
      any:
        - dead: "forest-drake"
        - flag: { id: "drake.outcome", equals: "dead" }
        - flag: { id: "drake.outcome", equals: "free" }
    gmNotes: "The guarded cage is empty. There is no sound or movement behind the curtain. Eamon will supply an illusion for the speech."
hotspots:
  - id: "stage"
    kind: "place"
    label: "Aelindor's Stage"
    prompt: "Watch Aelindor of Faelendar perform the Song of the Eldertree on stage"
    note: "The haunting elven song holds the whole hall's attention — creating a brief window to slip away."
    at: [0.0, -19.8]
    radius: 2.2
    height: 2.0
  - id: "cage"
    kind: "prop"
    label: "Velvet-Draped Curtain"
    prompt: "Eye the tall velvet curtain guarded by two Blackthorn soldiers at the far side of the stage"
    note: "Two guards watch the cage. Only a captured drake can be heard stirring behind the curtain."
    at: [-3.4, -20.6]
    radius: 2.0
    height: 2.6
  - id: "entrance"
    kind: "exit"
    label: "Slip Into the Halls"
    prompt: "Use Aelindor's song as cover to slip quietly out into the mansion's private halls"
    note: "Leads to the dim stairway hall with access to Astrid's quarters, Thaddeus's wing, and the wine cellar."
    to: "through-the-halls"
    at: [0.0, 6.6]
    radius: 2.0
    height: 2.4
npcs:
  - id: "astrid-blackthorn"
    side: "none"
    behavior: "Gracious hostess on display. Introduces Aelindor, then works the room, glancing at the party now and then."
  - id: "aelindor"
    side: "none"
    behavior: "Serene elven bard of Faelendar. Performs the Song of the Eldertree and answers politely, his attention on his music."
    limits:
      - "Stops for no one: if asked to stop, smiles and plays on."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726622649291"
---

## Intro

{actor: astrid-blackthorn} The ballroom quiets as Lady Astrid Blackthorn steps forward. Her eyes linger on the adventurers a moment.

{speaker: astrid-blackthorn, delivery: smooth and commanding} Ladies and gentlemen, honored guests, tonight we celebrate not just our prosperity but our alliance with the ancient people of the Valkarr Forest. I am pleased to introduce a very special guest, an emissary from our elven allies. Please welcome Aelindor, master bard of Faelendar, who will honor us with the Song of the Eldertree.

{actor: aelindor} The grand doors open. A tall, ethereal elf strides in, silver-haired, in robes of green and silver, an ornately carved lyre on his back.

{actor: aelindor, target: astrid-blackthorn, gesture: nod} Aelindor nods to Astrid and faces the crowd.

{speaker: aelindor, delivery: smooth as flowing water} It is an honor to stand before you. Tonight I share a song of my people, the Song of the Eldertree. It speaks of the forest’s eternal wisdom and the bond between our people and this land.

{actor: aelindor} He strums the lyre, and a haunting melody fills the hall.

It would make the perfect distraction for anyone wishing to slip away.

## GM Notes

The song is long, but not endless. It gives time to search one or two rooms of the house with care, not all of them. Heroes who slip away go together, as one party — if the human heroes slip out through the grand doors into the side passage while a companion is still distracting the crowd in the ballroom, that companion slips out behind them at the end of the same round so the party never stays split across rooms and the scene transitions straight to `through-the-halls`. If Astrid sees them go she gestures a guard after them. He loses them in the press.

**The curtain & service doors.** At the far side of the ballroom a tall velvet curtain hides Thaddeus's surprise, the caged Forest Drake, which he unveils in his speech. Two house guards stand before the velvet curtain and turn every guest away with a polite word (while separate guards watch the service doors). No one gets behind the curtain, opens it or works its lock before the speech, and a guest who tries is steered back into the crowd.

**The song and the lyre.** The lyre is fine elven heartwood and carries no enchantment, and the song is plain music, no spell. Detect Magic finds nothing on either. Aelindor does not stop or pause for any guest.

**Seraphina and the bishop** keep to the far side of the hall during the song, among Valtor friends. A hero who seeks them out gets a polite nod and nothing more.

**If the drake was killed or escaped (`drake.outcome` is `dead` or `free`),** the covered cage stands completely empty — never describe a drake silhouette, rumble, breath, or scraping claws behind the curtain (Eamon supplies an illusion only during Thaddeus's speech).

**What the curtain shows from outside (only if the drake was captured alive).** A tall shape the height of two men, and now and then a low rumble or the scrape of claws on iron. Detect Magic finds no magic behind it. Detect Evil and Good finds no fiend, undead or celestial there, only a living beast.

**Beyond the ballroom doors.** From the grand doors, no downward cellar stairs are visible — only a dim outer hall where a lone house guard watches the main stairwell, and a quiet, unguarded side passage out of his sight that leads straight into `through-the-halls` (with no doors or servants along the short passage itself). Do not play extra rounds wandering the side passage: as soon as the party steps into it, transition to `through-the-halls`.

Give the party a clear choice without cutting off their planning: slip out into the mansion's private wings (`through-the-halls`, starting the shared 8-round `mansion-song` clock) OR choose to stay in the ballroom listening until Aelindor's song finishes and Thaddeus takes the stage (`the-speech`).

**Approaches (Talk / Sneak / Fight):** **Talk:** Chat casually with nearby guests or compliment Aelindor's opening notes (Deception DC 12) to drift smoothly toward the side corridor without drawing stares. **Sneak:** Slip behind the velvet drapes as the hall dims (Stealth DC 12) straight into `through-the-halls`. **Fight:** Drawing weapons during the recital ruins the party's cover at once and brings Blackthorn guards running, forcing an immediate rush to `the-speech`.

## Transitions

- To [[encounter:through-the-halls]] when the party uses the elven bard's performance to slip away together to explore the private areas of the mansion.
- To [[encounter:the-speech]] when the party chooses to remain in the ballroom until Aelindor's song concludes and Thaddeus takes the stage (or triggers an open alarm during the recital).
