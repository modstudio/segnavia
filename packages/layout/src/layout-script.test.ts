import { expect, test } from 'bun:test'
import { bookPlanFolios } from './book-plan-folios.ts'
import { convergeLayout } from './converge-layout.ts'
import { evaluateModuleSource, evaluateScript } from './evaluate-script.test-helper.ts'
import { hyphenationPoints } from './hyphenate.ts'
import { layoutScript } from './layout-script.ts'
import { defined, successfulPlan } from './layout-test-values.test-helper.ts'
import { breakLines } from './line-break.ts'
import { block, flow, input, settings } from './paginate-book.test-helper.ts'
import { paginateScript } from './paginate-book.ts'
import { defaultParentRules, selectParent } from './parent-selection.ts'
import { planBook } from './plan-book.ts'
import { replayPlan, savePlan } from './plan-save.ts'
import { lineInWindow } from './plan-save-fingerprint.ts'
import { planPrintedPages } from './printed-pages.ts'

function compositionProperty(name: string): string {
  return name === '--segnavia-composer' ? 'paragraph' : ''
}

function serializedBreakLines(
  items: Parameters<typeof breakLines>[0],
  widths: Parameters<typeof breakLines>[1],
  options?: Parameters<typeof breakLines>[2],
): ReturnType<typeof breakLines> {
  return breakLines(items, widths, options)
}

function virtualLayoutSource(): string {
  return `import { layoutScript } from ${JSON.stringify(`${import.meta.dir}/layout-script.ts`)}; export const script = layoutScript();`
}

test('paginateScript keeps the module default parent dispatch', async () => {
  const embedded = await evaluateScript(paginateScript(), { defaultParentRules })
  for (const [kind, role] of [
    ['chapter', undefined],
    ['fixed', 'body'],
    ['fixed', undefined],
    ['fixed', 'fixed'],
  ] as const) {
    expect(embedded.defaultParentRules(kind, role)).toEqual(defaultParentRules(kind, role))
  }
})

test('layoutScript evaluates in a bare scope and its planners match the module', async () => {
  const embedded = await evaluateScript(layoutScript(), {
    planBook,
    planPrintedPages,
    convergeLayout,
    lineInWindow,
    savePlan,
    replayPlan,
  })
  expect(typeof embedded.lineInWindow).toBe('function')
  const measurements = input({
    flows: [
      flow('front', 'front', [block('text', 'p', 0, 1, 1, 0)], 'Front'),
      flow('body', 'chapter', [block('text', 'p', 1, 1, 1, 0)], 'Body'),
    ],
    settings: { ...settings, direction: 'rtl' },
  })
  const numbering = { frontMatter: 'hebrew' as const, body: 'hebrew' as const }
  expect(embedded.planBook(measurements, numbering)).toEqual(planBook(measurements, numbering))
  const planned = successfulPlan(planBook(measurements, numbering))
  const saved = savePlan(measurements, planned, numbering)
  expect(embedded.savePlan(measurements, planned, numbering)).toEqual(saved)
  expect(embedded.replayPlan(measurements, saved, numbering)).toEqual(replayPlan(measurements, saved, numbering))
  const rules = [
    { when: { position: 'documentFirst' as const }, parent: 'first' },
    { when: { position: 'documentLast' as const }, parent: 'last' },
    { when: { face: 'recto' as const }, parent: 'recto' },
    { when: { face: 'verso' as const }, parent: 'verso' },
    { parent: 'every' },
  ]
  expect(embedded.planPrintedPages(rules, 3, 'rtl', 'hebrew')).toEqual(planPrintedPages(rules, 3, 'rtl', 'hebrew'))
  expect(typeof embedded.convergeLayout).toBe('function')
})

test('layoutScript embeds the paragraph breaker', async () => {
  const embedded = await evaluateScript(layoutScript(), { breakLines: serializedBreakLines, hyphenationPoints })
  const items = [
    { type: 'box' as const, width: 30 },
    { type: 'glue' as const, width: 5, stretch: 3, shrink: 2 },
    { type: 'box' as const, width: 30 },
  ]
  expect(embedded.breakLines(items, [40])).toEqual(breakLines(items, [40]))
})

