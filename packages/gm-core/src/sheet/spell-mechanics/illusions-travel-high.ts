import { spellById } from "@d20/srd/spells"
import { rollDamage } from "../attack"
import { sameSide } from "../sides"
import { withSpellEffect } from "../spell-effects"
import type { SpellRules } from "../spell-rules"
import { spellcastingFor } from "../spells"
import { creatureTypeOf } from "./enchantments"

/**
 * Phase 2.3 SRD 5.2.1 Spells: Utility Tokens, Illusions, Travel, Extraplanar, Binding, Wards, and High-Tier Spells (47 spells).
 *
 * Key 2024 SRD 5.2.1 locks verified verbatim:
 * - Plane Shift (p. 153): WILLING creatures ONLY (caster + up to 8 willing linking hands; zero offensive attack/banishment).
 * - Teleport (p. 168): Full SRD 5.2.1 familiarity d100 table + 3d10 Force mishap damage.
 * - Wish (p. 175): Duplicates any SRD spell <= L8 with no material/slot cost, or Stress mode (1d10 Necrotic/level per cast,
 *   STR 3 for 2d4 days, 33% permanent loss roll).
 * - Illusions (Minor/Silent/Major Illusion, Disguise Self, Seeming, Hallucinatory Terrain, Programmed Illusion, Mirage Arcane,
 *   Project Image): Investigation Study check vs caster's spell save DC + physical interaction reveal.
 */

const dcOf = (cast: { caster: Parameters<typeof spellcastingFor>[0]; spell: { id: string } }): number =>
  spellcastingFor(cast.caster, cast.spell.id)?.saveDc ?? 13

// ── Utility Tokens ──

export const mageHandSpell: SpellRules = {
  spells: ["mage-hand"],
  held: { byCaster: true },
  again: { takes: "action", reach: 30 },
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} conjures a spectral Mage Hand within 30 feet (carries up to 10 lb; cannot attack, activate magic items, or stray beyond 30 ft).`)
  },
  usedAgain: (cast) => {
    cast.facts.push(`${cast.caster.name} directs their Mage Hand up to 30 feet to manipulate an object (up to 10 lb).`)
  },
}

export const unseenServantSpell: SpellRules = {
  spells: ["unseen-servant"],
  held: { byCaster: true },
  again: { takes: "bonus-action", reach: 60 },
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} summons an Invisible, mindless Unseen Servant (Medium force, AC 10, HP 1, STR 2, within 60 ft for 1 hour).`)
  },
  usedAgain: (cast) => {
    cast.facts.push(`${cast.caster.name} commands their Unseen Servant as a Bonus Action to move up to 15 feet and interact with an object.`)
  },
}

export const floatingDiskSpell: SpellRules = {
  spells: ["floating-disk"],
  held: { byCaster: true },
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} creates a Floating Disk (3 ft wide, floats 3 ft off ground, carries up to 500 lb, follows within 20 ft for 1 hour).`)
  },
}

// ── Illusions (Study Action Investigation vs Spell Save DC) ──

export const disguiseSelfSpell: SpellRules = {
  spells: ["disguise-self"],
  held: { byCaster: true },
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} casts Disguise Self for 1 hour (Study action Intelligence [Investigation] DC ${dcOf(cast)} or physical inspection reveals the illusion).`)
  },
}

export const seemingSpell: SpellRules = {
  spells: ["seeming"],
  held: { placed: true },
  savedAtCast: () => false,
  cast: (cast) => {
    const dc = dcOf(cast)
    for (const id of cast.targets) {
      const target = cast.find(id)
      if (!target || target.dead) continue
      if (sameSide(cast.caster, target)) {
        cast.put(withSpellEffect(target, { spell: "seeming", by: cast.caster.id }))
        cast.facts.push(`${target.name} receives an illusory appearance via Seeming for 8 hours (Study Investigation DC ${dc}).`)
      } else {
        const thrown = cast.save(target, "cha", {})
        if (thrown.success) {
          cast.facts.push(`${target.name} SUCCEEDS on the Charisma save (${thrown.total} vs DC ${thrown.dc}) and resists Seeming.`)
        } else {
          cast.put(withSpellEffect(target, { spell: "seeming", by: cast.caster.id }))
          cast.facts.push(`${target.name} FAILS the Charisma save (${thrown.total} vs DC ${thrown.dc}) and takes on the illusory appearance via Seeming for 8 hours (Study Investigation DC ${dc}).`)
        }
      }
    }
    if (!cast.targets.length) {
      cast.facts.push(`${cast.caster.name} casts Seeming for 8 hours (Study Investigation DC ${dc}).`)
    }
  },
}

