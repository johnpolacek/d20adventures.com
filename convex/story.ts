import { v } from "convex/values"
import {
  TRAVERSAL_ANIMATIONS,
  TRAVERSAL_CHECK_SKILLS,
  TRAVERSAL_KINDS,
  TRAVERSAL_METHODS,
  TRAVERSAL_SIZES,
  TRAVERSAL_STATES,
} from "../packages/gm-core/src/sheet/traversal-types"
import { EFFECT_KINDS, ELEMENTS, GESTURES, OBJECT_KINDS, PACES, POSTURES, READIES, RECOVERY_KINDS, ROAD_ACTIONS, SENSED, SOUNDS } from "../packages/gm-core/src/story/beats"

const oneOf = <T extends string>(values: readonly [T, ...T[]]) => v.union(...values.map((value) => v.literal(value)))

// A turn's story as labelled beats, as the GM core writes it (packages/gm-core/src/story/beats.ts).
// `for` is the hero an NPC answers in parallel exploration, `focus` the focus moment a beat belongs to, and `pointed`
// marks a step taken by pointing at the scene.
const by = v.object({
  step: v.union(v.literal("intro"), v.literal("reply"), v.literal("roll"), v.literal("npc"), v.literal("round"), v.literal("banter")),
  character: v.optional(v.string()),
  for: v.optional(v.string()),
  focus: v.optional(v.string()),
  pointed: v.optional(v.literal(true)),
})
const harm = v.array(
  v.object({
    target: v.string(),
    kind: v.union(v.literal("damage"), v.literal("healing")),
    dice: v.array(v.number()),
    sides: v.optional(v.number()),
    bonus: v.number(),
    type: v.optional(v.string()),
    amount: v.number(),
    restored: v.optional(v.number()),
  })
)
const recovery = v.optional(v.object({
  kind: oneOf(RECOVERY_KINDS),
  target: v.string(),
  from: v.number(),
  to: v.number(),
  gains: v.optional(v.array(v.number())),
}))
const bodyCue = { gesture: v.optional(oneOf(GESTURES)), posture: v.optional(oneOf(POSTURES)), smile: v.optional(v.literal(true)) }
export const storyValidator = v.array(
  v.union(
    v.object({ kind: v.literal("narration"), by, text: v.string(), place: v.optional(v.string()), introduces: v.optional(v.string()), sound: v.optional(oneOf(SOUNDS)) }),
    v.object({
      ...bodyCue,
      kind: v.literal("action"),
      recovery,
      by,
      text: v.string(),
      actor: v.string(),
      target: v.optional(v.string()),
      alsoTo: v.optional(v.array(v.string())),
      introduces: v.optional(v.string()),
      enters: v.optional(v.object({ from: v.string(), pace: v.optional(oneOf(PACES)) })),
      pace: v.optional(oneOf(PACES)),
      effect: v.optional(v.object({ kind: oneOf(EFFECT_KINDS), element: v.optional(oneOf(ELEMENTS)) })),
      object: v.optional(v.object({ kind: oneOf(OBJECT_KINDS), use: v.optional(v.boolean()), to: v.optional(v.string()) })),
      ready: v.optional(oneOf(READIES)),
      sound: v.optional(oneOf(SOUNDS)),
      private: v.optional(v.literal(true)),
    }),
    v.object({ ...bodyCue, kind: v.literal("line"), by, text: v.string(), speaker: v.string(), to: v.optional(v.string()), alsoTo: v.optional(v.array(v.string())), delivery: v.optional(v.string()), private: v.optional(v.literal(true)) }),
    v.object({
      kind: v.literal("roll"),
      stabilized: v.optional(v.array(v.string())),
      by,
      character: v.string(),
      name: v.string(),
      check: v.string(),
      natural: v.number(),
      dice: v.optional(v.array(v.number())),
      mode: v.optional(v.union(v.literal("advantage"), v.literal("disadvantage"))),
      modifier: v.optional(v.number()),
      total: v.number(),
      dc: v.number(),
      success: v.boolean(),
      image: v.optional(v.string()),
      // An attack roll: who was attacked, a Critical Hit, the damage dice as they fell and what the target lost.
      attack: v.optional(
        v.object({
          target: v.string(),
          strike: v.optional(v.union(v.literal("arrow"), v.literal("slash"), v.literal("impact"))),
          critical: v.optional(v.literal(true)),
          damage: v.optional(v.array(v.object({ type: v.string(), dice: v.array(v.number()), sides: v.optional(v.number()), bonus: v.number(), total: v.number() }))),
          taken: v.optional(v.number()),
        })
      ),
      // What a check or save hurt or healed: the dice as they fell and what each target lost or regained.
      harm: v.optional(harm),
      // The conditions a check or save gave, or ended, and for whom.
      conditions: v.optional(v.array(v.object({ target: v.string(), condition: v.string(), ends: v.optional(v.literal(true)) }))),
      // A Bardic Inspiration die rolled and added to a roll that had failed.
      inspired: v.optional(v.number()),
      // Dice that lasting spells added to the roll or took from it.
      adds: v.optional(v.array(v.object({ from: v.string(), amount: v.number() }))),
      // The spell this roll belongs to: the caster's spell attack, or a target's saving throw against it.
      spell: v.optional(v.string()),
      // A caster's own save to keep Concentration on that spell.
      concentration: v.optional(v.literal(true)),
      // A Death Saving Throw: the saves once it was made, and how it ended the hero's dying.
      deathSave: v.optional(v.object({ successes: v.number(), failures: v.number(), fate: v.optional(v.union(v.literal("revived"), v.literal("stable"), v.literal("dead"))) })),
    }),
    v.object({ kind: v.literal("reply"), roadAction: v.optional(oneOf(ROAD_ACTIONS)), pick: v.optional(v.object({ question: v.string(), answer: v.string() })), by, character: v.string(), text: v.string() }),
    // A class feature used with a Bonus Action, which the engine applied.
    v.object({
      kind: v.literal("feature"),
      recovery,
      stolenObject: v.optional(oneOf(OBJECT_KINDS)),
      drank: v.optional(v.literal(true)),
      sensed: v.optional(oneOf(SENSED)),
      private: v.optional(v.literal(true)),
      by,
      character: v.string(),
      name: v.string(),
      text: v.string(),
      target: v.optional(v.string()),
      spell: v.optional(v.string()),
      place: v.optional(v.string()),
      point: v.optional(v.object({ x: v.number(), y: v.number(), z: v.optional(v.number()) })),
      targets: v.optional(v.array(v.string())),
      harm: v.optional(harm),
    }),
    // A walk the engine made: where the character stood, then the 3D path and per-leg traversal segments, in feet.
    v.object({
      kind: v.literal("move"),
      by,
      character: v.string(),
      path: v.array(v.object({ x: v.number(), y: v.number(), z: v.optional(v.number()) })),
      segments: v.optional(
        v.array(
          v.object({
            fromIndex: v.number(),
            toIndex: v.number(),
            method: oneOf(TRAVERSAL_METHODS),
            linkId: v.optional(v.string()),
            animation: v.optional(oneOf(TRAVERSAL_ANIMATIONS)),
            peakZ: v.optional(v.number()),
          })
        )
      ),
      teleport: v.optional(v.literal(true)),
      pace: v.optional(oneOf(PACES)),
      faces: v.optional(v.string()),
    })
  )
)

