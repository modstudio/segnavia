import { expect, test } from 'bun:test'
import { hyphenationPoints } from './hyphenate.ts'
import { layoutScript } from './layout-script.ts'
import { breakLines } from './line-break.ts'
import { block, flow, input, settings } from './paginate-book.test-helper.ts'
import { paginateScript } from './paginate-book.ts'
import { defaultParentRules } from './parent-selection.ts'
import { planBook } from './plan-book.ts'
import { replayPlan, savePlan } from './plan-save.ts'
import { planPrintedPages } from './printed-pages.ts'

test('paginateScript keeps the module default parent dispatch', () => {
  const embedded = new Function(`${paginateScript()};return {defaultParentRules}`)() as {
    defaultParentRules: (kind: string, role?: 'body' | 'fixed') => unknown
  }
  for (const [kind, role] of [
    ['chapter', undefined],
    ['fixed', 'body'],
    ['fixed', undefined],
    ['fixed', 'fixed'],
  ] as const) {
    expect(embedded.defaultParentRules(kind, role)).toEqual(defaultParentRules(kind, role))
  }
})

test('layoutScript evaluates in a bare scope and its planners match the module', () => {
  const embedded = new Function(
    `${layoutScript()};return {planBook,planPrintedPages,convergeLayout,lineInWindow,savePlan,replayPlan}`,
  )() as {
    planBook: typeof planBook
    planPrintedPages: typeof planPrintedPages
    convergeLayout: unknown
    lineInWindow: unknown
    savePlan: typeof savePlan
    replayPlan: typeof replayPlan
  }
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
  const planned = planBook(measurements, numbering)
  if (!planned.ok) throw new Error(planned.refusals[0]?.message)
  const saved = savePlan(measurements, planned.plan, numbering)
  expect(embedded.savePlan(measurements, planned.plan, numbering)).toEqual(saved)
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

test('layoutScript embeds the paragraph breaker and English and Hebrew hyphen points', () => {
  const embedded = new Function(`${layoutScript()};return {breakLines,hyphenationPoints}`)() as {
    breakLines: typeof breakLines
    hyphenationPoints: typeof hyphenationPoints
  }
  const items = [
    { type: 'box' as const, width: 30 },
    { type: 'glue' as const, width: 5, stretch: 3, shrink: 2 },
    { type: 'box' as const, width: 30 },
  ]
  expect(embedded.breakLines(items, [40])).toEqual(breakLines(items, [40]))
  for (const [word, language] of [
    ['hyphenation', 'en-US'],
    ['שלום־עליכם', 'he'],
  ] as const) {
    expect(embedded.hyphenationPoints(word, language)).toEqual(hyphenationPoints(word, language))
  }
})

test('layoutScript keeps its planner and composition reader names after minification', async () => {
  const built = await Bun.build({
    entrypoints: ['virtual:layout-script'],
    minify: true,
    target: 'browser',
    conditions: ['@segnavia/source'],
    format: 'cjs',
    plugins: [
      {
        name: 'layout-script',
        setup(builder) {
          builder.onResolve({ filter: /^virtual:layout-script$/ }, () => ({ path: 'layout-script', namespace: 'virtual' }))
          builder.onLoad({ filter: /.*/, namespace: 'virtual' }, () => ({
            contents: `import { layoutScript } from ${JSON.stringify(`${import.meta.dir}/layout-script.ts`)}; export const script = layoutScript();`,
            loader: 'ts',
          }))
        },
      },
    ],
  })
  expect(built.success).toBe(true)
  const bundle = await built.outputs[0]?.text()
  expect(bundle).toBeDefined()
  const script = new Function('module', 'exports', `${bundle};return module.exports.script`)({ exports: {} }, {}) as string
  const embedded = new Function(
    `${script};return {planBook,planPrintedPages,bookPlanFolios,convergeLayout,lineInWindow,savePlan,replayPlan,selectParent,breakLines,hyphenationPoints,readCompositionStyle}`,
  )() as {
    planBook: typeof planBook
    planPrintedPages: typeof planPrintedPages
    bookPlanFolios: unknown
    convergeLayout: unknown
    lineInWindow: unknown
    savePlan: typeof savePlan
    replayPlan: typeof replayPlan
    selectParent: (rules: readonly { parent: string }[], facts: object) => string
    breakLines: typeof breakLines
    hyphenationPoints: typeof hyphenationPoints
    readCompositionStyle: (properties: { getPropertyValue(name: string): string }) => unknown
  }
  expect(typeof embedded.lineInWindow).toBe('function')
  expect(embedded.selectParent([{ parent: 'body' }], {})).toBe('body')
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
  expect(embedded.readCompositionStyle({ getPropertyValue: (name) => (name === '--segnavia-composer' ? 'paragraph' : '') })).toEqual({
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
  const planned = planBook(measurements, numbering)
  if (!planned.ok) throw new Error(planned.refusals[0]?.message)
  const saved = savePlan(measurements, planned.plan, numbering)
  expect(embedded.savePlan(measurements, planned.plan, numbering)).toEqual(saved)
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
