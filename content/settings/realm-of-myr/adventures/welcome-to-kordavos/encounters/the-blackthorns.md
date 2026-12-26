---
moduleOrder: 29
sceneTitle: "The Blackthorn Mansion"
sectionTitle: "The Masquerade Ball"
objective: "Meet Lady Astrid’s brother Thaddeus, and hear what the Blackthorns offer."
id: "the-blackthorns"
type: "encounter"
title: "The Blackthorns"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "blackthorn-mansion"
landmark: "kordavos/blackthorn-mansion"
mode: "exploration"
lighting: "bright"
factionEffects: ["house-blackthorn"]
hotspots:
  - id: "floor"
    kind: "place"
    label: "Grand Rotunda"
    prompt: "Step into the center of the rotunda where Lord Thaddeus holds court among masked nobles"
    note: "Thaddeus wears symbols of both Valkaran heritage and Asterian power; an ornate black-iron key hangs on a braided cord at his belt."
    at: [0.0, -4.0]
    radius: 2.2
    height: 1.8
  - id: "gems"
    kind: "prop"
    label: "Relic Display Case"
    prompt: "Study the Blackthorn display of gems and Valkaran curiosities along the ballroom wall"
    note: "Opulent showpieces signaling House Blackthorn's wealth and reach."
    at: [-5.6, -6.6]
    radius: 1.8
    height: 1.8
  - id: "tables"
    kind: "place"
    label: "Banquet Tables"
    prompt: "Mingle beside the banquet tables and listen to what masked guests whisper about the clans"
    note: "Guests know Seraphina Valtor as a leading voice of House Valtor and dismiss talk of a 'Covenant' as tavern rumor."
    at: [-5.6, 1.0]
    radius: 2.0
    height: 1.5
variants:
  - when: { dead: "astrid-blackthorn" }
    gmNotes: "Astrid is dead. Thaddeus greets the party himself and makes his offer."
    intro: "Thaddeus Blackthorn beckons the party over from the edge of the dance floor."
  - when:
      all: [{ alive: "astrid-blackthorn" }, { flag: { id: "drake.astridImpressed", equals: true } }]
    gmNotes: "**Impressed Astrid at the Docks (active world state):** Astrid personally vouches for the party's nerve against the Forest Drake, so Thaddeus opens by praising their steel before pitching his alliance."
  - when:
      factionMin: { id: "house-blackthorn", min: 15 }
    gmNotes: "**Blackthorn Favor (active world state):** Word of the party's loyalty in Harvest Square and at the docks has reached Thaddeus. He greets them warmly as proven allies rather than untested mercenaries."
  - when:
      factionMax: { id: "house-blackthorn", max: -15 }
    gmNotes: "**Blackthorn Suspicion (active world state):** Thaddeus has heard the party opposed Blackthorn interests earlier in Kordavos. His smile is colder and his offer carries an unmistakable edge of warning."
npcs:
  - id: "astrid-blackthorn"
    side: "none"
    behavior: "Gracious hostess with a calculating eye. Draws the party toward her brother and the Blackthorns' favor."
    limits:
      - "Thaddeus's younger sister, never his daughter."
  - id: "thaddeus-blackthorn"
    side: "none"
    behavior: "Holds court in the rotunda until Astrid brings the party to him. Smooth and measured. Recruits them for the Blackthorns and scorns those who cling to the old ways."
    limits:
      - "Admits nothing of the Key, the crate, Mikhail Antonov or his house's past, and turns any such question aside with a smile."
pockets:
  - id: "thaddeus-onyx-key"
    npcId: "thaddeus-blackthorn"
    name: "Thaddeus's Onyx Key"
    kind: "pack"
    packEntry:
      id: "thaddeus-onyx-key"
      kind: "custom"
      name: "Thaddeus's Onyx Key"
      description: "A faintly enchanted black-iron key with an onyx head lifted from Lord Thaddeus's belt — opens his desk and the cellar vault without triggering their lightning wards."
      valueCp: 500
    dc: 17
    severity: "major"
    note: "Polished black-iron key with an onyx head hanging on a braided cord at Thaddeus's belt in the rotunda."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726591063592"
