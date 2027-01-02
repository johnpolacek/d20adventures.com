---
moduleOrder: 1
sceneTitle: "Quiet Pier at Dawn"
sectionTitle: "Section One"
objective: "Watch the dawn trade at the hidden pier and learn what the crate holds."
id: "the-shipment"
type: "encounter"
title: "The Shipment"
settingId: "realm-of-myr"
adventureId: "covert-cargo"
location: "forest-pier"
landmark: "valkarr-woods/forest-pier"
mode: "exploration"
lighting: "dim"
startsHidden: ["1749307435667", "thalbern"]
settableFlags: ["cargo.lineCut"]
transitionRules:
  - to: "the-transaction"
    requires:
      all:
        - notFlag: "cargo.caseStolen"
        - notFlag: "cargo.lineCut"
    takenWhen:
      all:
        - any:
            - judged: { id: "lyraVerdict", equals: "magic" }
            - judged: "paysAnyway"
        - not: { attacked: "anyone" }
  - to: "the-fake"
    requires:
      notFlag: "cargo.lineCut"
    takenWhen:
      all:
        - judged: { id: "lyraVerdict", equals: "fake" }
        - not: { attacked: "anyone" }
  - to: "the-disturbance"
    requires:
      notFlag: "cargo.lineCut"
    takenWhen:
      any:
        - attacked: "anyone"
        - judged: "watcherNoticed"
        # He means to pay, and reaches for a case that is gone.
        - all:
            - flag: "cargo.caseStolen"
            - any:
                - judged: "caseMissed"
                - judged: { id: "lyraVerdict", equals: "magic" }
                - judged: "paysAnyway"
  # She runs, and Silas pays in a hurry. Where the case was stolen first, cargo.caseStolen outranks this flag.
  - to: "the-escape"
    takenWhen:
      all:
        - not: { aboard: "heroes" }
        - any:
            - judged: "lyraFled"
            # The tug was cut loose, and nobody has stepped aboard in the round it swings off.
            - all:
                - flag: "cargo.lineCut"
                - roundOver: true
    sets:
      setFlags:
        cargo.paid: true
  # The same, with another hero still aboard for the men to deal with, or with the tug cut loose under them.
  - to: "battle-on-the-boat"
    takenWhen:
      all:
        - aboard: "heroes"
        - any:
            - judged: "lyraFled"
            - all:
                - flag: "cargo.lineCut"
                - any:
                    - attacked: "anyone"
                    - roundOver: true
    sets:
      setFlags:
        cargo.paid: true
judge:
  questions:
    - id: "lyraVerdict"
      ask: "What verdict on the crate has Lyra given, for Silas or Reinhard to hear or see? What she senses, a question, a promise to answer, a whisper they miss and a nod to anyone but Silas are no verdict. Her nod to Silas is enough by itself, and so is a word that it is real."
      from: "Whatever Lyra says of the crate is her verdict, true or not."
      choices:
        magic: "She said the crate holds magic or is genuine, or she nodded to Silas, which is the signal they agreed on."
        fake: "She said it is fake or holds no magic, whether or not that is true."
    - id: "paysAnyway"
      ask: "Has Lyra given no verdict after a direct ultimatum, and has Silas then said he will pay, or take the crate, all the same?"
      byWord: true
      from: "If the count runs out and she has said nothing, Silas gambles on the crate and says he will pay."
    - id: "watcherNoticed"
      ask: "Has Poppen or Thalbern made a distraction, or has Silas, Reinhard or one of the elves noticed either of them or turned toward a noise from the bank? The two of them noticing each other does not count, nor does creeping closer or coming aboard unseen."
      from: "A noise the sentries hear and turn toward is a disturbance, as much as a watcher seen."
    - id: "caseMissed"
      ask: "Has Silas found out that his scrollcase is gone? Feeling for it and not finding it is enough, though he names nothing."
      from: "If he reaches for a missing case, go straight to The Disturbance."
    - id: "lyraFled"
      ask: "Has Lyra left the boat and the pier by her own doing and got away into the trees? Running for them is not there yet."
      from: "Once she is clean away into the trees, a witness is loose and he will not wait."
  sets:
    # The fight opens without her (battle-on-the-boat).
    - when:
        judged: "lyraFled"
      setFlags:
        cargo.lyraAway: true
    # Cut loose, the tug is adrift from the start of the fight, and whoever is ashore is left there.
    - when:
        flag: "cargo.lineCut"
      setFlags:
        cargo.adrift: true
    - when:
        all:
          - flag: "cargo.lineCut"
          - not: { aboard: "1749159962941" }
      setFlags:
        cargo.lyraAshore: true
