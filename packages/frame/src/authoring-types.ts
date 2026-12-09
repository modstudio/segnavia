import type { MoveSlideHandler } from './authoring-move.ts'
import type { SavePrintMoment } from './authoring-print-moment.ts'

export interface SaveNotesInput {
  slideId: string
  notes: string
}

export interface AuthoringHandlers {
  moveSlide?: MoveSlideHandler
  saveNotes?: (input: SaveNotesInput) => Promise<void>
  savePrintMoment?: SavePrintMoment
}

export interface AuthoringOptions {
  notesMaxLength?: number
  itemSettings?: boolean
}

export interface AuthoringErrorDetail {
  operation: 'move' | 'notes' | 'printMoment'
  slideId: string
  message: string
  error: unknown
}

export interface DirtyChangeDetail {
  dirty: boolean
}
