---
moduleOrder: 4
sceneTitle: "Quiet Pier at Dawn"
sectionTitle: "Section One"
objective: "Fight off Silas and Reinhard, who want no witnesses."
id: "battle-on-the-boat"
type: "encounter"
title: "Battle on the Boat"
settingId: "realm-of-myr"
adventureId: "covert-cargo"
location: "forest-pier"
landmark: "valkarr-woods/forest-pier"
mode: "combat"
lighting: "dim"
roundBudget: 4
waterRecovery: true
shoveOver: "over the low rail and into the river"
settableFlags: ["cargo.lyraWet", "cargo.adrift"]
drift:
  flag: "cargo.adrift"
  feet: 10
  out: [6, 4, 3]
transitionRules:
  - to: "the-crate"
    takenWhen:
      # Dead, fled or driven off the boat. One who is off it can climb back until it drifts away with a hero aboard.
      all:
        - any:
            - out: "npcs-1749163978757"
            - all:
                - flag: "cargo.adrift"
                - aboard: "heroes"
                - not: { aboard: "npcs-1749163978757" }
        - any:
            - out: "npcs-1749181492795"
            - all:
                - flag: "cargo.adrift"
                - aboard: "heroes"
                - not: { aboard: "npcs-1749181492795" }
        # Cut loose, the tug comes back only if a hero brings it back.
        - any:
            - notFlag: "cargo.adrift"
            - judged: "tugHeld"
  - to: "overboard"
    takenWhen:
      all:
        # Loose on the river with neither man aboard, the tug is the heroes' to save, until their last chance is gone.
        - not:
            all:
              - flag: "cargo.adrift"
              - any: [{ out: "npcs-1749163978757" }, { not: { aboard: "npcs-1749163978757" } }]
              - any: [{ out: "npcs-1749181492795" }, { not: { aboard: "npcs-1749181492795" } }]
              - any:
                  - notFlag: "cargo.tugLast"
                  - not: { roundOver: true }
                  - aboard: "heroes"
        # A man the tug has left ashore, or who is held or fought there, is dealt with first.
        - not:
            all:
              - ashore: "npcs-1749163978757"
              - not: { out: "npcs-1749163978757" }
              - any:
                  - flag: "cargo.adrift"
                  - pinned: "npcs-1749163978757"
                  - attacked: "npcs-1749163978757"
        - any:
            - not: { aboard: "heroes" }
            # One who hides aboard, and has not been found by the one search of the boat, rides on as the others are left ashore.
            - all:
                - hiddenAboard: "heroes"
                - not: { aboard: "1749159962941" }
                - any:
                    - flag: "cargo.searched"
                    - searched: ["npcs-1749181492795", "npcs-1749163978757"]
        - any:
            - flag: "cargo.lyraWet"
            - inWater: "1749159962941"
            # The game moves one who is shoved. One who is down is heaved over in the telling alone.
            - all:
                - out: "1749159962941"
                - judged: "lyraHeaved"
  - to: "the-escape"
    takenWhen:
      all:
        # Loose on the river with neither man aboard, the tug is the heroes' to save, until their last chance is gone.
        - not:
            all:
              - flag: "cargo.adrift"
              - any: [{ out: "npcs-1749163978757" }, { not: { aboard: "npcs-1749163978757" } }]
              - any: [{ out: "npcs-1749181492795" }, { not: { aboard: "npcs-1749181492795" } }]
              - any:
                  - notFlag: "cargo.tugLast"
                  - not: { roundOver: true }
                  - aboard: "heroes"
        # A man the tug has left ashore, or who is held or fought there, is dealt with first.
        - not:
            all:
              - ashore: "npcs-1749163978757"
              - not: { out: "npcs-1749163978757" }
              - any:
                  - flag: "cargo.adrift"
                  - pinned: "npcs-1749163978757"
                  - attacked: "npcs-1749163978757"
        - any:
            - all:
                - not: { aboard: "heroes" }
                - any:
                    - flag: "cargo.lyraAway"
                    # The tug has gone without her.
                    - all:
                        - flag: "cargo.adrift"
                        - not: { aboard: "1749159962941" }
                    - all:
                        - notFlag: "cargo.lyraAshore"
                        - judged: "lyraClear"
                    # Ashore from the start, their turning back for the boat is not that yet.
                    - all:
                        - flag: "cargo.lyraAshore"
                        - judged: "lyraFled"
            # The same stowaway, with Lyra dry on the bank or hidden aboard too.
            - all:
                - hiddenAboard: "heroes"
                - ashore: "heroes"
                - any:
                    - not: { aboard: "1749159962941" }
                    - has: { id: "1749159962941", condition: "invisible" }
                - any:
                    - flag: "cargo.searched"
                    - searched: ["npcs-1749181492795", "npcs-1749163978757"]
  # Every hero able to act is hidden aboard, or nobody stopped the loose tug, so the story rides to the quay.
  - to: "down-the-mordava"
    takenWhen:
      any:
        - all:
            - adriftFor: 4
            - flag: "cargo.searched"
            - hiddenAboard: "heroes"
            - not: { ashore: "heroes" }
            - any:
                - not: { aboard: "1749159962941" }
                - has: { id: "1749159962941", condition: "invisible" }
            # A man is still at the tiller.
            - any:
                - aboard: "npcs-1749163978757"
                - aboard: "npcs-1749181492795"
        # Nobody brought the loose tug in, and a hero is still on it.
        - all:
            - flag: "cargo.adrift"
            - any: [{ out: "npcs-1749163978757" }, { not: { aboard: "npcs-1749163978757" } }]
            - any: [{ out: "npcs-1749181492795" }, { not: { aboard: "npcs-1749181492795" } }]
            - flag: "cargo.tugLast"
            - roundOver: true
            - aboard: "heroes"
    sets:
      setFlags:
        cargo.outcome: "escaped"
        oathStone.reachedKordavos: true
        oathStone.custody: "blackthorn-tug"