npcs:
  - id: "npcs-1749163978757"
    behavior: "Determined to complete the mission to secure the artifact."
    neverYields: true
    limits:
      - "Draws his weapon only on Silas's nod, never on his own."
    side: "none"
    initialInitiative: 0
  - id: "npcs-1749181492795"
    behavior: "Silas is the brains of the mission and is tasked to make sure everything goes as planned."
    neverYields: true
    side: "none"
    initialInitiative: 0
  - id: "npcs-1749184389465"
    behavior: "Eager to have the shipment verified"
    side: "none"
    initialInitiative: 0
pockets:
  - id: "silas-scrollcase"
    stolenFlag: "cargo.caseStolen"
    heldObject: "scrollcase"
    npcId: "npcs-1749181492795"
    name: "Blackthorn Sealed Scrollcase"
    kind: "pack"
    packEntry:
      id: "blackthorn-scrollcase"
      kind: "custom"
      name: "Blackthorn Sealed Scrollcase"
      description: "A waxed black scrollcase stamped with the mark of the Blackthorn clan — Silas's payment for the Circle. Breaking the wax reveals a heavy iron signet stamped with two clasped hands."
      valueCp: 5000
    dc: 16
    severity: "major"
  - id: "silas-purse"
    npcId: "npcs-1749181492795"
    name: "Silas's Coin Purse"
    kind: "copper"
    copper: 1500
    dc: 13
    severity: "petty"
  - id: "reinhard-coin"
    npcId: "npcs-1749163978757"
    name: "Reinhard's Belt Pouch"
    kind: "copper"
    copper: 800
    dc: 12
    severity: "petty"
image: "https://d1dkwd3w4hheqw.cloudfront.net/images/settings/realm-of-myr/covert-cargo/encounters/the-shipment/dccea2c5-b22d-41e0-9467-95d8ea2301d5.png?t=1749244761507"
tagOptions:
  - id: "ranger-bank-tracks"
    label: "Read the Smuggler Bootprints"
    requires:
      class: ["ranger", "rogue"]
    prompt: "Study the mud along the pier pilings for how many boots came ashore and which way the elves' lookout went"
    note: "A Ranger or Rogue reads the mud without a check: only two elves came down the trail, carrying no heavy gear, and the fresh prints lead back toward the trail. This reveals neither watcher. Finding a hidden stranger still takes Perception DC 15."
  - id: "sage-arcane-hum"
    label: "Trace the Valkaran Resonance"
    requires:
      class: ["wizard"]
      background: ["sage"]
    prompt: "Listen to the faint resonance behind the iron-banded crate and locate the source of the enchantment"
    note: "A Wizard with the Sage background recognizes the resonance of an old Valkaran enchantment inside the crate, beneath the plain locking spell on its lid. This gives Advantage on Arcana or Investigation checks on the crate."
variants:
  - when:
      flag: "cargo.caseStolen"
    gmNotes: "The payment is missing. Silas cannot pay, even on a nod or at the deadline. He discovers the loss when he reaches for the case. Aelar refuses credit and withdraws with his guard when the men turn on Lyra. The thief keeps the case. Never repeat the theft or handover."
  - when:
      flag: "cargo.lineCut"
    gmNotes: "**The line is cut.** The tug is swinging off the pier with the crate, and the gangway reaches it for this one round more. Show that plainly to everyone aboard and ashore. Silas and Reinhard do not go ashore after whoever did it, and the trade goes on. Silas takes the tiller, gambles on the crate, pays Aelar if he still has the case, and tells him he will be put ashore downriver. Do not turn the men on Lyra yet, and do not tell the tug leaving: the game does, as the round ends."
  - when:
      flag:
        id: "summons.pledgedToWollandora"
        equals: true
    intro: "{hero: thalbern, private: true} Wollandora's wooden ward-token sits warm inside Thalbern's cloak — the pledge he swore at the Standing Stones before tracking this river boat down the Mordava."
    gmNotes: "Thalbern swore his word to Wollandora at the Standing Stones to track the stolen Valkaran relics, into Kordavos if they go there, and to send her no word. He carries her trust and a clear druid's charge here, not mere curiosity."
  - when:
      flag:
        id: "summons.pledgedToWollandora"
        equals: false
    intro: "{hero: thalbern, private: true} Thalbern wears no token of Wollandora's; he refused her summons at the Standing Stones and came down the Mordava on his own terms, answering to no druid's vow."
    gmNotes: "Thalbern refused Wollandora at the Standing Stones and followed the river pier rumor on his own terms. He owes the druid circle nothing and watches with independent wariness."
---

## Intro

A river boat bound for Kordavos lies moored at a hidden pier on the Mordava.

{actor: 1749159962941, private: true} Lyra stands before the crate. Her task: confirm by magic that the Valkaran artifact is genuine, then nod. She is paid well, and better for her silence.

{actor: 1749159962941, private: true} She came to see Faelendarian elves and a Valkaran relic firsthand.

