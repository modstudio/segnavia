import { z } from 'zod'
import { BookOpens } from './book-section.ts'
import { TextDirection } from './direction.ts'
import { FitMeasurement } from './fit.ts'
import { SectionNumbering } from './folio.ts'
import { MeasuredProperty } from './measured-property.ts'
import { parentRules } from './parent-rules.ts'
import { RecordFacts } from './record-facts.ts'
import { Variable } from './variable.ts'
import { VariableDocumentFacts } from './variable-document-facts.ts'

export const PaginateLine = z.object({
  top: z.number(),
  bottom: z.number(),
  /** Whether pagination must start a page at this line. */
  breakBefore: z.boolean().optional(),
  /** Whether this text line participates in line numbering when its containing block is numbered. */
  counted: z.boolean().optional(),
  /** The outer edge, in galley coordinates, of box decoration that opens on this line. */
  decorationTop: z.number().optional(),
  /** The outer edge, in galley coordinates, of box decoration that closes on this line. */
  decorationBottom: z.number().optional(),
  /** Space reserved for the table headers that repeat when a page starts at this line. */
  headerHeight: z.number().optional(),
})
export type PaginateLine = z.infer<typeof PaginateLine>

export const PaginateNoteRef = z.object({ note: z.string(), line: z.number() })
export type PaginateNoteRef = z.infer<typeof PaginateNoteRef>

export const PaginateVariable = z.object({ name: z.string(), value: z.string(), line: z.number(), scope: z.literal('flow').optional() })
export type PaginateVariable = z.infer<typeof PaginateVariable>

export const PaginateLineEdgeOwners = z.object({ first: z.string().optional(), last: z.string().optional() })
export type PaginateLineEdgeOwners = z.infer<typeof PaginateLineEdgeOwners>

const PaginateBlockBase = z.object({
  kind: z.enum(['heading', 'figure', 'table', 'text']),
  tag: z.string(),
  position: z.object({ chapter: z.number(), block: z.number() }),
  lines: z.array(PaginateLine),
  id: z.string().optional(),
  lineEdgeOwners: z.array(PaginateLineEdgeOwners).optional(),
  breakBefore: z.boolean().optional(),
  breakAfter: z.boolean().optional(),
  columns: z.number().optional(),
  sharedColumnStart: z.number().nonnegative().optional(),
  sharedColumnEnd: z.number().nonnegative().optional(),
  columnRuns: z
    .array(
      z.object({
        start: z.number().int().nonnegative(),
        end: z.number().int().positive(),
        columns: z.number().int().min(1).max(12),
        sharedColumnStart: z.number().nonnegative().optional(),
        sharedColumnEnd: z.number().nonnegative().optional(),
      }),
    )
    .optional(),
  orphans: z.number().optional(),
  widows: z.number().optional(),
  keepWithNext: z.boolean().optional(),
  keepWithNextFrom: z.number().int().nonnegative().optional(),
  keepTogether: z.boolean().optional(),
  keepRuns: z.array(z.object({ start: z.number().int().nonnegative(), end: z.number().int().positive() })).optional(),
  blockContainers: z
    .array(
      z.object({
        start: z.number().int().nonnegative(),
        end: z.number().int().positive(),
        orphans: z.number().int().positive(),
        widows: z.number().int().positive(),
      }),
    )
    .optional(),
  footnoteRefs: z.array(PaginateNoteRef).optional(),
  variables: z.array(PaginateVariable).optional(),
})
export const PaginateBlock = z
  .union([
    PaginateBlockBase.extend({ numbered: z.literal(true), direction: z.enum(['ltr', 'rtl']) }),
    PaginateBlockBase.extend({ numbered: z.undefined().optional(), direction: z.undefined().optional() }),
  ])
  .superRefine((block, context) => {
    for (const [index, range] of (block.blockContainers ?? []).entries()) {
      if (range.start >= range.end || range.end > block.lines.length) {
        context.addIssue({
          code: 'custom',
          path: ['blockContainers', index],
          message: 'Block-container constraints must be non-empty ranges within the block lines.',
        })
      }
    }
    let previousEnd = 0
    for (const [index, run] of (block.columnRuns ?? []).entries()) {
      if (run.start < previousEnd || run.start >= run.end || run.end > block.lines.length) {
        context.addIssue({
          code: 'custom',
          path: ['columnRuns', index],
          message:
            'Column runs must be ordered ranges within the block lines; ' +
            'use ordered, non-overlapping line ranges within the block and integer column counts from 1 to 12 to clear this refusal.',
        })
      }
      previousEnd = run.end
    }
  })