// What each character knows: facts, each with every character who knows it (packages/gm-core/src/story/knowledge.ts).
export const knowledgeValidator = v.array(v.object({ id: v.string(), text: v.string(), knownBy: v.array(v.string()) }))

// Encounter-scoped publicly settled acts, postures, cues and escalations (packages/gm-core/src/story/scene-state.ts).
export const sceneFactsValidator = v.array(v.object({ id: v.string(), text: v.string() }))

// How far the bank has gone by since an encounter's boat cast off, in feet (packages/gm-core/src/sheet/drift.ts).
export const driftValidator = v.object({ x: v.number(), y: v.number(), rounds: v.number() })

// What the judge has settled in a scene, each question's answer by its id (packages/gm-core/src/story/judged.ts).
export const judgedValidator = v.record(v.string(), v.string())

// Deterministic engine-owned world state (packages/gm-core/src/story/world-state.ts).
export const npcAttitudeValidator = v.union(
  v.literal("hostile"),
  v.literal("unfriendly"),
  v.literal("indifferent"),
  v.literal("friendly"),
  v.literal("helpful")
)
export const worldStateValidator = v.object({
  deadNpcs: v.record(
    v.string(),
    v.object({
      atEncounterId: v.string(),
      round: v.number(),
      name: v.optional(v.string()),
    })
  ),
  flags: v.record(v.string(), v.union(v.boolean(), v.string(), v.number())),
  factions: v.record(v.string(), v.number()),
  attitudes: v.record(v.string(), npcAttitudeValidator),
  companions: v.optional(
    v.record(
      v.string(),
      v.object({
        id: v.string(),
        name: v.string(),
        archetype: v.optional(v.string()),
        race: v.optional(v.string()),
        statBlock: v.optional(v.string()),
        joinedAtEncounterId: v.string(),
        active: v.boolean(),
        departed: v.optional(v.literal(true)),
        departedReason: v.optional(v.string()),
        hitPoints: v.optional(v.number()),
        maxHitPoints: v.optional(v.number()),
      })
    )
  ),
  approval: v.optional(v.record(v.string(), v.number())),
  campTalks: v.optional(
    v.array(
      v.object({
        companionId: v.string(),
        heroId: v.string(),
        topic: v.string(),
        atEncounterId: v.optional(v.string()),
        turnOrder: v.optional(v.number()),
      })
    )
  ),
  npcGoals: v.optional(
    v.record(
      v.string(),
      v.object({
        npcId: v.string(),
        name: v.optional(v.string()),
        goal: v.string(),
        status: v.union(v.literal("active"), v.literal("achieved"), v.literal("failed"), v.literal("abandoned")),
        progress: v.optional(v.string()),
        updatedAtEncounterId: v.optional(v.string()),
      })
    )
  ),
  inspirationAwards: v.optional(v.record(v.string(), v.array(v.string()))),
  banterHistory: v.optional(
    v.array(
      v.object({
        encounterId: v.string(),
        turnOrder: v.number(),
        speakers: v.array(v.string()),
        topic: v.optional(v.string()),
      })
    )
  ),
})

