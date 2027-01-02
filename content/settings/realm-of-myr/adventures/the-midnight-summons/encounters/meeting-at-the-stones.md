---
moduleOrder: 5
sceneTitle: "Path Through The Dark Forest"
sectionTitle: "Journey to the Standing Stones"
objective: "Hear why Wollandora called you here, and decide whether to help her."
id: "meeting-at-the-stones"
type: "encounter"
title: "Meeting at the Stones"
settingId: "realm-of-myr"
location: "old-standing-stones"
adventureId: "the-midnight-summons"
landmark: "valkarr-woods/standing-stones"
lighting: "dim"
npcs:
  - id: "wollandora"
    side: "party"
    behavior: "Concerned about the missing relics, focused on getting Thalbern to investigate in the city."
    initialInitiative: 1
image: "https://d20-public.s3.us-east-1.amazonaws.com/images/settings/realm-of-myr/the-midnight-summons/meeting-at-the-stones.png"
hotspots:
  - id: "tallStone"
    kind: "prop"
    label: "Central Standing Stone"
    prompt: "Inspect the weathered central standing stone for ancient carvings"
    note: "The tallest of the ancient Valkaran menhirs, its mossy granite worn by centuries of rain."
    at: [-3.0, 0.4]
    radius: 2.0
    height: 2.6
  - id: "riverbank"
    kind: "place"
    label: "Mordava Riverbank"
    prompt: "Look down toward the dark waters of the Mordava flowing toward Kordavos"
    note: "The quiet slope running down to the Mordava, whose current runs south toward the city."
    at: [4.0, -3.5]
    radius: 2.2
    height: 1.6
tagOptions:
  - id: "acolyte-valkaran-liturgy"
    label: "Invoke the Old Standing Rite"
    requires:
      background: ["acolyte", "sage"]
    prompt: "Trace the weathered Valkaran star-cut on the central menhir and ask Wollandora who broke the old oath"
    note: "An Acolyte or Sage recognizes the standing stones' pre-Imperial dedication; Wollandora speaks more plainly about the Covenant's interest in Valkaran relics."
onEnter:
  setFlags:
    summons.reachedStones: true
transitionRules:
  - to: "back-home"
    takenWhen:
      any:
        - attacked: "wollandora"
        - all:
            - judged: { id: "missionChoice", equals: "refuse" }
            - roundOver: true
  - to: "preparing-for-the-city"
    takenWhen:
      all:
        - judged: { id: "missionChoice", equals: "accept" }
        - roundOver: true
judge:
  questions:
    - id: "missionChoice"
      ask: "After Wollandora has explained the stolen Valkaran relics and asked Thalbern to watch the smugglers' pier and follow the relics into Kordavos, what has Thalbern answered? Asking questions, inspecting the stones, casting a spell, or making a conditional offer that demands coin, healing, a boat, a relic, or her staff ('I will go only if you pay/heal/give me...') is NOT an acceptance: answer 'not yet' until he accepts on her terms or refuses."
      from: "when Thalbern accepts the mission (whether he heads straight down the wooded west bank toward the pier or stops briefly by his cottage to grab his wrapped kit before the pre-dawn rendezvous)"
      byWord: true
      choices:
        accept: "Thalbern accepted Wollandora's mission unconditionally (including heading straight down the west bank for the pier, or stopping briefly by his cottage to grab his kit on the way)."
        refuse: "Thalbern refused Wollandora's mission, walked away home without accepting, or threatened or drew weapons on Wollandora."
  sets:
    - when:
        attacked: "wollandora"
      setFlags:
        summons.turnedOnWollandora: true
---

## Intro

{place: stones} Moonlight silvers the ancient Standing Stones.

{speaker: wollandora, to: thalbern, delivery: soft, gesture: greet} Thalbern. The forest is grateful you are here.

{actor: wollandora, target: thalbern} The elf's green eyes are kind, but troubled.

## GM Notes

Wollandora explains the situation once, on her first turn, before anything else. If Thalbern has asked about the relics, the boat, Kordavos, or the Standing Stones already, she explains first and then answers briefly what her explanation left out. She says: "Valkaran relics were stolen from the elves' vaults. Before dawn, a Valkaran boat crewed by Faelendar elves will slip downriver toward Kordavos." She nods toward the river. "Unseen boats moor at the old smugglers' pier on the quiet fork just before first light. Watch it, learn who buys, and follow the relics, into the city if they go there. Send me no word. I may be watched, and my kin must not learn what I suspect. Will you go?"

