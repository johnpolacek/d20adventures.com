---
moduleOrder: 7
sceneTitle: "Quiet Pier at Dawn"
sectionTitle: "Section One"
objective: "Decide what to do with the sealed crate and the riverboat."
id: "the-crate"
type: "encounter"
title: "The Crate"
settingId: "realm-of-myr"
adventureId: "covert-cargo"
location: "forest-pier"
landmark: "valkarr-woods/forest-pier"
mode: "exploration"
lighting: "dim"
settableFlags: ["oathStone.custody", "cargo.caseStolen", "cargo.elvesTracked"]
transitionRules:
  - to: "return-to-the-city"
    takenWhen:
      judged: { id: "wayOn", equals: "road" }
  - to: "down-the-mordava"
    takenWhen:
      any:
        - judged: { id: "wayOn", equals: "river" }
        # Aboard the tug, once they have heard who waits for it, and a round later.
        - all:
            - judged: { id: "wayOn", equals: "sail" }
            - flag: "cargo.dockWarned"
  - to: "the-end"
    takenWhen:
      any:
        - judged: { id: "wayOn", equals: "away" }
        - judged: { id: "wayOn", equals: "upriver" }
judge:
  questions:
    - id: "wayOn"
      ask: "Where has {hero} chosen to go from here? It is chosen once {hero} says where they or the whole party will go, sets out, or goes along with or after someone who has chosen, whose way is then theirs. A question, a wish to talk it over first, going after the elves, a wish to reach Wollandora, or what another wants for {hero} is no choice."
      eachHero: true
      byWord: true
      mostDecide: true
      from: "they have two clear ways into Kordavos"
      choices:
        road: "To Kordavos up the trail into the woods, to the ridge and the Marquis Road. Kordavos with no way there named is this one too, even alone."
        river: "To Kordavos downstream through the reeds at the water's edge, to hail a barge."
        sail: "To Kordavos aboard the captured tug, down the river to the town's docks."
        upriver: "Away from Kordavos aboard the captured tug, upriver, with no word of going on to Kordavos after."
        away: "Anywhere but Kordavos, and not aboard the tug: into the woods, home, away from the others with Kordavos not named, or off to find Wollandora once told that she cannot be reached."
      offer:
        road: "take the road to Kordavos"
        river: "go down the river to Kordavos"
        sail: "sail the tug to Kordavos"
        upriver: "take the tug upriver"
        away: "leave Kordavos behind"
    - id: "dockWarned"
      ask: "Has anyone told the heroes, or has the story told them, that Blackthorn's armed men wait at the docks of Kordavos for this very boat? That the boat is Blackthorn's is not enough by itself."
      from: "Blackthorn's armed men wait on their own quay for this very boat"
    - id: "stone"
      ask: "What have the heroes done with the sealed crate? A plan is not yet done, and while the boat still floats at the pier with the crate aboard nothing is."
      from: "honor whatever plausible custody plan the party executes"
      canChange: true
      choices:
        upriver: "They took it upriver on the tug, whatever they mean to do with it there."
        sunk: "They sank it in the river, or sank the tug with it aboard."
    - id: "elvesWarned"
      ask: "Has {hero}, gone north after the elves, been told by a voice in the trees to turn back or be shot, or seen the bowmen in the trees ahead?"
      eachHero: true
      from: "a voice in the trees says to turn back or be shot"
    - id: "elvesFollowed"
      ask: "Has {hero} gone on north all the same, after the elves or toward the bowmen? Turning back, staying put or calling out to them is not that."
      eachHero: true
      from: "A hero who goes on after it is shot dead by the end of the round"
  # Warned once, a hero who still goes after the elves is shot, though no hero dies any other way in this adventure.
  deaths:
    - warned: "elvesWarned"
      goesOn: "elvesFollowed"
      told: "{hero} goes on between the trees. No voice calls out this time. Arrows come from three sides at once, and {hero} falls among the ferns, dead."
      heard: "A cry comes from the woods to the north, and is cut short. {hero} does not come back."
  # Until then it is left at the pier, as the scene opens.
  sets:
    - when:
        judged: { id: "stone", equals: "upriver" }
      setFlags:
        oathStone.custody: "taken-upriver"
    - when:
        judged: { id: "stone", equals: "sunk" }
      setFlags:
        oathStone.custody: "hidden-sunk"
    # To leave upriver aboard the tug is to take what it carries.
    - when:
        all:
          - judged: { id: "wayOn", equals: "upriver" }
          - not:
              judged: { id: "stone", equals: "sunk" }
      setFlags:
        oathStone.custody: "taken-upriver"
    # The one warning. Whoever had chosen to sail before it chooses again.
    - when:
        judged: "dockWarned"
      setFlags:
        cargo.dockWarned: true
      reopens: { id: "wayOn", equals: "sail" }
    # Nobody has told them yet, so the game does.
    - when:
        all:
          - judged: { id: "wayOn", equals: "sail" }
          - notFlag: "cargo.dockWarned"
          - not: { judged: "dockWarned" }
      setFlags:
        cargo.dockWarned: true
      reopens: { id: "wayOn", equals: "sail" }
      tells: "The tug is still tied to the pier, and House Blackthorn’s black-tree pennant hangs at its mast. Blackthorn’s armed men wait on their quay in Kordavos for this very boat, and for Silas and Reinhard aboard it. To sail it in is to hand back the tug and whatever it carries."
    - when:
        all:
          - judged: { id: "wayOn", equals: "sail" }
          - flag: "cargo.dockWarned"
      setFlags:
        cargo.sailedIn: true
    # The crate goes back to Blackthorn with the boat, unless it is off it already.
    - when:
        all:
          - judged: { id: "wayOn", equals: "sail" }
          - flag: "cargo.dockWarned"
          - not:
              judged: { id: "stone", equals: "sunk" }
      setFlags:
        oathStone.reachedKordavos: true
        oathStone.custody: "blackthorn-tug"
    # Kordavos takes an unpaid case for one Silas brought home, if the boat came in and nobody says otherwise. Dead,
    # he left it with the heroes. Alive, he got away with it, and does bring it home.
    - when:
        all:
          - judged: { id: "wayOn", equals: "sail" }
          - flag: "cargo.dockWarned"
          - notFlag: "cargo.paid"
          - dead: "npcs-1749181492795"
      setFlags:
        cargo.caseStolen: true
