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
settableFlags: ["crate.custody", "cargo.aground", "cargo.caseStolen", "cargo.elvesTracked"]
transitionRules:
  - to: "return-to-the-city"
    takenWhen:
      judged: { id: "wayOn", equals: "road" }
  # Told that it is hours until dark, they have a round of their own before night comes.
  - to: "nightfall-at-the-pier"
    takenWhen:
      all:
        - judged: { id: "wayOn", equals: "wait" }
        - flag: "cargo.waiting"
        - roundOver: true
  - to: "down-the-mordava"
    takenWhen:
      judged: { id: "wayOn", equals: "river" }
  - to: "the-end"
    takenWhen:
      judged: { id: "wayOn", equals: "away" }
judge:
  questions:
    - id: "wayOn"
      ask: "Where has {hero} chosen to go from here? It is chosen once {hero} says where they or the whole party will go, sets out, or goes along with or after someone who has chosen, whose way is then theirs. A question, a wish to talk it over first, going after the elves, a wish to reach Wollandora, or what another wants for {hero} is no choice. Nor is going anywhere aboard the tug, or wanting to, since it cannot leave here: a hero who tries that has still to choose."
      eachHero: true
      byWord: true
      mostDecide: true
      stays:
        wait: "return-to-the-city"
      from: "they have two clear ways into Kordavos"
      choices:
        road: "To Kordavos up the trail into the woods, to the ridge and the Marquis Road. Kordavos with no way there named is this one too, even alone."
        river: "To Kordavos downstream through the reeds at the water's edge, to hail a barge."
        wait: "Nowhere yet. They stay near the pier, hidden or not, until somebody comes for the crate or night falls. Sleeping in shifts until dark is this too. To stop a while to talk, search, rest or work on the crate, with no word of waiting for anyone, is not."
        away: "Anywhere but Kordavos: into the woods, home, away from the others with Kordavos not named, or off to find Wollandora once told that she cannot be reached."
      offer:
        road: "take the road to Kordavos"
        river: "go down the river to Kordavos"
        wait: "wait and see who comes for the crate"
        away: "leave Kordavos behind"
    - id: "stone"
      ask: "What have the heroes done with the sealed crate? A plan is not yet done, and while the crate is still aboard a boat that floats or lies aground, nothing is."
      from: "honor whatever plausible custody plan the party executes"
      canChange: true
      choices:
        sunk: "It is in the river, sunk or dropped there, or they sank the tug with it aboard."
        ashore: "They got it off the boat and onto land, on the bank or in the woods."
    - id: "unwatched"
      ask: "Have all the heroes here gone to sleep at once, with nobody left awake on watch? If they sleep in shifts, or nobody has said how they sleep, they have not. A hero alone at the pier who sleeps has."
      from: "If everyone sleeps at once, or a hero alone here sleeps, nobody is on watch."
    - id: "trapLaid"
      ask: "Has a hero laid a trip line, a snare or another trap on the trail or by the pier, for whoever comes for the crate? It is laid, and not only planned, and the check for it, if there was one, did not fail."
      from: "lay a trip line or pick a spot for an ambush"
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
        judged: { id: "stone", equals: "sunk" }
      setFlags:
        crate.custody: "hidden-sunk"
    - when:
        judged: { id: "stone", equals: "ashore" }
      setFlags:
        crate.custody: "hidden-ashore"
    # Nobody comes by day, so the round after they settle on waiting is theirs: to rest, or to get ready.
    - when:
        judged: { id: "wayOn", equals: "wait" }
      setFlags:
        cargo.waiting: true
      tells: "Nothing moves on the river or the trail. It is hours yet until dark, and nobody is likely to come in daylight. There is time for a Long Rest, sleeping in shifts, or to choose where to be when somebody comes."
    - when:
        judged: "unwatched"
      setFlags:
        cargo.unwatched: true
    - when:
        judged: "trapLaid"
      setFlags:
        cargo.trapLaid: true
onEnter:
  setFlags:
    cargo.outcome: "held-boat"
    crate.reachedKordavos: false
    crate.custody: "left-at-pier"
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
  # Nobody brought the loose tug in.
  - when:
      flag: "cargo.aground"
    opening: |
      The tug swings round on the current, and its keel grinds into the mud of the shallows by the pier. It leans a little and stops. No pole will shift it now.

      {place: crate} The sealed crate sits where it was, still aboard.
    gmNotes: "**The tug is aground.** It lies fast in the mud beside the pier, near enough to step across, with water knee-deep round it. Nothing the heroes have here will float it again. They can board it, search it and take the crate off it as if it were tied up."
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
    prompt: "Check the helm, deck gear, crowbars, poles, and mooring line, and see what might shift the crate"
    note: "Intact river tug with tiller, long river poles, coiled rope, block-and-tackle, and crowbars — enough to scuttle the boat, or haul the heavy crate ashore or overboard."
    at: [6.2, 1.15]
    radius: 1.3
    height: 1.5
  - id: "sleepInShifts"
    kind: "place"
    label: "Sleep in Shifts"
    prompt: "We take a Long Rest under the trees until dark, sleeping in shifts with someone always on watch"
    note: "A dry hollow behind the bushes, out of sight of the river and the trail. There is time for a Long Rest before dark."
    requires: { flag: "cargo.waiting" }
    at: [-5, 4.3]
    radius: 1.6
    height: 1.4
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
    label: "Slip Away Into the Woods"
    prompt: "Turn away from Kordavos and slip into the Valkarr woods"
    to: "the-end"
    at: [5.95, 3.35]
    radius: 0.72
    height: 2.1
