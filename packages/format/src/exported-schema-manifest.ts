import { AsOf, CalendarDate, Zone } from './as-of.ts'
import { BoardCommand } from './board-commands.ts'
import { BookView } from './book.ts'
import { Cover } from './cover.ts'
import { Manifest, Narration, PublishedShot } from './deck.ts'
import { DocumentJsonSchema } from './document-json-schema.ts'
import { DocumentMetadata } from './document-metadata.ts'
import { DocumentBatch, DocumentOp } from './document-op.ts'
import { FontDeclaration, FontManifest, FontReference, FontReferenceInput, LocalFacesTransport, LocalFaceTransport } from './fonts.ts'
import { Imposition } from './imposition-schema.ts'
import { Lexicon } from './lexicon.ts'
import { Limits } from './limits.ts'
import { Media } from './media.ts'
import { Motif, MotifInput } from './motif.ts'
import { OriginApproval } from './origin-policy.ts'
import { PrintSetting, PrintSettingInput } from './paper.ts'
import { PlacementShape } from './placement.ts'
import { PreflightProfileInput } from './preflight-profile.ts'
import { SlotDeclaration, SlotDeclarationInput } from './slots.ts'
import { Sound } from './sound.ts'

export const EXPORTED_SCHEMAS = {
  calendarDate: CalendarDate,
  zone: Zone,
  asOf: AsOf,
  bookView: BookView,
  document: DocumentJsonSchema,
  documentOp: DocumentOp,
  documentBatch: DocumentBatch,
  documentMetadata: DocumentMetadata,
  lexicon: Lexicon,
  limits: Limits,
  imposition: Imposition,
  manifest: Manifest,
  narration: Narration,
  publishedShot: PublishedShot,
  boardCommand: BoardCommand,
  printSetting: PrintSetting,
  printSettingInput: PrintSettingInput,
  slotDeclaration: SlotDeclaration,
  slotDeclarationInput: SlotDeclarationInput,
  fontReference: FontReference,
  fontReferenceInput: FontReferenceInput,
  fontDeclaration: FontDeclaration,
  fontManifest: FontManifest,
  localFaceTransport: LocalFaceTransport,
  localFacesTransport: LocalFacesTransport,
  motif: Motif,
  motifInput: MotifInput,
  originApproval: OriginApproval,
  preflightProfileInput: PreflightProfileInput,
  media: Media,
  sound: Sound,
  placement: PlacementShape,
  cover: Cover,
} as const
