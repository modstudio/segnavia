import { expect, test } from 'bun:test'
import { ReportCollector } from './report.ts'
import { StyleMapper } from './styles.ts'
import type { IdmlStyle } from './types.ts'

const style = (
  id: string,
  name: string,
  properties: Record<string, string>,
  basedOn?: string,
  kind: IdmlStyle['kind'] = 'paragraph',
): IdmlStyle => ({
  id,
  name,
  kind,
  properties,
  ...(basedOn ? { basedOn } : {}),
  location: `Styles#${id}`,
})

test('flattens based-on chains through the root and stops at cycles', () => {
  const report = new ReportCollector()
  const mapper = new StyleMapper(
    [
      style('root', '$ID/[No paragraph style]', {
        ParagraphDirection: 'RightToLeftDirection',
        AppliedLanguage: '$ID/Hebrew',
        PointSize: '10',
      }),
      style('a', 'A', { SpaceAfter: '4' }, 'b'),
      style('b', 'B', { PointSize: '12' }, 'a'),
    ],
    [],
    report,
    'rtl',
  )
  expect(mapper.flattened('a', 'paragraph')).toMatchObject({
    ParagraphDirection: 'RightToLeftDirection',
    AppliedLanguage: '$ID/Hebrew',
    PointSize: '12',
    SpaceAfter: '4',
  })
  expect(mapper.rootLanguage()).toBe('he')
})

test('maps physical alignment and hanging indents to logical sides', () => {
  const mapper = new StyleMapper(
    [
      style('rtl', 'RTL', {
        ParagraphDirection: 'RightToLeftDirection',
        Justification: 'RightAlign',
        RightIndent: '52',
        FirstLineIndent: '-52',
      }),
      style('ltr', 'LTR', {
        ParagraphDirection: 'LeftToRightDirection',
        Justification: 'LeftAlign',
        LeftIndent: '20',
        FirstLineIndent: '-5',
      }),
    ],
    [],
    new ReportCollector(),
    'rtl',
  )
  mapper.styleClass('rtl', 'paragraph')
  mapper.styleClass('ltr', 'paragraph')
  const { css, textStyles } = mapper.sheet()
  expect(css).toBe('.segnavia-style-rtl{padding-inline-start:52pt}.segnavia-style-ltr{padding-inline-start:20pt}')
  expect(textStyles['rtl']).toEqual({ kind: 'paragraph', indent: { value: -52, unit: 'pt' }, textAlign: 'start' })
  expect(textStyles['ltr']).toEqual({ kind: 'paragraph', indent: { value: -5, unit: 'pt' }, textAlign: 'start' })
})

test('uses the plain shading color for full and unspecified tint', () => {
  const mapper = new StyleMapper(
    [
      style('full', 'Full', { ParagraphShadingOn: 'true', ParagraphShadingColor: 'Color/Black', ParagraphShadingTint: '100' }),
      style('none', 'None', { ParagraphShadingOn: 'true', ParagraphShadingColor: 'Color/Black', ParagraphShadingTint: '-1' }),
    ],
    [],
    new ReportCollector(),
    'ltr',
  )
  mapper.styleClass('full', 'paragraph')
  mapper.styleClass('none', 'paragraph')
  expect(Object.values(mapper.sheet().textStyles).map((value) => value.shading)).toEqual(['#000', '#000'])
})

test('reports unresolved shading colors and unsupported text-width shading', () => {
  const report = new ReportCollector()
  const mapper = new StyleMapper(
    [
      style('missing', 'Missing', {
        ParagraphShadingOn: 'true',
        ParagraphShadingColor: 'Color/Missing',
        ParagraphShadingWidth: 'TextWidth',
      }),
    ],
    [],
    report,
    'ltr',
  )
  mapper.styleClass('missing', 'paragraph')
  expect(mapper.css()).not.toContain('background-color')
  expect(report.data().unsupportedStyleProperties).toEqual({ 'ParagraphShadingColor:Color/Missing': 1, ParagraphShadingWidth: 1 })
})

test('reports shading options that do not have CSS equivalents', () => {
  const report = new ReportCollector()
  const mapper = new StyleMapper(
    [
      style('options', 'Options', {
        ParagraphShadingOn: 'true',
        ParagraphShadingColor: 'Color/Black',
        ParagraphShadingTopLeftCornerOption: 'BevelCorner',
        ParagraphShadingTopOrigin: 'LeadingTopOrigin',
        ParagraphShadingBottomOrigin: 'BaselineBottomOrigin',
        ParagraphShadingClipToFrame: 'true',
        ParagraphShadingSuppressPrinting: 'true',
      }),
    ],
    [],
    report,
    'ltr',
  )
  mapper.styleClass('options', 'paragraph')
  mapper.css()
  expect(report.data().unsupportedStyleProperties).toEqual({
    ParagraphShadingBottomOrigin: 1,
    ParagraphShadingClipToFrame: 1,
    ParagraphShadingSuppressPrinting: 1,
    ParagraphShadingTopLeftCornerOption: 1,
    ParagraphShadingTopOrigin: 1,
  })
})