judge:
  questions:
    - id: "lyraClear"
      ask: "Has Lyra got off the boat by her own doing and lost both Silas and Reinhard? She has lost them only if they have given up on her or can no longer reach her. With either still after her, she has not."
      from: "If Lyra gets off the boat by her own doing and loses them, she has escaped."
    - id: "lyraFled"
      ask: "Has Lyra left the boat and the pier by her own doing and got away into the trees? Running for them is not there yet."
      from: "If Lyra gets off the boat by her own doing and loses them, she has escaped."
    - id: "lyraHeaved"
      ask: "Lyra is down. Has Silas or Reinhard put her over the side, over the rail or out through a window? Lifting her or carrying her toward it is not that yet."
      from: "If Lyra is unconscious or incapacitated, Reinhard or Silas can carry her out and heave her over the rail or through an open window into the river with no saving throw."
    - id: "tugHeld"
      ask: "Has a hero stopped the loose tug or brought it in, to the pier or to the bank? It counts once a hero aboard has poled it toward the shore, or once a line from it is made fast to anything ashore. The deed is enough, before any result of it is told, unless a roll made for it failed. Only talking of it, calling on someone else to do it, or a line that nobody has made fast ashore is not that."
      from: "The tug comes back only if a hero brings it back."
    - id: "foundSlip"
      ask: "Has a hero aboard the tug read the slip tucked under the wax seal of the crate, which names Warehouse 14? Looking the crate over and finding nothing is not that."
      from: "Looking the crate over closely (Investigation or Perception, DC 14) finds a folded slip tucked under its wax seal"
  sets:
    - when:
        all:
          - adriftFor: 4
          - flag: "cargo.searched"
          - hiddenAboard: "heroes"
          - not: { ashore: "heroes" }
          - any:
              - not: { aboard: "1749159962941" }
              - has: { id: "1749159962941", condition: "invisible" }
          # A man is still at the tiller.
          - any:
              - aboard: "npcs-1749163978757"
              - aboard: "npcs-1749181492795"
      setFlags:
        cargo.allAboard: true
    - when:
        all:
          - flag: "cargo.adrift"
          - any: [{ out: "npcs-1749163978757" }, { not: { aboard: "npcs-1749163978757" } }]
          - any: [{ out: "npcs-1749181492795" }, { not: { aboard: "npcs-1749181492795" } }]
          - flag: "cargo.tugLast"
          - roundOver: true
          - aboard: "heroes"
          - not: { judged: "tugHeld" }
      setFlags:
        cargo.driftedIn: true
    # Two warnings, a round apart, and the round after each is the heroes' own.
    - when:
        all:
          - flag: "cargo.tugLoose"
          - flag: "cargo.adrift"
          - any: [{ out: "npcs-1749163978757" }, { not: { aboard: "npcs-1749163978757" } }]
          - any: [{ out: "npcs-1749181492795" }, { not: { aboard: "npcs-1749181492795" } }]
          - not: { judged: "tugHeld" }
      setFlags:
        cargo.tugLast: true
      tells: "The pier is almost lost in the mist. This is the last chance to bring the tug in. After this the river carries it down to Kordavos, and the crate is lost."
    - when:
        all:
          - flag: "cargo.adrift"
          - any: [{ out: "npcs-1749163978757" }, { not: { aboard: "npcs-1749163978757" } }]
          - any: [{ out: "npcs-1749181492795" }, { not: { aboard: "npcs-1749181492795" } }]
          - not: { judged: "tugHeld" }
      setFlags:
        cargo.tugLoose: true
      tells: "Nobody has the tug in hand. It is loose on the current, and the pier is slipping away. Someone must bring it back now, or the river will take it. Long poles and spare rope lie on the deck."
    - when:
        all:
          - searched: ["npcs-1749181492795", "npcs-1749163978757"]
          - hiddenAboard: "heroes"
      setFlags:
        cargo.searched: true
    - when:
        all:
          - flag: "cargo.searched"
          - judged: "foundSlip"
      setFlags:
        cargo.tally: true
    # In the river in an earlier round, and out of it now.
    - when:
        all:
          - flag: "cargo.lyraWet"
          - not: { inWater: "1749159962941" }
      setFlags:
        cargo.lyraOut: true
    - when: { inWater: "1749159962941" }
      setFlags:
        cargo.lyraOut: false
    - when:
        any:
          - inWater: "1749159962941"
          - all:
              - out: "1749159962941"
              - judged: "lyraHeaved"
      setFlags:
        cargo.lyraWet: true
    # Cast on him in the fight, or ended in it.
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
      all:
        - flag: "cargo.paid"
        - notFlag: "cargo.caseStolen"
    gmNotes: "The elves left with the sealed scrollcase, whether paid in the ordinary way or in a hurry as the fight broke out. Silas no longer has it and nobody finds it aboard."
  - when:
      notFlag: "cargo.paid"
    gmNotes: "The trade broke down before payment. The elves withdrew into the woods empty-handed. Unless already stolen (`cargo.caseStolen`), Silas still carries the Blackthorn sealed scrollcase inside his coat (`silas-scrollcase` is pickpocketable here or lootable in `the-crate`)."
  # A hero cut the tug loose before the fight, with her aboard it.
  - when:
      all:
        - flag: "cargo.lineCut"
        - notFlag: "cargo.lyraAshore"
        - notFlag: "cargo.lyraAway"
        - notFlag: "cargo.silasCharmed"
    opening: |
      {sound: rope} The cut line trails in the water. The tug swings off the pier.

      {actor: Reinhard, target: 1749159962941} Reinhard turns, smiling coldly.

      {speaker: Reinhard, to: 1749159962941, delivery: suddenly relaxed} Your service here is done, mage, and we have our orders.

      {actor: Reinhard, target: 1749159962941} He steps closer.

      {actor: Silas, ready: blade, sound: door-close} The cabin door clicks shut. Silas blocks it and draws a poisoned shortsword.

      {speaker: Silas, to: Reinhard, delivery: flat} No loose ends. Then we put the elves ashore.
  # The same, with her left ashore and another hero aboard.
  - when:
      all:
        - flag: "cargo.lineCut"
        - any:
            - flag: "cargo.lyraAshore"
            - flag: "cargo.lyraAway"
    opening: |
      {sound: rope} The cut line trails in the water. The tug swings off the pier, and Lyra is not on it.

      {actor: Silas, ready: blade} Silas draws his blade.

      {speaker: Silas, to: Reinhard, delivery: flat} Leave her. The river has us.

      {actor: Reinhard} Reinhard takes up his mace and makes for the deck.
    gmNotes: "**Lyra is left ashore.** Neither man goes after her. Nothing here about barring the door, seizing her or throwing her over applies unless she comes back aboard. If they know a hero is aboard, Reinhard tries to shove him into the river. If he is still hidden, they do not know. The hero can fight, jump ashore or stay hidden."
  - when:
      flag: "cargo.lineCut"
    gmNotes: "**The line was cut before the fight.** The tug is loose already, so nothing here about Silas going to the mooring line, standing over it or cutting it applies. He holds the cabin door while Reinhard deals with Lyra, and takes the tiller once another hero attacks or is found aboard. If `cargo.adrift` is not set yet, set it true as the first round ends. Show those ashore that this first round is the easiest to leap aboard in. Unless the story has already seen them off, Aelar and his spearman are still on the tug, whatever these notes say of their being gone. They shut themselves in the aft cabin with what they were paid and take no part. Once Lyra is over the side, the men put them ashore on the bank below and go on to Kordavos. If both men are beaten, the elves go over the rail and into the trees as the fight ends."
  # She ran for the trees and got away, and another hero is still aboard.
  - when:
      all:
        - flag: "cargo.lyraAway"
        - notFlag: "cargo.lineCut"
    opening: |
      {actor: Silas, target: 1749159962941, ready: blade} Silas watches the dark trees where Lyra vanished, then draws his blade.

      {speaker: Silas, to: Reinhard, delivery: flat} Let her run. Cast off before she brings company.

      {actor: Reinhard} Reinhard takes up his mace and makes for the deck.
    gmNotes: "**Lyra got away.** She is in the trees, and neither man goes after her. She can still act from there, or come back. Nothing here about barring the door, seizing her or throwing her over applies unless she comes back aboard. Both men only want the tug gone. If they know a hero is aboard, Reinhard tries to shove him into the river while Silas makes for the mooring line. If he is still hidden, they do not know, and Silas goes to the line all the same. The hero can fight, jump ashore or stay hidden."
  # She was off the boat as they turned on her.
  - when:
      all:
        - flag: "cargo.lyraAshore"
        - notFlag: "cargo.lyraAway"
        - notFlag: "cargo.silasCharmed"
        - notFlag: "cargo.lineCut"
    opening: |
      {actor: Reinhard, target: 1749159962941} Reinhard looks ashore at Lyra, smiling coldly.

      {speaker: Reinhard, to: 1749159962941, delivery: suddenly relaxed} Your service here is done, mage, and we have our orders.

      {actor: Silas, ready: blade} Silas draws a poisoned shortsword.

      {speaker: Silas, delivery: flat} No loose ends.
    gmNotes: "**Lyra is ashore.** Reinhard goes after her, to throw her off the pier into the river. Silas keeps the gangway, and cuts the line once she is in the water and Reinhard is back aboard. If Reinhard is held or brought down ashore, Silas leaves him. She can fight, run for the trees or jump. Getting away with the crate matters more to them than she does. Once Poppen or Thalbern attacks, or if one already has, both men give her up: Reinhard goes back aboard, and Silas goes to the mooring line, stands over it a turn, and cuts it on the next. Nothing here about the cabin door or the windows applies unless she comes back aboard."
  # Silas is charmed, and she is still aboard.
  - when:
      all:
        - flag: "cargo.silasCharmed"
        - notFlag: "cargo.lyraAshore"
        - notFlag: "cargo.lyraAway"
    opening: |
      {actor: Reinhard, target: 1749159962941} Reinhard turns on Lyra, smiling coldly.

      {speaker: Reinhard, to: Silas, delivery: flat} You have gone soft on her, Silas. We have our orders.

      {actor: Reinhard, target: 1749159962941} He steps closer.

      {actor: Silas, target: 1749159962941} Silas leaves his blade sheathed, and does not bar the door.

      {speaker: Silas, to: 1749159962941, delivery: low and urgent} Go. I will not lay a hand on you, but I will not stop him.
    gmNotes: "**Silas is charmed.** Reinhard is alone in this, and means to put Lyra over the side. Silas will not touch her, bar the door to her or help him, and he does not fight his partner for her. He goes to the mooring line, stands over it a turn, and cuts it on the next, whoever is still aboard, since he wants the crate away as much as ever. The way out is open to her. To any other hero he is as dangerous as before. Only harm from Lyra or her allies ends the charm early. He then knows what she did to him, and turns on her as well."
  # The same, with her off the boat as he wanted.
  - when:
      all:
        - flag: "cargo.silasCharmed"
        - flag: "cargo.lyraAshore"
        - notFlag: "cargo.lyraAway"
        - notFlag: "cargo.lineCut"
    opening: |
      {actor: Reinhard, target: 1749159962941} Reinhard looks ashore at Lyra, a hand on his mace.

      {speaker: Reinhard, to: Silas, delivery: flat} She has seen everything.

      {speaker: Silas, to: Reinhard, delivery: quiet and controlled} She is off the boat, and that will do. Cast off.
    gmNotes: "**Silas lets Lyra go.** She is ashore, he is charmed by her, and he will not have her chased. Reinhard obeys with a bad grace. Nothing here about barring the door, seizing her or throwing her over applies unless she comes back aboard. Then Reinhard goes for her alone, and Silas stands aside. Both men only want the tug gone. Silas goes to the mooring line, stands over it a turn, and cuts it on the next. If they know another hero is aboard, Reinhard tries to shove him into the river. If he is still hidden, they do not know."
  - when:
      all:
        - flag: "cargo.earlyAmbush"
        - notFlag: "cargo.lyraAway"
        - notFlag: "cargo.lineCut"
    gmNotes: "**Early ambush.** Because a hero attacked before the elves finished leaving, Silas already knows there are hostiles on the bank. Do not have him waste Round 1 barring the cabin door — he goes straight to the bow mooring line at the start of the fight, takes the Dodge action crouched behind the bow rail with his blade poised on the rope, and cuts the line on his next turn."
  # The one search of the drifting boat has found nobody.
  - when:
      flag: "cargo.searched"
    gmNotes: "**The quiet ride.** The boat has been searched, and whoever hides aboard was not found. Silas and Reinhard, whichever of them is still aboard, believe nobody else is. They do not search again or look for a fight. There is low talk at the tiller: the crate goes to Warehouse 14 on Kordavos Quay, those are the Lady's orders, and nobody is to open it. A hidden hero can listen, or reach the crate while they watch the river. Looking the crate over closely (Investigation or Perception, DC 14) finds a folded slip tucked under its wax seal: *'Warehouse 14, Kordavos Quay. Account of T.B. Do not open.'* Going over the side and swimming ashore takes no check. A hero who shows themselves has the men to fight again. Do not tell the tug coming in to Kordavos: the game opens that scene."
