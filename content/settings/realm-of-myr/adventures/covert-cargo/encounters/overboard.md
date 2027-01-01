---
moduleOrder: 10
sceneTitle: "Quiet Pier at Dawn"
sectionTitle: "Section One"
objective: "Recover on the bank and decide what to do now the boat is gone."
id: "overboard"
type: "encounter"
title: "Overboard"
settingId: "realm-of-myr"
adventureId: "covert-cargo"
location: "forest-pier"
landmark: "valkarr-woods/forest-pier"
mode: "exploration"
lighting: "dim"
revive: true
settableFlags: ["cargo.elvesTracked"]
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
      ask: "Where has {hero} chosen to go from here? It is chosen once {hero} says where they or the whole party will go, sets out, or goes along with or after someone who has chosen, whose way is then theirs. A question, a wish to talk it over first, going after the elves, a wish to reach Wollandora, or what another wants for {hero} is no choice."
      eachHero: true
      byWord: true
      mostDecide: true
      from: "Continue this encounter until the heroes settle on their own plan and set out."
      choices:
        road: "To Kordavos up the trail into the woods, to the ridge and the Marquis Road. Kordavos with no way there named is this one too, even alone."
        river: "To Kordavos downstream through the reeds at the water's edge, to hail a barge."
        away: "Anywhere but Kordavos: into hiding in the woods, home, away from the others with Kordavos not named, or off to find Wollandora once told that she cannot be reached."
      offer:
        road: "take the road to Kordavos"
        river: "go down the river to Kordavos"
        away: "leave Kordavos behind"
    - id: "offBoat"
      ask: "Has {hero}, who rode off hidden aboard the tug, left it, over the side or ashore? Meaning to, or getting ready to, is not that yet."
      eachRider: true
      from: "One who would rather be ashore may go over the side at any time and swim back to the others, with no check."
    - id: "foundSlip"
      ask: "Has a hero aboard the tug read the slip tucked under the wax seal of the crate, which names Warehouse 14? Looking the crate over and finding nothing is not that."
      from: "Looking the crate over closely (Investigation or Perception, DC 14) finds a folded slip tucked under its wax seal"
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
  sets:
    - when:
        all:
          - flag: "cargo.stowaway"
          - judged: "foundSlip"
      setFlags:
        cargo.tally: true
stowaways:
  flag: "cargo.stowaway"
  opens: "{hero} keeps still and out of sight. The bank slides away into the mist, and a low voice carries from the tiller."
  ashore: "bank"
onEnter:
  setFlags:
    cargo.outcome: "overboard"
    cargo.lyraWet: true
    oathStone.reachedKordavos: true
    oathStone.custody: "blackthorn-tug"
variants:
  # Lyra went into the river in an earlier round, so her plunge is told already.
  - when:
      flag: "cargo.lyraOut"
    opening: |
      {sound: rope} The cut mooring line trails from the pier. The boat is gone into the mist toward Kordavos, the crate aboard.

      {actor: 1749159962941} Lyra is out of the river, soaked and shivering.

      {place: pierEnd} The pier lantern swings over empty water.
  - when:
      flag: "cargo.lineCut"
    gmNotes: "**The tug was cut loose.** The mooring line was cut before the fight, and the current took the tug with the crate and both men. Any elf still aboard is put ashore far down the bank, does not come back here, and leaves no tracks here to follow."
  - when:
      flag: "cargo.stowaway"
    gmNotes: "**Gone with the tug.** A hero who was hidden aboard as the tug left was searched for and not found, and is still on it. Whatever these notes say of everyone being on the bank, that hero is not there. Nobody ashore can see, hear or reach them, and the others know only that they are not here. What happens aboard is told to that hero alone, in the same rounds. Silas and Reinhard, whichever of them is still aboard, believe nobody else is. There is low talk at the tiller: the crate goes to Warehouse 14 on Kordavos Quay, those are the Lady's orders, and nobody is to open it. Looking the crate over closely (Investigation or Perception, DC 14) finds a folded slip tucked under its wax seal: *'Warehouse 14, Kordavos Quay. Account of T.B. Do not open.'* One who would rather be ashore may go over the side at any time and swim back to the others, with no check. A hero who attacks or makes a noise is found out. The men close in to heave them over the rail, and a Strength (Athletics) or Dexterity (Acrobatics) check, DC 14, keeps them aboard and out of reach until the quay. On a failure they go into the river and swim back to the others. Do not tell the tug coming in to Kordavos: the game tells it."
