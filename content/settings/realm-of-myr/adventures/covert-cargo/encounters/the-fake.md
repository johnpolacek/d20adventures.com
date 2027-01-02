---
moduleOrder: 3
sceneTitle: "Quiet Pier at Dawn"
sectionTitle: "Section One"
objective: "Ride out the standoff between Silas and Aelar over what the crate is worth."
id: "the-fake"
type: "encounter"
title: "The Fake"
settingId: "realm-of-myr"
adventureId: "covert-cargo"
location: "forest-pier"
landmark: "valkarr-woods/forest-pier"
lighting: "dim"
settableFlags: ["cargo.paid", "cargo.lineCut"]
transitionRules:
  - to: "battle-on-the-boat"
    takenWhen:
      any:
        - attacked: "anyone"
        # He means to pay, and reaches for a case that is gone.
        - all:
            - flag: "cargo.caseStolen"
            - any:
                - judged: "caseMissed"
                - judged: { id: "silasDecides", equals: "pay" }
        # The deal is off, and nothing but her charm would spare the one who saw it.
        - all:
            - judged: { id: "silasDecides", equals: "refuse" }
            # Ashore and in sight she is a witness all the same.
            - any:
                - aboard: "1749159962941"
                - not:
                    any:
                      - has: { id: "1749159962941", condition: "invisible" }
                      - judged: "lyraFled"
                      - flag: "cargo.lineCut"
            - not: { has: { id: "npcs-1749181492795", condition: "charmed" } }
        # Charmed, Silas lets her go. Told to and still aboard a round later, she has Reinhard to deal with.
        - all:
            - judged: { id: "silasDecides", equals: "refuse" }
            - has: { id: "npcs-1749181492795", condition: "charmed" }
            - aboard: "heroes"
            - any:
                - not: { aboard: "1749159962941" }
                - all:
                    - flag: "cargo.lyraWarned"
                    - roundOver: true
                    - not: { has: { id: "npcs-1749163978757", condition: "charmed" } }
        # She is away, and the men are left with another hero aboard.
        - all:
            - aboard: "heroes"
            - judged: "lyraFled"
        # The tug was cut loose, and the round in which to step across is over.
        - all:
            - flag: "cargo.lineCut"
            - roundOver: true
            - aboard: "heroes"
  - to: "the-escape"
    takenWhen:
      all:
        - not: { aboard: "heroes" }
        - any:
            - judged: "lyraFled"
            # The deal is off, and with no hero aboard to contest it the tug casts off.
            - judged: { id: "silasDecides", equals: "refuse" }
            - all:
                - flag: "cargo.lineCut"
                - roundOver: true
  - to: "the-transaction"
    requires:
      all:
        - notFlag: "cargo.caseStolen"
        - notFlag: "cargo.lineCut"
    takenWhen:
      judged: { id: "silasDecides", equals: "pay" }
judge:
  questions:
    - id: "silasDecides"
      ask: "What has Silas settled on about paying Aelar with the scrollcase? His word settles it, before the case changes hands. Weighing it, making threats, or asking Lyra to say it again settles nothing."
      from: "Once Silas says he will pay, end the scene on his word"
      canChange: true
      byWord: true
      choices:
        pay: "He said he will hand over the scrollcase, or that Aelar will have what was agreed."
        refuse: "He said he will not pay or that the deal is off, and not only until the crate is opened or Lyra answers him. Telling Aelar to get off the boat is that."
    - id: "caseMissed"
      ask: "Has Silas found out that his scrollcase is gone? Feeling for it and not finding it is enough, though he names nothing."
      from: "Silas discovers the stolen payment"
    - id: "lyraFled"
      ask: "Has Lyra left the boat and the pier by her own doing and got away into the trees? Running for them is not there yet."
      from: "when Lyra slips off the boat and flees into the dark woods"
    # Asked only while Silas is charmed.
    - id: "lyraWarned"
      ask: "Has Silas told Lyra to go ashore or get off the boat? Telling her she will come to no harm is not that."
      from: "he tells her in the same breath to go ashore, and that Reinhard will not wait"
  sets:
    # Cut loose, the tug is adrift from the start of the fight.
    - when:
        flag: "cargo.lineCut"
      setFlags:
        cargo.adrift: true
    # Attacked before he is paid, or with the tug cut loose, Aelar demands the case and Silas shoves it at him.
    - when:
        all:
          - any:
              - attacked: "anyone"
              - flag: "cargo.lineCut"
          - notFlag: "cargo.caseStolen"
          - not:
              judged: { id: "silasDecides", equals: "refuse" }
      setFlags:
        cargo.paid: true
    # The fight opens without her (battle-on-the-boat).
    - when:
        judged: "lyraFled"
      setFlags:
        cargo.lyraAway: true
    # Where the fight would find her, kept as each round ends.
    - when:
        not: { aboard: "1749159962941" }
      setFlags:
        cargo.lyraAshore: true
    - when:
        aboard: "1749159962941"
      setFlags:
        cargo.lyraAshore: false
    # Her one warning, which gives her the next round to go.
    - when:
        all:
          - judged: { id: "silasDecides", equals: "refuse" }
          - has: { id: "npcs-1749181492795", condition: "charmed" }
          - aboard: "1749159962941"
          - judged: "lyraWarned"
      setFlags:
        cargo.lyraWarned: true
    # Whether the fight would find Silas on her side.
    - when: { has: { id: "npcs-1749181492795", condition: "charmed" } }
      setFlags:
        cargo.silasCharmed: true
    - when:
        all:
          - flag: "cargo.silasCharmed"
          - not: { has: { id: "npcs-1749181492795", condition: "charmed" } }
      setFlags:
        cargo.silasCharmed: false