npcs:
  - id: "npcs-1749163978757"
    behavior: "Means to be rid of Lyra without leaving a body aboard. Goes straight at her to Shove her into the river, out of the nearest open window or over the rail. Where he cannot get her over from there, he seizes her to haul her to the side, or strikes her down if that is quicker and heaves her over. Turns on another hero only if that hero physically stops him. Leaves her be while she is ashore and Silas is charmed by her. Left ashore once the tug has gone, he is done with Lyra, and fights only to get clear and run for the trees. With no way out he fights to the death."
    neverYields: true
    limits:
      - "Knows of no hero but Lyra until that hero has attacked, called out or come aboard, in this scene or before it. Until then never goes after them, strikes at them, looks for them or speaks of them, though they are listed here."
    initialInitiative: 0
    # Silas makes the one search of the boat. Reinhard makes it if Silas cannot.
    searches:
      when:
        all:
          - out: "npcs-1749181492795"
          - adriftFor: 2
          - hiddenAboard: "heroes"
          - aboard: "npcs-1749163978757"
          - notFlag: "cargo.searched"
      never:
        all:
          - adriftFor: 2
          - hiddenAboard: "heroes"
    # The game plans his turns against her. With Silas out of it he has the tug to see to, and chooses for himself.
    throwsOverboard:
      who: "1749159962941"
      when:
        all:
          - not: { out: "npcs-1749181492795" }
          - any:
              - all:
                  - aboard: "npcs-1749163978757"
                  - aboard: "1749159962941"
              # Off the boat with the tug still tied up: off the pier or the bank. He leaves her be once she is away, once
              # she was ashore before the fight and Silas is charmed, or with another hero at him.
              - all:
                  - ashore: "1749159962941"
                  - notFlag: "cargo.adrift"
                  - notFlag: "cargo.lyraAway"
                  - not: { attacked: "npcs-1749163978757" }
                  - not:
                      all:
                        - flag: "cargo.lyraAshore"
                        - has: { id: "npcs-1749181492795", condition: "charmed" }
  - id: "npcs-1749181492795"
    behavior: "Bars the door while Reinhard deals with Lyra, and cuts the one mooring line once she is in the river. If Poppen or Thalbern attacks or is found aboard (or if the fight began from an early ambush), he leaves the door at once, makes for the mooring line, takes the Dodge action crouched behind the bow rail with his blade poised on the rope, and cuts it on his next turn, whoever is still aboard and whoever is left ashore, Reinhard too. He wants to get away with the crate, not to win a fight. Strikes only at someone who keeps him from the line or from casting off, or at Lyra if she tries to slip past him at the door. While he is charmed by Lyra he does none of that to her: he never touches her or bars the door to her, and goes straight to the mooring line. Badly wounded, or alone with the tug as good as lost, he goes over the side or runs for the trees. With no way out he fights to the death."
    neverYields: true
    limits:
      - "Never cuts the mooring line on the turn he reaches it. He stands over it with his blade on the rope first, in plain view, with the Dodge action. On his next turn the game has him cut it."
      - "Knows of no hero but Lyra until that hero has attacked, called out or come aboard, in this scene or before it. Until then never goes after them, strikes at them, looks for them or speaks of them, though they are listed here."
      - "While barring the doorway, no one passes through his space without shoving him aside first."
    # The game walks him to the line and has him cut it, a turn apart. Otherwise he chooses when to leave the door.
    castsOff:
      at: "bow"
      when:
        all:
          - aboard: "npcs-1749181492795"
          - any:
              - has: { id: "npcs-1749181492795", condition: "charmed" }
              - flag: "cargo.lyraAway"
              - flag: "cargo.lyraWet"
              - flag: "cargo.earlyAmbush"
      stands: "{actor: Silas, ready: blade} Silas makes for the bow and crouches low behind the rail, his blade on the mooring line. Once the line goes, so does the tug."
      cuts: "{actor: Silas, sound: rope} Silas cuts the mooring line. It drops into the water, and the tug swings off the pier. Dawn mist lies thick on the river just downstream."
    # Once the mist has closed, and with no fight left on the bank.
    searches:
      when:
        all:
          - adriftFor: 2
          - hiddenAboard: "heroes"
          - aboard: "npcs-1749181492795"
          - notFlag: "cargo.searched"
          - any:
              - out: "npcs-1749163978757"
              - aboard: "npcs-1749163978757"
      never:
        all:
          - adriftFor: 2
          - hiddenAboard: "heroes"
