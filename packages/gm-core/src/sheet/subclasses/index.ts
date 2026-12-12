import type { ClassRules } from "../class-rules"
import { arcaneSubclassRules } from "./arcane"
import { divineSubclassRules } from "./divine"
import { martialSubclassRules } from "./martial"

/**
 * Mechanics for the 24 house subclasses (`../house-subclasses`), split by archetype group:
 * martial, divine/half-caster, and arcane/full-caster. Read alongside `../classes` by `../class-rules`.
 */
export const houseSubclassRules = (): readonly ClassRules[] => [...martialSubclassRules, ...divineSubclassRules, ...arcaneSubclassRules]
