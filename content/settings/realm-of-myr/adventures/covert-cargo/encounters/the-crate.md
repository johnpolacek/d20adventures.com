---
moduleOrder: 7
sceneTitle: "Quiet Pier at Dawn"
sectionTitle: "Section One"
objective: "Open the abandoned crate and decide what to do with the Oath Stone and the riverboat."
id: "the-crate"
type: "encounter"
title: "The Crate"
settingId: "realm-of-myr"
adventureId: "covert-cargo"
location: "forest-pier"
landmark: "valkarr-woods/forest-pier"
mode: "exploration"
lighting: "dim"
settableFlags: ["oathStone.custody", "cargo.caseStolen"]
transitionRules:
  - to: "return-to-the-city"
    takenWhen:
      judged: { id: "wayOn", equals: "road" }
  - to: "down-the-mordava"
    takenWhen:
      judged: { id: "wayOn", equals: "river" }
  - to: "the-end"
    takenWhen:
      judged: { id: "wayOn", equals: "away" }
judge:
  questions:
    - id: "wayOn"
      ask: "Where has {hero} chosen to go from here? It is chosen once {hero} says where they or the whole party will go, sets out, or goes along with or after someone who has chosen, whose way is then theirs. A question, a wish to talk it over first, or what another wants for {hero} is no choice."
      eachHero: true
      byWord: true
      from: "they have two clear ways into Kordavos"
      choices:
        road: "To Kordavos up the trail into the woods, to the ridge and the Marquis Road. Kordavos with no way there named is this one too."
        river: "To Kordavos downstream through the reeds at the water's edge, to hail a barge."
        away: "Anywhere but Kordavos: upriver on the tug or toward Wollandora, into the woods, or home."
      offer:
        road: "take the road to Kordavos"
        river: "go down the river to Kordavos"
        away: "leave Kordavos behind"
    - id: "stone"
      ask: "What have the heroes done with the carved stone in the crate? A plan is not yet done, and while the boat still lies at the pier with the stone aboard nothing is."
      from: "honor whatever plausible custody plan the party executes"
      canChange: true
      choices:
        upriver: "They took it upriver on the tug, to hide it or for themselves."
        wollandora: "They are taking it back to Wollandora, or have arranged with her to fetch it."
        sunk: "They sank it in the river, or hid it by scuttling the tug."
  # Until then it is left at the pier, as the scene opens.
  sets:
    - when:
        judged: { id: "stone", equals: "upriver" }
      setFlags:
        oathStone.custody: "taken-upriver"
    - when:
        judged: { id: "stone", equals: "wollandora" }
      setFlags:
        oathStone.custody: "returned-wollandora"
    - when:
        judged: { id: "stone", equals: "sunk" }
      setFlags:
        oathStone.custody: "hidden-sunk"
onEnter:
  setFlags:
    cargo.outcome: "held-boat"
    oathStone.reachedKordavos: false
    oathStone.custody: "left-at-pier"
loot:
  - on: "enter"
    when:
      all:
        - notFlag: "cargo.paid"
        - notFlag: "cargo.caseStolen"
    packEntry:
      id: "blackthorn-scrollcase"
      kind: "custom"
      name: "Blackthorn Sealed Scrollcase"
      description: "A waxed black scrollcase stamped with the mark of the Blackthorn clan — recovered from Silas before he paid the Circle. Breaking the wax reveals a heavy iron signet stamped with two clasped hands."
      valueCp: 5000
variants:
  - when:
      all:
        - notFlag: "cargo.paid"
        - notFlag: "cargo.caseStolen"
    gmNotes: "**Unpaid Scrollcase Recovered:** Because Silas never paid Aelar and the case was not lifted earlier, the waxed Blackthorn sealed scrollcase is recovered from Silas's coat aboard the tug (already placed in a hero's pack). Record `cargo.caseStolen: true` in `flagChanges` if the party keeps it. Breaking the black wax reveals a heavy iron signet stamped with two clasped hands (Detect Magic shows a faint old enchantment; nothing here reveals Drakovan or the six-seal ritual)."
locks:
  - id: "crate-iron-lock"
    label: "Iron-Banded Crate Padlock"
    hotspotId: "crate"
    dc: 15
    forceDc: 15
    note: "A heavy iron padlock securing the chains around the Oath Stone crate; opens to Thieves' Tools DC 15 or Athletics DC 15."
