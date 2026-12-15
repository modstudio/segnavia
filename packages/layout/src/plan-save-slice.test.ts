import { expect, test } from 'bun:test'
import { defined, flowingAt, successfulPlan } from './layout-test-values.test-helper.ts'
import { block, flow, input, settings } from './paginate-book.test-helper.ts'
import { planBook } from './plan-book.ts'
import { replayPlan, replayPlanSlice, savePlan } from './plan-save.ts'

test('replays and validates only a saved page slice from its present flow', () => {
  const numbering = { frontMatter: 'roman-lower' as const, body: 'hebrew' as const }
  const first = flow('one', 'chapter', [block('text', 'p', 1, 1, 2, 0, { id: 'one-block' })])
  const second = flow('two', 'chapter', [block('text', 'p', 2, 1, 2, 0, { id: 'two-block' })])
  const measurements = input({ flows: [first, second] })
  const saved = savePlan(measurements, successfulPlan(planBook(measurements, numbering)), numbering)
  const secondPage = saved.pages.findIndex((page) => page.flow === 'two') + 1
  const sliced = input({ flows: [second], settings: { ...settings, direction: 'rtl' } })

  expect(replayPlan(sliced, saved, numbering)).toMatchObject({ ok: false, page: 1 })
  expect(replayPlanSlice(sliced, saved, { first: secondPage, last: secondPage })).toMatchObject({ ok: true })

  const changed = structuredClone(sliced)
  const line = defined(flowingAt(changed, 0).blocks[0]?.lines[0], 'Missing slice line.')
  line.bottom += 1
  expect(replayPlanSlice(changed, saved, { first: secondPage, last: secondPage })).toMatchObject({ ok: false, page: secondPage })
})
