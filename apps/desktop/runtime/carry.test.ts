import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import type { Llm } from "@d20/gm-core"
import { openingParty, partyOf, type Seat, seatCreated } from "../src/carry"
import { PREMADE_FIGURES } from "../src/figures"
import { partyScene, portraitFor, SCENES } from "./scenes-node"
import { adventureList, game, type Packs, transitionsOf } from "./game"
import { LocalStore } from "./store"

const packs: Packs = JSON.parse(readFileSync(new URL("../src-tauri/resources/packs.json", import.meta.url), "utf8"))
console.log = console.warn = console.error = () => {}
const unused = async (): Promise<never> => {
  throw new Error("Unexpected model request")
}
const offline: Llm = { generateText: unused, generateObject: unused }
const list = adventureList(packs)
const info = (id: string) => list.find((a) => a.id === id)!
const [THALBERN, LYRA, POPPEN] = ["thalbern", "1749159962941", "1749307435667"]
const you = (id: string) => ({ id, ai: false })
const ai = (id: string) => ({ id, ai: true })

test("the three intro adventures lead into Welcome to Kordavos, in order", () => {
  const chain = ["the-midnight-summons"]
  for (let next = info(chain[0]).next; next; next = info(next).next) chain.push(next)
  assert.deepEqual(chain, ["the-midnight-summons", "covert-cargo", "the-road-to-kordavos", "welcome-to-kordavos"])
  // Every adventure named as next is one the app bundles.
  for (const a of list) assert.ok(!a.next || packs[a.next], `${a.id} leads to ${a.next}`)
})

test("continuing the story keeps the heroes who can go on, on the seats they had", () => {
  // A fresh game is the suggested party, all played by the player.
  assert.deepEqual(openingParty(info("covert-cargo"), []), [you(LYRA), you(POPPEN), you(THALBERN)])
  assert.deepEqual(openingParty(info("covert-cargo"), [], []), [you(LYRA), you(POPPEN), you(THALBERN)])

  // Welcome to Kordavos opens on the heroes of the earlier adventures, with Branka and Milos offered after them.
  assert.deepEqual(openingParty(info("welcome-to-kordavos"), []), [you(THALBERN), you(LYRA), you(POPPEN)])
  assert.deepEqual(info("welcome-to-kordavos").premades.map((p) => p.id), [THALBERN, LYRA, POPPEN, "branka-stoneveil", "milos-radan"])

  // The Midnight Summons into Covert Cargo: Thalbern stays the player's, and the others join on the AI.
  assert.deepEqual(openingParty(info("covert-cargo"), [], [you(THALBERN)]), [you(THALBERN), ai(LYRA), ai(POPPEN)])

  // Covert Cargo into The Road: the Road takes Covert Cargo's heroes beside the player's own, so all three go on.
  assert.deepEqual(openingParty(info("the-road-to-kordavos"), [], [you(LYRA), you(POPPEN), ai(THALBERN)]), [you(LYRA), you(POPPEN), ai(THALBERN)])

  // The Road into Welcome to Kordavos: the player's own heroes go on, and the suggested premades fill the party.
  const roster = [
    { id: "hero-a", race: "Elf", archetype: "Wizard" },
    { id: "hero-b", race: "Dwarf", archetype: "Cleric" },
    { id: "hero-c", race: "Dragonborn", archetype: "Fighter" },
    { id: "hero-d", race: "Kenku", archetype: "Fighter" },
  ]
  assert.deepEqual(openingParty(info("welcome-to-kordavos"), roster, [you("hero-a")]), [you("hero-a"), ai(THALBERN), ai(LYRA)])
  assert.deepEqual(openingParty(info("welcome-to-kordavos"), roster, [ai("hero-b"), you("hero-a")]), [ai("hero-b"), you("hero-a"), ai(THALBERN)])
  // All 11 rules species (including Dragonborn) can carry on into Welcome to Kordavos.
  assert.deepEqual(openingParty(info("welcome-to-kordavos"), roster, [you("hero-c")]), [you("hero-c"), ai(THALBERN), ai(LYRA)])
  // A hero the adventure does not accept, or one no longer in the roster, stays behind.
  assert.deepEqual(openingParty(info("welcome-to-kordavos"), roster, [you("hero-d"), ai("hero-gone")]), openingParty(info("welcome-to-kordavos"), roster))
  // The three from the pier can go straight on too, and a party the AI ran gives its first hero to the player.
  assert.deepEqual(openingParty(info("welcome-to-kordavos"), [], [ai(THALBERN), ai(LYRA), ai(POPPEN)]), [you(THALBERN), ai(LYRA), ai(POPPEN)])
  // Never more than the adventure seats.
  assert.equal(openingParty(info("welcome-to-kordavos"), [], [...info("welcome-to-kordavos").premades.map((p) => you(p.id))]).length, info("welcome-to-kordavos").players[1])
  assert.deepEqual(openingParty(undefined, roster, [you("hero-a")]), [])
})