secrets:
  - id: "crate-shipping-tally"
    label: "Blackthorn Shipping Tally Under the Wax Seal"
    revealsFlag: "cargo.tally"
    detectDc: 14
    detectSkills: ["investigation", "perception"]
    revealsLoot:
      - id: "smuggler-silver-cache"
        copper: 1000
    summary: "Wedged beneath the wax seal is a folded Blackthorn shipping tally ('Warehouse 14, Kordavos Quay — Account of T.B. Do not open') and a tucked pouch of 10 gp in Blackthorn silver."
image: "https://d1dkwd3w4hheqw.cloudfront.net/images/settings/realm-of-myr/covert-cargo/encounters/the-crate/a3a863a9-dca9-48da-b3fe-e8c4ad90af3a.png?t=1749674703995"
hotspots:
  - id: "crate"
    kind: "prop"
    label: "Iron-Chained Crate"
    prompt: "Inspect the iron-banded crate, its heavy padlock, and the black wax seal"
    note: "Bound in heavy iron chains with a padlock (Thieves' Tools DC 15 or Athletics DC 15); hides a Blackthorn shipping tally beneath the wax seal and holds the 500-pound Valkaran oath stone."
    at: [5.2, -1.3]
    radius: 1.4
    height: 1.3
  - id: "helm"
    kind: "prop"
    label: "Cabin Lockers, Helm & Mooring Line"
    prompt: "Check the helm, deck gear, crowbars, poles, and mooring line to pilot or scuttle the riverboat"
    note: "Intact river tug with tiller, long river poles, coiled rope, block-and-tackle, and crowbars — enough to cast off upriver, scuttle the boat, or lever the heavy stone overboard."
    at: [6.2, 1.15]
    radius: 1.3
    height: 1.5
  - id: "cabinDoor"
    kind: "exit"
    label: "Up to the Marquis Road"
    prompt: "Step ashore and head up the wooded ridge trail toward the Marquis Road and Kordavos's South Gate"
    note: "Steps off the pier onto the wooded trail west toward the Marquis Road and Kordavos's South Gate."
    to: "return-to-the-city"
    at: [4.5, 3.35]
    radius: 0.72
    height: 2.1
  - id: "reeds"
    kind: "exit"
    label: "Slip Along the Riverbank"
    prompt: "Follow the reed-lined Mordava bank trail downstream and take an unmarked barge to Kordavos's Eastern Quay"
    note: "Keeps off the Marquis Road and slips into Kordavos unseen at the Eastern Quay — no gate toll, no Watch ledger."
    to: "down-the-mordava"
    at: [-1.2, 4.6]
    radius: 1.8
    height: 2.0
  - id: "woods"
    kind: "exit"
    label: "Take the River Upriver or Slip Into the Woods"
    prompt: "Cast off upriver with the tug, return the stone toward Wollandora, or slip away into the Valkarr woods"
    to: "the-end"
    at: [5.95, 3.35]
    radius: 0.72
    height: 2.1
---

## Intro

{place: crate} The mysterious crate sits before them.

## GM Notes

If Silas cut the mooring line during the fight, the heroes have poled the tug back and tied it up with spare rope from the lockers. It lies at the pier as this scene opens.