test.each([
  ['hyphenation', 'en-US'],
  ['שלום־עליכם', 'he'],
] as const)('layoutScript embeds %s hyphen points', async (word, language) => {
  const embedded = await evaluateScript(layoutScript(), { hyphenationPoints })
  expect(embedded.hyphenationPoints(word, language)).toEqual(hyphenationPoints(word, language))
})

test('layoutScript keeps its planner and composition reader names after minification', async () => {
  const built = await Bun.build({
    entrypoints: ['virtual:layout-script'],
    minify: true,
    target: 'browser',
    conditions: ['@segnavia/source'],
    format: 'esm',
    plugins: [
      {
        name: 'layout-script',
        setup(builder) {
          builder.onResolve({ filter: /^virtual:layout-script$/ }, () => ({ path: 'layout-script', namespace: 'virtual' }))
          builder.onLoad({ filter: /.*/, namespace: 'virtual' }, () => ({
            contents: virtualLayoutSource(),
            loader: 'ts',
          }))
        },
      },
    ],
  })
  expect(built.success).toBe(true)
  const bundle = await built.outputs[0]?.text()
  expect(typeof bundle).toBe('string')
  const bundled = await evaluateModuleSource(defined(bundle), { script: '' })
  const readCompositionStyle = (properties: { getPropertyValue(name: string): string }): unknown => properties
  const embedded = await evaluateScript(bundled.script, {
    planBook,
    planPrintedPages,
    bookPlanFolios,
    convergeLayout,
    lineInWindow,
    savePlan,
    replayPlan,
    selectParent,
    breakLines: serializedBreakLines,
    hyphenationPoints,
    readCompositionStyle,
  })
  expect(typeof embedded.lineInWindow).toBe('function')
  expect(
    embedded.selectParent([{ parent: 'body' }], {
      documentFirst: false,
      documentLast: false,
      sectionFirst: false,
      sectionLast: false,
      face: 'recto',
      blank: false,
    }),
  ).toBe('body')
  expect(
    embedded.breakLines(
      [
        { type: 'box', width: 30 },
        { type: 'glue', width: 5, stretch: 3, shrink: 2 },
        { type: 'box', width: 30 },
      ],
      [40],
    ),
  ).toEqual(
    breakLines(
      [
        { type: 'box', width: 30 },
        { type: 'glue', width: 5, stretch: 3, shrink: 2 },
        { type: 'box', width: 30 },
      ],
      [40],
    ),
  )
  expect(embedded.hyphenationPoints('hyphenation', 'en-US')).toEqual(hyphenationPoints('hyphenation', 'en-US'))
  expect(embedded.readCompositionStyle({ getPropertyValue: compositionProperty })).toEqual({
    composer: 'paragraph',
  })
  const measurements = input({
    flows: [
      flow('front', 'front', [block('text', 'p', 0, 1, 1, 0)], 'Front'),
      flow('body', 'chapter', [block('text', 'p', 1, 1, 1, 0)], 'Body'),
    ],
    settings: { ...settings, direction: 'rtl' },
  })
  const numbering = { frontMatter: 'hebrew' as const, body: 'hebrew' as const }
  expect(embedded.planBook(measurements, numbering)).toEqual(planBook(measurements, numbering))
  const planned = successfulPlan(planBook(measurements, numbering))
  const saved = savePlan(measurements, planned, numbering)
  expect(embedded.savePlan(measurements, planned, numbering)).toEqual(saved)
  expect(embedded.replayPlan(measurements, saved, numbering)).toEqual(replayPlan(measurements, saved, numbering))
  const rules = [
    { when: { position: 'documentFirst' as const }, parent: 'first' },
    { when: { position: 'documentLast' as const }, parent: 'last' },
    { when: { face: 'recto' as const }, parent: 'recto' },
    { when: { face: 'verso' as const }, parent: 'verso' },
    { parent: 'every' },
  ]
  expect(embedded.planPrintedPages(rules, 3, 'rtl', 'hebrew')).toEqual(planPrintedPages(rules, 3, 'rtl', 'hebrew'))
  expect(typeof embedded.bookPlanFolios).toBe('function')
  expect(typeof embedded.convergeLayout).toBe('function')
})
