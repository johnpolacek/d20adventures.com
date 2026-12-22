import { armors, amulets, cloaks, shields, type Outfit } from "@d20/stage/figures/outfit"
import { implementsById, type Implement } from "@d20/stage/figures/tools"
import { relics } from "@d20/stage/figures/relics"
import { twoHanded, weaponIds, weaponName, type WeaponId } from "@d20/stage/figures/armory"
import { Button } from "@d20/ui/button"

const fields = {
  armor: ["Armor", armors],
  back: ["Back", { pack: "Travel pack", quiver: "Quiver", both: "Pack and quiver" }],
  guard: ["Shield", shields],
  cloak: ["Cloak", cloaks],
  amulet: ["Amulet", amulets],
  magic: ["Enchantment", { runes: "Runic finish", ...Object.fromEntries(Object.entries(relics).map(([k, v]) => [k, v.name])) }],
  tool: ["Hand item", Object.fromEntries(Object.entries(implementsById).map(([k, v]) => [k, v[0]]))],
} as const
type Field = keyof typeof fields
const slots = Object.keys(fields) as Field[]
export type Loadout = { [F in Field]: string }
export const equipmentCount = [armors, shields, cloaks, amulets, implementsById, relics].reduce((n, list) => n + Object.keys(list).length, 2)
const defaults: Loadout = { armor: "", back: "", guard: "", cloak: "", amulet: "", magic: "", tool: "potion" }
/** What an address keeps of a loadout: the slots that are not as they start. An empty hand is named, as `tool=`. */
export const loadoutFields = (kit: Loadout) => Object.fromEntries(slots.map((key) => [key, kit[key] === defaults[key] ? undefined : kit[key]]))
export function loadout(params: Record<string, string | undefined>): Loadout {
  return Object.fromEntries(slots.map(key => {
    const value = params[key]
    return [key, value === undefined ? defaults[key] : Object.hasOwn(fields[key][1], value) ? value : ""]
  })) as Loadout
}
export function costume(kit: Loadout, weapon: WeaponId): Outfit {
  const enchanted = kit.magic ? { [weapon]: kit.magic } : undefined
  if (enchanted && kit.magic === "runes") {
    if (kit.armor) enchanted[kit.armor] = "runes"
    if (kit.guard) enchanted.shield = "runes"
  }
  return { armor: kit.armor || undefined, back: kit.back as Outfit["back"] || undefined,
    shieldStyle: kit.guard as Outfit["shieldStyle"] || undefined, cloak: kit.cloak as Outfit["cloak"] || undefined,
    amulet: kit.amulet as Outfit["amulet"] || undefined, enchanted }
}
export function EquipmentControls({ kit, item, update, unarmed, onBack, originalQuiver }: {
  kit: Loadout
  item: WeaponId
  unarmed: boolean
  update: (kit: Loadout, weapon: WeaponId | "", tool?: Implement) => void
  onBack: () => void
  originalQuiver: boolean
}) {
  const select = (key: Field, value: string) => {
    const relic = key === "magic" ? relics[value as keyof typeof relics] : undefined
    update({ ...kit, [key]: value }, relic?.weapon ?? (unarmed ? "" : item), key === "tool" && value ? value as Implement : undefined)
    if (key === "back" || key === "cloak") onBack()
  }
  const field = (key: Field) => {
    const [label, list] = fields[key]
    const disabled = key === "guard" && !unarmed && twoHanded(item)
    return <label key={key}>{label}
      <select className="up-field" aria-label={label} disabled={disabled} value={disabled ? "" : kit[key]} onChange={e => select(key, e.target.value)}>
        <option value="">{disabled ? "Two hands busy" : "None"}</option>
        {Object.entries(list).map(([id, title]) => <option key={id} value={id}>{title}</option>)}
      </select>
    </label>
  }
  return <div className="up-kit-fields">
    {field("armor")}
    <label>Weapon<select className="up-field" aria-label="Weapon" value={unarmed ? "" : item} onChange={e => update({ ...kit, magic: kit.magic === "runes" ? kit.magic : "" }, e.target.value as WeaponId | "")}>
      <option value="">None</option>
      {weaponIds.map(id => <option key={id} value={id}>{weaponName(id)}</option>)}
    </select></label>
    {field("guard")}{field("back")}{field("cloak")}{field("amulet")}{field("magic")}{field("tool")}
    <div className="up-kit-reset">
      <Button variant="plain" className="up-chip" onClick={() => update({ armor: "", back: "", guard: "", cloak: "", amulet: "", tool: "", magic: "" }, "")}>Clear gear</Button>
      <Button variant="plain" className="up-chip" onClick={() => update(loadout({}), "longsword")}>Defaults</Button>
    </div>
    <p className="up-kit-note">{originalQuiver ? "Armor and back gear are previews only. Thalbern already wears armor and a quiver." : "Wearable previews layer over the original clothing. In play, the original outfit stays visible."}</p>
  </div>
}
