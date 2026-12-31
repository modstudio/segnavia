import { expect, test } from 'bun:test'
import { type StyleFacts, splitStyles } from './text-style-fields.ts'

const facts = (name: string, basedOn: string | undefined, own: string[], declarations: string[]): StyleFacts => ({
  name,
  kind: 'paragraph',
  ...(basedOn ? { basedOn } : {}),
  own: new Set(own),
  declarations,
})

test('holds the properties a style sets and leaves inherited ones to basedOn', () => {
  const split = splitStyles([
    facts('base', undefined, ['PointSize', 'FillColor'], ['font-size:12pt', 'color:rgb(1 2 3)']),
    facts('child', 'base', ['SpaceAfter'], ['font-size:12pt', 'color:rgb(1 2 3)', 'margin-block-end:2pt']),
  ])
  expect(split.get('base')).toEqual({
    textStyle: { kind: 'paragraph', fontSize: { value: 12, unit: 'pt' } },
    css: ['color:rgb(1 2 3)'],
  })
  expect(split.get('child')).toEqual({
    textStyle: { kind: 'paragraph', basedOn: 'base', spaceAfter: { value: 2, unit: 'pt' } },
    css: ['color:rgb(1 2 3)'],
  })
})

test('keeps as CSS what a descendant cannot take back through basedOn', () => {
  const split = splitStyles([
    facts('italic', undefined, ['FontStyle'], ['font-weight:400', 'font-style:italic']),
    facts('middle', 'italic', [], ['font-weight:400', 'font-style:italic']),
    facts('upright', 'middle', ['FontStyle'], ['font-weight:400']),
  ])
  expect(split.get('italic')).toEqual({ textStyle: { kind: 'paragraph', fontWeight: 400 }, css: ['font-style:italic'] })
  expect(split.get('middle')?.css).toEqual(['font-style:italic'])
  expect(split.get('upright')?.css).toEqual([])
})

test('keeps alignment as CSS when an inheriting descendant resolves it differently', () => {
  const split = splitStyles([
    facts('left', undefined, ['Justification'], ['text-align:end']),
    facts('turned', 'left', ['ParagraphDirection'], ['text-align:start']),
    facts('centred', undefined, ['Justification'], ['text-align:center']),
    facts('own', 'centred', ['Justification'], ['text-align:start']),
  ])
  expect(split.get('left')).toEqual({ textStyle: { kind: 'paragraph' }, css: ['text-align:end'] })
  expect(split.get('turned')?.css).toEqual(['text-align:start'])
  expect(split.get('centred')?.textStyle.textAlign).toBe('center')
  expect(split.get('own')?.textStyle.textAlign).toBe('start')
})

test('imports justified last-line settings as paragraph style fields', () => {
  for (const alignment of ['start', 'center', 'end', 'justify'] as const) {
    const split = splitStyles([facts('body', undefined, ['Justification'], ['text-align:justify', `text-align-last:${alignment}`])])
    expect(split.get('body')).toEqual({
      textStyle: { kind: 'paragraph', textAlign: 'justify', textAlignLast: alignment },
      css: [],
    })
  }
})