locks:
  - id: "crate-iron-lock"
    label: "Sealed Crate"
    dc: 15
    arcaneLock: true
    note: "The spell holds lid, chains and boards alike. Nothing in this adventure tells its password or who cast it."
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
    requires:
      notFlag: "cargo.paid"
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
traversal:
  - matchKind: window
    cost:
      kind: all-movement
    check: null
    cover: half
    shoveThrough: "over the low rail and into the river"
    note: "The main cabin's open, unglazed windows are wide enough to climb through from the side deck or inside, taking all of one's movement with no check."
  - linkId: door-1
    label: "Main Cabin Door"
    guardBlockable: true
    note: "Silas bars the main cabin doorway; no one passes through his space without shoving him aside first."
image: "https://d1dkwd3w4hheqw.cloudfront.net/images/settings/realm-of-myr/covert-cargo/encounters/battle-on-the-boat/088f0e14-cd0f-4312-821b-fac650a518f6.png?t=1749324854329"
---

## Intro

{actor: Reinhard, target: 1749159962941} Reinhard turns, smiling coldly.

{speaker: Reinhard, to: 1749159962941, delivery: suddenly relaxed} Your service here is done, mage, and we have our orders.

{actor: Reinhard, target: 1749159962941} He steps closer.

{actor: Silas, ready: blade, sound: door-close} The cabin door clicks shut. Silas blocks it and draws a poisoned shortsword.

