import { describe, expect, test } from 'bun:test'
import { jsonSchemas } from './index.ts'
import { Media } from './media.ts'
import { Placement } from './placement.ts'
import { PlacementRefusedError } from './placement-refusal.ts'
import { reflectCall } from './reflect-call-test-helper.ts'

function caught(action: () => void): unknown {
  try {
    action()
  } catch (error) {
    return error
  }
  throw new Error('expected placement to be refused')
}

describe('Placement', () => {
  test.each([
    ['board', 'deck'],
    ['board', 'page'],
    ['board', 'paper'],
    ['board', 'book'],
    ['board', 'media'],
    ['board', 'sound'],
    ['board', 'shot'],
    ['book', 'media'],
    ['book', 'page'],
    ['page', 'media'],
    ['page', 'sound'],
    ['deck', 'media'],
    ['deck', 'sound'],
    ['paper', 'media'],
  ] as const)('%s accepts %s through the acceptance table', (container, kind) => {
    expect(Placement.parse({ kind, address: 'asset' }, container)).toEqual({ kind, address: 'asset' })
  })

  test('refuses a deck placed in a book and names both kinds', () => {
    expect(() => Placement.parse({ kind: 'deck', address: 'slides' }, 'book')).toThrow(PlacementRefusedError)
    expect(() => Placement.parse({ kind: 'deck', address: 'slides' }, 'book')).toThrow(/book does not accept deck.*clear this refusal/)
  })

  test.each(['book', 'paper'] as const)('refuses sound placed in a %s through the placement refusal', (container) => {
    expect(() => Placement.parse({ kind: 'sound', address: 'audio/theme' }, container)).toThrow(PlacementRefusedError)
    expect(() => Placement.parse({ kind: 'sound', address: 'audio/theme' }, container)).toThrow(
      new RegExp(`${container} does not accept sound.*clear this refusal`),
    )
  })

  test('refuses a container absent from the acceptance table', () => {
    const parse = () => reflectCall(Placement.parse, Placement, [{ kind: 'media', address: 'image' }, 'canvas'])
    expect(parse).toThrow(PlacementRefusedError)
    expect(parse).toThrow(/container could not be accepted: canvas.*board, book, page, deck, paper.*clear this refusal/)
  })

  test.each([
    ['page', 1],
    ['box', 'trim'],
    ['crop', { top: '2mm' }],
  ] as const)('refuses %s on an asset kind other than media', (field, value) => {
    expect(() => Placement.parse({ kind: 'page', address: 'page', [field]: value }, 'board')).toThrow(
      new RegExp(`${field} could not be accepted on page.*clear this refusal`),
    )
  })

  test.each([
    ['page', 'Cover'],
    ['box', 'art'],
  ] as const)('refuses %s on media without pages', (field, value) => {
    const media = Media.parse({ format: 'png', size: { width: 20, height: 10 } })
    expect(() => Placement.parse({ kind: 'media', address: 'image', [field]: value }, 'page', media)).toThrow(
      new RegExp(`${field} could not be accepted for png media.*clear this refusal`),
    )
  })

  test('accepts page names, page numbers and boxes for media with pages', () => {
    const media = Media.parse({ format: 'ai', size: { width: 20, height: 10 } })
    expect(Placement.parse({ kind: 'media', address: 'art', page: 'Cover', box: 'art' }, 'deck', media)).toMatchObject({
      page: 'Cover',
      box: 'art',
    })
    expect(Placement.parse({ kind: 'media', address: 'art', page: 1 }, 'deck', media).page).toBe(1)
    expect(() => Placement.parse({ kind: 'media', address: 'art', page: '   ' }, 'deck', media)).toThrow(
      /page could not be accepted.*clear this refusal/,
    )
  })

  test.each(['0', '1px', '2.5pt', '.5mm', '3cm', '1in', '25%'])('accepts crop edge %s', (top) => {
    expect(Placement.parse({ kind: 'media', address: 'image', crop: { top } }, 'page').crop?.top).toBe(top)
  })

  test('refuses invalid and empty percentage crops by their fields and remedy', () => {
    expect(() => Placement.parse({ kind: 'media', address: 'image', crop: { left: '-1px' } }, 'page')).toThrow(
      /crop could not be accepted.*clear this refusal/,
    )
    expect(() => Placement.parse({ kind: 'media', address: 'image', crop: { top: '40%', bottom: '60%' } }, 'page')).toThrow(
      /top and bottom crop percentages leave no area.*clear this refusal/,
    )
    expect(() => Placement.parse({ kind: 'media', address: 'image', crop: { right: '101%' } }, 'page')).toThrow(
      /right crop percentage.*clear this refusal/,
    )
  })

  test('treats missing and length crop edges as zero percent when checking remaining area', () => {
    expect(() => Placement.parse({ kind: 'media', address: 'image', crop: { top: '100%' } }, 'page')).toThrow(
      /top crop percentage leaves no area/,
    )
    expect(() => Placement.parse({ kind: 'media', address: 'image', crop: { left: '100%', right: '0mm' } }, 'page')).toThrow(
      /left crop percentage leaves no area/,
    )
    expect(Placement.parse({ kind: 'media', address: 'image', crop: { top: '40%' } }, 'page').crop?.top).toBe('40%')
  })

  test('reports a refined crop refusal with exactly one remedy', () => {
    const error = caught(() => {
      Placement.parse({ kind: 'media', address: 'image', crop: { top: '40%', bottom: '60%' } }, 'page')
    })
    expect(error instanceof PlacementRefusedError).toBe(true)
    expect(String(error).match(/to clear this refusal/g)).toHaveLength(1)
  })

  test('publishes media and placement input schemas with their required fields', () => {
    expect(jsonSchemas()['media']).toMatchObject({
      oneOf: [
        { type: 'object', required: ['format', 'size'] },
        { type: 'object', required: ['format', 'size'] },
      ],
    })
    expect(jsonSchemas()['placement']).toMatchObject({ type: 'object', required: ['kind', 'address'] })
  })

  test('accepts fit and direction-bearing alternate text', () => {
    expect(Placement.parse({ kind: 'media', address: 'image', fit: 'cover', alt: { text: 'שלום', lang: 'he' } }, 'page')).toMatchObject({
      fit: 'cover',
      alt: { text: 'שלום', lang: 'he' },
    })
  })
})