{actor: 1749159962941, private: true, introduces: Reinhard} She barely knows her escorts. Reinhard, big and gruff, runs security.

{actor: 1749159962941, private: true, introduces: Silas} Silas, slender and quiet, recruited her at the Grand Library.

{actor: 1749307435667, private: true} Poppen Quickfoot hides in the brush above the bank. Weeks of rumors led him here. This could be the score that makes his name.

{actor: 1749307435667, private: true} He watched from his hiding spot as the professional crew boarded the ship. They guarded something worth stealing. Before he risks the gangway, who might be watching it from the bank?

{actor: thalbern, private: true, posture: kneel} Below the stern, Thalbern kneels in a thicket, longbow across his knee. Wollandora spoke of relics stolen from the elven vaults. Here is the boat she described. No one has seen him. A lookout in the trees could see the whole approach to the pier.

{actor: Aelar Moonglimmer, sound: door-open} The cabin door opens. A tall elf in dark clothes steps out.

{introduces: Elven Fighter} A second elf, a spearman, watches from the stern.

{actor: Aelar Moonglimmer, target: Silas, introduces: Aelar Moonglimmer} The elf steps to the crate.

{speaker: Aelar Moonglimmer, to: Silas, delivery: low and clear} You have the arrangement?

{actor: Silas, target: Aelar Moonglimmer, introduces: Silas} Silas glides from the shadows by the door.

{speaker: Silas, to: Aelar Moonglimmer} I have it here, Aelar.

{actor: Silas, object: scrollcase} He draws a scrollcase sealed in black wax with the mark of the Blackthorn clan.

{speaker: Aelar Moonglimmer, to: Silas} Very well.

{speaker: Aelar Moonglimmer, to: Silas} The shipment is ready for your specialist's inspection.

{actor: Reinhard, target: 1749159962941, gesture: nod, introduces: Reinhard} Reinhard nods at Lyra.

{speaker: Reinhard, to: 1749159962941, delivery: eager} Ok, let's get on with it then.

The crate stays shut. Lyra must judge it by magic alone.

## GM Notes

If Lyra asks questions or stalls in any way, Reinhard and Silas will be impatient and urge her to do what she was paid for. If Lyra tries to engage Aelar in conversation he will be evasive. If she continues to delay, then Silas will nod at Reinhard who will draw his mace and threaten her. Reinhard draws only on that nod, never on his own. If she still refuses to give a verdict after Reinhard has drawn and threatened her, Reinhard holds the mace ready without striking while Silas gives her one last count, and Aelar warns that he will pull the crate back before dawn. If the count runs out and she has said nothing, Silas gambles on the crate and says he will pay. End the scene on his word: the handover is told in The Transaction. They do not strike Lyra unless she attacks or tries to bolt.

Whatever Lyra says of the crate is her verdict, true or not. The sealed crate weighs about 500 pounds and stays shut. Nobody here knows what the relic inside is, so never name it, describe it or hint at its shape or what it is made of, in the telling or in anyone's words. A nod to Silas is a verdict too: it is the signal he asked for, and it means the relic is genuine. No check stands between her words and the scene that follows: if she says it holds no magic, it is The Fake, and Silas weighs her word there.

If Lyra casts Detect Magic on the crate, she automatically senses an ancient, potent enchantment on an object within the crate. The magical aura is visible to Lyra alone — no one else sees any glow from the crate. If she also studies the aura with an Intelligence (Arcana) check, on a total of 18 or higher she determines its purpose is bound to binding promises, loyalty, and solemn vows. No total names the relic. She also senses a faint Abjuration spell on the lid itself, a plain Arcane Lock, laid by someone she cannot tell. Once she has sensed the enchantment, confirming it to Reinhard or Silas (by words or a nod) is her verdict and requires no second check.

The crate sits inside the tug's lamplit main cabin, bound in heavy iron chains, and an Arcane Lock holds it shut. No one here can open it: not Silas, not Reinhard, not Aelar, who was never told how. It carries no traps or glyphs: if a hero checks the seams or lid for traps or wards (by magic or by hand), state plainly that the box is iron-bound timber with no trap on it, held shut by a plain locking spell, and that the far stronger magic comes from the heavy object inside. Neither Mage Hand nor tugging at the lid can open it here, and Aelar and Silas insist the crate stays shut until Lyra gives her word by magic alone.

Lyra's fee is to be paid in Kordavos once the job is done. If she asks after it, Silas puts her off until then.