{speaker: Silas, delivery: flat} No loose ends.

## GM Notes

The elves are gone and take no part. If Lyra actually goes into the water while another hero contests the boat, set cargo.lyraWet true immediately and keep it true even if they later win. Never set it for a threat or a failed shove. The main cabin is lit by a single iron ship's lamp bolted to the overhead beam (there is no loose oil lantern sitting on the crate to snatch or shatter; per 5E rules, Mage Hand also cannot attack or wrestle an object held by a creature). Silas and Reinhard do not know anyone is outside, unless Poppen or Thalbern has already shown himself or come aboard. One who has stays where he was as the scene opens: the door shuts with him inside the main cabin or out on deck, and the two men know he is there and mean to be rid of Lyra all the same. The main cabin's port windows are lit, unglazed and face the bank across a narrow strip of river water, their shutters propped open, so a watcher on the bank can see the fight and shoot in through them, with the sill as half cover. Each window is wide enough for a person to climb through from the boat's side deck (or out from inside), which takes all of one's movement and needs no check; a watcher on the bank reaches a window over the gangway and the side deck, or leaps the water straight to the side deck, the rail or an open window. The game measures each leap and says what it takes. The thicket and the bank below the main cabin's open windows both have a line in through them. The tug's stern deck does not: the solid aft cabin stands between it and the main cabin, so a watcher who climbs aboard at the stern sees and hits nothing inside until he comes forward to the main cabin door. With the door shut, the men inside cannot see the deck. A watcher who climbs aboard or crosses the deck is heard unless he passes a Dexterity (Stealth) check, DC 15, as the Hide action asks. One who is heard is known to be there, though not who he is.

