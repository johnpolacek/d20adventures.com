---
moduleOrder: 2
sceneTitle: "Quiet Pier at Dawn"
sectionTitle: "Section One"
objective: "React to the handover as Aelar heads up the bank trail with the scrollcase and Silas eyes Lyra by the cabin door."
id: "the-transaction"
type: "encounter"
title: "The Transaction"
settingId: "realm-of-myr"
adventureId: "covert-cargo"
location: "forest-pier"
landmark: "valkarr-woods/forest-pier"
mode: "exploration"
lighting: "dim"
roundBudget: 2
settableFlags: ["cargo.caseStolen", "cargo.lineCut"]
transitionRules:
  - to: "battle-on-the-boat"
    takenWhen:
      any:
        - attacked: ["npcs-1749181492795", "npcs-1749163978757", "1749159962941"]
        # Aelar is gone or dealt with, and Lyra is still theirs to turn on.
        - all:
            - any:
                - out: "npcs-1749184389465"
                - judged: "aelarGone"
            # Ashore and in sight she is a witness all the same.
            - any:
                - aboard: "1749159962941"
                - not:
                    any:
                      - has: { id: "1749159962941", condition: "invisible" }
                      - judged: "lyraFled"
                      - flag: "cargo.lineCut"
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
            - all:
                - flag: "cargo.lineCut"
                - roundOver: true
judge:
  questions:
    - id: "lyraFled"
      ask: "Has Lyra left the boat and the pier by her own doing and got away into the trees? Running for them is not there yet."
      from: "when Lyra gets clear off the boat and flees into the dark woods before Silas and Reinhard trap her in the cabin"
    # Asked while the game still has him on the bank. A story may see him off before his turn says so.
    - id: "aelarGone"
      ask: "Has Aelar gone into the woods and out of sight? Walking up the trail or making for the trees is not gone yet."
      from: "once Aelar has vanished into the trees (or been dealt with on the bank)"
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
onEnter:
  setFlags:
    cargo.paid: true
variants:
  - when:
      flag: "cargo.lineCut"
    gmNotes: "**The line is cut.** The tug is swinging off the pier with the crate, and the gangway reaches it for this one round more. Show that plainly to everyone aboard and ashore. The elves have their payment and are ashore already. Silas takes the tiller, and neither man goes ashore after whoever did it. Do not turn the men on Lyra yet, and do not tell the tug leaving: the game does, as the round ends."
npcs:
  - id: "npcs-1749163978757"
    behavior: "Reinhard stays inside the cabin beside the crate and watches Lyra closely, waiting on Silas's word and saying little. He tries to block Lyra if she bolts, resolving any push or grapple by normal rules."
    neverYields: true
    side: "none"
    initialInitiative: 0
  - id: "npcs-1749181492795"
    behavior: "Silas is pleased, the mission is almost over. As the elves step off the boat, he lingers near the cabin doorway watching Lyra, ready to shut it behind them. He neither shuts it nor draws his blade in this scene: the battle opens on that."
    neverYields: true
    side: "none"
    initialInitiative: 0
  - id: "npcs-1749184389465"
    behavior: "Having received the sealed scrollcase from Silas in the intro, Aelar is already off the boat at the foot of the bank trail past the treeline bushes. On his first turn, if unchallenged, he strides farther up the bank trail toward the woods (moveTo: trail). On his next turn, if still unchallenged, he slips away into the Valkarr woods with the scrollcase (actionType: leave). If hailed, blocked, or ambushed on the trail, he defends himself only long enough to break free into the trees."
    side: "none"
    proactive: true
    initialInitiative: 0
  - id: "npcs-1749243869357"
    behavior: "Aelar's rear guard. He holds where he stands, spear ready, while Aelar goes up the trail. If he has already faced a watcher, he keeps his eyes on him and answers what the watcher says or does: a few clipped words, a warning to go, nothing about the trade. He can be talked to, bluffed, bargained with or blocked by normal rules. He strikes only if struck, or if someone goes for Aelar. On his first turn he does not leave. On his next turn, with Aelar well up the trail and no one fighting him, he backs off up the bank trail with his spear still up and goes into the woods after him (actionType: leave)."
    side: "none"
    proactive: true
    initialInitiative: 0
pockets:
  - id: "aelar-scrollcase"
    stolenFlag: "cargo.caseStolen"
    heldObject: "scrollcase"
    npcId: "npcs-1749184389465"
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
image: "https://d1dkwd3w4hheqw.cloudfront.net/images/settings/realm-of-myr/covert-cargo/encounters/the-transaction/1c232871-8395-4892-bcf9-543a03bede80.png?t=1749243102836"
---

## Intro

{actor: Silas, target: Aelar Moonglimmer, object: scrollcase, handObject: true} Silas hands the sealed scrollcase to the elf.

{speaker: Silas, delivery: quiet and controlled} As agreed.

{actor: Aelar Moonglimmer, target: Silas} Aelar checks the black wax.

{speaker: Aelar Moonglimmer, to: Silas, delivery: quiet and controlled} The Circle is appreciative. They trust this partnership will prove fruitful for all involved.

Aelar steps off the boat onto the pier, making for the bank trail past the treeline bushes.

{actor: Elven Fighter} His spearman stays behind to guard his back.

## GM Notes