---

## Intro

{place: crate} The mysterious crate sits before them.

## GM Notes

The tug lies at the pier as this scene opens, tied up or aground. If the mooring line was cut and it is tied up, a hero has already brought the tug back and it is tied with spare rope. That was played out in the fight, so do not tell it again, and credit nobody else with it.

**The crate stays shut.** It is bound in heavy iron chains and sealed by an Arcane Lock. Picks slide off it, crowbars slip, and blades leave no mark on lid, chains or boards. The first time a hero tries to open it, show plainly that magic holds it, so nobody spends a second turn on it. Detect Magic shows a plain locking spell on the lid (Abjuration) over the strong, old enchantment within, and an Intelligence (Arcana) check of 18 or higher ties that one to promises, loyalty and solemn vows. Nobody here knows the password or who cast the spell, and no corpse, tally or bird can tell them. No spell, tool or blow opens it in this adventure. Never describe, name or hint at what is inside, its shape or what it is made of. What it holds is for Kordavos to show.

Searching Silas's or Reinhard's bodies turns up their weapons, a few silver coins (plus the Blackthorn sealed scrollcase if Silas never paid Aelar — see the active variant above). **Neither man carries a key** or anything else that opens the crate. It weighs roughly **500 pounds**, too heavy for three people to lift and carry overland by hand, though it can be dragged, and deck crowbars, ropes, poles, and block-and-tackle are aboard. If the story so far tells that Wollandora sent Thalbern, he may well take it for one of the relics she spoke of, but nothing here proves it. Any hero who has not yet met the others meets them here as strangers with no names until they give them.

If the watchers struck a deal, the crate tests it. Did the bowman ask the thief to leave the crate alone? Did the thief bargain for a cut? Bring back their actual words to those who heard them. Leave it to the heroes to hold each other to those terms or offer new ones. The boat and anything hidden on the crate still need to be dealt with.

