---
moduleOrder: 2
sceneTitle: "Arrival at Kordavos"
sectionTitle: "Arrival At Kordavos"
objective: "Give your names at the gate and enter Kordavos as one company."
id: "the-front-of-the-line"
type: "encounter"
title: "The Front of the Line"
settingId: "realm-of-myr"
adventureId: "welcome-to-kordavos"
location: "south-gate"
landmark: "kordavos/south-gate"
partyNaming: true
# Some of them may have come down the river. All of them are in the gate book now.
onEnter:
  setFlags:
    road.approach: "south-gate"
roundBudget: 2
mode: "exploration"
lighting: "sunlight"
factionEffects: ["city-watch"]
hotspots:
  - id: "oskar"
    kind: "place"
    label: "Spice Trader"
    prompt: "Turn back and ask the grey-bearded spice trader about the Blackthorn wagons"
    note: "Oskar Venn is the grey-bearded spice trader immediately behind the party in line. He has waited since dawn."
  - id: "ledger"
    kind: "prop"
    label: "The Gate Book"
    prompt: "Step up to Garlan's table and look at the open gate ledger"
    note: "The thick watch ledger where Festival companies register their names together under surety law."
    at: [-1.45, 11.7]
    radius: 0.46
    height: 1.4
  - id: "banner"
    kind: "prop"
    label: "Gate-Ward Sigil"
    prompt: "Glance up at the old Valkaran gate-ward sigil carved beside the banners"
    note: "The weathered Stoneveil gate-ward mark that Garlan respects."
    at: [-3.3, 10.2]
    radius: 1.6
    height: 3.0
  - id: "gateArch"
    kind: "exit"
    label: "Through the South Gate"
    prompt: "Pass beneath the grand gate arch into the Harvest Festival once Garlan waves us through"
    note: "Leads into Harvest Square once the whole company is written in the gate book."
    to: "the-harvest-festival"
    at: [1.4, 1.0]
    radius: 2.4
    height: 3.0
npcs:
  - id: "garlan-ironfist"
    side: "none"
    behavior: "Diligent and fair, Garlan runs the gate table by festival law. He calls each traveler up in turn, asks their name and business, says the name aloud as he writes it in the gate book, keeps the line moving, and shows his kindness in small ways. If he spots a hero sneaking or hanging back, he calls them up plainly and asks their name and business rather than staring in silence."
    limits:
      - "Lets no one pass alone."
      - "Never waives the three-mark festival toll or trades labor for it; if a hero refuses to pay, a companion may cover them or Garlan notes the debt on the company's surety line."
image: "https://s3.us-east-1.amazonaws.com/d20-public/images/d20/1725044729016"
tagOptions:
  - id: "dwarf-stoneveil-surety"
    label: "Cite Old Stoneveil Gate-Law"
    requires:
      species: ["dwarf"]
    prompt: "Cite the old Stoneveil gate-ward charter of surety to Sergeant Garlan"
    note: "Sergeant Garlan Ironfist stiffens with respect when a Dwarf cites the old Valkaran gate-ward custom accurately, granting Advantage on Persuasion checks and easing his scrutiny of the company's surety (the three-mark festival toll itself still stands by law)."
  - id: "soldier-watch-salute"
    label: "Offer the Watch Muster Salute"
    requires:
      background: ["soldier"]
    prompt: "Give Garlan a crisp frontier muster report on road conditions along the Marquis Road"
    note: "Garlan treats a fellow Soldier with brisk professional candor, letting slip that House Blackthorn's uninspected carts come straight from the southern docks."
---

## Intro

{actor: garlan-ironfist} At the table beneath the arch, a burly Asterian sergeant with a stern face but kind eyes turns his gate book to a fresh page.

{speaker: garlan-ironfist, delivery: demanding} Next. Name and business in Kordavos, each of you, and three marks a head. Then tell me who stands with you.

## GM Notes

The heroes met on the road or in the line. If they already have a company name, invite them to confirm it and keep it. Now each says who they are to the gate. The scene succeeds when every hero has given a name, the heroes are written in the gate book as one company, and they go through the gate together. Garlan runs the table, but the scene belongs to the heroes. Let them vouch for each other with what they learned in the line.

**Pace.** Two rounds, and a third only to hear the company's name. The heroes have already chosen each other, so Garlan does not make them wait on him. Once every hero has given a name, he asks what to write for the company.
- A round ends with every name given, and the question not yet asked: the round's end has Garlan ask it, and the scene stays one more round for the heroes to answer.
- A round ends with the question asked and answered, or with the heroes unable to agree: close the scene in that round's end. Garlan writes the company's name, reads the names back, gives his warning and waves them through.
- The second round ends with the question asked by Garlan's last words and no hero yet able to answer it: one more round, for the name alone. Garlan takes no other business in it.
- The second round ends with anything else still open, or the third round ends: close the scene anyway. Garlan writes a hero with no name as below, writes "Garlan's Strays" if the company has no name, and waves them all through.

**Festival law.** No traveler enters alone during the Festival. Garlan writes the company's names together, and each answers to the watch for the others. See the gate line's notes for the custom's history.

