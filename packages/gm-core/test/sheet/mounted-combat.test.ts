import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import {
  canMount,
  dismountCreature,
  isLegalControlledMountAction,
  mountCreature,
  mountedOpportunityAttackTargets,
  mountMovementCost,
  resolveMountedFallSave,
  type MountActor,
} from "../../src/sheet/mounted"
import type { Sheet } from "../../src/sheet/sheet"

const heroSheet = (path: string) =>
  (JSON.parse(readFileSync(new URL(`../../../../content/settings/realm-of-myr/adventures/${path}`, import.meta.url), "utf8")) as { sheet: Sheet }).sheet

const branka: MountActor = {
  id: "branka",
  name: "Branka",
  type: "pc",
  sheet: heroSheet("welcome-to-kordavos/characters/branka-stoneveil.json"),
  initiative: 14,
  position: { x: 0, y: 0 },
}

const horse: MountActor = {
  id: "horse",
  name: "Riding Horse",
  type: "npc",
  statBlock: "riding-horse",
  side: "party",
  initiative: 8,
  position: { x: 5, y: 0 },
}

const wolf: MountActor = {
  id: "wolf",
  name: "Wolf",
  type: "npc",
  statBlock: "wolf",
  side: "party",
  initiative: 11,
  position: { x: 5, y: 0 },
}

test("SRD 5.2.1 pp. 15–16 mounting requires willing creature >= 1 size larger within 5 ft and spends half Speed", () => {
  // Medium rider cannot mount Medium wolf.
  assert.equal(canMount(branka, wolf).ok, false)
  // Medium rider can mount Large Riding Horse within 5 ft.
  assert.equal(canMount(branka, horse).ok, true)
  // Too far away (> 5 ft).
  assert.equal(canMount(branka, { ...horse, position: { x: 20, y: 0 } }).ok, false)
  // Half Speed rounded down (Branka Speed 30 -> 15 ft).
  assert.equal(mountMovementCost(30), 15)
  assert.equal(mountMovementCost(25), 12)

  const mounted = mountCreature({ rider: branka, mount: horse, mode: "controlled" })
  assert.equal(mounted.ok, true)
  if (!mounted.ok) return
  assert.equal(mounted.movementSpent, 15)
  // Controlled mount matches rider's Initiative.
  assert.equal(mounted.mount.initiative, 14)

  // Independent mount keeps its own Initiative.
  const indep = mountCreature({ rider: branka, mount: horse, mode: "independent" })
  assert.equal(indep.ok, true)
  if (!indep.ok) return
  assert.equal(indep.mount.initiative, 8)

  // Dismount spends the other half of Speed.
  const dismounted = dismountCreature({ rider: mounted.rider, mount: mounted.mount, landingAt: { x: 10, y: 0 } })
  assert.equal(dismounted.ok, true)
  if (!dismounted.ok) return
  assert.equal(dismounted.rider.movementUsed, 30)
})

test("SRD 5.2.1 p. 16 controlled mount actions, DC 10 DEX fall-off save, and 2024 OA target rule", () => {
  assert.equal(isLegalControlledMountAction("dash"), true)
  assert.equal(isLegalControlledMountAction("disengage"), true)
  assert.equal(isLegalControlledMountAction("dodge"), true)
  assert.equal(isLegalControlledMountAction("attack"), false)

  // Branka DEX 10 (+0): roll 10 passes DC 10; roll 9 fails and lands Prone.
  const stay = resolveMountedFallSave({ rider: branka, mount: horse, cause: "forced-mount-move", d20: () => 10 })
  assert.equal(stay.fellOff, false)

  const fell = resolveMountedFallSave({ rider: branka, mount: horse, cause: "mount-prone", d20: () => 9, landingAt: { x: 5, y: 5 } })
  assert.equal(fell.fellOff, true)
  assert.ok(fell.rider.conditions?.some((c) => c.id === "prone"))

  // 2024 SRD 5.2.1 pp. 15–16, 185: moving mount provokes OA against mount; rider does not provoke passively.
  assert.deepEqual(
    mountedOpportunityAttackTargets({ link: { riderId: "branka", mountId: "horse", mode: "controlled" }, mountUsedOwnSpeed: true }),
    ["horse"]
  )
})