Silas and Reinhard want no witness and no body on their boat. They mean to overpower Lyra, throw her over the side into the river, and cast off with the crate for Kordavos. Getting away matters more to them than winning. Reinhard goes straight at her, to shove her out of an open window or over the rail. If no conscious hero aboard contests the tug when she goes over the rail, stop there: do not describe her hitting the water, the splash, or Silas cutting the mooring line here, because the Overboard intro tells the plunge, the splash, and the tug casting off immediately after. Once she is over the side the two men do not stay to fight anyone on the bank.

**Away at all costs.** The tug is held by one mooring line, tied off at the bow. If nobody but Lyra resists, Silas holds the door while Reinhard deals with her, then cuts the line once she is in the river. The moment Poppen or Thalbern attacks, or is found aboard, both men stop caring about a quiet job:
- **Reinhard** keeps at Lyra, in the cabin or out on deck. The game plans his turn and tells you what he does. He steps round her and uses the Shove option of his Unarmed Strike, as his whole action, to send her out of an open window or over the rail. She makes a Strength or Dexterity saving throw, her choice, against his Shove DC. On a failure she goes into the river at once, with no grapple needed. On a success she keeps her feet, and he tries again on his next turn. Where he cannot get round her, he seizes her to haul her to the side, or strikes her down if that is quicker. Tell her going over only when the game says she has.
- **Silas** leaves the door, which now stands open to anyone, and goes to the mooring line. His first turn there only brings him to it, blade on the rope — he uses his action that turn to **Dodge**, crouching low behind the bow rail so attacks against him have Disadvantage. Show this plainly to everyone on deck or on the bank and make clear that the tug goes when the line does. On his next turn he cuts it with his action, whether or not Lyra is over the side yet and whoever is aboard. The game walks him there and tells you when he stands over the line and when he cuts it. Never say either before it has.
- **Stopping him:** a hero can bring him down, shove or grapple him away from the line, or stand in his way. Give the heroes at least one turn between his reaching the line and cutting it.

