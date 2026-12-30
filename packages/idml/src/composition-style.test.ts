import { expect, test } from 'bun:test'
import { compositionStyleDeclarations, resolvedCompositionProperties } from './composition-style.ts'
import { ReportCollector } from './report.ts'
import { StyleMapper } from './styles.ts'
import type { IdmlStyle } from './types.ts'

function compile(values: Record<string, string>): { declarations: string[]; unsupported: Record<string, number> } {
  const report = new ReportCollector()
  const declarations = compositionStyleDeclarations({
    values,
    mapped: new Set(Object.keys(values)),
    report,
    unsupported: report.unsupportedStyleProperties,
    location: 'Styles.xml',
  })
  return { declarations, unsupported: report.data().unsupportedStyleProperties }
}

test('emits known composition values and reports every value it cannot carry', () => {
  expect(
    compile({
      Composer: '$ID/Adobe World-Ready Paragraph Composer',
      MinimumWordSpacing: '80',
      DesiredWordSpacing: '90',
      MaximumWordSpacing: '133',
      Hyphenation: 'false',
    }),
  ).toEqual({
    declarations: ['--segnavia-composer:paragraph', '--segnavia-word-spacing:80% 90% 133%', '--segnavia-hyphenate:false'],
    unsupported: {},
  })

  expect(
    compile({
      Composer: 'unknown composer',
      MinimumWordSpacing: '120',
      DesiredWordSpacing: '90',
      MaximumWordSpacing: '100',
      Hyphenation: 'sometimes',
    }),
  ).toEqual({
    declarations: [],
    unsupported: { Composer: 1, MinimumWordSpacing: 1, DesiredWordSpacing: 1, MaximumWordSpacing: 1, Hyphenation: 1 },
  })
})

test('completes a changed word-spacing member from effective values and InDesign defaults', () => {
  const values = { DesiredWordSpacing: '90', ...resolvedCompositionProperties({ DesiredWordSpacing: '90' }, {}) }
  expect(compile(values)).toEqual({ declarations: ['--segnavia-word-spacing:80% 90% 133%'], unsupported: {} })
})

const bodyStyle = (properties: Record<string, string>): IdmlStyle => ({
  id: 'body',
  name: 'Body',
  kind: 'paragraph',
  properties,
  location: 'Styles#body',
})

test('maps paragraph composition settings to text style fields', () => {
  const report = new ReportCollector()
  const mapper = new StyleMapper(
    [
      bodyStyle({
        Composer: '$ID/HL Single Optyca',
        MinimumWordSpacing: '85',
        DesiredWordSpacing: '100',
        MaximumWordSpacing: '120',
        Hyphenation: 'false',
      }),
    ],
    [],
    report,
    'ltr',
  )
  mapper.styleClass('body', 'paragraph')
  expect(mapper.sheet()).toEqual({
    css: '',
    textStyles: {
      body: { kind: 'paragraph', composer: 'single-line', wordSpacing: { minimum: 85, desired: 100, maximum: 120 }, hyphenate: false },
    },
  })
  expect(report.data().unsupportedStyleProperties).toEqual({})
})