variants:
  - when:
      flag: "cargo.lineCut"
    gmNotes: "**The line is cut.** The tug is swinging off the pier with the crate, and the gangway reaches it for this one round more. Show that plainly to everyone aboard and ashore. Silas and Reinhard do not go ashore after whoever did it. It ends the argument. Unless Silas has already refused or the case is gone, he shoves it at Aelar and takes the tiller, and the elves will be put ashore downriver. Do not turn the men on Lyra yet, and do not tell the tug leaving: the game does, as the round ends."
  - when:
      flag: "cargo.caseStolen"
    gmNotes: "The payment is missing. Silas cannot pay, even on a nod or at the deadline. He discovers the loss when he reaches for the case. Aelar refuses credit and withdraws with his guard when the men turn on Lyra. The thief keeps the case. Never repeat the theft or handover."
npcs:
  - id: "npcs-1749163978757"
    behavior: "Reinhard will follow Silas’s lead and orders. If Silas is charmed and goes easy on Lyra, he sees it, says so and watches her, but does not touch her here."
    neverYields: true
    side: "none"
    initialInitiative: 0
  - id: "npcs-1749181492795"
    behavior: "Silas weighs whether Lyra or Aelar is lying. He avoids attacking the elves under crossbow point, preferring to keep the scrollcase if convinced the crate is worthless. If Lyra persuades him it is a fake or charms him, he pockets the scrollcase unpaid and lets Aelar back off empty-handed; if he sees through a bluff or decides Blackthorn wants the crate regardless, he pays only if he still has the case. If a fight breaks out while Aelar is still aboard and unpaid, he gives up the argument and hands the case over at once to be rid of him."
    neverYields: true
    side: "none"
    initialInitiative: 0
  - id: "npcs-1749184389465"
    behavior: "Aelar will vigorously defend his honor. He does not wish for a fight but will defend himself if necessary. If a fight breaks out before he is paid, he demands the scrollcase at once and leaves with it."
    side: "none"
    initialInitiative: 0
pockets:
  - id: "silas-scrollcase"
    sharedFrom: "the-shipment"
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
    sharedFrom: "the-shipment"
    npcId: "npcs-1749181492795"
    name: "Silas's Coin Purse"
    kind: "copper"
    copper: 1500
    dc: 13
    severity: "petty"
image: "https://d1dkwd3w4hheqw.cloudfront.net/images/settings/realm-of-myr/covert-cargo/encounters/the-fake/7b96ca3c-db72-4559-8f8d-59dacbba3185.png?t=1749300003015"
---

## Intro

{place: saloon} A cold silence falls over the cabin.

{actor: Silas, target: Aelar Moonglimmer, ready: bow} Silas blocks the door, a hand crossbow aimed at Aelar.

{speaker: Silas, to: Aelar Moonglimmer, delivery: silken threat} There seems to have been a misunderstanding. My employers do not appreciate being sold worthless trinkets.

{actor: Reinhard, target: Aelar Moonglimmer} Reinhard growls, a hand on his mace.

{speaker: Reinhard, to: Aelar Moonglimmer, delivery: snarling} You have nerve, elf.

{actor: Aelar Moonglimmer, target: Silas} Aelar bristles.

{speaker: Aelar Moonglimmer, to: Silas, delivery: spitting} Worthless?

{actor: Aelar Moonglimmer, target: 1749159962941} He glances at Lyra.

{speaker: Aelar Moonglimmer, to: Silas} Your arcanist is either a fool, or you mean to double-cross us!

## GM Notes

Unless charmed, Silas tests whether Lyra is lying (opposing her Deception or Persuasion, DC 14). Reinhard follows Silas's lead.

