import type { SheetView } from "@d20/gm-core/sheet/view"
import type { NpcAttitude } from "@d20/gm-core/story/world-state"
import type { TurnCharacter } from "@d20/gm-core/types/adventure"
import { conditionLabel } from "@d20/gm-core/utils/condition-label"
import type { CardInfo } from "@d20/ui/stage/character-card"
import type { OrderRow } from "@d20/ui/stage/reaction-view"
import type { Standing } from "@d20/ui/stage/standing"
import { formatStatParts } from "@d20/ui/utils"

const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`)

/** The card's rules sections for a hero with a sheet: what the rules work out from its class, species and scores. */
function sheetDetails(sheet: SheetView, hitDiceUsed = 0): NonNullable<CardInfo["details"]> {
  return [
    {
      label: "Sheet",
      items: [
        `Level ${sheet.level} ${sheet.speciesName} ${sheet.className}${sheet.subclassName ? `, ${sheet.subclassName}` : ""}, ${sheet.backgroundName}`,
        {
          chips: [
            { text: `Armor Class ${sheet.armorClass}`, tip: formatStatParts(sheet.breakdown.armorClass) },
            { text: `Initiative ${signed(sheet.initiative)}`, tip: formatStatParts(sheet.breakdown.initiative, true) },
            { text: `Speed ${sheet.speed} ft.`, tip: formatStatParts(sheet.breakdown.speed) },
          ],
        },
        {
          chips: [
            { text: `Passive Perception ${sheet.passivePerception}`, tip: formatStatParts(sheet.breakdown.passivePerception) },
            { text: `Proficiency ${signed(sheet.proficiencyBonus)}`, tip: `Level ${sheet.level}` },
          ],
        },
        `Hit Dice ${Math.max(0, sheet.level - hitDiceUsed)} of ${sheet.level}, d${sheet.hitDie}`,
      ],
    },
    {
      label: "Saving Throws",
      items: [
        {
          chips: sheet.abilities.map((a) => ({
            text: `${a.name.slice(0, 3)} ${signed(a.save)}`,
            tip: formatStatParts(sheet.breakdown.saves[a.id], true),
          })),
        },
      ],
    },
    {
      label: "Skill Checks",
      items: [
        {
          chips: sheet.skills
            .filter((s) => s.proficient)
            .map((s) => ({
              text: `${s.name} ${signed(s.bonus)}`,
              tip: formatStatParts(sheet.breakdown.skills[s.id], true),
            })),
        },
      ],
    },
    ...(sheet.tools?.length
      ? [
          {
            label: "Tools",
            items: [
              {
                chips: sheet.tools.map((t) => ({
                  text: `${t.name} ${signed(t.bonus)}${t.carried ? "" : " (not carried)"}`,
                  tip: formatStatParts(t.parts, true) || (t.proficient ? "Proficient" : "Carried"),
                })),
              },
            ],
          },
        ]
      : []),
    { label: "Features", items: sheet.features.map((f) => (f.uses ? `${f.name}, ${f.uses.left} of ${f.uses.count}, ${f.uses.recharge}` : f.name)) },
  ]
}

/**
 * A character's card. `standing` is how they stand (components/stage/standing): a hero's hit points and Armor Class
 * from their sheet, an NPC's wound word. A hero's spellcasting comes from their sheet too. The caller works it out, since this file loads under the desktop's tests.
 * `reactions` are the standing orders of a hero this player plays (components/stage/reaction-view `heroReactions`).
 */
export function characterInfo(
  character: TurnCharacter,
  portrait: string | undefined,
  sheet: SheetView | null,
  standing: Standing | undefined,
  reactions?: OrderRow[],
  attitude?: NpcAttitude,
  opts?: { inCombat?: boolean; canManageGear?: boolean; merchant?: { id: string; name: string } }
): CardInfo {
  const conditions = conditionLabel(character)
  return {
    id: character.id,
    name: character.name,
    role: `${character.race} ${character.archetype}`,
    portrait,
    about: character.appearance,
    ...(standing ? { standing } : {}),
    ...(attitude ? { attitude } : {}),
    ...(character.type === "pc" && character.controlledBy === "ai" ? { companion: true } : {}),
    ...(conditions ? { conditions } : {}),
    ...(sheet?.spellcasting ? { spellcasting: sheet.spellcasting } : {}),
    ...(sheet?.breakdown ? { breakdown: sheet.breakdown } : {}),
    ...(sheet?.items.length ? { items: sheet.items } : {}),
    ...(sheet?.gear ? { gear: sheet.gear } : {}),
    ...(opts?.inCombat !== undefined ? { inCombat: opts.inCombat } : {}),
    ...(opts?.canManageGear !== undefined ? { canManageGear: opts.canManageGear } : {}),
    ...(opts?.merchant ? { merchant: opts.merchant } : {}),
    ...(reactions?.length ? { reactions } : {}),
    details: [
      ...(sheet ? sheetDetails(sheet, character.hitDiceUsed) : []),
      { label: "Equipment", items: character.equipment?.length ? character.equipment.map((e) => `${e.name}${e.description ? `. ${e.description}` : ""}`) : ["None"] },
      { label: "Effects", items: character.effects?.length ? character.effects.map((e) => `${e.name}, ${e.duration} ${e.duration === 1 ? "round" : "rounds"} left. ${e.description}`) : ["None"] },
      ...(character.spells?.length ? [{ label: "Spells", items: character.spells.map((s) => `${s.name}${s.description ? `. ${s.description}` : ""}`) }] : []),
    ],
  }
}