If Silas still has the case, he pays only on Lyra's word. Until she gives her verdict or someone steals the case, it stays in his hands and the elves stay aboard. He pays without it in two cases. One is when his last count runs out. The other is if she runs. Once she is clean away into the trees, a witness is loose and he will not wait. He gambles on the crate, pays Aelar and casts off. If the case is gone, the elves leave unpaid and he sails all the same. Tell that in The Escape, not here. If another hero is still aboard when she gets away, tell it here in a line or two, until the elves have left, and go to Battle on the Boat. If he reaches for a missing case, go straight to The Disturbance. Once she gives her verdict, true or false, the scene ends on her word. For the rest of the round Silas, Reinhard and Aelar only take it in: no one pays, argues, draws or leaves. What they do about it is told in the next scene, so do not tell it here.

Aelar's sentry, the spearman, keeps watch on deck from the stern. He is the one who may spot a watcher on the bank or at the rail, and if he does he turns his spear on him and calls a warning in Elvish. A watcher who creeps closer or comes aboard unseen stays unseen until he acts in the open or someone passes a check to spot him. A noise the sentries hear and turn toward is a disturbance, as much as a watcher seen.

**The mooring line.** One line at the bow holds the tug. Cutting it helps nobody ashore: the current takes the tug off downriver with the crate, the scholar and both men. Anyone can see that, so say so before a hero does it. If it is cut all the same, set `cargo.lineCut` to true as it parts, and never before.

**On the bank.** If Poppen or Thalbern searches the bank or woods or traces a noise, finding the other in hiding takes a Perception check, DC 15, or a search against his Stealth total once he has hidden. Within 10 feet of each other in clear sight the game has them notice each other, with no check. Failure reveals nothing new. On success use a private action for the observer alone, with no target. Show only what he can see or hear from there, a patchwork waistcoat, a longbow or a footfall. No name, motive or answering glance. Anyone in earshot hears a shout. Anyone in sight sees a watcher shoot or step into the open. Keep earlier sightings, introductions and bargains. A signal seen only by the two stays private. Leave the answer to its recipient.

If Thalbern spots the small figure near the gangway, show him where the spearman is looking. He could warn the stranger, shadow him to see what he takes, or challenge him from cover. If Poppen spots the bowman, show him whether the bow is drawn. Is this a guard he must slip past or someone who might draw the spear away for him?

A watcher can show a hand just above the leaves to catch the other's eye. They must close the distance to whisper. Poppen might offer to find out what is in the crate if the bowman draws the guard away from the man with the scrollcase. Thalbern might insist the crate stays untouched. A lie is only what one claims. Private contact alone is no disturbance.

Aelar and his guard are here only to trade the crate. A quarrel inside Silas's crew is none of theirs: they step back with hands near their weapons, wait to be paid, and strike only if struck. Once Silas hands over the payment they leave the boat, go up the bank trail into the woods and do not come back. They take no side in anything that happens after.

Silas and Reinhard serve the Blackthorn family of Kordavos, who are buying the relic in secret. Aelar and his guard are of the Circle, a faction of the elven settlement of Faelendar. The scrollcase is the payment. If a hero later steals the scrollcase and breaks its black wax seal, inside lies a heavy iron signet stamp bearing two clasped hands (Detect Magic finds a faint old enchantment; nothing here names Drakovan, the six-seal ritual, or why the Circle wants it).

**Speak with Animals.** If a hero casts *Speak with Animals* and questions the marsh frogs, bank rats, or a roosting river heron by the pier, the creatures report that *"quiet long-ears"* slid the heavy humming box aboard from a mossy upriver landing before moonset — and, only if another watcher still hides there, hint at *"another two-legs"* breathing in the brush. Locating him still takes the check.

**Approaches (Talk / Sneak / Fight):** **Talk:** Step forward to hail the pier crew or negotiate openly (Persuasion or Deception DC 14), triggering `the-disturbance` without immediate bloodshed. **Sneak:** Remain concealed in the treeline or bank thicket (Stealth DC 14) to observe the trade intact. **Fight:** Launching an ambush from cover immediately shatters the deal and pulls Silas and Reinhard into combat.

## Transitions

- To [[encounter:the-transaction]] when Lyra confirms the magic by words or a silent nod to Silas, or when his last count runs out without a verdict and he says he will pay all the same, and Silas still has the payment.
- To [[encounter:the-fake]] when Lyra says the shipment is fake or has no magical properties, whether or not it is true. Take this at once: Silas weighs her word in The Fake, not here.
- To [[encounter:the-disturbance]] when Silas discovers the missing scrollcase, Poppen or Thalbern causes a distraction, any NPC aboard notices either of them, or a sentry hears a noise from the bank and turns toward it, or Lyra attacks Silas, Reinhard or the elves
- To [[encounter:the-escape]] when Lyra slips off the boat before giving a verdict and gets away into the dark woods, and no other hero is aboard, or a round after the tug is cut loose with no hero aboard.
- To [[encounter:battle-on-the-boat]] when Lyra gets away into the dark woods before giving a verdict and another hero is still aboard, or a round after the tug is cut loose with any hero aboard.