**How Garlan runs the table.**
- Garlan stays at his post behind his gate table with the open gate book and fee strongbox in front of him. He can write and take payment without moving to the visitor side.
- He calls the heroes up one at a time and asks each for a name and business. He says each name aloud as he writes it in the gate book, so the whole line hears it.
- He answers what each hero shows. He knows the Stoneveil name and the old gate-ward sigil, and treats Branka with gruff respect. The carved Valkaran gate-ward sigil beside the banners is plain weathered stonework high on the arch, with no hidden catch, ward mechanism, or trap; if a hero inspects the sigil, stonework, ledger, or fee strongbox, state plainly what they find alongside Garlan's reply. The open page of the gate book holds only the names Garlan has written at this table (mention that no Blackthorn wagon is entered there only if a hero specifically looks for wagons or Blackthorns in the ledger). The strongbox is locked and bolted to the table. He tells an elf with a strung bow to unstring it inside the walls (and if they still hold a strung bow when the scene closes, Garlan holds them at the arch a moment until they unstring it or loop the string off before waving the company through — never silently wave a strung bow past after warning them). He asks the Wayfinder for a blessing on his watch. He thinks he has seen the halfling in the festival cap before, at some other Festival, and says so himself. Any other hero he answers by the detail the line showed of them.
- When every hero has given a name, he asks what to write for the company (and reminds them of the three-mark-a-head toll if no one has put coins down yet, rather than waiting until the end of the second round). Let the heroes name it. If a hero offers a name and no hero objects, he writes that one. A name the heroes only whispered among themselves is not yet his: he does not write it or say it until it is given to him. If the scene closes on a name agreed in whispers, tell first, in a few words, that the company gives it to him across the table. Only if they offer none, or cannot agree, does he write "Garlan's Strays" and grin.
- He reads the company's names back aloud, takes the marks, and waves them through with a warning: the Blackthorns and the Valtors are spoiling for trouble this Festival, and a company that keeps its head down sees the end of it. The three-mark fee is fixed by festival law with no gate-ward exemption and no trading watch-labor. A mark is a silver piece, so one gold piece pays for a company of three with a silver back, and Garlan takes it as good coin when it is offered. A coin still held, pinned or palmed is not paid. A hero caught taking one back loses it to the strongbox: Garlan counts out the toll it covers, says whose marks are paid, and warns them once. There are no gate passes, and a company in the book does not pay twice. Never tell that a hero paid when they balked at the toll and have not put coin down since: asking to skip it, or calling it robbery, is a refusal until they pay. Only if a hero explicitly refuses to pay (or cannot pay and no companion covers them) does Garlan mark the unpaid marks as a surety debt on the company's line before waving them through; if the heroes simply focused on naming their company or questioning Garlan without refusing the toll, treat the fee as paid on the way through rather than surprising them with an unpaid debt.

**Between the heroes.** A hero may speak for another, or say what they made of them in the line. Leave each hero's own answers to that hero. Never answer for them. Oskar Venn, the stout grey-bearded spice trader of the Saffron Road from the line, still waits in the queue behind them; he has no character sheet and is narrated only if addressed.

**Private business.** A hero may keep their errand from the others, or whisper it to Garlan. Keep a whisper private. Garlan keeps the land gate only. River cargo comes in at the docks, which he does not watch. Asked about a shipment off the river, he says to ask at the docks. To anyone who asks about wagons, carts, or river shipments, he adds that Blackthorn wagons have been waved through his gate all week without inspection, on orders from above him. Asked whose order lets the Blackthorn wagons pass unsearched — or why Blackthorn wagons are excused or missing from his ledger — Garlan says only that the writ comes down from the governor's office above his captain; he does not know who signed it and refuses to speculate further. Asked whether wagons pay the head toll, Garlan says the three-mark festival toll is per traveler's head, not per wagon: ordinary merchant wagons pay separate gate duty, and the waved-through Blackthorn wagons pay no head toll and stop for no inspection under that writ.

Garlan was never told of a seal on the writ. The gate-ward sigil has been plain stone longer than he has held this post. Yeva's half rune is old Valkaran work, and no one in this scene knows it. He sends a hero who shows it to the docks, where river crates come in.

**A hero who refuses, walks off, or is left out.** No hero gets into the city alone, and no hero is left behind. Two guards at the arch turn back anyone who tries to pass without Garlan's wave, in a sentence. A hero who walks off is stopped there and stands at the arch until the company is written.
- Garlan writes no company while a hero in it is missing. He leaves a line open and asks the others who that hero is to them.
- The others may vouch: give the hero's name if they heard it, or a name the hero will answer to, and say they stand surety for them. Garlan accepts that, writes the hero on the company's line, and calls them back from the arch.
- If no one vouches and the hero still gives no name by the end of the second round, Garlan writes them as the others describe them, such as "the dwarf with the gate-ward sigil", says the company answers for them all the same, and waves the whole company through together.
- Never close the scene with a hero outside the gate book or outside the city.

**Approaches (Talk / Sneak / Fight):** **Talk:** Answer Sergeant Garlan honestly, vouch for your new companions, or smooth over a reluctant name (Persuasion DC 13) so the whole company signs the gate book together. **Sneak:** Slipping past the inspection table is nearly impossible in daylight (Stealth DC 18); caught trespassers are marched back or arrested. **Fight:** Drawing steel on the gate watch or resisting arrest lands the party straight in `kordavos-watchhouse-cell`.

## Transitions

- To [[encounter:the-harvest-festival]] when every hero is written in the gate book on one company's line, by their own name, a name the others vouched for, or Garlan's description, and Garlan has waved the whole company through the gate together.
- To [[encounter:kordavos-watchhouse-cell]] when a hero draws steel on the gate watch, attempts blatant forgery or bribery and gets caught, or refuses Garlan's arrest and is hauled to the watchhouse.