test("a hero made on the party screen is the player's, and the hero they had goes to the AI", () => {
  const seat = (id: string, who: Seat["who"], open?: boolean): Seat => (open ? { id, who, open } : { id, who })
  const davos = openingParty(info("welcome-to-kordavos"), []).map((c) => seat(c.id, c.ai ? "ai" : "you"))
  assert.deepEqual(
    davos.map((c) => c.who),
    ["you", "you", "you"]
  )
  assert.deepEqual(seatCreated(davos, "hero-a", 5), [seat(THALBERN, "ai"), ...davos.slice(1), seat("hero-a", "you")])
  // A full party: the new hero takes the player's seat.
  const full = [...davos, seat("branka-stoneveil", "ai"), seat("milos-radan", "ai")]
  assert.deepEqual(seatCreated(full, "hero-a", 5), [seat("hero-a", "you"), ...full.slice(1)])
  // An invited game has no AI heroes, so the player's old hero leaves.
  const invited = [seat("branka-stoneveil", "you"), seat(LYRA, "invite"), seat("open-1", "invite", true)]
  assert.deepEqual(seatCreated(invited, "hero-a", 5), [seat("hero-a", "you"), ...invited.slice(1)])
  // With no hero of the player's, the new hero joins as any other, while there is room.
  const guests = [seat("branka-stoneveil", "invite"), seat(LYRA, "invite")]
  assert.deepEqual(seatCreated(guests, "hero-a", 3), [...guests, seat("hero-a", "invite")])
  assert.deepEqual(seatCreated(guests, "hero-a", 2), guests)
  // Seated already: nothing changes.
  assert.deepEqual(seatCreated([seat("hero-a", "ai")], "hero-a", 5), [seat("hero-a", "ai")])
})

test("Lyra, Poppen and Thalbern can be played in Welcome to Kordavos, and stand at the gate as themselves", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d20-carry-"))
  const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
  try {
    await game(store, packs, offline)({ kind: "start", provider: "claude", adventure: "welcome-to-kordavos", party: [you(THALBERN), ai(LYRA), ai(POPPEN)] })
    assert.equal(store.current().encounterId, "the-gates-of-kordavos")
    // A round lists its characters in turn order, which the dice set.
    const pcs = store.current().characters.filter((c) => c.type === "pc")
    const pc = (id: string) => pcs.find((c) => c.id === id)!
    assert.deepEqual(pcs.map((c) => [c.name, c.controlledBy ?? "you"]).sort(), [
      ["Lyra Silvanus", "ai"],
      ["Poppen Quickfoot", "ai"],
      ["Thalbern", "you"],
    ])
    // Each sheet says why they have come into the city.
    assert.match(pc(THALBERN).background ?? "", /going to Kordavos to find the buyers/)
    assert.match(pc(LYRA).background ?? "", /boarded a tug at the hidden pier/)
    assert.match(pc(POPPEN).background ?? "", /caught sight of a chained crate/)
    const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id)
    assert.deepEqual(partyOf(store.state!).sort(byId), [you(THALBERN), ai(LYRA), ai(POPPEN)].sort(byId))

    const scene = partyScene(SCENES["the-gates-of-kordavos"], store.current().characters)
    for (const pc of pcs) {
      const member = scene.staging.cast.find((m) => m.id === pc.id)
      assert.ok(member, `${pc.name} has no place at the gate`)
      assert.deepEqual(member.art, PREMADE_FIGURES[pc.id].art, pc.name)
      assert.ok(portraitFor(scene, pc), `${pc.name} has no portrait`)
    }
    // Lyra and Poppen keep their own places, Thalbern takes Branka's, and Milos's is left empty.
    assert.ok(!scene.staging.cast.some((m) => ["branka", "milos"].includes(m.id)))
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})