onEnter:
  setFlags:
    cargo.outcome: "held-boat"
    oathStone.reachedKordavos: false
    oathStone.custody: "left-at-pier"
loot:
  - on: "enter"
    when:
      all:
        - dead: "npcs-1749181492795"
        - notFlag: "cargo.paid"
        - notFlag: "cargo.caseStolen"
    packEntry:
      id: "blackthorn-scrollcase"
      kind: "custom"
      name: "Blackthorn Sealed Scrollcase"
      description: "A waxed black scrollcase stamped with the mark of the Blackthorn clan — recovered from Silas before he paid the Circle. Breaking the wax reveals a heavy iron signet stamped with two clasped hands."
      valueCp: 5000
variants:
  # Neither man surrenders, so not dead means away.
  - when:
      alive: "npcs-1749181492795"
    gmNotes: "**Silas got away.** He is not here, alive or dead, and does not come back in this scene. There is no body of his to search or speak with, and nobody can catch him now. He fled without the crate, and knows what House Blackthorn does to a man who loses one."
  - when:
      alive: "npcs-1749163978757"
    gmNotes: "**Reinhard got away.** He is not here, alive or dead, and does not come back in this scene. There is no body of his to search or speak with, and nobody can catch him now."
  - when:
      all:
        - alive: "npcs-1749181492795"
        - notFlag: "cargo.paid"
        - notFlag: "cargo.caseStolen"
    gmNotes: "He took the unpaid Blackthorn scrollcase with him. Nobody finds it aboard."
  - when:
      all:
        - dead: "npcs-1749181492795"
        - notFlag: "cargo.paid"
        - notFlag: "cargo.caseStolen"
    gmNotes: "**Unpaid Scrollcase Recovered:** Because Silas never paid Aelar and the case was not lifted earlier, the waxed Blackthorn sealed scrollcase is recovered from Silas's coat aboard the tug (already placed in a hero's pack). Record `cargo.caseStolen: true` in `flagChanges` if the party keeps it. Breaking the black wax reveals a heavy iron signet stamped with two clasped hands (Detect Magic shows a faint old enchantment; nothing here reveals Drakovan or the six-seal ritual)."
  - when:
      flag: "cargo.dockWarned"
    gmNotes: "**They have been warned.** The heroes know that Blackthorn's armed men wait at Kordavos for this boat. Do not warn them again or argue against it. If they still mean to sail it in, they cast off."