export const minorIllusionSpell: SpellRules = {
  spells: ["minor-illusion"],
  choice: { values: ["image", "sound"] as const, field: "spellChoice", words: "Minor Illusion mode: image (5-ft Cube object) or sound" },
  held: { byCaster: true },
  cast: (cast) => {
    const mode = cast.choice ?? "image"
    cast.facts.push(
      `${cast.caster.name} creates a Minor Illusion (${mode}) for 1 minute (Study Investigation DC ${dcOf(cast)} or physical interaction reveals it).`
    )
  },
}

export const silentImageSpell: SpellRules = {
  spells: ["silent-image"],
  held: { byCaster: true },
  again: { takes: "action", reach: 60 },
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} creates a Silent Image (up to 15-ft Cube, visual only, Conc 10 min; Study Investigation DC ${dcOf(cast)} or physical interaction reveals it).`)
  },
  usedAgain: (cast) => {
    cast.facts.push(`${cast.caster.name} moves and animates their Silent Image within range.`)
  },
}

export const majorImageSpell: SpellRules = {
  spells: ["major-image"],
  held: { byCaster: true, rested: (effect) => ((effect.amount ?? 3) >= 4 ? effect : undefined), amount: (slot) => slot },
  again: { takes: "action", reach: 120 },
  cast: (cast) => {
    const perm = cast.slot >= 4 ? " (permanent until dispelled at level 4+ slot, no Concentration)" : " (Conc 10 min)"
    cast.facts.push(`${cast.caster.name} creates a Major Image (up to 20-ft Cube with sight, sound, smell, and temperature${perm}; Study Investigation DC ${dcOf(cast)}).`)
  },
  usedAgain: (cast) => {
    cast.facts.push(`${cast.caster.name} moves and animates their Major Image within 120 feet.`)
  },
}

export const hallucinatoryTerrainSpell: SpellRules = {
  spells: ["hallucinatory-terrain"],
  held: { byCaster: true },
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} reshapes natural terrain in a 150-foot Cube with Hallucinatory Terrain for 24 hours (Study Investigation DC ${dcOf(cast)}).`)
  },
}

export const programmedIllusionSpell: SpellRules = {
  spells: ["programmed-illusion"],
  held: { byCaster: true, rested: (effect) => effect },
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} implants a Programmed Illusion (30-ft Cube, activates on trigger for up to 5 min with 10-min reset; Study Investigation DC ${dcOf(cast)}).`)
  },
}

export const mirageArcaneSpell: SpellRules = {
  spells: ["mirage-arcane"],
  held: { byCaster: true, rested: (effect) => effect },
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} casts Mirage Arcane over up to 1 square mile for 10 days (tactile terrain illusion; Truesight sees the true terrain beneath).`)
  },
}

export const projectImageSpell: SpellRules = {
  spells: ["project-image"],
  held: { byCaster: true },
  again: { takes: "action" },
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} projects an illusory copy via Project Image (up to 500 miles, Conc 24 hr; vanishes on any damage; Study Investigation DC ${dcOf(cast)}).`)
  },
  usedAgain: (cast) => {
    cast.facts.push(`${cast.caster.name} moves their Project Image copy up to twice their Speed and speaks/gestures through it.`)
  },
}

export const illusoryScriptSpell: SpellRules = {
  spells: ["illusory-script"],
  held: { byCaster: true, rested: (effect) => effect },
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} writes an Illusory Script lasting 10 days (readable only by designated creatures or Truesight).`)
  },
}

