# The sword cut

A brief written before the move was touched, 2026-12-31. The owner kept the result the same day, and `asset-library/README.md` (Reworking a move) has the steps for the next one.

The move is `Swing` on Thalbern (`thalbern-hand-sculpt`): `ual1:Sword_Attack@0-0.44 > ual1:Sword_Attack@1.0-1.53~8`, 1.03 s, landing at 0.4 s. 31 figures' briefs use the same clip.

## What the owner has already said

- `Sword_Attack` is the best of the eight free cuts, so this mends it and does not replace it (2026-11-17).
- The blade stops level at the waist, with no crouch and no floor scrape (2026-11-20).
- "Rubbery like gumby", "pay attention to the hand position and the elbow position" (2026-11-23).

## What is wrong, measured

From the clip on his own skeleton, 60 samples a second.

| | Now | Wanted |
|---|---|---|
| Sword elbow before the blow | 15 to 22° of bend, so the arm swings as a stick | 70 to 100° |
| Sword elbow as it lands | 13° | 15 to 35° |
| Order of peak speed | chest 0.35 s, hips 0.37, hand 0.38 | hips, then chest, then hand, 0.03 s or more apart |
| Fastest the blade's tip goes | 57 m/s | 25 to 40 m/s |
| Left foot, on the ground | slides 96 cm back, then forward again | 2 cm at most, `assets:legs`' limit |
| Sword wrist, between forearm and knuckles | not measured | 35° at most, the hand rolled 135° at most from how it was modelled |
| Off arm's skin, worst | torn to 8 times its length at 0.47 s, the arm flung wide | 2 times at most, `assets:arms`' limit |

The game turns a figure toward its foe and does not move it forward (`act` in `packages/stage/src/figures/models.ts`), so the clip's lunge is played on the spot.

## Where the wanted numbers come from

