# Sound sources

`scripts/sound-assets.ts` builds the CC0 effects and ambience from the OpenGameArt packs below and sets their levels.

## Adventure scores (`music`)

- `kordavos`: "Epic departure" by Of Far Different Nature (CC BY 4.0), https://opengameart.org/content/essentials-pack-for-fantasy-games-loop-box-3-orchestral-soundtracks-for-rpgs-and-adventures

Patch added the credit to the Ogg file. We cut a 64-second loop, crossfaded its seam, adjusted the level and encoded a stereo MP3. [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/).

Kevin MacLeod (incompetech.com), [Creative Commons Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/).
Patch converted the original MP3s to Ogg Vorbis. We excerpted, levelled, faded and re-encoded them as stereo MP3s.
The prowl, battle, conversation and Kordavos cuts crossfade into themselves for looping. We softened the high frequencies and narrowed the stereo field outside the gate. Credits are also in each MP3.

- `valkarr`, `departure`: "Ascending the Vale" by Kevin MacLeod (CC BY 4.0), https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1600064
- `prowl`: "Satiate - only strings" by Kevin MacLeod (CC BY 4.0), https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1200056
- `owlbear`: "Stoneworld Battle" by Kevin MacLeod (CC BY 4.0), https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100352
- `stones`, `wollandora`: "Shores of Avalon" by Kevin MacLeod (CC BY 4.0), https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100633
- `south-gate`: "The Britons" by Kevin MacLeod (CC BY 4.0), https://incompetech.com/music/royalty-free/index.html?isrc=USUAN2600004
- `harvest`: "Minstrel Guild" by Kevin MacLeod (CC BY 4.0), https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1200098
- `dragonbone`: "Midnight Tale" by Kevin MacLeod (CC BY 4.0), https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1900004. It keeps its own ending, so the bard finishes the tune, rests a moment and plays it again.

## Original music

- `festival`: "Through the Banners", D20 Adventures

`scripts/festival.py` scores and renders this 64-bar dance in D Dorian originally used at the South Gate. It remains in the sound library. The last 2.5 seconds repeat the opening so the ambience crossfade lands on the beat.

## Effects (`fx`)

- `blade`, `fire`, `spell`, `growl`, `hurt`: "80 CC0 RPG SFX", https://opengameart.org/content/80-cc0-rpg-sfx
- `hit`, `thunk`: "100 CC0 SFX", https://opengameart.org/content/100-cc0-sfx
- `cloth`, `cloth-soft` (softened bandage takes), `coins`, `key`, `book`, `draw`, `step`: Kenney, "50 RPG sound effects", https://opengameart.org/content/50-rpg-sound-effects
- `step-leaves`, `step-wood`, `step-stone`, `step-gravel`: "Different steps on wood, stone, leaves, gravel and mud",
  https://opengameart.org/content/different-steps-on-wood-stone-leaves-gravel-and-mud

## Ambience (`ambience`)

- `hearth`: https://opengameart.org/content/fireplace-sound-loop
- `crowd`: https://opengameart.org/content/crowd-shoutingspeaking-ambience
- `wind`: https://opengameart.org/content/mild-wind-background-noise
- `night`: https://opengameart.org/content/crickets-ambient-noise-loopable
- `birds`, `river`: https://opengameart.org/content/park-ambiences
- `dawn`: https://opengameart.org/content/amb-morning-sounds-perfect-loop
- `dungeon`: https://opengameart.org/content/loopable-dungeon-ambience
- `drip`: https://opengameart.org/content/dripping-water-loop

## Made with earshot

- `owlbear-enter`, `owlbear-shriek`, `owlbear-idle`, `owlbear-strike`, `owlbear-hurt`, `owlbear-retreat`, `person-hurt`: earshot, https://github.com/Leonxlnx/earshot

Run `python3 scripts/creature-sounds.py` with earshot and ffmpeg to rebuild the calls and injury sounds.
The owlbear layers bear and lion growls with owl, parrot and crow calls. The human reactions use short cuts of gasping,
panting and sighing.

- `door-open`, `door-close`, `door-creak`, `chest`, `rain`, `roof-rain`, `storm`, `splash`, `crack`, `rope`, `bowstring`, `hull`: earshot, https://github.com/Leonxlnx/earshot

earshot (MIT) renders each sound in code, many from public domain recordings, and the sounds are ours to use. Made
2026-11-23 with `earshot make --sound <design>`: `door/open`, `door/close`, `door/creak`, `chest/open` (cut under
2.8 kHz to take out its sparkle), `rain/leaves`, `rain/roof`, and `rain/street` with three takes of `thunder/distant`
for the storm. The renders are in `~/Desktop/d20-sound-sources/earshot`.

Covert Cargo's sounds are earshot recipes (`earshot make --recipe`), each laid from its designs and cut under 2.8 kHz.
`splash` is `splash/big` with `splash/plunge` lower, a little `underwater/deep` and a low thump. `crack` is
`drawer/wood` far lower as the lid straining, then `ice/crack`, `break/crate` and `twigs/snap`. `rope` is the recipe
`earshot build` drafted, `velcro/rip`, `zip_tie/pull` and `paper/rip`, behind a `knife/slice`, with a soft thump.
`bowstring` is `bow/shot` lower, with a piece of `crossbow/shot` or a second `bow/shot` and a soft thump under it.
`hull` is the cookbook's `creaky_ship` slowed to a moored boat: `door/creak`, `floor/creak` and `swing/creak` low
over `waves/rocks` and `waves/sand`. The recipes are in `~/Desktop/d20-sound-sources/earshot/drafts/recipes`.

The `d20-roll` takes predate this list.

The Mordava, No Loose Ends and The Six Vows are original pieces for Covert Cargo.
`scripts/cargo-score.py` synthesizes the bowed strings, plucked courses, drums and glass tones and encodes `mordava.mp3`, `betrayal.mp3` and `six-vows.mp3`. No recorded samples.
