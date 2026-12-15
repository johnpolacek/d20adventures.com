import type { Size } from "@d20/srd"
import { checkBonus, resolveCheck, type Roller } from "./check"
import { type Afflicted, withCondition } from "./conditions"
import { areEnemies } from "./sides"
import { placedOf, sizeOf, speedOf, type Standing, within } from "./space"

/**
 * SRD 5.2.1 Mounted Combat (pp. 15–16) and Opportunity Attacks (pp. 15, 185).
 *
 * Locked 2024 rules:
 * - Mount eligibility: willing creature at least 1 size larger than rider with appropriate anatomy, within 5 ft.
 * - Mounting / Dismounting: costs half the rider's Speed (round down).
 * - Controlled mount (trained only): Initiative changes to match rider; moves on rider's turn; only 3 actions: Dash, Disengage, Dodge.
 * - Independent mount: retains its own Initiative and moves/acts as it likes.
 * - Falling Off: DC 10 DEX saving throw if mount is moved against its will or either mount or rider is knocked Prone;
 *   on failure, rider falls off and lands Prone in an unoccupied space within 5 ft.
 * - Opportunity Attacks (2024 SRD 5.2.1 pp. 15–16, 185): the mount provokes an OA when leaving reach using its speed;
 *   the rider is moved passively and does not provoke unless using their own movement/action/Bonus Action/Reaction.
 */

const SIZE_RANK: Record<Size, number> = { Tiny: 0, Small: 1, Medium: 2, Large: 3, Huge: 4, Gargantuan: 5 }

export type MountControlMode = "controlled" | "independent"

export type MountLink = {
  riderId: string
  mountId: string
  mode: MountControlMode
}

export const CONTROLLED_MOUNT_ACTIONS = ["dash", "disengage", "dodge"] as const
export type ControlledMountAction = (typeof CONTROLLED_MOUNT_ACTIONS)[number]

export const MOUNT_FALL_SAVE_DC = 10

export type MountActor = Afflicted &
  Standing &
  Roller & {
    id: string
    name: string
    initiative?: number
    movementUsed?: number
    dead?: true
    fled?: true
  }

/** Half of Speed, rounded down (SRD 5.2.1 p. 15). */
export const mountMovementCost = (riderSpeed: number): number => Math.floor(Math.max(0, riderSpeed) / 2)

/** Check whether `rider` can mount `mount` per SRD 5.2.1 p. 15. */
export function canMount(
  rider: MountActor,
  mount: MountActor,
  opts: { willing?: boolean; appropriateAnatomy?: boolean; trained?: boolean; mode?: MountControlMode } = {}
): { ok: boolean; reason?: string } {
  if (rider.id === mount.id) return { ok: false, reason: "A creature cannot mount itself." }
  if (mount.dead || mount.fled) return { ok: false, reason: `${mount.name} cannot serve as a mount.` }
  const willing = opts.willing ?? !areEnemies(rider, mount)
  if (!willing) return { ok: false, reason: `${mount.name} is not willing to serve as a mount.` }
  if (opts.appropriateAnatomy === false) return { ok: false, reason: `${mount.name} does not have appropriate anatomy to serve as a mount.` }
  const riderSize = sizeOf(rider)
  const mountSize = sizeOf(mount)
  if (SIZE_RANK[mountSize] < SIZE_RANK[riderSize] + 1) {
    return { ok: false, reason: `${mount.name} (${mountSize}) must be at least one size larger than ${rider.name} (${riderSize}).` }
  }
  const rPos = placedOf(rider)
  const mPos = placedOf(mount)
  if (rPos && mPos && !within(rPos, mPos, 5)) {
    return { ok: false, reason: `${mount.name} must be within 5 feet of ${rider.name} to mount.` }
  }
  if ((opts.mode ?? "controlled") === "controlled" && opts.trained === false) {
    return { ok: false, reason: `${mount.name} is not trained to be controlled as a mount; it can only act independently.` }
  }
  return { ok: true }
}

