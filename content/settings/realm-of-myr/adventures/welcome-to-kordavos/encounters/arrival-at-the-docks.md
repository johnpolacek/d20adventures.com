---
moduleOrder: 10
sceneTitle: "The Docks"
sectionTitle: "The Investigation"
objective: "Ask the dockworkers about the missing shipment and any sign of Joran."
id: "arrival-at-the-docks"
type: "encounter"
title: "Arrival at the Docks"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "the-quay"
landmark: "kordavos/the-quay"
mode: "exploration"
lighting: "sunlight"
hotspots:
  - id: "quay"
    kind: "place"
    label: "Harbor Quay"
    prompt: "Survey the bustling harbor quay and watch who is moving crates"
    note: "Busy dockside where Loric Windrider oversees cargo unloaded from river tugs and elven vessels."
    at: [1.0, 8.0]
    radius: 2.2
    height: 1.8
  - id: "cargo"
    kind: "prop"
    label: "Elven Cargo Crates"
    prompt: "Inspect the crates of Faelendar silk and wine stacked along the pier"
    note: "Imported elven goods bound for the Blackthorn warehouses — a clue to what else came off the ships."
    at: [12.6, 7.0]
    radius: 2.0
    height: 1.8
  - id: "gangway"
    kind: "place"
    label: "Ship Gangway"
    prompt: "Look up the gangway toward the elven ship moored at the quay"
    note: "The timber gangway leading aboard the moored ship; wharf rats and gulls gather beneath the pilings."
    at: [6.0, 0.9]
    radius: 2.0
    height: 2.0
  - id: "warehouse14"
    kind: "exit"
    label: "Warehouse 14"
    prompt: "Head down the shadowed end of the quay toward Warehouse 14"
    note: "Four too-alert men in dockhand clothes watch the shed door where Blackthorn goods are held."
    to: "mystery-cargo"
    at: [-18.6, 10.0]
    radius: 2.4
    height: 2.6
  - id: "street"
    kind: "exit"
    label: "Back to the Silver Serpent"
    prompt: "Step off the quay toward the dockside street to regroup at the Silver Serpent Tavern"
    note: "Withdraws from the docks before approaching Warehouse 14 to ask around or regroup at the Silver Serpent Tavern."
    to: "the-silver-serpent-tavern"
    at: [10.5, 21.0]
    radius: 2.4
    height: 2.2
variants:
  - when:
      flag: { id: "crate.reachedKordavos", equals: false }
    gmNotes: "**Crate Lost Upriver (active world state):** Loric has seen no river tug come down the Mordava; instead, Blackthorn men have been asking along the docks after a tug that never arrived."
  - when:
      flag: "crate.late"
    gmNotes: "**The crate came this morning (active world state):** In place of first light yesterday and the two men who brought it, for the same check or coins, Loric says the tug was a day late. It came in before sunrise today, with eight Blackthorn men at the poles, filthy and swearing. They had been up the Mordava all night to fetch one chained crate. They took it to Warehouse 14 on a cart and went home to bed. He does not know who had it before them, and says he would not want to be that man."
  - when:
      all:
        - flag: "crate.late"
        - flag: { id: "crate.custody", equals: "hidden-sunk" }
    gmNotes: "Loric adds that river water ran out of the crate all the way up the quay. The trail of it has not dried."
  - when:
      all:
        - flag: "crate.late"
        - flag: { id: "crate.custody", equals: "hidden-ashore" }
    gmNotes: "Loric adds that there were pine needles and black forest mud all over the crate, as if it had been dragged through a wood."
  - when:
      flag: "cargo.waited"
    gmNotes: "Eight Blackthorn men brought the river crate in, and not two. Loric names none of them."
  - when:
      all:
        - flag: "crate.late"
        - flag: "cargo.menBeaten"
    gmNotes: "These were the second eight. Loric adds that another lot went up by the trail the night before and came back beaten, or not at all. He would like to shake the hand of whoever did that, and never to be seen doing it."
# A hero who rode in hidden on the tug has seen this quay before.
recalls:
  boat: "{hero} has seen this quay before, from behind a stack of cargo. The low grey shed set back from the others is the one marked 14. The sealed crate went in there."
npcs:
  - id: "loric-windrider"
    side: "none"
    behavior: "Gruff but fair. He’s a hard worker and expects the same from others. Deeply loyal to his friends."
    limits:
      - "Never sends the party away from the docks or toward the Lower Districts."
      - "Never volunteers the river delivery details after a failed Persuasion or Intimidation check — a failed check keeps him tight-lipped until another hero succeeds, pays coin, or invokes Elara."
  - id: "tor-marros"
    side: "none"
    behavior: "Huge, slow-spoken dock hand. Backs Loric and bristles at anyone who pushes him."
    limits:
      - "Never swings first."
  - id: "petra-velan"
    side: "none"
    behavior: "Sharp-eyed dock hand with a pipe and a limp. Wary of the guard and the noble houses, but talks to anyone Loric trusts."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1726345480155"
