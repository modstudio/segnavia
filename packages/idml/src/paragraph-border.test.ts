import { expect, test } from 'bun:test'
import { sanitizeBookCss } from '@segnavia/html'
import { ReportCollector } from './report.ts'
import { StyleMapper } from './styles.ts'
import type { IdmlStyle } from './types.ts'

const style = (name: string, properties: Record<string, string>, basedOn?: string): IdmlStyle => ({
  id: name,
  name,
  kind: 'paragraph',
  properties,
  ...(basedOn ? { basedOn } : {}),
  location: `Styles#${name}`,
})

const sides = <T>(name: (side: string) => string, value: T) =>
  Object.fromEntries(['Top', 'Bottom', 'Left', 'Right'].map((side) => [name(side), value]))

const corners = (group: string, radius: string) =>
  Object.fromEntries(
    ['TopLeft', 'TopRight', 'BottomLeft', 'BottomRight'].flatMap((corner) => [
      [`${group}${corner}CornerOption`, 'RoundedCorner'],
      [`${group}${corner}CornerRadius`, radius],
    ]),
  )

const BORDER = {
  ParagraphBorderOn: 'true',
  ParagraphBorderColor: 'Color/Black',
  ...sides((side) => `ParagraphBorder${side}LineWeight`, '0.25'),
}

const pt = (value: number) => ({ value, unit: 'pt' as const })

function sheetOf(styles: IdmlStyle[]) {
  const report = new ReportCollector()
  const mapper = new StyleMapper(styles, [], report, 'ltr')
  for (const each of styles) mapper.styleClass(each.id, 'paragraph')
  return { ...mapper.sheet(), report, mapper }
}

test('holds a text-width border with its tint, corners and unequal offsets', () => {
  const { css, textStyles, report } = sheetOf([
    style('framed', {
      ...BORDER,
      ...corners('ParagraphBorder', '40.5'),
      Justification: 'CenterAlign',
      LeftIndent: '15',
      ParagraphBorderTint: '20',
      ParagraphBorderWidth: 'TextWidth',
      ParagraphBorderTopOffset: '3',
      ParagraphBorderBottomOffset: '4',
      ParagraphBorderLeftOffset: '27',
      ParagraphBorderRightOffset: '9',
    }),
  ])
  expect(textStyles['framed']).toEqual({
    kind: 'paragraph',
    textAlign: 'center',
    spaceBefore: pt(-3),
    spaceAfter: pt(-4),
    border: { color: '#cccccc', width: pt(0.25), radius: pt(40.5) },
    padding: { blockStart: pt(3), blockEnd: pt(4), inlineStart: pt(42), inlineEnd: pt(9) },
    boxWidth: 'text',
  })
  expect(css).toBe('.segnavia-style-framed{margin-inline-start:auto;margin-inline-end:auto;position:relative;inset-inline-start:-9pt}')
  expect(report.data().unsupportedStyleProperties).toEqual({})
})

test('keeps as CSS a border whose sides or corners differ', () => {
  const { css, textStyles } = sheetOf([
    style('sided', { ...BORDER, ParagraphBorderTopLineWeight: '2' }),
    style('cornered', { ...BORDER, ...corners('ParagraphBorder', '3'), ParagraphBorderTopLeftCornerRadius: '9' }),
  ])
  expect(textStyles['sided']?.border).toBeUndefined()
  expect(css).toContain('border-block-start-width:2pt;border-block-end-width:0.25pt')
  expect(textStyles['cornered']?.border).toEqual({ color: '#000', width: pt(0.25) })
  expect(css).toContain('border-start-start-radius:9pt;border-start-end-radius:3pt')
})

