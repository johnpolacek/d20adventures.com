# Extras: background people made for nothing

How to make a person for a crowd or a small part, from a written description to a rigged figure in the game. No paid model maker, no paid rigger. The pictures come from the Codex CLI on a ChatGPT login and everything else runs on this Mac.

Use it for people who are not featured. Heroes and named characters still go through [the current build](../../README.md#the-way-a-shipped-figure-is-made-now): the owner compared both ways on Thalbern on 2026-12-21 and kept the hand sculpt in play.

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
- Nothing thin or loose: no staff, no hanging scarf, no cape. It cannot be built from outlines.
- A beard, a braid, a mantle and wide sleeves all work now.

Paint three candidates and let John pick before building one.

Someone who already has cards keeps their face and clothes, so there are no candidates. Put `"card": "welcome-to-kordavos/larya"` in `person.json`, and the front is painted from their own front and back card. In `front.txt` say what must stay the same, then what changes for the modelling.

## 2. Paint the pictures

Copy `characters/oak-warden/build/prompts` to `characters/<id>/build/prompts` and rewrite who the person is in each. `prompts/style.txt`, `pose.txt` and `head.txt` beside this file are added for you, and the front picture is sent with five of our own cards so the hand matches.

```sh
P="pnpm exec tsx asset-library/pipeline/extras/paint.ts <id>"
$=P front                      # look at it, and paint it again until it is right
$=P left back face             # each takes about a minute
$=P right                      # only if the two sides differ
$=P head-left head-back        # needs "crop" in person.json, see below
$=P left-again                 # a picture painted again with only what prompts/left-again.txt names changed
$=P gear-sword                 # one belonging alone, for someone with cards, see "gear" below
```

Before going on, look for:

- The arms are straight, clear of the body, and 45 degrees out. In the side picture the near arm points at you.
- The front and the back line up when laid over each other.
- A thing on the belt is in the same place in the front and side pictures. Codex often moves it. Paint again, or hide one of the two with `hide`.
- The clothes and the face are one style with our cards. A photograph is a failure.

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

| Field | What it is |
|---|---|
| `recipe` | 2 for anyone new. 1 is how the Townswoman was made and is kept so she can be made again |
| `views.*.rows` | The same landmarks in each picture, top to bottom. Add one wherever the pictures disagree |
| `views.*.cx` | The middle column. In the side picture, the column that stands for the middle of the body |
| `views.*.straighten` | Rows slid sideways, if the person leans |
| `views.*.sag` | A hem painted as a curve, made level |
| `views.*.hide` | Areas of a picture not to be used |
| `head.seen`, `head.both` | Face features found in both close-ups. `pairs` turns the first into the second |
| `head.ahead`, `body.ahead` | The front edge from the side, where a beard or a belt hides it |
| `lumps` | A beard, a braid, a clasp, anything that stands off the body. Rows of middle, half width, front, back |
| `arm.cut`, `arm.hidden` | Where the sleeve starts, and how much of it a mantle covers |
| `arm.cuff`, `arm.mark` | A hollow sleeve end, and a tattoo to lay on the hand |
| `body.drape`, `body.lid` | How a mantle goes with the arms, and what covers its top |
| `head.half`, `body.half` | How wide the jaw, neck and shoulders are where loose hair hides them from ahead |
| `head.mirror` | `true` takes both the shape and the paint of the right side for both. `"shape"` leaves the paint, for a scar on one side |
| `heads.right` | A close-up of the right side of its own, if the two sides of the face differ |
| `gear` | Hard things worn, each from its own painting and fixed to one bone: a sheathed sword, a mace, an earring. The fields are in `gear.py` |
| `clips` | Moves beyond the six everyone has, such as Swing and Block, written as the paid figures' briefs write them |
| `about.motion` | Which of those the game plays for a blow or a dodge |
| `lumpReach` | How far out a lump goes, if more than 90 mm |
| `cloth` | The main cloth's colour, so painted light can be taken off it |
| `about` | Name, role, date and walking speed for the shelf |

`head.seen` matters most. Mark eight or nine features that show in both close-ups: eye corner, brow end, nose wing, mouth corner, hairline, sideburn. Without them the face looks right from the front and wrong from the side. That was the Townswoman's fault.

## 4. Build

```sh
PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh <id>
```

It takes 5 to 10 minutes on a busy 8 GB Mac. After a change, start later with `make.sh <id> solid`, `bake`, `rig` or `pack`, keeping the same `PERSON_WORK`.

1. `normals.py` reads each surface's slope with DAViD.
2. `solid.py` builds a tube round each limb, the body and the head from the outlines, presses the slopes into them, and melts them into one closed skin.
3. `check.py` holds that skin against the pictures and says how far apart the outlines are.
4. `label.py` and `lighten.py` name the parts, thin the skin to three levels and lay each out flat.
5. `bake.py` lays the pictures on. Cloth that no picture saw is carried round from the front and back.
6. `rig.py` sets 52 bones, shares the points among them, and adds the shared hands in the person's own skin tone.
7. `view.py` draws every side of the body and the head to `<work>/view-body.png` and `view-head.png`.
8. `moves.ts` puts on Idle, Walk, Talk, Run, Hit and Fall, and packs three levels. `shelf.py` registers them.

For quick rounds use `FINE=2.2 KEEP=46000 SIZE=2048 LEVELS=1`, up to the rig.

## 5. Look, from the side first

Look at `check.png` before any texture is laid, then at the two views. `LOOK` beside a picture means go and see why it is over its limit. Loose hair, a pouch, or a back painting that stands a little differently does no harm. A nose, a jaw or a shoulder does.

Judge these in order:

1. The face in full profile and at three quarters. Is anything doubled at the temple, the eye or the mouth?
2. The neck, the jaw and what hangs in front of them.
3. The shoulders and the outside of the sleeves. Is the cloth smeared?
4. The hem, all the way round.
5. The belt. Is anything there twice?

Then see it under the game's light, standing and moving. `assets:views` needs a dev server and a Chrome with a debugging port. Use a free port, another session may have one.

```sh
STAGE_BASE=http://localhost:3000 STAGE_CDP_PORT=9491 pnpm assets:views <id> --out=<folder> --lod=1 --moves=Idle@1,Walk@0.4,Walk@0.9,Talk@1.5
```

## 6. Check

```sh
for c in mesh weights clips weapons arms legs; do pnpm assets:$c <id>; done
pnpm assets:review <id> --check-only
```

Weights, clips and weapons must pass. Mesh fails on folds inside the cuffs and under the arms, as our paid figures do. Arms and legs go over a limit, mostly in Talk, Run and Fall, and so do our paid figures. Put the walking speed `assets:legs` measures into `about.speed`, so the feet do not slide.

Then have judges who have not seen the build score it beside a figure already in the crowd: same camera, light and moment, names hidden, order shuffled, and one crop as close as the asset page zooms. Keep it if it wins or ties.

## 7. Put it in the game

1. Card pictures: `front.webp` and `back.webp`, 768 by 1024, the painting widened with its own ground and never squeezed. `pnpm assets:thumbs <id>` takes the thumbnail.
2. Write `characters/<id>/build/README.md`: who it is, sizes, hashes, what the judges said, known faults.
3. Add it to a set's `crowdFigures` in `asset-library/looks.ts`, with the kinds of passer-by it can stand for.
4. Run `pnpm typecheck` and `pnpm exec tsx --test asset-library/environments.test.ts`.
5. Commit the small files. Then John runs `pnpm assets:sync <id> && pnpm assets:archive <id>`, and deploys the site. Players on the desktop app get it with the next release.

## Known limits

- The skirt is closed underneath and has no cloth of its own. It swings with the legs and stands up like a bell in a fall.
- The face does not move.
- Every extra has the same hands, at their own size and skin tone.
- Trousers, a mantle, a tunic and a gown have been tried. Armour, a hood, wings and a tail have not.

## If you change a script

The Townswoman must still rebuild byte for byte. Build her to another folder and compare:

```sh
OUT=$(mktemp -d) PERSON_REFS=~/Desktop/d20-asset-library/townswoman-opus/refs PERSON_WORK=$(mktemp -d) zsh asset-library/pipeline/extras/make.sh townswoman
```

The hashes are in her README. Anything that would change her goes behind `NEW` in `shape.py`.