---

## Intro

{actor: astrid-blackthorn} A woman in a shimmering gown and an ornate golden mask glides toward the new arrivals.

{speaker: astrid-blackthorn, delivery: smooth but commanding} Welcome to our humble gathering. I’m so delighted you have come.

{actor: astrid-blackthorn} She removes her mask. It is Lady Astrid Blackthorn, the rugged ranger who fought beside them at the docks, now almost unrecognizable in her finery.

{speaker: astrid-blackthorn} I must admit, you’ve piqued my interest since our little encounter at the docks. Not many handle themselves so well in such chaos.

{actor: astrid-blackthorn} She glances around the room with pride.

{speaker: astrid-blackthorn} But tonight... tonight is a different kind of challenge. You’ll want to meet my brother, Thaddeus. He has a keen eye for talent and understands the value of... skilled allies.

{actor: astrid-blackthorn} Astrid smiles knowingly.

{speaker: astrid-blackthorn} He’s a man of vision, and if you’re the type who seeks to rise above the fray, I think you’ll find him quite compelling. Shall we?

## GM Notes

**The Blackthorns.** Thaddeus and Astrid are brother and sister. Their parents are long dead, and Thaddeus is head of the house. No other Blackthorn is at the ball. Thaddeus carries no visible weapon (only a dress belt) and keeps two liveried Blackthorn house guards with halberds posted quietly by the rotunda pillars a dozen paces off, plus discreet stewards near the doors — enough to deter trouble without crowding his guests. **If Astrid died at the docks:** never narrate Astrid alive or speaking here; Thaddeus greets the party himself in the rotunda with cool, measured poise, acknowledging their stand at the docks and gauging whether they will serve House Blackthorn.

**What the guests know.** Masked guests know Seraphina Valtor as a leading voice of House Valtor and a friend of the Church, and nothing of the Covenant of the Cowl. Asked about the Covenant, a guest calls it a tavern tale or walks away. No guest names who killed Mikhail Antonov.

**The relic display case (`gems`).** Along the ballroom wall stands a locked glass-and-ebony cabinet displaying Asterian-cut jewels beside minor Valkaran antiquities: gilded harvest sickles, silver torcs, and weathered bronze seals. None carry magic (Detect Magic finds no aura), and neither the Key of Ilmarin nor the Oath Stone is among them — they are trophy pieces meant to project Blackthorn wealth and reach. If a hero inspects the case, tell plainly what they see. Asked why the harvest sickles are gilded, Thaddeus smiles smoothly: *"Plain iron draws no eye across a ballroom — old tools look better in gold."*

**What Thaddeus will not say.** Whatever the party asks or claims, Thaddeus admits nothing. He does not speak of the Key of Ilmarin, the missing crate, Mikhail Antonov or the family's past before the Asterians came. Asked, he smiles and says such matters are "for another evening", or that rumor is cheap at a masquerade. He never confesses a crime and never names who did one. Pressed hard, he ends the talk and leaves with Astrid. Asked what the work is, what it pays or who his rivals are, he names no task, sum or name tonight: "Call on me after the festival, and we will speak of terms." Asked what token or day to use, he gives no token ("Tokens are lost or stolen — come any day after the festival and give my guards your names").

Astrid has already offered to introduce them to her brother, Thaddeus Blackthorn, who holds more political sway and could offer them valuable connections. She does not repeat the offer. She will make it clear that the Blackthorn family rewards those who prove to be valuable allies, planting seeds of intrigue about what future opportunities may await them.

Legacy stages:

### Meeting Thaddeus