/** Mount a creature, spending half the rider's Speed and synchronizing Initiative if controlled. */
export function mountCreature<T extends MountActor>(args: {
  rider: T
  mount: T
  mode?: MountControlMode
  willing?: boolean
  appropriateAnatomy?: boolean
  trained?: boolean
}): { ok: true; rider: T; mount: T; link: MountLink; movementSpent: number; fact: string } | { ok: false; reason: string } {
  const mode = args.mode ?? "controlled"
  const check = canMount(args.rider, args.mount, {
    willing: args.willing,
    appropriateAnatomy: args.appropriateAnatomy,
    trained: args.trained,
    mode,
  })
  if (!check.ok) return { ok: false, reason: check.reason! }

  const baseSpeed = speedOf(args.rider) ?? 30
  const cost = mountMovementCost(baseSpeed)
  const used = args.rider.movementUsed ?? 0
  if (baseSpeed - used < cost) {
    return { ok: false, reason: `${args.rider.name} needs ${cost} feet of movement to mount ${args.mount.name} (only ${Math.max(0, baseSpeed - used)} feet left).` }
  }

  const nextRider: T = {
    ...args.rider,
    movementUsed: used + cost,
    ...(args.mount.position ? { position: { ...args.mount.position } } : {}),
  }
  const nextMount: T =
    mode === "controlled" && args.rider.initiative !== undefined
      ? { ...args.mount, initiative: args.rider.initiative }
      : args.mount
  return {
    ok: true,
    rider: nextRider,
    mount: nextMount,
    link: { riderId: args.rider.id, mountId: args.mount.id, mode },
    movementSpent: cost,
    fact: `${args.rider.name} spends ${cost} feet of movement to mount ${args.mount.name} (${mode}).`,
  }
}

/** Dismount a creature, spending half the rider's Speed. */
export function dismountCreature<T extends MountActor>(args: {
  rider: T
  mount: T
  landingAt?: { x: number; y: number; z?: number }
}): { ok: true; rider: T; movementSpent: number; fact: string } | { ok: false; reason: string } {
  const baseSpeed = speedOf(args.rider) ?? 30
  const cost = mountMovementCost(baseSpeed)
  const used = args.rider.movementUsed ?? 0
  if (baseSpeed - used < cost) {
    return { ok: false, reason: `${args.rider.name} needs ${cost} feet of movement to dismount (only ${Math.max(0, baseSpeed - used)} feet left).` }
  }
  const nextRider: T = {
    ...args.rider,
    movementUsed: used + cost,
    ...(args.landingAt ? { position: args.landingAt } : {}),
  }
  return {
    ok: true,
    rider: nextRider,
    movementSpent: cost,
    fact: `${args.rider.name} spends ${cost} feet of movement to dismount ${args.mount.name}.`,
  }
}

/** SRD 5.2.1 p. 16: A controlled mount has only three action options: Dash, Disengage, and Dodge. */
export function isLegalControlledMountAction(action: string): action is ControlledMountAction {
  return (CONTROLLED_MOUNT_ACTIONS as readonly string[]).includes(action.toLowerCase())
}

/**
 * SRD 5.2.1 p. 16 Falling Off check:
 * DC 10 Dexterity saving throw when the mount is moved against its will or either mount or rider is knocked Prone.
 * On failure, rider falls off, landing Prone in an unoccupied space within 5 feet.
 */
export function resolveMountedFallSave<T extends MountActor>(args: {
  rider: T
  mount: T
  cause: "forced-mount-move" | "rider-prone" | "mount-prone"
  d20: () => number
  landingAt?: { x: number; y: number; z?: number }
}): { rider: T; fellOff: boolean; total: number; dc: number; fact: string } {
  const die = args.d20()
  const bonus = checkBonus(args.rider, { kind: "save", ability: "dex" })
  const res = resolveCheck({ dice: [die], bonus, dc: MOUNT_FALL_SAVE_DC, mode: "normal" })
  if (res.success) {
    return {
      rider: args.rider,
      fellOff: false,
      total: res.total,
      dc: MOUNT_FALL_SAVE_DC,
      fact: `${args.rider.name} succeeds on the DC 10 Dexterity save (${res.total}) and stays mounted on ${args.mount.name}.`,
    }
  }
  const landed: T = {
    ...withCondition(args.rider, { id: "prone" }).character,
    ...(args.landingAt ? { position: args.landingAt } : {}),
  }
  return {
    rider: landed,
    fellOff: true,
    total: res.total,
    dc: MOUNT_FALL_SAVE_DC,
    fact: `${args.rider.name} fails the DC 10 Dexterity save (${res.total}) and falls off ${args.mount.name}, landing Prone within 5 feet.`,
  }
}

/**
 * SRD 5.2.1 pp. 15–16, 185 Opportunity Attack target rule for mounted movement:
 * A creature provokes an OA only when leaving reach using its own movement/action/Bonus Action/Reaction.
 */
export function mountedOpportunityAttackTargets(args: {
  link: MountLink
  mountUsedOwnSpeed: boolean
  riderUsedOwnMovement?: boolean
}): string[] {
  const targets: string[] = []
  if (args.mountUsedOwnSpeed) targets.push(args.link.mountId)
  if (args.riderUsedOwnMovement) targets.push(args.link.riderId)
  return targets
}