**Honoring Lyra's bluff or charm.** Inside the sealed crate is the real relic, about 500 pounds of it. An Arcane Lock holds the crate shut, and nobody here can open it or sees what it holds. The payment is the sealed scrollcase, not coin.
- **If Lyra succeeds on Deception or Persuasion (DC 14) to convince Silas the crate is worthless, or casts *Charm Person* on Silas:** Silas pockets the scrollcase unpaid (`cargo.paid` stays unset) and refuses to pay unless Aelar opens the crate. Aelar says that he was not told how to open it, denounces Silas as a cheat, and backs off the gangway into the woods **empty-handed** with his spearman (two elves cannot haul a 500-pound crate up a wooded bank under weapons).
  - If Silas is **not** charmed and Lyra stays aboard, even a sour deal leaves her a witness to Blackthorn dealings at a secret pier: Silas thanks her coldly for saving his employers' seal, signals Reinhard to shut the cabin door, and moves to silence her. If she is only out on the pier, they go after her there (`battle-on-the-boat`, with Aelar gone unpaid and Silas still carrying the scrollcase).
  - If Silas **is** charmed by Lyra (friendly, not a servant) — or if Lyra bolts off the boat during the standoff — a charmed Silas spares her and lets her step ashore unharmed while Reinhard insists on hauling the suspect crate back to Warehouse 14 for Lady Astrid to inspect herself. Once no hero contests the tug, they cast off downriver with both the crate and the scrollcase (`the-escape`). If Poppen or Thalbern leaps aboard or attacks while they cast off, go to `battle-on-the-boat` instead (where a charmed Silas still will not harm Lyra).
  - If a charmed Silas refuses to pay with Lyra still aboard, he tells her in the same breath to go ashore, and that Reinhard will not wait. If he has refused and has not told her yet, he tells her now. This is her one warning, so make it plain to her player. Reinhard does not touch her while it stands. If she is still aboard at the end of the next round, Reinhard goes for her alone, in `battle-on-the-boat`. Do not start that here: the game opens it.
- **If Lyra fails her Deception or Persuasion check, or walks back her claim:** Silas calls her bluff (or decides House Blackthorn wants the crate regardless) and agrees to hand over the scrollcase if he still holds it. Once Silas says he will pay, end the scene on his word: the handover and the elves' departure play out in `the-transaction`, so do not narrate them here.

**If Lyra gets away with another hero still aboard.** The elves back off the gangway into the woods unpaid. Tell that in a line or two and go to Battle on the Boat.

**Attacked before he is paid.** If a fight breaks out while Silas still has the scrollcase, Aelar will not leave without it. He holds out his hand and demands it on the spot. Silas shoves it at him to be rid of him, since all he wants now is to get the boat away. Tell this in a line or two as the scene closes, unless it has already been told, and have the elves leave with it. If Aelar is down, his spearman takes it. The elves do not stay to fight, chase an attacker or help Silas. Set `cargo.paid` to true in `flagChanges` in the same reply that ends the scene. Never set it for a promise to pay, or when the elves have already gone without the case. If the case was already stolen, nothing changes hands: Aelar curses Silas for a cheat and goes unpaid.

**The mooring line.** One line at the bow holds the tug. Cutting it helps nobody ashore: the current takes the tug off downriver with the crate, the scholar and both men. Anyone can see that, so say so before a hero does it. If it is cut all the same, set `cargo.lineCut` to true as it parts, and never before.

**On the bank.** If Poppen or Thalbern searches the bank or woods or traces a noise, finding the other in hiding takes a Perception check, DC 15, or a search against his Stealth total once he has hidden. Within 10 feet of each other in clear sight the game has them notice each other, with no check. Failure reveals nothing new. On success use a private action for the observer alone, with no target. Show only what he can see or hear from there, a patchwork waistcoat, a longbow or a footfall. No name, motive or answering glance. Anyone in earshot hears a shout. Anyone in sight sees a watcher shoot or step into the open. Keep earlier sightings, introductions and bargains. A signal seen only by the two stays private. Leave the answer to its recipient.

While the crossbow holds everyone's eye, a watcher who spotted the other has a moment to signal him. If they can speak unheard, one can offer a distraction for a share of the payment or demand the crate be left alone. Keep the exchange private. A nod about the case commits neither of them to helping the scholar.

Aelar and his guard are here only to trade the crate. Once Silas hands over the payment they leave the boat, go up the bank trail into the woods and do not come back. They take no side in anything that happens after.

**Approaches (Talk / Sneak / Fight):** **Talk:** Play Silas and Aelar against each other over the counterfeit claim (Deception or Persuasion DC 14) to fracture their bargain without violence. **Sneak:** Use the heated argument as cover to slip aboard or vanish into the woods (Stealth DC 13). **Fight:** Attacking during the standoff immediately triggers steel on deck (`battle-on-the-boat`), though Aelar demands his payment and breaks away into the trees rather than die for Silas's cargo.

## Transitions

- To [[encounter:battle-on-the-boat]] when anyone attacks, Silas discovers the stolen payment, OR Lyra convinces an uncharmed Silas the crate is fake so Aelar leaves unpaid and Silas turns on Lyra to leave no witness (still carrying the scrollcase), OR a charmed Silas has refused to pay and told Lyra to go ashore and she is still aboard a round later, OR a charmed Silas has let her go ashore with another hero still aboard, OR Lyra gets away into the dark woods with another hero still aboard, OR a round after the tug is cut loose with any hero aboard.
- To [[encounter:the-escape]] when Lyra slips off the boat and flees into the dark woods, OR a charmed Silas lets her walk ashore after the broken deal and the tug casts off uncontested, OR a round after the tug is cut loose with no hero aboard.
- To [[encounter:the-transaction]] when Lyra fails to convince Silas (or walks back her claim) and Silas decides to pay Aelar with the scrollcase.
