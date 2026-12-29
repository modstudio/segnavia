import { z } from 'zod'
import type { AsOfDay } from './as-of.ts'
import { closedObject } from './closed-object.ts'

export const AS_OF_CONTEXT = 'asOf'
export const AS_OF_DATE_PATH = `${AS_OF_CONTEXT}.date`
export const AS_OF_ZONE_PATH = `${AS_OF_CONTEXT}.zone`
export const AS_OF_ANCHOR_PATH = `${AS_OF_CONTEXT}.anchor`
export const AS_OF_MOMENT_PATH = `${AS_OF_CONTEXT}.moment`
export const AS_OF_SLOT_DECLARATIONS = [
  { key: AS_OF_DATE_PATH, label: 'As-of date', type: 'text' },
  { key: AS_OF_ZONE_PATH, label: 'As-of zone', type: 'text' },
  { key: AS_OF_ANCHOR_PATH, label: 'As-of anchor', type: 'text' },
  { key: AS_OF_MOMENT_PATH, label: 'As-of moment', type: 'text' },
] as const satisfies readonly SlotDeclarationInput[]
export const AS_OF_SLOT_KEYS = AS_OF_SLOT_DECLARATIONS.map((slot) => slot.key)

export const SLOT_TYPES = ['text', 'phone', 'email', 'link', 'qr', 'image'] as const
export const SlotType = z.enum(SLOT_TYPES)
export type SlotType = z.infer<typeof SlotType>

export const SlotKey = z.string().regex(/^[^.\s]+(?:\.[^.\s]+)*$/, 'a slot key must be a dotted path')
export type SlotKey = z.infer<typeof SlotKey>

const SlotDeclarationShape = {
  key: SlotKey,
  label: z.string().min(1),
  type: SlotType,
  required: z.boolean().default(false),
  placeholder: z.string().optional(),
  overflow: z.enum(['shrink', 'truncate', 'wrap', 'refuse']).default('wrap'),
  minSize: z.number().positive().optional(),
} as const

function validateOverflow(
  slot: { type: SlotType; overflow: 'shrink' | 'truncate' | 'wrap' | 'refuse'; minSize?: number | undefined },
  ctx: z.RefinementCtx,
) {
  if ((slot.type === 'qr' || slot.type === 'image') && slot.overflow !== 'wrap') {
    ctx.addIssue({ code: 'custom', path: ['overflow'], message: `overflow cannot be declared for ${slot.type} slots` })
  }
  if (slot.type === 'qr' || slot.type === 'image') {
    if (slot.minSize !== undefined)
      ctx.addIssue({ code: 'custom', path: ['minSize'], message: `minSize cannot be declared for ${slot.type} slots` })
  } else if (slot.overflow !== 'shrink' && slot.minSize !== undefined) {
    ctx.addIssue({ code: 'custom', path: ['minSize'], message: 'minSize can be declared only when overflow is shrink' })
  }
}

const withOverflowDefaults = <T extends { overflow: 'shrink' | 'truncate' | 'wrap' | 'refuse'; minSize?: number | undefined }>(slot: T) =>
  slot.overflow === 'shrink' ? { ...slot, minSize: slot.minSize ?? 6 } : slot

export const SlotDeclaration = closedObject(SlotDeclarationShape).superRefine(validateOverflow).transform(withOverflowDefaults)
export type SlotDeclaration = Omit<z.infer<typeof SlotDeclaration>, 'overflow'> & {
  overflow?: z.infer<typeof SlotDeclaration>['overflow'] | undefined
}
export const SlotDeclarationInput = closedObject(SlotDeclarationShape).superRefine(validateOverflow).transform(withOverflowDefaults)
export type SlotDeclarationInput = z.input<typeof SlotDeclarationInput>

export const Slots = z.array(SlotDeclaration).superRefine((slots, ctx) => {
  const seen = new Set<string>()
  slots.forEach((slot, index) => {
    if (seen.has(slot.key)) ctx.addIssue({ code: 'custom', path: [index, 'key'], message: `slot key "${slot.key}" is used twice` })
    seen.add(slot.key)
  })
})
export type Slots = z.infer<typeof Slots>