- The elbow: ten eighth-dan kendo players fold the right elbow from about 50% to 75% of the strike, then straighten it into the blow ([Murase and others, 2025](https://archbudo.eu/images/Fulltext/2025/285-296_Murase_et_al_Arch_Budo_2025.pdf)). They took 0.76 s from first movement to impact. That is a two-handed cut. The paper gives the pattern, and the degrees here are our reading.
- The tip: a longsword filmed at 100 frames a second turns at 1000 to 2000° a second ([Cutting mechanics](https://science-and-fiction.org/swordfighting/cuts.html)). At 1.4 m from shoulder to tip that is 24 to 49 m/s. The band is our choice inside it.
- The hips: the same page has the hips power the cut. The gap of 0.03 s is our choice. No source read gives one.
- The wrist: the owner saw it bent strangely in the first poses (2026-12-31). The blade had been set 42° from the forearm, and a hand holds a hilt near square, so the wrist folded to reach it. The limit is our choice. Rolled past about 135° the bracer pinches in the middle: contact is at 132 and clean, the coil at 173 and the follow-through at 154 are not, and the clip must turn those hands back.
- The follow-through: 30 to 60° past centre for a level swing ([MoCap Online](https://mocaponline.com/blogs/mocap-news/sword-melee-animation-guide)), a seller of clips and not a study.
- No free photographs of a one-handed cut were found. Muybridge's fencing plate shows thrusts and parries, so there are no real frames beside the poses.

## The key poses

| Pose | Now | Proposed | What it must show |
|---|---|---|---|
| Ready | 0 s | 0 s | As it is |
| Coil | 0.25 | 0.30 | Elbow folded, hand by the ear, blade behind, off hand forward |
| Contact | 0.40 | 0.45 | Arm nearly straight at chest height, eyes on the foe, off hand in to the chest |
| Follow-through | 0.45 | 0.55 | Blade across at the waist, head up |
| Guard | 0.80 | 1.05 | Back to Ready |

Pictures: `test-results/swing-brief/`, made on the real figure and cleared after a week. In them the elbow is bent 94° at the coil, 34° at contact and 63° in the follow-through, the wrist 6, 31 and 32°, and the blade stays within `assets:weapons`' angles. They are poses only. They show neither the timing nor how one flows into the next.

## Taken from the movement thread

- The planted foot is held by `packages/stage/src/figures/foot-lock.ts`, made for walks. It lets go past 12 cm, so it cannot hide a slide of 96. The clip or the stage has to carry the step first.
- `asset-library/pipeline/reclip.ts` swaps one clip in every copy of a figure, with no rebuild. Try the cut on Thalbern, then the rest with it.
- Judge the move on film from the game's renderer, old beside new, on several bodies. That is how the sneak was chosen.
- Its source of new clips, AssetFurnace's Kimodo set, has punches and kicks and no sword.

## Decided

- The feet: he steps in as he cuts and back after (the owner, 2026-12-31). The hips go 0.4 m forward at most.
- The step is in the clip itself, in the hips, so the stage needed no change.

## The new cut, measured

Made by `asset-library/pipeline/cut.ts`, 1.25 s, landing at 0.45 s. It is on Thalbern (`thalbern-hand-sculpt`).

| | Now | Wanted | New |
|---|---|---|---|
| Sword elbow before the blow | 15 to 22° | 70 to 100° | 94° |
| Sword elbow as it lands | 13° | 15 to 35° | 34° |
| Peak speed | chest 0.35 s, hips 0.37, hand 0.38 | hips, chest, hand, 0.03 s apart | hips 0.32, chest 0.35, hand 0.42 |
| Fastest the tip goes | 57 m/s | 25 to 40 | 36 |
| Left foot | slides 96 cm | 2 cm | its ball stays put, the heel lifts |
| Sword wrist, hand roll | not measured | 35°, 135° | 33°, 132° |
| Off arm's skin, worst | 8.0 times | 2 | 4.7, still over |

`assets:legs` and `assets:weapons` pass. `assets:arms` fails on both cuts, at a few edges in the armpits. The sword shoulder is worse than before: stretched 3.3 times where it was 2.2, crushed 7.7 where it was 3.6. His Stab, Throw, Combo and Sidestep fail there too, so it is likely the armpit's weights and not this pose.

In a fight on the temple stage, five feet from a cultist, the left foot does not move and the right stops 0.83 m from the foe's middle.

## The other figures

Rolled out 2026-12-31 with `reclip.ts`, each filmed and looked at, and each passing the leg and weapon checks.

- Have it: both caravan guards, Milos, Silas, the elf fighter, the elf archer, the dwarf warden, Poppen, the hooded and sailor patrons, Vera Azimov and the warehouse thug.
- Their armpits still fail the arm check, as most did with the old cut. Poppen passed it before and is now a little over, 2.4 times where the limit is 2.
- The half-orc ranger was put back to the old cut. The new one pinched his elbows to 0.25 and 0.38 of their size.
- Aelar, Garlan, the Covenant swordsman and torchbearer, the halfling wayfarer, Branka, the half-orc brawler and Reinhard in his jerkin got it later the same day, once the owner had seen it on Aelar in a fight and on all eight in stills.
- A cloak with bones of its own trails out behind (`trailing` in `posing.ts`), on Aelar and Silas. Aelar's old cut took his 26.6 cm under the ground. The new one takes it 7.7 cm, about as far as his stance does.
- The torchbearer holds his torch out and upright. Tucked in like an empty hand, it burned at his hood.
- Kept though over a limit: a knee pinched to 0.30 to 0.39 of its size on the two Covenant men and the halfling, mostly under their clothes, and Garlan's right foot 2.5 cm under the ground at 0.43 s. A foot that far under cannot be seen in play.
- Branka, the half-orc brawler and Reinhard fail the check of how the hilt sits in the palm with either cut.

- The last 15 in the adventures got it, and the sidestep with it, 2027-01-01, once the owner had seen both on film: the ancient undead, the three Baroks, Beric, Bram, the Covenant assassin and rogue, the guard, the three Laryas, Scarface Alaric and thugs B and C.
- Kept though over a limit: Bram's and the Larya kinswoman's left knee, pinched to 0.35 and 0.31 under the apron and the skirt, and the assassin's sword elbow at 0.25, where the old cut had 0.28.

Nobody in the adventures is left with the old cut but the half-orc ranger.