export const magicMouthSpell: SpellRules = {
  spells: ["magic-mouth"],
  held: { byCaster: true, rested: (effect) => effect },
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} implants a Magic Mouth on an unworn object (speaks up to 25 words whenever its trigger occurs, until dispelled).`)
  },
}

// ── Communication & Sensory Scouting ──

export const comprehendLanguagesSpell: SpellRules = {
  spells: ["comprehend-languages"],
  held: { byCaster: true },
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} casts Comprehend Languages (understands literal meaning of any spoken, signed, or touched written language for 1 hour).`)
  },
}

export const tonguesSpell: SpellRules = {
  spells: ["tongues"],
  held: {},
  cast: (cast) => {
    const who = cast.targets.map((id) => cast.find(id)?.name ?? id).join(", ") || cast.caster.name
    cast.facts.push(`${who} gains Tongues for 1 hour (understands and is understood in any spoken or signed language).`)
  },
}

export const telepathicBondSpell: SpellRules = {
  spells: ["telepathic-bond"],
  held: { placed: true },
  cast: (cast) => {
    const linked = cast.targets.length ? cast.targets : [cast.caster.id]
    for (const id of linked.slice(0, 8)) {
      const target = cast.find(id)
      if (target && !target.dead) cast.put(withSpellEffect(target, { spell: "telepathic-bond", by: cast.caster.id }))
    }
    cast.facts.push(`${cast.caster.name} links up to 8 willing creatures in a Telepathic Bond for 1 hour across any distance on the same plane.`)
  },
}

export const sendingSpell: SpellRules = {
  spells: ["sending"],
  cast: (cast) => {
    const crossPlane = cast.choice === "other-plane"
    if (crossPlane) {
      const d100 = cast.roll(100)
      if (d100 <= 5) {
        cast.facts.push(`${cast.caster.name} casts Sending across planes (d100: ${d100} <= 5) — the message fails to arrive!`)
        return
      }
    }
    cast.facts.push(`${cast.caster.name} sends a 25-word telepathic message via Sending (recipient may reply immediately in up to 25 words).`)
  },
}

export const arcaneEyeSpell: SpellRules = {
  spells: ["arcane-eye"],
  held: { byCaster: true },
  again: { takes: "action" },
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} creates an Invisible, invulnerable Arcane Eye (30-ft Darkvision, moves 30 ft/action, squeezes through 1-inch openings, Conc 1 hr).`)
  },
  usedAgain: (cast) => {
    cast.facts.push(`${cast.caster.name} moves their Arcane Eye up to 30 feet in any direction.`)
  },
}

export const clairvoyanceSpell: SpellRules = {
  spells: ["clairvoyance"],
  choice: { values: ["seeing", "hearing"] as const, field: "spellChoice", words: "Clairvoyance sensor sense: seeing or hearing" },
  held: { byCaster: true },
  again: { takes: "action" },
  cast: (cast) => {
    const sense = cast.choice ?? "seeing"
    cast.facts.push(`${cast.caster.name} creates an Invisible Clairvoyance sensor (${sense}) within 1 mile for 10 minutes (switch sense as an action).`)
  },
  usedAgain: (cast) => {
    const sense = cast.choice ?? "seeing"
    cast.facts.push(`${cast.caster.name} switches their Clairvoyance sensor to ${sense}.`)
  },
}

export const animalMessengerSpell: SpellRules = {
  spells: ["animal-messenger"],
  savedAtCast: () => false,
  cast: (cast) => {
    const hours = 24 + Math.max(0, cast.slot - 2) * 48
    for (const id of cast.targets) {
      const target = cast.find(id)
      if (!target || target.dead) continue
      if (creatureTypeOf(target) !== "beast") {
        cast.facts.push(`${target.name} is not a Beast, so Animal Messenger fails.`)
        continue
      }
      const thrown = cast.save(target, "cha", {})
      cast.facts.push(
        thrown.success
          ? `${target.name} SUCCEEDS on the Charisma save (${thrown.total} vs DC ${thrown.dc}) and ignores Animal Messenger.`
          : `${target.name} FAILS the Charisma save (${thrown.total} vs DC ${thrown.dc}) and departs to deliver a 25-word message over up to ${hours} hours.`
      )
    }
    if (!cast.targets.length) {
      cast.facts.push(`${cast.caster.name} dispatches a Tiny Beast with Animal Messenger for up to ${hours} hours.`)
    }
  },
}

// ── Travel, Shelter, Terrain & Extraplanar ──

export const ropeTrickSpell: SpellRules = {
  spells: ["rope-trick"],
  held: { byCaster: true },
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} opens a Rope Trick extradimensional space for 1 hour (holds up to 8 Medium creatures; attacks and spells cannot cross the entrance).`)
  },
}

