import { z } from "zod"
import { deg, idName, num, size, vec2, vec3 } from "../builders/types"
import { type WeaponId, weaponIds } from "../figures/armory"
import { MOVE_KINDS } from "../figures/uses"
import { ELEMENTS } from "./elements"
import { ambienceSchema } from "./set"

// Staging spec v1 (`d20.stage.staging`), minimal for phase 2: which set, who stands where, and the shots that frame
// them. Scripts, ambient loops and beats come later (Stageview phases 3–4).

// Art must come from this app (`/stage/...`, or a figure of the asset library at `/asset-library/characters/...`, or another owner's at `/shelf/<owner>/figures/...`, figures/ref.ts), the project's asset bucket, or a blob URL the page made itself (a hero's
// art painted on the player's machine); a staging never points players' browsers at an arbitrary host.
const ASSET_HOSTS = [/^https:\/\/[a-z0-9-]+\.s3\.[a-z0-9-]+\.amazonaws\.com\//, /^https:\/\/[a-z0-9-]+\.s3\.amazonaws\.com\//]
export const assetUrl = z
  .string()
  .max(1000)
  .refine(
    (u) =>
      !u.includes("..") &&
      (/^\/(stage|hero-art|hero-figures|asset-library\/characters|shelf\/[a-z0-9-]+\/figures)\/[A-Za-z0-9/_.-]+$/.test(u) ||
        /^blob:[a-z]+:\/\/[A-Za-z0-9.:-]+\/[a-f0-9-]+$/.test(u) ||
        ASSET_HOSTS.some((re) => re.test(u))),
    "asset URLs must be /stage/…, /hero-art/…, /hero-figures/…, /asset-library/characters/… or /shelf/<owner>/figures/… paths, page blobs or the asset bucket"
  )

// Where to look: degrees, another cast member, a mark, or a point.
const facing = z.union([deg, idName, vec2])

const castMember = z
  .object({
    id: idName,
    name: z.string().min(1).max(80),
    role: z.string().max(160).default(""),
    height: size(4),
    art: z.object({ front: assetUrl, back: assetUrl.optional(), portrait: assetUrl.optional() }).strict(),
    // A rigged, animated glTF figure shown in place of the card while the stage's `figures` flag is on: its clips by
    // name, the nodes left out (a pack's spare weapons and shields), and how fast the idle plays. `ownLight` and
    // `turn` are for a figure built from the character's paintings, `walk` plays while they walk, and `env` is how
    // much of a lit room it reflects, `rim` a light along its edges (figures/models.ts says what they do). A figure rigged by the asset library needs
    // no clip names: it plays the written ones. One with clips of its own says when each move `lands`, in seconds.
    // `flame` is where a torch they carry burns (held-flames.ts).
    figure: z
      .object({
        model: assetUrl,
        farModel: assetUrl.optional(),
        // Its moves past what is in its way (figures/travel.ts), where its model does not say which figure it is.
        travel: assetUrl.optional(),
        swingWeapon: z.enum(["warhammer", "quarterstaff"]).optional(),
        face: z.object({
          mouth: z.tuple([num(-200, 200), num(-200, 300), num(1, 100)]),
          eyes: z.tuple([num(-200, 200), num(-200, 300), num(1, 200), num(1, 100), num(1, 100)]),
        }).strict().optional(),
        idle: z.string().max(80).optional(),
        hit: z.string().max(80).optional(),
        fall: z.string().max(80).optional(),
        walk: z.string().max(80).optional(),
        gaits: z.partialRecord(z.enum(["sneak", "walk", "run", "sprint"]), z.object({ clip: z.string().max(80), speed: num(0.05, 20) }).strict()).optional(),
        moves: z.partialRecord(z.enum([...MOVE_KINDS, "dodge", "reel", "stumble"]), z.string().max(80)).optional(),
        lands: z.record(z.string().max(80), num(0, 10)).optional(),
        flame: z.object({ bone: z.string().max(80), at: z.tuple([num(-3, 3), num(-3, 3), num(-3, 3)]), height: num(0.05, 2).optional() }).strict().optional(),
        env: num(0, 2).optional(),
        envOutside: num(0, 2).optional(),
        rim: z
          .object({ color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "colours are #rrggbb"), strength: num(0, 4) })
          .strict()
          .optional(),
        tint: z.string().regex(/^#[0-9a-fA-F]{6}$/, "colours are #rrggbb").optional(),
        hide: z.array(z.string().max(80)).max(40).optional(),
        pace: num(0.1, 4).optional(),
        ownLight: z.boolean().optional(),
        plain: z.boolean().optional(),
        turn: num(0, 90).optional(),
      })
      .strict()
      .optional(),
    at: z.union([idName, vec2]),
    facing: facing.default(0),
    // Lying where they fell when the scene opens (a body left by an earlier encounter).
    down: z.boolean().optional(),
    // Standing this many metres up, on something raised: a roof, a balcony, a wall walk. Walks follow the floor from this level.
    y: num(0, 60).optional(),
    // The weapon a sentry stands about with, before any fight. Anyone else takes up theirs as a fight starts.
    holds: z.enum(weaponIds as [WeaponId, ...WeaponId[]]).optional(),
    // What they sound like when no person: a beast growls as it comes on and strikes, and cries out when struck.
    voice: z.enum(["beast", "owlbear"]).optional(),
    // Carries a lit Hooded Lantern, in hand and lighting the ground round them.
    lantern: z.literal(true).optional(),
    // Holds the standing idle pose completely still (background extras waiting in a line).
    still: z.boolean().optional(),
    // Height is measured to the crown while seated. A walk leaves the seat behind. "idle" is for a figure whose own idle
    // already sits: it is not posed again, its height is still its standing height, and its body stays on its seat.
    seated: z.union([z.boolean(), z.literal("idle")]).optional(),
  })
  .strict()

// `orbit` circles the camera round what it looks at, at this many degrees a second (negative goes the other way), until
// the next shot or the player's drag. `sweep` stops it, easing out, once it has gone this many degrees round: a reveal.
// A painted set's camera cannot leave its point and holds still.
const orbit = num(-45, 45).optional()
const sweep = num(1, 720).optional()
const absoluteShot = z.object({ position: vec3, target: vec3, fov: num(10, 120), orbit, sweep, label: z.string().max(80).optional() }).strict()
// A shot framed on the centroid of some cast members: camera at centroid + offset, looking at centroid + target. With
// `relative: "facing"` the offsets turn with the subjects' average facing (x to their left, z ahead of them).
const groupShot = z
  .object({
    subjects: z.array(idName).min(1).max(12),
    offset: vec3,
    target: vec3,
    relative: z.enum(["world", "facing"]).default("world"),
    fov: num(10, 120),
    orbit,
    sweep,
    label: z.string().max(80).optional(),
  })
  .strict()
// A shot on one cast member: `distance` metres away at `angle` degrees off their facing, camera at `height`, looking at `lookHeight`.
// `ahead` moves what is looked at that many metres in front of where they stand: a drake's head is well ahead of its feet.
const subjectShot = z
  .object({ subject: idName, distance: size(100), angle: deg, height: num(0, 100), lookHeight: num(0, 100), ahead: num(-20, 20).optional(), fov: num(10, 120), orbit, sweep, label: z.string().max(80).optional() })
  .strict()
export const stagingShot = z.union([absoluteShot, groupShot, subjectShot])
export type StagingShot = z.infer<typeof stagingShot>

export const stagingSpecSchema = z
  .object({
    format: z.literal("d20.stage.staging"),
    version: z.literal(1),
    id: z.string().regex(/^[a-z0-9][a-z0-9/-]{0,159}$/),
    set: z.string().regex(/^[a-z0-9][a-z0-9/-]{0,159}$/),
    // Override the set's usual sounds for this encounter.
    ambience: ambienceSchema,
    cast: z.array(castMember).max(32),
    shots: z.record(idName, stagingShot).default({}),
    // Who works each of the set's loops, the party's place in it, and what gets said.
    loops: z
      .record(
        idName,
        z
          .object({
            official: idName,
            party: z
              .object({
                members: z.array(idName).min(1).max(12),
                position: z.number().int().min(0).max(40).default(0),
                lateral: z.array(num(-5, 5)).max(12).optional(),
                pair: z.number().int().min(1).max(4).default(2),
              })
              .strict()
              .optional(),
            // Other named characters waiting in the line (a merchant just ahead of the party).
            cast: z
              .array(
                z
                  .object({
                    members: z.array(idName).min(1).max(6),
                    position: z.number().int().min(0).max(40),
                    lateral: z.array(num(-5, 5)).max(6).optional(),
                    pair: z.number().int().min(1).max(4).optional(),
                  })
                  .strict()
              )
              .max(8)
              .optional(),
            lines: z
              .object({
                next: z.array(z.string().max(200)).max(20).default([]),
                question: z.array(z.string().max(200)).max(20).default([]),
                replies: z.array(z.string().max(200)).max(60).default([]),
                fees: z.array(z.string().max(200)).max(20).default([]),
              })
              .strict(),
          })
          .strict()
      )
      .default({}),
    shot: idName.optional(),
    // An authored opening sequence as the encounter's narration begins: the camera opens and pauses on `from`
    // (defaulting to `shot`) while the opening reads, then slowly glides/orbits to `to` (or to the opening
    // paragraph's framing when `to` is omitted) over `duration` ms.
    opening: z
      .object({
        from: idName.optional(),
        to: idName.optional(),
        hold: num(0, 10000).optional(),
        duration: num(500, 30000).default(5500),
        ease: z.enum(["glide", "snap", "drift"]).default("glide"),
      })
      .strict()
      .optional(),
    // On a painted set, false shows the set as built, with its own crowd art: for a staging whose views the set's
    // paintings do not reach yet (`pnpm stage:check` lists them).
    painted: z.boolean().default(true),
    // Entrances the narration cues: while a turn's narration contains `when`, the cast member is offstage until the
    // paragraph that says it, then walks on from `from` (a mark or point) to their place, seen from `shot` (a set or
    // staging shot) when given. Narration without the phrase, such as a later round's, finds them already in place.
    // An entrance with no `when` only gives the shot, start and pace for an entrance the story tells ("from: treeLine").
    // `pace` is how they come on, over the story's own pace: `prowl` is slower than a stroll, a big beast in no hurry,
    // and the director shoots it from low where it will stop, the camera holding its ground as it comes, for as long as
    // it walks. A prowl takes the director's shot over the entrance's own, and the story waits on it.
    entrances: z
      .array(
        z
          .object({
            cast: idName,
            when: z.string().min(3).max(120).optional(),
            from: z.union([idName, vec2]).optional(),
            via: z.array(z.union([idName, vec2])).max(8).optional(),
            shot: idName.optional(),
            // The staff glows from this entrance until the first matching spell or the end of the passage.
            staffGlow: z.enum(ELEMENTS).optional(),
            pace: z.enum(["prowl", "stroll", "walk", "hurry", "sneak"]).optional(),
          })
          .strict()
      )
      .max(12)
      .default([]),
    // Walks the narration cues for someone already on stage: while a turn's narration contains `when`, they stand at
    // `from` (a mark or point) until the paragraph that says it, then walk by `via` to their place, at `pace` (`stroll`
    // is slower than a walk). Narration without the phrase finds them in place.
    walks: z
      .array(
        z
          .object({
            cast: idName,
            when: z.string().min(3).max(120),
            from: z.union([idName, vec2]),
            via: z
              .array(z.union([idName, vec2]))
              .max(8)
              .optional(),
            pace: z.enum(["stroll", "walk", "hurry", "sneak"]).optional(),
          })
          .strict()
      )
      .max(12)
      .default([]),
    // Exits, the mirror of entrances. While a turn's narration contains `when`, the cast member stays until the
    // paragraph that says it. Then they run to `to` (a mark or point) and are gone, or with no `to` fall where they
    // stand, onto their back with the head toward `lands` (a mark or point). A run goes by `via` first, in order: a walk
    // is one straight line or one doorway, so a way off a boat needs its turns named. The paragraph is seen from `shot` (a set
    // or staging shot) when given: frame the floor, since a shot on the character looks over someone lying down.
    // Narration without the phrase, such as a later round's, finds them already gone or down. An exit with no `when`
    // only says how that cast member leaves when the game takes them out of the encounter. `pace` is how they go, a run
    // (`hurry`) unless it says otherwise: a beast that loses interest walks off.
    exits: z
      .array(
        z
          .object({
            cast: idName,
            when: z.string().min(3).max(120).optional(),
            to: z.union([idName, vec2]).optional(),
            via: z
              .array(z.union([idName, vec2]))
              .max(8)
              .optional(),
            lands: z.union([idName, vec2]).optional(),
            shot: idName.optional(),
            pace: z.enum(["walk", "hurry", "sneak"]).optional(),
          })
          .strict()
      )
      .max(12)
      .default([]),
  })
  .strict()
  .superRefine((s, ctx) => {
    const ids = new Set<string>()
    for (const c of s.cast) {
      if (ids.has(c.id)) ctx.addIssue({ code: "custom", message: `duplicate cast id ${c.id}`, path: ["cast"] })
      ids.add(c.id)
    }
    for (const e of s.entrances) if (!ids.has(e.cast)) ctx.addIssue({ code: "custom", message: `entrance for unknown cast member ${e.cast}`, path: ["entrances"] })
    for (const e of s.exits) if (!ids.has(e.cast)) ctx.addIssue({ code: "custom", message: `exit for unknown cast member ${e.cast}`, path: ["exits"] })
    for (const e of s.walks) if (!ids.has(e.cast)) ctx.addIssue({ code: "custom", message: `walk for unknown cast member ${e.cast}`, path: ["walks"] })
    for (const [key, shot] of Object.entries(s.shots)) {
      const refs = "subjects" in shot ? shot.subjects : "subject" in shot ? [shot.subject] : []
      for (const r of refs) if (!ids.has(r)) ctx.addIssue({ code: "custom", message: `shot ${key} frames unknown cast member ${r}`, path: ["shots", key] })
    }
  })

export type StagingSpec = z.output<typeof stagingSpecSchema>
export type StagingSpecInput = z.input<typeof stagingSpecSchema>
