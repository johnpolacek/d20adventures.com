---
moduleOrder: 5
sceneTitle: "Path Through The Dark Forest"
sectionTitle: "Journey to the Standing Stones"
objective: "Hear why Wollandora called you here, and decide whether to help her."
id: "meeting-at-the-stones"
type: "encounter"
level: 2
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
secrets:
  - id: "standing-stone-clasp"
    label: "Faelendarian Silver Leaf-Clasp"
    detectDc: 14
    detectSkills: ["perception", "investigation"]
    revealsLoot:
      - id: "silver-leaf-clasp"
        pack:
          id: "faelendarian-leaf-clasp"
          kind: "custom"
          name: "Faelendarian Silver Leaf-Clasp"
          description: "A snapped silver envoy clasp from Faelendar caught in the roots above the river drag-marks."
          valueCp: 1500
    summary: "Fresh boot-drag furrows lead down to the river, and a snapped Faelendarian silver leaf-clasp lies caught in the mossy roots — proof the relic thieves passed directly beneath the stones."
image: "https://d20-public.s3.us-east-1.amazonaws.com/images/settings/realm-of-myr/the-midnight-summons/meeting-at-the-stones.png"
tagOptions:
  - id: "acolyte-valkaran-liturgy"
    label: "Invoke the Old Standing Rite"
    requires:
      background: ["acolyte", "sage"]
    prompt: "Trace the weathered Valkaran star-cut on the central menhir and ask Wollandora who broke the old oath"
    note: "An Acolyte or Sage recognizes the standing stones' pre-Imperial dedication; Wollandora speaks more plainly about the Covenant's interest in Valkaran relics."
---

## Intro

{place: stones} Moonlight silvers the ancient Standing Stones.

{speaker: wollandora, to: thalbern, delivery: soft} Thalbern. The forest is grateful you are here.

{actor: wollandora, target: thalbern} The elf's green eyes are kind, but troubled.

## GM Notes

Wollandora explains the situation once, on her first turn, before anything else. If Thalbern has asked about the relics, the boat or Kordavos already, she explains first and then answers only what her explanation left out. She says: "Thalbern, we have a problem. Word has come from friends in Faelendar, Eldoria, Sylvandor, and Oakhaven. Valkaran relics have gone missing from the elves' vaults. Items that should never leave these woods." She nods toward the river, where the current glides past the standing stones. "I saw a river boat, Valkaran-made, heading downstream to Kordavos. Elves of Faelendar stood on its deck, and they were no one's prisoners. Boats that would not be seen tie up at the old smugglers' pier on the quiet fork, three miles above the city, and wait there for their buyers. Watch that pier. Learn who buys, and find these relics before they disappear forever."

Once she has said this she does not say it again. After that she asks him once whether he will go, and then waits for his answer. She does not ask again.

If Thalbern asks about the relics, the boat, or Kordavos, Wollandora answers him right here, in a few lines, and tells each thing once. The relics are ancient Valkaran artifacts, deeply connected to the history and spirit of the Valkarr Forest. They could hold forgotten lore or secret untapped powers. Among them are a great seat of carved stone, too heavy for one man to lift, and a small key older than the Empire. The elves have kept them safe for centuries, to maintain the balance of the forest. She can allude to the rise of powerful figures in the human city who have little respect for the old ways or the forest. Somehow the elves have been drawn into the tangled politics and the relics have been stolen. She fears some of her own kin in Faelendar are selling them, and she does not know who. Asked about the Standing Stones themselves or who visits them, she says the stones are older than Kordavos — raised by the first Valkaran oath-watchers — and ordinarily only forest druids come here, though someone disturbed the riverbank below them tonight. Asked for the quietest route to the smugglers' pier on foot, she tells him to keep off the king's road and follow the wooded west bank of the Mordava down to the quiet fork three miles above the city. If he has not yet given his answer, she then waits for it.

Wollandora should NOT offer any transportation, boats, or assistance beyond information.

**Payment, healing, or collateral.** Wollandora carries no coin, has no deeper healing left after the trail, will not hand over her staff, and cannot promise away Valkaran relics that belong to the forest. If Thalbern demands payment, healing, a relic, or her staff, she refuses plainly in a line and waits for his answer. **Do not treat a conditional offer ("I'll go only if you pay/heal me") as accepting the mission** once she refuses his terms — stay in this scene so the player can decide whether Thalbern accepts on her terms or refuses. Never decide Thalbern's acceptance for him.

If she found Thalbern hurt on the trail, she has already checked his wounds and said so there. She does not say it again here.

**Secret.** If Thalbern searches the mossy base of the central standing stone or the river slope (Investigation or Perception DC 14), he discovers fresh boot-drag furrows leading down to the water and a snapped silver leaf-clasp of Faelendarian make caught in the roots — proof that the relic thieves passed directly beneath the stones before Wollandora arrived. Shown the clasp, Wollandora goes quiet and confirms its crest belongs to an elven envoy house of Faelendar.

**Speak with Animals.** If Thalbern casts *Speak with Animals* and questions the owls or red squirrels watching from the boughs over the stones, they chatter that *"two quiet long-ears"* slid a heavy humming box down the mud slope to the moored riverboat before moonrise and snagged a bright silver leaf on the roots — guiding him straight to the snapped clasp and confirming Wollandora's fear of betrayal from within Faelendar.

**Speak with Dead.** Half-buried under moss at the edge of the stone circle lies the weathered cairn of an ancient Valkaran oath-watcher. If Thalbern casts *Speak with Dead* on the dry skull beneath the stones, it whispers up to five terse, hollow answers: *"Six clans swore upon the stone of Verodyn"*, *"The forest folk vowed to keep it until the North wakes"*, *"A silver leaf broke the seal tonight"*, and *"Watch the quiet fork three miles above the city before dawn."*

**Approaches (Talk / Sneak / Fight):** **Talk:** Question Wollandora plainly about the summons, the Valkaran relic, and the road to Kordavos to decide whether to accept her commission. **Sneak:** Circling the standing stones quietly (Stealth DC 13) lets Thalbern confirm Wollandora came alone with no ambush hidden in the trees. **Fight:** Wollandora is an ally; threatening or attacking her ends her trust at once and sends Thalbern home empty-handed (`back-home`).

## Transitions

- To [[encounter:preparing-for-the-city]] when Thalbern accepts the mission (even if he means to set off straight away, Wollandora reminds him the river pier watch won't break till dawn and Kordavos's gates stay barred till sunrise, so he returns to his cottage to pack his kit and set out at first light)
- To [[encounter:back-home]] when Thalbern refuses the mission