**Bank-trail window.** After the handover in the intro, Aelar is already off the boat on the bank at the foot of the wooded trail past Poppen's hiding spot, carrying the Blackthorn sealed scrollcase (`aelar-scrollcase`) — never describe him as still inside the cabin or waiting behind Silas at the doorway.
- **If nobody intercepts Aelar:** on his first turn Aelar strides farther up the bank trail toward the woods (`moveTo: trail`), and on his next turn he slips away into the Valkarr woods (`leave`) with the scrollcase and does not come back.
- **If Poppen picks Aelar's pocket as he passes (`Sleight of Hand DC 16`):** Poppen lifts `blackthorn-scrollcase` cleanly (`cargo.caseStolen: true`) and Aelar heads into the trees unaware.
- **If Poppen or Thalbern hails, blocks, or ambushes Aelar on the trail:** resolve it honestly by 5e rules for up to two rounds. Aelar avoids a drawn-out battle beside Silas's boat and tries to break free into the trees; if downed or captured here, heroes recover the scrollcase (`cargo.caseStolen: true`) and notice a **smooth black stone hung on a cord beneath his collar** (cool and faintly uncanny — *Detect Magic* finds a lingering enchantment, without naming Ithrandel or Kostrava). Silas and Reinhard do not intervene to rescue Aelar; their concern is securing the crate and dealing with Lyra aboard the boat.

**Aboard the boat.** Silas lingers by the doorway ready to shut Lyra inside and turn on her in [[encounter:battle-on-the-boat]]. Never tell the door shut or his blade drawn here, since that scene opens on both. If Lyra uses a spell (*Fog Cloud*, *Misty Step*), climbs out an open unglazed cabin window, shoves past Silas, or slips off the gangway into the woods before the trap closes, honor her escape ([[encounter:the-escape]]). The deck planks around the crate are damp river timber with ordinary coiled mooring rope and no oil, tar, or hidden traps, and the sealed crate weighs about 500 pounds — far too heavy for one person to slide, and held shut by an Arcane Lock that no blade or crowbar will shift; if a hero checks the deck, lantern, or crate underside, state plainly what they find rather than leaving the check unanswered. No one sees inside it here, and Silas shuts down any tampering.

A watcher who shows himself aboard the boat is a stranger to Silas and Reinhard. They order him off the boat and focus on Lyra until combat erupts in [[encounter:battle-on-the-boat]].

Lyra's fee is to be paid in Kordavos once the job is done. If she asks after it, Silas puts her off until then and pays her nothing here.

**The mooring line.** One line at the bow holds the tug. Cutting it helps nobody ashore: the current takes the tug off downriver with the crate, the scholar and both men. Anyone can see that, so say so before a hero does it. If it is cut all the same, set `cargo.lineCut` to true as it parts, and never before.

**On the bank.** If Poppen or Thalbern searches the bank or woods or traces a noise, finding the other in hiding takes a Perception check, DC 15, or a search against his Stealth total once he has hidden. Within 10 feet of each other in clear sight the game has them notice each other, with no check. Failure reveals nothing new. On success use a private action for the observer alone, with no target. Show only what he can see or hear from there, a patchwork waistcoat, a longbow or a footfall. No name, motive or answering glance. Anyone in earshot hears a shout. Anyone in sight sees a watcher shoot or step into the open. Keep earlier sightings, introductions and bargains. A signal seen only by the two stays private. Leave the answer to its recipient.

A hero who goes into the woods after the elves has not gone far when trouble breaks out at the boat behind them. Say so, and that the tracks will still be there when it is over.

**The spearman.** He is still here as the scene opens, wherever the last one left him, and he is the last of the elves to go. A watcher he was facing is still facing him, and gets to speak to him or act on him before he leaves. While Aelar is still in sight, never tell him gone or leaving before his own turn does it. Once Aelar has vanished into the trees, or if a fight breaks out at the boat first, he takes no side in what follows: if he is still here as the round ends, tell in a line that he falls back up the trail after Aelar, before moving on to [[encounter:battle-on-the-boat]].

As the spearman leaves, show the watchers the clear gangway. If either promised a share of the payment, the elf is walking away with it. Leave the choice to keep the bargain, change it or break it to them. Do not delay the betrayal once Aelar is gone or dealt with.

**Approaches (Talk / Sneak / Fight):** **Talk:** Pressing Silas about Lyra's fee or hailing Aelar on the bank trail buys a tense exchange before the betrayal erupts. **Sneak:** Poppen can pick Aelar's pocket as he passes the bushes (`Sleight of Hand DC 16`) or slip aboard unseen (`Stealth DC 15`), while Lyra can bolt through an open cabin window or under *Fog Cloud* into `the-escape`. **Fight:** Striking Aelar on the trail contests the scrollcase directly, while striking Silas or Reinhard jumps straight into `battle-on-the-boat` on the heroes' terms.

## Transitions

- To [[encounter:the-escape]] when Lyra gets clear off the boat and flees into the dark woods before Silas and Reinhard trap her in the cabin (and no other hero contests the boat), or a round after the tug is cut loose with no hero aboard.
- To [[encounter:battle-on-the-boat]] once Aelar has vanished into the trees (or been dealt with on the bank) and Silas and Reinhard turn on Lyra, aboard the boat or ashore, when anyone attacks Silas or Reinhard, when Lyra gets away into the dark woods with another hero still aboard, or a round after the tug is cut loose with any hero aboard.
