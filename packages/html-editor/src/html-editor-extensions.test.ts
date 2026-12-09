import './prosemirror-environment.test-helper.ts'
import { describe, expect, test } from 'bun:test'
import { HtmlProfile } from '@segnavia/html'
import { type AnyExtension, type Attribute, getExtensionField } from '@tiptap/core'
import { Window } from 'happy-dom'
import { htmlEditorExtensions } from './html-editor-extensions.ts'

const testDocument = new Window().document

function requiredExtension(extensions: AnyExtension[], name: string): AnyExtension {
  const extension = extensions.find((candidate) => candidate.name === name)
  if (extension === undefined) throw new Error(`expected ${name} extension`)
  return extension
}

function isAttributeFactory(value: unknown): value is () => unknown {
  return typeof value === 'function'
}

function callAttributeFactory(factory: () => unknown): unknown {
  return factory()
}

function extensionAttributes(extension: AnyExtension): Record<string, Attribute> {
  const options: unknown = extension.options
  const storage: unknown = extension.storage
  const field: unknown = getExtensionField(extension, 'addGlobalAttributes', {
    name: extension.name,
    options,
    storage,
  })
  if (!isAttributeFactory(field)) throw new Error('expected global attributes')
  const globals = callAttributeFactory(field)
  if (!Array.isArray(globals)) throw new Error('expected global attributes')
  const first: unknown = globals[0]
  const attributes: unknown = first !== null && typeof first === 'object' && 'attributes' in first ? first.attributes : undefined
  if (attributes === null || typeof attributes !== 'object') throw new Error('expected global attributes')
  return Object.fromEntries(Object.entries(attributes))
}

function requiredAttribute(attributes: Record<string, Attribute>, name: string): Attribute {
  const attribute = attributes[name]
  if (attribute === undefined) throw new Error(`expected ${name} attribute`)
  return attribute
}

function parseAttribute(attribute: Attribute, element: unknown): unknown {
  const parse = attribute.parseHTML
  if (parse === undefined || parse === null) throw new Error('expected attribute parser')
  const result: unknown = Reflect.apply(parse, undefined, [element])
  return result
}

describe('HTML editor extensions', () => {
  test('contains only nodes and marks admitted by the profile plus editor structure', () => {
    const profile = HtmlProfile.parse({ blocks: { p: true, h: [2] }, marks: ['bold'], direction: true })
    const names = htmlEditorExtensions(profile).map(({ name }) => name)
    expect(names).toContain('doc')
    expect(names).toContain('paragraph')
    expect(names).toContain('heading')
    expect(names).toContain('bold')
    expect(names).toContain('htmlProfileAttributes')
    expect(names).not.toContain('italic')
    expect(names).not.toContain('bulletList')
  })

  test('adds the inline atom node only when the profile admits atoms', () => {
    const atomOptions = { draw: () => undefined, error: () => undefined, label: (name: string) => name }
    const withAtoms = HtmlProfile.parse({ blocks: { p: true }, marks: [], atoms: { pattern: 'double-brace' } })
    expect(htmlEditorExtensions(withAtoms, atomOptions).find(({ name }) => name === 'atom')?.config).toMatchObject({
      inline: true,
      atom: true,
      selectable: true,
      draggable: false,
    })
    expect(
      htmlEditorExtensions(HtmlProfile.parse({ blocks: { p: true }, marks: [] }), atomOptions).some(({ name }) => name === 'atom'),
    ).toBe(false)
  })

  test('keeps an absent direction absent and writes an explicit direction', () => {
    const profile = HtmlProfile.parse({ blocks: { p: true }, marks: [], direction: true })
    const extension = requiredExtension(htmlEditorExtensions(profile), 'htmlProfileAttributes')
    const direction = requiredAttribute(extensionAttributes(extension), 'dir')
    const element = testDocument.createElement('p')
    expect(parseAttribute(direction, element)).toBeNull()
    expect(direction.renderHTML?.({ dir: null })).toEqual({})
    expect(direction.renderHTML?.({ dir: 'rtl' })).toEqual({ dir: 'rtl' })
    const invalid = testDocument.createElement('p')
    invalid.setAttribute('dir', 'sideways')
    expect(parseAttribute(direction, invalid)).toBeNull()
  })

  test('parses only alignment values admitted by the profile', () => {
    const profile = HtmlProfile.parse({ blocks: { p: true }, marks: [], align: ['center'] })
    const extension = requiredExtension(htmlEditorExtensions(profile), 'htmlProfileAttributes')
    const alignment = requiredAttribute(extensionAttributes(extension), 'textAlign')
    const admitted = testDocument.createElement('p')
    admitted.style.textAlign = 'center'
    const refused = testDocument.createElement('p')
    refused.style.textAlign = 'end'
    expect(parseAttribute(alignment, admitted)).toBe('center')
    expect(parseAttribute(alignment, refused)).toBeNull()
  })
})