hotspots:
  - id: "pierEnd"
    kind: "prop"
    label: "Empty Gangway & Lantern"
    prompt: "Look out from the end of the empty gangway where the pier lantern swings over the mist"
    note: "The severed mooring line trails into the dark current; the tug has already drifted downstream toward Kordavos's docks."
    at: [2.85, 5.6]
    radius: 1.8
    height: 1.8
  - id: "trail"
    kind: "exit"
    label: "Trail to the Marquis Road"
    prompt: "Climb the bank trail through the woods toward the Marquis Road and Kordavos's South Gate"
    note: "The wooded bank trail leading three miles west to join the Marquis Road and Kordavos's South Gate."
    to: "return-to-the-city"
    at: [-4.6, 20.0]
    radius: 2.2
    height: 2.2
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
    label: "Deeper Into the Woods"
    prompt: "Turn away from the road to Kordavos and slip into the dark Valkarr woods"
    note: "Abandons the pursuit of the riverboat and melts back into the forest."
    to: "the-end"
    at: [-12.0, 38.0]
    radius: 2.4
    height: 2.4
---

## Intro

{actor: 1749159962941, sound: splash} Lyra plunges into the black, cold river, then breaks the surface gasping.

{sound: rope} The cut mooring line slides off the pier. The boat drifts into the mist toward Kordavos, the crate aboard.

{actor: 1749159962941} She hauls herself onto the bank by the empty gangway, soaked and shivering.

{place: pierEnd} The pier lantern swings over empty water.

## GM Notes

The tug is gone downstream and out of sight in the mist with the crate and whoever of Silas and Reinhard got away on it, bound for Kordavos and their Blackthorn masters. Once the boat departs, it does not come back and the party cannot catch it — not on foot along the bank, not by swimming, and not by racing downriver. If anyone tries to chase it along the river, make clear that the current has already carried the tug far out of reach.

Lyra is out of the water and in no danger of drowning. She is soaked, cold and bruised. Her oilskin-wrapped spellbook and pack survive the plunge—water-logged and swollen along the page edges, yet still legible once dried. If her hands were bound she needs help or a sharp edge to free them.

Poppen and Thalbern each saw her go into the river from wherever they stood on the bank or pier — or, if either had boarded the tug during the fight, scrambled or leapt back onto the gangway or bank as the tug pulled away. If either is still in his hiding place, coming out to help her leaves him plainly seen by her and by the other watcher, with no check needed; if either already showed himself or boarded the boat during the fight, he stands out in the open on the pier or bank rather than back in cover. The mist lies on the river, not the bank: those who stand together on the pier see each other plainly. Lyra is out of the water when the scene opens and stays out unless she goes back in. This is often where the three first speak. Keep any earlier introductions. A watcher who saw the other before can recognize him by his bow or waistcoat. Finding someone still concealed takes a Perception check, DC 15. Give the sighting only to the observer.

If the watchers made a bargain, what did each see the other do when the scholar went over? Give each a chance to call in a favor or challenge a broken promise before they choose a road. Lyra knows nothing of a private deal unless told.

Thalbern carries herbs and clean linen. Dressing a wound restores no hit points, as SRD 5.2.1 has it: a Wisdom (Medicine) check, DC 10, stabilizes a hero at 0 hit points, and a failed one leaves the hero dying. Hit points come back only by magic, as Thalbern's Cure Wounds, or by a rest.