export const treeStrideSpell: SpellRules = {
  spells: ["tree-stride"],
  held: { byCaster: true },
  again: { takes: "action" },
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} casts Tree Stride (Conc 1 min; once per turn spend 5 ft movement to step up to 500 ft between living trees of the same kind).`)
  },
  usedAgain: (cast) => {
    cast.facts.push(`${cast.caster.name} spends 5 feet of movement to step through a tree and emerge from another of the same kind within 500 feet.`)
  },
}

export const transportViaPlantsSpell: SpellRules = {
  spells: ["transport-via-plants"],
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} opens a 1-round Transport via Plants portal linking two Large or larger inanimate plants on the same plane.`)
  },
}

type TeleportFamiliarity = "permanent-circle" | "associated-object" | "very-familiar" | "seen-casually" | "viewed-once" | "false-destination"

/** SRD 5.2.1 p. 168 Teleport Familiarity Table. */
export function resolveTeleportRoll(familiarity: TeleportFamiliarity, d100: number): "on-target" | "off-target" | "similar-area" | "mishap" {
  if (familiarity === "permanent-circle" || familiarity === "associated-object") return "on-target"
  if (familiarity === "very-familiar") {
    if (d100 <= 5) return "mishap"
    if (d100 <= 13) return "similar-area"
    if (d100 <= 24) return "off-target"
    return "on-target"
  }
  if (familiarity === "seen-casually") {
    if (d100 <= 33) return "mishap"
    if (d100 <= 43) return "similar-area"
    if (d100 <= 53) return "off-target"
    return "on-target"
  }
  if (familiarity === "viewed-once") {
    if (d100 <= 43) return "mishap"
    if (d100 <= 53) return "similar-area"
    if (d100 <= 73) return "off-target"
    return "on-target"
  }
  // false-destination: 01-50 Mishap, 51-100 Similar Area
  return d100 <= 50 ? "mishap" : "similar-area"
}

/** Teleport (L7, p. 168): SRD 5.2.1 familiarity d100 table with 3d10 Force mishap damage to each traveler. */
export const teleportSpell: SpellRules = {
  spells: ["teleport"],
  choice: {
    values: ["permanent-circle", "associated-object", "very-familiar", "seen-casually", "viewed-once", "false-destination"] as const,
    field: "spellChoice",
    words: "Teleport familiarity: permanent-circle, associated-object, very-familiar, seen-casually, viewed-once, or false-destination",
  },
  cast: (cast) => {
    const fam = (cast.choice as TeleportFamiliarity | undefined) ?? "very-familiar"
    const d100 = cast.roll(100)
    const outcome = resolveTeleportRoll(fam, d100)
    const travelers = cast.targets.length ? cast.targets : [cast.caster.id]
    if (outcome === "mishap") {
      const rolled = rollDamage([{ dice: "3d10", type: "force" }], cast.roll)
      const names: string[] = []
      for (const id of travelers.slice(0, 9)) {
        const t = cast.find(id)
        if (!t || t.dead) continue
        const dealt = cast.hurt(t.id, rolled)
        names.push(`${t.name} (${dealt?.amount ?? 0} force)`)
      }
      cast.facts.push(`Teleport Mishap (${fam}, d100: ${d100})! Travelers take 3d10 force damage (${names.join(", ")}) and must roll again.`)
      return
    }
    cast.facts.push(
      `Teleport (${fam}, d100: ${d100}) resolves as ${outcome.replace("-", " ")} for ${travelers.slice(0, 9).length} willing traveler(s).`
    )
  },
}

