import type { GmPorts } from "../ports"
import { strangersNoticed } from "../sheet/strangers"
import { floorOf } from "../sheet/drift"
import type { TurnCharacter } from "../types/adventure"

/**
 * What strangers notice of one another once a hero's turn has ended (../sheet/strangers), written on the stored turn.
 * An adventure whose heroes know each other is not read further.
 */
export function createStrangerService(ports: GmPorts) {
  async function noticeStrangers(turnId: string): Promise<void> {
    const turn = await ports.store.getTurn({ turnId })
    if (!turn) return
    const characters = turn.characters as TurnCharacter[]
    if (characters.filter((character) => character.type === "pc").length < 2) return
    const adventure = await ports.store.getAdventure({ adventureId: turn.adventureId })
    if (!adventure || !ports.content.isWikiAdventure(adventure.settingId, adventure.planId)) return
    const { artifacts } = await ports.content.loadWikiRuntime(adventure.settingId, adventure.planId)
    if (!artifacts.manifest.strangers) return
    const earlier = (await ports.store.getTurns({ adventureId: turn.adventureId })).filter((row) => row._id !== turnId)
    const beats = strangersNoticed({
      characters,
      turns: [...earlier, turn],
      knowledge: adventure.knowledge,
      floor: await floorOf(ports.content, turn),
      lighting: artifacts.encounters[turn.encounterId]?.lighting,
    })
    if (beats.length) await ports.store.mergeTurn({ turnId, appendStory: beats, updatedAt: Date.now() })
  }
  return { noticeStrangers }
}
