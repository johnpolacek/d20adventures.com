import { type SpellRules, useSpellMechanics } from "../spell-rules"
import { acidArrow } from "./acid-arrow"
import { attackRiders } from "./attack-riders"
import { banishment, maze } from "./away"
import { blindnessDeafness } from "./blindness-deafness"
import { boons } from "./boons"
import { sacredFlame, sorcerousBurst } from "./cantrips"
import { chromaticOrb, enhanceAbility, hex, huntersMark, protectionFromEnergy } from "./choices"
import { combatControls } from "./combat-controls"
import { combatUtilitySpells } from "./combat-utility"
import { commands } from "./commands"
import { conjures } from "./conjures"
import { counts } from "./counts"
import { charmMonster, dominations, hideousLaughter } from "./damage-saves"
import { heroism, invisibility, mirrorImageRules, shield } from "./defences"
import { animalFriendship, charmPerson, endOnDamage, holdPerson, suggestion } from "./enchantments"
import { dispelMagic, lesserRestoration, removeCurse } from "./endings"
import { enlargeReduce } from "./enlarge-reduce"
import { ensnaringStrike } from "./ensnaring-strike"
import { explorationDivinationSpells } from "./exploration-divination"
import { dimensionDoor, mistyStep, thunderwave } from "./forced-moves"
import { forms } from "./forms"
import { haste, slow } from "./haste-slow"
import { heatMetal } from "./heat-metal"
import { illusionsTravelHighSpells } from "./illusions-travel-high"
import { areaDrifts, areaTurnEnds, areaTurnStarts, lastingAreas } from "./lasting-areas"
import { lightSpells } from "./light"
import { phantasmalKiller, vitriolicSphere } from "./later-harm"
import { mobilitySpells } from "./mobility"
import { phantasmalForce } from "./phantasmal-force"
import { prayerOfHealing } from "./prayer-of-healing"
import { fear, repeatedSaves } from "./repeated-saves"
import { disintegrate, greaterRestoration, harm, heal, massHeal, powerWordHeal, raiseDead, regenerateSpell, resurrection, revivifyDust, spareTheDying, trueResurrection } from "./restoration"
import { revivify } from "./revivify"
import { contagion, fleshToStone } from "./save-tallies"
import { chainLightning, meteorSwarm } from "./shapes"
import { shatter } from "./shatter"
import { sleep } from "./sleep"
import { spiritGuardians } from "./spirit-guardians"
import { spiritualWeapon } from "./spiritual-weapon"
import { summons } from "./summons"
import { divineWord, powerWordKill, powerWordStun } from "./thresholds"
import { toldConjuresWallsSpells } from "./told-conjures-walls"
import { toldControlSpells } from "./told-control"
import { toldDamageSpells } from "./told-damage"
import { toldUtilityHazardsSpells } from "./told-utility-hazards"
import { toldWardsBuffsSpells } from "./told-wards-buffs"
import { turnBurns } from "./turn-burns"
import { arcaneSword, flameBlade, flamingSphere, produceFlame, sunbeam } from "./used-again"
import { vampiricTouch } from "./vampiric-touch"
import { walls } from "./walls"
import { deathWard, dispelEvilAndGood, fireShield, foresight, freedomOfMovement, heroesFeast, mindBlank, protectionFromEvilAndGood, protectionFromPoison, sanctuary, stoneskin, wardingBond } from "./wards"
import { divineFavor, shillelagh, trueStrike } from "./weapon-spells"

/**
 * Every spell mechanism file's rules (../spell-rules). A new mechanism adds its file here, and edits no other shared
 * place. Rules that act as a round turns run in this order, each for every character, so the first eight keep theirs: a
 * save repeated at a turn's end, Sleep's second save, a burn as a turn starts, Acid Arrow's later burn, Spirit Guardians,
 * and the areas on the floor as every turn ends, as they drift, and as every turn starts. A new file goes at the end. It is a function, read as play needs it, since the files read
 * the shared code that reads this list, and it is handed to ../spell-rules as this module loads.
 */
export const spellMechanics = (): readonly SpellRules[] => [
  repeatedSaves,
  sleep,
  turnBurns,
  acidArrow,
  spiritGuardians,
  areaTurnEnds,
  areaDrifts,
  areaTurnStarts,
  fear,
  ...counts,
  holdPerson,
  charmPerson,
  animalFriendship,
  endOnDamage,
  suggestion,
  sacredFlame,
  sorcerousBurst,
  heatMetal,
  blindnessDeafness,
  shatter,
  phantasmalForce,
  vampiricTouch,
  spiritualWeapon,
  revivify,
  lesserRestoration,
  removeCurse,
  dispelMagic,
  ...attackRiders,
  haste,
  slow,
  ...boons,
  ...combatControls,
  shield,
  heroism,
  invisibility,
  mirrorImageRules,
  meteorSwarm,
  chainLightning,
  chromaticOrb,
  protectionFromEnergy,
  enhanceAbility,
  hex,
  huntersMark,
  prayerOfHealing,
  phantasmalKiller,
  vitriolicSphere,
  fleshToStone,
  contagion,
  hideousLaughter,
  ...dominations,
  charmMonster,
  flameBlade,
  produceFlame,
  arcaneSword,
  sunbeam,
  flamingSphere,
  stoneskin,
  protectionFromPoison,
  mindBlank,
  heroesFeast,
  foresight,
  fireShield,
  protectionFromEvilAndGood,
  dispelEvilAndGood,
  freedomOfMovement,
  deathWard,
  wardingBond,
  sanctuary,
  enlargeReduce,
  divineFavor,
  trueStrike,
  powerWordKill,
  powerWordStun,
  divineWord,
  heal,
  massHeal,
  powerWordHeal,
  greaterRestoration,
  harm,
  spareTheDying,
  regenerateSpell,
  disintegrate,
  raiseDead,
  resurrection,
  trueResurrection,
  revivifyDust,
  shillelagh,
  ensnaringStrike,
  ...lastingAreas,
  ...lightSpells,
  ...walls,
  banishment,
  maze,
  thunderwave,
  mistyStep,
  dimensionDoor,
  ...summons,
  ...forms,
  ...commands,
  ...conjures,
  ...mobilitySpells,
  ...combatUtilitySpells,
  ...toldDamageSpells,
  ...toldControlSpells,
  ...toldWardsBuffsSpells,
  ...toldConjuresWallsSpells,
  ...toldUtilityHazardsSpells,
  ...explorationDivinationSpells,
  ...illusionsTravelHighSpells,
]

useSpellMechanics(spellMechanics)