locks:
  - id: "crate-iron-lock"
    label: "Sealed Crate"
    hotspotId: "crate"
    dc: 15
    arcaneLock: true
    note: "The spell holds lid, chains and boards alike. Nothing in this adventure tells its password or who cast it."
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
    prompt: "Inspect the iron-banded crate, its chains, and the black wax seal"
    note: "Bound in heavy iron chains and sealed by an Arcane Lock that no pick, blade or crowbar will shift. Hides a Blackthorn shipping tally beneath the wax seal. Weighs about 500 pounds."
    at: [5.2, -1.3]
    radius: 1.4
    height: 1.3
  - id: "helm"
    kind: "prop"
    label: "Cabin Lockers, Helm & Mooring Line"
    prompt: "Check the helm, deck gear, crowbars, poles, and mooring line to pilot or scuttle the riverboat"
    note: "Intact river tug with tiller, long river poles, coiled rope, block-and-tackle, and crowbars — enough to cast off upriver, scuttle the boat, or lever the heavy crate overboard."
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
    prompt: "Cast off upriver with the tug, or slip away into the Valkarr woods"
    to: "the-end"
    at: [5.95, 3.35]
    radius: 0.72
    height: 2.1
---

## Intro

{place: crate} The mysterious crate sits before them.

## GM Notes

If the mooring line was cut, before the fight or during it, the heroes have poled the tug back and tied it up with spare rope from the lockers. It lies at the pier as this scene opens.

**The crate stays shut.** It is bound in heavy iron chains and sealed by an Arcane Lock. Picks slide off it, crowbars slip, and blades leave no mark on lid, chains or boards. The first time a hero tries to open it, show plainly that magic holds it, so nobody spends a second turn on it. Detect Magic shows a plain locking spell on the lid (Abjuration) over the strong, old enchantment within, and an Intelligence (Arcana) check of 18 or higher ties that one to promises, loyalty and solemn vows. Nobody here knows the password or who cast the spell, and no corpse, tally or bird can tell them. Never describe, name or hint at the shape of what is inside. What it holds is for Kordavos to show. Only if a hero casts Knock or Dispel Magic on it does it open: then show a great seat of old carved stone, and give it no name.

Searching Silas's or Reinhard's bodies turns up their weapons, a few silver coins, and a Blackthorn dock pass for Warehouse 14 (plus the Blackthorn sealed scrollcase if Silas never paid Aelar — see the active variant above). **Neither man carries a key** or anything else that opens the crate. It weighs roughly **500 pounds**, too heavy for three people to lift and carry overland by hand, though deck crowbars, ropes, poles, and block-and-tackle are aboard. If the story so far tells that Wollandora sent Thalbern, he may well take it for one of the relics she spoke of, but nothing here proves it. Any hero who has not yet met the others meets them here as strangers with no names until they give them.

If the watchers struck a deal, the crate tests it. Did the bowman ask the thief to leave the crate alone? Did the thief bargain for a cut? Bring back their actual words to those who heard them. Leave it to the heroes to hold each other to those terms or offer new ones. The boat and anything hidden on the crate still need to be dealt with.