// A reaction offered to a player's hero mid-NPC turn (packages/gm-core/src/sheet/reactions.ts).
// `status` is optional to remain readable for legacy untagged reaction docs already in flight.
export const pendingReactionValidator = v.object({
  status: v.optional(v.union(v.literal("offered"), v.literal("answered"))),
  offer: v.object({
    id: v.string(),
    to: v.string(),
    from: v.string(),
    weapon: v.optional(v.string()),
    roll: v.optional(v.any()),
    inspired: v.optional(v.number()),
    matters: v.boolean(),
  }),
  text: v.string(),
  expiresAt: v.number(),
  npc: v.string(),
  answer: v.optional(v.boolean()),
  resume: v.object({
    action: v.any(),
    reading: v.any(),
    dice: v.array(v.number()),
    answers: v.array(v.boolean()),
  }),
})

// A focus moment: a major plot point drawing the whole party in, and the heroes it has pulled in
// (packages/gm-core/src/sheet/focus.ts).
export const focusValidator = v.object({
  id: v.string(),
  kind: v.union(v.literal("npc"), v.literal("prop"), v.literal("exit"), v.literal("place"), v.literal("way")),
  label: v.string(),
  pulled: v.array(v.string()),
})

// Pack entries, shared Party Pack, and per-adventure merchant state (packages/gm-core/src/sheet/party-pack.ts).
export const packEntryValidator = v.object({
  id: v.string(),
  kind: v.union(v.literal("equipment"), v.literal("poison"), v.literal("custom")),
  count: v.optional(v.number()),
  name: v.optional(v.string()),
  description: v.optional(v.string()),
  valueCp: v.optional(v.number()),
})

export const ownedItemValidator = v.object({
  id: v.string(),
  variant: v.optional(v.string()),
  base: v.optional(v.string()),
  attuned: v.optional(v.literal(true)),
  damageType: v.optional(v.string()),
  count: v.optional(v.number()),
  spent: v.optional(v.number()),
  used: v.optional(v.record(v.string(), v.number())),
})

export const partyPackValidator = v.object({
  copper: v.number(),
  gear: v.array(packEntryValidator),
  items: v.array(ownedItemValidator),
})

