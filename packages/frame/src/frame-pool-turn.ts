export interface PendingTurn {
  id: string
  visibleId: string
  running: boolean
  cancel: () => void
}

export const TURN_SWAP_TIMEOUT_MS = 250
