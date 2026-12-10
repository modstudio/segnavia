import { describe, expect, test } from 'bun:test'
import { HeadTemplate } from '@segnavia/format'
import { evaluateScript } from './evaluate-script.test-helper.ts'
import { headTemplateScript, resolveHeadTemplate } from './head-template.ts'

describe('resolveHeadTemplate', () => {
  test('drops empty parts and collapses equal neighbors', () => {
    const template = HeadTemplate.parse({ name: 'trail', parts: [{ variable: 'category' }, { variable: 'article' }], separator: ' › ' })
    expect(
      resolveHeadTemplate(template, {
        variables: { category: 'Category', article: 'Article' },
        recordSlots: {},
        direction: 'ltr',
        lang: 'en',
      }),
    ).toContain(
      'Category</bdi><span dir="ltr"> › </span><bdi dir="ltr">Article',
    )
    expect(
      resolveHeadTemplate(template, {
        variables: { category: 'Category', article: '' },
        recordSlots: {},
        direction: 'ltr',
        lang: 'en',
      }),
    ).not.toContain('›')
    expect(
      resolveHeadTemplate(template, {
        variables: { category: 'Same', article: 'Same' },
        recordSlots: {},
        direction: 'ltr',
        lang: 'en',
      }).match(/Same/g),
    ).toHaveLength(1)
  })

  test('isolates values in their own direction and the separator in the template direction', () => {
    const template = HeadTemplate.parse({ name: 'mixed', parts: [{ variable: 'he' }, { variable: 'en' }], separator: ' / ', dir: 'rtl' })
    expect(resolveHeadTemplate(template, { variables: { he: 'בראשית', en: 'Genesis' }, recordSlots: {} })).toBe(
      '<bdi dir="rtl">בראשית</bdi><span dir="rtl"> / </span><bdi dir="ltr">Genesis</bdi>',
    )
  })

  test('escapes values and separators before writing head markup', () => {
    const template = HeadTemplate.parse({ name: 'escaped', parts: [{ variable: 'value' }, { variable: 'other' }], separator: ' < ' })
    const resolved = resolveHeadTemplate(template, {
      variables: { value: 'A & <b>B</b>', other: 'C' },
      recordSlots: {},
      direction: 'ltr',
      lang: 'en',
    })
    expect(resolved).toContain('A &amp; &lt;b&gt;B&lt;/b&gt;')
    expect(resolved).toContain('<span dir="ltr"> &lt; </span>')
    expect(resolved).not.toContain('<b>B</b>')
  })

  test('ignores inherited record-slot properties', () => {
    const template = HeadTemplate.parse({ name: 'safe', parts: [{ record: 'constructor' }] })
    expect(resolveHeadTemplate(template, { variables: {}, recordSlots: {}, direction: 'ltr', lang: 'en' })).toBe('')
  })

  test('serialized head templates match the module', async () => {
    const template = HeadTemplate.parse({ name: 'head', parts: [{ variable: 'title' }], separator: '' })
    const context = { variables: { title: 'Serialized' }, recordSlots: {}, direction: 'ltr' as const, lang: 'en' }
    const embedded = await evaluateScript(headTemplateScript(), { resolveHeadTemplate })
    expect(embedded.resolveHeadTemplate(template, context)).toBe(resolveHeadTemplate(template, context))
  })
})