Lyra knows what she learned from her own inspection, that the two men meant to silence her, and that the boat was bound for Kordavos. Thalbern knows a boat carrying relics from the elven vaults of the Valkarr woods has just gone downriver, and that Wollandora told him about them. Poppen knows only what he saw and overheard.

Kordavos lies three miles west along the river, where Blackthorn's river watch already holds the private quays — and with the tug gone downstream into the mist, there is no boat left at this pier. The wooded ridge trail west climbs up to join the Marquis Road toward Kordavos's South Gate (`return-to-the-city`), the reed-lined Mordava bank trail downstream lets them hail an unmarked river barge to slip onto Kordavos's Eastern Quay without passing the Watch gate (`down-the-mordava`), and the deeper Valkarr woods offer cover if the heroes decide not to pursue (`the-end`). Continue this encounter until the heroes settle on their own plan and set out.

**No word to Wollandora.** Wollandora cannot be reached. She asked Thalbern to follow the relics, into Kordavos if they go there, and to send her no word, since her own kin may be watching her and must not learn what she suspects. She is not at the Standing Stones, or anywhere he knows to look. If Thalbern means to go and tell her, remind him of that before he sets out, in words only he reads if the others have not heard of her. If he goes looking for her all the same, he does not find her.

**Following the elves.** Any elf who got away took the bank trail north, toward Faelendar. Tracking them takes a Wisdom (Survival) check, DC 14. On a success, show light boot prints in the soft ground that run north and go into a cold stream, with no sign of where they came out. Set `cargo.elvesTracked` to true. On a failure the trail is lost before that. Turning back costs nothing. Nobody here knows why the elves sell relics.

**Going on after them is death.** Bowmen of the Circle guard the woods past the stream. A hero who goes on north all the same gets one plain warning, by a Dexterity (Stealth) check, DC 15. On a failure they are noticed, and a voice in the trees says to turn back or be shot. On a success they see the bowmen in the trees first, more than anyone could fight or slip past, and know that going on is death. Nobody is shot in the round of the warning. A hero who goes on after it is shot dead by the end of the round, with no check, and the game tells it: tell only that they go on between the trees. One who was shot there is dead and does not come back, whatever is said elsewhere of heroes not dying. The bowmen keep to cover and do not come out to fight or talk.

**Speak with Animals.** If a hero casts *Speak with Animals* and questions the river otters, marsh frogs, or bank owls watching the water, they report that the tug floated straight down the quiet fork toward Kordavos's western docks — where a pale elven ship lies moored — while the two quiet elves slipped away north along the bank trail without leaving an ambush behind.

**Speak with Dead.** If Silas or Reinhard fell on the pier or bank before the boat cast off and a hero casts *Speak with Dead* on the corpse, it gives up to five terse, hollow answers: Silas names *"Warehouse 14 on Kordavos quay"* and *"House Blackthorn"*; Reinhard confirms *"Silas carried the Lady's orders — no witnesses aboard."*

**Approaches (Talk / Sneak / Fight):** **Talk:** Call softly to any fellow survivor along the reeds to trade what each saw aboard the barge before choosing a road. **Sneak:** Keep low in the dark riverbank brush (Stealth DC 12) to slip toward the woodland road unseen by any remaining smugglers. **Fight:** The barge has already drifted out of reach; lashing out here only draws river scavengers or wastes strength best saved for Kordavos.

## Transitions

- To [[encounter:return-to-the-city]] when the heroes choose to head west up the ridge trail toward the Marquis Road and Kordavos's South Gate.
- To [[encounter:down-the-mordava]] when the heroes choose to follow the reed-lined Mordava bank trail downstream and enter Kordavos quietly by unmarked river barge at the Eastern Quay.
- To [[encounter:the-end]] when the heroes choose to go into hiding, turn away from Kordavos, or part ways in the woods.