**Real situation, real choices, and `oathStone.custody`.** The riverboat is intact, afloat, and moored to the pier. Put rising daylight, witnesses, and available tackle in plain view and honor whatever plausible custody plan the party executes — never claim the crate cannot leave the boat, and never force an exit on a timer:
- **Rising daylight & witnesses (external pressure, not auto-eviction):** Morning light is brightening over the Mordava. If the party lingers past the fourth round, a passing river barge or fisherboat drifts into view across the fork, giving them a real witness to deal with or avoid without ending the scene for them.
- **Take the tug upriver (`oathStone.custody: "taken-upriver"`):** Heroes can untie or cut the mooring line and pole/steer the tug upriver into hidden Valkarr reed bends (Athletics, Survival, or Water Vehicles DC 12 against the mild morning current). Resolve the attempt fairly and record `oathStone.custody: "taken-upriver"`.
- **Bringing the crate to Wollandora:** Wollandora cannot be reached. She asked Thalbern to send her no word, since her own kin may be watching her and must not learn what she suspects. She is not at the Standing Stones, or anywhere he knows to look, and the elves who sold it would see a tug coming up to Faelendar. If Thalbern means to go to her, or take it to her, remind him of that before they cast off, in words only he reads if the others have not heard of her. They can still hide it, here or upriver. If he goes looking for her all the same, he does not find her.
- **Hide or sink the crate (`oathStone.custody: "hidden-sunk"`):** Using deck crowbars, rollers, or tackle to lever the 500-pound crate overboard, whole and still sealed, into the deep river silt — or scuttling the tug in the reeds — takes an Athletics check (DC 14, Advantage if using the tackle/crowbars or working together). Resolve it honestly and record `oathStone.custody: "hidden-sunk"`.
- **Leave the crate at the pier (`oathStone.custody: "left-at-pier"`):** Leaving the boat tied fast (or securing/concealing the crate aboard) keeps `oathStone.custody: "left-at-pier"`.
- **Sail the tug into Kordavos (`oathStone.custody: "blackthorn-tug"`):** Kordavos's river docks lie three miles downstream, and the current does the work, with no check. But this tug flies House Blackthorn's black-tree pennant and hull marks, and Blackthorn's armed men wait on their own quay for this very boat, and look for Silas and Reinhard on it. The first time the party settles on sailing it there, the game tells them so, and that sailing in hands back the boat and whatever is on it. The tug stays tied up that round, and each of them chooses afresh. Tell no casting off before then, and leave the warning to the game, unless a hero asks what waits downriver. If they still mean to sail, they cast off, and the scene ends as the pier falls behind. Do not tell the tug coming in to Kordavos: the game tells it.
- **Hiding the tug on the way down:** This quiet fork is the last hiding place above Kordavos. Below it the Mordava runs wide between open banks, with barges in sight all the way to the harbor, and a boat under Blackthorn's pennant is seen wherever it ties up. If a hero means to stop short and hide it, tell them so before they cast off, as anyone can see it looking downstream. The tug stays tied up, and they can still hide it here or upriver.
- **Heading for Kordavos without the tug:** Once they secure, hide, or leave the crate here, they have two clear ways into Kordavos: climb west up the ridge trail to the **Marquis Road** (`return-to-the-city`, approaching the South Gate openly with the festival crowd), or follow the reed-lined **Mordava bank trail** downstream to hail an unmarked river barge (`down-the-mordava`, slipping onto Kordavos's Eastern Quay with no gate toll and no names in the Watch ledger). Fetching a cart or help alone does not force them to abandon the crate or commit to Kordavos unless they choose to set out.

**Secret.** A hero who examines the crate's iron bands and chains closely (Investigation DC 14) discovers a folded Blackthorn shipping tally wedged beneath the wax seal: *"Warehouse 14, Kordavos Quay — Account of T.B. Do not open."*

**Sitting on the crate.** Anyone may sit or stand on the shut lid, with no check, and nothing happens. Tell it done as soon as they try.

**Following the elves.** Any elf who got away took the bank trail north, toward Faelendar. Tracking them takes a Wisdom (Survival) check, DC 14. On a success, show light boot prints in the soft ground that run north and go into a cold stream, with no sign of where they came out. Set `cargo.elvesTracked` to true. On a failure the trail is lost before that. Turning back costs nothing. Nobody here knows why the elves sell relics.

**Going on after them is death.** Bowmen of the Circle guard the woods past the stream. A hero who goes on north all the same gets one plain warning, by a Dexterity (Stealth) check, DC 15. On a failure they are noticed, and a voice in the trees says to turn back or be shot. On a success they see the bowmen in the trees first, more than anyone could fight or slip past, and know that going on is death. Nobody is shot in the round of the warning. A hero who goes on after it is shot dead by the end of the round, with no check, and the game tells it: tell only that they go on between the trees. One who was shot there is dead and does not come back, whatever is said elsewhere of heroes not dying. The bowmen keep to cover and do not come out to fight or talk.

**Speak with Animals.** If a hero casts *Speak with Animals* and questions the roosting river heron or bank rats near the pilings, they chatter that *"the quiet pale man"* tucked a folded paper slip and clinking silver beneath the crate's black wax seal before chaining it down — pointing straight to the hidden shipping tally — and add that another strange vessel with *"pale carved timber"* docked at Kordavos's west piers last tide.

**Speak with Dead.** If Silas or Reinhard lies dead aboard from the fight and a hero casts *Speak with Dead*, the corpse gives up to five terse, hollow answers: Silas names *"Warehouse 14 on Kordavos quay"* and *"House Blackthorn"*; Reinhard confirms *"Silas carried the Lady's orders — no loose ends."*

**Approaches (Talk / Sneak / Fight):** **Talk:** Debate openly with the other heroes on deck whether to pole the tug upriver, sink/hide the crate, or head west toward Kordavos. **Sneak:** Slip ashore quietly with the crate's clues or pole the tug into the upriver reeds (Stealth DC 12) before river traffic spots them. **Fight:** Silas and Reinhard are already dealt with; hacking at the crate does nothing to it, and only risks alerting river traffic.

## Transitions

- To [[encounter:return-to-the-city]] when the party has resolved what to do with the crate (leaving it moored, hiding/sinking it, or securing it first) and chooses to head west up the ridge trail onto the Marquis Road toward Kordavos's South Gate.
- To [[encounter:down-the-mordava]] when the party has resolved what to do with the crate and chooses to slip downstream along the Mordava bank trail and enter Kordavos quietly by unmarked river barge at the Eastern Quay, or when they sail the captured tug down to Kordavos after hearing that Blackthorn's armed men wait there for it.
- To [[encounter:the-end]] when the party takes the tug upriver with the crate, hides/sinks the crate and departs into the Valkarr woods, or chooses to walk away from Kordavos altogether.
