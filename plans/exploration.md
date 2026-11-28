# Exploration

Owner decision, 2026-11-28: no real-time free roam. Play stays scene by scene, as at the table. From BG3 we take the feel of a place you can poke at, not its walking. Combat keeps strict initiative. Outside a fight, play should feel free.

## Why Not Free Roam

- BG3 is turn-based in combat too. Its free roam is exploration, and it has no game master, so walking and clicking is the only way to explore.
- At the table, the DM frames a scene, the player says what they do, and the DM cuts to what happens. Nobody steers a hero down a hallway.
- Walking answers at once, and the GM takes seconds. Mixed, play would stop and start.
- Free roam wants large joined maps, pathfinding and collision everywhere. Our sets are small, lit vignettes with known sight lines.
- A hosted party stays together scene by scene. In BG3's multiplayer, one player springs an ambush while another loots a cellar.
- Our edge is the GM. “I pry the loose stone and hide the map behind it” needs no script.

## How It Works Today

- Every encounter plays in rounds, talk scenes too. NPCs carry `initialInitiative` in the encounter's front matter (`meeting-at-the-stones.md`).
- The model reads whether a fight is on for each action (`fight` in `roll-requirement-service.ts`). Out of a fight a move walks up to `OUT_OF_FIGHT_FEET` (500) and draws no Opportunity Attack.
- `inFight()` (`sheet/level-owed.ts`) says a fight is on from the round's attacks and the foes left standing.
- A scene ends mid-round once its way out is met (`exit-check-service.ts`).
- The player can drag to orbit the camera. A drag cancels the director's move (`camera-controller.ts`).
- A set's plan has `places` (labelled marks), `doors` and `solids` (`packages/stage/src/spec/plan.ts`). Nothing on the stage can be clicked.

## The Parts

1. Pacing outside a fight. Find where rounds make a talk or exploration scene wait: NPCs who take a turn with nothing to do, a turn order shown when no one is fighting, a hero who can only act on their turn. Then let a scene with no fight play as a back and forth between the player and the GM, and lock into initiative when blades come out, as BG3 does. A hosted party still acts in turn order, so no one is left behind.
2. Clickable stage. An object, exit or NPC on the stage can be hovered and clicked. The click fills in the reply box (“Inspect the chest”, “Speak with Wollandora”, “Slip behind the crates”), and the player sends or edits it. It never sends on its own. The hero walks there as the action plays, and the director frames it.
3. What can be clicked. Sets already have `places` and `doors`. A set or an encounter names what else a player may touch: a chest, a bar, a loose stone. It is authored content, read by the stage and handed to the GM as what the scene holds, so the GM's answer and the stage agree. The click is a button with an id, never a guess at the player's words (the rule in `AGENTS.md`).
4. Exits. A door or path out of a scene shows where it leads, when the scene's transitions allow it. Clicking it fills in the move. The scene's transition still decides whether it is taken.
5. Free look between beats. Orbit works today. Check it feels good while the game waits on the player, and that the director picks up cleanly after.

## Order

Pacing first: it changes how every scene feels and needs no new content. Then the clickable stage on one set, `meeting-at-the-stones` or the Covert Cargo saloon, before it spreads to the rest.

## Open Questions

- Is a talk scene with one NPC worth any rounds at all, or only once a second NPC or a foe acts on their own?
- Where clickable things are authored: in the set, so every scene there has them, or in the encounter, so each scene picks its own.
- How a hotspot looks on the stage without breaking the scene's look: an outline on hover, a soft glow, or nothing until the cursor finds it.
- Whether the floorplan (`components/floorplan`) on the site gets the same clicks.

## Checking It

`pnpm --dir apps/desktop playtest` on a talk scene and a fight, before and after the pacing change: time to each reply and NPC turns with nothing in them. For the stage, `/dev/stage` and a playthrough in the app.
