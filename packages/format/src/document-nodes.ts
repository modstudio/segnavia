import { z } from 'zod'
import { BookOpens } from './book-opens.ts'
import { ContentsLabel, PartNumbering, StructureNumber } from './book-section.ts'
import { closedObject } from './closed-object.ts'
import { discriminatedNodeUnion } from './document-node-discriminator.ts'
import { ContentsNode, SectionFields } from './document-nodes-book.ts'
import {
  BoardItemNode,
  BoardSectionNode,
  DivisionName,
  DivisionSettings,
  FlowNode,
  LabelNode,
  NodeConditions,
  PageNode as PageNodeSchema,
  PlacedNode,
  RecordNodeBase,
  SlideNode,
} from './document-nodes-common.ts'
import type { ParentRules } from './parent-rules.ts'
import { parentRules } from './parent-rules.ts'
import { type RunText as RunTextValue, runTextField } from './text-run.ts'

export interface DivisionNode {
  type: 'division'
  id?: string | undefined
  name: z.infer<typeof DivisionName>
  settings?: z.infer<typeof DivisionSettings> | undefined
  conditions?: z.infer<(typeof NodeConditions)['conditions']> | undefined
  children: DocumentNode[]
}

export interface PartNode {
  type: 'part'
  id?: string | undefined
  name: string
  title?: RunTextValue | undefined
  contentsLabel?: RunTextValue | undefined
  html?: string | undefined
  styleSet?: string | undefined
  number?: z.infer<typeof StructureNumber> | undefined
  numbering?: z.infer<typeof PartNumbering> | undefined
  contents: boolean
  opens?: z.infer<typeof BookOpens> | undefined
  parentRules?: ParentRules | undefined
  parents?: unknown
  conditions?: z.infer<(typeof NodeConditions)['conditions']> | undefined
  children: DocumentNode[]
}

type SectionFieldValues = z.infer<z.ZodObject<typeof SectionFields>>

export interface SectionNode extends SectionFieldValues {
  type: 'section'
  id?: string | undefined
  orientation?: unknown
  template?: string | undefined
  children: DocumentNode[]
}

export type RecordNode = z.infer<typeof RecordNodeBase> & { children?: DocumentNode[] | undefined }

export type DocumentNode =
  | DivisionNode
  | PartNode
  | SectionNode
  | z.infer<typeof FlowNode>
  | z.infer<typeof PageNodeSchema>
  | z.infer<typeof SlideNode>
  | z.infer<typeof PlacedNode>
  | z.infer<typeof ContentsNode>
  | RecordNode
  | z.infer<typeof BoardItemNode>
  | z.infer<typeof LabelNode>
  | z.infer<typeof BoardSectionNode>

export type DocumentNodePath = (string | number)[]

export function collectRecords(
  nodes: DocumentNode[],
  path: DocumentNodePath = ['children'],
): { node: RecordNode; path: DocumentNodePath }[] {
  return nodes.flatMap((node, index) => {
    const nodePath = [...path, index]
    const own = node.type === 'record' ? [{ node, path: nodePath }] : []
    return 'children' in node && node.children !== undefined ? [...own, ...collectRecords(node.children, [...nodePath, 'children'])] : own
  })
}

export const DivisionNodeFields = {
  type: z.literal('division'),
  id: z.string().optional(),
  name: DivisionName,
  settings: DivisionSettings.optional(),
  ...NodeConditions,
  children: z.lazy(() => z.array(DocumentNode)),
}
const DivisionNodeSchema = closedObject(DivisionNodeFields)
export const DivisionNode: z.ZodType<DivisionNode> = DivisionNodeSchema

export const PartNodeFields = {
  styleSet: z.string().optional(),
  type: z.literal('part'),
  id: z.string().optional(),
  name: z.string().min(1),
  title: runTextField('title', { emptyString: 'allowed' }).optional(),
  contentsLabel: ContentsLabel.optional(),
  html: z.string().optional(),
  number: StructureNumber.optional(),
  numbering: PartNumbering.optional(),
  contents: z.boolean().default(true),
  opens: BookOpens.optional(),
  parentRules: parentRules.optional(),
  parents: z.unknown().optional(),
  ...NodeConditions,
  children: z.lazy(() => z.array(DocumentNode)),
}
const PartNodeSchema = closedObject(PartNodeFields)
export const PartNode: z.ZodType<PartNode> = PartNodeSchema

export const SectionNodeFields = {
  type: z.literal('section'),
  id: z.string().optional(),
  ...SectionFields,
  orientation: z.unknown().optional(),
  template: z.string().min(1).optional(),
  children: z.lazy(() => z.array(DocumentNode)),
}
export const SectionNodeSchema = closedObject(SectionNodeFields)
export const SectionNode: z.ZodType<SectionNode> = SectionNodeSchema

export const RecordNodeSchema = RecordNodeBase.extend({ children: z.lazy(() => z.array(DocumentNode)).optional() })
export const RecordNode: z.ZodType<RecordNode> = RecordNodeSchema

export const DocumentNodeMembers = [
  DivisionNodeSchema,
  PartNodeSchema,
  SectionNodeSchema,
  FlowNode,
  PageNodeSchema,
  SlideNode,
  PlacedNode,
  ContentsNode,
  RecordNodeSchema,
  BoardItemNode,
  LabelNode,
  BoardSectionNode,
] as const

export { PageNodeSchema }

export const DocumentNode: z.ZodType<DocumentNode> = z.lazy(() => discriminatedNodeUnion(DocumentNodeMembers))