**In the river.** Anyone thrown or fallen into the cold Mordava — Lyra, Poppen, or any other hero — must spend their next turn swimming to the bank or climbing back aboard the tug, and cannot cast spells or attack while in the water. Tell the player plainly that they are in the river and that their choices this turn are to swim to the bank or climb back aboard. After that turn they act normally from wherever they got to.

**Adrift.** Set `cargo.adrift` true the moment the mooring line is cut, whoever cuts it, and never before. The game then moves the tug as each round ends, first out from the pier and then downstream, and tells you how much open water lies between. Tell the player that the tug is moving and how wide the water is, and never put it farther off than the game does. It cannot be tied up again while either man fights on. Never take a conscious hero off the boat by narration. Each hero aboard chooses to jump or to stay. A jump to the pier or bank follows the rules for a jump over the water there is by then, and one that falls short only means a cold swim ashore. A hero on the pier or bank may leap aboard on the same terms. Both men try to throw off any hero who stays, with the same Shove, and heave an unconscious one over within easy reach of the bank.

**Nobody at the pole.** With both men dead, gone or off the tug and the line cut, the fight is won and the tug is not. The tug comes back only if a hero brings it back. Never tell it poled back, tied up or stopped by itself, between rounds, or by a hero who has not said so. It keeps drifting each round, and the game warns the heroes twice, a round apart. After that the river has it. The game gives both warnings in its own words as the round ends, so do not word one yourself, and do not name the poles and rope there. In what you tell of a hero's turn, show the pier falling behind and the water growing. Never call the gap small, a mere foot or an easy leap: what is being lost is the pier, and a tug past the pier is past saving.
- **Bringing it in:** it takes one hero one action, and the tug lies against the pier, tied with the spare rope, by the end of that turn. Poling it in works, and so does a line made fast to the pier, a tree or anything else ashore, and so does anything else that plausibly would. Once it is held, it stays held: never tell it torn loose again. It takes no check at first, in the mild current. Once the game has given the last warning, it takes a Strength (Athletics) check, DC 12, with Advantage if another hero helps.
- **From ashore:** a hero on the bank can leap or swim to it on the same terms as in the fight, or catch a line.
- **Nobody is moved by it:** a hero on the bank stays on the bank as the tug comes in, until they say they board. Tell nobody coming aboard or going ashore unasked.
- **Letting it go:** a hero may jump for the bank, or stay aboard and ride. Do not tell the tug coming in to Kordavos: the game tells it.

**The crate stays shut.** An Arcane Lock holds lid, chains and boards alike. Picks slide off it, crowbars slip, and blades leave no mark. Tell that plainly the first time a hero tries, with no roll, and never show a seal broken, a band loosened or a lid lifting. Never hint at what is inside.

**Left behind.** Silas does not wait for Reinhard. If Reinhard is still ashore when the line is cut, held there or only too slow, the tug goes without him, and Silas never comes back for him. Show Reinhard seeing it go. The fight goes on ashore until he is dead or has got away. He is done with Lyra and has nothing left to win, so he fights only to get clear. He leaps for the tug if the water is still narrow enough, and otherwise makes for the trees (`flee`). Held or blocked, he fights to the death to break free.

**Mist on the river.** As the line parts, show the dawn mist lying thick on the water just downstream, so anyone ashore knows this is the last clear round to shoot or to leap aboard. At the end of the first full round after the cut, the tug drifts into it. From then on the tug is Heavily Obscured from the pier and the bank, and they are from the tug. An attack across the mist has Disadvantage, because the shooter cannot see the target, and a spell that needs a target the caster can see cannot be cast across it. Those aboard see one another as before. Say plainly when the mist closes. It never comes before the line is cut.

**Too stout to sink in a fight.** The hull has AC 15, 100 Hit Points and a Damage Threshold of 10, so a hit for less than 10 damage does nothing to it. The iron-bound crate weighs 500 pounds, and levering it over the side takes tackle and time. Neither can be done while Silas or Reinhard fights on. Say so before a hero spends an action on either, and say that both can be done once the boat is theirs. Never tell the tug sinking or the crate going over in this scene.

