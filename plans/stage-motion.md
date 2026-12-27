# Stage Motion

Owner decision, 2026-11-21: the stage UI gets the full Animaxxing treatment. Every part of it comes in, rests and leaves under GSAP. The website keeps its CSS motion. The brand stays as it is: the `animaxxing` skill is used, not `style-animaxxing`.

The skills are in `.agents/skills`: `animaxxing` for the effects, `gsap-nextjs` for the lifecycle, and the official `gsap-*` set for the API.

## How It Works

- `@d20/ui/motion` registers GSAP once and holds `prefersReducedMotion()`. Import GSAP from there.
- A part still says how it moves with a class: `enter-rise`, `exit-fade`, `plate-in`. On the website those are CSS animations in `components/theme.css`.
- `StageHud` marks its root `data-stage-motion`, which switches those animations off inside it, and starts `stageMotion` (`packages/ui/src/stage/stage-motion.ts`). That one controller plays each class with GSAP as it appears, and announces each end as an `animationend`, so `Presence`, `Swap` and `useLeaving` are the same under both engines.
- A part told to leave goes from wherever it is. Told to come back, it returns from wherever it got to.
- Durations, the stagger step and the two curves are read from the CSS tokens (`--motion-in`, `--motion-out`, `--motion-step`, `--ease-snap`, `--ease-in-snap`). The moves are in the `ARRIVE` and `LEAVE` tables.
- The movement is written as the part's own `transform`. Tailwind's `translate`, `scale` and `rotate` are separate properties and are left alone.
- The dice roll is its own timeline in `use-roll-play.ts`, shared by the card (`roll-result.tsx`) and the roll in the middle of the stage (`roll-ceremony.tsx`). It plays in full for the roll that opens an encounter and 1.75 times faster after (`roll-pace.ts`), and a tap cuts it short.

## The Feel

Quiet under play. Parts are set down like cards and tokens: short, close, and settled at once. A few moments carry the drama and may run longer: the roll, a Critical Hit, the start of an encounter, a new turn, a level gained.

## Done

- The motion module, and reduced motion guards for every stage keyframe.
- The roll timeline, with its pace and its tap.
- The roll in the middle of the stage (`roll-ceremony.tsx`), from Handoff 05 on 2026-12-26. A check, a save, a Death Saving Throw and the attack that opens an encounter take it (`takesStage` in `roll-pace.ts`). Later attacks and contests keep the card, so a fight stays in view.
  - The stage dims behind the waiting die and blurs once it is thrown (`RollVeil`). The die flies up through gold embers (`RollEmbers`), the parts of the modifier join its number and it counts up to the total (`RollSum`), and a banner gives the verdict (`RollBanner`).
  - The blur lifts 1.5 seconds after the verdict while the GM answers. Continue or a second chance keeps it until it is answered.
  - Skip, or a tap anywhere, cuts it short. The Turn Order leaves while the roll is up, and its tip stands at the lower left. Reduced motion shows the result at once.
- The die (`packages/stage/src/die.ts`) is burnished bronze with bevelled edges and cut numbers, and reflects a small candlelit room drawn in its own shader (`dieMaterial`). A 1 on the die that fails is charred black with ember numbers (`isCharred` in `roll-view.ts`), on the page and in a headset.
- The controller, for the six `enter-*` and `exit-*` pairs, `plate-in`, `gm-musing-in`, `gm-musing-out` and `die-land`.
- Rays behind a Critical Hit turn for five seconds and stop.
- The Critical Hit verdict (`use-roll-play.ts`): the words fall from further, the die flashes and jumps, a ring goes out, the rules draw away from the words and one glint crosses them. Each part goes back to its CSS at rest. Reduced motion shows the rays still and nothing else.
- A 20 on the die that succeeds takes the same gold verdict on a check, a save or a Death Saving Throw (`isGolden` in `roll-view.ts`). Under the SRD a 20 that still fails its check is a plain Failure, and so is its take. Chosen from `lab/natural-20-designs` on 2026-12-15, options A and B.
- The limelight (`Stage.limelight`, the take's `light` in `director.ts`): when one of the party's rolls takes the gold, the place dims by a fifth to a third and one warm light finds them, with motes rising and a faint gold on the ground, as the die lands. The light is no lamp, which daylight drowned at any strength: the exposure falls by `LIMELIGHT.dim` and the one lit is given their colours back, a little warmer (`spotlit` on figures and cards). Measured at `/dev/stage` with `look=play`: on the Shipment's deck at night the one lit showed 109% of before and the rest 79%, at the Gates of Kordavos by day 89% and 68%. Seen on a card on a painted set too (the Gates of Kordavos with no played look), where it reads best. Not yet seen in the app. It lasts 2.4 seconds or until the next shot. A foe's roll gets the gold card and no light. The camera's jolt comes with the light, not before the die has landed.
- A Critical Hit's blow hangs: after the hold, the figures and effects play at a third of their pace for 0.7 seconds and ease back (`slow` on the take's impact).
  - Fixed: a blow struck close never told the camera it had landed, so only arrows and bolts got a take's jolt and hold. A cut's or a blow's strike on someone is now its landing (`landed` in `stage.ts`).
