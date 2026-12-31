import { z } from 'zod'
import { BookOpens, BookTemplate, ContentsLabel, SectionOpener, StructureNumber, Subtitle } from './book-section.ts'
import { closedObject } from './closed-object.ts'
import { Direction } from './direction.ts'
import { NodeConditions, NodeId } from './document-nodes-common.ts'
import { SectionNumbering } from './folio.ts'
import { HeadTemplate } from './head-template.ts'
import { RequiredLogicalMargin } from './margins.ts'
import { NoteSeries } from './note-series.ts'
import { RemovedParentPageFields } from './parent-page-fields.ts'
import { ParentRegions } from './parent-regions.ts'
import { parentRules } from './parent-rules.ts'
import { runTextField } from './text-run.ts'
import {
  ChapterNumberTextVariable,
  ContentTextVariable,
  MetaVariable,
  NumberVariable,
  PartNumberTextVariable,
  PartTitleTextVariable,
  RecordVariable,
  SectionTitleTextVariable,
} from './variable.ts'

export const HeadTemplateNode = HeadTemplate.extend({ type: z.literal('headTemplate'), id: z.string().optional() })

export const SectionFields = {
  styleSet: z.string().optional(),
  opener: SectionOpener.optional(),
  ...NodeConditions,
  title: runTextField('title', { emptyString: 'allowed' }).optional(),
  contentsLabel: ContentsLabel.optional(),
  subtitle: Subtitle.optional(),
  contents: z.boolean().optional(),
  contentsDepth: z.number().int().min(1).max(6).optional(),
  opens: BookOpens.optional(),
  numbering: SectionNumbering.optional(),
  number: StructureNumber.optional(),
  parentRules: parentRules.optional(),
  parents: z.unknown().optional(),
  pageGeometry: z.string().optional(),
  lang: z.string().optional(),
  dir: Direction.optional(),
}

export const ContentsNode = closedObject(
  {
    ...NodeId.shape,
    type: z.literal('contents'),
    title: runTextField('title', { emptyString: 'allowed' }).optional(),
    contentsDepth: z.number().int().min(1).max(6).optional(),
    pageNumbers: z.boolean().optional(),
    opens: BookOpens.optional(),
    parentRules: parentRules.optional(),
    parents: z.unknown().optional(),
    numbering: SectionNumbering.optional(),
  },
  { depth: 'rename it to contentsDepth' },
)

export const ParentPageNode = closedObject(
  {
    ...NodeId.shape,
    ...RemovedParentPageFields,
    type: z.literal('parentPage'),
    name: z.string().min(1),
    basedOn: z.string().min(1).optional(),
    geometry: closedObject({ margin: RequiredLogicalMargin.optional() }).default({}),
    regions: ParentRegions.default({}),
  },
  { margin: 'move it to geometry.margin' },
)
export const TemplateNode = BookTemplate.extend({ type: z.literal('template'), id: z.string().optional() })
export const NoteSeriesNode = NoteSeries.extend({ type: z.literal('noteSeries'), id: z.string().optional() })

const VariableNodeFields = { type: z.literal('variable'), id: z.string().optional() }

const TextVariableNode = z.discriminatedUnion('from', [
  ContentTextVariable.extend(VariableNodeFields),
  SectionTitleTextVariable.extend(VariableNodeFields),
  ChapterNumberTextVariable.extend(VariableNodeFields),
  PartTitleTextVariable.extend(VariableNodeFields),
  PartNumberTextVariable.extend(VariableNodeFields),
])

export const VariableNode = z.discriminatedUnion('kind', [
  TextVariableNode,
  NumberVariable.extend(VariableNodeFields),
  RecordVariable.extend(VariableNodeFields),
  MetaVariable.extend(VariableNodeFields),
])

export const ConditionNode = NodeId.extend({
  type: z.literal('condition'),
  name: z.string(),
  label: z.string().optional(),
  exceptLabel: z.string().optional(),
  style: z.string().optional(),
})
export const EditionNode = NodeId.extend({
  type: z.literal('edition'),
  name: z.string(),
  conditions: z.array(z.string()).default([]),
  marked: z.array(z.string()).optional(),
})

export const DocumentDefinitionNodeMembers = [
  ParentPageNode,
  TemplateNode,
  NoteSeriesNode,
  VariableNode,
  HeadTemplateNode,
  ConditionNode,
  EditionNode,
] as const

export type ContentsNode = z.infer<typeof ContentsNode>
export type ParentPageNode = z.infer<typeof ParentPageNode>
export type TemplateNode = z.infer<typeof TemplateNode>
export type NoteSeriesNode = z.infer<typeof NoteSeriesNode>
export type VariableNode = z.infer<typeof VariableNode>
export type HeadTemplateNode = z.infer<typeof HeadTemplateNode>
export type ConditionNode = z.infer<typeof ConditionNode>
export type EditionNode = z.infer<typeof EditionNode>