export const teleportationCircleSpell: SpellRules = {
  spells: ["teleportation-circle"],
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} inscribes a Teleportation Circle, opening a 1-round portal to a known permanent sigil sequence on the same plane.`)
  },
}

export const wordOfRecallSpell: SpellRules = {
  spells: ["word-of-recall"],
  cast: (cast) => {
    const count = Math.min(6, Math.max(1, cast.targets.length || 1))
    cast.facts.push(`${cast.caster.name} speaks a Word of Recall, instantly transporting ${count} willing creature(s) to the designated sanctuary.`)
  },
}

/**
 * Plane Shift (L7, p. 153): SRD 5.2.1 WILLING CREATURES ONLY (caster + up to 8 willing linking hands).
 * The scene must establish consent for every passenger, regardless of faction.
 */
export const planeShiftSpell: SpellRules = {
  spells: ["plane-shift"],
  // Missing evidence defaults to no consent. Surrender and faction are independent of willingness.
  choice: {
    field: "spellChoice",
    values: ["unconfirmed", "willing"],
    words: "whether every passenger has freely agreed to link hands and travel",
  },
  cast: (cast) => {
    const passengers = cast.targets.filter(id => id !== cast.caster.id)
    if (passengers.length && cast.choice !== "willing") {
      cast.facts.push("Plane Shift affects only willing creatures who link hands. No one travels without consent.")
      return
    }
    cast.facts.push(passengers.length
      ? `${cast.caster.name} and ${passengers.length} willing ${passengers.length === 1 ? "companion" : "companions"} link hands and Plane Shift to the target plane of existence.`
      : `${cast.caster.name} casts Plane Shift and travels alone.`)
  },
}

export const gateSpell: SpellRules = {
  spells: ["gate"],
  choice: { values: ["portal", "summon"] as const, field: "spellChoice", words: "Gate mode: portal (5–20 ft planar opening) or summon (speak a creature's name)" },
  held: { byCaster: true },
  cast: (cast) => {
    const mode = cast.choice ?? "portal"
    cast.facts.push(
      mode === "summon"
        ? `${cast.caster.name} opens a Gate (Conc 1 min) and speaks a specific creature's name, drawing it through the portal unless a deity blocks it.`
        : `${cast.caster.name} conjures a Gate (5–20 ft circular portal to a precise location on another plane, Conc 1 min).`
    )
  },
}

export const astralProjectionSpell: SpellRules = {
  spells: ["astral-projection"],
  held: { placed: true, away: true, rested: (effect) => effect },
  cast: (cast) => {
    const party = (cast.targets.length ? cast.targets : [cast.caster.id]).slice(0, 9)
    for (const id of party) {
      const t = cast.find(id)
      if (!t || t.dead || !sameSide(cast.caster, t)) continue
      cast.put(withSpellEffect(t, { spell: "astral-projection", by: cast.caster.id, away: true }))
    }
    cast.facts.push(`${cast.caster.name} projects ${party.length} willing creature(s) into the Astral Plane via Astral Projection (physical bodies remain Unconscious in suspended animation, linked by silver cords).`)
  },
}

export const demiplaneSpell: SpellRules = {
  spells: ["demiplane"],
  held: { byCaster: true },
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} conjures a shadowy Demiplane door (30×30×30-ft extradimensional room, open for 1 hour).`)
  },
}

export const magnificentMansionSpell: SpellRules = {
  spells: ["magnificent-mansion"],
  held: { byCaster: true, rested: (effect) => effect },
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} conjures a Magnificent Mansion for 24 hours (extradimensional dwelling, 100 unseen servants, nine-course banquet for 100, safe Long Rest shelter).`)
  },
}

