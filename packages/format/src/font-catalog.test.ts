import { describe, expect, test } from 'bun:test'
import { FontCatalog } from './font-catalog.ts'
import { HEBREW_UNICODE_RANGE } from './fonts.ts'

function catalogError(input: unknown) {
  const result = FontCatalog.safeParse(input)
  expect(result.success).toBe(false)
  if (result.success) throw new Error('expected the font catalog to be refused')
  return result.error
}

describe('FontCatalog', () => {
  test('parses a catalog and resolves the Hebrew script shorthand', () => {
    const catalog = FontCatalog.parse({
      body: { family: 'Body', faces: [{ src: 'body.woff2', format: 'woff2', script: 'hebrew' }] },
    })
    expect(catalog['body']?.faces[0]?.unicodeRange).toBe(HEBREW_UNICODE_RANGE)
    expect(catalog['body']?.faces[0]).not.toHaveProperty('script')
  })

  test('refuses invalid face fields at the family and face path', () => {
    const error = catalogError({ body: { family: 'Body', faces: [{ src: '', format: 'zip' }] } })
    expect(error.issues.map((issue) => issue.path.join('.'))).toEqual(['body.faces.0.src', 'body.faces.0.format'])
  })

  test('keeps range weights so parsed catalogs can be parsed again', () => {
    const catalog = FontCatalog.parse({ body: { family: 'Body', faces: [{ src: 'body.woff2', format: 'woff2', weight: [400, 700] }] } })
    expect(catalog['body']?.faces[0]?.weight).toEqual([400, 700])
    expect(FontCatalog.parse(catalog)).toEqual(catalog)
  })

  test('requires a PostScript name for a collection face', () => {
    const error = catalogError({ body: { family: 'Collection Body', faces: [{ src: 'body.ttc', format: 'collection' }] } })
    expect(error.issues).toContainEqual(
      expect.objectContaining({
        path: ['body', 'faces', 0, 'postscriptName'],
        message: expect.stringMatching(/Collection Body.*face 0.*postscriptName/),
      }),
    )
  })
})