test("each ending opens the next adventure differently across all three Realm of Myr chains", async () => {
  const chains: Array<{
    from: string
    to: string
    fromParty: Array<{ id: string; ai: boolean }>
    toParty: Array<{ id: string; ai: boolean }>
    flagId: string
    endings: Array<{ value: boolean | string; expects: RegExp }>
  }> = [
    {
      from: "the-midnight-summons",
      to: "covert-cargo",
      fromParty: [you(THALBERN)],
      toParty: [you(THALBERN), ai(LYRA), ai(POPPEN)],
      flagId: "summons.pledgedToWollandora",
      endings: [
        { value: true, expects: /ward-token/i },
        { value: false, expects: /wears no token/i },
      ],
    },
    {
      from: "covert-cargo",
      to: "the-road-to-kordavos",
      fromParty: [you(LYRA), ai(POPPEN), ai(THALBERN)],
      toParty: [you(LYRA), ai(POPPEN), ai(THALBERN)],
      flagId: "cargo.path",
      endings: [
        { value: "kordavos-road", expects: /marched straight out of the woods/i },
        { value: "woods-hiding", expects: /Pine needles and river mist/i },
      ],
    },
    {
      from: "the-road-to-kordavos",
      to: "welcome-to-kordavos",
      fromParty: [you(THALBERN), ai(LYRA), ai(POPPEN)],
      toParty: [you(THALBERN), ai(LYRA), ai(POPPEN)],
      flagId: "road.approach",
      endings: [
        { value: "south-gate", expects: /Dmitri Volkov's caravan/i },
        { value: "river-bank", expects: /smuggler's barge/i },
      ],
    },
  ]

  for (const chain of chains) {
    const intros: string[] = []
    for (const ending of chain.endings) {
      const dir = mkdtempSync(join(tmpdir(), "d20-ending-"))
      const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
      try {
        await game(store, packs, offline)({ kind: "start", provider: "claude", adventure: chain.from, party: chain.fromParty })
        // Simulate finishing the prior adventure on this specific ending flag.
        const finished = structuredClone(store.state!)
        finished.adventure.status = "completed"
        finished.adventure.worldState = {
          deadNpcs: {},
          flags: { [chain.flagId]: ending.value },
          factions: {},
          attitudes: {},
        }
        store.replace(finished)
        await game(store, packs, offline)({
          kind: "start",
          provider: "claude",
          adventure: chain.to,
          party: chain.toParty,
          replace: true,
          continues: true,
        })
        const openingText = (store.current().story ?? []).map((b) => ("text" in b ? b.text : "")).join("\n")
        assert.match(openingText, ending.expects, `${chain.from} (${String(ending.value)}) -> ${chain.to}`)
        if (chain.flagId === "road.approach") {
          const river = ending.value === "river-bank"
          assert.equal(store.current().encounterId, river ? "the-eastern-quay" : "the-gates-of-kordavos")
          if (river) {
            assert.doesNotMatch(openingText, /gate|toll|Garlan|ledger|register/i)
            assert.deepEqual(store.current().hotspots?.map(h => h.id), ["quay", "road"])
            assert.ok(store.current().characters.every(c => c.type === "pc" && c.position))
          }
        }
        intros.push(openingText)
      } finally {
        store.close()
        rmSync(dir, { recursive: true, force: true })
      }
    }
    assert.notEqual(intros[0], intros[1], `${chain.from} endings must produce distinct ${chain.to} intros`)
  }
})

test("the party carries what happened at the pier into the Road, without putting the tally in every biography", async () => {
  const dir = mkdtempSync(join(tmpdir(), "d20-pier-memories-"))
  const store = new LocalStore(join(dir, "save.sqlite"), transitionsOf(packs))
  try {
    const play = game(store, packs, offline)
    const party = [you(LYRA), ai(THALBERN), ai(POPPEN)]
    for (const outcome of ["held-boat", "overboard", "escaped"]) {
      await play({ kind: "start", provider: "antigravity", adventure: "covert-cargo", party, replace: true })
      const prior = structuredClone(store.state!)
      prior.adventure.status = "completed"
      prior.adventure.worldState = {
        deadNpcs: {}, factions: {}, attitudes: {},
        flags: { "cargo.outcome": outcome, "cargo.lyraWet": outcome === "overboard", "oathStone.reachedKordavos": outcome !== "held-boat", "cargo.tally": outcome === "held-boat" },
      }
      store.replace(prior)
      await play({ kind: "start", provider: "antigravity", adventure: "the-road-to-kordavos", party, replace: true, continues: true })
      const past = (id: string) => store.current().characters.find(c => c.id === id)?.background ?? ""
      assert.match(past(LYRA), outcome === "overboard" ? /still wet/ : /spellbook dry/)
      for (const id of [THALBERN, POPPEN]) assert.match(past(id), outcome === "held-boat" ? /stayed behind/ : /crate downriver/)
      assert.doesNotMatch(party.map(c => past(c.id)).join(" "), /Warehouse 14|T\.B\./)
      assert.equal(store.state!.adventure.worldState?.flags["cargo.tally"], outcome === "held-boat")
    }
  } finally {
    store.close()
    rmSync(dir, { recursive: true, force: true })
  }
})