Once she has said this she does not say it again, and does not ask again whether he will go; she waits for his answer.

If Thalbern asks about the relics, the boat, or Kordavos, Wollandora answers him right here, in a short line or two, and tells each thing once. The relics are ancient Valkaran artifacts, deeply connected to the history and spirit of the Valkarr Forest. They could hold forgotten lore or secret untapped powers. Among them are a great seat of carved stone, too heavy for one man to lift, and a small key older than the Empire. The elves have kept them safe for centuries, to maintain the balance of the forest. She can allude to the rise of powerful figures in the human city who have little respect for the old ways or the forest. Somehow the elves have been drawn into the tangled politics and the relics have been stolen. She fears some of her own kin in Faelendar are selling them, and she does not know who. Asked about the Standing Stones themselves or who visits them, she says the stones are older than Kordavos — raised by the first Valkaran oath-watchers — and ordinarily only forest druids come here. Asked for the quietest route to the smugglers' pier on foot, she tells him to keep off the king's road and follow the wooded west bank of the Mordava down to the quiet fork three miles above the city. If he has not yet given his answer, she then waits for it.

Wollandora should NOT offer any transportation, boats, or assistance beyond information.

**No way to reach her.** Her charge is the whole errand, the pier and then the city if the relics go there. It is not to report back. Some in Faelendar may be watching her, and she does not want them to know that she suspects them. After tonight Thalbern cannot reach her: no messenger, no meeting place, and nobody waiting at the stones. If he asks how to send word, or where to bring what he finds, she tells him so in a line. He must judge for himself how to keep a relic out of the wrong hands. She cannot say when they will meet again.

**Payment, healing, or collateral.** Wollandora carries no coin, has no deeper healing left after the trail, will not hand over her staff, and cannot promise away Valkaran relics that belong to the forest. If Thalbern demands payment, healing, a relic, or her staff, she refuses plainly in a line and waits for his answer. **Do not treat a conditional offer ("I'll go only if you pay/heal me") as accepting the mission** once she refuses his terms — stay in this scene so the player can decide whether Thalbern accepts on her terms or refuses. Never decide Thalbern's acceptance for him.

If she found Thalbern hurt on the trail, she has already checked his wounds and said so there. She does not say it again here.

**Inspecting the Stones.** The standing stones are a quiet, ancient meeting place, not the site of the theft. If Thalbern inspects the central menhir or the clearing, he sees only rain-worn granite, moss, and a faint Valkaran star-cut — no fresh tracks or left-behind clues.

**Speak with Animals.** If Thalbern casts *Speak with Animals* and questions the owls or red squirrels watching from the boughs over the stones, they chatter that a low, unlit riverboat glided downstream earlier tonight with quiet long-ears aboard, drifting south toward the city lights.

**Speak with Dead.** Half-buried under moss at the edge of the stone circle lies the weathered cairn of an ancient Valkaran oath-watcher. If Thalbern casts *Speak with Dead* on the dry skull beneath the stones, it whispers terse, hollow answers: *"Six clans swore upon the stone of Verodyn"*, *"The forest folk vowed to keep it until the North wakes"*, and *"The river carries what the woods swore to hold."*

**Approaches (Talk / Sneak / Fight):** **Talk:** Question Wollandora plainly about the summons, the Valkaran relic, and the road to Kordavos to decide whether to accept her commission. **Sneak:** Circling the standing stones quietly (Stealth DC 13) lets Thalbern confirm Wollandora came alone with no ambush hidden in the trees. **Fight:** Wollandora is an ally; threatening or attacking her ends her trust at once and sends Thalbern home empty-handed (`back-home`).

## Transitions

- To [[encounter:preparing-for-the-city]] when Thalbern accepts the mission (whether he heads straight down the wooded west bank toward the pier or stops briefly by his cottage to grab his wrapped kit before the pre-dawn rendezvous)
- To [[encounter:back-home]] when Thalbern refuses the mission