- The initiative reveal (`initiative-reveal.tsx`): a band with the fight's title, everyone dealt on in initiative order with their roll counting up, then swept up to where the turn order waits. The play view shows it once for each fight it sees begin, not on a game opened mid-fight or a round read again, and the turn order drops in as it ends. A tap skips it.
- A level gained (`level-gained.tsx`): a brass crest drawn over the dimmed stage, the old level falling out and the new one landing with a flash and sparks. The play view shows it when a hero's level rises. A tap skips it.
- An encounter's title where no fight begins (`encounter-title.tsx`): a quiet dark band, tapered brass rules and diamond gem, the place eyebrow and title rising out of their line, holding, then clearing cleanly. Plays on non-combat encounter transitions in `stage-play.tsx`, and on `/dev/turn` and `/ui`.
- Subtle, unpitched Web Audio cues for all four moments (`@d20/ui/sound/moments`, bus `ui`, auditionable on `/dev/sound`): low grounded weight and air sweep on Critical Hit / golden 20, band open / card deal / sweep lock on Initiative Reveal, crest breath and double-thump on Level Gained, and soft parchment breath on Encounter Title.
- A rest (`rest-hearth.tsx`), from Handoff 07 on 2026-12-26: a hearth at the side of the stage while the story tells it, each hero's hit points and Hit Point Dice coming back on their own paragraph. The Short Rest's offer of dice sits by the same hearth.
  - The rules move the clock at once, so the stage holds the earlier hour until the story reaches the rest (`toldClock` in `packages/gm-core/src/story/rests.ts`). Then its hours go by in the light, 7 seconds for a Long Rest and 3 for a Short Rest (`passSeconds` in `story-lighting.ts`). A skip, a step back, a game just opened and reduced motion show the hour at once. A set with no sky or a `fixedHour` does not change.
  - The fire is heard close for a moment, then the first birds where night ends in morning (`restPasses`).
- Barks (`Barks` in `stage-dialogue.tsx`): one line over a hero that goes by itself after 3.4 seconds. The rules mark a beat `sensed` when Passive Perception finds a trap, a secret or someone hiding, and `apps/desktop/src/barks.ts` picks the line. Nothing reads the prose.
- Try both on `/ui`, on `/dev/stage-play` (steps 11 and 12), and the light alone with `long rest` on `/dev/stage`.
- Narration (`narration.tsx`), HUD show/hide (`hud.tsx`), and turn-order health bars & turn-change pulse (`turn-order.tsx`) now run under GSAP with reduced-motion guards and clean style restoration at rest.
- All four moments play on `/dev/turn` (Scene Settings, Moments) and `/ui`, Critical Hit on `/dev/dice`, and the play-view moments on `/dev/stage-play`.
- The first-look tour (`Tour` in `tips.tsx`, on the stage and the web demo): its lit box and card glide between stops with `gsap.quickTo`, following each part every frame while the page scrolls. The welcome lights its own card, and the first stop grows out of it.

## To Do

