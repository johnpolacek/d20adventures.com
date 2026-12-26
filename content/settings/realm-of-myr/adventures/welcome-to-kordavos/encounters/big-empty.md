---
moduleOrder: 44
sceneTitle: "Into the Underground"
sectionTitle: "The Covenant of The Cowl"
objective: "Cross the dusty chamber beyond the iron door to the far archway."
id: "big-empty"
type: "encounter"
title: "Big Empty"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "the-big-empty"
landmark: "kordavos/big-empty"
mode: "exploration"
lighting: "dark"
variants:
  - when:
      dead: "astrid-blackthorn"
    intro: |
      {speaker: eamon, delivery: uneasy} Wait... look at the dust. There are no footprints leading to that archway. Only scuff marks beneath the dust.
npcs:
  - id: "astrid-blackthorn"
    side: "party"
    behavior: "Frustrated, then on guard. When the dead rise, attacks the nearest one with her sword every turn, with a roll, and cuts toward any hero who is hard pressed. Falls back cautiously if severely wounded."
  - id: "eamon"
    side: "party"
    behavior: "Uneasy and watchful. When the dead rise, casts every turn: Fire Bolt at range, Burning Hands when they close on him."
    limits:
      - "Never states or guesses that undead wait beneath the grey dust until a hero detects them via Detect Magic, Divine Sense, or Religion DC 15, or the dead actually rise."
  - id: "ancient-undead"
    behavior: "Rises from the grey dust as the chill deepens and attacks the nearest intruder. Keeps coming until destroyed."
  - id: "ancient-undead-2"
    behavior: "Rises from the grey dust as the chill deepens and attacks the nearest intruder. Keeps coming until destroyed."
  - id: "ancient-undead-3"
    behavior: "Rises from the grey dust as the chill deepens and attacks the nearest intruder. Keeps coming until destroyed."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726951960914"
---

## Intro

Beyond the open black iron door lies only silence.

A vast chamber stretches into darkness, its floor deep in grey dust. A single narrow archway leads further in.

{actor: astrid-blackthorn} Astrid steps into the hall, her voice echoing.

{speaker: astrid-blackthorn, delivery: frustrated} All this? For an empty cellar?

{actor: astrid-blackthorn} She kicks at the dust.

{actor: eamon} Eamon stays back, eyes on the floor.

{speaker: eamon, to: astrid-blackthorn, delivery: uneasy} Astrid, wait... look at the dust. There are no footprints leading to that archway. Only scuff marks beneath the dust.

## GM Notes

**Environmental Cues:**
When the dead actually emerge, record the settled scene fact `wardens-awake` and give the first rising warrior an action beat with its actor id. A warning, detection or a silent crossing leaves them hidden.
As Eamon speaks, the temperature drops further. The air grows thick with a supernatural chill, signaling a presence far older than the ruins themselves. Shadows seem to flicker at the edge of vision, suggesting the room is not as empty as it first appeared.

Detect Magic, a divine sense, or a DC 15 Religion check reveals a cold, ancient necromantic presence waiting beneath the grey dust before anything rises — negating Surprise and letting the party skirt the colonnade quietly (Stealth DC 14), ready Turn Undead or holy wards, or engage on their own terms. A visual **Perception or Investigation check (DC 15)** studying the scuffed grey dust spots faint, unnatural mounds and pale bone edges beneath the ash (also negating Surprise, without naming what kind of undead wait below; on a failure, the dust looks merely undisturbed and eerily still). If the ley-line seal shattered with its alarm chime in `the-sealed-door` (and no warning or detection alerted the party first), the three Ancient Undead are already alerted and rise immediately on Round 1; otherwise they wait beneath the dust until a living creature steps onto the central flagstones, crosses without stealth, or attacks (lobbing a pebble, coin, or sling bullet onto the dust merely scuffs the floor and does not wake them). Astrid (if alive) and Eamon each take a turn every round of the fight and roll their attacks. Astrid fights with her sword. Eamon casts Fire Bolt or Burning Hands. Once the undead fall or are bypassed, the way to the archway is clear. The archway holds no trap or ward; beyond it glows pale-blue starlight from the ancient Valkaran sanctuary ahead (which Eamon recognizes as old temple brazier-light, not an active ward).

**Speak with Animals.** If a hero casts *Speak with Animals* and listens to the cave bats clinging to the shadowed vault overhead, they squeak in frantic bursts that *"cold bone-walkers sleep under the grey dust waiting to rise"* — warning the party in time to negate Surprise even if the ley-line seal rang out.

**Speak with Dead.** After the undead are put down, if a hero casts *Speak with Dead* on the intact skull of an Ancient Undead warden, it rasps up to five ancient fragments: *"We kept the Key of Ilmarin for the First Clans"*, *"The iron door was sealed when Verodyn fell"*, and *"A living voice bearing the Key slipped past us into the star-hall ahead."* It does not know Joran's name.

**Approaches (Talk / Sneak / Fight) & Avoid Fight:** **Talk / Avoid Fight:** These ancient undead do not parley, though a Cleric's Turn Undead or holy invocation can hold them back while the party crosses. **Sneak / Avoid Fight:** Hug the fallen colonnade in dim light without disturbing the central flagstones (Stealth DC 14) to cross straight to the far archway (`forgotten-temple`) without waking the undead. **Fight:** Engage the three ancient undead beside Lady Astrid and Eamon to clear the chamber.

## Transitions

- To [[encounter:forgotten-temple]] when the players investigate the archway or follow the scuff marks.