A tall and broad-shouldered noble stands prominently in the mansion’s grand rotunda, his dark hair slicked back to reveal a sharp, angular face that exudes confidence and control. His piercing blue eyes seem to take in every detail, his lips curling into a smile that never quite reaches them, hinting at the calculated nature beneath his polished exterior. tall amidst a group of finely dressed nobles. His attire is immaculate, adorned with symbols of both Valkaran heritage and Asterian influence, blending the old world and the new. 

“Ah, so these are the capable individuals my sister has spoken of,” Thaddeus begins, his voice smooth and measured. He extends a hand in greeting, though his eyes betray the fact that he is already assessing them. “I must say your arrival in Kordavos have not gone unnoticed.”

He gestures for them to step closer, away from the crowd. “The March of Davos is at a turning point. The old ways, while noble in their time, can only hold us back. The Margrave sees the future, and so do I. Those with the foresight to align themselves with progress—well, they stand to benefit greatly. Wealth, influence, power... it’s all there for those who aren’t afraid to reach for it.” 

His tone shifts slightly, growing colder as he speaks of the opposition. “Of course, there are always those who resist change. Crude, small-minded fools clinging to traditions long past their prime. But their time is ending.”

Thaddeus pauses, offering a sly smile. “Consider this an invitation. Align yourselves with the Blackthorns, and there’s no telling how far we might go together. But choose your path carefully. Not everyone in this city is fit to be part of what’s to come.”

After exchanging a few more pleasantries and gauging the adventurers' reactions, Thaddeus offers a final, cordial smile. "Consider my offer, but don’t delay too long. Opportunities such as these have a way of slipping through one’s fingers," he says smoothly. With a nod to his sister, he adds, "Astrid, we have other guests to attend to."

Astrid gives the adventurers a lingering glance before turning to follow her brother. "Enjoy the evening, friends. I’m sure we’ll speak again soon," she says, her voice warm but hinting at an underlying calculation. Together, the Blackthorn siblings slip into the crowd, leaving the adventurers free to enjoy the opulent surroundings of the masquerade ball.

Thaddeus carries on his person a key to his desk and the basement vault—a small yet intricately designed object, reflecting the wealth and attention to detail that defines the Blackthorn patriarch. Forged from polished black iron, the key’s shaft is engraved with delicate filigree patterns that resemble twisting vines, perhaps a nod to the Valkaran heritage the Blackthorns claim to preserve.

The head of the key is set with a dark, glimmering onyx stone, subtly enchanted to enhance its durability and prevent it from breaking or bending under pressure. This stone also serves as a focus for the desk’s and cellar vault's arcane security, interacting with their locks so whoever holds Thaddeus's onyx key can unlock either safely without triggering the lightning ward. At the base of the key, where it attaches to a finely braided leather cord, a tiny emblem of the Blackthorn family crest is etched, a small reminder of the power and influence behind it. A bold rogue who gets close to Thaddeus during the ball can attempt to lift `thaddeus-onyx-key` right off his belt (Sleight of Hand DC 17; major offense if spotted by Thaddeus or his guards).

NPCs: Thaddeus Blackthorn

**Pace.** Give the party space to trade barbs with Thaddeus, inspect the display case, or attempt to lift `thaddeus-onyx-key` before he wraps up his offer. Once Thaddeus delivers his closing warning (`"Consider my offer, but don't delay too long..."`) and the exchange wraps up, he excuses himself to other guests right away on his next beat rather than lingering silently by the window (`the-lady-and-the-bishop`).

**Approaches (Talk / Sneak / Fight):** **Talk:** Trade polished barbs with Thaddeus Blackthorn and read his reaction to Lady Astrid (Insight or Persuasion DC 14). **Sneak:** Keep quiet beside a pillar (Stealth DC 12) to catch what Thaddeus murmurs to his aides, or try lifting `thaddeus-onyx-key` off his belt (Sleight of Hand DC 17). **Fight:** Attacking Lord Thaddeus in his own ballroom brings every house guard down on the party at once.

## Transitions

- To [[encounter:the-lady-and-the-bishop]] when Thaddeus finishes his offer and he and Astrid leave the party to their other guests.