export const SlotsInput = z.array(SlotDeclarationInput).superRefine((slots, ctx) => {
  const seen = new Set<string>()
  slots.forEach((slot, index) => {
    if (seen.has(slot.key)) ctx.addIssue({ code: 'custom', path: [index, 'key'], message: `slot key "${slot.key}" is used twice` })
    seen.add(slot.key)
  })
})
export type SlotsInput = z.input<typeof SlotsInput>

export const SlotValue = z.union([z.string(), closedObject({ asset: z.string() })])
export type SlotValue = z.infer<typeof SlotValue>

export const FillValues = z.record(SlotKey, SlotValue)
export type FillValues = z.infer<typeof FillValues>

export interface Fill {
  id: string
  label?: string | undefined
  values: FillValues
}

export interface SlotSource {
  id: string
  label: string
  fields: string[]
  list(options: { signal: AbortSignal }): Promise<Fill[]>
}

export const SLOT_STATES = ['filled', 'placeholder', 'unavailable', 'invalid', 'fit', 'shrunk', 'overflowed'] as const
export type SlotState = (typeof SLOT_STATES)[number]
export const SLOT_FIT_STATES = ['fit', 'shrunk', 'overflowed', 'unmeasured'] as const
export type SlotFitState = (typeof SLOT_FIT_STATES)[number]
/** Slot declarations and a slot-fit bridge message describe the same bounded key set. */
export const SLOT_KEYS_LIMIT = 200
export const SLOT_ORIGINS = ['design', 'hand', 'source'] as const
export type SlotOrigin = (typeof SLOT_ORIGINS)[number]

/** Most path lines one slot reports. */
export const SLOT_LINES_LIMIT = 1000
/** A fitted line on a path: its final font size and drawn length, in the SVG's user units. */
export interface SlotLine {
  size: number
  length: number
}
/** Per slot key, one entry for each of its lines on a path, in document order. */
export type SlotLines = Record<string, SlotLine[]>

export interface SlotReport {
  fill: string | null
  slots: Record<string, SlotState>
  origins: Record<string, SlotOrigin>
  /** Present once a line on a path has been measured. */
  lines?: SlotLines
}

export interface SlotsOptions {
  /** Values belonging only to this design; they override the selected fill per declared key. */
  overrides?: FillValues | undefined
  /** The fill selected from a host data source; fill values override it per declared key. */
  source?: Fill | undefined
  /** Resolves source values for the document's established day. Mutually exclusive with source. */
  resolve?: ((context: { day: AsOfDay; signal: AbortSignal }) => Promise<Fill | undefined>) | undefined
  fill?: Fill | undefined
  declarations?: SlotDeclarationInput[] | undefined
  /** Resolve an asset without network access. Hosts should honor the signal so timed-out renders stop this work promptly. */
  resolveAsset?: ((ref: string, options: { signal: AbortSignal }) => Promise<string>) | undefined
  report?: ((report: SlotReport) => void) | undefined
}

export function mergeSlotDeclarations(...groups: readonly (readonly SlotDeclaration[])[]): SlotDeclaration[] {
  const merged = new Map<string, SlotDeclaration>()
  for (const slot of groups.flat()) {
    const previous = merged.get(slot.key)
    if (!previous) {
      merged.set(slot.key, slot)
      continue
    }
    if (
      previous.type !== slot.type ||
      previous.required !== slot.required ||
      (previous.overflow ?? 'wrap') !== (slot.overflow ?? 'wrap') ||
      previous.minSize !== slot.minSize
    ) {
      throw new RangeError(
        `Slot "${slot.key}" has conflicting declarations: type ${previous.type}, required ${String(previous.required)}, overflow ` +
          `${previous.overflow ?? 'wrap'}; type ${slot.type}, required ${String(slot.required)}, overflow ${slot.overflow ?? 'wrap'}.`,
      )
    }
  }
  return [...merged.values()]
}