The crate is bound in heavy iron chains secured by an iron padlock (Thieves' Tools DC 15 to pick, or Athletics DC 15 to force). Searching Silas's or Reinhard's bodies turns up their weapons, a few silver coins, and a Blackthorn dock pass for Warehouse 14 (plus the Blackthorn sealed scrollcase if Silas never paid Aelar — see the active variant above). **Neither man carries a key** to the crate padlock, which was locked before loading. Once the padlock is picked or forced open, the chains fall away and the lid lifts off — or heroes can pry the boards with crowbars from the cabin lockers. Inside sits the carved Valkaran Oath Stone, weighing roughly **500 pounds** — too heavy for three people to lift and carry overland by hand, though deck crowbars, ropes, poles, and block-and-tackle are aboard. Thalbern recognizes a Valkaran relic matching Wollandora's warning. Any hero who has not yet met the others meets them here as strangers with no names until they give them.

If the watchers struck a deal, the lock tests it. Did the bowman ask the thief to leave the crate alone? Did the thief bargain for a cut? Bring back their actual words to those who heard them. Leave it to the heroes to hold each other to those terms or offer new ones. The lock and anything hidden on the crate still need to be dealt with.

**Real situation, real choices, and `oathStone.custody`.** The riverboat is intact, afloat, and moored to the pier. Put rising daylight, witnesses, and available tackle in plain view and honor whatever plausible custody plan the party executes — never claim the stone cannot leave the boat, and never force an exit on a timer:
- **Rising daylight & witnesses (external pressure, not auto-eviction):** Morning light is brightening over the Mordava. If the party lingers past the fourth round, a passing river barge or fisherboat drifts into view across the fork, giving them a real witness to deal with or avoid without ending the scene for them.
- **Take the tug upriver (`oathStone.custody: "taken-upriver"`):** Heroes can untie or cut the mooring line and pole/steer the tug upriver into hidden Valkarr reed bends (Athletics, Survival, or Water Vehicles DC 12 against the mild morning current). Resolve the attempt fairly and record `oathStone.custody: "taken-upriver"`.
- **Return the Stone to Wollandora (`oathStone.custody: "returned-wollandora"`):** Steering the tug upriver toward Faelendar's edge or arranging to bring the Stone back to Wollandora is a valid choice; record `oathStone.custody: "returned-wollandora"` and end cleanly via `the-end` without forcing them toward Kordavos.
- **Hide or sink the Stone (`oathStone.custody: "hidden-sunk"`):** Using deck crowbars, rollers, or tackle to lever the 500-pound stone overboard into the deep river silt — or scuttling the tug in the reeds — takes an Athletics check (DC 14, Advantage if using the tackle/crowbars or working together). Resolve it honestly and record `oathStone.custody: "hidden-sunk"`.
- **Leave the Stone at the pier (`oathStone.custody: "left-at-pier"`):** Leaving the boat tied fast (or securing/concealing the crate aboard) keeps `oathStone.custody: "left-at-pier"`.
- **Heading for Kordavos vs. piloting the Blackthorn tug into town:** Kordavos's river docks lie three miles downstream (not behind impenetrable walls), **but** this tug flies House Blackthorn's black-tree pennant and hull marks and Warehouse 14's armed dock watch expects Silas and Reinhard. Make that practical risk plain if a hero suggests sailing the marked tug straight to Kordavos Quay: piloting Blackthorn's own boat into Blackthorn's dock hands the Stone right back to them. Instead, once they secure, hide, or leave the Stone here, they have two clear ways into Kordavos: climb west up the ridge trail to the **Marquis Road** (`return-to-the-city`, approaching the South Gate openly with the festival crowd), or follow the reed-lined **Mordava bank trail** downstream to hail an unmarked river barge (`down-the-mordava`, slipping onto Kordavos's Eastern Quay with no gate toll and no names in the Watch ledger). Fetching a cart or help alone does not force them to abandon the Stone or commit to Kordavos unless they choose to set out.

**Secret.** A hero who examines the crate's iron bands and chains closely (Investigation DC 14) discovers a folded Blackthorn shipping tally wedged beneath the wax seal: *"Warehouse 14, Kordavos Quay — Account of T.B. Do not open."* Examining the carved stone seat itself (History or Arcana DC 15) reveals six shallow circular hollows cut into its base, sized for heavy clan signet seals.

**Speak with Animals.** If a hero casts *Speak with Animals* and questions the roosting river heron or bank rats near the pilings, they chatter that *"the quiet pale man"* tucked a folded paper slip and clinking silver beneath the crate's black wax seal before chaining it down — pointing straight to the hidden shipping tally — and add that another strange vessel with *"pale carved timber"* docked at Kordavos's west piers last tide.

**Speak with Dead.** If Silas or Reinhard lies dead aboard from the fight and a hero casts *Speak with Dead*, the corpse gives up to five terse, hollow answers: Silas names *"Warehouse 14 on Kordavos quay"* and *"House Blackthorn"*; Reinhard confirms *"Silas carried the Lady's orders — no loose ends."*

**Approaches (Talk / Sneak / Fight):** **Talk:** Debate openly with the other heroes on deck whether to pole the tug upriver, return the Stone to Wollandora, sink/hide it, or head west toward Kordavos. **Sneak:** Slip ashore quietly with the crate's clues or pole the tug into the upriver reeds (Stealth DC 12) before river traffic spots them. **Fight:** Silas and Reinhard are already dealt with; wrecking the heavy iron-bound crate breaks the wood and iron normally, while the thick carved Valkaran seat resists ordinary blades and only risks alerting river traffic.

## Transitions

- To [[encounter:return-to-the-city]] when the party has resolved what to do with the Stone (leaving it moored, hiding/sinking it, or securing it first) and chooses to head west up the ridge trail onto the Marquis Road toward Kordavos's South Gate.
- To [[encounter:down-the-mordava]] when the party has resolved what to do with the Stone and chooses to slip downstream along the Mordava bank trail and enter Kordavos quietly by unmarked river barge at the Eastern Quay.
- To [[encounter:the-end]] when the party takes the tug upriver with the Stone, heads upriver toward Wollandora, hides/sinks the Stone and departs into the Valkarr woods, or chooses to walk away from Kordavos altogether.
