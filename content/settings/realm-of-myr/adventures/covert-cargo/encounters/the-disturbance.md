---
moduleOrder: 5
sceneTitle: "Quiet Pier at Dawn"
sectionTitle: "Section One"
objective: "Deal with the disturbance at the pier while the trade hangs in the balance."
id: "the-disturbance"
type: "encounter"
title: "The Disturbance"
settingId: "realm-of-myr"
adventureId: "covert-cargo"
location: "forest-pier"
landmark: "valkarr-woods/forest-pier"
lighting: "dim"
roundBudget: 3
settableFlags: ["cargo.lineCut"]
transitionRules:
  # A fight here makes Silas pay in a hurry. Where the case was stolen first, cargo.caseStolen outranks this flag.
  - to: "battle-on-the-boat"
    takenWhen:
      any:
        - attacked: "anyone"
        # He means to pay, and reaches for a case that is gone.
        - all:
            - flag: "cargo.caseStolen"
            - any:
                - judged: "caseMissed"
                - judged: { id: "lyraVerdict", equals: "magic" }
                - judged: "paysAnyway"
        # She is away, and the men are left with another hero aboard.
        - all:
            - aboard: "heroes"
            - judged: "lyraFled"
        # The tug was cut loose, and the round in which to step across is over.
        - all:
            - flag: "cargo.lineCut"
            - roundOver: true
            - aboard: "heroes"
    sets:
      setFlags:
        cargo.paid: true
        cargo.earlyAmbush: true
  - to: "the-transaction"
    requires:
      all:
        - notFlag: "cargo.caseStolen"
        - notFlag: "cargo.lineCut"
    takenWhen:
      any:
        - judged: { id: "lyraVerdict", equals: "magic" }
        - judged: "paysAnyway"
  - to: "the-fake"
    requires:
      notFlag: "cargo.lineCut"
    takenWhen:
      judged: { id: "lyraVerdict", equals: "fake" }
  - to: "the-escape"
    takenWhen:
      all:
        - not: { aboard: "heroes" }
        - any:
            - judged: "lyraFled"
            - all:
                - flag: "cargo.lineCut"
                - roundOver: true
    sets:
      setFlags:
        cargo.paid: true
judge:
  questions:
    - id: "lyraVerdict"
      ask: "What verdict on the crate has Lyra given, for Silas or Reinhard to hear or see? What she senses, a question, a promise to answer, a whisper they miss and a nod to anyone but Silas are no verdict. Her nod to Silas is enough by itself, and so is a word that it is real."
      from: "Silas only pays on Lyra's confirmation"
      choices:
        magic: "She said the crate holds magic or is genuine, or she nodded to Silas, which is the signal they agreed on."
        fake: "She said it is fake or holds no magic, whether or not that is true."
    - id: "paysAnyway"
      ask: "Has Lyra given no verdict after a direct ultimatum, and has Silas then said he will pay, or take the crate, all the same?"
      byWord: true
      from: "If he gives her a direct ultimatum and she still gives no verdict, he gambles on the crate and says he will pay."
    - id: "caseMissed"
      ask: "Has Silas found out that his scrollcase is gone? Feeling for it and not finding it is enough, though he names nothing."
      from: "If the case is missing, Silas turns on Lyra and the elves withdraw unpaid."
    - id: "lyraFled"
      ask: "Has Lyra left the boat and the pier by her own doing and got away into the trees? Running for them is not there yet."
      from: "when the characters flee off the boat and pier."
  sets:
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
    # Cut loose, the tug is adrift from the start of the fight.
    - when:
        flag: "cargo.lineCut"
      setFlags:
        cargo.adrift: true
variants:
  - when:
      flag: "cargo.lineCut"
    intro: "A sudden disturbance throws the clandestine meeting off course."
    gmNotes: "**The line is cut.** The tug is swinging off the pier with the crate, and the gangway reaches it for this one round more. Show that plainly to everyone aboard and ashore. Silas and Reinhard do not go ashore after whoever did it, and the trade goes on. If the spearman is ashore, he runs back aboard. Silas takes the tiller, gambles on the crate, pays Aelar if he still has the case, and tells him he will be put ashore downriver. Do not turn the men on Lyra yet, and do not tell the tug leaving: the game does, as the round ends."
  - when:
      flag: "cargo.caseStolen"
    gmNotes: "The payment is missing. Silas cannot pay, even on a nod or at the deadline. He discovers the loss when he reaches for the case. Aelar refuses credit and withdraws with his guard when the men turn on Lyra. The thief keeps the case. Never repeat the theft or handover."