---

## Intro

The adventurers reach the busy docks of Kordavos. Gulls cry, and dockworkers haul crates between the ships.

{actor: loric-windrider} A grizzled dockworker in a leather apron sets down a crate and eyes them warily.

## GM Notes

The goal here is to find information about the missing shipment or Joran. The dockworkers are wary of the city guard and noble families, so characters should use **Persuasion**, **Intimidation**, or perhaps a bribe to get them talking.

### Finding Loric

The grizzled veteran is **Loric Windrider**. He is the foreman of this section of the docks. If approached respectfully, or if the players mention Elara, he may open up.

**Checks:**
- **DC 10 Insight:** Players notice Loric is glancing nervously toward a smaller, guarded warehouse down the pier.
- **DC 15 Persuasion:** Loric admits he saw Blackthorn men securing what remained of a shipment from the elven ship after a theft on the quay.
- **DC 10 Persuasion, or a few coins:** Only if the river crate arrived, Loric mentions a river tug that came down the Mordava at first light yesterday, low in the water for a single chained crate. Two Blackthorn men brought it in, a big soldier and a lean, quiet one the others called Silas. Their sealed orders named Warehouse 14. Mention only surviving crew. This was a separate shipment.

### Loric's Tale

Loric lowers his voice, leaning in. "That shipment you're asking about? Someone cut the seals on the elven goods. Right here on the quay. A few of the Blackthorn's 'specialists'—rough types, not regular dockhands—moved it to Warehouse 14. They seemed... anxious. Like they were hiding something more than just elven silk."

He points a calloused finger toward an inconspicuous storage shed tucked away behind larger buildings. "They're still there. Watching. Best be careful."

**What the docks know.** Loric and his crew know only these.
- Silverhand is a smuggler who works the Black Market in the Lower Districts. He has not been seen on these piers.
- None of them know Joran Antonov.
- Cowl-wearers have come round at night asking after the shipment. Loric sent them off.
- No watch patrols this end of the quay.
- **Inspecting stacked crates on the pier.** The crates stacked openly on the quay hold ordinary Faelendar trade goods (bolts of silk, dried herbs, sealed wine casks) with unbroken wax seals and no sign of prying; the surviving cargo is already locked inside Warehouse 14.

**Warehouse 14.** A few men in dockhand clothes idle by its door, too alert for dockhands. If the river crate was lost, or Silas and Reinhard both died at the pier, they are Alaric and his three hired blades. Otherwise they are Alaric and whichever of Silas and Reinhard lived. Nothing can be learned of the shed from outside. A hero who sneaks up or creates a distraction reaches the door with the rest of the party, and the watchers are met in the next scene. A hero who walks up to them openly, to talk or to threaten, brings the whole party to the door: close the scene at that round's end with no word from the watchers, who answer in the next scene.

**Moving on early.** The street to the Lower Districts runs along this quay. A hero who heads for it, or for anywhere else, does not leave the docks in this scene. The press of porters slows them, and the others catch up. Loric and his crew never send the party away from the docks or toward the Lower Districts. A hero who turns away before Loric names the shed hears it from Petra as they pass: "Ask at Warehouse 14 first. Whatever you're after came through there."

**Pace.** Give the party space to question Loric, Tor, and Petra, inspect the crates, or scout the perimeter without cutting them off on a timer. Transition to `mystery-cargo` once they head toward Warehouse 14, or back to `the-silver-serpent-tavern` if they withdraw to regroup.

**Speak with Animals.** Harbor gulls on the pilings or wharf rats beneath the crates tell a hero under *Speak with Animals* that *"dark-hooded tall ones"* crept around Warehouse 14 after moonrise and smelled of *"sour vinegar and burnt iron"* down by the elven ship *Star of Faelendar*.

**Approaches (Talk / Sneak / Fight):** **Talk:** Question Loric, Tor, and Petra plainly (Persuasion DC 15 for the Faelendar diversion, or DC 10 / a few coins for the river tug to Warehouse 14; none of them know Joran Antonov). **Sneak:** Slip along the stacked cargo crates (Stealth DC 13) to scout Warehouse 14's perimeter unseen before committing. **Fight:** Picking a brawl with ordinary dockworkers yields no leads and alerts Alaric's men inside Warehouse 14.

## Transitions

- To [[encounter:mystery-cargo]] when the players head down the quay toward Warehouse 14.
- To [[encounter:the-silver-serpent-tavern]] when the party withdraws from the docks before approaching Warehouse 14 to regroup and ask around at the Silver Serpent Tavern.