export const passwallSpell: SpellRules = {
  spells: ["passwall"],
  held: { byCaster: true },
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} opens a Passwall (5 ft wide, 8 ft tall, up to 20 ft deep through wood, plaster, or stone for 1 hour).`)
  },
}

export const stoneShapeSpell: SpellRules = {
  spells: ["stone-shape"],
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} reshapes a Medium stone object or 5-foot section of stone via Stone Shape.`)
  },
}

export const moveEarthSpell: SpellRules = {
  spells: ["move-earth"],
  held: { byCaster: true },
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} casts Move Earth (Conc up to 2 hr; reshapes a 40-ft area of dirt, sand, or clay every 10 minutes).`)
  },
}

export const createFoodAndWaterSpell: SpellRules = {
  spells: ["create-food-and-water"],
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} casts Create Food and Water, conjuring 45 pounds of food and 30 gallons of fresh water (feeds 15 Humanoids or 5 Steeds for 24 hours).`)
  },
}

export const instantSummonsSpell: SpellRules = {
  spells: ["instant-summons"],
  held: { byCaster: true, rested: (effect) => effect },
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} binds an object (<= 10 lb, <= 6 ft) to a 1,000 GP sapphire with Instant Summons (crushing the sapphire teleports it to hand or reveals who holds it).`)
  },
}

export const secretChestSpell: SpellRules = {
  spells: ["secret-chest"],
  held: { byCaster: true, rested: (effect) => effect },
  again: { takes: "action" },
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} hides a chest on the Ethereal Plane via Secret Chest (recall or return as a Magic action; 5% cumulative daily loss after 60 days).`)
  },
  usedAgain: (cast) => {
    cast.facts.push(`${cast.caster.name} touches the miniature replica to recall or return their Secret Chest from the Ethereal Plane.`)
  },
}

// ── Binding, Wards, Soul & Level 9 Capstones ──

const PLANAR_BINDING_TYPES = new Set(["celestial", "elemental", "fey", "fiend"])
const PLANAR_BINDING_DURATION: Record<number, string> = {
  5: "24 hours",
  6: "10 days",
  7: "30 days",
  8: "180 days",
  9: "366 days",
}

export const awakenSpell: SpellRules = {
  spells: ["awaken"],
  cast: (cast) => {
    for (const id of cast.targets) {
      const target = cast.find(id)
      if (!target || target.dead) continue
      const ctype = creatureTypeOf(target)
      if (ctype !== "beast" && ctype !== "plant") {
        cast.facts.push(`${target.name} is neither a Beast nor a Plant, so Awaken fails.`)
        continue
      }
      cast.give(target.id, "charmed", "lasting")
      cast.put(withSpellEffect(cast.find(target.id) ?? target, { spell: "awaken", by: cast.caster.id }))
      cast.facts.push(`${target.name} is Awakened (Intelligence set to 10, gains one spoken language, Charmed by ${cast.caster.name} for 30 days).`)
    }
    if (!cast.targets.length) {
      cast.facts.push(`${cast.caster.name} casts Awaken (sets Beast/Plant Intelligence to 10, grants language, Charmed 30 days).`)
    }
  },
}

export const planarBindingSpell: SpellRules = {
  spells: ["planar-binding"],
  savedAtCast: () => false,
  cast: (cast) => {
    const dur = PLANAR_BINDING_DURATION[Math.min(9, Math.max(5, cast.slot))] ?? "24 hours"
    for (const id of cast.targets) {
      const target = cast.find(id)
      if (!target || target.dead) continue
      const ctype = creatureTypeOf(target)
      if (!PLANAR_BINDING_TYPES.has(ctype)) {
        cast.facts.push(`${target.name} (${ctype}) is not a Celestial, Elemental, Fey, or Fiend, so Planar Binding fails.`)
        continue
      }
      const thrown = cast.save(target, "cha", {})
      if (thrown.success) {
        cast.facts.push(`${target.name} SUCCEEDS on the Charisma save (${thrown.total} vs DC ${thrown.dc}) against Planar Binding.`)
      } else {
        cast.put(withSpellEffect(target, { spell: "planar-binding", by: cast.caster.id, amount: cast.slot }))
        cast.facts.push(`${target.name} FAILS the Charisma save (${thrown.total} vs DC ${thrown.dc}) and is bound to serve ${cast.caster.name} for ${dur}.`)
      }
    }
  },
}