npcs:
  - id: "npcs-1749243869357"
    behavior: "Will take the lead in investigating the cause of the disturbance. If he finds Poppen or Thalbern, he will aggressively tell him to go away. If anyone shoots into the cabin or attacks while Aelar is still aboard, he turns immediately on the attacker on the bank with his spear to cover Aelar's exit for a round before withdrawing with Aelar."
    side: "none"
    initialInitiative: 0
  - id: "npcs-1749163978757"
    behavior: "Reinhard will keep his eye on the shipment and Lyra."
    neverYields: true
    side: "none"
    initialInitiative: 0
  - id: "npcs-1749181492795"
    behavior: "Silas will look outside for any threats but will not engage. If a fight breaks out and Aelar demands the scrollcase, he hands it over at once to be rid of him."
    neverYields: true
    side: "none"
    initialInitiative: 0
  - id: "npcs-1749184389465"
    behavior: "Stays calm beside the crate while ordering his spearman to check the bank. Waits to receive the sealed scrollcase from Silas and draws his blade only if attacked. If a fight breaks out before he is paid, he demands the scrollcase from Silas at once and leaves with it."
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
  - id: "reinhard-coin"
    sharedFrom: "the-shipment"
    npcId: "npcs-1749163978757"
    name: "Reinhard's Belt Pouch"
    kind: "copper"
    copper: 800
    dc: 12
    severity: "petty"
image: "https://d1dkwd3w4hheqw.cloudfront.net/images/settings/realm-of-myr/covert-cargo/encounters/the-disturbance/e304a481-79a3-4c8d-a8da-ba9044991495.png?t=1749676178186"
tagOptions:
  - id: "halfling-shadow-slip"
    label: "Dart Under the Pier Planks"
    requires:
      species: ["halfling"]
    prompt: "Drop low beneath the damp pier joists where taller smugglers cannot easily follow"
    note: "A Halfling fits effortlessly under the low river-pier pilings, gaining Advantage on Stealth checks to reposition or slip past Silas and Reinhard unseen."
traversal:
  - id: pier-undercrawl
    label: "Beneath the Pier Planks"
    kind: crawlspace
    from: reeds
    to: pierEnd
    maxSize: Small
    methods: [crawl, squeeze]
    cost:
      kind: crawl
    state: open
    cover: three-quarters
    animation: crawl
    note: "Low pilings beneath the pier joists; a Small creature fits through easily while a Medium creature must squeeze."
---

## Intro

A sudden disturbance throws the clandestine meeting off course.

{actor: Elven Fighter, pace: hurry} The elven spearman comes down the gangway and along the bank, his spear leveled at the brush.

## GM Notes

Aelar will order his guard to investigate. Everyone else will stay with the shipment. The guard searches where the disturbance came from on his own turn; do not resolve his search inside a hero's Hide roll outcome before he acts. He finds only the watcher who caused it, unless the other gives himself away too.

The guard means to drive a found watcher off, not to kill him. He threatens with his spear and strikes only if the watcher attacks or rushes the boat. One who goes back into the trees is let go. One who surrenders, or stops to tend someone hurt, is made to leave once he is done.

Silas and Reinhard stay at the pier and wait on the trade. They do not cast off or cut the line in this scene. If the case is missing, Silas turns on Lyra and the elves withdraw unpaid. Go to Battle on the Boat. When the elven guard searches and finds no one because a watcher hid successfully, the guard returns wary to the stern rail and Silas snaps sharply at Lyra for her verdict rather than paying unverified. Silas only pays on Lyra's confirmation, with one exception. If he gives her a direct ultimatum and she still gives no verdict, he gambles on the crate and says he will pay. The payment is the sealed scrollcase, not coin. Once he means to pay, the scene ends there: the handover and the elves' departure play out in The Transaction, so do not tell them here. If the spearman is facing a watcher, leave him facing him: Aelar does not call him off here, and he does not back away yet.

**If Lyra runs.** Once she is clean away into the trees, a witness is loose and Silas will not wait. He gambles on the crate, pays Aelar and casts off. If the case is gone, the elves leave unpaid and he sails all the same. Tell that in The Escape, not here. If another hero is still aboard when she gets away, tell it here in a line or two, until the elves have left, and go to Battle on the Boat.

