# Extras: background people made for nothing

How to make a person for a crowd or a small part, from a written description to a rigged figure in the game. No paid model maker, no paid rigger. The pictures come from the Codex CLI on a ChatGPT login and everything else runs on this Mac.

Use it for people who are not featured. Heroes and named characters still go through [the current build](../../README.md#the-way-a-shipped-figure-is-made-now): the owner compared both ways on Thalbern on 2026-12-21 and kept the hand sculpt in play.

John has let named people be tried this way when their paid build has not started. [Larya Halloway](../../characters/larya-halloway/build/README.md) was the first and [Barok Redbeard](../../characters/barok-redbeard/build/README.md) the first in plate. The four who stand with them followed: [Barok’s man](../../characters/barok-bruiser/build/README.md) in a fur mantle, [Barok’s woman](../../characters/barok-sellsword/build/README.md) with one steel shoulder, [Larya’s retainer](../../characters/larya-retainer/build/README.md) and [Larya’s kinswoman](../../characters/larya-kinswoman/build/README.md) with a crown of braids.

The whole cast of Welcome to Kordavos was made this way too, named people among them. Its figures are listed in `packages/stage/src/stagings/welcome-to-kordavos/figures.json`, and each has a `build/README.md` with what went wrong and what is still wrong.

Made this way: [Townswoman](../../characters/townswoman/build/README.md), [Oak-Warden](../../characters/oak-warden/build/README.md). The method began with [Thalbern (Opus 5.6)](../../characters/thalbern-opus/build/README.md).

## What you need

- The Codex CLI, logged in to ChatGPT. Images only, no key.
- Blender 5.3 at `/Applications/Blender.app`, and `uv`.
- About 1.5 GB of free memory. Check `memory_pressure` first and run one build at a time.
- A folder for the pictures: `~/Desktop/d20-asset-library/<id>/refs`. They are too heavy for git.

## 1. Decide who it is

The person has to belong on the page of a fifth edition rulebook and in our setting. Read `content/settings/realm-of-myr/art-direction.md` and the place they will stand in.

- Give them a trade or a reason to be there, one strong silhouette, and one thing you would remember them by.
- Dress them for a late-medieval world: homespun, wool, sheepskin, leather, iron, antler, bone.
- No modern tailoring. No lapels, buttoned coats, trench coats, cravats, welt pockets or goggles.
- Paint nothing thin or loose on the body itself: no staff, no hanging scarf, no cape. A thing carried is painted alone and made as `gear`, a cape or a coat’s tails alone and made as `hangs`. Say in `front.txt` that they are left off.
- A beard, a braid, a mantle, wide sleeves, a hat and a hood all work now.
- Someone who sits on their card is painted standing, at their real standing height and without the seat. The game seats them, see [Someone who sits](#someone-who-sits).

Paint three candidates and let John pick before building one.

Someone who already has cards keeps their face and clothes, so there are no candidates. Put `"card": "welcome-to-kordavos/larya"` in `person.json`, and the front is painted from their own front and back card. In `front.txt` say what must stay the same, then what changes for the modelling. If the owner wants the card's clothes kept even where they look modern, add `"clothes": "card"`, and the painter is not told to leave out modern tailoring.

## 2. Paint the pictures

Copy `characters/oak-warden/build/prompts` to `characters/<id>/build/prompts` and rewrite who the person is in each. `prompts/style.txt`, `pose.txt` and `head.txt` beside this file are added for you, and the front picture is sent with five of our own cards so the hand matches.

```sh
P="pnpm exec tsx asset-library/pipeline/extras/paint.ts <id>"
$=P front                      # look at it, and paint it again until it is right
$=P left back face             # each takes about a minute
$=P right                      # only if the two sides differ
$=P head-left head-back        # needs "crop" in person.json, see below
$=P left-again                 # a picture painted again with only what prompts/left-again.txt names changed
$=P gear-sword                 # one belonging alone, see "gear" below
```

Before going on, look for:

- The arms are straight, clear of the body, and 45 degrees out. In the side picture the near arm points at you.
- The front and the back line up when laid over each other.
- A thing on the belt is in the same place in the front and side pictures. Codex often moves it. Paint again, or hide one of the two with `hide`.
- A strap or a belt leaves the front picture at the height where it enters the side one, at the same slant. Codex likes to level it from the side.
- Both ears, both lobes and the whole jaw show in the close-ups. Hair painted over them has to be guessed at later.
- The clothes and the face are one style with our cards. A photograph is a failure.
- Grey and blue-grey cloth on the grey ground may be cut out with it. Lay the picture on another ground before measuring: every pixel that is not the person goes blue, the person is left alone.
- Cloth painted with hard pale streaks comes out as ribs, since the slopes are read from the paint. Soften the picture itself, and keep the one it was in `was/` beside `refs/`.

`crop` is the square round the head in the side and back pictures, `[left, top, size]`. It is cut out, blown up and painted finer, then laid back on the same square.

## 3. Measure

Everything about the person is in `characters/<id>/build/person.json`. Copy the Oak-Warden's and change it. Rows and columns are pixels of the pictures, lengths are millimetres.

```sh
PY="uv run -q --no-project --python 3.12 --with-requirements asset-library/pipeline/extras/requirements.txt python asset-library/pipeline/extras/measure.py"
R=~/Desktop/d20-asset-library/<id>/refs
$=PY guess $R first.json                  # crown, floor, middle, hem, armpit and the gap beside the arm
$=PY grid $R left grid.png 380 180 640 480   # any part of a picture under a ruler
$=PY draw $R person.json drawn.png        # everything measured, drawn on the front and the side
$=PY pairs $R person.json                 # face features, see below
```

`draft.py` fills in most of the file from the pictures, once `about` and `height` are in it. You give it a few rows in a `hints.json`: the belt, the hem, the boot tops. Its first lines say what else it takes. Look at both drawings it makes before building.

```sh
${=PY/measure.py/draft.py} $R person.json hints.json drawn.png
```

| Field | What it is |
|---|---|
| `recipe` | 4 for anyone new. 1 made the Townswoman, 2 the Oak-Warden and 3 Larya and Barok, kept so they can be made again. 4 knows fur on the body from a beard |
| `views.*.rows` | The same landmarks in each picture, top to bottom. Add one wherever the pictures disagree |
| `views.*.cx` | The middle column. In the side picture, the column that stands for the middle of the body |
| `views.*.straighten` | Rows slid sideways, if the person leans |
| `views.*.sag` | A hem painted as a curve, made level |
| `views.*.hide` | Areas of a picture not to be used |
| `views.*.plain` | A patch of plain cloth in a side picture, `[left, top, right, bottom]`, laid over what `hide` covers. For the body under an arm that points at you |
| `views.*.patch` | The largest hole in the outline, in pixels, that is the person and not ground. 99999 for steel, which is as grey as the ground |
| `views.*.fill` | Areas that are the person where the outline leaks at a grey edge |
| `views.*.over` | `[column, row, radius, "back"]` paints a round place over with what another picture has there. For a disc that is then made as `gear` |
| `views.*.slant` | A line drawn at another height than in the front picture, such as the ridge of a breastplate: `[top, foot, [[column, row, row wanted], ...]]` |
| `views.*.ease` | `[[column, row, half width, half height, 0 to 1], ...]`. How much of the depth read from the paint is taken away there. For a dent in a breastplate that comes out as a crater and breaks the outline. Its paint stays |
| `views.*.near` | How far something may stand in front of a place, in mm, before the picture is taken not to see it. 9 unless told. More where a plate curves away steeply |
| `head.real` | `true` lays a real head under the paint instead of a tube. **Use it for anyone new with a human face.** It needs the front, left and back close-ups, and `heads.right` if the sides differ |
| `head.seen`, `head.both` | Face features found in both close-ups. `pairs` turns the first into the second |
| `head.ahead`, `body.ahead` | The front edge from the side, where a beard or a belt hides it |
| `lumps` | A beard, a braid, a clasp, anything that stands off the body. Rows of middle, half width, front, back |
| `lumps[].smooth`, `lumps[].sides` | How far a lump's outline is evened, in mm. Down to which row only the side pictures paint it, for hair that hangs behind |
| `lumps[].behind` | `true` for long hair and the back of a mantle. They are shaped from the back picture, and the front picture still paints the chest before them |
| `leg.bend` | How far above and below the knee the leg bends, in mm. **Give it to anyone whose thighs show below the hem.** Without it all of the leg goes with the shin, which only a long hem hides |
| `leg.inside` | For plates on the legs: how far round the front picture paints the inside of a leg, and the column in the side picture where the plate ends |
| `leg.clear` | `true` when a sword, a sash or a coat's tail hangs beside the thigh in the pictures, so its outline is not the leg's. Or the rows where that is so |
| `leg.ahead` | The front edge of the leg from the side, where something hides it |
| `leg.from` | The picture row the leg is measured from, where a ragged hem hangs lower in some places than `body.hem`. Above it the leg keeps that width. Without it the trousers stick out under the hem as wide as the shirt |
| `leg.melt` | How far trousers melt into the tunic over them, in mm, with nothing dark painted under the hem |
| `foot.under` | For a hem that hangs down to the shoes: the row in the side picture where it ends. Without it the hem is taken for the top of the shoe, which comes out square and ragged |
| `skirt.lap` | Which part of a tunic slides out over the thighs of someone who sits, with `pose.seat.lap` |
| `skirt.hip` | How far over the hip joint a skirt starts to go with the thigh, and over how many mm it all does. `[55, 135]` with `swing` 0.97 and `split` 45 for a short tunic |
| `arm.cut`, `arm.hidden` | Where the sleeve starts, and how much of it a mantle covers |
| `arm.cuff`, `arm.mark` | A hollow sleeve end, and a tattoo to lay on the hand |
| `arm.sleeve`, `arm.cap` | For bare upper arms: how far up from the hand the arm is covered, and where a short sleeve ends on the shoulder |
| `arm.meet` | For a bare forearm: over how many millimetres it narrows to the shared hand's own wrist |
| `arm.join` | For a bare forearm that ends in the shared hand: its last so many millimetres go in under the hand’s skin, bend with it and share one colour with it, so no rim shows at the wrist. 30. The hand keeps its own colour beside a bracer or a sleeve |
| `arm.deep`, `arm.young` | How much deeper than wide a sleeve is along its length, and how far the shared hand's veins are softened, 0 to 1 |
| `arm.joint` | For a child, a halfling or a gnome: how many millimetres down the arm the shoulder turns. 90 at one metre tall. The arm's line is measured from its first row, which on a small body lies far inside the chest, and the arms then swing through it in Idle. The joint should lie some 0.88 of the way from the middle to the armpit, where every grown person’s is |
| `arm.sink` | For bare forearms: the stub behind the shared hand's wrist is drawn in, `[from, to, how much]`, so its rim is not seen |
| `arm.skin` | The point on the front picture the hands take their colour from. It must be a lit part of the back of the hand, not the shade beside the thumb |
| `arm.own` | `true` keeps the hand’s own colour with `arm.join`. For dark skin beside mail or a dark sleeve, which the script takes for a forearm and greys the hand to match |
| `arm.even` | How far the shared hand is drawn to one hue, 0 to 1. Dark skin wants about 0.75, or its pink and olive patches look like stains |
| `arm.glove`, `arm.other` | `true` for a leather glove, which is one hue where skin is not. `other` is one hand unlike the other: `{"hand": "Left", "skin": [column, row], "glove": true, "steel": true}`. Steel is drawn in plates |
| `arm.bony` | `true` for a skeleton: the fingers are drawn in round their bones, with dark between them |
| `arm.root`, `arm.square`, `arm.melt` | For a shoulder plate: how far in from the arm's line it reaches at each mm along it, how square it is round there, and how sharp the crease is where it meets the chest. `arm.widest` and `arm.dome` go with them |
| `arm.fold` | How the top and outside of a shoulder plate are painted from what the front and back show, without repeating its rim, its pale edge or its scars. `at` is `[[mm along the arm, first angle, last angle], ...]`, `from` is where the rim ends, `wipe` is wider than a scar in pixels, and `seen` is how squarely a picture must see the plate to be trusted |
| `arm.fold.below` | For a cape over the shoulder: how far down the sleeve its hem lies. The cape is painted from the side like the body, and only the sleeve under it by `arm.fold` |
| `body.shoulder` | The row above which the side pictures show the shoulder themselves |
| `body.strap` | A strap that slants in front and behind and is painted level from the side: its middle line in the front picture, its row and width in the side one, and the rows between which the cloth gives way |
| `body.ridge` | The top of the shoulders, which no picture sees. What the front and back show just under their outline is carried over to meet |
| `body.ridge.arms` | `true` carries it over the shoulder plates too, so a rim runs on unbroken from front to back |
| `body.ridge.soft` | `true` for a cloth sleeve sewn on at the shoulder, or its paint changes at the crease along a ragged line. With `arms` |
| `body.ridge.other` | The side a braid or a strap hangs over, -1 for the left of the front picture and 1 for the right. The top of that shoulder takes its paint from the other one |
| `body.drape`, `body.lid` | How a mantle goes with the arms, and what covers its top |
| `body.lid.tall`, `body.lid.in`, `body.lid.arms` | For a mantle of fur. How many rows of the back picture it is taken from, folded back and forth. How much narrower it is taken. Between which two distances from the middle, in mm, it starts to come down over the shoulders |
| `body.lid.wide`, `.band`, `.rest`, `.up` | How far across the back picture is folded for the lid, a band beside a hood to take it from in place of the middle, whether it also covers what no picture shows beside the neck, and how flat a place must lie to be under it |
| `body.once` | `true` keeps the first way the skin was laid flat, even where a patch got too little of the picture or two patches share one. Only for the eleven people made before that was mended, so they rebuild the same. Not for anyone new |
| `body.unfold` | `true` lays flat any triangle of the body that was doubled over when it was made light, which shows as a dark speck on smooth cloth in the lower levels. For everyone new |
| `body.ragged` | How many rows above the hem its outline can be trusted, in front and from the side. The painted hem of a long gown rounds in at its corners: give a number past where that starts, such as `[26, 12]`, and the hem is cut straight |
| `body.belt` | How many rows under the waist leather may be, if a belt's colour is found lower down where there is none |
| `head.half`, `body.half` | How wide the jaw, neck and shoulders are where loose hair hides them from ahead |
| `head.top`, `head.square` | The row the skull starts at under a bun, and how square the head is at each row. 2 is round |
| `head.give` | How far `head.both` may push the skin in, in mm |
| `head.front`, `head.sides` | Where the face picture gives way to the side ones, by how far the skin turns, and down to where the side close-ups are used |
| `head.short` | Short hair all round: how wide a pale lock may be and still be hair, in mm. It then stands out behind the ears and is painted down to the nape |
| `head.tones` | The tone of the skin and of the hair, `[[L, a, b], [L, a, b]]`, for a bald crown over grey hair at the sides. What is read there is half of each, so the two come out alike and the hair is laid flat. `captain-toma-kral` has it |
| `head.long` | Loose hair to the shoulders. `pale` is how wide a pale lock may be and still be hair, in mm. Past `from`, a turn from straight ahead in radians, there is nothing but hair. `over` moves the seam behind the ear back by this many mm |
| `head.flat` | Where hair starts to lie flat over the ears and where it is flat, in mm above the ear’s top. `[34, -14]` unless told. Less for hair swept over the ears |
| `head.whorl` | The crown of a bare head, which no picture sees. The back close-up is laid flat on it: `at` is the whorl in that picture, `z` where it lies on the head, and `reach` is `[half width, back, front]` in mm |
| `head.beard` | The row a long beard is painted down to from the close-ups. With `head.beside`, where the front gives way to the sides on it, and `head.tone`, the rows where bare skin shows |
| `head.hide` | Areas of a close-up not to be used, such as the ears seen from behind. `whole: true` beside `back` leaves the same places out of the whole back picture too |
| `head.light` | How far the light painted on the skin is evened, 0 to 1 |
| `head.mirror` | `true` takes both the shape and the paint of the right side for both. `"shape"` leaves the paint, for a scar on one side |
| `head.tuck`, `head.under` | For an open collar, how far the neck goes in, in mm, and over which rows. 8, from 8 to 32 rows under `head.neck`. `body.ahead` must meet the painted neck over the same rows, or a ring shows where one ends |
| `head.cover` | A hat, a kerchief or a cap: all above this line is not skin. `[row in front, row behind]`, or `[[degrees from straight ahead, row], ...]` for a cap with an edge. Also for hair whose pale shine is taken for skin and leaves a dent |
| `head.dome` | `true` for a shaved head: the skin itself is drawn up to its very top |
| `head.scale` | How large the close-up of the face lies in the whole front picture, `[least, most]`. `[0.27, 0.39]` for a child, a halfling or a gnome, whose head is large for their height. Without it the face comes out small, with a long bare neck under it. If the build prints a scale at the least you gave, the close-up is still too large and shows as a second chin: go lower, as `goose-girl` did with `[0.21, 0.39]` |
| `head.most` | How far hair or a hat may stand out from the head, in mm. 60 unless told. More for a brim. 26 to 46 for short hair that was painted like a helmet, which then closes over the crown as a dome |
| `head.rim` | A helmet or a brim whose edge each picture draws at another height, so it steps or shows twice where two pictures meet. It says where the edge and the band above it really run all round and where each picture draws them, and the paint is drawn up or down to fit. Hair under a brim is held in, and `under` gives the inside of the brim its tone. The fields are in `rimmed` in `shape.py`. The three guards of the City Watch have it |
| `head.ears` | Pointed or large ears: where the tip goes, `[out, up, ahead]` in mm |
| `head.press` | Ears under a cap, pressed to this many mm off the skull |
| `head.high` | `true` for a collar that stands higher behind than the chin does ahead |
| `head.grey` | `true` for grey hair or a grey hood, which looks like the ground in a close-up |
| `head.even` | `true` gives each close-up one tone, where two pictures draw the hairline in different places |
| `head.level` | For an open neck: `[[degrees from straight ahead, row], ...]`, where cloth begins all round. Between the jaw and there the crease where the head's neck meets the body's is smoothed away. A third number is the row a coif or hair ends at, if it hangs lower than the jaw |
| `head.bare` | `[mm, 0 to 1]`. Bare neck takes the tone most of the skin this far round it has, so no picture's edge shows as a dark patch. `[20, 0.85]` for anyone with an open neck |
| `blue` | How blue the ground of the pictures is, a Lab `b`. Anything bluer counts as ground showing through and is painted over. -8 to -15. Not for someone in blue |
| `head.hood` | A hood round a real head, see [Hoods](#hoods) |
| `heads.right` | A close-up of the right side of its own, if the two sides of the face differ |
| `gear` | Hard things worn, each from its own painting and fixed to one bone: a sheathed sword, a mace, an earring. The fields are in `gear.py` |
| `hangs` | Cloth that hangs free, such as a cape, a coat's tails or an apron, each from one painting of it laid flat. The fields are in `cloth.py`. Give a cape `drape` 1, `folds` about `[7, 44, 0.3]` and `wall` `[7, 16, 26]`, or it reads as a board |
| `calm` | Clothes painted in hard streaks: how far their light and dark are drawn together, 0 to 1. Seams, edges and weave stay. 0.65 for velvet that looked like zebra |
| `pose` | Hands that hold something, where the arms rest, how wide the feet stand and a seat. The fields are in `pose.ts` |
| `touch` | Places painted again from an angle no picture shows, see [The tops of the shoulders](#the-tops-of-the-shoulders) |
| `clips` | Moves beyond the six everyone has, such as Swing and Block, written as the paid figures' briefs write them |
| `about.motion` | Which of those the game plays for a blow or a dodge |
| `lumpReach` | How far out a lump goes, if more than 90 mm |
| `steel` | The colour of bare and of painted plate, so it shines and the cloth beside it does not. `light`, two lightness values, keeps grey wool and mail dull: nothing under the first shines, everything over the second does |
| `cloth`, `cloth.seen` | The main cloth's colour, so painted light can be taken off it, and that colour in each picture, so they can be matched |
| `about` | Name, role, date and walking speed for the shelf |

Without `head.real`, `head.seen` matters most, on a skull or a full mask too. Mark eight or nine features that show in both close-ups: eye corner, brow end, nose wing, mouth corner, hairline, sideburn. Without them the face looks right from the front and wrong from the side. That was the Townswoman's fault. Do not mark the jaw's outline: it is a different place on the face in each picture.

### Hoods

The hood is one shell with the real head inside it. Paint `head-left` and `head-back` close-ups with it up. In `head.hood`:

| Field | What it is |
|---|---|
| `rim` | The edge of the opening in the side picture, from the brow down to the throat: `[[row, column], ...]`. Let it run straight down at the end. If it turns ahead to the throat, there is a ledge under the chin |
| `half` | How far that edge is from the middle in the front picture, beside the face: `[[row, columns], ...]`. It is the opening’s half width and about 8 columns of hem, from the opening’s first row, where it is 14 to 18 columns more. It is not the outline of the hood |
| `foot` | Where a cap ends above the neck, from the rim's last place back to the nape |
| `wall`, `deep` | How thick the cloth is, and how far back the hollow goes, in mm. `[[row, mm], ...]` where hair fills the hood over the ears: 1 down to the brow and 32 from below the ears, or there is a hole at the temple |
| `open` | The opening as the front picture shows it: `[[row, half width], ...]`, or `[[row, first column, last column], ...]`. It cuts the edge over the brow and under the chin, and says what the hood covers |
| `seen` | The rim as the side picture paints it, if that is not the edge the shape should have |
| `soft` | How many columns inside the edge the paint is taken from, or `[[row, columns], ...]`. Few by the brows |
| `clear` | How far behind the rim a picture must see to be trusted, in mm |
| `lined` | The inside is painted from the front close-up, with the face and the hem left out, so a green lining is green. The number is how light it stays far in, 1 for not darker at all. 0.55 to 0.8. Without it the inside is a dark shade of the hood’s own cloth |
| `inner` | A plain lining in the cloth’s own tone in place of the dark one, this light far in. 0.4. Judges call a black inside a hole, and a painted one ghosted |
| `hair` | For long hair that hangs inside the hood: from how far ahead of the rim, in mm, all bare skin behind the hair is hair too. 24. Without it an ear and a strip of neck show behind a painted strand |
| `ears` | `false` where hair and the hood cover the ears. The skin is drawn flat over them, or an ear comes through the edge of the cloth |

The inside of a hood is kept dark by the red channel of the roughness map, or the game’s light makes it grey. Skin beside the hood that no picture shows is filled smoothly from the skin around it. The shadow under a chin is wiped off a bare neck. Under a hood it stays, and `head.shade` keeps it for anyone else.

Streaky hood cloth, a flat brow edge and a dark gap at the collar are what judges mark down first.

### Someone who sits

1. Give `pose.seat`, and `pose.arms.Seated` with `"on": "seat"` for a hand on a thigh. The build prints `sits X m tall`.
2. In each staging set `"seated": true`, `height` to that number and the clip `Seated`. The set needs a stool or a chair under them.
3. Look from the side: the hips on the seat, the soles on the floor, the tunic over the thighs and not through them.

## 4. Build

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh <id>
```

It takes 5 to 10 minutes on a busy 8 GB Mac. After a change, start later with `make.sh <id> solid`, `bake`, `rig` or `pack`, keeping the same `PERSON_WORK`.

1. `normals.py` reads each surface's slope with DAViD.
2. `skull.py` runs if `head.real` is set. It finds 729 places on the face in each close-up and fits [Google's GNM Head](https://github.com/google/GNM) (Apache-2.0) to them all at once, so the eyes, nose, lips and ears are real shapes that lie under their paint. It also finds how far each side painting is turned, since a painted profile is not exact and Larya’s was 15 degrees off. It prints how far the fit is out.
3. `solid.py` builds a tube round each limb, the body and the head from the outlines, presses the slopes into them, and melts them into one closed skin.
4. `check.py` holds that skin against the pictures and says how far apart the outlines are.
5. `label.py` and `lighten.py` name the parts, thin the skin to three levels and lay each out flat.
6. `bake.py` lays the pictures on. Cloth that no picture saw is carried round from the front and back.
7. `rig.py` sets 52 bones, shares the points among them, and adds the shared hands in the person's own skin tone.
8. `view.py` draws every side of the body and the head to `<work>/view-body.png` and `view-head.png`.
9. `moves.ts` puts on Idle, Walk, Talk, Run, Hit and Fall, and packs three levels. In `lod1` and `lod2` it then makes the body, hands, gear and cloth one piece with one picture (`one-draw.ts`), so a person in a crowd is one draw call. `lod0` keeps its pieces. `shelf.py` registers them.

For quick rounds use `FINE=2.2 KEEP=46000 SIZE=2048 LEVELS=1`, up to the rig.

### The tops of the shoulders

No picture looks down on them, so trim smears there and the paint of a strap or a collar breaks. Blind judges marked figures down for it more than for anything else. Mend it once the rough build is right:

1. Put `"touch": [{ "name": "left" }, { "name": "right" }]` in `person.json`. `py touch.py places` prints it with the middle of each shoulder filled in.
2. `py touch.py ask` draws the paint as it is from above each shoulder, into `refs/touch-left-asked.png` and `touch-right-asked.png`.
3. `$=P touch-left touch-right` has Codex paint those again with only the smears mended. `prompts/touch-left.txt` may say what belongs there, such as how a collar runs on behind the neck.
4. Look at both. Nothing may have moved. Then `make.sh <id> bake` lays them back, on their own side, clear of the face and of anything hanging in front.

Other names mend other places, each with a shared prompt of its own:

| Name | What it mends |
|---|---|
| `neck-left`, `neck-right` | The jaw, the underside of a beard, the neck and the collar from beside them. With a hood, its rim too. Give these to everyone |
| `chin` | The chin and the throat of someone with no beard, from ahead and a little below. The shade painted under a chin otherwise lands on it and looks like stubble. For every woman and child. If it leaves specks or a change of tone at the side of the neck, give it `"r": [30, 48]` |
| `crown` | The top of the hair from above, which no picture sees. For everyone with bare hair, never for a hat, a hood or a bald head |
| `pate` | A bald crown, which comes out as a flat grey patch. `{ "name": "pate", "at": [0, 1768, -22], "up": 78, "wide": 330, "r": [72, 104], "head": true }` with `at` at the top of the head. Say in `prompts/touch-pate.txt` that it is bare skin and where the hair starts |
| `nape` | Long hair behind the neck, from behind: a band under a hat’s brim, a grey patch by a ponytail |
| `skirt-front`, `skirt-back`, `skirt-left`, `skirt-right` | A long gown or robe from the waist down, painted again as real cloth in place of streaks. Say its colour in `prompts/touch-skirt-front.txt` and the other three |
| the same four with `at`, `wide` and `all` | The torn hem of a short shirt and the trousers under it, together |

It works for any other place no picture shows. Give it a name, `at`, `turn` and `up`. The fields are in `touch.py`.

A bare grey patch that runs out to her edge is taken for the grey ground, and stays grey however well it was painted. Add `"solid": true` to that touch. Where the painter also drew them slimmer than the shape, `"solid": "fill"` carries the nearest paint out to the edge.

A touch leaves the face and the hair alone. Add `"head": true` to one that should paint there, such as the tip of a long ear seen from the side.

A short cape or a fur stole keeps a round patch of sleeve below the shoulder, where the arm was cut out. Say in `prompts/touch-left.txt` that the cape covers the whole shoulder, and give `left` and `right` `"r": [235, 290]` so they reach its edge.

Where the side picture shows the fist of the raised arm, knuckles can stay at the back of the shoulder. `left` and `right` look down from ahead and miss them. Add a look from behind, after those two: `{ "name": "side-left", "at": [130, 1430, -60], "turn": 122, "up": 18, "wide": 560, "r": [110, 155], "solid": true }`, and `side-right` with the first and the turn negative. Say in `prompts/touch-side-left.txt` that there is no hand there. The cowl-archer has both.

A shirt collar inside a hood shows through the hood when `neck-left` and `neck-right` paint it. Leave those two out, and give `chin` `"r": [42, 62], "soft": 45` so it stays on the throat and fades upward.

## 5. Look, from the side first

Look at `check.png` before any texture is laid, then at the two views. `LOOK` beside a picture means go and see why it is over its limit. Loose hair, a pouch, or a back painting that stands a little differently does no harm. A nose, a jaw or a shoulder does.

Judge these in order:

1. The face in full profile and at three quarters. Is anything doubled at the temple, the eye or the mouth?
2. The neck, the jaw and what hangs in front of them.
3. The shoulders and the outside of the sleeves. Is the cloth smeared?
4. The hem, all the way round.
5. The belt and any strap. Is anything there twice? Does the strap run on unbroken from front to side to back?
6. The legs from the side, in the middle of Walk, Run and any blow. Do they bend at the knee? Does a thigh come through the hem?

Then see it under the game's light, standing and moving. `assets:views` needs a dev server and a Chrome with a debugging port. Use a free port, another session may have one.

```sh
STAGE_BASE=http://localhost:3000 STAGE_CDP_PORT=9491 pnpm assets:views <id> --out=<folder> --lod=1 --moves=Idle@1,Walk@0.4,Walk@0.9,Talk@1.5
# close, from three sides, all in one page load
STAGE_BASE=http://localhost:3000 STAGE_CDP_PORT=9491 node asset-library/pipeline/extras/stills.mjs <id> face.jpg 3 "0,1.57,0.04:-0.36,1.6,0.65|0,1.57,0.04:0,1.58,0.76|0,1.57,0.04:0.43,1.6,0.6" "Idle@0.5"
```

### When something looks wrong

Larya's legs, face and strap were each sent back once. Every fault was found the same way:

1. **Look from where it was seen.** Take the same angle and distance as the picture that came back. Most faults hide from straight ahead.
2. **Part the paint from the shape.** `make.sh <id> apart out.png 160 3.6 0,-40,-75,40` draws the paint with no light, and under it the shape with no paint. The numbers are the row to look at, pixels to the millimetre, and turns. A turn below 0 shows the right side.
3. **If it is the paint, ask who painted it.** `make.sh <id> who out.png 200 3.4 0,-40,-75,40` gives each picture a colour. It takes ten seconds and answers what a guess does not.
4. **Mend the cause for everyone.** Add a field that says what is true of the person, such as where a strap runs. Do not touch up the texture.
5. **Build beside the shelf.** `OUT=<folder>` leaves the figure John is looking at alone until the new one is better. After the shape is right, `bake` is enough and takes a minute.
6. **Look again from the same angle,** then from the others, then in the scene.

| What you see | What it was | What mends it |
|---|---|---|
| The face is right from ahead and wrong at three quarters | Slopes pressed into a tube are not a face | `head.real` |
| Features of the side close-up lie beside those of the face | The painted profile is turned toward you. Larya’s was by 15 degrees | `head.real`, which finds the turn. Never take a painted profile as exact |
| Crumbs along the lips, or a ledge round the neck | The real head and the tube meet there | Already mended in `solid.py`. Look for it on a new head |
| Hair behind one ear is blurred | It shared the face's piece of the texture and got what was left | Already mended in `lighten.py` |
| A dark patch with a hard edge in hanging hair | The front picture painted hair that only the sides see | `lumps[].sides`, down to the end of the hair |
| Thighs stay behind when the knee lifts | A long hem had hidden that the whole leg went with the shin | `leg.bend`, `skirt.hip` |
| A strap or belt breaks at the side | Two paintings disagree about its slant | `body.strap` |
| A hand, a cuff or a torn edge on the body under an arm | The arm points at you in the side picture and covers it | `views.*.hide` with `views.*.plain` |
| Smears or a hard line on top of the shoulders | No picture looks down on them | `touch`, or `body.ridge` where there is no trim |
| Pale streaks, a second scar or a pointed rim on top of a shoulder plate | The front picture was mirrored over it, edge light and all | `arm.fold` and `body.ridge.arms` |
| A bald, blurred patch or a grey fleck on the crown | No picture looks down on it. Look from above, since a scene's camera may | `head.whorl` |
| Dark smears on the very top of a helmet | No picture looks down on it | A touch named `helm`, with `at` 45 mm under the top, `up` 84, `r` `[82, 118]` and `"head": true` |
| A brim comes out of an eye, or a second dark rim runs behind the ears | The dark under the brim was taken for hair, which may stand out as far as the brim | `head.rim` |
| A helmet’s edge or its band steps at the temple | Painters draw it at another height from each side | `head.rim` |
| Pale grey smears on dark skin or mail at the throat | `head.bare` looked for skin and found mail | Leave `head.bare` out under a mail hood, and give `head.shade` |
| A dark sliver with a ragged edge on a rim | The picture was taken not to see it | `views.*.near` |
| A shoulder plate's rim is painted on the chest | The arm is round and narrow where the plate should cover the chest | `arm.root` along the rim, `arm.square`, and a narrower `body.half` under it |
| A gap or a notch between a shoulder plate and the arm | The plate was half chest and half arm. The chest ended in a thin wing, and the arm began lower | `arm.cut` up to the neckline, so the whole plate is arm, with `arm.root` along its rim, `arm.square`, and `body.half` under it. Lady Astrid has it |
| Trim of the old shape comes back after the shape is changed | Every `touch` painted before still shows it, the necks and the chin too | Take those pictures out of `refs`, bake, `touch.py ask`, and paint them again. The one laid last wins, so mind the order in `touch` |
| Bands zigzag down the outside of an arm in plate, or step where the back begins | The front and back pictures meet there and disagree | Touches named `side-left`, `turn` 80, and `back-left`, `turn` 140, with `solid`, and the same for the right. Lady Astrid has all four |
| A second ear in the hair behind the ear | The back close-up paints its ear on the side of the hair | `head.hide` |
| A hard light line across the cheek over a beard | The top of the beard’s lump is a shelf | First rings of `lumps` that start inside the face, and `melt` about 22 |
| A mace head is striped from its side | It was cut out like a biscuit | `round` in its `gear` |
| A thin ledge from the eye to the top of the ear on a shaved head, or a small cap on its crown | The stubble may stand as far out as the painted ears, and a crown of hair is lifted and squeezed a little | `head.most` 2, and `head.dome`, which leaves the skin’s own crown as it is |
| A coil of rope is a flat plate | It was cut out like a biscuit | `coil` in its `gear`, which winds one painted strand into loops |
| Pits, a ledge or bare skin in long hair | Pale locks were taken for skin | `head.long` |
| The breast is black or cracked under a fur mantle | The back of the mantle hid it from the front picture | `lumps[].behind` |
| Mail or a dark hole on top of a shoulder under fur | The mantle’s lid stopped short of the arm | `body.lid.arms` |
| A second jaw, or a box under the chin | The neck was cut above the chin, so the jaw ran straight down into the collar | `head.neck` about 18 rows below `head.chin`, with `head.under` below that |
| The neck stands out over the collar behind | The body starts too low, and its first 22 mm are drawn in | `body.top` some 18 rows above the collar’s edge |
| A pale arch or arrows on the outside of a plain sleeve | The painted edge light of the sleeve was mirrored over it | `arm.fold` with `wipe` 25 and `from` -999 |
| A ragged line where the sleeve is sewn on | The paint changes at the crease | `body.ridge.arms` with `body.ridge.soft` |
| The colour of a waistcoat on top of a shirt sleeve | The sleeve took its paint from the picture's edge, where the waistcoat is | `arm.fold` with `from` past the waistcoat, and `body.shoulder` |
| Ground on top of a shoulder or a collar | The shape is a little taller there than the painting | More `body.ridge.under`, and `from` clear of the collar |
| A flat grey-blue pad on top of both shoulders of a dress | The arm starts too high, and its round top stands over the painted shoulder | `arm.shoulder` some 18 rows lower, `arm.dome` 18 to 30, and `body.ridge.under` 24 |
| Pale spots on an earring | Its rim is seen edge on | A smaller second `turn`, and less `deep` |
| A ring round an open neck | The neck and the body end in the air beside each other | `head.tuck` with `head.under`, and `body.ahead` along the painted neck. Start `body.top` about 48 rows above `head.neck`, because its first 22 mm are drawn in |
| A dent or a swirl in smooth hair behind | Its shine was taken for skin | `head.cover` |
| A long skirt is stretched and smeared between the feet | They stand wide apart in Idle and the cloth goes with them | `pose.stance`, each foot some 6% of the height from the middle |
| Fingers inside a thing that is held, or the thing hanging under the hand | The hand was closed for a thinner one | Less `pose.grip` for a thick one, and its `at` one radius and 15 mm out of the palm |
| A cape like a board | Its folds are an even wave | `drape` in its `hangs` |
| A cape’s gold border shows only at the hem, or stands in from the edge | It was painted narrower at the top than at the foot | `even` in its `hangs` |
| The tails of a coat are another colour than the coat | Two paintings, and the bake evens only the body | `like` in its `hangs`, with its first ring some 15 mm over the coat’s hem |
| A ledge where the tails of a coat begin | Their first ring lies outside the coat | A first ring some 15 mm narrower all round than the coat’s hem, and the second one just under the hem as wide as it, so they come out from under it |
| The day shows through between a hood and the temple | The skin is a thin shell with nothing behind it | Already mended in `solid.py`, which fills the head behind the brow |
| Short hair stands out over the ears like a cap | It goes from its full depth to flat in too short a way | A longer `head.flat`, such as `[74, -24]`, and `head.most` 46 |
| Dark gaps between a short shirt and the trousers | The hem and the trousers are two shapes with shade painted between them | `leg.melt` about 34 |
| A thin spike out of a thigh | The tips of the fingers reach below `arm.cut` | A last row in `arm.cut` some 15 rows below the fingertips |
| A step in short hair beside the ears | Tufts that stand off in the front painting end all at once | Take the tufts out of the front and back paintings, down to a smooth outline |
| A sword hand is inside the hip, or its blade goes through the leg | The shared clips were made for a thinner person with nothing in hand | `pose.arms` for Idle, Walk, Talk and Hit with the fist clear of the hip, and `up` in its `gear` pointing down and a little ahead |
| A quiver or a bow stands off the back, its foot most of all | It was placed on the straight pose, and the upper back leans ahead in Idle | The fourth number of `turn` between -10 and -19, and `at` closer in. Look from the side in Idle |
| Shoes painted on the front of a long hem | `views.*.sag` was measured on a coat's edge and used on the gown under it | 0 in `sag` for that row |
| Shoes that burst through a long hem | They are taller than what shows under it | `foot.high` no more than the height of shoe the picture shows |
| A ring where a bare neck meets the chest, or jagged dark patches on it | Two shapes and four pictures meet there | `head.level` and `head.bare` |
| One shoulder or one leg is blurred | Pieces of the texture lie over each other, or thin ones are squeezed | Already mended in `lighten.py`, which lays them out again. It prints how much is thin |

## 6. Check

```sh
for c in mesh weights clips weapons arms legs; do pnpm assets:$c <id>; done
pnpm assets:review <id> --check-only
```

Weights, clips and weapons must pass. Mesh fails on folds inside the cuffs and under the arms, as our paid figures do. Arms and legs go over a limit, mostly in Talk, Run and Fall, and so do our paid figures. Once it is on the shelf run `pnpm assets:legs <id> --write`, which measures the walking speed and puts it in `about.speed` and `figure.json`, so the feet do not slide.

Then have judges who have not seen the build score it beside a figure already in the crowd: same camera, light and moment, names hidden, order shuffled, and one crop as close as the asset page zooms. Keep it if it wins or ties. `judge.sh` takes the pictures and hides who is who, with the same server and Chrome as `stills.mjs`. Give one judge folder `a` and another folder `b`.

```sh
STAGE_BASE=http://localhost:3000 STAGE_CDP_PORT=9491 zsh asset-library/pipeline/extras/judge.sh <id> <other> <folder>
```

## 7. Put it in the game

1. Card pictures: `front.webp` and `back.webp`, 768 by 1024, the painting widened with its own ground and never squeezed: `uv run -q --no-project --with pillow --with numpy python asset-library/pipeline/extras/cards.py $R asset-library/characters/<id>`. `pnpm assets:thumbs <id>` takes the thumbnail.
2. Write `characters/<id>/build/README.md`: who it is, sizes, hashes, what the judges said, known faults.
3. Add it to a crowd in `asset-library/crowds/<name>.json`, with its height, its walking pace and the kinds of passer-by it can stand for. `asset-library/crowds.ts` says which places draw on that crowd and who does not belong there. Every other one wears the clothes it was painted in, and the rest a dye. Say where its clothes start and end in `asset-library/crowds/dyes.json`, hem then collar, as shares of its height. A uniform is not dyed and has no line there. `masked` in the crowd's list lets a masked figure stand in a crowd when someone on the cast wears the same mask.
4. For the far crowd, run `STAGE_BASE=http://localhost:3000 STAGE_CDP_PORT=<port> node asset-library/pipeline/crowd-cards.mjs <library>`. It takes a flat picture of each figure, so a passer-by far off is the same person as near by. `pnpm stage:sync` puts it on the asset host.
5. Run `pnpm typecheck` and `pnpm exec tsx --test asset-library/environments.test.ts`.
6. Commit the small files. Then John runs `pnpm assets:sync <id> && pnpm assets:archive <id>`, and deploys the site. Players on the desktop app get it with the next release.

## Known limits

- The skirt is closed underneath and has no cloth of its own. It swings with the legs and stands up like a bell in a fall.
- The face does not move.
- Every extra has the same hands, at their own size and skin tone.
- Trousers, thigh boots, bare arms, a mantle, a fur mantle, loose long hair, a tunic, a gown, a sheathed sword, an axe, a long beard, a mace, plate armour, a hood, a hat, a cape, a coat with tails, an apron, a lute, a mask, a beaked mask, a skeleton, a bow and quiver, children and people of three and four feet have been tried. Wings and a tail have not.
- See-through cloth cannot be made. A veil is left off, or painted on the face.

## If you change a script

Everyone already made must still rebuild the same, byte for byte. This builds a person with the scripts as committed and as they are now, and compares. Name a commit after the person to compare with the scripts of that commit instead of the last one. Run it for the first eight people, one after the other, four to six minutes each. Their pictures are in the private bucket as `refs.tar`, one per person. `pnpm media:archive --list <id>` finds it and `pnpm media:fetch <path>` brings it back.

```sh
PERSON_REFS=~/Desktop/d20-asset-library/townswoman-opus/refs zsh asset-library/pipeline/extras/same.sh townswoman
for i in oak-warden larya-halloway larya-kinswoman larya-retainer barok-redbeard barok-bruiser barok-sellsword; do
  zsh asset-library/pipeline/extras/same.sh $i
done
```

In `shape.py`, anything that would change the Townswoman goes behind `NEW`, anything that would change the Oak-Warden goes behind `EVEN`, and anything that would change Larya or Barok goes behind `FOUR`. Everything since is behind a field of its own, so a person without the field is built as before.