export const magicJarSpell: SpellRules = {
  spells: ["magic-jar"],
  held: { byCaster: true, rested: (effect) => effect },
  savedAtCast: () => false,
  again: { takes: "action", reach: 100 },
  cast: (cast) => {
    cast.facts.push(`${cast.caster.name} transfers their soul into the Magic Jar container (body becomes catatonic; can attempt to possess a Humanoid within 100 ft via CHA save).`)
  },
  usedAgain: (cast) => {
    for (const id of cast.targets) {
      const target = cast.find(id)
      if (!target || target.dead) continue
      if (creatureTypeOf(target) !== "humanoid") {
        cast.facts.push(`${target.name} is not a Humanoid; Magic Jar cannot possess them.`)
        continue
      }
      const thrown = cast.save(target, "cha", {})
      cast.facts.push(
        thrown.success
          ? `${target.name} SUCCEEDS on the Charisma save (${thrown.total} vs DC ${thrown.dc}) against Magic Jar possession (immune for 24 hours).`
          : `${target.name} FAILS the Charisma save (${thrown.total} vs DC ${thrown.dc}) — ${cast.caster.name} possesses ${target.name}'s body while their soul is trapped in the jar!`
      )
    }
  },
}

export const contingencySpell: SpellRules = {
  spells: ["contingency"],
  held: { byCaster: true, rested: (effect) => effect },
  cast: (cast) => {
    const stored = cast.choice ? (spellById.get(cast.choice)?.name ?? cast.choice) : "a level 5 or lower self-targeted spell"
    cast.facts.push(`${cast.caster.name} binds ${stored} into a Contingency ward lasting 10 days (fires automatically when the stated circumstance occurs).`)
  },
}

export const guardsAndWardsSpell: SpellRules = {
  spells: ["guards-and-wards"],
  choice: {
    values: ["dancing-lights", "magic-mouth", "stinking-cloud", "gust-of-wind", "suggestion"] as const,
    field: "spellChoice",
    words: "Guards and Wards secondary effect: dancing-lights, magic-mouth, stinking-cloud, gust-of-wind, or suggestion",
  },
  held: { byCaster: true, rested: (effect) => effect },
  cast: (cast) => {
    const secondary = cast.choice ?? "stinking-cloud"
    cast.facts.push(
      `${cast.caster.name} wards up to 2,500 sq ft with Guards and Wards for 24 hours (fogged corridors, Arcane-Locked doors, Webbed stairs, and ${secondary}).`
    )
  },
}

export const privateSanctumSpell: SpellRules = {
  spells: ["private-sanctum"],
  held: { byCaster: true, blocksDivination: true, rested: (effect) => effect },
  stays: { area: () => ({ shape: "cube", size: 100 }) },
  cast: (cast) => {
    const size = Math.min(100, 100 + Math.max(0, cast.slot - 4) * 100)
    cast.facts.push(
      `${cast.caster.name} seals a ${size}-foot Cube with Private Sanctum for 24 hours (blocks sound, vision, Divination sensors, teleportation, and planar travel).`
    )
  },
}

export const simulacrumSpell: SpellRules = {
  spells: ["simulacrum"],
  held: { byCaster: true, rested: (effect) => effect },
  cast: (cast) => {
    const who = cast.targets[0] ? (cast.find(cast.targets[0])?.name ?? cast.targets[0]) : cast.caster.name
    cast.facts.push(
      `${cast.caster.name} creates an illusory snow/ice Simulacrum of ${who} (half HP maximum, cannot regain spell slots or increase level, replaces any previous Simulacrum).`
    )
  },
}

export const cloneSpell: SpellRules = {
  spells: ["clone"],
  held: { byCaster: true, rested: (effect) => effect },
  cast: (cast) => {
    const who = cast.targets[0] ? (cast.find(cast.targets[0])?.name ?? cast.targets[0]) : cast.caster.name
    cast.facts.push(
      `${cast.caster.name} grows an inert Clone vessel of ${who} (matures in 120 days; transfers soul into the clone automatically upon death).`
    )
  },
}