export type PaginateBlock = z.infer<typeof PaginateBlock>

const PaginateFlowBase = {
  id: z.string(),
  sequence: z.enum(['front', 'body']).optional(),
  opens: BookOpens.optional(),
  parentRules: parentRules.optional(),
  numbering: SectionNumbering.optional(),
  record: RecordFacts.optional(),
  pageGeometry: z.string().optional(),
  sideNotes: z
    .array(
      z.object({
        id: z.string(),
        kind: z.enum(['block', 'inline']),
        top: z.number(),
        /** The computed direction of the block that anchors this note. */
        direction: TextDirection,
      }),
    )
    .optional(),
  /** The galley top and containing block for each line-keyed note's lemma start, or its note anchor when it has no lemma. */
  lineNoteAnchors: z.array(z.object({ id: z.string(), top: z.number(), block: z.number().int().positive() })).optional(),
}

export const PaginateFlow = z.discriminatedUnion('kind', [
  z.object({ ...PaginateFlowBase, kind: z.literal('front'), blocks: z.array(PaginateBlock) }),
  z.object({ ...PaginateFlowBase, kind: z.literal('contents'), blocks: z.array(PaginateBlock) }),
  z.object({ ...PaginateFlowBase, kind: z.literal('part'), blocks: z.array(PaginateBlock) }),
  z.object({ ...PaginateFlowBase, kind: z.literal('chapter'), blocks: z.array(PaginateBlock) }),
  z.object({ ...PaginateFlowBase, kind: z.literal('endnotes'), blocks: z.array(PaginateBlock) }),
  z.object({
    ...PaginateFlowBase,
    kind: z.literal('fixed'),
    pages: z.number(),
    role: z.enum(['fixed', 'body']).optional(),
    pageParentRules: z.array(parentRules).optional(),
  }),
])
export type PaginateFlow = z.infer<typeof PaginateFlow>

export const PaginateNote = z.object({ id: z.string(), series: z.string(), lines: z.array(PaginateLine) })
export type PaginateNote = z.infer<typeof PaginateNote>

export const PaginateNoteSeriesGeometry = z.object({ name: z.string(), gap: z.number() })
export type PaginateNoteSeriesGeometry = z.infer<typeof PaginateNoteSeriesGeometry>

export const Measurements = z.object({
  fits: z.array(FitMeasurement).default([]),
  properties: z.array(MeasuredProperty).default([]),
  variables: z.array(Variable).default([]),
  document: VariableDocumentFacts.optional(),
  flows: z.array(PaginateFlow),
  notes: z.array(PaginateNote),
  geometry: z.object({ notesGap: z.number(), noteSeries: z.array(PaginateNoteSeriesGeometry).optional() }),
  parents: z.record(z.string(), z.object({ width: z.number(), height: z.number() })),
  geometryParents: z.record(z.string(), z.record(z.string(), z.object({ width: z.number(), height: z.number() }))).optional(),
  pageGeometries: z.record(z.string(), z.object({ width: z.number(), height: z.number() })).optional(),
  settings: z.object({
    orphans: z.number().optional(),
    widows: z.number().optional(),
    rectoOpenings: z.boolean(),
    direction: TextDirection,
    endnotePlacement: z.enum(['chapter', 'book']),
  }),
})
export type Measurements = z.infer<typeof Measurements>