export const merchantBuybackEntryValidator = v.union(
  packEntryValidator,
  v.object({
    kind: v.literal("magic"),
    item: ownedItemValidator,
    priceCp: v.number(),
  })
)

export const merchantRuntimeStateValidator = v.object({
  stock: v.record(v.string(), v.number()),
  buyback: v.array(merchantBuybackEntryValidator),
  hagglePct: v.optional(v.number()),
})

export const merchantsStateValidator = v.record(v.string(), merchantRuntimeStateValidator)

export const puzzleProgressValidator = v.object({
  status: v.union(v.literal("unsolved"), v.literal("solved"), v.literal("failed")),
  attempts: v.number(),
  successes: v.optional(v.number()),
  progress: v.optional(v.array(v.string())),
  hintRevealed: v.optional(v.boolean()),
})

export const propStateValidator = v.object({
  open: v.optional(v.boolean()),
  locked: v.optional(v.boolean()),
  looted: v.optional(v.boolean()),
  pulled: v.optional(v.boolean()),
  read: v.optional(v.boolean()),
  hp: v.optional(v.number()),
  destroyed: v.optional(v.boolean()),
})

export const surfaceShapeValidator = v.union(
  v.object({ kind: v.literal("circle"), x: v.number(), y: v.number(), radius: v.number() }),
  v.object({ kind: v.literal("rect"), x: v.number(), y: v.number(), halfWidth: v.number(), halfDepth: v.number(), turn: v.number() })
)

export const surfaceRegionValidator = v.object({
  id: v.string(),
  encounterId: v.optional(v.string()),
  kind: v.union(
    v.literal("water"),
    v.literal("grease"),
    v.literal("oil"),
    v.literal("web"),
    v.literal("fire"),
    v.literal("ice"),
    v.literal("steam"),
    v.literal("acid"),
    v.literal("rubble")
  ),
  shape: surfaceShapeValidator,
  z: v.optional(v.number()),
  label: v.string(),
  source: v.union(v.literal("set"), v.literal("spell"), v.literal("prop"), v.literal("flask"), v.literal("reaction")),
  permanent: v.optional(v.boolean()),
  roundsLeft: v.optional(v.number()),
  dc: v.optional(v.number()),
  damageDice: v.optional(v.string()),
  by: v.optional(v.string()),
  spellId: v.optional(v.string()),
  obscures: v.optional(v.union(v.literal("light"), v.literal("heavy"))),
  replacesId: v.optional(v.string()),
})

export const hazardRuntimeStateValidator = v.object({
  locks: v.record(v.string(), v.union(v.literal("locked"), v.literal("unlocked"), v.literal("broken"))),
  traps: v.record(v.string(), v.union(v.literal("hidden"), v.literal("detected"), v.literal("disarmed"), v.literal("sprung"))),
  secrets: v.record(v.string(), v.union(v.literal("hidden"), v.literal("found"))),
  stolen: v.array(v.string()),
  puzzles: v.optional(v.record(v.string(), puzzleProgressValidator)),
  props: v.optional(v.record(v.string(), propStateValidator)),
  surfaces: v.optional(v.array(surfaceRegionValidator)),
})

export const crimeIncidentValidator = v.object({
  id: v.string(),
  encounterId: v.string(),
  offenderId: v.string(),
  offense: v.union(v.literal("theft"), v.literal("trespass"), v.literal("tampering"), v.literal("lockpicking")),
  targetId: v.optional(v.string()),
  pocketId: v.optional(v.string()),
  witnessIds: v.array(v.string()),
  fineCp: v.number(),
  status: v.union(
    v.literal("reported"),
    v.literal("confronted"),
    v.literal("bribed"),
    v.literal("fined"),
    v.literal("talked-down"),
    v.literal("jailed"),
    v.literal("escaped")
  ),
  guardArrivesRound: v.optional(v.number()),
  note: v.optional(v.string()),
})

export const crimeRuntimeStateValidator = v.object({
  incidents: v.array(crimeIncidentValidator),
  returnEncounterId: v.optional(v.string()),
})

// Elapsed adventure time and SRD duration/cooldown timers (packages/gm-core/src/sheet/time.ts).
export const adventureClockValidator = v.object({
  seconds: v.number(),
  lastLongRestAt: v.optional(v.number()),
  corpseSpokenAt: v.optional(v.record(v.string(), v.number())),
  timers: v.optional(
    v.record(
      v.string(),
      v.object({
        expiresAt: v.number(),
        label: v.string(),
        kind: v.string(),
        targetId: v.optional(v.string()),
      })
    )
  ),
})

