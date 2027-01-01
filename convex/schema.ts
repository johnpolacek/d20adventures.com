import { defineSchema, defineTable } from "convex/server"
import { v } from "convex/values"
import {
  adventureClockValidator,
  crimeRuntimeStateValidator,
  focusValidator,
  hazardRuntimeStateValidator,
  knowledgeValidator,
  merchantsStateValidator,
  partyPackValidator,
  pendingReactionValidator,
  driftValidator,
  judgedValidator,
  sceneFactsValidator,
  splitPartyValidator,
  storyValidator,
  worldObjectsStateValidator,
  worldStateValidator,
} from "./story"

// Define your schema
export default defineSchema({
  mailing_list_subscriptions: defineTable({
    userId: v.string(),
    email: v.string(),
    name: v.optional(v.string()),
    preferences: v.object({
      marketing: v.boolean(),
      updates: v.boolean(),
    }),
    subscribedAt: v.number(),
    unsubscribedAt: v.union(v.number(), v.null()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_email", ["email"])
    .index("by_user", ["userId"])
    .index("by_subscribed", ["subscribedAt"]),

  // Multiplayer Adventure Tables
  adventures: defineTable({
    planId: v.string(),
    settingId: v.string(),
    ownerId: v.string(),
    runType: v.optional(v.union(v.literal("campaign"), v.literal("practice"))),
    parentAdventureId: v.optional(v.id("adventures")),
    parentTurnId: v.optional(v.id("turns")),
    playerIds: v.array(v.string()),
    players: v.optional(
      v.array(
        v.object({
          userId: v.string(),
          characterId: v.string(),
          // "ai" marks an AI-controlled companion; userId is the adventure owner's.
          controlledBy: v.optional(v.literal("ai")),
          // Optional: the guest who last held this seat before it passed to AI, so they can reclaim it on return.
          previousUserId: v.optional(v.string()),
        })
      )
    ),
    status: v.optional(v.union(v.literal("waitingForPlayers"), v.literal("active"), v.literal("completed"))),
    // Exploration turn style for hosted multiplayer: "open" (default Open Spotlight) or "order" (fixed party order).
    spotlight: v.optional(v.union(v.literal("open"), v.literal("order"))),
    startedAt: v.number(),
    endedAt: v.optional(v.number()),
    currentTurnId: v.optional(v.id("turns")),
    currentEncounterId: v.optional(v.string()),
    contentRef: v.optional(
      v.object({
        source: v.union(v.literal("published"), v.literal("preview")),
        settingId: v.string(),
        planId: v.string(),
        contentVersion: v.optional(v.string()),
        contentHash: v.optional(v.string()),
        versionId: v.optional(v.string()),
        previewDraftId: v.optional(v.string()),
        schemaVersion: v.string(),
      })
    ),
    voiceAssignments: v.optional(
      v.array(
        v.object({
          characterId: v.string(),
          voice: v.string(),
        })
      )
    ),
    // Storyview auto-narration mode: audio generates on narrative settle and the
    // cost splits evenly across all members (owner + players).
    storyview: v.optional(
      v.object({
        autoEnabled: v.boolean(),
        updatedBy: v.string(), // Clerk ID of the owner who toggled
        updatedAt: v.number(),
        paused: v.optional(
          v.object({
            reason: v.literal("insufficient_tokens"),
            shortUserIds: v.array(v.string()),
            estimatedShare: v.number(), // D20 tokens each member needed
            at: v.number(),
          })
        ),
      })
    ),
    adventureSummaryMarkdown: v.optional(v.string()),
    discoveries: v.optional(v.array(v.any())),
    entityUpdates: v.optional(v.array(v.any())),
    openThreads: v.optional(v.array(v.any())),
    resolvedThreadIds: v.optional(v.array(v.string())),
    // What each character knows. See packages/gm-core/src/story/knowledge.ts.
    knowledge: v.optional(knowledgeValidator),
    // Deterministic world state (dead NPCs, declared flags, factions, NPC attitudes). See packages/gm-core/src/story/world-state.ts.
    worldState: v.optional(worldStateValidator),
    partyName: v.optional(v.string()),
    // Shared party purse, spare gear, and overflow magic items. See packages/gm-core/src/sheet/party-pack.ts.
    partyPack: v.optional(partyPackValidator),
    // Per-adventure merchant stock, buyback, and haggle state. See packages/gm-core/src/sheet/party-pack.ts.
    merchants: v.optional(merchantsStateValidator),
    // Engine-tracked lock, trap, secret, and stolen pocket state. See packages/gm-core/src/sheet/hazards-state.ts.
    hazards: v.optional(hazardRuntimeStateValidator),
    // Engine-tracked witness alerts, fines, and watchhouse jail state. See packages/gm-core/src/story/crime-state.ts.
    crime: v.optional(crimeRuntimeStateValidator),
    // Elapsed adventure time and SRD duration/cooldown timers. See packages/gm-core/src/sheet/time.ts.
    clock: v.optional(adventureClockValidator),
    // Persistent interactive world objects, containers, structures, wards, and utility tokens. See packages/gm-core/src/sheet/world-objects.ts.
    worldObjects: v.optional(worldObjectsStateValidator),
    splitParty: v.optional(splitPartyValidator),
    // The paragraphs that show created heroes in the start encounter's intro, by hero id. See story/authored.ts.
    arrivals: v.optional(v.record(v.string(), v.string())),
    // Active difficulty mode (default "balanced") and Honour Mode failure record. See packages/gm-core/src/sheet/difficulty.ts.
    difficulty: v.optional(v.union(v.literal("story"), v.literal("balanced"), v.literal("tactician"), v.literal("honour"))),
    honour: v.optional(
      v.object({
        failed: v.optional(v.boolean()),
        failedAt: v.optional(v.number()),
        failedEncounterId: v.optional(v.string()),
        failedTurnOrder: v.optional(v.number()),
      })
    ),
    // A hosted game: the host's desktop app runs its GM through the host's own CLI, never the server.
    // seenAt is when the host's app last asked for GM work, so guests can tell it is online.
    // seats are the heroes the host holds for invited players. A hero from the host's roster carries the key of its
    // sheet in the host's account. open is how many more seats take a guest's own hero. A rejected request, or the
    // record of a removal, stays with the host's note until the guest asks again. With seats or open seats, guests
    // join no other way.
    host: v.optional(
      v.object({
        userId: v.string(),
        deviceId: v.id("devices"),
        seenAt: v.optional(v.number()),
        seats: v.optional(v.array(v.object({ id: v.string(), name: v.string(), key: v.optional(v.string()) }))),
        open: v.optional(v.number()),
        // True when every open seat also takes a held hero: open counts every guest's seat, and held heroes nobody
        // takes stay out of the party.
        flex: v.optional(v.boolean()),
        // True when the host approves each guest's own hero. Otherwise an open seat takes the guest at once.
        approve: v.optional(v.boolean()),
        // True when guests choose among every held hero and the host plays one they leave, seated as the game starts.
        pick: v.optional(v.boolean()),
        // Where guests choose first, how many held heroes each guest may take. Unset, as many as their links name.
        each: v.optional(v.number()),
        // How many open seats one guest may fill with heroes of their own. Unset, one.
        bring: v.optional(v.number()),
        // Created heroes' arrivals in the opening scene, by hero sheet id, written by the host's GM before the game starts.
        arrivals: v.optional(v.record(v.string(), v.object({ reason: v.string(), intro: v.string(), tell: v.string() }))),
        // Guests' heroes painted by the host's image CLI, by hero sheet id, as paths on the site.
        art: v.optional(v.record(v.string(), v.object({ front: v.string(), back: v.string(), portrait: v.string() }))),
        // Host-chosen portrait for guests' heroes: their stock figure's, or painted by the host's image CLI. Unset, painted.
        portraitPolicy: v.optional(v.union(v.literal("stock"), v.literal("paint"))),
        // How many times a guest may have their hero painted again here. Unset, the default in gm-core's host/figures.
        portraitRepaints: v.optional(v.number()),
        // How many of those each hero has had, by hero sheet id. A painting that fails is not counted.
        repainted: v.optional(v.record(v.string(), v.number())),
        // Host-chosen cap on which 3D figure options seated players may use or request for their hero.
        figurePolicy: v.optional(
          v.union(v.literal("none"), v.literal("stock"), v.literal("variant"), v.literal("lowpoly"), v.literal("hi3d"))
        ),
        // Heroes' 3D figures for this table (stock shelf, $0 Blender variant, or host-sculpted), by hero sheet id.
        figures: v.optional(
          v.record(
            v.string(),
            v.object({
              kind: v.union(v.literal("stock"), v.literal("variant"), v.literal("custom")),
              folder: v.string(),
              label: v.optional(v.string()),
              baseId: v.optional(v.string()),
              generator: v.optional(v.string()),
              height: v.optional(v.number()),
              hash: v.string(),
            })
          )
        ),
        // A-pose reference sheets generated by the host for visual review before spending fal 3D sculpt credits.
        figureSheets: v.optional(
          v.record(
            v.string(),
            v.object({
              sheet: v.string(),
              front: v.string(),
              back: v.string(),
              hash: v.string(),
            })
          )
        ),
        // The narrator's voice the host chose, which guests hear in clips the host's app sends. Null when it is off.
        voice: v.optional(v.union(v.string(), v.null())),
        // Guests the host removed from the table. They take no held seat, and their next request waits for the host.
        removed: v.optional(v.array(v.string())),
        requests: v.optional(
          v.array(
            v.object({
              userId: v.string(),
              player: v.string(),
              characterId: v.string(),
              name: v.string(),
              race: v.optional(v.string()),
              archetype: v.optional(v.string()),
              // Why the hero came, as the guest chose it when making them.
              hook: v.optional(v.string()),
              // Optional: "claim" when requesting an existing AI-held seat mid-game; omitted/"open" for bringing own hero.
              kind: v.optional(v.union(v.literal("open"), v.literal("claim"))),
              status: v.union(v.literal("pending"), v.literal("rejected"), v.literal("removed")),
              note: v.optional(v.string()),
              at: v.number(),
            })
          )
        ),
        // The next hosted adventure when a finished hosted party continues the campaign, and its title for the end-card link.
        nextAdventureId: v.optional(v.id("adventures")),
        nextPlanTitle: v.optional(v.string()),
        // The finished hosted adventure this party continued from.
        previousAdventureId: v.optional(v.id("adventures")),
      })
    ),
    title: v.string(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_owner", ["ownerId"])
    .index("by_player", ["playerIds"])
    .index("by_started", ["startedAt"])
    .index("by_status_started", ["status", "startedAt"]),

  // GM work for hosted games, done by the host's desktop app one job at a time per adventure.
  gmJobs: defineTable({
    adventureId: v.id("adventures"),
    // Every job but an arrival is for the turn it was asked in.
    turnId: v.optional(v.id("turns")),
    // A suggest job changes nothing in the game. It finishes with replies the player could send for their hero.
    // An arrival job writes a created hero's arrival before the game starts, for their sheet's key, with their hook as text.
    // A paint job paints a guest's hero through the host's image CLI, for their sheet's key. It holds up no other job.
    // A figure job builds a guest hero's 3D figure on the host (Blender variant or fal sculpt) on the same slow asset lane.
    // A react job is a player's answer to a reaction offered to their hero, `take` or not, and plays the turn on.
    // A heroIdea job asks the host's GM to generate a starting name and background for a new character in the lobby, or,
    // where its text holds a `story` request, to write the story of one whose rules are made.
    kind: v.union(v.literal("reply"), v.literal("roll"), v.literal("continue"), v.literal("suggest"), v.literal("ask"), v.literal("skip"), v.literal("arrival"), v.literal("paint"), v.literal("figure"), v.literal("react"), v.literal("heroIdea"), v.literal("step")),
    // Who asked, and for which character. Continue jobs have no character.
    userId: v.string(),
    characterId: v.optional(v.string()),
    text: v.optional(v.string()),
    // Structured stage hotspot or NPC clicked before sending a reply.
    target: v.optional(
      v.object({
        id: v.string(),
        kind: v.union(v.literal("npc"), v.literal("prop"), v.literal("exit"), v.literal("place")),
        label: v.string(),
      })
    ),
    result: v.optional(v.number()),
    // The other d20 of a roll with Advantage or Disadvantage.
    second: v.optional(v.number()),
    // The d20 set aside when the player spent their hero's Heroic Inspiration on the throw.
    rerolled: v.optional(v.number()),
    take: v.optional(v.boolean()),
    // An ask carries bounded JSON in text until completion. Its answer is returned only to userId.
    answer: v.optional(v.string()),
    suggestions: v.optional(v.array(v.object({ label: v.string(), text: v.string() }))),
    heroConcept: v.optional(v.object({ name: v.string(), gender: v.optional(v.string()), background: v.string(), hook: v.optional(v.string()) })),
    heroStory: v.optional(v.object({ appearance: v.string(), personality: v.string(), background: v.string(), motivation: v.string(), behavior: v.string() })),
    // Which pictures a running paint job has uploaded so far; all three must be present before finishing.
    uploadedKinds: v.optional(v.array(v.union(v.literal("front"), v.literal("back"), v.literal("portrait")))),
    // True for a paint job that paints a hero again, which counts against the host's repaint limit once it is done.
    revision: v.optional(v.boolean()),
    // Parameters for a host-run 3D figure build job (`variant` in Blender, `sheet` A-pose preview, or `sculpt` via fal + Blender).
    figureRequest: v.optional(
      v.object({
        mode: v.union(v.literal("variant"), v.literal("sheet"), v.literal("sculpt")),
        baseId: v.optional(v.string()),
        maker: v.optional(v.union(v.literal("lowpoly"), v.literal("hi3d"))),
        recolor: v.optional(v.string()),
        sheetHash: v.optional(v.string()),
      })
    ),
    // Short progress label reported by a long-running background job (e.g. "Recoloring in Blender…").
    progress: v.optional(v.string()),
    status: v.union(v.literal("queued"), v.literal("running"), v.literal("done"), v.literal("failed")),
    error: v.optional(v.string()),
    createdAt: v.number(),
    startedAt: v.optional(v.number()),
    heartbeatAt: v.optional(v.number()),
    finishedAt: v.optional(v.number()),
  })
    .index("by_private_answer", ["adventureId", "kind", "userId", "turnId"])
    .index("by_adventure_status", ["adventureId", "status"])
    .index("by_adventure", ["adventureId"]),

  adventure_reports: defineTable({
    adventureId: v.id("adventures"),
    ownerId: v.string(),
    runType: v.union(v.literal("campaign"), v.literal("practice")),
    trigger: v.literal("on_demand"),
    status: v.union(v.literal("ready"), v.literal("failed")),
    report: v.optional(v.any()),
    error: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_adventure_created", ["adventureId", "createdAt"])
    .index("by_owner_created", ["ownerId", "createdAt"]),

  turns: defineTable({
    adventureId: v.id("adventures"),
    encounterId: v.string(),
    title: v.string(),
    previousClockSeconds: v.optional(v.number()),
    // Explicit encounter mode: "exploration" (narrative time, Open Spotlight) or "combat" (strict initiative).
    mode: v.optional(v.union(v.literal("exploration"), v.literal("combat"))),
    // Active clickable hotspots on this encounter's stage (non-hidden props, places, and allowed exits).
    hotspots: v.optional(
      v.array(
        v.object({
          id: v.string(),
          kind: v.union(v.literal("prop"), v.literal("exit"), v.literal("place")),
          label: v.string(),
          prompt: v.string(),
          note: v.optional(v.string()),
          to: v.optional(v.string()),
          at: v.optional(v.array(v.number())),
          radius: v.optional(v.number()),
          height: v.optional(v.number()),
        })
      )
    ),
    // The turn as labelled beats, in order: narration, actions, spoken lines, rolls and the players' own words.
    story: storyValidator,
    // A reaction offered to a player's hero in the middle of an NPC's turn, while the round waits for the answer. The
    // engine writes and reads it (packages/gm-core/src/sheet/reactions.ts).
    reaction: v.optional(pendingReactionValidator),
    // A major plot point drawing the whole party in, and the heroes it has pulled in
    // (packages/gm-core/src/sheet/focus.ts).
    focus: v.optional(focusValidator),
    // Encounter-scoped publicly settled acts, postures, cues and escalations (packages/gm-core/src/story/scene-state.ts).
    roomChanges: v.optional(v.array(v.string())),
    sceneFacts: v.optional(sceneFactsValidator),
    drift: v.optional(driftValidator),
    judged: v.optional(judgedValidator),
    characters: v.array(
      v.object({
        id: v.string(),
        name: v.string(),
        type: v.string(), // "pc" | "npc"
        userId: v.optional(v.string()),
        // "ai" on a PC means an AI-controlled companion (userId is the owner's).
        controlledBy: v.optional(v.literal("ai")),
        initiative: v.number(),
        isComplete: v.boolean(),
        hasReplied: v.boolean(),
        rollRequired: v.optional(v.any()),
        rollResult: v.optional(v.number()),
        actionUsed: v.optional(v.boolean()),
        bonusActionUsed: v.optional(v.boolean()),
        movementUsed: v.optional(v.number()),
        // Current hit points, the stored value. healthPercent is the engine's copy of them.
        hitPoints: v.optional(v.number()),
        healthPercent: v.optional(v.number()),
        // A hero at 0 hit points who is not dead: their Death Saving Throws, and whether they are Stable.
        deathSaves: v.optional(v.object({ successes: v.number(), failures: v.number(), stable: v.optional(v.literal(true)), wakeAtSeconds: v.optional(v.number()) })),
        // The rules sheet (class, species, background, scores). packages/gm-core/src/sheet validates it.
        sheet: v.optional(v.any()),
        // An NPC's SRD stat block id: "guard".
        statBlock: v.optional(v.string()),
        image: v.optional(v.string()),
        gender: v.optional(v.string()),
        // Optional Kokoro TTS voice id authored on an NPC/premade or chosen for a hero.
        voice: v.optional(v.string()),
        // The people of Myr a hero comes from, by id (packages/gm-core/src/character/peoples.ts).
        people: v.optional(v.string()),
        race: v.optional(v.string()),
        archetype: v.optional(v.string()),
        // Added fields for AI/gameplay context
        appearance: v.optional(v.string()),
        background: v.optional(v.string()),
        behavior: v.optional(v.string()),
        motivation: v.optional(v.string()),
        personality: v.optional(v.string()),
        thinking: v.optional(v.string()),
        skills: v.optional(v.array(v.string())),
        equipment: v.optional(
          v.array(
            v.object({
              name: v.string(),
              description: v.optional(v.string()),
            })
          )
        ),
        attributes: v.optional(
          v.object({
            strength: v.optional(v.number()),
            dexterity: v.optional(v.number()),
            constitution: v.optional(v.number()),
            intelligence: v.optional(v.number()),
            wisdom: v.optional(v.number()),
            charisma: v.optional(v.number()),
          })
        ),
        spells: v.optional(
          v.array(
            v.object({
              name: v.string(),
              description: v.optional(v.string()),
            })
          )
        ),
        specialAbilities: v.optional(v.array(v.string())),
        conditions: v.optional(
          v.array(
            v.object({
              id: v.string(),
              source: v.optional(v.string()),
              turns: v.optional(v.number()),
              level: v.optional(v.number()),
              spell: v.optional(v.string()),
              attack: v.optional(v.string()),
              feature: v.optional(v.string()),
              dc: v.optional(v.number()),
            })
          )
        ),
        turnEffects: v.optional(v.array(v.object({ id: v.string(), by: v.string(), skill: v.optional(v.string()), turns: v.number() }))),
        featureUses: v.optional(v.record(v.string(), v.number())),
        spellSlots: v.optional(v.array(v.number())),
        armedWeapon: v.optional(v.string()),
        hitDiceUsed: v.optional(v.number()),
        // The level due to a hero who is below it. Only the engine writes it (packages/gm-core/src/sheet/milestone.ts).
        levelDue: v.optional(v.number()),
        spellEffects: v.optional(
          v.array(
            v.object({
              spell: v.string(),
              by: v.string(),
              turns: v.optional(v.number()),
              amount: v.optional(v.number()),
              skill: v.optional(v.string()),
              choice: v.optional(v.string()),
              tally: v.optional(v.object({ passed: v.number(), failed: v.number() })),
              // Where a spell's lasting area stands on the floor, and a wall's other end, in feet (optional z for upper levels).
              at: v.optional(v.object({ x: v.number(), y: v.number(), z: v.optional(v.number()) })),
              to: v.optional(v.object({ x: v.number(), y: v.number(), z: v.optional(v.number()) })),
              // The one who bears it is out of play until it ends: a Banishment, a Maze.
              away: v.optional(v.literal(true)),
            })
          )
        ),
        concentration: v.optional(v.object({ spell: v.string() })),
        tempHitPoints: v.optional(v.number()),
        // The side an encounter marks an NPC as on: with the party, or a bystander. Unmarked is a foe.
        side: v.optional(v.union(v.literal("party"), v.literal("none"))),
        // Encounter-scoped NPC constraints: silent drops spoken lines in code; limits are passed directly to prompts.
        silent: v.optional(v.literal(true)),
        // Never surrenders: code takes no surrender from them.
        neverYields: v.optional(v.literal(true)),
        // Waits to be spoken to or gone to before it takes a turn (a festival vendor).
        waits: v.optional(v.literal(true)),
        // Acts on its own during exploration even when unaddressed (e.g. a sentry or ticking clock).
        proactive: v.optional(v.literal(true)),
        // An NPC's SRD species id, where a rule asks it: an elf does not sleep.
        species: v.optional(v.string()),
        limits: v.optional(v.array(v.string())),
        // A Beast's or another's form the character holds: a Druid's Wild Shape, or a spell's, with the spell and its caster.
        shape: v.optional(v.object({ form: v.string(), hours: v.number(), spell: v.optional(v.string()), by: v.optional(v.string()) })),
        // Whom a spell binds the character to, and the side they then fight on: a summoned creature, a dominated one.
        master: v.optional(
          v.object({
            id: v.string(),
            spell: v.string(),
            side: v.union(v.literal("party"), v.literal("foe"), v.literal("none")),
            summoned: v.optional(v.literal(true)),
            summonerId: v.optional(v.string()),
            companionKind: v.optional(v.union(v.literal("familiar"), v.literal("steed"), v.literal("summon"), v.literal("companion"))),
            persistsAcrossScenes: v.optional(v.boolean()),
            expiresOnLongRest: v.optional(v.boolean()),
            dismissed: v.optional(v.literal(true)),
          })
        ),
        position: v.optional(v.object({ x: v.number(), y: v.number(), z: v.optional(v.number()) })),
        standingOrders: v.optional(v.record(v.string(), v.string())),
        inspiration: v.optional(v.object({ die: v.number(), by: v.string() })),
        heroicInspiration: v.optional(v.literal(true)),
        dead: v.optional(v.literal(true)),
        fled: v.optional(v.literal(true)),
        retreatOnDefeat: v.optional(v.literal(true)),
        yielded: v.optional(v.literal(true)),
        effects: v.optional(
          v.array(
            v.object({
              name: v.string(),
              description: v.optional(v.string()),
              duration: v.optional(v.number()),
            })
          )
        ),
      })
    ),
    order: v.number(),
    isFinalEncounter: v.optional(v.boolean()),
    adventurePatch: v.optional(v.any()),
    transition: v.optional(v.any()),
    generatedBy: v.optional(
      v.object({
        model: v.optional(v.string()),
        promptVersion: v.optional(v.string()),
        contextHash: v.optional(v.string()),
      })
    ),
    createdAt: v.number(),
    updatedAt: v.optional(v.number()),
  })
    .index("by_adventure", ["adventureId"])
    .index("by_adventure_order", ["adventureId", "order"])
    .index("by_encounter", ["encounterId"]),

  // Purchased or granted adventures. Free catalog adventures have no rows.
  entitlements: defineTable({
    userId: v.string(), // Clerk User ID
    adventureId: v.string(),
    source: v.union(v.literal("purchase"), v.literal("grant")),
    stripeSessionId: v.optional(v.string()),
    amountCents: v.optional(v.number()),
    currency: v.optional(v.string()),
    createdAt: v.number(),
    revokedAt: v.optional(v.number()),
  })
    .index("by_user", ["userId"])
    .index("by_user_adventure", ["userId", "adventureId"])
    .index("by_stripe_session", ["stripeSessionId"]),

  // Watch tickets: each lets one player's browser follow one game's current turn live (convex/watch.ts).
  turnWatches: defineTable({
    token: v.string(),
    adventureId: v.id("adventures"),
    userId: v.string(), // Clerk User ID
    admin: v.optional(v.boolean()), // Server-verified read-only admin observer ticket
    createdAt: v.number(),
    expiresAt: v.number(),
  })
    .index("by_token", ["token"])
    .index("by_expires", ["expiresAt"])
    .index("by_adventure", ["adventureId"]),

  // A desktop app waiting to be linked. The player approves the short code on the website,
  // then the app redeems its poll secret for a device token. Secrets are stored as SHA-256 hashes.
  deviceLinks: defineTable({
    userCode: v.string(),
    pollHash: v.string(),
    deviceName: v.string(),
    installId: v.optional(v.string()),
    createdAt: v.number(),
    expiresAt: v.number(),
    userId: v.optional(v.string()), // Clerk User ID, set on approval
    approvedAt: v.optional(v.number()),
  })
    .index("by_user_code", ["userCode"])
    .index("by_poll_hash", ["pollHash"])
    .index("by_expires", ["expiresAt"]),

  // Linked desktop apps. The app keeps its token in its private app data folder.
  devices: defineTable({
    userId: v.string(), // Clerk User ID
    tokenHash: v.string(),
    name: v.string(),
    installId: v.optional(v.string()),
    createdAt: v.number(),
    lastSeenAt: v.optional(v.number()),
    revokedAt: v.optional(v.number()),
  })
    .index("by_token_hash", ["tokenHash"])
    .index("by_user", ["userId"])
    .index("by_user_install", ["userId", "installId"]),

  // What the site's own AI calls cost, a row per day (a date in US Central time), and the daily limit the owner set.
  // See convex/aiBudget.ts.
  aiSpend: defineTable({
    day: v.string(),
    usd: v.number(),
    calls: v.number(),
    // What sponsors paid for that day, beside the owner's `usd`. See demoSponsors.
    sponsoredUsd: v.optional(v.number()),
  }).index("by_day", ["day"]),
  aiBudget: defineTable({
    dailyUsd: v.number(),
    // About what one demo playthrough costs, to tell sponsors what their money covers.
    estPlaythroughUsd: v.optional(v.number()),
    updatedAt: v.number(),
  }),

  // People who paid to keep the demo open. One is active and pays for the demo's AI calls ahead of the owner's daily
  // limit, the rest wait in the order they paid. See convex/sponsors.ts and lib/sponsors.
  demoSponsors: defineTable({
    stripeSessionId: v.string(),
    stripePaymentIntentId: v.optional(v.string()),
    userId: v.optional(v.string()), // Clerk User ID, when signed in
    email: v.optional(v.string()),
    paidCents: v.number(),
    budgetUsd: v.number(),
    remainingUsd: v.number(),
    displayName: v.string(),
    url: v.optional(v.string()),
    message: v.optional(v.string()),
    anonymous: v.boolean(),
    // Kept off the public pages, without leaving the line.
    hidden: v.optional(v.boolean()),
    status: v.union(
      v.literal("pending_payment"),
      v.literal("pending_review"),
      v.literal("queued"),
      v.literal("active"),
      v.literal("depleted"),
      v.literal("refunded")
    ),
    moderationReason: v.optional(v.string()),
    paidAt: v.optional(v.number()),
    activatedAt: v.optional(v.number()),
    depletedAt: v.optional(v.number()),
    refundedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_stripe_session", ["stripeSessionId"])
    .index("by_payment_intent", ["stripePaymentIntentId"])
    .index("by_status", ["status", "paidAt"]),

  userTokenLedger: defineTable({
    userId: v.string(), // Clerk User ID
    alltimeTokens: v.number(), // Total tokens ever granted or purchased by the user
    tokensRemaining: v.number(), // Current spendable balance
    lastTokenUpdate: v.optional(v.number()), // Timestamp of the last update to token fields
  }).index("by_userId", ["userId"]),

  tokenTransactionHistory: defineTable({
    userId: v.string(), // Clerk User ID, to link to userTokenLedger
    type: v.union(
      // Type of transaction
      v.literal("initial_grant"),
      v.literal("purchase"),
      v.literal("usage_generate_text"),
      v.literal("usage_generate_object"),
      v.literal("usage_image_upload"),
      v.literal("usage_join_adventure"),
      v.literal("usage_tts_audio"),
      v.literal("usage_encounter_asset"), // legacy: standee and 3D mini charges (products removed); keep while ledger rows exist
      v.literal("adjustment_refund"),
      v.literal("adjustment_manual") // For admin corrections or other types
    ),
    amount: v.number(), // Positive for additions (grants, purchases), negative for deductions (usage)
    timestamp: v.number(), // Timestamp of the transaction
    tokensRemainingAfterTransaction: v.optional(v.number()), // User's token balance after this transaction
    description: v.optional(v.string()),
  })
    .index("by_userId", ["userId"])
    .index("by_timestamp", ["timestamp"]),

  // Storyview narration audio manifests, one per turn, keyed by a hash of the story
  turnAudio: defineTable({
    turnId: v.id("turns"),
    adventureId: v.id("adventures"),
    status: v.union(v.literal("generating"), v.literal("ready"), v.literal("error")),
    storyHash: v.string(),
    // Monotonic claim counter; guards finalize/fail against stale workers reclaiming after STALE_GENERATION_MS.
    attempt: v.optional(v.number()),
    requestedBy: v.string(), // Clerk User ID of the player who triggered generation
    segments: v.optional(
      v.array(
        v.object({
          partIndex: v.number(),
          speaker: v.string(), // "narrator" | characterId
          characterName: v.optional(v.string()),
          text: v.string(),
          voice: v.string(),
          audioKey: v.string(),
          durationSec: v.number(),
          // sha1 of the source paragraph text; lets regeneration reuse audio for
          // unchanged paragraphs. Absent on rows created before incremental mode.
          paragraphHash: v.optional(v.string()),
        })
      )
    ),
    usage: v.optional(
      v.object({
        ttsInputTokens: v.number(),
        ttsOutputTokens: v.number(),
        chargedTokens: v.number(),
      })
    ),
    error: v.optional(v.string()),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_turn", ["turnId"]),

  // Per-adventure game chat (text only)
  chat_messages: defineTable({
    adventureId: v.id("adventures"),
    username: v.string(),
    characterName: v.optional(v.string()),
    content: v.string(),
    createdAt: v.number(),
  }).index("by_adventure_created", ["adventureId", "createdAt"]),

  // Host app heartbeat for hosted games, stored apart from `adventures` so 30s heartbeats never trigger full
  // `hostedTable` re-queries and fanouts to every connected guest.
  hostPresence: defineTable({
    adventureId: v.id("adventures"),
    seenAt: v.number(),
  }).index("by_adventure", ["adventureId"]),

  // Public host landing page profiles served at d20adventures.com/@<handle>.
  hostProfiles: defineTable({
    userId: v.string(),
    handle: v.string(),
    displayName: v.string(),
    bio: v.optional(v.string()),
    schedule: v.optional(v.string()),
    heroPolicy: v.optional(v.string()),
    voicePolicy: v.optional(v.string()),
    updatedAt: v.number(),
  })
    .index("by_user", ["userId"])
    .index("by_handle", ["handle"]),

  // Daily aggregate visits to share links (/@<handle> host pages and hosted game invite/drop-in links). Zero PII.
  shareLinkVisits: defineTable({
    day: v.string(),
    kind: v.union(v.literal("host_profile"), v.literal("invite_lobby"), v.literal("invite_play")),
    target: v.string(),
    planId: v.optional(v.string()),
    hostUserId: v.optional(v.string()),
    seat: v.optional(v.string()),
    visits: v.number(),
    signedInVisits: v.number(),
    guestVisits: v.number(),
    lastReferrer: v.optional(v.string()),
    lastVisitedAt: v.number(),
  })
    .index("by_key", ["day", "kind", "target"])
    .index("by_day", ["day"]),

  // Live listener votes and short nudges on another player's non-private conversation in hosted Open Spotlight.
  // Cleared automatically when that speaker submits their beat or the turn advances.
  conversationVotes: defineTable({
    adventureId: v.id("adventures"),
    turnId: v.id("turns"),
    speakerId: v.string(),
    voterUserId: v.string(),
    voterHeroId: v.string(),
    stance: v.optional(v.union(v.literal("back-up"), v.literal("caution"), v.literal("press"), v.literal("step-in"))),
    nudge: v.optional(v.string()),
    suggestionIndex: v.optional(v.number()),
    suggestionLabel: v.optional(v.string()),
    updatedAt: v.number(),
  })
    .index("by_adventure_turn", ["adventureId", "turnId"])
    .index("by_turn_speaker", ["turnId", "speakerId"])
    .index("by_turn_speaker_voter", ["turnId", "speakerId", "voterUserId"]),

  // Shared authoring chat for the S3-backed Adventure Plan editor.
  adventure_plan_chat_messages: defineTable({
    settingId: v.string(),
    adventurePlanId: v.string(),
    role: v.union(v.literal("user"), v.literal("assistant"), v.literal("event")),
    userId: v.string(),
    displayName: v.string(),
    content: v.string(),
    scope: v.optional(
      v.object({
        label: v.string(),
        target: v.string(),
        sectionIndex: v.optional(v.number()),
        sceneIndex: v.optional(v.number()),
        encounterId: v.optional(v.string()),
      })
    ),
    proposal: v.optional(
      v.object({
        status: v.union(v.literal("proposed"), v.literal("used"), v.literal("dismissed")),
        target: v.string(),
        kind: v.optional(v.union(v.literal("text"), v.literal("structure"))),
        suggestedText: v.string(),
        operationsJson: v.optional(v.string()),
        sourceMessageId: v.optional(v.id("adventure_plan_chat_messages")),
      })
    ),
    contextReport: v.optional(
      v.object({
        modelId: v.string(),
        contextWindowTokens: v.number(),
        estimatedPromptTokens: v.number(),
        inputTokens: v.optional(v.number()),
        outputTokens: v.optional(v.number()),
        totalTokens: v.optional(v.number()),
        percentUsed: v.number(),
        includedMessages: v.number(),
        omittedMessages: v.number(),
        status: v.union(v.literal("ok"), v.literal("warning"), v.literal("critical"), v.literal("unknown")),
      })
    ),
    createdAt: v.number(),
  }).index("by_plan_created", ["settingId", "adventurePlanId", "createdAt"]),

  // Opt-in desktop playtesting installations (pseudonymous random IDs, never hardware fingerprints).
  playtestInstallations: defineTable({
    installationId: v.string(),
    secretHash: v.string(),
    isSynthetic: v.boolean(),
    appVersion: v.string(),
    os: v.string(),
    osVersion: v.optional(v.string()),
    arch: v.string(),
    gpuRenderer: v.optional(v.string()),
    firstSeenAt: v.number(),
    lastSeenAt: v.number(),
    sessionCount: v.number(),
    launchCount: v.optional(v.number()),
    detectedProviders: v.optional(v.array(v.string())),
  })
    .index("by_installation_id", ["installationId"])
    .index("by_synthetic_last_seen", ["isSynthetic", "lastSeenAt"]),

  // Anonymous daily aggregate counters for desktop installer fetches and update version checks (zero PII).
  desktopMetrics: defineTable({
    day: v.string(),
    kind: v.union(v.literal("install_script"), v.literal("version_check")),
    platform: v.string(),
    version: v.optional(v.string()),
    count: v.number(),
    updatedAt: v.number(),
  })
    .index("by_key", ["day", "kind", "platform", "version"])
    .index("by_day", ["day"]),

  // The steps a signed-in player takes from the end of the web demo to its next adventure, once each a day
  // (convex/demoSteps.ts). Kept 180 days.
  demoSteps: defineTable({
    userId: v.string(), // Clerk User ID
    planId: v.string(), // the next adventure
    step: v.string(), // one of DEMO_STEPS in lib/demo-next/steps.ts
    day: v.string(), // UTC
    count: v.number(),
    firstAt: v.number(),
    lastAt: v.number(),
  })
    .index("by_key", ["userId", "planId", "step", "day"])
    .index("by_day", ["day"]),

  // The same steps by visitors who were signed out, as a daily count with nothing kept about them.
  demoStepCounts: defineTable({
    day: v.string(),
    planId: v.string(),
    step: v.string(),
    count: v.number(),
  }).index("by_key", ["day", "planId", "step"]),

  // Pre-aggregated per-session statistics for the admin playtesting dashboard (real and synthetic kept separate).
  playtestSessions: defineTable({
    sessionId: v.string(),
    installationId: v.string(),
    saveId: v.string(),
    isSynthetic: v.boolean(),
    schemaVersion: v.number(),
    launchKind: v.union(v.literal("start"), v.literal("resume")),
    mode: v.union(v.literal("solo"), v.literal("hosted")),
    adventureId: v.string(),
    settingId: v.string(),
    difficulty: v.optional(v.string()),
    status: v.union(v.literal("active"), v.literal("completed"), v.literal("interrupted")),
    endReason: v.optional(v.string()),
    appVersion: v.string(),
    os: v.string(),
    osVersion: v.optional(v.string()),
    arch: v.string(),
    gpuRenderer: v.optional(v.string()),
    provider: v.string(),
    model: v.optional(v.string()),
    effort: v.optional(v.string()),
    playbackSpeed: v.optional(v.string()),
    graphicsTier: v.optional(v.string()),
    stageMotion: v.optional(v.boolean()),
    party: v.array(
      v.object({
        premadeId: v.optional(v.string()),
        isPremade: v.boolean(),
        className: v.optional(v.string()),
        species: v.optional(v.string()),
        level: v.number(),
        aiControlled: v.boolean(),
      })
    ),
    startedAt: v.number(),
    lastEventAt: v.number(),
    endedAt: v.optional(v.number()),
    durationMs: v.number(),
    activeDurationMs: v.optional(v.number()),
    rounds: v.number(),
    actionsCount: v.number(),
    suggestedActions: v.number(),
    editedSuggestions: v.number(),
    customActions: v.number(),
    hotspotActions: v.number(),
    checksCount: v.number(),
    checksPassed: v.number(),
    combatEncounters: v.number(),
    encounters: v.array(
      v.object({
        encounterId: v.string(),
        encounterTitle: v.optional(v.string()),
        enteredAt: v.number(),
        exitedAt: v.optional(v.number()),
        durationMs: v.number(),
        rounds: v.number(),
        hadCombat: v.boolean(),
        errorCount: v.number(),
      })
    ),
    gmCalls: v.number(),
    gmFailures: v.number(),
    gmRetries: v.number(),
    gmSchemaRetries: v.number(),
    gmTimeouts: v.number(),
    gmTotalLatencyMs: v.number(),
    gmLatencySample: v.array(v.number()),
    // How the scenes ran on the player's computer. Sessions from before the app sent it have none.
    scenes: v.optional(
      v.object({
        loads: v.number(),
        waitSample: v.array(v.number()),
        longestLoadFreezeMs: v.number(),
        seconds: v.number(),
        frames: v.number(),
        freezes: v.number(),
        longestFreezeMs: v.number(),
      })
    ),
    errorCount: v.number(),
    fatalErrorCount: v.number(),
    errorCategories: v.array(v.string()),
    hasStats: v.boolean(),
    hasTranscript: v.boolean(),
    transcriptKey: v.optional(v.string()),
    transcriptBytes: v.optional(v.number()),
    transcriptRounds: v.optional(v.number()),
    transcriptUploadedAt: v.optional(v.number()),
    transcriptExpiresAt: v.optional(v.number()),
    linkedFeedbackIds: v.array(v.string()),
    expiresAt: v.number(),
  })
    .index("by_session_id", ["sessionId"])
    .index("by_installation", ["installationId", "startedAt"])
    .index("by_synthetic_started", ["isSynthetic", "startedAt"])
    .index("by_transcript_expires", ["transcriptExpiresAt"])
    .index("by_expires", ["expiresAt"]),

  // Deduplicated session timeline events (30-day retention).
  playtestEvents: defineTable({
    eventId: v.string(),
    sessionId: v.string(),
    installationId: v.string(),
    isSynthetic: v.boolean(),
    seq: v.number(),
    ts: v.number(),
    type: v.string(),
    summary: v.string(),
    encounterId: v.optional(v.string()),
    turnOrder: v.optional(v.number()),
    payloadJson: v.string(),
    expiresAt: v.number(),
  })
    .index("by_event_id", ["eventId"])
    .index("by_session_ts", ["sessionId", "ts"])
    .index("by_installation", ["installationId"])
    .index("by_synthetic", ["isSynthetic"])
    .index("by_expires", ["expiresAt"]),

  // Technical errors extracted for fast cross-session grouping and platform/version error rates (180-day retention).
  playtestErrors: defineTable({
    eventId: v.string(),
    sessionId: v.string(),
    installationId: v.string(),
    isSynthetic: v.boolean(),
    ts: v.number(),
    category: v.string(),
    code: v.string(),
    severity: v.string(),
    fingerprint: v.string(),
    message: v.string(),
    source: v.string(),
    adventureId: v.optional(v.string()),
    encounterId: v.optional(v.string()),
    turnOrder: v.optional(v.number()),
    assetPath: v.optional(v.string()),
    appVersion: v.string(),
    os: v.string(),
    arch: v.string(),
    provider: v.optional(v.string()),
    model: v.optional(v.string()),
    graphicsTier: v.optional(v.string()),
    recoverable: v.boolean(),
    stack: v.optional(v.string()),
    contextJson: v.optional(v.string()),
    expiresAt: v.number(),
  })
    .index("by_event_id", ["eventId"])
    .index("by_session_ts", ["sessionId", "ts"])
    .index("by_installation", ["installationId"])
    .index("by_synthetic_ts", ["isSynthetic", "ts"])
    .index("by_fingerprint", ["isSynthetic", "fingerprint", "ts"])
    .index("by_expires", ["expiresAt"]),

  // Sliding-window rate limit buckets for unauthenticated desktop ingestion.
  playtestRateLimits: defineTable({
    bucketKey: v.string(),
    count: v.number(),
    expiresAt: v.number(),
  })
    .index("by_bucket_key", ["bucketKey"])
    .index("by_expires", ["expiresAt"]),
})