- A fight played in the desktop app's WebKit view, 2026-11-23: The Midnight Summons, Broken Silence into the Owlbear and Timely Rescue, narrator on. Seen working: the Owlbear's entrance and walk, the arrow's hit, the attack rolls in full and quick, the turn order's turn changes, the narration swap, the HUD hiding for the encounter's opening. Not seen: a Critical Hit, the initiative reveal, a spell's effect, a level gained. The Owlbear downs Thalbern in one round, so a longer fight needs another adventure.
  - Fixed: the turn order showed the end of the turn while it was read, so Thalbern read Dying while his arrow was still in the air. Each character now stands as the last turn left them until the paragraph that touches them.
  - Fixed: the Continue button's timer fill spilled past its rounded ends in WebKit.
  - Fixed: a glide ran straight through the Owlbear on its way to the next view. A glide that would pass through someone standing now cuts (`throughSomeone` in `stage.ts`).
  - Fixed: a hero dying or Stable never lay down. They now fall on the paragraph that drops them, and lie there after.
  - Fixed: a turn that opens a new encounter tells the old one's end first, so the new place's opening never got its establishing shot (`moments.ts`).
  - Fixed: the frame rate dropped to 1 to 4 fps for ten seconds as a game opened, with frames of up to 3.5 s. A scene that changes twice as a game opens built three stages at once. Builds now queue, and one called off while it waits never starts (`use-stage.ts`). A stage also draws nothing until it has loaded and compiled its shaders (`compileAsync`), which took its first frame from about 700 ms to 380 ms.
  - Open: a cold build still holds the window for two frames of about a second together, mostly building the set (`new Stage`, about 800 ms), behind the last picture. A second build of a scene is smooth.
- A second fight in the app, 2026-11-23: Covert Cargo's Battle on the Boat, playing Lyra. Seen working: Magic Missile's darts in flight, Ray of Frost rolled with Disadvantage (both dice, the kept one lit), a miss, a hit turning Silas Hurt on its own paragraph. Still not seen: a Critical Hit, which wants a natural 20 (the autopilot's `roll: 20` can force one), and a level gained. There is no initiative reveal on the stage: the turn order is all the player sees of it.
  - Fixed: a shot over someone's shoulder ignored anyone standing across the look, so Silas filled the frame meant for Reinhard. It is passed over now (`inTheWay` in `director.ts`).
  - Fixed: a side-on shot of two people in the saloon stood outside its walls. It tries the other side, then nearer with a wider lens, for a spot with nothing solid between it and them, and the app's test of a spot is no longer cut off at 4 m.
  - Open: a paragraph with no take of the director's, framed by the staging's view of a pair (Lyra and Poppen), was taken from outside the saloon. So was the two-shot behind Reinhard in its doorway.
  - Fixed: the Shipment opened buried in the reeds. Its party starts split across the set, Lyra aboard and the others hidden on the bank, and the establishing shot stood behind them all. A party more than 8 m apart gets no establishing shot, and the scene's own opening view stands.
- The Dragonbone Inn, 2026-12-11, found by a check of An Unsolicited Opportunity and proved by script, with no frame drawn yet.
  - Fixed: the establishing shot stood in the loft over the backroom, showing a beam and none of the party. It asks for a spot 6.5 m behind the party and 3.4 m up, which indoors is often through a wall or among the beams. It now tries the other side, then nearer and lower with a wider lens, and takes the first spot that sees the whole party (`compose` in `director.ts`). Where none does, there is no establishing shot and the scene's own opening view stands.
  - Fixed: a camera asked above a set's camera box stood at the box's top, where a room often has beams or ceiling and no room for a lens. It now comes down until it fits, up to 1.25 m (`settle` in `spec/view.ts`). A view asked within the box keeps its height.
  - Across every staging, establishing shots that hide or lose the party fell from 39 to 8 of 124. 45 moved, and 20 scenes now open on their own view, four of which had a good establishing shot before: Back Home and Preparing for the City, both sides.
  - Open: none of the moved shots has been looked at as drawn, nor its slow circling after it lands.
- The order parts come in when a stage first appears.
- Ambient loops still in CSS: `roll-pulse`, `animate-pulse`, the rotate gate's spin.
- No in-app setting for reduced motion. The system's is followed.

## Checking It

`/dev/turn` is the stage with its HUD, and `/dev/dice` has every roll, with a Quick toggle. Drive Chrome over CDP and sample a part's opacity and transform each frame. A part at rest has no inline style left from its move.