**Real situation, real choices, and `crate.custody`.** The riverboat is intact, afloat, and moored to the pier. Put the crate's weight, the shallow river and the tackle in plain view and honor whatever plausible custody plan the party executes. Never claim the crate cannot leave the boat, and never force an exit on a timer. House Blackthorn will come for it, and whatever they do here only slows that. Do not tell them so as a fact. Show what gives a hiding place away, and let them judge:
- **Nobody comes by day:** This fork is out of the way, and no boat passes it. Nobody is near to help, to sell them a cart, or to see them. On the main river folk keep out of Blackthorn business, and would not touch a crate with that seal.
- **Taking the tug anywhere:** No hero can. This fork is a maze of shallows, only Silas and Reinhard know the channel, and a Sailor's training is no help with mud that nobody has charted. Say so if a hero asks or looks over the water first. If they cast off all the same, upriver or down, it needs no check: the tug runs aground in the shallows before it has gone its own length. Tell what they did and that the tug is stuck fast by the pier, crate aboard, and set `cargo.aground` to true. The scene goes on. Never tell the tug getting away from here, and never tell them it is stuck before they have tried.
- **Bringing the crate to Wollandora:** Wollandora cannot be reached. She asked Thalbern to send her no word, since her own kin may be watching her and must not learn what she suspects. She is not at the Standing Stones, or anywhere he knows to look, and the crate cannot be carried to her. If Thalbern means to go to her, or take it to her, remind him of that, in words only he reads if the others have not heard of her. They can still hide it here. If he goes looking for her all the same, he does not find her.
- **Drag the crate ashore (`crate.custody: "hidden-ashore"`):** It slides over the gangway with ropes and crowbars, or swings across on the block and tackle: an Athletics check (DC 14, Advantage if using the tackle/crowbars or working together). On a failure it jams and can be tried again. With neither gangway nor tackle it drops into the river beside the pier. Once ashore it can go under bracken or behind a fallen trunk, no farther than a stone's throw, and it leaves drag marks in the soft bank that branches cover only in part.
- **Sink the crate (`crate.custody: "hidden-sunk"`):** Levering the 500-pound crate overboard, whole and still sealed, or scuttling the tug with it aboard, takes an Athletics check (DC 14, Advantage if using the tackle/crowbars or working together). No water here is deep. The crate goes under, but lies where a boat hook could find it, and a scuttled tug leaves its mast and cabin roof showing. Resolve it honestly and record `crate.custody: "hidden-sunk"`.
- **Wait for whoever comes:** They may keep watch here, hidden or in the open, or lie in ambush. Nobody comes in daylight. Once most of them settle on waiting, the game tells them that it is hours until dark, and the round after is theirs to use the day. Never speak of rounds. The scene closes as that round ends. The game tells who comes at nightfall, so tell nobody coming.
- **Resting by day:** There is time for a Long Rest before dark, and nothing disturbs it. Three heroes who sleep in shifts can each sleep six hours and watch for two, and all of them gain the rest. Resting is their choice: tell nobody asleep who has not said so. If everyone sleeps at once, or a hero alone here sleeps, nobody is on watch. Say nothing of what that may cost them.
- **Getting ready:** A hero who does not rest can choose a hiding place, cover the drag marks, lay a trip line or pick a spot for an ambush. Settle it now, with a check where one is needed. What a trap does to those who come is for the next scene.
- **Leave the crate at the pier (`crate.custody: "left-at-pier"`):** Leaving the boat tied fast (or securing/concealing the crate aboard) keeps `crate.custody: "left-at-pier"`.
- **Heading for Kordavos:** Once they secure, hide, or leave the crate here, they have two clear ways into Kordavos: climb west up the ridge trail to the **Marquis Road** (`return-to-the-city`, approaching the South Gate openly with the festival crowd), or follow the reed-lined **Mordava bank trail** downstream to hail an unmarked river barge (`down-the-mordava`, slipping onto Kordavos's Eastern Quay with no gate toll and no names in the Watch ledger). Fetching a cart or help alone does not force them to abandon the crate or commit to Kordavos unless they choose to set out.

**Secret.** A hero who examines the crate's iron bands and chains closely (Investigation DC 14) discovers a folded Blackthorn shipping tally wedged beneath the wax seal: *"Warehouse 14, Kordavos Quay — Account of T.B. Do not open."*

**Sitting on the crate.** Anyone may sit or stand on the shut lid, with no check, and nothing happens. Tell it done as soon as they try.

**Following the elves.** Any elf who got away took the bank trail north, toward Faelendar. Tracking them takes a Wisdom (Survival) check, DC 14. On a success, show light boot prints in the soft ground that run north and go into a cold stream, with no sign of where they came out. Set `cargo.elvesTracked` to true. On a failure the trail is lost before that. Turning back costs nothing. Nobody here knows why the elves sell relics.

**Going on after them is death.** Bowmen of the Circle guard the woods past the stream. A hero who goes on north all the same gets one plain warning, by a Dexterity (Stealth) check, DC 15. On a failure they are noticed, and a voice in the trees says to turn back or be shot. On a success they see the bowmen in the trees first, more than anyone could fight or slip past, and know that going on is death. Nobody is shot in the round of the warning. A hero who goes on after it is shot dead by the end of the round, with no check, and the game tells it: tell only that they go on between the trees. One who was shot there is dead and does not come back, whatever is said elsewhere of heroes not dying. The bowmen keep to cover and do not come out to fight or talk.

**Speak with Animals.** If a hero casts *Speak with Animals* and questions the roosting river heron or bank rats near the pilings, they chatter that *"the quiet pale man"* tucked a folded paper slip and clinking silver beneath the crate's black wax seal before chaining it down — pointing straight to the hidden shipping tally — and add that another strange vessel with *"pale carved timber"* docked at Kordavos's west piers last tide.

**Speak with Dead.** If Silas or Reinhard lies dead aboard from the fight and a hero casts *Speak with Dead*, the corpse gives up to five terse, hollow answers: Silas names *"Warehouse 14 on Kordavos quay"* and *"House Blackthorn"*; Reinhard confirms *"Silas carried the Lady's orders — no loose ends."*

**Approaches (Talk / Sneak / Fight):** **Talk:** Debate openly with the other heroes on deck whether to sink or hide the crate, wait for whoever comes, or head west toward Kordavos. **Sneak:** Slip ashore quietly with the crate's clues and leave as little trace as they can. **Fight:** Silas and Reinhard are already dealt with; hacking at the crate does nothing to it.

## Transitions

- To [[encounter:return-to-the-city]] when the party has resolved what to do with the crate (leaving it moored, hiding/sinking it, or securing it first) and chooses to head west up the ridge trail onto the Marquis Road toward Kordavos's South Gate.
- To [[encounter:nightfall-at-the-pier]] when they wait at the pier to see who comes, and the day has passed.
- To [[encounter:down-the-mordava]] when the party has resolved what to do with the crate and chooses to slip downstream along the Mordava bank trail and enter Kordavos quietly by unmarked river barge at the Eastern Quay.
- To [[encounter:the-end]] when the party turns away from Kordavos altogether, into the Valkarr woods or home, whatever they did with the crate.