/**
 * Wish (L9, p. 175):
 * - Duplicate mode (`choice` names any SRD spell <= level 8, or default "duplicate"): casts that spell with no material components or extra slots, zero stress.
 * - Stress mode (`choice === "stress"`): alters reality, inflicting Wish Stress (1d10 Necrotic/level per spell cast before Long Rest,
 *   Strength drops to 3 for 2d4 days, and 33% chance [d100 <= 33] to never be able to cast Wish again).
 */
export const wishSpell: SpellRules = {
  spells: ["wish"],
  choice: {
    values: ["duplicate", "stress"] as const,
    field: "spellChoice",
    words: "Wish mode: duplicate (replicate any spell <= level 8 with zero stress) or stress (alter reality, risking 33% permanent loss)",
  },
  held: { placed: true },
  cast: (cast) => {
    if (cast.choice !== "stress") {
      const dup = cast.choice && cast.choice !== "duplicate" ? spellById.get(cast.choice) : undefined
      if (dup && dup.level > 8) {
        cast.facts.push(`Wish can only safely duplicate spells of level 8 or lower (${dup.name} is level ${dup.level}).`)
        return
      }
      cast.facts.push(
        dup
          ? `${cast.caster.name} casts Wish to duplicate ${dup.name} (level ${dup.level}) with no material component cost and zero Wish stress.`
          : `${cast.caster.name} casts Wish to duplicate a spell of level 8 or lower with no material component cost and zero Wish stress.`
      )
      return
    }
    // Stress mode (SRD 5.2.1 p. 175): STR drops to 3 for 2d4 days, 1d10 Necrotic/spell level on future casts, 33% permanent loss!
    const days = cast.roll(4) + cast.roll(4)
    const lossRoll = cast.roll(100)
    const lostForever = lossRoll <= 33
    const caster = cast.find(cast.caster.id)
    if (caster) {
      cast.put(withSpellEffect(caster, { spell: "wish", by: caster.id, choice: lostForever ? "lost-forever" : "stressed", amount: days }))
    }
    cast.facts.push(
      `${cast.caster.name} casts Wish beyond duplicating a spell — Wish Stress strikes! Strength drops to 3 for ${days} days, each spell cast before a Long Rest deals 1d10 necrotic damage per spell level, and the 33% loss roll (d100: ${lossRoll}) ${lostForever ? "FAILS — they can never cast Wish again!" : "succeeds (Wish retained)."}`
    )
  },
}

export const illusionsTravelHighSpells: readonly SpellRules[] = [
  mageHandSpell,
  unseenServantSpell,
  floatingDiskSpell,
  disguiseSelfSpell,
  seemingSpell,
  minorIllusionSpell,
  silentImageSpell,
  majorImageSpell,
  hallucinatoryTerrainSpell,
  programmedIllusionSpell,
  mirageArcaneSpell,
  projectImageSpell,
  illusoryScriptSpell,
  magicMouthSpell,
  comprehendLanguagesSpell,
  tonguesSpell,
  telepathicBondSpell,
  sendingSpell,
  arcaneEyeSpell,
  clairvoyanceSpell,
  animalMessengerSpell,
  ropeTrickSpell,
  treeStrideSpell,
  transportViaPlantsSpell,
  teleportSpell,
  teleportationCircleSpell,
  wordOfRecallSpell,
  planeShiftSpell,
  gateSpell,
  astralProjectionSpell,
  demiplaneSpell,
  magnificentMansionSpell,
  passwallSpell,
  stoneShapeSpell,
  moveEarthSpell,
  createFoodAndWaterSpell,
  instantSummonsSpell,
  secretChestSpell,
  awakenSpell,
  planarBindingSpell,
  magicJarSpell,
  contingencySpell,
  guardsAndWardsSpell,
  privateSanctumSpell,
  simulacrumSpell,
  cloneSpell,
  wishSpell,
]