// Persistent interactive world objects, containers, structures, wards, and utility tokens (packages/gm-core/src/sheet/world-objects.ts).
export const worldObjectValidator = v.object({
  id: v.string(),
  encounterId: v.string(),
  kind: v.union(
    v.literal("lock"),
    v.literal("light-object"),
    v.literal("container"),
    v.literal("structure"),
    v.literal("ward"),
    v.literal("token"),
    v.literal("illusion"),
    v.literal("portal"),
    v.literal("adhesive"),
    v.literal("traversal")
  ),
  name: v.string(),
  at: v.optional(v.object({ x: v.number(), y: v.number(), z: v.optional(v.number()) })),
  carrierId: v.optional(v.string()),
  by: v.optional(v.string()),
  sourceId: v.optional(v.string()),
  expiresAt: v.optional(v.number()),
  burnSecondsLeft: v.optional(v.number()),
  lit: v.optional(v.boolean()),
  covered: v.optional(v.boolean()),
  light: v.optional(
    v.object({
      bright: v.number(),
      dim: v.number(),
      cone: v.optional(v.number()),
      facingDeg: v.optional(v.number()),
      sunlight: v.optional(v.boolean()),
      magicalDarkness: v.optional(v.boolean()),
      spellLevel: v.optional(v.number()),
      revealsInvisible: v.optional(v.boolean()),
      hoodedDim: v.optional(v.number()),
    })
  ),
  arcaneLock: v.optional(
    v.object({
      designatedIds: v.array(v.string()),
      password: v.optional(v.string()),
      suppressedUntil: v.optional(v.number()),
      immuneToKnock: v.optional(v.boolean()),
    })
  ),
  container: v.optional(
    v.object({
      itemId: v.string(),
      maxWeightLb: v.number(),
      carriedWeightLb: v.number(),
      contentsWeightLb: v.number(),
      extradimensional: v.boolean(),
      contents: v.array(v.object({ id: v.string(), name: v.string(), weightLb: v.number(), count: v.number() })),
    })
  ),
  structure: v.optional(
    v.object({
      form: v.string(),
      widthFt: v.number(),
      depthFt: v.number(),
      heightFt: v.number(),
      floors: v.optional(v.number()),
      ac: v.optional(v.number()),
      hp: v.optional(v.number()),
      maxHp: v.optional(v.number()),
      doorOpen: v.optional(v.boolean()),
    })
  ),
  ward: v.optional(
    v.object({
      radiusFt: v.number(),
      mode: v.optional(v.string()),
      storedSpellId: v.optional(v.string()),
      storedSpellLevel: v.optional(v.number()),
      saveDc: v.optional(v.number()),
      damageDice: v.optional(v.string()),
      damageType: v.optional(v.string()),
      designatedIds: v.optional(v.array(v.string())),
      excludedCreatureTypes: v.optional(v.array(v.string())),
      secondaryEffect: v.optional(v.string()),
      triggered: v.optional(v.boolean()),
      message: v.optional(v.string()),
    })
  ),
  token: v.optional(
    v.object({
      maxCarryLb: v.optional(v.number()),
      maxRangeFt: v.optional(v.number()),
      ac: v.optional(v.number()),
      hp: v.optional(v.number()),
      invisible: v.optional(v.boolean()),
      studyDc: v.optional(v.number()),
      revealedTo: v.optional(v.array(v.string())),
      sensorMode: v.optional(v.union(v.literal("seeing"), v.literal("hearing"))),
      darkvisionFt: v.optional(v.number()),
      permanent: v.optional(v.boolean()),
    })
  ),
  traversal: v.optional(
    v.object({
      id: v.string(),
      label: v.string(),
      kind: oneOf(TRAVERSAL_KINDS),
      from: v.object({ x: v.number(), y: v.number(), z: v.optional(v.number()) }),
      to: v.object({ x: v.number(), y: v.number(), z: v.optional(v.number()) }),
      bidirectional: v.optional(v.boolean()),
      height: v.optional(v.number()),
      width: v.optional(v.number()),
      depth: v.optional(v.number()),
      clearance: v.optional(v.number()),
      maxSize: v.optional(oneOf(TRAVERSAL_SIZES)),
      methods: v.array(oneOf(TRAVERSAL_METHODS)),
      cost: v.union(
        v.object({ kind: v.literal("distance") }),
        v.object({ kind: v.literal("climb") }),
        v.object({ kind: v.literal("swim") }),
        v.object({ kind: v.literal("difficult") }),
        v.object({ kind: v.literal("crawl") }),
        v.object({ kind: v.literal("jump") }),
        v.object({ kind: v.literal("flat"), feet: v.number() }),
        v.object({ kind: v.literal("all-movement") }),
        v.object({ kind: v.literal("half-movement") })
      ),
      actionCost: v.optional(v.union(v.literal("none"), v.literal("action"), v.literal("bonus"), v.literal("free-object"))),
      requiresAbility: v.optional(v.array(v.union(v.literal("climb-speed"), v.literal("swim-speed"), v.literal("fly"), v.literal("teleport")))),
      requiresItem: v.optional(v.string()),
      check: v.optional(
        v.object({
          skill: oneOf(TRAVERSAL_CHECK_SKILLS),
          dc: v.number(),
          onlyWhen: v.optional(
            v.union(v.literal("always"), v.literal("no-climb-speed"), v.literal("no-swim-speed"), v.literal("squeezing"), v.literal("hurried"))
          ),
        })
      ),
      onFail: v.optional(
        v.object({
          stopBefore: v.optional(v.boolean()),
          prone: v.optional(v.boolean()),
          fallFeet: v.optional(v.number()),
          intoWater: v.optional(v.boolean()),
          harmDice: v.optional(v.string()),
          harmType: v.optional(v.string()),
          note: v.optional(v.string()),
        })
      ),
      state: oneOf(TRAVERSAL_STATES),
      lockId: v.optional(v.string()),
      propId: v.optional(v.string()),
      secretId: v.optional(v.string()),
      flag: v.optional(v.string()),
      absentWhenFlag: v.optional(v.string()),
      guardBlockable: v.optional(v.boolean()),
      cover: v.optional(v.union(v.literal("none"), v.literal("half"), v.literal("three-quarters"), v.literal("total"))),
      blocksSightWhenClosed: v.optional(v.boolean()),
      animation: v.optional(oneOf(TRAVERSAL_ANIMATIONS)),
      source: v.optional(v.union(v.literal("geometry"), v.literal("authored"), v.literal("adjudicated"))),
      note: v.optional(v.string()),
    })
  ),
  gluedTo: v.optional(v.string()),
  note: v.optional(v.string()),
})