test('maps paragraph spacing and indents without shading', () => {
  const mapper = new StyleMapper(
    [
      style('plain', 'Plain', {
        ParagraphDirection: 'RightToLeftDirection',
        SpaceBefore: '4',
        SpaceAfter: '3',
        RightIndent: '10',
        LeftIndent: '20',
      }),
    ],
    [],
    new ReportCollector(),
    'rtl',
  )
  mapper.styleClass('plain', 'paragraph')
  const { css, textStyles } = mapper.sheet()
  expect(textStyles['plain']).toMatchObject({ spaceBefore: { value: 4, unit: 'pt' }, spaceAfter: { value: 3, unit: 'pt' } })
  expect(css).toContain('padding-inline-start:10pt;padding-inline-end:20pt')
  expect(css).not.toContain('background-color')
})

test('does not reset shading for a plain style with shading disabled', () => {
  const mapper = new StyleMapper(
    [style('plain', 'Plain', { ParagraphShadingOn: 'false', SpaceBefore: '4', LeftIndent: '10' })],
    [],
    new ReportCollector(),
    'ltr',
  )
  mapper.styleClass('plain', 'paragraph')
  const { css, textStyles } = mapper.sheet()
  expect(css).toBe('.segnavia-style-plain{padding-inline-start:10pt}')
  expect(textStyles['plain']).toEqual({ kind: 'paragraph', spaceBefore: { value: 4, unit: 'pt' } })
})

test('reports absent shading colors and clamps invalid composite padding', () => {
  const report = new ReportCollector()
  const mapper = new StyleMapper(
    [
      style('missing-color', 'Missing color', { ParagraphShadingOn: 'true' }),
      style('negative', 'Negative', {
        ParagraphShadingOn: 'true',
        ParagraphShadingColor: 'Color/Black',
        LeftIndent: '1',
        ParagraphShadingLeftOffset: '-2',
      }),
    ],
    [],
    report,
    'ltr',
  )
  mapper.styleClass('missing-color', 'paragraph')
  mapper.styleClass('negative', 'paragraph')
  const { css, textStyles } = mapper.sheet()
  expect(css).toBe('.segnavia-style-negative{margin-inline-start:2pt}')
  expect(textStyles['negative']).toMatchObject({ shading: '#000', padding: { inlineStart: { value: 0, unit: 'pt' } } })
  expect(report.data().unsupportedStyleProperties).toEqual({ ParagraphShadingColor: 1, ParagraphShadingLeftOffset: 1 })
})

test('maps partial line keeps to orphans and widows', () => {
  const report = new ReportCollector()
  const mapper = new StyleMapper(
    [
      style('partial', 'Partial', {
        KeepLinesTogether: 'true',
        KeepAllLinesTogether: 'false',
        KeepFirstLines: '3',
        KeepLastLines: '4',
        StartParagraph: 'NextColumn',
      }),
    ],
    [],
    report,
    'ltr',
  )
  mapper.styleClass('partial', 'paragraph')
  const css = mapper.css()
  expect(css).toContain('orphans:3;widows:4')
  expect(css).not.toContain('break-before')
  expect(report.data().unsupportedStyleProperties).toMatchObject({ 'StartParagraph:NextColumn': 1 })
})

test('reports only active root gaps, non-root formatting gaps, and no style metadata', () => {
  const report = new ReportCollector()
  const mapper = new StyleMapper(
    [
      style('root', '$ID/[No paragraph style]', {
        RubyFlag: 'false',
        KentenAlignment: 'None',
        WarichuLines: '0',
        RuleAbove: 'false',
        EmitCss: 'true',
        StyleUniqueId: 'metadata',
      }),
      style(
        'section',
        'Section',
        {
          RuleAbove: 'true',
          RuleBelow: 'true',
          ParagraphBorderOn: 'true',
          Composer: 'HL Composer Optyca',
          DropCapLines: '2',
          TabList: '48',
          FillTint: '80',
          BaselineShift: '1',
          KeyboardShortcut: '0 0',
          NextStyle: 'section',
        },
        'root',
      ),
    ],
    [],
    report,
    'rtl',
  )
  mapper.styleClass('section', 'paragraph')
  mapper.css()
  expect(report.data().unsupportedStyleProperties).toEqual({
    BaselineShift: 1,
    DropCapLines: 1,
    FillTint: 1,
    ParagraphBorderColor: 1,
    RuleAbove: 1,
    RuleBelow: 1,
    TabList: 1,
  })
})

test('reports binding-side alignment without emitting a static side', () => {
  const report = new ReportCollector()
  const mapper = new StyleMapper(
    [style('toward', 'Toward', { Justification: 'ToBindingSide' }), style('away', 'Away', { Justification: 'AwayFromBindingSide' })],
    [],
    report,
    'rtl',
  )
  mapper.styleClass('toward', 'paragraph')
  mapper.styleClass('away', 'paragraph')
  const css = mapper.css()
  expect(css).not.toContain('text-align')
  expect(report.data().unsupportedStyleProperties).toEqual({
    'Justification:AwayFromBindingSide': 1,
    'Justification:ToBindingSide': 1,
  })
})