If Lyra casts Detect Magic on the crate here, she automatically senses an ancient, potent enchantment on an object inside — visible to Lyra alone, with no glow shown to anyone else. On an Intelligence (Arcana) check to study the aura (total 18 or higher), she determines its purpose is bound to binding promises, loyalty, and solemn vows. No total names the relic. If she has already sensed the magic and tells Reinhard or Silas she confirms it is genuine, treat that as her verbal verdict with no second check needed.

Once anyone attacks in earnest, or a hero is struck, it is a fight: move on to Battle on the Boat.

**Attacked before he is paid.** If a fight breaks out while Silas still has the scrollcase, Aelar will not leave without it. He holds out his hand and demands it on the spot. Silas shoves it at him to be rid of him, since all he wants now is to get the boat away. While Aelar takes the scrollcase, his spearman does not simply vanish: he turns immediately on the hero who attacked from the bank or pier, closing and striking with his spear to cover Aelar's exit for a round before withdrawing with Aelar once the scrollcase is in hand. Tell the handover and the spearman's covering strike before moving on to Battle on the Boat. If Aelar is down, his spearman takes the scrollcase and retreats. Once Aelar has it and leaves, the elves do not stay to help Silas. If the case was already stolen, nothing changes hands: Aelar curses Silas for a cheat and goes unpaid.

**The mooring line.** One line at the bow holds the tug. Cutting it helps nobody ashore: the current takes the tug off downriver with the crate, the scholar and both men. Anyone can see that, so say so before a hero does it. If it is cut all the same, set `cargo.lineCut` to true as it parts, and never before.

**On the bank.** If Poppen or Thalbern searches the bank or woods or traces a noise, finding the other in hiding takes a Perception check, DC 15, or a search against his Stealth total once he has hidden. Within 10 feet of each other in clear sight the game has them notice each other, with no check. Failure reveals nothing new. On success use a private action for the observer alone, with no target. Show only what he can see or hear from there, a patchwork waistcoat, a longbow or a footfall. No name, motive or answering glance. Anyone in earshot hears a shout. Anyone in sight sees a watcher shoot or step into the open. Keep earlier sightings, introductions and bargains. A signal seen only by the two stays private. Leave the answer to its recipient.

If one watcher draws the spear away for the other, show where the guard goes and which approach he leaves unwatched. The other can use that opening, warn his decoy or leave him to face the guard. Never move either hero for them or award a theft for free.

Aelar and his guard are here only to trade the crate. A quarrel inside Silas's crew is none of theirs: they step back with hands near their weapons, wait to be paid, and strike only if struck. Once Silas hands over the payment they leave the boat, go up the bank trail into the woods and do not come back. They take no side in anything that happens after.

**Speak with Animals.** If a hero casts *Speak with Animals* during the commotion, the darting bank rats and startled marsh birds chatter that *"the spear-elf is hunting"*, point out where the guard is actually searching and hint at *"another quiet two-legs"* only if someone still hides nearby. They give no exact hiding place. If Silas still has the case, they add that *"the lean shadow-man keeps the black tube tight in his coat."*

**Approaches (Talk / Sneak / Fight):** **Talk:** Bluff Silas and Aelar as a dock inspector, rival buyer, or lost traveler (Deception or Persuasion DC 14) to stall the deal without drawing blades. **Sneak:** Stay hidden in the treeline or slip under the pier pilings (Stealth DC 14) while the standoff unfolds. **Fight:** Drawing steel or loosing an arrow turns Silas and Reinhard hostile immediately, pushing straight toward `battle-on-the-boat`.

## Transitions

- To [[encounter:the-transaction]] when Lyra confirms the shipment's magic, in words or with a nod to Silas, or when Lyra gives no verdict after an ultimatum and Silas says he will pay all the same.
- To [[encounter:the-fake]] when Lyra says the shipment has no magical properties.
- To [[encounter:the-escape]] a round after the tug is cut loose with no hero aboard, or when the characters flee off the boat and pier.
- To [[encounter:battle-on-the-boat]] when anyone attacks, Silas discovers the stolen payment and turns on Lyra as the elves withdraw unpaid, Lyra gets away into the trees with another hero still aboard, or a round after the tug is cut loose with any hero aboard.