test('gives a shaded and bordered paragraph the shading edge and reports the border that differs', () => {
  const { textStyles, report } = sheetOf([
    style('both', {
      ...BORDER,
      ParagraphShadingOn: 'true',
      ParagraphShadingColor: 'Color/Black',
      ParagraphShadingTopOffset: '2',
      ParagraphBorderTopOffset: '5',
      ParagraphBorderType: 'StrokeStyle/$ID/Dashed',
    }),
  ])
  expect(textStyles['both']).toMatchObject({ shading: '#000', border: { width: pt(0.25) }, padding: { blockStart: pt(2) } })
  expect(report.data().unsupportedStyleProperties).toEqual({ ParagraphBorderTopOffset: 1, ParagraphBorderType: 1 })
})

test('takes a border off again in a child style and in a local override', () => {
  const parent = style('parent', { ...BORDER, ParagraphBorderWidth: 'TextWidth' })
  const { css, textStyles, mapper } = sheetOf([parent, style('plain', { ParagraphBorderOn: 'false' }, 'parent')])
  expect(textStyles['parent']?.border).toBeUndefined()
  expect(css).toContain('border-style:solid')
  const off = mapper.overrideClass({ ParagraphBorderOn: 'false' }, parent.properties, 'ltr', 'local')
  expect(mapper.css()).toContain(`.${String(off)}{`)
  expect(mapper.css()).toContain('border-width:0pt;inline-size:auto')
})

test('maps RTL paragraph shading with tint, offsets, and rounded corners', () => {
  const report = new ReportCollector()
  const mapper = new StyleMapper(
    [
      style('shade', {
        ParagraphDirection: 'RightToLeftDirection',
        SpaceBefore: '4',
        SpaceAfter: '3',
        RightIndent: '10',
        LeftIndent: '20',
        ParagraphShadingOn: 'true',
        ParagraphShadingColor: 'gray',
        ParagraphShadingTint: '10',
        ParagraphShadingTopOffset: '0.5',
        ParagraphShadingBottomOffset: '0.5',
        ParagraphShadingLeftOffset: '0.8',
        ParagraphShadingRightOffset: '0.3',
        ParagraphShadingTopLeftCornerOption: 'RoundedCorner',
        ParagraphShadingTopLeftCornerRadius: '2',
        ParagraphShadingTopRightCornerOption: 'RoundedCorner',
        ParagraphShadingTopRightCornerRadius: '2',
        ParagraphShadingBottomLeftCornerOption: 'RoundedCorner',
        ParagraphShadingBottomLeftCornerRadius: '2',
        ParagraphShadingBottomRightCornerOption: 'RoundedCorner',
        ParagraphShadingBottomRightCornerRadius: '2',
        ParagraphShadingWidth: 'ColumnWidth',
        ParagraphShadingTopOrigin: 'AscentTopOrigin',
        ParagraphShadingBottomOrigin: 'DescentBottomOrigin',
        ParagraphShadingClipToFrame: 'false',
        ParagraphShadingSuppressPrinting: 'false',
      }),
    ],
    [{ id: 'gray', name: 'Gray', model: 'rgb', values: [100, 110, 120] }],
    report,
    'rtl',
  )
  mapper.styleClass('shade', 'paragraph')
  const { css, textStyles } = mapper.sheet()
  expect(textStyles['shade']).toMatchObject({ spaceBefore: { value: 3.5, unit: 'pt' }, spaceAfter: { value: 2.5, unit: 'pt' } })
  expect(textStyles['shade']).toMatchObject({
    shading: '#f0f1f2',
    padding: {
      blockStart: { value: 0.5, unit: 'pt' },
      blockEnd: { value: 0.5, unit: 'pt' },
      inlineStart: { value: 10.3, unit: 'pt' },
      inlineEnd: { value: 20.8, unit: 'pt' },
    },
  })
  expect(css).toContain('margin-inline-start:-0.3pt;margin-inline-end:-0.8pt')
  expect(css).toContain('border-start-start-radius:2pt;border-start-end-radius:2pt;border-end-start-radius:2pt;border-end-end-radius:2pt')
  expect(sanitizeBookCss(css).removed).toEqual([])
  expect(report.data().unsupportedStyleProperties).toEqual({})
})
