import { z } from 'zod'
import { includes } from './closed-object.ts'
import { DocumentShape, documentStructuralFields } from './document.ts'
import { discriminatedNodeUnionFrom, documentNodeType, type NodeUnionMember } from './document-node-discriminator.ts'
import { UNRESTRICTED_SECTION_FIELDS } from './document-node-refinement.ts'
import { DocumentNodeMembers } from './document-nodes.ts'
import { NodeConditions } from './document-nodes-common.ts'
import { DOCUMENT_KINDS, DOCUMENT_PROFILES, type DocumentKind } from './document-profile.ts'

type ObjectSchema = z.ZodObject<Record<string, z.ZodType>>

const STRUCTURAL_NODE_FIELDS = ['type', 'id', 'children'] as const

function pickObject(schema: ObjectSchema, fields: readonly string[]): ObjectSchema {
  const mask: Record<string, true> = {}
  for (const field of fields) mask[field] = true
  return schema.pick(mask)
}

function requiredInput(schema: z.ZodType): z.ZodType {
  if (schema instanceof z.ZodOptional || schema instanceof z.ZodDefault) {
    const inner = schema.unwrap()
    if (!(inner instanceof z.ZodType)) throw new Error('a required document input needs a Zod schema')
    return requiredInput(inner)
  }
  return schema
}

function requiredProfileInput(field: string): z.ZodType {
  const input = Object.entries(DocumentShape.shape).find(([name]) => name === field)?.[1]
  if (input === undefined) throw new Error(`document JSON Schema requires unknown field ${field}`)
  const required = requiredInput(input)
  return field === 'parentPages' && required instanceof z.ZodArray ? required.min(1) : required
}

function selectedNode(member: NodeUnionMember, kind: DocumentKind): ObjectSchema {
  const profile = DOCUMENT_PROFILES[kind]
  if (!(member instanceof z.ZodObject)) throw new Error('a document node JSON Schema member must be an object')
  const schema: ObjectSchema = member
  const selections: Partial<Record<string, readonly string[]>> = {
    page: profile.pageFields,
    section: [...UNRESTRICTED_SECTION_FIELDS, ...profile.sectionFields],
    part: ['name', ...Object.keys(NodeConditions), ...profile.partFields],
  }
  const selected = selections[documentNodeType(member)]
  const structural = STRUCTURAL_NODE_FIELDS.filter((field) => field in schema.shape)
  return selected ? pickObject(schema, [...structural, ...selected]) : schema
}

function nodeSchema(kind: DocumentKind): z.ZodType {
  const profile = DOCUMENT_PROFILES[kind]
  let union: z.ZodType
  const children = z.lazy(() => z.array(union))
  const members = DocumentNodeMembers.filter((member) => includes(profile.children, documentNodeType(member))).map((member) => {
    const selected = selectedNode(member, kind)
    return 'children' in selected.shape ? selected.extend({ children }) : selected
  })
  union = discriminatedNodeUnionFrom(members)
  return union
}

const restrictedRootFields = {
  settings: (profile: (typeof DOCUMENT_PROFILES)[DocumentKind]) => ({
    allowed: profile.settings,
    extra: { dir: z.enum(profile.settingsDir).optional() },
  }),
  metadata: (profile: (typeof DOCUMENT_PROFILES)[DocumentKind]) => ({ allowed: profile.metadata, extra: {} }),
  style: (profile: (typeof DOCUMENT_PROFILES)[DocumentKind]) => ({ allowed: profile.style, extra: {} }),
} as const

function restrictedObject(field: keyof typeof restrictedRootFields, allowed: readonly string[]): ObjectSchema {
  const schema: ObjectSchema = DocumentShape.shape[field].unwrap()
  // Zod refuses .pick() on objects carrying refinements, so retain the existing
  // field schemas while rebuilding only this closed profile-selected object.
  const shape: Record<string, z.ZodType> = {}
  for (const name of allowed) {
    const fieldSchema = schema.shape[name]
    if (fieldSchema !== undefined) shape[name] = fieldSchema
  }
  return z.strictObject(shape)
}

function childArray(kind: DocumentKind): z.ZodArray {
  const count = DOCUMENT_PROFILES[kind].childCount
  let children = z.array(nodeSchema(kind))
  if (count && 'min' in count) children = children.min(count.min)
  if (count && 'exact' in count) children = children.min(count.exact).max(count.exact)
  return children
}

function documentSchema(kind: DocumentKind): ObjectSchema {
  const profile = DOCUMENT_PROFILES[kind]
  const rootFields = [...documentStructuralFields, ...profile.definitions, ...profile.fields]
  let schema: ObjectSchema = pickObject(DocumentShape, rootFields).extend({ kind: z.literal(kind), children: childArray(kind) })

  for (const field of ['settings', 'metadata', 'style'] as const) {
    if (!rootFields.includes(field)) continue
    const restriction = restrictedRootFields[field](profile)
    schema = schema.extend({ [field]: restrictedObject(field, restriction.allowed).extend(restriction.extra).optional() })
  }

  const required = profile.required.filter((field) => field !== 'title' && !field.includes('.'))
  const requiredShape = Object.fromEntries(required.map((field) => [field, requiredProfileInput(field)]))
  // Dotted requirements, visible title, childForms and cross-references describe
  // relationships that remain enforced only by Document.parse.
  return schema.extend(requiredShape)
}

const documentSchemas = DOCUMENT_KINDS.map((kind) => documentSchema(kind))
const [firstDocumentSchema, ...otherDocumentSchemas] = documentSchemas
if (firstDocumentSchema === undefined) throw new Error('the document JSON Schema needs at least one document kind')

export const DocumentJsonSchema = z.discriminatedUnion('kind', [firstDocumentSchema, ...otherDocumentSchemas])