**Hidden aboard.** A hero who is hidden as the tug drifts off may stay hidden. When the mist closes, tell that hero alone that this is the last easy moment to slip over the side and swim ashore unseen. On the next round Silas goes over the whole boat once, or Reinhard if Silas is out of the fight: a Search, his Perception against the hero's Stealth. If he finds the hero, the fight goes on in the middle of the river. If he finds nobody, both men believe they are alone aboard. Never let the men, or anyone ashore, act on a hiding place they have not found.

While both men stand and hold the upper hand, they ignore bribes and stick to their orders; a shout or a claim that the watch is coming makes them hurry rather than spare her.

**Neither man surrenders.** To be taken alive is to betray House Blackthorn, and that means death, so no threat, offer or roll makes either give himself up. Once he is badly wounded, or his partner has fallen and the tug is as good as lost, a man runs (`flee`): over the rail and off down the river, or ashore into the trees. With no way out he fights to the death. A strong Intimidation or Persuasion check (DC 15) then makes him run on his next turn, and gets nothing more from him. He may say why he will not yield. Silas takes the scrollcase with him if he still has it.

If Lyra is unconscious or incapacitated, Reinhard or Silas can carry her out and heave her over the rail or through an open window into the river with no saving throw. Against a **conscious** Lyra, grappled or not, forcing her out an open window or over the rail requires an action using the Shove option of an Unarmed Strike: Lyra makes a Strength or Dexterity saving throw (her choice) against the attacker's Shove DC, and is thrown clear only on a failure. Silas fills the doorway while he bars it, and no one passes through his space: Lyra gets by him only by shoving him aside first, with the Shove option of her own Unarmed Strike, no check of hers, as Silas saves against it. In the same way, a hero who bars the doorway must be shoved aside first, with the Shove option of Reinhard's Unarmed Strike: the hero makes a Strength or Dexterity saving throw, their choice, against Reinhard's Shove DC, and on a failure is pushed 5 feet aside. A spell works as it says: one Charmed by her will not harm her, but the other still means to put her over the side. Charm Person makes a man friendly to her, not her servant: he will not lay hands on her or help throw her over, but he does not fight his partner for her. He may argue for her, or stand aside. A blow from his partner does not end the charm, only harm from Lyra or her allies does.

Resolve the fight fairly by 5e rules — whether the party holds the boat (`the-crate`), escapes ashore (`the-escape`), or Lyra goes into the river and the tug gets away (`overboard`).

The fight ends another way only if the heroes plainly win it. If Silas and Reinhard are each dead, gone or driven off the boat, the crate is the heroes'. If Lyra gets off the boat by her own doing and loses them, she has escaped.

**On the bank.** If Poppen or Thalbern searches the bank or woods or traces a noise, finding the other in hiding takes a Perception check, DC 15, or a search against his Stealth total once he has hidden. Within 10 feet of each other in clear sight the game has them notice each other, with no check. Failure reveals nothing new. On success use a private action for the observer alone, with no target. Show only what he can see or hear from there, a patchwork waistcoat, a longbow or a footfall. No name, motive or answering glance. Anyone in earshot hears a shout. Anyone in sight sees a watcher shoot or step into the open. Keep earlier sightings, introductions and bargains. A signal seen only by the two stays private. Leave the answer to its recipient.

When the door shuts, bring any deal on the bank back to those who made it. If one promised cover, show him whether he has a clear shot from where he stands as the other approaches. If they chose a signal, let only those who learned it know what it means when someone actually gives it. If one left the other facing the spear, the abandoned watcher can recognize the same bow or waistcoat now. Either can still help Lyra alone. Never supply a hero's signal, trust, attack or rescue for him.

**Speak with Dead.** If Silas or Reinhard is slain and a hero later casts *Speak with Dead* on the corpse, it gives up to five brief, hollow answers based on what it knew in life: Silas answers *"House Blackthorn paid for the crate"*, *"bound for Warehouse 14 on Kordavos quay"*, and *"the arcanist was never meant to walk back to the city"*; Reinhard answers *"Silas carried the Lady's orders"* and *"no witnesses aboard."* Neither knows what the crate holds or how it opens, only that the house wants it shut.

## Transitions

- To [[encounter:overboard]] when Lyra is thrown, falls or jumps into the river and no conscious hero remains aboard the tug unless hidden and not found, whether or not the line was already cut. This is the most likely outcome.
- To [[encounter:the-crate]] when the heroes plainly overcome both Silas and Reinhard and hold the boat, and, if the line was cut, a hero has brought the tug back to the pier
- To [[encounter:the-escape]] when Lyra gets off the boat onto the pier or bank by her own doing and evades capture, and no conscious hero remains aboard the tug unless hidden and not found
- To [[encounter:down-the-mordava]] when every hero able to act is hidden aboard the drifting tug, has not been found, and rides it all the way to Kordavos, or when both men are beaten, nobody brings the loose tug in, and a hero is still aboard