export const worldObjectsStateValidator = v.object({
  objects: v.array(worldObjectValidator),
})

// Split-party per-hero encounter membership and isolated active scene state (packages/gm-core/src/story/split-party.ts).
const splitNpcSnapshotValidator = v.object({
  hitPoints: v.optional(v.number()),
  alertness: v.optional(v.union(v.literal("unaware"), v.literal("suspicious"), v.literal("alert"))),
  x: v.optional(v.number()),
  y: v.optional(v.number()),
  z: v.optional(v.number()),
})

const splitSceneStateValidator = v.object({
  encounterId: v.string(),
  heroIds: v.array(v.string()),
  mode: v.optional(v.union(v.literal("exploration"), v.literal("combat"))),
  sceneFacts: v.optional(sceneFactsValidator),
  story: v.optional(storyValidator),
  turnNumber: v.number(),
  npcStates: v.optional(v.record(v.string(), splitNpcSnapshotValidator)),
  hazardFlags: v.optional(v.record(v.string(), v.boolean())),
  discoveredFlags: v.optional(v.array(v.string())),
  seenNpcIds: v.optional(v.array(v.string())),
})

export const splitPartyValidator = v.object({
  heroEncounters: v.record(v.string(), v.string()),
  activeScenes: v.record(v.string(), splitSceneStateValidator),
  heroVisitedEncounters: v.record(v.string(), v.array(v.string())),
  heroDiscoveredFlags: v.optional(v.record(v.string(), v.array(v.string()))),
  heroSeenNpcs: v.optional(v.record(v.string(), v.array(v.string()))),
})
