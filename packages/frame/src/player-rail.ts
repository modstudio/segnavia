import type { DeckController } from './controller.ts'
import type { SegnaviaRail } from './rail.ts'
import type { SegnaviaStage } from './stage.ts'

interface PlayerRailHost {
  readonly controller: DeckController
  readonly rail: boolean
  authoringRail(): SegnaviaRail
}

export function configurePlayerRail(player: PlayerRailHost, device: SegnaviaStage['device']): void {
  const rail = player.authoringRail()
  rail.device = device
  rail.controller = player.rail ? player.controller : null
  if (!player.rail) rail.clearItems()
  else rail.refresh()
}
