import { describe, expect, test } from 'bun:test'
import { z } from 'zod'
import { isRecord } from './closed-object.ts'
import { Document } from './document.ts'
import { jsonSchemas } from './json-schemas.ts'
import { FillValues } from './slots.ts'

function schemaObjects(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) return value.flatMap(schemaObjects)
  if (!isRecord(value)) return []
  return [value, ...Object.values(value).flatMap(schemaObjects)]
}

function schemaNode(value: unknown, nodeType: string): Record<string, unknown> | undefined {
  return schemaObjects(value).find((object) => {
    const properties = Object.entries(object).find(([field]) => field === 'properties')?.[1]
    if (!isRecord(properties)) return false
    const type = Object.entries(properties).find(([field]) => field === 'type')?.[1]
    return isRecord(type) && Object.entries(type).some(([field, held]) => field === 'const' && held === nodeType)
  })
}

function documentError(value: unknown): z.ZodError {
  const result = Document.safeParse(value)
  expect(result.success).toBeFalse()
  if (result.success) throw new Error('expected the document to be refused')
  expect(result.error instanceof z.ZodError).toBe(true)
  if (!(result.error instanceof z.ZodError)) throw new Error('expected a Zod refusal')
  return result.error
}

describe('Document closed objects', () => {
  test('refuses unknown keys throughout the document model with their full paths', () => {
    const root = { type: 'document' as const, kind: 'book' as const, title: 'Book', mode: 'continuous' as const }
    const cases = [
      [{ ...root, children: [{ type: 'contents', future: 3 }] }, 'children[0].future'],
      [{ ...root, children: [{ type: 'part', name: 'one', future: 1, extra: 'One', children: [] }] }, 'children[0]'],
      [
        {
          ...root,
          templates: [{ type: 'template', name: 'record', html: '<p>Record</p>', slots: [{ key: 'name', label: 'Name', type: 'text' }] }],
          children: [{ type: 'record', template: 'record', values: { name: 'One' }, bodies: [] }],
        },
        'children[0].bodies',
      ],
      [{ ...root, settings: { unknown: true }, children: [] }, 'settings.unknown'],
      [{ ...root, settings: { lineNumbers: { interval: 5, every: 5 } }, children: [] }, 'settings.lineNumbers.every'],
      [{ ...root, settings: { sideNotes: { side: 'outer', width: 20 } }, children: [] }, 'settings.sideNotes.width'],
      [{ ...root, metadata: { title: 'Book', unknown: true }, children: [] }, 'metadata.unknown'],
      [{ ...root, print: { unknown: true }, children: [] }, 'print.unknown'],
      [
        {
          ...root,
          mode: 'paginated',
          page: {
            paper: { width: 100, height: 150, unit: 'mm', unknown: true },
            margin: { blockStart: 10, blockEnd: 10, inlineStart: 10, inlineEnd: 10 },
          },
          children: [],
        },
        'page.paper.unknown',
      ],
      [{ ...root, children: [{ type: 'section', children: [{ type: 'flow', html: '', htnl: '' }] }] }, 'children[0].children[0].htnl'],
    ] as const
    for (const [value, path] of cases) {
      const error = documentError(value)
      expect(error.issues.some((issue) => issue.message.includes(`${path}: unknown`))).toBeTrue()
    }
  })

  test('reports parent-page margin remedy and several unknown keys in one issue', () => {
    const root = { type: 'document' as const, kind: 'book' as const, title: 'Book', mode: 'continuous' as const, children: [] }
    const margin = documentError({ ...root, parentPages: [{ type: 'parentPage', name: 'body', margin: 12 }] })
    expect(margin.issues[0]?.message).toContain(
      'parentPages[0].margin: unknown key "margin"; the model does not define it here; move it to geometry.margin',
    )

    const regionMargin = documentError({
      ...root,
      parentPages: [{ type: 'parentPage', name: 'body', regions: { head: { edge: 'blockStart', html: '', margin: 12 } } }],
    })
    expect(regionMargin.issues[0]?.message).toContain(
      'parentPages[0].regions.head.margin: unknown key "margin"; the model does not define it here; remove it',
    )

    const marginAndUnknown = documentError({
      ...root,
      parentPages: [{ type: 'parentPage', name: 'body', margin: 12, future: true }],
    })
    expect(marginAndUnknown.issues[0]?.message).toContain('move "margin" to geometry.margin and remove "future"')

    const multiple = documentError({ ...root, children: [{ type: 'part', name: 'one', future: 1, extra: 'One', children: [] }] })
    const issue = multiple.issues.find((candidate) => candidate.code === 'unrecognized_keys')
    expect(issue?.message).toContain('children[0]: unknown keys "future", "extra"')
    expect(multiple.issues.filter((candidate) => candidate.code === 'unrecognized_keys')).toHaveLength(1)
  })

  test('keeps author-named maps open', () => {
    const parsed = Document.parse({
      type: 'document',
      kind: 'book',
      mode: 'paginated',
      page: { paper: 'a5', margin: { blockStart: 10, blockEnd: 10, inlineStart: 10, inlineEnd: 10 } },
      metadata: { title: 'Book', extra: { 'catalog-name': 'Voyages' } },
      templates: [
        { type: 'template', name: 'record', html: '<p>Record</p>', slots: [{ key: 'custom.value', label: 'Value', type: 'text' }] },
      ],
      children: [
        {
          type: 'part',
          name: 'records',
          children: [{ type: 'record', title: 'One', template: 'record', values: { 'custom.value': 'One' } }],
        },
      ],
    })
    expect(parsed.metadata?.extra).toEqual({ 'catalog-name': 'Voyages' })
    expect(parsed.children[0]).toMatchObject({ children: [{ values: { 'custom.value': 'One' } }] })
    expect(FillValues.parse({ 'custom.asset': { asset: 'media/one' }, 'custom.text': 'Text' })).toEqual({
      'custom.asset': { asset: 'media/one' },
      'custom.text': 'Text',
    })
  })

  test('exports nested closed nodes in the document JSON Schema', () => {
    const schemas = jsonSchemas()
    expect(schemas).toHaveProperty('document')
    const flowNode = schemaNode(schemas['document'], 'flow')
    expect(flowNode?.['additionalProperties']).toBeFalse()
    const slideNode = schemaNode(schemas['document'], 'slide')
    expect(slideNode?.['properties']).toHaveProperty('title')
    for (const legacy of ['deck', 'page', 'book', 'board']) expect(schemas).not.toHaveProperty(legacy)
  })
})
